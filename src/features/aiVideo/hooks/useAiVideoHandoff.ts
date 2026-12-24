import { useEffect } from 'react';
import { consumeHandoff } from '../../../core/intentHandoffBus';
import type {
  AiVideoHandoffTargetMode,
  PendingAiVideoHandoff,
} from '../services/aiVideoHandoffStore';
import type { AiVideoGenerationMode } from '../types/aiVideo.types';

function mapTargetMode(mode: AiVideoHandoffTargetMode | undefined): AiVideoGenerationMode {
  if (mode === 'upscale') return 'upscale_vfi' as AiVideoGenerationMode;
  if (mode === 'lipsync' || mode === 'first_last' || mode === 't2v' || mode === 'i2v') {
    return mode as AiVideoGenerationMode;
  }
  return 'i2v';
}

async function resolveBlobToFile(
  blobOrFile: Blob | File | undefined,
  url: string | undefined,
  fallbackName: string,
  fallbackMime: string,
): Promise<File | null> {
  if (blobOrFile) {
    if (blobOrFile instanceof File) return blobOrFile;
    return new File([blobOrFile], fallbackName, { type: blobOrFile.type || fallbackMime });
  }
  if (url) {
    const res = await fetch(url);
    const blob = await res.blob();
    return new File([blob], fallbackName, { type: blob.type || fallbackMime });
  }
  return null;
}

export function useAiVideoHandoff(callbacks: {
  onReceiveFirstFrame: (file: File) => void;
  onReceiveLastFrame?: (file: File) => void;
  onReceiveDrivingAudio?: (file: File) => void;
  onReceivePrompt: (prompt: string) => void;
  onSwitchMode: (mode: AiVideoGenerationMode) => void;
  onSelectModelId?: (modelId: string) => void;
  onShowNotice?: (msg: string) => void;
}) {
  useEffect(() => {
    const env = consumeHandoff<PendingAiVideoHandoff>('aiVideo', {
      consumerId: 'ai_video_page',
    });
    const handoff = env?.payload;
    if (!handoff) return;

    let cancelled = false;
    const resolvedMode = mapTargetMode(handoff.targetMode);

    if (handoff.prompt) {
      callbacks.onReceivePrompt(handoff.prompt);
    }
    if (handoff.preferredModelId && callbacks.onSelectModelId) {
      callbacks.onSelectModelId(handoff.preferredModelId);
    }

    void (async () => {
      try {
        const [firstFrame, lastFrame, drivingAudio] = await Promise.all([
          resolveBlobToFile(
            handoff.file ?? handoff.sourceImageBlob,
            handoff.imageUrl ?? handoff.sourceImageUrl,
            'handoff_first_frame.png',
            'image/png',
          ).catch(() => null),
          resolveBlobToFile(
            handoff.endImageBlob,
            handoff.endImageUrl,
            'handoff_last_frame.png',
            'image/png',
          ).catch(() => null),
          resolveBlobToFile(
            handoff.drivingAudioBlob,
            handoff.drivingAudioUrl,
            'handoff_driving_audio.wav',
            'audio/wav',
          ).catch(() => null),
        ]);

        if (cancelled) return;

        if (firstFrame) callbacks.onReceiveFirstFrame(firstFrame);
        if (lastFrame && callbacks.onReceiveLastFrame) callbacks.onReceiveLastFrame(lastFrame);
        if (drivingAudio && callbacks.onReceiveDrivingAudio) {
          callbacks.onReceiveDrivingAudio(drivingAudio);
        }

        if (firstFrame || lastFrame || drivingAudio) {
          callbacks.onSwitchMode(resolvedMode);
          callbacks.onShowNotice?.(
            drivingAudio
              ? 'تم استلام الصوت المرجعي وتفعيل وضع مزامنة الشفاه في استوديو الفيديو.'
              : 'تم استلام الوسائط المرجعية في استوديو الفيديو الذكي.',
          );
        }
      } catch {
        // ignore transient fetch errors
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
