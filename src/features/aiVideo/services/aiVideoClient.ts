import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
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
}

export interface StartAiVideoJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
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
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}
