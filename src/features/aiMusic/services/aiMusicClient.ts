import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type {
  AceStepTaskType,
  AiMusicJobDiagnostic,
  AiMusicModelId,
} from '../types/aiMusic.types';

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
  signal?: AbortSignal;
}

export interface StartAiMusicJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  diagnostics?: AiMusicJobDiagnostic;
}

export interface PollAiMusicJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  audioUrl?: string;
  secondaryAudioUrl?: string | null;
  allAudioUrls: string[];
  message?: string;
  diagnostics?: AiMusicJobDiagnostic;
}

export async function startAiMusicJob(
  params: StartAiMusicJobParams,
): Promise<StartAiMusicJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;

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

  const res = await fetch(`${workerBase}/studio/audio-ai/start`, {
    method: 'POST',
    body: fd,
    signal: params.signal,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    throw new Error(
      data?.message ||
        'تعذر بدء التوليد الموسيقي حالياً، يرجى تجربة محرك بديل من القائمة.',
    );
  }

  return {
    ok: true,
    jobToken: String(data.jobToken),
    status: String(data.status || 'pending'),
    message: data.message,
    diagnostics: data.diagnostics || data.adminDiagnostics,
  };
}

export async function pollAiMusicJob(
  jobToken: string,
  signal?: AbortSignal,
): Promise<PollAiMusicJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const res = await fetch(
    `${workerBase}/studio/audio-ai/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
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

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    audioUrl: primaryAudioUrl,
    secondaryAudioUrl:
      typeof data.secondaryAudioUrl === 'string'
        ? data.secondaryAudioUrl
        : allAudioUrls[1] || null,
    allAudioUrls,
    message: data.message,
    diagnostics: data.diagnostics || data.adminDiagnostics,
  };
}
