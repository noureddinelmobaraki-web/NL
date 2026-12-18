import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { normalizeReferenceAudioToWav } from '../utils/referenceAudioWavNormalizer';
import type {
  EmotionVectorValues,
  ExternalVoiceProviderKey,
  VoiceCloneJobDiagnostic,
  VoiceCloningModelId,
} from '../types/voiceCloning.types';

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

function normalizeVoiceDiagnostics(raw: unknown): VoiceCloneJobDiagnostic | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const detailStr =
    typeof d.detail === 'string' && d.detail.trim()
      ? d.detail.trim()
      : typeof d.errorDetail === 'string' && d.errorDetail.trim()
        ? d.errorDetail.trim()
        : undefined;
  return {
    ...(d as VoiceCloneJobDiagnostic),
    ...(detailStr ? { detail: detailStr, errorDetail: detailStr } : {}),
  };
}

export interface StartVoiceCloneJobParams {
  modelId: VoiceCloningModelId;
  text: string;
  referenceAudioBlob?: Blob | File | null;
  referenceTranscript?: string;
  language?: string;
  speed?: number;
  exaggeration?: number;
  cfgWeight?: number;
  temperature?: number;
  instructPrompt?: string;
  emotionVectors?: EmotionVectorValues;
  emotionAudioBlob?: Blob | File | null;
  cachedProviderVoiceId?: string;
  persistVoiceProfile?: boolean;
  profileName?: string;
  pinnedRouteKey?: string;
  forceRouteKey?: string;
  adminTestRouteKey?: string;
  adminTestSpaceId?: string;
  adminEmail?: string | null;
  adminToken?: string | null;
  adminTempHfKey?: string | null;
  signal?: AbortSignal;
}

export interface StartVoiceCloneJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  providerKey?: ExternalVoiceProviderKey;
  providerVoiceId?: string;
  diagnostics?: VoiceCloneJobDiagnostic;
  adminDiagnostics?: VoiceCloneJobDiagnostic;
}

export interface PollVoiceCloneJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  jobToken?: string;
  authMode?: string;
  switchedFromSlot?: string;
  audioUrl?: string;
  message?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  providerKey?: ExternalVoiceProviderKey;
  providerVoiceId?: string;
  diagnostics?: VoiceCloneJobDiagnostic;
  adminDiagnostics?: VoiceCloneJobDiagnostic;
}

export async function startVoiceCloneJob(
  params: StartVoiceCloneJobParams,
): Promise<StartVoiceCloneJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;

  const fd = new FormData();
  fd.append('modelId', params.modelId);
  fd.append('text', params.text);
  if (params.referenceTranscript) {
    fd.append('referenceTranscript', params.referenceTranscript);
  }
  if (params.language) {
    fd.append('language', params.language);
  }
  if (params.speed !== undefined) {
    fd.append('speed', String(params.speed));
  }
  if (params.exaggeration !== undefined) {
    fd.append('exaggeration', String(params.exaggeration));
  }
  if (params.cfgWeight !== undefined) {
    fd.append('cfgWeight', String(params.cfgWeight));
  }
  if (params.temperature !== undefined) {
    fd.append('temperature', String(params.temperature));
  }
  if (params.instructPrompt) {
    fd.append('instructPrompt', params.instructPrompt);
  }
  if (params.emotionVectors) {
    fd.append('emotionVectors', JSON.stringify(params.emotionVectors));
  }
  if (params.cachedProviderVoiceId) {
    fd.append('cachedProviderVoiceId', params.cachedProviderVoiceId);
  }
  if (params.persistVoiceProfile) {
    fd.append('persistVoiceProfile', 'true');
  }
  if (params.profileName) {
    fd.append('profileName', params.profileName);
  }
  // Normalize every reference audio upload/recording to clean Mono 24kHz 16-bit PCM WAV
  if (params.referenceAudioBlob && !params.cachedProviderVoiceId) {
    const cleanWavFile = await normalizeReferenceAudioToWav(params.referenceAudioBlob);
    fd.append('referenceAudio', cleanWavFile, cleanWavFile.name || 'reference_clean.wav');
  }
  if (params.emotionAudioBlob) {
    const cleanEmotionWav = await normalizeReferenceAudioToWav(params.emotionAudioBlob);
    fd.append('emotionAudio', cleanEmotionWav, cleanEmotionWav.name || 'emotion_clean.wav');
  }

  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );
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

  const res = await fetch(`${workerBase}/studio/voice-clone/start`, {
    method: 'POST',
    ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
    body: fd,
    signal: params.signal,
  });

  const data = await res.json().catch(() => null);
  const resolvedDiag = normalizeVoiceDiagnostics(data?.adminDiagnostics || data?.diagnostics);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message ||
        'تعذر بدء استنساخ الصوت حالياً، يرجى تجربة محرك بديل من القائمة.',
    ) as Error & {
      diagnostics?: VoiceCloneJobDiagnostic;
      adminDiagnostics?: VoiceCloneJobDiagnostic;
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
    ...(data as StartVoiceCloneJobResponse),
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}

export async function pollVoiceCloneJob(
  jobToken: string,
  signal?: AbortSignal,
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
): Promise<PollVoiceCloneJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const adminHeaders = resolveSignedInAdminHeaders(adminEmail, adminToken, adminTempHfKey);
  const res = await fetch(
    `${workerBase}/studio/voice-clone/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      signal,
    },
  );
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error('تعذر قراءة حالة استنساخ الصوت.');
  }
  const rawStatus = String(data.status || '').toLowerCase();
  const normalizedStatus: PollVoiceCloneJobResponse['status'] =
    rawStatus === 'complete' || rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'failed'
        ? 'failed'
        : 'polling';
  const resolvedDiag = normalizeVoiceDiagnostics(data.adminDiagnostics || data.diagnostics);

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    jobToken: typeof data.jobToken === 'string' && data.jobToken.trim() ? data.jobToken.trim() : undefined,
    authMode: typeof data.authMode === 'string' ? data.authMode : undefined,
    switchedFromSlot: typeof data.switchedFromSlot === 'string' ? data.switchedFromSlot : undefined,
    audioUrl: data.audioUrl || data.mediaUrl || undefined,
    message: data.message,
    routeKey: data.routeKey ?? null,
    routeLabel: data.routeLabel ?? null,
    spaceId: data.spaceId ?? resolvedDiag?.spaceId ?? null,
    providerKey: data.providerKey,
    providerVoiceId: data.providerVoiceId,
    diagnostics: resolvedDiag,
    adminDiagnostics: resolvedDiag,
  };
}
