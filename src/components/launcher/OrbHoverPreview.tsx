/**
 * Ethereal 144×144 feathered radial procedural preview displayed inside an orbital
 * white orb on hover (`mix-blend-mode: multiply`, soft opacity).
 */

import { memo, useEffect, useRef } from 'react';
import { getCapsuleAnimation, type CapsuleId } from './engines/engineRegistry';
import { applyFeatheredRadialMask } from './engines/capsuleBufferManager';

export interface OrbHoverPreviewProps {
  animId: CapsuleId;
}

const PREVIEW_SIZE = 144;

export const OrbHoverPreview = memo(function OrbHoverPreview({ animId }: OrbHoverPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const engine = getCapsuleAnimation(animId);
    if (!engine) return;
    engine.init();

    let rafId = 0;
    const startMs = performance.now();

    const tick = (nowMs: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const tSec = (nowMs - startMs) * 0.001;
      ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
      engine.draw(ctx, PREVIEW_SIZE, PREVIEW_SIZE, tSec, {
        hover: 1,
        pointerX: 0.5,
        pointerY: 0.5,
        active: true,
      });
      applyFeatheredRadialMask(ctx, PREVIEW_SIZE, 0.16, 0.92);
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [animId]);

  return (
    <canvas
      ref={canvasRef}
      width={PREVIEW_SIZE}
      height={PREVIEW_SIZE}
      className="nl-orb-hover-preview"
      aria-hidden="true"
    />
  );
});
