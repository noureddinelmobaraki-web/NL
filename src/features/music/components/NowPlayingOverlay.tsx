import { useEffect, useRef } from 'react';
import { PlayerScreen } from './PlayerScreen';
import { useDialogA11y } from '../../../hooks/useDialogA11y';

export function NowPlayingOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y({
    active: open,
    onClose,
    containerRef: dialogRef,
    priority: 30,
    layerId: 'music-now-playing-overlay',
  });

  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.body.setAttribute('data-nowplaying-full', 'true');
      return () => {
        document.body.style.overflow = prev;
        document.body.removeAttribute('data-nowplaying-full');
      };
    }
    return undefined;
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
      className="nl-music-overlay fixed inset-0 z-50 h-[100dvh] flex flex-col animate-[nlpUp_0.25s_ease-out]"
    >
      <div className="flex-1 min-h-0">
        <PlayerScreen onClose={onClose} />
      </div>
    </div>
  );
}

export default NowPlayingOverlay;
