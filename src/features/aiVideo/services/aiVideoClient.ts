import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type {
  AiVideoAspectRatio,
  AiVideoGenerationMode,
  AiVideoJobDiagnostic,
  AiVideoModelId,
} from '../types/aiVideo.types';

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
  firstFrameFile?: File | null;
  lastFrameFile?: File | null;
  drivingVideoFile?: File | null;
  sourceVideoFile?: File | null;
  sourceAudioFile?: File | null;
  signal?: AbortSignal;
}

export interface StartAiVideoJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  diagnostics?: AiVideoJobDiagnostic;
}

export interface PollAiVideoJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  videoUrl?: string;
  message?: string;
  diagnostics?: AiVideoJobDiagnostic;
}

export async function startAiVideoJob(
  params: StartAiVideoJobParams,
): Promise<StartAiVideoJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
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
      body: fd,
      signal: params.signal,
    });
  } else {
    res = await fetch(`${workerBase}/studio/video/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
      }),
      signal: params.signal,
    });
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok || !data?.jobToken) {
    throw new Error(
      data?.message || 'تعذر بدء توليد الفيديو حالياً، يرجى تجربة محرك فيديو بديل من القائمة.',
    );
  }

  return data as StartAiVideoJobResponse;
}

export async function pollAiVideoJob(
  jobToken: string,
  signal?: AbortSignal,
): Promise<PollAiVideoJobResponse> {
  const workerBase = WORKER_STUDIO_BASE;
  const res = await fetch(
    `${workerBase}/studio/video/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
      signal,
    },
  );
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error('تعذر قراءة حالة توليد الفيديو.');
  }
  return data as PollAiVideoJobResponse;
}
