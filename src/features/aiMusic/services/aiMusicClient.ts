import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type { ZeroGpuHeartbeatInfo } from '../../shared/zeroGpuBatchQueue';
import {
  consumeZeroGpuSseResponse,
  isSseContentType,
  ZeroGpuSseError,
} from '../../shared/zeroGpuSseClient';
import type {
  AceStepTaskType,
  AiMusicJobDiagnostic,
  AiMusicModelId,
} from '../types/aiMusic.types';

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

function normalizeMusicDiagnostics(raw: unknown): AiMusicJobDiagnostic | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const detailStr =
    typeof d.detail === 'string' && d.detail.trim()
      ? d.detail.trim()
      : typeof d.errorDetail === 'string' && d.errorDetail.trim()
        ? d.errorDetail.trim()
        : undefined;
  return {
    ...(d as AiMusicJobDiagnostic),
    ...(detailStr ? { detail: detailStr, errorDetail: detailStr } : {}),
  };
}

export interface StartAiMusicJobParams {
  modelId: AiMusicModelId;
  stylePrompt: string;
  lyrics?: string;
  durationSec?: number;
  bpm?: number;
  musicalKey?: string;
  timeSignature?: string;
  taskType?: AceStepTaskType;
  pitchShift?: number;
  autoF0?: boolean;
  guidanceScale?: number;
  steps?: number;
  sourceAudioFile?: Blob | File | null;
  referenceAudioFile?: Blob | File | null;
  melodyAudioFile?: Blob | File | null;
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

export interface StartAiMusicJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  diagnostics?: AiMusicJobDiagnostic;
  adminDiagnostics?: AiMusicJobDiagnostic;
}

export interface PollAiMusicJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  jobToken?: string;
  authMode?: string;
  switchedFromSlot?: string;
  audioUrl?: string;
  secondaryAudioUrl?: string | null;
  allAudioUrls: string[];
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  diagnostics?: AiMusicJobDiagnostic;
  adminDiagnostics?: AiMusicJobDiagnostic;
}

export async function startAiMusicJob(
  params: StartAiMusicJobParams,
): Promise<StartAiMusicJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );

  const fd = new FormData();
  fd.append('task', params.modelId);
  fd.append('modelId', params.modelId);
  fd.append('prompt', params.stylePrompt || 'cinematic studio mix');
  fd.append('stylePrompt', params.stylePrompt || 'cinematic studio mix');

  if (params.lyrics !== undefined) {
    fd.append('lyrics', params.lyrics);
  }
  if (params.durationSec !== undefined) {
    fd.append('durationSec', String(params.durationSec));
  }
  if (params.bpm !== undefined) {
    fd.append('bpm', String(params.bpm));
  }
  if (params.musicalKey) {
    fd.append('musicalKey', params.musicalKey);
  }
  if (params.timeSignature) {
    fd.append('timeSignature', params.timeSignature);
  }
  if (params.taskType) {
    fd.append('taskType', params.taskType);
  }
  if (params.pitchShift !== undefined) {
    fd.append('pitchShift', String(params.pitchShift));
  }
  if (params.autoF0 !== undefined) {
    fd.append('autoF0', String(params.autoF0));
  }
  if (params.guidanceScale !== undefined) {
    fd.append('guidanceScale', String(params.guidanceScale));
  }
  if (params.steps !== undefined) {
    fd.append('steps', String(params.steps));
  }

  if (params.sourceAudioFile) {
    const fileName =
      params.sourceAudioFile instanceof File && params.sourceAudioFile.name
        ? params.sourceAudioFile.name
        : 'source_audio.wav';
    fd.append('sourceAudio', params.sourceAudioFile, fileName);
  }
  if (params.referenceAudioFile) {
    const fileName =
      params.referenceAudioFile instanceof File && params.referenceAudioFile.name
        ? params.referenceAudioFile.name
        : 'reference_vocal.wav';
    fd.append('referenceAudio', params.referenceAudioFile, fileName);
  }
  if (params.melodyAudioFile) {
    const fileName =
      params.melodyAudioFile instanceof File && params.melodyAudioFile.name
        ? params.melodyAudioFile.name
        : 'melody_guide.wav';
    fd.append('melodyAudio', params.melodyAudioFile, fileName);
  }
  if (params.pinnedRouteKey) {
    fd.append('pinnedRouteKey', params.pinnedRouteKey);
  }
  if (Object.keys(adminHeaders).length > 0) {
    if (params.forceRouteKey) {
      fd.append('forceRouteKey', params.forceRouteKey);
    }
    if (params.adminTestRouteKey) {
      fd.append('adminTestRouteKey', params.adminTestRouteKey);
    }
    if (params.adminTestSpaceId) {
      fd.append('adminTestSpaceId', params.adminTestSpaceId);
    }
  }

  const res = await fetch(`${workerBase}/studio/audio-ai/start`, {
    method: 'POST',
    ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
    body: fd,
    signal: params.signal,
  });

  const data = await res.json().catch(() => null);
  const resolvedDiag = normalizeMusicDiagnostics(data?.adminDiagnostics || data?.diagnostics);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message ||
        'تعذر بدء التوليد الموسيقي حالياً، يرجى تجربة محرك بديل من القائمة.',
    ) as Error & {
      diagnostics?: AiMusicJobDiagnostic;
      adminDiagnostics?: AiMusicJobDiagnostic;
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
    ok: true,
    jobToken: String(data.jobToken),
    status: String(data.status || 'pending'),
    message: data.message,
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}

export async function pollAiMusicJob(
  jobToken: string,
  signal?: AbortSignal,
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
): Promise<PollAiMusicJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(adminEmail, adminToken, adminTempHfKey);
  const res = await fetch(
    `${workerBase}/studio/audio-ai/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      signal,
    },
  );

  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error('تعذر قراءة حالة توليد الأغنية.');
  }

  const rawStatus = String(data.status || '').toLowerCase();
  const normalizedStatus: PollAiMusicJobResponse['status'] =
    rawStatus === 'complete' || rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'failed'
        ? 'failed'
        : 'polling';

  const primaryAudioUrl: string | undefined =
    data.audioUrl || data.mediaUrl || undefined;
  const allAudioUrls: string[] = Array.isArray(data.allAudioUrls)
    ? data.allAudioUrls
    : Array.isArray(data.mediaUrls)
      ? data.mediaUrls
      : primaryAudioUrl
        ? [primaryAudioUrl]
        : [];
  const resolvedDiag = normalizeMusicDiagnostics(data.adminDiagnostics || data.diagnostics);

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    jobToken: typeof data.jobToken === 'string' && data.jobToken.trim() ? data.jobToken.trim() : undefined,
    authMode: typeof data.authMode === 'string' ? data.authMode : undefined,
    switchedFromSlot: typeof data.switchedFromSlot === 'string' ? data.switchedFromSlot : undefined,
    audioUrl: primaryAudioUrl,
    secondaryAudioUrl:
      typeof data.secondaryAudioUrl === 'string'
        ? data.secondaryAudioUrl
        : allAudioUrls[1] || null,
    allAudioUrls,
    message: data.message,
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}

function buildAiMusicFormData(
  params: StartAiMusicJobParams,
  hasAdminHeaders: boolean,
): FormData {
  const fd = new FormData();
  fd.append('task', params.modelId);
  fd.append('modelId', params.modelId);
  fd.append('prompt', params.stylePrompt || 'cinematic studio mix');
  fd.append('stylePrompt', params.stylePrompt || 'cinematic studio mix');

  if (params.lyrics !== undefined) fd.append('lyrics', params.lyrics);
  if (params.durationSec !== undefined) fd.append('durationSec', String(params.durationSec));
  if (params.bpm !== undefined) fd.append('bpm', String(params.bpm));
  if (params.musicalKey) fd.append('musicalKey', params.musicalKey);
  if (params.timeSignature) fd.append('timeSignature', params.timeSignature);
  if (params.taskType) fd.append('taskType', params.taskType);
  if (params.pitchShift !== undefined) fd.append('pitchShift', String(params.pitchShift));
  if (params.autoF0 !== undefined) fd.append('autoF0', String(params.autoF0));
  if (params.guidanceScale !== undefined) fd.append('guidanceScale', String(params.guidanceScale));
  if (params.steps !== undefined) fd.append('steps', String(params.steps));

  if (params.sourceAudioFile) {
    const fileName =
      params.sourceAudioFile instanceof File && params.sourceAudioFile.name
        ? params.sourceAudioFile.name
        : 'source_audio.wav';
    fd.append('sourceAudio', params.sourceAudioFile, fileName);
  }
  if (params.referenceAudioFile) {
    const fileName =
      params.referenceAudioFile instanceof File && params.referenceAudioFile.name
        ? params.referenceAudioFile.name
        : 'reference_vocal.wav';
    fd.append('referenceAudio', params.referenceAudioFile, fileName);
  }
  if (params.melodyAudioFile) {
    const fileName =
      params.melodyAudioFile instanceof File && params.melodyAudioFile.name
        ? params.melodyAudioFile.name
        : 'melody_guide.wav';
    fd.append('melodyAudio', params.melodyAudioFile, fileName);
  }
  if (params.pinnedRouteKey) fd.append('pinnedRouteKey', params.pinnedRouteKey);
  if (hasAdminHeaders) {
    if (params.forceRouteKey) fd.append('forceRouteKey', params.forceRouteKey);
    if (params.adminTestRouteKey) fd.append('adminTestRouteKey', params.adminTestRouteKey);
    if (params.adminTestSpaceId) fd.append('adminTestSpaceId', params.adminTestSpaceId);
  }
  return fd;
}

/**
 * Unified Unbroken SSE Streaming execution for AI Music Studio.
 * Sends `Accept: text/event-stream, application/json` to `/studio/audio-ai/start`,
 * streams 10s keepalive heartbeats + in-stream token/Space rotation updates,
 * and gracefully falls back to `/studio/audio-ai/poll` if a legacy JSON response is returned.
 */
export async function runAiMusicJobWithStream(
  params: StartAiMusicJobParams,
): Promise<PollAiMusicJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );
  const fd = buildAiMusicFormData(params, Object.keys(adminHeaders).length > 0);

  const res = await fetch(`${workerBase}/studio/audio-ai/start`, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream, application/json',
      ...adminHeaders,
    },
    body: fd,
    signal: params.signal,
  });

  if (res.ok && isSseContentType(res)) {
    try {
      const payload = await consumeZeroGpuSseResponse<Record<string, unknown>>(res, {
        onHeartbeat: params.onHeartbeat,
        signal: params.signal,
      });
      const primaryAudioUrl =
        typeof payload.audioUrl === 'string'
          ? payload.audioUrl
          : typeof payload.mediaUrl === 'string'
            ? payload.mediaUrl
            : undefined;
      const allAudioUrls = Array.isArray(payload.allAudioUrls)
        ? (payload.allAudioUrls as string[])
        : Array.isArray(payload.mediaUrls)
          ? (payload.mediaUrls as string[])
          : primaryAudioUrl
            ? [primaryAudioUrl]
            : [];
      const resolvedDiag = normalizeMusicDiagnostics(
        payload.adminDiagnostics || payload.diagnostics,
      );
      return {
        ok: true,
        status: 'completed',
        audioUrl: primaryAudioUrl,
        secondaryAudioUrl:
          typeof payload.secondaryAudioUrl === 'string'
            ? payload.secondaryAudioUrl
            : allAudioUrls[1] || null,
        allAudioUrls,
        authMode: typeof payload.authMode === 'string' ? payload.authMode : undefined,
        routeKey: (payload.routeKey as string | null) ?? null,
        routeLabel: (payload.routeLabel as string | null) ?? null,
        spaceId: (payload.spaceId as string | null) ?? resolvedDiag?.spaceId ?? null,
        diagnostics: resolvedDiag,
        adminDiagnostics: resolvedDiag,
      };
    } catch (sseErr) {
      if (sseErr instanceof ZeroGpuSseError) {
        const err = new Error(sseErr.message) as Error & {
          diagnostics?: AiMusicJobDiagnostic;
          adminDiagnostics?: AiMusicJobDiagnostic;
        };
        const diag: AiMusicJobDiagnostic = {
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
  const resolvedDiag = normalizeMusicDiagnostics(data?.adminDiagnostics || data?.diagnostics);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message ||
        'تعذر بدء التوليد الموسيقي حالياً، يرجى تجربة محرك بديل من القائمة.',
    ) as Error & {
      diagnostics?: AiMusicJobDiagnostic;
      adminDiagnostics?: AiMusicJobDiagnostic;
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

  // Legacy JSON fallback polling loop (75s Worker poll window)
  const startedAt = Date.now();
  const maxWaitMs = 240_000;
  let activeJobToken = String(data.jobToken);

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
    const pollRes = await pollAiMusicJob(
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
      return pollRes;
    }
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 2500);
      params.signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          resolve();
        },
        { once: true },
      );
    });
  }

  return {
    ok: false,
    status: 'failed',
    allAudioUrls: [],
    message:
      'انتهت مهلة الانتظار، يرجى تجربة محرك أسرع مثل DiffRhythm أو تقليل مدة الأغنية.',
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}
