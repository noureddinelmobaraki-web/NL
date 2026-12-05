import { useEffect } from 'react';
import { consumePendingAiVideoHandoff } from '../services/aiVideoHandoffStore';
import type { AiVideoGenerationMode } from '../types/aiVideo.types';

export function useAiVideoHandoff(callbacks: {
  onReceiveFirstFrame: (file: File) => void;
  onReceivePrompt: (prompt: string) => void;
  onSwitchMode: (mode: AiVideoGenerationMode) => void;
  onShowNotice?: (msg: string) => void;
}) {
  useEffect(() => {
    const handoff = consumePendingAiVideoHandoff();
    if (!handoff) return;

    if (handoff.prompt) {
      callbacks.onReceivePrompt(handoff.prompt);
    }
    if (handoff.file) {
      callbacks.onReceiveFirstFrame(handoff.file);
      callbacks.onSwitchMode('i2v');
      callbacks.onShowNotice?.(
        'تم استلام الصورة المرجعية من استوديو الصور الذكية وتفعيل وضع تحريك الصورة إلى فيديو (Image-to-Video).',
      );
    } else if (handoff.imageUrl) {
      void fetch(handoff.imageUrl)
        .then((r) => r.blob())
        .then((blob) => {
          const f = new File([blob], 'handoff_image.png', {
            type: blob.type || 'image/png',
          });
          callbacks.onReceiveFirstFrame(f);
          callbacks.onSwitchMode('i2v');
          callbacks.onShowNotice?.(
            'تم استلام الصورة المرجعية وتفعيل وضع تحريك الصورة إلى فيديو.',
          );
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
