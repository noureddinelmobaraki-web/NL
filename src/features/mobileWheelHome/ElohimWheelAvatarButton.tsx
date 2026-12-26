/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight close-up Elohim avatar button for the World Wheel topbar and
 * overlay. Renders an instant static face-zoom poster and lazily streams one
 * randomized mini-atlas clip via a ref-only rAF loop when eligible.
 */

import { useEffect, useRef, useState } from 'react';
import { useGlassTier } from '../../core/glassTier';
import { getNetworkPolicy } from '../../utils/networkPolicy';
import {
  clearBakedFaceAtlasCache,
  evaluateWheelAvatarEligibility,
  loadBakedFaceAtlas,
  pickNextWheelAvatarClip,
  readIsCompactMobile,
  type BakedFaceAtlas,
} from './elohimWheelAvatarEngine';

const AVATAR_HOLD_PAUSE_MS = 1400;

export interface ElohimWheelAvatarButtonProps {
  readonly variant: 'overlay' | 'topbar';
  readonly active: boolean;
  readonly onClick: () => void;
}

function readPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function drawAtlasTile(
  ctx: CanvasRenderingContext2D,
  atlas: BakedFaceAtlas,
  frameIdx: number,
): void {
  const col = frameIdx % atlas.cols;
  const row = Math.floor(frameIdx / atlas.cols);
  ctx.clearRect(0, 0, atlas.tileSize, atlas.tileSize);
  ctx.drawImage(
    atlas.canvas,
    col * atlas.tileSize,
    row * atlas.tileSize,
    atlas.tileSize,
    atlas.tileSize,
    0,
    0,
    atlas.tileSize,
    atlas.tileSize,
  );
}

export function ElohimWheelAvatarButton({
  variant,
  active,
  onClick,
}: ElohimWheelAvatarButtonProps) {
  const glassTier = useGlassTier();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [atlasReady, setAtlasReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(readPrefersReducedMotion);
  const [isCompactMobile, setIsCompactMobile] = useState<boolean>(readIsCompactMobile);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );

  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const syncVisibility = () => {
      const visible = !document.hidden;
      setIsTabVisible(visible);
      if (!visible && glassTier === 'frost') {
        clearBakedFaceAtlasCache();
      }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [active, glassTier]);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReducedMotion(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    return undefined;
  }, [active]);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mqCompact = window.matchMedia('(max-width: 767px)');
    const mqCoarse = window.matchMedia('(pointer: coarse)');
    const handleChange = () => setIsCompactMobile(mqCompact.matches || mqCoarse.matches);
    handleChange();
    if (typeof mqCompact.addEventListener === 'function' && typeof mqCoarse.addEventListener === 'function') {
      mqCompact.addEventListener('change', handleChange);
      mqCoarse.addEventListener('change', handleChange);
      return () => {
        mqCompact.removeEventListener('change', handleChange);
        mqCoarse.removeEventListener('change', handleChange);
      };
    }
    return undefined;
  }, [active]);

  const isButtonActive = active && isTabVisible;
  const canAnimate = evaluateWheelAvatarEligibility({
    isVisible: isButtonActive,
    network: getNetworkPolicy(),
    glassTier,
    reducedMotion,
    isCompactMobile,
  });

  useEffect(() => {
    if (!canAnimate) {
      setAtlasReady(false);
      if (glassTier === 'frost' && !isTabVisible) {
        clearBakedFaceAtlasCache();
      }
      return undefined;
    }

    const clipId = pickNextWheelAvatarClip();
    if (!clipId) return undefined;

    const controller = new AbortController();
    let rafId = 0;
    let cancelled = false;

    void loadBakedFaceAtlas(clipId, glassTier, controller.signal).then((atlas) => {
      if (cancelled || controller.signal.aborted || !atlas) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = atlas.tileSize;
      canvas.height = atlas.tileSize;
      drawAtlasTile(ctx, atlas, 0);
      setAtlasReady(true);

      const minFrameGapMs = glassTier === 'liquid' ? 1000 / 12 : 1000 / 10;
      const cycleMs = atlas.durationMs + AVATAR_HOLD_PAUSE_MS;
      const startTs = performance.now();
      let lastDrawTs = startTs;
      let lastDrawnFrame = 0;

      const tick = (now: number): void => {
        if (cancelled || controller.signal.aborted) return;
        const elapsed = (now - startTs) % cycleMs;
        const targetFrame =
          elapsed < atlas.durationMs
            ? Math.min(
                atlas.frames - 1,
                Math.floor((elapsed / atlas.durationMs) * atlas.frames),
              )
            : 0;

        if (targetFrame !== lastDrawnFrame && now - lastDrawTs >= minFrameGapMs) {
          drawAtlasTile(ctx, atlas, targetFrame);
          lastDrawnFrame = targetFrame;
          lastDrawTs = now;
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    });

    return () => {
      cancelled = true;
      controller.abort();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      setAtlasReady(false);
      if (glassTier === 'frost' && typeof document !== 'undefined' && document.hidden) {
        clearBakedFaceAtlasCache();
      }
    };
  }, [canAnimate, glassTier, isTabVisible]);

  return (
    <button
      type="button"
      data-compact-touch="true"
      data-active={isButtonActive ? 'true' : 'false'}
      className={
        variant === 'overlay'
          ? 'mwh-elohim-glass-btn mwh-elohim-glass-btn--overlay'
          : 'mwh-top-btn mwh-elohim-glass-btn'
      }
      aria-label="Open Elohim Concierge"
      title="Elohim Concierge"
      onClick={onClick}
    >
      <span className="mwh-elohim-glass-avatar-frame" aria-hidden="true">
        <img
          src="/assets/elohim/base_idle.webp"
          alt=""
          className="mwh-elohim-glass-avatar"
          draggable={false}
        />
        {canAnimate && (
          <canvas
            ref={canvasRef}
            className={
              atlasReady
                ? 'mwh-elohim-glass-canvas is-ready'
                : 'mwh-elohim-glass-canvas'
            }
            aria-hidden="true"
          />
        )}
      </span>
    </button>
  );
}
