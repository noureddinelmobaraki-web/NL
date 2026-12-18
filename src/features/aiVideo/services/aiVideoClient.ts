import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type { ZeroGpuHeartbeatInfo } from '../../shared/zeroGpuBatchQueue';
import {
  consumeZeroGpuSseResponse,
  isSseContentType,
  ZeroGpuSseError,
} from '../../shared/zeroGpuSseClient';
import type {
  AiVideoAspectRatio,
  AiVideoCameraPreset,
  AiVideoGenerationMode,
  AiVideoJobDiagnostic,
  AiVideoModelId,
} from '../types/aiVideo.types';

function resolveSignedInAdminHeaders(
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {};
  let candidateEmail = adminEmail ? adminEmail.trim() : '';

  if (!candidateEmail && typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || (!key.includes('auth-token') && key !== 'nl_admin_email')) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        if (isAdmin(raw.trim())) {
          candidateEmail = raw.trim();
          break;
        }
        if (raw.startsWith('{')) {
          const parsed = JSON.parse(raw);
          const sessionEmail =
            parsed?.user?.email ||
            parsed?.currentSession?.user?.email ||
            parsed?.session?.user?.email ||
            '';
          if (isAdmin(sessionEmail)) {
            candidateEmail = String(sessionEmail).trim();
            break;
          }
        }
      }
    } catch {
      // ignore storage access errors
    }
  }

  if (isAdmin(candidateEmail)) {
    headers['X-NL-Admin-Email'] = candidateEmail;
    let token = adminToken ? adminToken.trim() : '';
    if (!token) {
      const envToken = (
        import.meta as unknown as { env?: Record<string, string | undefined> }
      ).env?.VITE_ADMIN_AUDIO_TOKEN;
      if (envToken && envToken.trim()) {
        token = envToken.trim();
      } else if (typeof window !== 'undefined') {
        try {
          token = (window.localStorage.getItem('nl_admin_token') || '').trim();
        } catch {
          // ignore
        }
      }
    }
    if (token) {
      headers['X-NL-Admin-Token'] = token;
    }
    const cleanTempHfKey = adminTempHfKey
      ? adminTempHfKey.replace(/[\r\n\x00-\x1f\x7f]/g, '').trim()
      : '';
    if (cleanTempHfKey) {
      headers['X-NL-Admin-Temp-Key'] = cleanTempHfKey;
    }
  }

  return headers;
}

function normalizeVideoDiagnostics(raw: unknown): AiVideoJobDiagnostic | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const detailStr =
    typeof d.detail === 'string' && d.detail.trim()
      ? d.detail.trim()
      : typeof d.errorDetail === 'string' && d.errorDetail.trim()
        ? d.errorDetail.trim()
        : undefined;
  return {
    ...(d as AiVideoJobDiagnostic),
    ...(detailStr ? { detail: detailStr, errorDetail: detailStr } : {}),
  };
}

export interface StartAiVideoJobParams {
  modelId: AiVideoModelId;
  mode: AiVideoGenerationMode;
  prompt: string;
  negativePrompt?: string;
  aspectRatio?: AiVideoAspectRatio;
  durationSec?: number;
  steps?: number;
  seed?: number | null;
  syncAudio?: boolean;
  cameraLoraPreset?: AiVideoCameraPreset | null;
  upscaleFactor?: number;
  targetFps?: number;
  deblurStrength?: number;
  colorize?: boolean;
  chunkSize?: number;
  azimuth?: number;
  elevation?: number;
  hardness?: number;
  relightLook?: string;
  firstFrameFile?: File | null;
  lastFrameFile?: File | null;
  drivingVideoFile?: File | null;
  sourceVideoFile?: File | null;
  sourceAudioFile?: File | null;
  pinnedRouteKey?: string;
  forceRouteKey?: string;
  adminTestRouteKey?: string;
  adminTestSpaceId?: string;
  adminEmail?: string | null;
  adminToken?: string | null;
  adminTempHfKey?: string | null;
  signal?: AbortSignal;
  onHeartbeat?: (info: ZeroGpuHeartbeatInfo) => void;
}

export interface StartAiVideoJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  appliedClamp?: { width: number; height: number; duration: number } | null;
  diagnostics?: AiVideoJobDiagnostic;
  adminDiagnostics?: AiVideoJobDiagnostic;
}

export interface PollAiVideoJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  jobToken?: string;
  authMode?: string;
  switchedFromSlot?: string;
  videoUrl?: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  appliedClamp?: { width: number; height: number; duration: number } | null;
  diagnostics?: AiVideoJobDiagnostic;
  adminDiagnostics?: AiVideoJobDiagnostic;
}

export interface StudioMediaCapabilitiesResponse {
  ok: boolean;
  zeroGpuReady: boolean;
  externalVideoReady: string[];
  externalVoiceReady: string[];
}

let cachedCapabilitiesPromise: Promise<StudioMediaCapabilitiesResponse | null> | null = null;

export function fetchStudioMediaCapabilities(): Promise<StudioMediaCapabilitiesResponse | null> {
  if (!cachedCapabilitiesPromise) {
    const workerBase = WORKER_STUDIO_BASE;
    cachedCapabilitiesPromise = fetch(`${workerBase}/studio/media/capabilities`, {
      method: 'GET',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => (data && data.ok ? (data as StudioMediaCapabilitiesResponse) : null))
      .catch(() => null);
  }
  return cachedCapabilitiesPromise;
}

export async function startAiVideoJob(
  params: StartAiVideoJobParams,
): Promise<StartAiVideoJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );
  const hasBinaryFiles = Boolean(
    params.firstFrameFile ||
      params.lastFrameFile ||
      params.drivingVideoFile ||
      params.sourceVideoFile ||
      params.sourceAudioFile,
  );

  let res: Response;
  if (hasBinaryFiles) {
    const fd = new FormData();
    fd.append('modelId', params.modelId);
    fd.append('mode', params.mode);
    fd.append('prompt', params.prompt);
    if (params.negativePrompt) fd.append('negativePrompt', params.negativePrompt);
    if (params.aspectRatio) fd.append('aspectRatio', params.aspectRatio);
    if (params.durationSec !== undefined) fd.append('durationSec', String(params.durationSec));
    if (params.steps !== undefined) fd.append('steps', String(params.steps));
    if (params.seed !== undefined && params.seed !== null) fd.append('seed', String(params.seed));
    if (params.syncAudio !== undefined) fd.append('syncAudio', String(params.syncAudio));
    if (params.cameraLoraPreset) fd.append('cameraLoraPreset', params.cameraLoraPreset);
    if (params.upscaleFactor !== undefined) fd.append('upscaleFactor', String(params.upscaleFactor));
    if (params.targetFps !== undefined) fd.append('targetFps', String(params.targetFps));
    if (params.deblurStrength !== undefined) fd.append('deblurStrength', String(params.deblurStrength));
    if (params.colorize !== undefined) fd.append('colorize', String(params.colorize));
    if (params.chunkSize !== undefined) fd.append('chunkSize', String(params.chunkSize));
    if (params.azimuth !== undefined) fd.append('azimuth', String(params.azimuth));
    if (params.elevation !== undefined) fd.append('elevation', String(params.elevation));
    if (params.hardness !== undefined) fd.append('hardness', String(params.hardness));
    if (params.relightLook) fd.append('relightLook', params.relightLook);
    if (params.pinnedRouteKey) fd.append('pinnedRouteKey', params.pinnedRouteKey);
    if (Object.keys(adminHeaders).length > 0) {
      if (params.forceRouteKey) fd.append('forceRouteKey', params.forceRouteKey);
      if (params.adminTestRouteKey) fd.append('adminTestRouteKey', params.adminTestRouteKey);
      if (params.adminTestSpaceId) fd.append('adminTestSpaceId', params.adminTestSpaceId);
    }

    if (params.firstFrameFile) {
      fd.append('firstFrame', params.firstFrameFile, params.firstFrameFile.name || 'first.png');
    }
    if (params.lastFrameFile) {
      fd.append('lastFrame', params.lastFrameFile, params.lastFrameFile.name || 'last.png');
    }
    if (params.drivingVideoFile) {
      fd.append('drivingVideo', params.drivingVideoFile, params.drivingVideoFile.name || 'driving.mp4');
    }
    if (params.sourceVideoFile) {
      fd.append('sourceVideo', params.sourceVideoFile, params.sourceVideoFile.name || 'source.mp4');
    }
    if (params.sourceAudioFile) {
      fd.append('sourceAudio', params.sourceAudioFile, params.sourceAudioFile.name || 'audio.wav');
    }

    res = await fetch(`${workerBase}/studio/video/start`, {
      method: 'POST',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      body: fd,
      signal: params.signal,
    });
  } else {
    const isAdminRequest = Object.keys(adminHeaders).length > 0;
    res = await fetch(`${workerBase}/studio/video/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...adminHeaders,
      },
      body: JSON.stringify({
        modelId: params.modelId,
        mode: params.mode,
        prompt: params.prompt,
        negativePrompt: params.negativePrompt || '',
        aspectRatio: params.aspectRatio || '16:9',
        durationSec: params.durationSec ?? 5,
        steps: params.steps ?? 8,
        seed: params.seed ?? null,
        syncAudio: params.syncAudio ?? true,
        cameraLoraPreset: params.cameraLoraPreset || undefined,
        upscaleFactor: params.upscaleFactor,
        targetFps: params.targetFps,
        deblurStrength: params.deblurStrength,
        colorize: params.colorize,
        chunkSize: params.chunkSize,
        azimuth: params.azimuth,
        elevation: params.elevation,
        hardness: params.hardness,
        relightLook: params.relightLook,
        ...(params.pinnedRouteKey ? { pinnedRouteKey: params.pinnedRouteKey } : {}),
        ...(isAdminRequest && params.forceRouteKey
          ? { forceRouteKey: params.forceRouteKey }
          : {}),
        ...(isAdminRequest && params.adminTestRouteKey
          ? { adminTestRouteKey: params.adminTestRouteKey }
          : {}),
        ...(isAdminRequest && params.adminTestSpaceId
          ? { adminTestSpaceId: params.adminTestSpaceId }
          : {}),
      }),
      signal: params.signal,
    });
  }

  const data = await res.json().catch(() => null);
  const resolvedDiag = normalizeVideoDiagnostics(data?.adminDiagnostics || data?.diagnostics);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message || 'تعذر بدء توليد الفيديو حالياً، يرجى تجربة محرك فيديو بديل من القائمة.',
    ) as Error & {
      diagnostics?: AiVideoJobDiagnostic;
      adminDiagnostics?: AiVideoJobDiagnostic;
      routeKey?: string | null;
      routeLabel?: string | null;
      spaceId?: string | null;
    };
    if (resolvedDiag) {
      err.diagnostics = resolvedDiag;
      err.adminDiagnostics = resolvedDiag;
    }
    if (data?.routeKey) err.routeKey = data.routeKey;
    if (data?.routeLabel) err.routeLabel = data.routeLabel;
    if (data?.spaceId) err.spaceId = data.spaceId;
    throw err;
  }

  return {
    ...(data as StartAiVideoJobResponse),
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}

export async function pollAiVideoJob(
  jobToken: string,
  signal?: AbortSignal,
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
): Promise<PollAiVideoJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(adminEmail, adminToken, adminTempHfKey);
  const res = await fetch(
    `${workerBase}/studio/video/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      signal,
    },
  );
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error('تعذر قراءة حالة توليد الفيديو.');
  }
  const rawStatus = String(data.status || '').toLowerCase();
  const normalizedStatus: PollAiVideoJobResponse['status'] =
    rawStatus === 'complete' || rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'failed'
        ? 'failed'
        : 'polling';
  const resolvedDiag = normalizeVideoDiagnostics(data.adminDiagnostics || data.diagnostics);

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    jobToken: typeof data.jobToken === 'string' && data.jobToken.trim() ? data.jobToken.trim() : undefined,
    authMode: typeof data.authMode === 'string' ? data.authMode : undefined,
    switchedFromSlot: typeof data.switchedFromSlot === 'string' ? data.switchedFromSlot : undefined,
    videoUrl: data.videoUrl || data.mediaUrl || undefined,
    message: data.message,
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    appliedClamp: data.appliedClamp ?? resolvedDiag?.appliedClamp ?? null,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}

function buildAiVideoStartInit(
  params: StartAiVideoJobParams,
  adminHeaders: Record<string, string>,
  acceptSse: boolean,
): RequestInit {
  const hasBinaryFiles = Boolean(
    params.firstFrameFile ||
      params.lastFrameFile ||
      params.drivingVideoFile ||
      params.sourceVideoFile ||
      params.sourceAudioFile,
  );
  const acceptHeaders: Record<string, string> = acceptSse
    ? { Accept: 'text/event-stream, application/json' }
    : {};

  if (hasBinaryFiles) {
    const fd = new FormData();
    fd.append('modelId', params.modelId);
    fd.append('mode', params.mode);
    fd.append('prompt', params.prompt);
    if (params.negativePrompt) fd.append('negativePrompt', params.negativePrompt);
    if (params.aspectRatio) fd.append('aspectRatio', params.aspectRatio);
    if (params.durationSec !== undefined) fd.append('durationSec', String(params.durationSec));
    if (params.steps !== undefined) fd.append('steps', String(params.steps));
    if (params.seed !== undefined && params.seed !== null) fd.append('seed', String(params.seed));
    if (params.syncAudio !== undefined) fd.append('syncAudio', String(params.syncAudio));
    if (params.cameraLoraPreset) fd.append('cameraLoraPreset', params.cameraLoraPreset);
    if (params.upscaleFactor !== undefined) fd.append('upscaleFactor', String(params.upscaleFactor));
    if (params.targetFps !== undefined) fd.append('targetFps', String(params.targetFps));
    if (params.deblurStrength !== undefined) fd.append('deblurStrength', String(params.deblurStrength));
    if (params.colorize !== undefined) fd.append('colorize', String(params.colorize));
    if (params.chunkSize !== undefined) fd.append('chunkSize', String(params.chunkSize));
    if (params.azimuth !== undefined) fd.append('azimuth', String(params.azimuth));
    if (params.elevation !== undefined) fd.append('elevation', String(params.elevation));
    if (params.hardness !== undefined) fd.append('hardness', String(params.hardness));
    if (params.relightLook) fd.append('relightLook', params.relightLook);
    if (params.pinnedRouteKey) fd.append('pinnedRouteKey', params.pinnedRouteKey);
    if (Object.keys(adminHeaders).length > 0) {
      if (params.forceRouteKey) fd.append('forceRouteKey', params.forceRouteKey);
      if (params.adminTestRouteKey) fd.append('adminTestRouteKey', params.adminTestRouteKey);
      if (params.adminTestSpaceId) fd.append('adminTestSpaceId', params.adminTestSpaceId);
    }

    if (params.firstFrameFile) {
      fd.append('firstFrame', params.firstFrameFile, params.firstFrameFile.name || 'first.png');
    }
    if (params.lastFrameFile) {
      fd.append('lastFrame', params.lastFrameFile, params.lastFrameFile.name || 'last.png');
    }
    if (params.drivingVideoFile) {
      fd.append('drivingVideo', params.drivingVideoFile, params.drivingVideoFile.name || 'driving.mp4');
    }
    if (params.sourceVideoFile) {
      fd.append('sourceVideo', params.sourceVideoFile, params.sourceVideoFile.name || 'source.mp4');
    }
    if (params.sourceAudioFile) {
      fd.append('sourceAudio', params.sourceAudioFile, params.sourceAudioFile.name || 'audio.wav');
    }

    const mergedHeaders = { ...acceptHeaders, ...adminHeaders };
    return {
      method: 'POST',
      ...(Object.keys(mergedHeaders).length > 0 ? { headers: mergedHeaders } : {}),
      body: fd,
      signal: params.signal,
    };
  }

  const isAdminRequest = Object.keys(adminHeaders).length > 0;
  return {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...acceptHeaders,
      ...adminHeaders,
    },
    body: JSON.stringify({
      modelId: params.modelId,
      mode: params.mode,
      prompt: params.prompt,
      negativePrompt: params.negativePrompt || '',
      aspectRatio: params.aspectRatio || '16:9',
      durationSec: params.durationSec ?? 5,
      steps: params.steps ?? 8,
      seed: params.seed ?? null,
      syncAudio: params.syncAudio ?? true,
      cameraLoraPreset: params.cameraLoraPreset || undefined,
      upscaleFactor: params.upscaleFactor,
      targetFps: params.targetFps,
      deblurStrength: params.deblurStrength,
      colorize: params.colorize,
      chunkSize: params.chunkSize,
      azimuth: params.azimuth,
      elevation: params.elevation,
      hardness: params.hardness,
      relightLook: params.relightLook,
      ...(params.pinnedRouteKey ? { pinnedRouteKey: params.pinnedRouteKey } : {}),
      ...(isAdminRequest && params.forceRouteKey ? { forceRouteKey: params.forceRouteKey } : {}),
      ...(isAdminRequest && params.adminTestRouteKey
        ? { adminTestRouteKey: params.adminTestRouteKey }
        : {}),
      ...(isAdminRequest && params.adminTestSpaceId
        ? { adminTestSpaceId: params.adminTestSpaceId }
        : {}),
    }),
    signal: params.signal,
  };
}

/**
 * Unified Unbroken SSE Streaming execution for AI Video Studio.
 * Sends `Accept: text/event-stream, application/json` to `/studio/video/start`,
 * streams 10s keepalive heartbeats + in-stream token/Space rotations + Free ZeroGPU clamp metadata,
 * and falls back cleanly to `/studio/video/poll` when a JSON jobToken is returned (e.g. external video APIs).
 */
export async function runAiVideoJobWithStream(
  params: StartAiVideoJobParams,
): Promise<PollAiVideoJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );
  const res = await fetch(
    `${workerBase}/studio/video/start`,
    buildAiVideoStartInit(params, adminHeaders, true),
  );

  if (res.ok && isSseContentType(res)) {
    try {
      const payload = await consumeZeroGpuSseResponse<Record<string, unknown>>(res, {
        onHeartbeat: params.onHeartbeat,
        signal: params.signal,
      });
      const resolvedDiag = normalizeVideoDiagnostics(
        payload.adminDiagnostics || payload.diagnostics,
      );
      const videoUrl =
        typeof payload.videoUrl === 'string'
          ? payload.videoUrl
          : typeof payload.mediaUrl === 'string'
            ? payload.mediaUrl
            : undefined;
      const appliedClamp =
        (payload.appliedClamp as PollAiVideoJobResponse['appliedClamp']) ??
        resolvedDiag?.appliedClamp ??
        null;
      return {
        ok: true,
        status: 'completed',
        videoUrl,
        authMode: typeof payload.authMode === 'string' ? payload.authMode : undefined,
        routeKey: (payload.routeKey as string | null) ?? null,
        routeLabel: (payload.routeLabel as string | null) ?? null,
        spaceId: (payload.spaceId as string | null) ?? resolvedDiag?.spaceId ?? null,
        appliedClamp,
        diagnostics: resolvedDiag,
        adminDiagnostics: resolvedDiag,
      };
    } catch (sseErr) {
      if (sseErr instanceof ZeroGpuSseError) {
        const err = new Error(sseErr.message) as Error & {
          diagnostics?: AiVideoJobDiagnostic;
          adminDiagnostics?: AiVideoJobDiagnostic;
        };
        const diag: AiVideoJobDiagnostic = {
          detail: sseErr.adminDetail || sseErr.detail,
          errorDetail: sseErr.adminDetail || sseErr.detail,
        };
        err.diagnostics = diag;
        err.adminDiagnostics = diag;
        throw err;
      }
      throw sseErr;
    }
  }

  const data = await res.json().catch(() => null);
  const resolvedDiag = normalizeVideoDiagnostics(data?.adminDiagnostics || data?.diagnostics);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message || 'تعذر بدء توليد الفيديو حالياً، يرجى تجربة محرك فيديو بديل من القائمة.',
    ) as Error & {
      diagnostics?: AiVideoJobDiagnostic;
      adminDiagnostics?: AiVideoJobDiagnostic;
      routeKey?: string | null;
      routeLabel?: string | null;
      spaceId?: string | null;
    };
    if (resolvedDiag) {
      err.diagnostics = resolvedDiag;
      err.adminDiagnostics = resolvedDiag;
    }
    if (data?.routeKey) err.routeKey = data.routeKey;
    if (data?.routeLabel) err.routeLabel = data.routeLabel;
    if (data?.spaceId) err.spaceId = data.spaceId;
    throw err;
  }

  const startedAt = Date.now();
  const maxWaitMs = 240_000;
  let activeJobToken = String(data.jobToken);
  const startAppliedClamp =
    (data.appliedClamp as PollAiVideoJobResponse['appliedClamp']) ??
    resolvedDiag?.appliedClamp ??
    null;

  while (Date.now() - startedAt < maxWaitMs) {
    if (params.signal?.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    params.onHeartbeat?.({
      elapsedMs: Date.now() - startedAt,
      stage: 'generating',
    });
    const pollRes = await pollAiVideoJob(
      activeJobToken,
      params.signal,
      params.adminEmail,
      params.adminToken,
      params.adminTempHfKey,
    );
    if (pollRes.jobToken && pollRes.jobToken !== activeJobToken) {
      activeJobToken = pollRes.jobToken;
    }
    if (pollRes.status === 'completed' || pollRes.status === 'failed') {
      return {
        ...pollRes,
        appliedClamp: pollRes.appliedClamp ?? startAppliedClamp,
      };
    }
    await new Promise<void>((resolve) => {
      const onAbort = () => {
        clearTimeout(t);
        resolve();
      };
      const t = setTimeout(() => {
        params.signal?.removeEventListener('abort', onAbort);
        resolve();
      }, 2800);
      params.signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  return {
    ok: false,
    status: 'failed',
    message:
      'استغرقت الرندرة وقتاً أطول من المعتاد، جرب محركاً أسرع مثل MiniMax H3 Turbo أو pi-H3.',
    appliedClamp: startAppliedClamp,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}
