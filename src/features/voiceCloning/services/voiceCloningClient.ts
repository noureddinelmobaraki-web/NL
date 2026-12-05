import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type {
  EmotionVectorValues,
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
  signal?: AbortSignal;
}

export interface StartVoiceCloneJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  diagnostics?: VoiceCloneJobDiagnostic;
}

export interface PollVoiceCloneJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  audioUrl?: string;
  message?: string;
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
  if (params.referenceAudioBlob) {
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

  return data as StartVoiceCloneJobResponse;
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
  return data as PollVoiceCloneJobResponse;
}
