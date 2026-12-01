/**
 * Shared Canvas 2D drawing routines for DesktopSolarLauncher & MobileSolarLauncher:
 * - Zero-video deep cosmic starfield & subtle atmospheric nebula backdrop
 * - 3D-tilted 8-wedge liquid-glass solar disc compositing pre-rendered procedural capsule buffers
 * - Luminous Bezier tethers (including dual-tether links)
 * - White-light burst flash for Mobile 5-second choreography collapse
 */

import type { CapsuleBufferManager } from './engines/capsuleBufferManager';
import type { CapsuleId, WhiteOrbEngine } from './engines/engineRegistry';
import type { SolarWedgeSpec } from './solarCatalog';
import {
  drawOuterRimSpillover,
  projectDiscPoint,
  sampleCurvedWall,
  traceWedgePath,
  type DiscMetrics,
  type Point2D,
} from './solarGeometry';

const TAU = Math.PI * 2;

export interface StarFieldParticle {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
  hue: string;
}

export function createStarfield(count: number): StarFieldParticle[] {
  let seed = 0x5c2f91a3;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hues = ['#ffffff', '#dbeafe', '#e0f2fe', '#fef3c7', '#ede9fe'];
  const stars: StarFieldParticle[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      r: 0.55 + Math.pow(rng(), 2.2) * 1.75,
      alpha: 0.22 + rng() * 0.65,
      phase: rng() * TAU,
      speed: 0.45 + rng() * 1.4,
      hue: hues[i % hues.length],
    });
  }
  return stars;
}

export function drawCosmicBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  disc: DiscMetrics,
  stars: readonly StarFieldParticle[],
  timeSec: number,
  whiteOrb: WhiteOrbEngine | null,
): void {
  // Deep cosmic obsidian-indigo zenith gradient (zero video decoder)
  const bg = ctx.createRadialGradient(
    disc.cx,
    disc.cy,
    disc.rIn * 0.2,
    disc.cx,
    disc.cy,
    Math.max(w, h) * 0.82,
  );
  bg.addColorStop(0, '#0a1428');
  bg.addColorStop(0.36, '#050a16');
  bg.addColorStop(0.74, '#02040a');
  bg.addColorStop(1, '#000104');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle starfield twinkle
  ctx.save();
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const twinkle = 0.52 + 0.48 * Math.sin(timeSec * s.speed + s.phase);
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillStyle = s.hue;
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Atmospheric white-starlight halo behind the central 3D disc via white-orb.js
  whiteOrb?.stampDiscHalo(ctx, disc.cx, disc.cy, disc.rOut, 0.78);
}

export function drawOrbitGuides(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  disc: DiscMetrics,
): void {
  const padX = Math.max(66, Math.min(92, viewportW * 0.062));
  const padTop = Math.max(82, viewportH * 0.105);
  const padBottom = Math.max(68, viewportH * 0.09);

  const maxRx = Math.max(disc.rOut + 90, viewportW * 0.5 - padX);
  const maxRy = Math.max(
    disc.rOut * disc.tiltX + 68,
    Math.min(disc.cy - padTop, viewportH - disc.cy - padBottom),
  );
  const minRx = disc.rOut + Math.max(54, (maxRx - disc.rOut) * 0.22);
  const minRy = disc.rOut * disc.tiltX + Math.max(46, (maxRy - disc.rOut * disc.tiltX) * 0.2);

  ctx.save();
  for (let ring = 0; ring < 4; ring++) {
    const frac = ring / 3;
    const rx = minRx + (maxRx - minRx) * frac;
    const ry = minRy + (maxRy - minRy) * frac;
    const ringTilt = (ring - 1.5) * 0.045;

    ctx.save();
    ctx.translate(disc.cx, disc.cy);
    ctx.rotate(ringTilt);
    ctx.strokeStyle = 'rgba(216, 234, 255, 0.075)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 9]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export interface WedgeArcSpan {
  a0: number;
  a1: number;
}

export function drawSolarDisc(
  ctx: CanvasRenderingContext2D,
  wedges: readonly SolarWedgeSpec[],
  disc: DiscMetrics,
  wedgeArcs: readonly WedgeArcSpan[],
  hoveredWedgeId: CapsuleId | null,
  activeWedgeId: CapsuleId | null,
  buffers: CapsuleBufferManager,
  timeSec: number,
  verseFocusBlend = 0,
  hideDiscForPortal = false,
): void {
  const hoveredIdx = hoveredWedgeId
    ? wedges.findIndex((w) => w.id === hoveredWedgeId)
    : -1;
  const vDim = Math.max(0, Math.min(1, verseFocusBlend));
  const portalAlphaMult = hideDiscForPortal ? 0.22 : 1;

  // 1. Organic outer rim spillover rays, filaments, and micro-sparks extending outside rOut
  if (vDim < 0.99) {
    ctx.save();
    ctx.globalAlpha = (vDim > 0.005 ? 1 - vDim * 0.8 : 1) * (hideDiscForPortal ? 0.35 : 1);
    drawOuterRimSpillover(ctx, wedges, disc, wedgeArcs, vDim > 0.25 ? -1 : hoveredIdx, timeSec);
    ctx.restore();
  }

  // 2. Render each of the 8 procedural capsule wedges clipped into its dynamic 3D-tilted sector
  for (let i = 0; i < wedges.length; i++) {
    const wedge = wedges[i];
    const arc = wedgeArcs[i];
    if (!arc) continue;
    const { a0, a1 } = arc;
    const aMid = (a0 + a1) * 0.5;
    const isHov = vDim < 0.25 && !hideDiscForPortal && wedge.id === hoveredWedgeId;
    const isAct = vDim < 0.25 && !hideDiscForPortal && wedge.id === activeWedgeId;

    ctx.save();
    traceWedgePath(ctx, a0, a1, disc, timeSec, 20);
    ctx.clip();

    const buf = buffers.getCanvas(wedge.id);
    if (buf) {
      // Position offscreen square cleanly over the wedge sector center (scaled up if wedge expanded)
      const spanRatio = Math.max(1, (a1 - a0) / (TAU / wedges.length));
      const midR = (disc.rIn + disc.rOut) * 0.52;
      const center = projectDiscPoint(aMid, midR, disc.tiltX, disc.cx, disc.cy, timeSec, false);
      const drawSpan = disc.rOut * (0.96 + (spanRatio - 1) * 0.28);
      ctx.globalAlpha = (isHov || isAct ? 1 : 0.88) * portalAlphaMult;
      ctx.drawImage(buf, center.x - drawSpan * 0.5, center.y - drawSpan * 0.5, drawSpan, drawSpan);
    } else {
      ctx.globalAlpha = portalAlphaMult;
      ctx.fillStyle = '#091124';
      ctx.fillRect(disc.cx - disc.rOut, disc.cy - disc.rOut, disc.rOut * 2, disc.rOut * 2);
    }

    // Subtle liquid-glass specular sheen over wedge
    ctx.globalAlpha = portalAlphaMult;
    const sheenGrad = ctx.createLinearGradient(
      disc.cx - disc.rOut,
      disc.cy - disc.rOut * disc.tiltX,
      disc.cx + disc.rOut,
      disc.cy + disc.rOut * disc.tiltX,
    );
    sheenGrad.addColorStop(0, isHov ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)');
    sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    sheenGrad.addColorStop(1, isHov ? `${wedge.accentHex}33` : 'rgba(0,0,0,0.24)');
    ctx.fillStyle = sheenGrad;
    ctx.fill();

    // Smooth smoky charcoal dimming veil over surrounding wedges during Verse core focus
    if (vDim > 0.004) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(5, 7, 14, ${(vDim * 0.68).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Delicate curved translucent liquid-glass divider walls between adjacent wedges (ZERO gaps)
  ctx.save();
  ctx.globalAlpha = (1 - vDim * 0.68) * portalAlphaMult;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < wedgeArcs.length; i++) {
    const arc = wedgeArcs[i];
    if (!arc) continue;
    const wallPts = sampleCurvedWall(disc, arc.a0, timeSec, 6);
    if (wallPts.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(wallPts[0].x, wallPts[0].y);
    for (let k = 1; k < wallPts.length; k++) {
      ctx.lineTo(wallPts[k].x, wallPts[k].y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 4. ONE continuous, unbroken, smoothly undulating outer liquid-glass white rim around full 360°
  ctx.save();
  ctx.globalAlpha = (1 - vDim * 0.68) * portalAlphaMult;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const outerSteps = 72;
  for (let s = 0; s <= outerSteps; s++) {
    const a = (s / outerSteps) * TAU;
    const p = projectDiscPoint(a, disc.rOut, disc.tiltX, disc.cx, disc.cy, timeSec, true, 0);
    if (s === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // 5. Exact 3D-projected inner ellipse rim hugging VerseManuscriptCore pixel-for-pixel (zero double-circle!)
  ctx.save();
  ctx.strokeStyle = `rgba(253, 230, 138, ${(0.56 + vDim * 0.36).toFixed(3)})`;
  ctx.lineWidth = 1.5 + vDim * 0.8;
  if (vDim > 0.01) {
    ctx.shadowColor = 'rgba(255, 224, 156, 0.62)';
    ctx.shadowBlur = vDim * 18;
  }
  ctx.beginPath();
  const innerSteps = 72;
  for (let s = 0; s <= innerSteps; s++) {
    const a = (s / innerSteps) * TAU;
    const p = projectDiscPoint(a, disc.rIn, disc.tiltX, disc.cx, disc.cy, 0, false, 0);
    if (s === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export function drawLuminousTether(
  ctx: CanvasRenderingContext2D,
  from: Point2D,
  to: Point2D,
  accentHex: string,
  emphasis: number, // 0..1 (dim..lit)
  timeSec: number,
): void {
  if (emphasis <= 0.02) return;
  const mx = (from.x + to.x) * 0.5;
  const my = (from.y + to.y) * 0.5;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(42, len * 0.14) * Math.sin(timeSec * 0.7 + from.x * 0.01);
  const cx = mx - (dy / len) * bend;
  const cy = my + (dx / len) * bend;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
  grad.addColorStop(0, `${accentHex}cc`);
  grad.addColorStop(0.55, 'rgba(236, 246, 255, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.88)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 0.85 + emphasis * 1.45;
  ctx.globalAlpha = 0.12 + emphasis * 0.68;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(cx, cy, to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

export function drawWhiteFlashBurst(
  ctx: CanvasRenderingContext2D,
  points: readonly Point2D[],
  progress: number, // 0..1
): void {
  if (progress <= 0 || progress >= 1) return;
  const env = Math.sin(progress * Math.PI);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const r = 18 + progress * 68;
    const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${(env * 0.95).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(224, 242, 255, ${(env * 0.55).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
