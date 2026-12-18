/**
 * src/features/liquid-glass/stages/orbs/quadLensGeom.ts
 *
 * Geometry measurement and easing helpers for the WebGL Quad-Lens shader loop.
 */

export interface BubbleGeom {
  x: number;
  y: number;
  hw: number;
  hh: number;
  corner: number;
  wobble: number;
  alpha: number;
}

export function measureBoxFromRect(
  rect: DOMRect | null,
  active: boolean,
  canvasRect: DOMRect,
  dpr: number,
  curr: BubbleGeom,
  isWindowMode: boolean,
  baseWindowCorner: number,
) {
  if (!rect || !active) return curr;
  if (rect.width <= 4 || rect.height <= 4) return curr;
  const x = (rect.left - canvasRect.left + rect.width * 0.5) * dpr;
  const y = (rect.top - canvasRect.top + rect.height * 0.5) * dpr;
  const hw = Math.max(rect.width * 0.5 * dpr, 20);
  const hh = Math.max(rect.height * 0.5 * dpr, 20);
  const corner = isWindowMode
    ? Math.min(baseWindowCorner, Math.min(hw, hh) - 1)
    : Math.min(hw, hh);
  return { ...curr, x, y, hw, hh, corner };
}

export function stepGeom(
  curr: BubbleGeom,
  target: Omit<BubbleGeom, 'wobble' | 'alpha'>,
  targetWobble: number,
  targetAlpha: number,
  init: boolean,
): BubbleGeom {
  if (!init) {
    return {
      x: target.x,
      y: target.y,
      hw: target.hw,
      hh: target.hh,
      corner: target.corner,
      wobble: targetWobble,
      alpha: targetAlpha,
    };
  }
  const ease = 0.18;
  return {
    x: curr.x + (target.x - curr.x) * ease,
    y: curr.y + (target.y - curr.y) * ease,
    hw: curr.hw + (target.hw - curr.hw) * ease,
    hh: curr.hh + (target.hh - curr.hh) * ease,
    corner: curr.corner + (target.corner - curr.corner) * ease,
    wobble: curr.wobble + (targetWobble - curr.wobble) * 0.14,
    alpha: curr.alpha + (targetAlpha - curr.alpha) * 0.16,
  };
}
