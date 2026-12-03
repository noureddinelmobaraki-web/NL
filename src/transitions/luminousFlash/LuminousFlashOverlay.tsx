import { useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { flashController } from './flashController';
import { useLuminousFlashState } from './useLuminousFlash';

export function LuminousFlashOverlay() {
  const flash = useLuminousFlashState();
  const veilRef = useRef<HTMLDivElement | null>(null);

  const isActive = flash.phase !== 'idle';

  useEffect(() => {
    const el = veilRef.current;
    if (!el || !isActive) return undefined;
    const seq = flash.seq;
    const onEnd = (e: Event) => {
      if (e.target === el) {
        flashController.notifyAnimationEnd(seq);
      }
    };
    el.addEventListener('animationend', onEnd);
    return () => {
      el.removeEventListener('animationend', onEnd);
    };
  }, [isActive, flash.seq]);

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  if (flash.phase === 'idle') {
    return null;
  }

  const rootStyle = {
    ['--nl-flash-x' as string]: `${flash.originX.toFixed(2)}%`,
    ['--nl-flash-y' as string]: `${flash.originY.toFixed(2)}%`,
  } as CSSProperties;

  return createPortal(
    <div
      key={flash.seq}
      className="nl-luminous-flash-overlay"
      data-luminous-flash={flash.phase}
      aria-hidden="true"
      style={rootStyle}
    >
      <div ref={veilRef} className="nl-luminous-flash-veil" />
      <div className="nl-luminous-flash-bloom" />
      <div className="nl-luminous-flash-sheen" />
    </div>,
    document.body,
  );
}
