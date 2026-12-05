import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type {
  EmotionVectorValues,
  ExternalVoiceProviderKey,
  VoiceCloneJobDiagnostic,
  VoiceCloningModelId,
} from '../types/voiceCloning.types';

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
  signal?: AbortSignal;
}

export interface StartVoiceCloneJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  providerKey?: ExternalVoiceProviderKey;
  providerVoiceId?: string;
  diagnostics?: VoiceCloneJobDiagnostic;
}

export interface PollVoiceCloneJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  audioUrl?: string;
  message?: string;
  providerKey?: ExternalVoiceProviderKey;
  providerVoiceId?: string;
  diagnostics?: VoiceCloneJobDiagnostic;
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
  // If we already have a cached external provider voice ID on this character profile, skip re-uploading audio
  if (params.referenceAudioBlob && !params.cachedProviderVoiceId) {
    fd.append('referenceAudio', params.referenceAudioBlob, 'reference_voice.wav');
  }
  if (params.emotionAudioBlob) {
    fd.append('emotionAudio', params.emotionAudioBlob, 'emotion_ref.wav');
  }

  const res = await fetch(`${workerBase}/studio/voice-clone/start`, {
    method: 'POST',
    body: fd,
    signal: params.signal,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    throw new Error(
      data?.message ||
        'تعذر بدء استنساخ الصوت حالياً، يرجى تجربة محرك بديل من القائمة.',
    );
  }

  return {
    ...(data as StartVoiceCloneJobResponse),
    diagnostics: data.diagnostics || data.adminDiagnostics,
  };
}

export async function pollVoiceCloneJob(
  jobToken: string,
  signal?: AbortSignal,
): Promise<PollVoiceCloneJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const res = await fetch(
    `${workerBase}/studio/voice-clone/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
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

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    audioUrl: data.audioUrl || data.mediaUrl || undefined,
    message: data.message,
    providerKey: data.providerKey,
    providerVoiceId: data.providerVoiceId,
    diagnostics: data.diagnostics || data.adminDiagnostics,
  };
}
