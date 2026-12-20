/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V5.5 Ultra-Soft Live-Masked Negative-Color Worm/Ribbon Trail clipped inside
 * Elohim's live body + WebGL hair silhouette via single `destination-in` pass.
 */

import { type RefObject, useCallback, useEffect, useRef } from 'react';

interface TrailPoint { x: number; y: number; t: number; }
interface CachedBounds { left: number; top: number; width: number; height: number; }
interface MaskState { hairStackReady: boolean; isHairWebGLActive: boolean; isBaldActive: boolean; }

export interface UseElohimNegativeTrailOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  rigRef: RefObject<HTMLDivElement | null>;
  baseImgRef: RefObject<HTMLImageElement | null>;
  baldImgRef: RefObject<HTMLImageElement | null>;
  hairImgRef: RefObject<HTMLImageElement | null>;
  hairCanvasRef: RefObject<HTMLCanvasElement | null>;
  hairStackReady: boolean;
  isHairWebGLActive: boolean;
  isBaldActive: boolean;
  isTouchReactionActive: boolean;
  enabled: boolean;
}

export interface UseElohimNegativeTrailResult {
  suppressTrail: (durationMs?: number) => void;
}

const W = 264;
const H = 320;
const BRUSH_SIZE = 48;
const MAX_POINTS = 22;
const LIFE_MS = 460;
const IDLE_STOP_MS = 500;
const HEAD_R = 20;
const TAIL_R = 3.5;
const DEADZONE_PX = 12;

function createSoftBrushCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const brush = document.createElement('canvas');
  brush.width = BRUSH_SIZE; brush.height = BRUSH_SIZE;
  const bCtx = brush.getContext('2d');
  if (!bCtx) return null;
  const half = BRUSH_SIZE / 2;
  const grad = bCtx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  bCtx.fillStyle = grad;
  bCtx.fillRect(0, 0, BRUSH_SIZE, BRUSH_SIZE);
  return brush;
}

function isDrawableImg(img: HTMLImageElement | null): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

function stampSoft(
  ctx: CanvasRenderingContext2D, brush: HTMLCanvasElement | null,
  x: number, y: number, radius: number, alpha: number,
): void {
  if (radius <= 0.5 || alpha <= 0.01) return;
  ctx.globalAlpha = alpha;
  if (brush) { ctx.drawImage(brush, x - radius, y - radius, radius * 2, radius * 2); return; }
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
}

function renderTrailStroke(
  ctx: CanvasRenderingContext2D, brush: HTMLCanvasElement | null, live: TrailPoint[], now: number,
): void {
  const n = live.length;
  if (n === 1) {
    const life = Math.max(0, 1 - (now - live[0].t) / LIFE_MS);
    stampSoft(ctx, brush, live[0].x, live[0].y, HEAD_R * (0.45 + 0.55 * life), life * 0.92);
    return;
  }
  for (let i = 0; i < n - 1; i++) {
    const p0 = live[i]; const p1 = live[i + 1];
    const life = Math.max(0, 1 - (now - p1.t) / LIFE_MS);
    const frac = (i + 1) / (n - 1);
    const radius = (TAIL_R + (HEAD_R - TAIL_R) * frac) * (0.4 + 0.6 * life);
    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const steps = Math.max(1, Math.min(10, Math.ceil(dist / Math.max(2.8, radius * 0.34))));
    const alpha = Math.min(0.88, life * (0.42 + 0.46 * frac));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      stampSoft(ctx, brush, p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, radius, alpha);
    }
  }
}

function compositeLiveMask(
  ctx: CanvasRenderingContext2D, maskCanvas: HTMLCanvasElement, maskCtx: CanvasRenderingContext2D | null,
  st: MaskState, baseImg: HTMLImageElement | null, baldImg: HTMLImageElement | null,
  hairImg: HTMLImageElement | null, hairCanvas: HTMLCanvasElement | null,
): void {
  if (maskCtx && st.hairStackReady && isDrawableImg(baldImg)) {
    maskCtx.clearRect(0, 0, W, H);
    maskCtx.drawImage(baldImg, 0, 0, W, H);
    if (!st.isBaldActive) {
      if (st.isHairWebGLActive && hairCanvas && hairCanvas.width > 0) maskCtx.drawImage(hairCanvas, 0, 0, W, H);
      else if (isDrawableImg(hairImg)) maskCtx.drawImage(hairImg, 0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 1;
    ctx.drawImage(maskCanvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    return;
  }
  const fallback = st.isBaldActive && isDrawableImg(baldImg) ? baldImg : baseImg;
  if (isDrawableImg(fallback)) {
    ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 1;
    ctx.drawImage(fallback, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
}

export function useElohimNegativeTrail({
  canvasRef, rigRef, baseImgRef, baldImgRef, hairImgRef, hairCanvasRef,
  hairStackReady, isHairWebGLActive, isBaldActive, isTouchReactionActive, enabled,
}: UseElohimNegativeTrailOptions): UseElohimNegativeTrailResult {
  const stateRef = useRef<MaskState>({ hairStackReady, isHairWebGLActive, isBaldActive });
  const suppressedUntilRef = useRef(0);
  const clearFnRef = useRef<(() => void) | null>(null);

  useEffect(() => { stateRef.current = { hairStackReady, isHairWebGLActive, isBaldActive }; }, [hairStackReady, isHairWebGLActive, isBaldActive]);
  useEffect(() => { if (isTouchReactionActive) clearFnRef.current?.(); }, [isTouchReactionActive]);

  const suppressTrail = useCallback((durationMs = 450) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    suppressedUntilRef.current = Math.max(suppressedUntilRef.current, now + durationMs);
    clearFnRef.current?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; const rigEl = rigRef.current;
    if (typeof window === 'undefined' || !canvas || !rigEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (!enabled) { ctx.clearRect(0, 0, W, H); return; }

    const brush = createSoftBrushCanvas();
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = W; maskCanvas.height = H;
    const maskCtx = maskCanvas.getContext('2d');

    const ring: TrailPoint[] = Array.from({ length: MAX_POINTS }, () => ({ x: 0, y: 0, t: -1 }));
    const live: TrailPoint[] = [];
    let writeIdx = 0; let rafId = 0; let lastMoveAt = 0; let boundsDirty = true;
    let bounds: CachedBounds = { left: 0, top: 0, width: 0, height: 0 };
    let activeDrag: { id: number; ax: number; ay: number; unlocked: boolean } | null = null;
    let hoverAnchor: { x: number; y: number } | null = null;

    const markDirty = () => { boundsDirty = true; };
    const stopAndClear = () => {
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      for (let i = 0; i < MAX_POINTS; i++) ring[i].t = -1;
      activeDrag = null;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
    };
    clearFnRef.current = stopAndClear;

    const draw = (now: number) => {
      if (document.hidden || now < suppressedUntilRef.current) { stopAndClear(); return; }
      live.length = 0;
      for (let i = 0; i < MAX_POINTS; i++) {
        const pt = ring[(writeIdx + i) % MAX_POINTS];
        if (pt.t >= 0 && now - pt.t < LIFE_MS) live.push(pt);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
      if (live.length === 0 || now - lastMoveAt > IDLE_STOP_MS) { rafId = 0; return; }
      renderTrailStroke(ctx, brush, live, now);
      compositeLiveMask(ctx, maskCanvas, maskCtx, stateRef.current, baseImgRef.current, baldImgRef.current, hairImgRef.current, hairCanvasRef.current);
      rafId = window.requestAnimationFrame(draw);
    };

    const push = (cx: number, cy: number) => {
      const now = performance.now();
      if (document.hidden || now < suppressedUntilRef.current) return;
      if (boundsDirty || bounds.width <= 0) {
        const r = rigEl.getBoundingClientRect();
        bounds = { left: r.left, top: r.top, width: r.width, height: r.height };
        boundsDirty = false;
      }
      const { left, top, width, height } = bounds;
      if (width <= 0 || height <= 0 || cx < left || cx > left + width || cy < top || cy > top + height) return;
      const slot = ring[writeIdx];
      slot.x = ((cx - left) / width) * W; slot.y = ((cy - top) / height) * H; slot.t = now;
      writeIdx = (writeIdx + 1) % MAX_POINTS; lastMoveAt = now;
      if (!rafId) rafId = window.requestAnimationFrame(draw);
    };

    const onDown = (e: PointerEvent) => { activeDrag = { id: e.pointerId, ax: e.clientX, ay: e.clientY, unlocked: false }; hoverAnchor = null; };
    const onMove = (e: PointerEvent) => {
      if (activeDrag && activeDrag.id === e.pointerId) {
        if (!activeDrag.unlocked) {
          if (Math.hypot(e.clientX - activeDrag.ax, e.clientY - activeDrag.ay) <= DEADZONE_PX) return;
          activeDrag.unlocked = true;
        }
        push(e.clientX, e.clientY); return;
      }
      if (e.pointerType !== 'mouse') return;
      if (!hoverAnchor) { hoverAnchor = { x: e.clientX, y: e.clientY }; return; }
      if (Math.hypot(e.clientX - hoverAnchor.x, e.clientY - hoverAnchor.y) <= DEADZONE_PX && !rafId) return;
      hoverAnchor.x = e.clientX; hoverAnchor.y = e.clientY;
      push(e.clientX, e.clientY);
    };
    const onEnd = (e: PointerEvent) => { if (activeDrag?.id === e.pointerId) activeDrag = null; };
    const onVis = () => { if (document.hidden) stopAndClear(); };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(markDirty) : null;
    ro?.observe(rigEl);
    window.addEventListener('resize', markDirty, { passive: true });
    window.addEventListener('scroll', markDirty, { passive: true, capture: true });
    window.visualViewport?.addEventListener('resize', markDirty);
    window.visualViewport?.addEventListener('scroll', markDirty);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd, { passive: true });
    window.addEventListener('pointercancel', onEnd, { passive: true });
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearFnRef.current = null; ro?.disconnect();
      window.removeEventListener('resize', markDirty); window.removeEventListener('scroll', markDirty, true);
      window.visualViewport?.removeEventListener('resize', markDirty); window.visualViewport?.removeEventListener('scroll', markDirty);
      window.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd); window.removeEventListener('pointercancel', onEnd);
      document.removeEventListener('visibilitychange', onVis); stopAndClear();
    };
  }, [canvasRef, rigRef, baseImgRef, baldImgRef, hairImgRef, hairCanvasRef, enabled]);

  return { suppressTrail };
}
