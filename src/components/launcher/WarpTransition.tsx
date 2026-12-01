/**
 * Seamless Additive WarpTransition (Zero Black Box)
 * - Renders the clicked section's procedural animation into a reusable 256×256 offscreen buffer,
 *   applies a feathered radial `destination-in` mask, and stamps onto the fullscreen warp canvas
 *   using `globalCompositeOperation = 'lighter'`.
 * - Draws thematic opening geometry:
 *     • 'pages'  → 3D liquid-glass book pages parting wide open
 *     • 'iris'   → 7-blade cinema shutter iris opening wide
 *     • 'sonic'  → concentric harmonic shockwave rings
 *     • 'prism'  → expanding refractive crystal prism facets
 *     • 'crt'    → warm retro CRT beam flash + horizontal sweep
 * - Smoothly builds to a pure-white (#ffffff) celestial flash while CameraZoom accelerates to 5.6x,
 *   triggering navigation seamlessly at peak luminance.
 */

import { useEffect, useRef } from 'react';
import { getCapsuleAnimation, type CapsuleId } from './engines/engineRegistry';
import { applyFeatheredRadialMask } from './engines/capsuleBufferManager';
import { WEDGE_BY_ID, type WarpStyle } from './solarCatalog';

export interface WarpPayload {
  animId: CapsuleId;
  warpStyle: WarpStyle;
  originX: number;
  originY: number;
  onPeak: () => void;
}

export interface WarpTransitionProps {
  warp: WarpPayload | null;
  onComplete: () => void;
}

const WARP_DURATION_MS = 640;
const PEAK_TRIGGER_RATIO = 0.78;
const TAU = Math.PI * 2;

function drawThematicGeometry(
  ctx: CanvasRenderingContext2D,
  style: WarpStyle,
  cx: number,
  cy: number,
  maxR: number,
  p: number,
  accentHex: string,
  secondaryHex: string,
): void {
  const ease = 1 - Math.pow(1 - p, 3);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (style === 'pages') {
    // 3D liquid-glass book pages parting wide open from center spine
    const spread = ease * maxR * 0.72;
    const pageH = maxR * (0.48 + ease * 0.44);
    for (let side = -1; side <= 1; side += 2) {
      for (let layer = 0; layer < 3; layer++) {
        const layerOff = layer * 0.14;
        const openAngle = Math.min(1.45, (ease + layerOff) * 1.48);
        const w = Math.max(24, maxR * 0.42 * Math.cos(openAngle * 0.45));
        const xBase = cx + side * (spread * (0.28 + layer * 0.22));
        const grad = ctx.createLinearGradient(xBase, cy - pageH * 0.5, xBase + side * w, cy + pageH * 0.5);
        grad.addColorStop(0, 'rgba(255, 248, 224, 0.42)');
        grad.addColorStop(0.55, `${accentHex}55`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.strokeStyle = 'rgba(255, 250, 232, 0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xBase, cy - pageH * 0.5);
        ctx.quadraticCurveTo(xBase + side * w * 0.65, cy - pageH * 0.58, xBase + side * w, cy - pageH * 0.44);
        ctx.lineTo(xBase + side * w * 1.08, cy + pageH * 0.46);
        ctx.quadraticCurveTo(xBase + side * w * 0.65, cy + pageH * 0.58, xBase, cy + pageH * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (style === 'iris') {
    // 7-blade precision cinema shutter iris opening wide
    const blades = 7;
    const innerR = maxR * (0.08 + ease * 0.96);
    const rot = ease * 1.15;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < blades; i++) {
      const a0 = rot + (i / blades) * TAU;
      const a1 = a0 + 0.65;
      const x0 = cx + Math.cos(a0) * innerR;
      const y0 = cy + Math.sin(a0) * innerR;
      const x1 = cx + Math.cos(a1) * (innerR + maxR * 0.65);
      const y1 = cy + Math.sin(a1) * (innerR + maxR * 0.65);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, TAU);
    ctx.stroke();
  } else if (style === 'sonic') {
    // Expanding harmonic shockwave rings
    for (let i = 0; i < 5; i++) {
      const rp = Math.max(0, Math.min(1, p * 1.35 - i * 0.14));
      if (rp <= 0) continue;
      const rad = maxR * (0.06 + rp * 1.08);
      ctx.globalAlpha = (1 - rp) * 0.82;
      ctx.strokeStyle = i % 2 === 0 ? accentHex : secondaryHex;
      ctx.lineWidth = 3.2 - i * 0.4;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, TAU);
      ctx.stroke();
    }
  } else if (style === 'prism') {
    // Expanding faceted refractive crystal prism
    const sides = 6;
    for (let ring = 0; ring < 3; ring++) {
      const rad = maxR * (0.12 + ease * (0.55 + ring * 0.32));
      const rot = ease * (ring % 2 === 0 ? 0.9 : -0.75) + ring * 0.35;
      ctx.strokeStyle = ring === 0 ? '#ffffff' : ring === 1 ? accentHex : secondaryHex;
      ctx.lineWidth = 2.2 - ring * 0.4;
      ctx.globalAlpha = (1 - p * 0.35) * (0.85 - ring * 0.18);
      ctx.beginPath();
      for (let s = 0; s <= sides; s++) {
        const a = rot + (s / sides) * TAU;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  } else if (style === 'crt') {
    // Warm retro CRT phosphor beam expanding horizontally then vertically
    const beamW = maxR * 2.2 * Math.min(1, p * 2.4);
    const beamH = Math.max(4, maxR * 1.8 * Math.pow(Math.max(0, p - 0.15) / 0.85, 1.8));
    const grad = ctx.createLinearGradient(cx - beamW * 0.5, cy, cx + beamW * 0.5, cy);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.25, `${accentHex}aa`);
    grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.75, `${secondaryHex}aa`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - beamW * 0.5, cy - beamH * 0.5, beamW, beamH);
  }

  ctx.restore();
}

export function WarpTransition({ warp, onComplete }: WarpTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!warp) return;
    const canvas = canvasRef.current;
    if (!canvas) {
      warp.onPeak();
      onComplete();
      return;
    }
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      warp.onPeak();
      onComplete();
      return;
    }

    // Reusable 256×256 offscreen procedural buffer
    if (!offscreenRef.current) {
      const buf = document.createElement('canvas');
      buf.width = 256;
      buf.height = 256;
      offscreenRef.current = buf;
    }
    const offBuf = offscreenRef.current;
    const offCtx = offBuf.getContext('2d', { alpha: true });

    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const anim = getCapsuleAnimation(warp.animId);
    const wedgeSpec = WEDGE_BY_ID[warp.animId];
    const startMs = performance.now();
    const maxR = Math.hypot(w, h) * 0.72;

    let firedPeak = false;
    let rafId = 0;

    const tick = (nowMs: number) => {
      const elapsed = nowMs - startMs;
      const p = Math.min(1, elapsed / WARP_DURATION_MS);
      const tSec = elapsed * 0.001;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Center smoothly pulls from clicked origin toward viewport center
      const pull = Math.min(1, p * 1.45);
      const cx = warp.originX + (w * 0.5 - warp.originX) * pull;
      const cy = warp.originY + (h * 0.5 - warp.originY) * pull;

      // 1. Render procedural animation into 256×256 offscreen buffer + feathered radial mask + additive stamp
      if (offCtx && anim) {
        offCtx.clearRect(0, 0, 256, 256);
        anim.draw(offCtx, 256, 256, tSec * 1.8, {
          hover: 1,
          pointerX: 0.5,
          pointerY: 0.5,
          active: true,
        });
        applyFeatheredRadialMask(offCtx, 256, 0.25, 0.94);

        const stampR = Math.max(96, maxR * (0.22 + Math.pow(p, 1.35) * 1.55));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, p * 1.65);
        ctx.drawImage(offBuf, cx - stampR, cy - stampR, stampR * 2, stampR * 2);
        ctx.restore();
      }

      // 2. Thematic opening geometry
      drawThematicGeometry(
        ctx,
        warp.warpStyle,
        cx,
        cy,
        maxR,
        p,
        wedgeSpec?.accentHex ?? '#ffffff',
        wedgeSpec?.secondaryHex ?? '#93c5fd',
      );

      // 3. Pure-white celestial peak flash (#ffffff)
      const whitePhase = Math.max(0, (p - 0.34) / 0.66);
      const whiteAlpha = Math.pow(whitePhase, 1.85);
      if (whiteAlpha > 0.002) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const radFlash = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * (0.4 + whitePhase * 1.35));
        radFlash.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, whiteAlpha * 1.25).toFixed(3)})`);
        radFlash.addColorStop(0.65, `rgba(255, 255, 255, ${Math.min(1, whiteAlpha * 0.96).toFixed(3)})`);
        radFlash.addColorStop(1, `rgba(255, 255, 255, ${Math.min(1, whiteAlpha * 0.88).toFixed(3)})`);
        ctx.fillStyle = radFlash;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      if (!firedPeak && p >= PEAK_TRIGGER_RATIO) {
        firedPeak = true;
        warp.onPeak();
      }

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        if (!firedPeak) {
          firedPeak = true;
          warp.onPeak();
        }
        onComplete();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [warp, onComplete]);

  if (!warp) return null;

  return (
    <canvas
      ref={canvasRef}
      className="nl-solar-warp-canvas"
      aria-hidden="true"
    />
  );
}
