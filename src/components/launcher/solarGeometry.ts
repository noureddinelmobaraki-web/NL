/**
 * 3D-tilted Solar Disc projection, Inner Manuscript Core exact ellipse bounds,
 * Viewport-Safe 4-Ring Nested Elliptical Orbits, and Organic Outer Rim Spillover FX.
 */

import type { SolarWedgeSpec } from './solarCatalog';

const TAU = Math.PI * 2;

export interface Point2D {
  x: number;
  y: number;
}

export interface DiscMetrics {
  cx: number;
  cy: number;
  rIn: number;
  rOut: number;
  tiltX: number; // cosine squash factor (e.g. 0.78 on desktop, 0.86 on mobile)
  pTop: Point2D;
  pBot: Point2D;
  pLft: Point2D;
  pRgt: Point2D;
  innerWidth: number;
  innerHeight: number;
}

const DISC_TILT_RAD = 0.58;
const DISC_FOCAL = 1220;

export function liquidOuterOffset(angle: number, timeSec: number): number {
  return (
    Math.sin(angle * 3 + timeSec * 0.95) * 7.5 +
    Math.cos(angle * 5 - timeSec * 0.70) * 4.0
  );
}

/**
 * Exact 3D perspective projection from LiquidOrbit.projectPoint in the approved HTML prototype:
 * - Authentic 3D foreshortening (tilt = 0.58 rad, focal = 1220)
 * - Organic fluid outer rim wave (7.5px + 4.0px) when isOuter === true
 * - Strictly 0 liquidOffset when isOuter === false so VerseManuscriptCore stays 100% flush with zero gap!
 */
export function projectDiscPoint(
  angle: number,
  radius: number,
  _tiltX: number,
  cx: number,
  cy: number,
  timeSec: number,
  isOuter: boolean,
  wallBendAngle = 0,
): Point2D {
  const a = angle + wallBendAngle;
  const r = radius + (isOuter ? liquidOuterOffset(a, timeSec) : 0);
  const x3d = r * Math.cos(a);
  const yRing = r * Math.sin(a);
  const y3d = yRing * Math.cos(DISC_TILT_RAD);
  const z3d = -yRing * Math.sin(DISC_TILT_RAD);
  const scale = DISC_FOCAL / (DISC_FOCAL + z3d);
  return {
    x: cx + x3d * scale,
    y: cy + y3d * scale,
  };
}

/**
 * Organic gently-bowing liquid divider wall between two adjacent wedges (ZERO gap!).
 */
export function sampleCurvedWall(
  disc: DiscMetrics,
  angle: number,
  timeSec: number,
  steps = 6,
): Point2D[] {
  const pts: Point2D[] = [];
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const r = disc.rIn + (disc.rOut - disc.rIn) * u;
    const bend = Math.sin(u * Math.PI) * 0.045 * Math.cos(angle * 2 + timeSec * 0.75);
    const isOuter = k === steps;
    pts.push(projectDiscPoint(angle, r, disc.tiltX, disc.cx, disc.cy, timeSec, isOuter, bend));
  }
  return pts;
}

/**
 * Computes central disc radii and exact 3D-projected inner ellipse bounds
 * (pTop, pBot, pLft, pRgt) so VerseManuscriptCore aligns pixel-for-pixel.
 */
export function computeDiscMetrics(
  viewportW: number,
  viewportH: number,
  isMobile: boolean,
): DiscMetrics {
  const cx = viewportW * 0.5;
  const cy = isMobile ? viewportH * 0.455 : viewportH * 0.505;
  const minDim = Math.min(viewportW, viewportH);

  const rOut = isMobile
    ? Math.max(96, Math.min(viewportW * 0.31, viewportH * 0.22, 185))
    : Math.max(168, Math.min(minDim * 0.285, viewportW * 0.215, 248));
  const rIn = rOut * 0.50;
  const tiltX = isMobile ? 0.88 : 0.82;

  const pTop = projectDiscPoint(-Math.PI * 0.5, rIn, tiltX, cx, cy, 0, false);
  const pBot = projectDiscPoint(Math.PI * 0.5, rIn, tiltX, cx, cy, 0, false);
  const pLft = projectDiscPoint(Math.PI, rIn, tiltX, cx, cy, 0, false);
  const pRgt = projectDiscPoint(0, rIn, tiltX, cx, cy, 0, false);

  return {
    cx,
    cy,
    rIn,
    rOut,
    tiltX,
    pTop,
    pBot,
    pLft,
    pRgt,
    innerWidth: pRgt.x - pLft.x,
    innerHeight: pBot.y - pTop.y,
  };
}

/**
 * Projects an orbital satellite onto one of 4 nested elliptical orbits while guaranteeing
 * strict edge padding so ZERO orbs ever clip off screen on any desktop resolution.
 */
export function projectSafeOrbit(
  ringIndex: 0 | 1 | 2 | 3,
  angleRad: number,
  viewportW: number,
  viewportH: number,
  disc: DiscMetrics,
): Point2D {
  const padX = Math.max(66, Math.min(92, viewportW * 0.062));
  const padTop = Math.max(82, viewportH * 0.105);
  const padBottom = Math.max(68, viewportH * 0.09);

  const maxRx = Math.max(disc.rOut + 90, viewportW * 0.5 - padX);
  const maxRy = Math.max(disc.rOut * disc.tiltX + 68, Math.min(disc.cy - padTop, viewportH - disc.cy - padBottom));

  const minRx = disc.rOut + Math.max(54, (maxRx - disc.rOut) * 0.22);
  const minRy = disc.rOut * disc.tiltX + Math.max(46, (maxRy - disc.rOut * disc.tiltX) * 0.2);

  const frac = ringIndex / 3;
  const rx = minRx + (maxRx - minRx) * frac;
  const ry = minRy + (maxRy - minRy) * frac;

  // Gentle orbital inclination per ring
  const ringTilt = (ringIndex - 1.5) * 0.045;
  const cosT = Math.cos(ringTilt);
  const sinT = Math.sin(ringTilt);

  const lx = Math.cos(angleRad) * rx;
  const ly = Math.sin(angleRad) * ry;

  const rawX = disc.cx + lx * cosT - ly * sinT;
  const rawY = disc.cy + lx * sinT + ly * cosT;

  return {
    x: Math.max(padX, Math.min(viewportW - padX, rawX)),
    y: Math.max(padTop, Math.min(viewportH - padBottom, rawY)),
  };
}

/**
 * Computes mobile portrait satellite positions arranged smoothly around the central disc
 * inside safe viewport bounds above the bottom dock.
 */
export function projectMobileOrbPositions(
  count: number,
  viewportW: number,
  viewportH: number,
  disc: DiscMetrics,
  timeSec: number,
): Point2D[] {
  if (count <= 0) return [];
  const padX = viewportW < 520 ? 34 : 48;
  const padTop = 78;
  const padBottom = 112; // Clears bottom dock cleanly
  const out: Point2D[] = [];

  // For dense 'all' preview (26 orbs) use 2 concentric safe rings; for focused section use 1 crisp ring
  const twoRings = count > 8;
  const innerCount = twoRings ? Math.min(10, Math.ceil(count * 0.42)) : count;
  const outerCount = twoRings ? count - innerCount : 0;

  const maxRx = Math.max(disc.rOut + 26, viewportW * 0.5 - padX);
  const maxRyTop = Math.max(disc.rOut * disc.tiltX + 34, disc.cy - padTop);
  const maxRyBot = Math.max(disc.rOut * disc.tiltX + 34, viewportH - disc.cy - padBottom);
  const maxRy = Math.min(maxRyTop, maxRyBot);

  const innerRxBase = disc.rOut + 24;
  const innerRyBase = disc.rOut * disc.tiltX + 24;

  for (let i = 0; i < count; i++) {
    const isOuter = twoRings && i >= innerCount;
    const idx = isOuter ? i - innerCount : i;
    const ringTotal = isOuter ? outerCount : innerCount;

    // Distribute around top/bottom/sides avoiding tight clipping
    const startAngle = -Math.PI * 0.5 + (isOuter ? Math.PI / Math.max(1, ringTotal) : 0);
    const angle = startAngle + (idx / Math.max(1, ringTotal)) * TAU + timeSec * (isOuter ? -0.025 : 0.032);

    const rx = twoRings
      ? isOuter
        ? maxRx
        : innerRxBase + Math.max(0, maxRx - innerRxBase) * 0.32
      : Math.min(maxRx, disc.rOut + 36);
    const ry = twoRings
      ? isOuter
        ? maxRy
        : innerRyBase + Math.max(0, maxRy - innerRyBase) * 0.4
      : Math.min(maxRy, disc.rOut * disc.tiltX + 58);

    const x = Math.max(padX, Math.min(viewportW - padX, disc.cx + Math.cos(angle) * rx));
    const y = Math.max(padTop, Math.min(viewportH - padBottom, disc.cy + Math.sin(angle) * ry));
    out.push({ x, y });
  }
  return out;
}

/**
 * Traces ONE seamlessly connected wedge (ZERO angular gap!) using exact bowing left/right walls
 * and fluid organic outer rim, matching the HTML prototype's unified liquid ring.
 */
export function traceWedgePath(
  ctx: CanvasRenderingContext2D,
  startAngle: number,
  endAngle: number,
  disc: DiscMetrics,
  timeSec: number,
  steps = 20,
): void {
  const leftWall = sampleCurvedWall(disc, startAngle, timeSec, 6);
  const rightWall = sampleCurvedWall(disc, endAngle, timeSec, 6);

  ctx.beginPath();
  ctx.moveTo(leftWall[0].x, leftWall[0].y);
  for (let i = 1; i < leftWall.length; i++) {
    ctx.lineTo(leftWall[i].x, leftWall[i].y);
  }
  for (let i = 1; i < steps; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const p = projectDiscPoint(a, disc.rOut, disc.tiltX, disc.cx, disc.cy, timeSec, true, 0);
    ctx.lineTo(p.x, p.y);
  }
  for (let i = rightWall.length - 1; i >= 0; i--) {
    ctx.lineTo(rightWall[i].x, rightWall[i].y);
  }
  for (let i = steps - 1; i >= 1; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    const p = projectDiscPoint(a, disc.rIn, disc.tiltX, disc.cx, disc.cy, timeSec, false, 0);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

/**
 * Draws organic outer rim spillover rays, curved filaments, and micro-sparks extending
 * outside rOut on the shared GPU Canvas for each of the 8 capsule wedges.
 */
export function drawOuterRimSpillover(
  ctx: CanvasRenderingContext2D,
  wedges: readonly SolarWedgeSpec[],
  disc: DiscMetrics,
  discRotationOrArcs: number | readonly { a0: number; a1: number }[],
  hoveredIndex: number,
  timeSec: number,
): void {
  const defaultSlice = TAU / wedges.length;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < wedges.length; i++) {
    const wedge = wedges[i];
    const isHov = i === hoveredIndex;
    const aStart =
      typeof discRotationOrArcs === 'number'
        ? discRotationOrArcs + i * defaultSlice
        : (discRotationOrArcs[i]?.a0 ?? i * defaultSlice);
    const aEnd =
      typeof discRotationOrArcs === 'number'
        ? aStart + defaultSlice
        : (discRotationOrArcs[i]?.a1 ?? aStart + defaultSlice);
    const slice = Math.max(0.05, aEnd - aStart);
    const aMid = aStart + slice * 0.5;
    const boost = isHov ? 1.55 : 0.72;

    // 3 soft radial spillover rays per wedge
    for (let r = -1; r <= 1; r++) {
      const ang = aMid + r * slice * 0.24 + Math.sin(timeSec * 0.9 + i * 1.7 + r) * 0.03;
      const p0 = projectDiscPoint(ang, disc.rOut * 0.98, disc.tiltX, disc.cx, disc.cy, timeSec, true);
      const reach = disc.rOut * (1.16 + (isHov ? 0.14 : 0.05) + Math.sin(timeSec * 1.6 + i + r * 2) * 0.035);
      const p1 = projectDiscPoint(ang, reach, disc.tiltX, disc.cx, disc.cy, timeSec, true);

      const grad = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
      grad.addColorStop(0, `${wedge.accentHex}88`);
      grad.addColorStop(0.55, `${wedge.secondaryHex}33`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = isHov ? 2.4 : 1.3;
      ctx.globalAlpha = Math.min(0.9, 0.34 * boost);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // Curved plasma filament arching organically outside rOut
    const fStart = aStart + slice * 0.14;
    const fEnd = aStart + slice * 0.86;
    const fMid = (fStart + fEnd) * 0.5 + Math.sin(timeSec * 0.8 + i) * 0.05;
    const fp0 = projectDiscPoint(fStart, disc.rOut * 1.01, disc.tiltX, disc.cx, disc.cy, timeSec, true);
    const fp1 = projectDiscPoint(fEnd, disc.rOut * 1.01, disc.tiltX, disc.cx, disc.cy, timeSec, true);
    const fCtrl = projectDiscPoint(
      fMid,
      disc.rOut * (1.15 + (isHov ? 0.1 : 0.03) + Math.cos(timeSec * 1.2 + i * 2) * 0.025),
      disc.tiltX,
      disc.cx,
      disc.cy,
      timeSec,
      true,
    );

    ctx.strokeStyle = wedge.accentHex;
    ctx.lineWidth = isHov ? 1.8 : 0.95;
    ctx.globalAlpha = isHov ? 0.58 : 0.24;
    ctx.beginPath();
    ctx.moveTo(fp0.x, fp0.y);
    ctx.quadraticCurveTo(fCtrl.x, fCtrl.y, fp1.x, fp1.y);
    ctx.stroke();

    // 3 drifting micro-sparks per wedge
    for (let s = 0; s < 3; s++) {
      const phase = ((timeSec * (0.28 + s * 0.08) + i * 0.37 + s * 0.31) % 1 + 1) % 1;
      const sparkAng = aStart + slice * (0.18 + ((s * 0.31 + Math.sin(timeSec + i) * 0.08) % 0.68));
      const sparkR = disc.rOut * (1.02 + phase * (isHov ? 0.26 : 0.16));
      const sp = projectDiscPoint(sparkAng, sparkR, disc.tiltX, disc.cx, disc.cy, timeSec, true);
      const env = Math.sin(phase * Math.PI);
      const sz = (isHov ? 2.4 : 1.55) * (0.5 + 0.5 * env);

      ctx.globalAlpha = env * (isHov ? 0.88 : 0.46);
      ctx.fillStyle = s % 2 === 0 ? '#ffffff' : wedge.accentHex;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sz, 0, TAU);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Coupled 360° target angular spans:
 * - When activeIdx < 0: all wedges share equal TAU / n slices.
 * - When activeIdx >= 0: active wedge expands smoothly to 76°–168° proportional to its sub-item count,
 *   while the remaining (n - 1) wedges compress symmetrically so total span stays strictly 2*PI.
 */
export function computeTargetSpans(
  wedgeItemCounts: readonly number[],
  activeIdx: number,
): number[] {
  const n = wedgeItemCounts.length;
  if (n <= 0) return [];
  if (activeIdx < 0 || activeIdx >= n) {
    return wedgeItemCounts.map(() => TAU / n);
  }
  const count = Math.max(1, wedgeItemCounts[activeIdx] ?? 1);
  const activeDeg = Math.min(168, Math.max(76, 56 + count * 17));
  const activeRad = (activeDeg * Math.PI) / 180;
  const otherRad = (TAU - activeRad) / Math.max(1, n - 1);
  return wedgeItemCounts.map((_, i) => (i === activeIdx ? activeRad : otherRad));
}

/**
 * Builds an exact SVG `d` path for a 3D liquid-glass sub-slice using the SAME bowing curved walls
 * and organic outer rim as traceWedgePath (ZERO seam!).
 */
export function buildSubSliceSvgPath(
  disc: DiscMetrics,
  a0: number,
  a1: number,
  timeSec: number,
  steps = 18,
): string {
  const leftWall = sampleCurvedWall(disc, a0, timeSec, 6);
  const rightWall = sampleCurvedWall(disc, a1, timeSec, 6);
  const pts: Point2D[] = [];
  for (let i = 0; i < leftWall.length; i++) pts.push(leftWall[i]);
  for (let i = 1; i < steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(projectDiscPoint(a, disc.rOut, disc.tiltX, disc.cx, disc.cy, timeSec, true, 0));
  }
  for (let i = rightWall.length - 1; i >= 0; i--) pts.push(rightWall[i]);
  for (let i = steps - 1; i >= 1; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(projectDiscPoint(a, disc.rIn, disc.tiltX, disc.cx, disc.cy, timeSec, false, 0));
  }
  return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') + ' Z';
}
