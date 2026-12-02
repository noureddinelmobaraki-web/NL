import type {
  StyleRenderContext,
  StyleRendererPlugin,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import { sampleStyleAudioReactive } from '../../engine/beatFxEngine';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edCubicBezier,
  edLerp,
  edMeasureWordWidth,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
} from '../../engine/compositor2D';

interface HoloWordSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  rawW: number;
  capH: number;
  disp: string;
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'holo3d:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function holo3dPrimaryFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `700 ${fontSize.toFixed(2)}px "EdArabicCondBold", "Noto Sans Arabic", "Cairo", sans-serif`
    : `900 ${fontSize.toFixed(2)}px "EdUltraCondBlack", "EdBebasNeue", "Bebas Neue", sans-serif`;
}

function holo3dHudFont(fontSize: number): string {
  return `700 ${fontSize.toFixed(2)}px "EdTechMono", "JetBrains Mono", monospace`;
}

// Animated Liquid Holographic Thin-Film Foil Texture (#A4F4FF, #9D8CFF, #EAB8FF, #F7FBFF)
function updateHolo3dFoilCanvas(
  t: number,
  beatPulse: number,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const cv = getOrCreateCanvas(runtimeCache, 'holo3d:foilCv', 240, 136);
  const fctx = cv.getContext('2d');
  if (!fctx) return cv;
  const w = cv.width;
  const h = cv.height;
  const ang = t * 0.95 + beatPulse * 0.45;
  const cx = w * (0.5 + 0.24 * Math.cos(ang));
  const cy = h * (0.5 + 0.24 * Math.sin(ang * 1.3));
  const g = fctx.createLinearGradient(
    cx - Math.cos(ang) * w * 0.85,
    cy - Math.sin(ang) * h * 0.85,
    cx + Math.cos(ang) * w * 0.85,
    cy + Math.sin(ang) * h * 0.85
  );
  g.addColorStop(0.0, '#A4F4FF');
  g.addColorStop(0.24, '#9D8CFF');
  g.addColorStop(0.48, '#F7FBFF');
  g.addColorStop(0.72, '#EAB8FF');
  g.addColorStop(1.0, '#A4F4FF');
  fctx.fillStyle = g;
  fctx.fillRect(0, 0, w, h);

  // Thin-film interference liquid ripples (Fresnel cosine bands)
  fctx.save();
  fctx.globalCompositeOperation = 'lighter';
  const cols = [
    'rgba(164,244,255,0.42)',
    'rgba(234,184,255,0.40)',
    'rgba(247,251,255,0.45)',
    'rgba(157,140,255,0.38)',
  ];
  for (let i = 0; i < 4; i++) {
    const rx = w * (0.2 + 0.6 * ((Math.sin(t * (1.1 + i * 0.37) + i * 1.9) + 1) * 0.5));
    const ry = h * (0.2 + 0.6 * ((Math.cos(t * (0.9 + i * 0.41) + i * 2.3) + 1) * 0.5));
    const rg = fctx.createRadialGradient(rx, ry, 2, rx, ry, w * 0.46);
    rg.addColorStop(0.0, cols[i % 4]);
    rg.addColorStop(1.0, 'rgba(0,0,0,0)');
    fctx.fillStyle = rg;
    fctx.fillRect(0, 0, w, h);
  }
  fctx.restore();
  return cv;
}

// 6% Procedural Micro-Dot Halftone Grid over #0B0C10 / #14151C
function ensureHolo3dHalftone(
  W: number,
  H: number,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const key = `${W}x${H}`;
  const prev = runtimeCache.get('holo3d:dotTile') as
    | { key: string; cv: HTMLCanvasElement }
    | undefined;
  if (prev && prev.key === key) return prev.cv;

  const cv = prev?.cv || document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const dctx = cv.getContext('2d');
  if (dctx) {
    dctx.clearRect(0, 0, W, H);
    const S = H / 1080.0;
    const pitch = Math.max(8, Math.round(14 * S));
    const rad = Math.max(0.8, 1.35 * S);
    dctx.fillStyle = 'rgba(247, 251, 255, 0.065)';
    for (let y = Math.floor(pitch * 0.5); y < H; y += pitch) {
      for (let x = Math.floor(pitch * 0.5); x < W; x += pitch) {
        dctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
  }
  runtimeCache.set('holo3d:dotTile', { key, cv });
  return cv;
}

// Procedural Geometric Heavy Gothic Hangul Syllables (초, 빛, 미, 래, 파, 동)
function drawHolo3dHangulGlyph(
  ctx: CanvasRenderingContext2D,
  glyphIdx: number,
  cx: number,
  cy: number,
  sz: number,
  styleMode: 'solid' | 'hollow',
  colorOrPat: string | CanvasPattern,
  strokeW: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const hs = sz * 0.44;
  const st = Math.max(2.0, sz * 0.13);
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  const applyShape = (drawFn: () => void) => {
    ctx.beginPath();
    drawFn();
    if (styleMode === 'hollow') {
      ctx.strokeStyle = colorOrPat;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    } else {
      ctx.fillStyle = colorOrPat;
      ctx.fill();
    }
  };
  const bar = (x0: number, y0: number, w: number, h: number) => ctx.rect(x0, y0, w, h);
  const g = ((glyphIdx % 6) + 6) % 6;

  if (g === 0) {
    applyShape(() => {
      bar(-st * 0.6, -hs, st * 1.2, st * 0.85);
      bar(-hs * 0.82, -hs + st * 0.95, hs * 1.64, st * 0.9);
      ctx.moveTo(-st * 0.4, -hs + st * 1.8);
      ctx.lineTo(-hs * 0.78, hs * 0.12);
      ctx.lineTo(-hs * 0.78 + st * 1.1, hs * 0.12);
      ctx.lineTo(0, -hs + st * 2.5);
      ctx.lineTo(hs * 0.78 - st * 1.1, hs * 0.12);
      ctx.lineTo(hs * 0.78, hs * 0.12);
      ctx.lineTo(st * 0.4, -hs + st * 1.8);
      ctx.closePath();
      bar(-st * 0.55, hs * 0.18, st * 1.1, hs * 0.46);
      bar(-hs * 0.95, hs * 0.62, hs * 1.9, st * 0.95);
    });
  } else if (g === 1) {
    applyShape(() => {
      bar(-hs * 0.92, -hs * 0.92, st * 0.9, hs * 0.95);
      bar(-hs * 0.16, -hs * 0.92, st * 0.9, hs * 0.95);
      bar(-hs * 0.92, -hs * 0.48, hs * 0.85, st * 0.75);
      bar(-hs * 0.92, -st * 0.15, hs * 0.85, st * 0.75);
      bar(hs * 0.52, -hs * 0.95, st * 1.05, hs * 1.08);
      bar(-hs * 0.65, hs * 0.25, hs * 1.3, st * 0.75);
      bar(-st * 0.5, hs * 0.05, st * 1.0, st * 0.5);
      bar(-hs * 0.82, hs * 0.66, hs * 1.64, st * 0.82);
    });
  } else if (g === 2) {
    applyShape(() => {
      bar(-hs * 0.92, -hs * 0.78, hs * 1.08, st * 0.95);
      bar(-hs * 0.92, hs * 0.52, hs * 1.08, st * 0.95);
      bar(-hs * 0.92, -hs * 0.78, st * 0.95, hs * 1.35);
      bar(-hs * 0.92 + hs * 1.08 - st * 0.95, -hs * 0.78, st * 0.95, hs * 1.35);
      bar(hs * 0.54, -hs * 0.95, st * 1.08, hs * 1.9);
    });
  } else if (g === 3) {
    applyShape(() => {
      bar(-hs * 0.94, -hs * 0.82, hs * 0.92, st * 0.82);
      bar(-hs * 0.94 + hs * 0.92 - st * 0.82, -hs * 0.82, st * 0.82, hs * 0.72);
      bar(-hs * 0.94, -st * 0.35, hs * 0.92, st * 0.82);
      bar(-hs * 0.94, -st * 0.35, st * 0.82, hs * 0.95);
      bar(-hs * 0.94, hs * 0.55, hs * 0.92, st * 0.85);
      bar(hs * 0.22, -hs * 0.94, st * 0.85, hs * 1.88);
      bar(hs * 0.22, -st * 0.45, hs * 0.45, st * 0.82);
      bar(hs * 0.64, -hs * 0.94, st * 0.85, hs * 1.88);
    });
  } else if (g === 4) {
    applyShape(() => {
      bar(-hs * 0.94, -hs * 0.76, hs * 1.05, st * 0.88);
      bar(-hs * 0.94, hs * 0.52, hs * 1.05, st * 0.88);
      bar(-hs * 0.72, -hs * 0.76, st * 0.82, hs * 1.32);
      bar(-hs * 0.22, -hs * 0.76, st * 0.82, hs * 1.32);
      bar(hs * 0.38, -hs * 0.95, st * 0.98, hs * 1.9);
      bar(hs * 0.38 + st * 0.92, -st * 0.48, hs * 0.46, st * 0.9);
    });
  } else {
    applyShape(() => {
      bar(-hs * 0.78, -hs * 0.96, hs * 1.56, st * 0.78);
      bar(-hs * 0.78, -hs * 0.96, st * 0.88, hs * 0.68);
      bar(-hs * 0.78, -hs * 0.34, hs * 1.56, st * 0.78);
      bar(-st * 0.52, -hs * 0.05, st * 1.04, hs * 0.28);
      bar(-hs * 0.94, hs * 0.14, hs * 1.88, st * 0.78);
    });
    ctx.beginPath();
    ctx.arc(0, hs * 0.68, hs * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = colorOrPat;
    ctx.lineWidth = styleMode === 'hollow' ? strokeW : st * 0.85;
    ctx.stroke();
  }
  ctx.restore();
}

function getHolo3dWordSprite(
  rawText: string,
  styleMode: 'solid' | 'hollow' | 'holo',
  fillHex: string,
  capH: number,
  isRtl: boolean,
  foilCv: HTMLCanvasElement,
  runtimeCache: Map<string, unknown>,
  scaleXOverride = 0
): HoloWordSprite {
  let cache = runtimeCache.get('holo3d:wordCache') as Map<string, HoloWordSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('holo3d:wordCache', cache);
  }
  const disp = isRtl ? String(rawText || '').trim() : String(rawText || '').trim().toUpperCase();
  const sx = scaleXOverride > 0 ? scaleXOverride : isRtl ? 0.96 : 0.68;
  const cacheable = styleMode !== 'holo';
  const key = `holoW|${disp}|${styleMode}|${fillHex}|${Math.round(capH)}|${sx.toFixed(2)}|${isRtl ? 1 : 0}`;
  if (cacheable && cache.has(key)) return cache.get(key)!;

  const fs = capH * (isRtl ? 1.25 : 1.34);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = holo3dPrimaryFont(isRtl, fs);
  const baseW = Math.max(
    12,
    isRtl ? edMeasureWordWidth(mctx, disp, true, 0) : mctx.measureText(disp).width
  );
  const rawW = baseW * sx;
  const padX = Math.ceil(fs * 0.22 + 8);
  const padY = Math.ceil(fs * 0.24 + 8);
  const cw = Math.max(24, Math.ceil(rawW + padX * 2));
  const ch = Math.max(24, Math.ceil(fs * 1.26 + padY * 2));

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.save();
  cctx.translate(cw * 0.5, ch * 0.53);
  cctx.scale(sx, 1.0);
  cctx.font = holo3dPrimaryFont(isRtl, fs);
  cctx.textAlign = 'center';
  cctx.textBaseline = 'middle';
  if (isRtl) cctx.direction = 'rtl';
  cctx.lineJoin = 'miter';
  cctx.miterLimit = 4;

  if (styleMode === 'hollow') {
    const sw = Math.max(1.4, (capH / 220.0) * 2.1);
    cctx.strokeStyle = fillHex;
    cctx.lineWidth = sw / Math.max(0.45, Math.sqrt(sx));
    cctx.strokeText(disp, 0, 0);
  } else {
    cctx.fillStyle = '#FFFFFF';
    cctx.fillText(disp, 0, 0);
  }
  cctx.restore();

  if (styleMode === 'solid' && fillHex !== '#FFFFFF') {
    cctx.save();
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = fillHex;
    cctx.fillRect(0, 0, cw, ch);
    cctx.restore();
  } else if (styleMode === 'holo') {
    cctx.save();
    cctx.globalCompositeOperation = 'source-in';
    cctx.drawImage(foilCv, 0, 0, cw, ch);
    cctx.restore();
  }

  const entry: HoloWordSprite = { cv, w: cw, h: ch, rawW, capH, disp };
  if (cacheable) {
    cache.set(key, entry);
    if (cache.size > 360) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  return entry;
}

// 3D Asset 1: Low-Poly Faceted Skull with Glossy Specular Sunglasses reflecting sliding text
function drawHolo3dLowPolySkull(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleR: number,
  t: number,
  beatPulse: number,
  activeWord: string,
  S: number
): void {
  const ry = Math.sin(t * 1.45) * 0.34;
  const rx = Math.cos(t * 1.05) * 0.13 - beatPulse * 0.08;
  const cyR = Math.cos(ry);
  const syR = Math.sin(ry);
  const cxR = Math.cos(rx);
  const sxR = Math.sin(rx);

  const proj = (vx: number, vy: number, vz: number) => {
    const x1 = vx * cyR + vz * syR;
    const z1 = -vx * syR + vz * cyR;
    const y2 = vy * cxR - z1 * sxR;
    const z2 = vy * sxR + z1 * cxR;
    const p = 3.4 / Math.max(1.2, 3.4 - z2);
    return {
      x: cx + x1 * scaleR * p,
      y: cy + y2 * scaleR * p,
      z: z2,
      vx: x1,
      vy: y2,
      vz: z2,
    };
  };

  const V: Array<[number, number, number]> = [
    [0.0, -1.05, 0.22],
    [-0.68, -0.78, 0.18],
    [0.68, -0.78, 0.18],
    [-0.86, -0.22, 0.25],
    [0.86, -0.22, 0.25],
    [0.0, -0.42, 0.72],
    [-0.52, -0.34, 0.64],
    [0.52, -0.34, 0.64],
    [-0.72, 0.18, 0.56],
    [0.72, 0.18, 0.56],
    [0.0, 0.16, 0.8],
    [-0.18, 0.36, 0.68],
    [0.18, 0.36, 0.68],
    [-0.48, 0.56, 0.48],
    [0.48, 0.56, 0.48],
    [0.0, 0.58, 0.62],
    [-0.38, 0.96, 0.38],
    [0.38, 0.96, 0.38],
    [0.0, 1.04, 0.52],
  ];
  const P = V.map((v) => proj(v[0], v[1], v[2]));
  const faces: Array<[number, number, number]> = [
    [0, 1, 6],
    [0, 6, 5],
    [0, 5, 7],
    [0, 7, 2],
    [1, 3, 6],
    [2, 7, 4],
    [3, 8, 6],
    [4, 7, 9],
    [6, 8, 10],
    [7, 10, 9],
    [6, 5, 10],
    [5, 7, 10],
    [8, 13, 11],
    [9, 12, 14],
    [10, 11, 12],
    [11, 13, 15],
    [12, 15, 14],
    [13, 16, 15],
    [14, 15, 17],
    [16, 18, 15],
    [15, 18, 17],
  ];

  const sorted = faces
    .map((f, idx) => {
      const a = P[f[0]];
      const b = P[f[1]];
      const c = P[f[2]];
      const ux = b.vx - a.vx;
      const uy = b.vy - a.vy;
      const uz = b.vz - a.vz;
      const wx = c.vx - a.vx;
      const wy = c.vy - a.vy;
      const wz = c.vz - a.vz;
      let nx = uy * wz - uz * wy;
      let ny = uz * wx - ux * wz;
      let nz = ux * wy - uy * wx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      if (nz < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const lum = edClamp(nx * -0.35 + ny * -0.45 + nz * 0.82, 0.05, 1.0);
      return { f, z: (a.z + b.z + c.z) / 3.0, lum, idx };
    })
    .sort((a, b) => a.z - b.z);

  ctx.save();
  for (const fc of sorted) {
    const a = P[fc.f[0]];
    const b = P[fc.f[1]];
    const c = P[fc.f[2]];
    const r = Math.round(edLerp(22, 68, fc.lum));
    const g = Math.round(edLerp(34, 102, fc.lum));
    const bl = Math.round(edLerp(68, 156, fc.lum));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(164, 244, 255, 0.22)';
    ctx.lineWidth = Math.max(0.8, 1.1 * S);
    ctx.stroke();
  }

  // Dark nasal cavity
  ctx.beginPath();
  ctx.moveTo(P[10].x, P[10].y);
  ctx.lineTo(P[11].x, P[11].y);
  ctx.lineTo(P[12].x, P[12].y);
  ctx.closePath();
  ctx.fillStyle = '#0B0C14';
  ctx.fill();

  // Glossy Reflective Sunglasses
  const lensCenters = [proj(-0.42, -0.14, 0.74), proj(0.42, -0.14, 0.74)];
  const bridgeP = proj(0.0, -0.18, 0.78);
  const lw = scaleR * 0.44;
  const lh = scaleR * 0.25;
  ctx.strokeStyle = '#07080D';
  ctx.lineWidth = Math.max(2, 3.6 * S);
  ctx.beginPath();
  ctx.moveTo(lensCenters[0].x, lensCenters[0].y - lh * 0.3);
  ctx.lineTo(bridgeP.x, bridgeP.y);
  ctx.lineTo(lensCenters[1].x, lensCenters[1].y - lh * 0.3);
  ctx.stroke();

  for (let li = 0; li < 2; li++) {
    const lc = lensCenters[li];
    const sgn = li === 0 ? -1 : 1;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lc.x - lw * 0.56, lc.y - lh * 0.48);
    ctx.lineTo(lc.x + lw * 0.56, lc.y - lh * 0.42);
    ctx.lineTo(lc.x + lw * (0.48 * sgn + 0.04), lc.y + lh * 0.52);
    ctx.lineTo(lc.x - lw * 0.5, lc.y + lh * 0.44);
    ctx.closePath();
    const lg = ctx.createLinearGradient(
      lc.x - lw * 0.5,
      lc.y - lh * 0.5,
      lc.x + lw * 0.5,
      lc.y + lh * 0.5
    );
    lg.addColorStop(0.0, '#070910');
    lg.addColorStop(0.48, '#17223B');
    lg.addColorStop(1.0, '#090B12');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.clip();

    const slideX = lc.x + (((t * 1.9 + li * 0.35) % 1.0) * 2.2 - 1.1) * lw;
    ctx.save();
    ctx.rotate(-0.28);
    ctx.fillStyle = 'rgba(164, 244, 255, 0.55)';
    ctx.fillRect(slideX - lw * 0.18, lc.y - lh * 1.5, lw * 0.24, lh * 3.0);
    ctx.restore();

    ctx.font = holo3dHudFont(Math.max(8, lh * 0.42));
    ctx.fillStyle = 'rgba(247, 251, 255, 0.86)';
    ctx.textBaseline = 'middle';
    const ticker = `${activeWord || 'HOLO'} // ${activeWord || 'CYBER'} // `;
    const tx = lc.x - lw + ((t * 95 * S) % (lw * 1.4));
    ctx.fillText(ticker, tx - lw * 0.8, lc.y);
    ctx.restore();

    ctx.strokeStyle = '#EAB8FF';
    ctx.lineWidth = Math.max(1.2, 1.8 * S);
    ctx.stroke();
  }
  ctx.restore();
}

// 3D Asset 2: Refractive 3D Faceted Crystal Shards
function drawHolo3dCrystalShard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rad: number,
  t: number,
  seed: number,
  S: number
): void {
  const rx = t * (1.2 + (seed % 3) * 0.45) + seed;
  const ry = t * (1.65 + (seed % 4) * 0.32) + seed * 1.7;
  const crx = Math.cos(rx);
  const srx = Math.sin(rx);
  const cry = Math.cos(ry);
  const sry = Math.sin(ry);
  const verts = [
    [0, -1.45, 0],
    [0, 1.45, 0],
    [-0.62, 0, -0.52],
    [0.62, 0, -0.52],
    [0.58, 0, 0.58],
    [-0.58, 0, 0.58],
  ].map((v) => {
    const x1 = v[0] * cry + v[2] * sry;
    const z1 = -v[0] * sry + v[2] * cry;
    const y2 = v[1] * crx - z1 * srx;
    const z2 = v[1] * srx + z1 * crx;
    return { x: cx + x1 * rad, y: cy + y2 * rad, z: z2 };
  });

  const tris = (
    [
      [0, 2, 3],
      [0, 3, 4],
      [0, 4, 5],
      [0, 5, 2],
      [1, 3, 2],
      [1, 4, 3],
      [1, 5, 4],
      [1, 2, 5],
    ] as Array<[number, number, number]>
  )
    .map((f, i) => ({ f, z: (verts[f[0]].z + verts[f[1]].z + verts[f[2]].z) / 3, i }))
    .sort((a, b) => a.z - b.z);

  const shardCols = [
    'rgba(18, 22, 34, 0.82)',
    'rgba(164, 244, 255, 0.38)',
    'rgba(157, 140, 255, 0.36)',
    'rgba(234, 184, 255, 0.44)',
  ];
  ctx.save();
  for (const tr of tris) {
    const a = verts[tr.f[0]];
    const b = verts[tr.f[1]];
    const c = verts[tr.f[2]];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = shardCols[(tr.i + seed) % shardCols.length];
    ctx.fill();
    ctx.strokeStyle =
      tr.i % 2 === 0 ? 'rgba(247, 251, 255, 0.88)' : 'rgba(164, 244, 255, 0.52)';
    ctx.lineWidth = Math.max(1.0, 1.6 * S);
    ctx.stroke();
  }
  ctx.restore();
}

// 3D Asset 3: PBR Metallic Gold Cuban-Link Sinusoidal Chains
function drawHolo3dGoldChains(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  beatPulse: number,
  S: number
): void {
  const rows = [
    { yBase: 0.145 * H, phase: 0.0, dir: 1.0 },
    { yBase: 0.855 * H, phase: Math.PI, dir: -1.0 },
  ];
  const linkW = 34 * S;
  const linkH = 17 * S;
  const stepX = 25 * S;
  ctx.save();
  for (const r of rows) {
    const count = Math.ceil(W / stepX) + 3;
    const xShift = (t * 90 * S * r.dir) % stepX;
    for (let i = -1; i < count; i++) {
      const lx = i * stepX + xShift;
      const waveA = (12 + beatPulse * 14) * S;
      const u = (lx / W) * Math.PI * 3.0 + t * 3.4 * r.dir + r.phase;
      const ly = r.yBase + Math.sin(u) * waveA;
      const ang = Math.cos(u) * 0.24 + (i % 2 === 0 ? 0.14 : -0.14);

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.strokeStyle = '#5E3D08';
      ctx.lineWidth = Math.max(2.5, 5.8 * S);
      ctx.beginPath();
      ctx.roundRect(
        -linkW * 0.5 + 1.5 * S,
        -linkH * 0.5 + 2.0 * S,
        linkW,
        linkH,
        linkH * 0.48
      );
      ctx.stroke();

      const gg = ctx.createLinearGradient(-linkW * 0.5, -linkH * 0.5, linkW * 0.5, linkH * 0.5);
      gg.addColorStop(0.0, '#8A5E14');
      gg.addColorStop(0.35, '#F2C14E');
      gg.addColorStop(0.54, '#FFF7C2');
      gg.addColorStop(0.78, '#D99B26');
      gg.addColorStop(1.0, '#6E490C');
      ctx.strokeStyle = gg;
      ctx.lineWidth = Math.max(2.0, 4.6 * S);
      ctx.beginPath();
      ctx.roundRect(-linkW * 0.5, -linkH * 0.5, linkW, linkH, linkH * 0.48);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// 3D Asset 4: Symmetrical Liquid-Holographic Emblem Crests
function drawHolo3dEmblemCrestStack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cyCenter: number,
  crestSize: number,
  foilPat: string | CanvasPattern,
  S: number
): void {
  const offsets = [-1.25, 0.0, 1.25];
  ctx.save();
  for (let k = 0; k < 3; k++) {
    const cy = cyCenter + offsets[k] * crestSize * 1.05;
    const r = crestSize * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (const sgn of [-1, 1]) {
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(sgn * r * 0.34, -r * 0.62);
      ctx.lineTo(sgn * r * 1.18, -r * 0.84);
      ctx.lineTo(sgn * r * 0.92, -r * 0.24);
      ctx.lineTo(sgn * r * 1.08, -r * 0.06);
      ctx.lineTo(sgn * r * 0.58, r * 0.36);
      ctx.lineTo(0, r * 0.95);
      ctx.closePath();
    }
    if (k === 1) {
      ctx.fillStyle = foilPat;
      ctx.fill();
    } else {
      ctx.strokeStyle = foilPat;
      ctx.lineWidth = Math.max(1.2, 2.0 * S);
      ctx.stroke();
    }
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = Math.max(1.2, 2.2 * S);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// 3D Asset 5: Thin-Film Pearlescent Chrome PiP Collage Card
function drawHolo3dPipMannequinCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  foilPat: string | CanvasPattern,
  S: number
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(14, 16, 24, 0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = foilPat;
  ctx.lineWidth = Math.max(1.2, 2.0 * S);
  ctx.strokeRect(x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, w - 4, h - 4);
  ctx.clip();
  const mx = x + w * 0.5;
  const my = y + h * 0.56;
  const mr = Math.min(w, h) * 0.34;
  const sway = Math.sin(t * 1.8) * mr * 0.1;
  ctx.fillStyle = foilPat;
  ctx.beginPath();
  ctx.ellipse(mx + sway, my - mr * 0.72, mr * 0.34, mr * 0.44, 0, 0, Math.PI * 2);
  ctx.moveTo(mx - mr * 0.16 + sway * 0.5, my - mr * 0.3);
  ctx.lineTo(mx + mr * 0.16 + sway * 0.5, my - mr * 0.3);
  ctx.lineTo(mx + mr * 0.98, my + mr * 0.16);
  ctx.lineTo(mx + mr * 0.78, my + mr * 0.95);
  ctx.lineTo(mx - mr * 0.78, my + mr * 0.95);
  ctx.lineTo(mx - mr * 0.98, my + mr * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(11, 12, 16, 0.55)';
  ctx.lineWidth = Math.max(1.2, 2.2 * S);
  for (let r = 1; r <= 3; r++) {
    ctx.beginPath();
    ctx.arc(mx + sway * 0.6, my + mr * 0.2, mr * (0.24 * r), Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#F7FBFF';
  ctx.font = holo3dHudFont(Math.max(8, 10 * S));
  ctx.textBaseline = 'top';
  ctx.fillText('PIP//CHROME.04', x + 6 * S, y + 5 * S);
  ctx.restore();
}

function drawHolo3dKunaiWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  uWipe: number,
  S: number
): void {
  if (uWipe <= 0.01 || uWipe >= 0.99) return;
  const xSweep = edLerp(-0.12 * W, 1.12 * W, edCubicBezier(0.9, 0.0, 0.1, 1.0, uWipe));
  const rows = 7;
  ctx.save();
  for (let i = 0; i < rows; i++) {
    const ky = ((i + 0.5) / rows) * H;
    const kx = xSweep + ((i % 2) * 32 - 16) * S;
    const kw = 68 * S;
    const kh = 18 * S;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.beginPath();
    ctx.moveTo(kw * 0.65, 0);
    ctx.lineTo(-kw * 0.18, -kh * 0.55);
    ctx.lineTo(-kw * 0.38, 0);
    ctx.lineTo(-kw * 0.18, kh * 0.55);
    ctx.closePath();
    ctx.fillStyle = '#E6E6EB';
    ctx.fill();
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = Math.max(1.0, 1.6 * S);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-kw * 0.55, 0, kh * 0.28, 0, Math.PI * 2);
    ctx.strokeStyle = '#F2C14E';
    ctx.lineWidth = Math.max(1.4, 2.4 * S);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawHolo3dPerimeterHud(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  activeWord: string,
  isAggroDrop: boolean,
  beatPulse: number,
  S: number
): void {
  const fs = Math.max(9, 13.5 * S);
  const col = isAggroDrop ? 'rgba(247, 251, 255, 0.90)' : 'rgba(164, 244, 255, 0.72)';
  ctx.save();
  ctx.font = holo3dHudFont(fs);
  ctx.fillStyle = col;
  ctx.textBaseline = 'middle';
  const tc = Math.floor(t * 24);
  const fStr = String(tc % 1000).padStart(3, '0');
  const bStr = Math.round(beatPulse * 100)
    .toString()
    .padStart(3, '0');
  const yTop = 0.042 * H;
  const yBot = 0.952 * H;
  const xL = 0.04 * W;
  const xR = 0.96 * W;

  ctx.textAlign = 'left';
  ctx.fillText(`SYS//HOLO.BRUTAL // FRM:${fStr}`, xL, yTop);
  ctx.fillText(`PULSE//${bStr}% // TRACKING:LOCKED`, xL, yBot);

  ctx.textAlign = 'center';
  ctx.fillText('// CYBER-EDITORIAL BILINGUAL MATRIX //', W * 0.5, yTop);
  ctx.fillText(`// ${activeWord !== '--' ? activeWord : 'STANDBY'} // IOR:2.42 //`, W * 0.5, yBot);

  ctx.textAlign = 'right';
  ctx.fillText('KR//초월.시스템 // 1080P', xR, yTop);
  ctx.fillText(`GRID//SWISS.90DEG // ${t.toFixed(2)}S`, xR, yBot);

  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(1, 1.3 * S);
  const chL = 10 * S;
  const corners: Array<[number, number]> = [
    [xL, yTop + 16 * S],
    [xR, yTop + 16 * S],
    [xL, yBot - 16 * S],
    [xR, yBot - 16 * S],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx - chL, cy);
    ctx.lineTo(cx + chL, cy);
    ctx.moveTo(cx, cy - chL);
    ctx.lineTo(cx, cy + chL);
    ctx.stroke();
  }
  ctx.restore();
}

export const holo3dStylePlugin: StyleRendererPlugin = {
  id: 'holo3d',
  name: 'Holo Brutalist 3D',
  arabicLabel: 'هولوغرافيك بروتاليست 3D',
  category: 'experimental',
  usesWebGL: false,

  render(params: StyleRenderContext): void {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines: cues, runtimeCache } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;

    const foilCv = updateHolo3dFoilCanvas(t, beatPulse, runtimeCache);
    const foilPat = ctx.createPattern(foilCv, 'repeat') || '#A4F4FF';

    let activeCue = null;
    let activeIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.04 && t <= cues[i].end + 0.16) {
        activeCue = cues[i];
        activeIdx = i;
        break;
      }
    }

    const isAggroCue = Boolean(activeCue && (activeCue.mode === 'interrupt' || activeIdx % 5 === 4));
    const isCrimsonFlash = isAggroCue && (beatPulse > 0.42 || Math.floor(t * 8) % 3 === 0);
    const isVioletFlash = isAggroCue && !isCrimsonFlash && Math.floor(t * 6) % 2 === 1;

    // 1. Base Backdrop + 6% Halftone Dot Matrix
    if (isCrimsonFlash) {
      ctx.fillStyle = '#EE1B24';
      ctx.fillRect(0, 0, W, H);
    } else if (isVioletFlash) {
      ctx.fillStyle = '#4B149C';
      ctx.fillRect(0, 0, W, H);
    } else {
      drawStyleFullBackground(ctx, params, 0, 0, W, H, 'holo3d');
    }
    ctx.drawImage(ensureHolo3dHalftone(W, H, runtimeCache), 0, 0);

    let activePhase = 'Holo Brutalist • Cyber Grid';
    let activeWordHud = '--';

    const fOut = cfg.fade.enabled ? Math.max(1.2, Number(cfg.fade.fadeOutSec) || 2.8) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    // 2. Sinusoidal Background Text Wall
    const archIdx = activeIdx >= 0 ? activeIdx % 4 : 0;
    if (!isCrimsonFlash && (archIdx === 3 || !activeCue)) {
      const wallWord = activeCue
        ? String(activeCue.text || 'HYPER SYSTEM').toUpperCase()
        : 'HOLOGRAPHIC // CYBER // ';
      ctx.save();
      ctx.font = holo3dPrimaryFont(false, 48 * S);
      ctx.strokeStyle = 'rgba(164, 244, 255, 0.13)';
      ctx.lineWidth = Math.max(1.0, 1.3 * S);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        const wy = ((r + 0.5) / rows) * H;
        const dx = Math.sin(t * 2.6 + r * 0.85) * 68 * S * (1.0 + beatPulse * 0.6);
        ctx.save();
        ctx.translate(W * 0.5 + dx, wy);
        ctx.scale(0.68, 1.0);
        ctx.strokeText(`${wallWord}   ${wallWord}   ${wallWord}`, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. 3D Meshes & Collage Assets Layer
    drawHolo3dGoldChains(ctx, W, H, t, beatPulse, S);

    if (archIdx === 0 || !activeCue) {
      drawHolo3dEmblemCrestStack(ctx, W * 0.12, H * 0.5, 96 * S, foilPat, S);
      drawHolo3dEmblemCrestStack(ctx, W * 0.88, H * 0.5, 96 * S, foilPat, S);
    }
    if (archIdx === 1 || archIdx === 3) {
      const skullX = archIdx === 1 ? W * 0.8 : W * 0.5;
      const skullSc = (archIdx === 3 ? 168 : 132) * S * (1.0 + beatPulse * 0.06);
      const skullWord = activeCue
        ? String(activeCue.text || 'CYBER').split(/\s+/)[0].toUpperCase()
        : 'CYBER';
      drawHolo3dLowPolySkull(ctx, skullX, H * 0.5, skullSc, t, beatPulse, skullWord, S);
    }
    if (archIdx === 2) {
      drawHolo3dPipMannequinCard(ctx, W * 0.74, H * 0.24, W * 0.19, H * 0.5, t, foilPat, S);
    }

    // Floating 3D Refractive Crystal Shards across Z
    for (let sh = 0; sh < 5; sh++) {
      const sx =
        W * (0.12 + 0.76 * edStyleHash01(sh * 173 + 19)) + Math.sin(t * 0.9 + sh * 2.1) * 34 * S;
      const sy =
        H * (0.22 + 0.56 * edStyleHash01(sh * 281 + 43)) + Math.cos(t * 1.1 + sh * 1.7) * 26 * S;
      const sRad = (24 + (sh % 3) * 12) * S * (1.0 + beatPulse * 0.14);
      drawHolo3dCrystalShard(ctx, sx, sy, sRad, t, sh + 1, S);
    }

    // 4. Opening Title Lockup
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const uIn = edCubicBezier(0.9, 0.0, 0.1, 1.0, edClamp((t - introWin.start) / 0.38, 0, 1));
      const uOut = edClamp((t - (introWin.end - 0.26)) / 0.26, 0, 1);
      const isRtl = hasArabicText(introWin.title);
      const capH = 0.24 * H;
      let sp = getHolo3dWordSprite(introWin.title, 'holo', '#FFFFFF', capH, isRtl, foilCv, runtimeCache);
      if (sp.rawW > W * 0.82) {
        sp = getHolo3dWordSprite(
          introWin.title,
          'holo',
          '#FFFFFF',
          capH * ((W * 0.82) / sp.rawW),
          isRtl,
          foilCv,
          runtimeCache
        );
      }
      const gapY = (1.0 - uIn + uOut) * 0.08 * H + 0.025 * H;
      ctx.save();
      ctx.globalAlpha = 1.0 - uOut;
      ctx.drawImage(
        sp.cv,
        0,
        0,
        sp.w,
        sp.h * 0.5,
        W * 0.5 - sp.w * 0.5,
        H * 0.5 - sp.h * 0.5 - gapY,
        sp.w,
        sp.h * 0.5
      );
      ctx.drawImage(
        sp.cv,
        0,
        sp.h * 0.5,
        sp.w,
        sp.h * 0.5,
        W * 0.5 - sp.w * 0.5,
        H * 0.5 + gapY,
        sp.w,
        sp.h * 0.5
      );
      ctx.restore();
      drawHolo3dHangulGlyph(ctx, 0, W * 0.2, H * 0.42, 62 * S, 'hollow', '#A4F4FF', 2.0 * S);
      drawHolo3dHangulGlyph(ctx, 1, W * 0.2, H * 0.58, 62 * S, 'solid', foilPat, 2.0 * S);
      activePhase = 'Intro • Split-Slice Holographic Lockup';
      activeWordHud = sp.disp;
    }

    // 5. Kinetic Bilingual Typography Engine (4 Archetypes)
    if (activeCue && !inOutro) {
      const rawWords =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) curWordIdx = i;
      }
      const curWordObj = rawWords[curWordIdx] || {
        text: activeCue.text,
        word: activeCue.text,
        start: activeCue.start,
        end: activeCue.end,
      };
      const curWordStr = String(curWordObj.text ?? curWordObj.word ?? '').trim();
      activeWordHud = isRtl ? curWordStr : curWordStr.toUpperCase();

      const fgMain = isCrimsonFlash ? '#0B0C10' : '#F7FBFF';
      const strokeCol = isCrimsonFlash ? '#F7FBFF' : '#A4F4FF';
      const uCueIn = edClamp((t - activeCue.start) / 0.16, 0, 1);
      const uCueOut = edClamp((t - activeCue.end) / 0.15, 0, 1);

      if (uCueIn > 0 && uCueIn < 0.98) drawHolo3dKunaiWipe(ctx, W, H, uCueIn, S);

      if (archIdx === 0) {
        // Archetype A: Split-Slice Reveal
        activePhase = 'Split-Slice Reveal + Hangul Axis';
        const heroText = rawWords.length <= 2 ? activeCue.text : curWordStr;
        let heroCapH = (rawWords.length === 1 && heroText.length <= 6 ? 0.44 : 0.25) * H;
        let sp = getHolo3dWordSprite(
          heroText,
          isCrimsonFlash ? 'solid' : 'holo',
          fgMain,
          heroCapH,
          isRtl,
          foilCv,
          runtimeCache
        );
        if (sp.rawW > W * 0.8) {
          heroCapH *= (W * 0.8) / sp.rawW;
          sp = getHolo3dWordSprite(
            heroText,
            isCrimsonFlash ? 'solid' : 'holo',
            fgMain,
            heroCapH,
            isRtl,
            foilCv,
            runtimeCache
          );
        }
        const uWord = edClamp(
          (t - Number(curWordObj.start ?? activeCue.start)) /
            Math.max(
              0.18,
              Number(curWordObj.end ?? activeCue.end) - Number(curWordObj.start ?? activeCue.start)
            ),
          0,
          1
        );
        const splitOpen = edCubicBezier(0.9, 0.0, 0.1, 1.0, edClamp(uWord * 2.4, 0, 1));
        const gapHalf = splitOpen * (0.058 * H + beatPulse * 12 * S);

        ctx.save();
        ctx.globalAlpha = 1.0 - uCueOut;
        ctx.drawImage(
          sp.cv,
          0,
          0,
          sp.w,
          sp.h * 0.5,
          W * 0.5 - sp.w * 0.5,
          H * 0.5 - sp.h * 0.5 - gapHalf,
          sp.w,
          sp.h * 0.5
        );
        ctx.drawImage(
          sp.cv,
          0,
          sp.h * 0.5,
          sp.w,
          sp.h * 0.5,
          W * 0.5 - sp.w * 0.5,
          H * 0.5 + gapHalf,
          sp.w,
          sp.h * 0.5
        );

        if (splitOpen > 0.25) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(W * 0.08, H * 0.5 - gapHalf, W * 0.84, gapHalf * 2);
          ctx.clip();
          ctx.fillStyle = isCrimsonFlash ? '#E6E6EB' : 'rgba(11, 12, 16, 0.90)';
          ctx.fillRect(W * 0.18, H * 0.5 - gapHalf * 0.78, W * 0.64, gapHalf * 1.56);
          const subSp = getHolo3dWordSprite(
            activeCue.text,
            'solid',
            isCrimsonFlash ? '#0B0C10' : '#A4F4FF',
            Math.max(22 * S, gapHalf * 1.05),
            isRtl,
            foilCv,
            runtimeCache,
            isRtl ? 1.0 : 0.92
          );
          const slideDx = (1.0 - splitOpen) * 90 * S;
          ctx.drawImage(subSp.cv, W * 0.5 - subSp.w * 0.5 + slideDx, H * 0.5 - subSp.h * 0.5);
          ctx.restore();
        }
        ctx.restore();

        drawHolo3dHangulGlyph(
          ctx,
          activeIdx + curWordIdx,
          W * 0.24,
          H * 0.3,
          56 * S,
          'hollow',
          strokeCol,
          1.9 * S
        );
        drawHolo3dHangulGlyph(
          ctx,
          activeIdx + curWordIdx + 2,
          W * 0.76,
          H * 0.7,
          56 * S,
          'solid',
          foilPat,
          1.9 * S
        );
      } else if (archIdx === 1) {
        // Archetype B: Vertical Repeated Column
        activePhase = 'Vertical Brutalist Column (Solid + 6x Hollow)';
        let colCapH = 0.105 * H;
        let spSolid = getHolo3dWordSprite(
          curWordStr,
          isCrimsonFlash ? 'solid' : 'holo',
          fgMain,
          colCapH,
          isRtl,
          foilCv,
          runtimeCache
        );
        if (spSolid.rawW > W * 0.56) {
          colCapH *= (W * 0.56) / spSolid.rawW;
          spSolid = getHolo3dWordSprite(
            curWordStr,
            isCrimsonFlash ? 'solid' : 'holo',
            fgMain,
            colCapH,
            isRtl,
            foilCv,
            runtimeCache
          );
        }
        const spHollow = getHolo3dWordSprite(
          curWordStr,
          'hollow',
          strokeCol,
          colCapH,
          isRtl,
          foilCv,
          runtimeCache
        );
        const stepY = colCapH * 1.18;
        for (let k = -3; k <= 3; k++) {
          const wy = H * 0.5 + k * stepY;
          if (k === 0) {
            const sc = 1.0 + beatPulse * 0.08;
            ctx.drawImage(
              spSolid.cv,
              W * 0.42 - spSolid.w * sc * 0.5,
              wy - spSolid.h * sc * 0.5,
              spSolid.w * sc,
              spSolid.h * sc
            );
          } else {
            const waveX = Math.sin(t * 5.0 + k * 0.9) * (8 + beatPulse * 14) * S;
            ctx.save();
            ctx.globalAlpha = (1.0 - Math.abs(k) * 0.16) * (1.0 - uCueOut);
            ctx.drawImage(spHollow.cv, W * 0.42 - spHollow.w * 0.5 + waveX, wy - spHollow.h * 0.5);
            ctx.restore();
          }
        }
        for (let hk = 0; hk < 4; hk++) {
          const isHot = hk === curWordIdx % 4;
          drawHolo3dHangulGlyph(
            ctx,
            activeIdx + hk,
            W * 0.12,
            H * (0.26 + hk * 0.16),
            48 * S,
            isHot ? 'solid' : 'hollow',
            isHot ? foilPat : strokeCol,
            1.8 * S
          );
        }
      } else if (archIdx === 2) {
        // Archetype C: Dynamic Elastic Width Morphing
        activePhase = 'Dynamic Elastic Width Morphing';
        const stripCapH = 0.115 * H;
        ctx.fillStyle = isCrimsonFlash ? '#0B0C10' : 'rgba(20, 21, 28, 0.92)';
        ctx.fillRect(W * 0.07, H * 0.41, W * 0.64, H * 0.18);
        ctx.strokeStyle = foilPat;
        ctx.lineWidth = Math.max(1.4, 2.2 * S);
        ctx.strokeRect(W * 0.07, H * 0.41, W * 0.64, H * 0.18);

        const visWords = rawWords.slice(
          Math.max(0, curWordIdx - 1),
          Math.min(rawWords.length, curWordIdx + 3)
        );
        const sprites = visWords.map((w) => {
          const wt = String(w.text ?? w.word ?? '').trim();
          const isAct = w === curWordObj;
          const elasticSx = isRtl
            ? isAct
              ? 1.18 + beatPulse * 0.25
              : 0.88
            : isAct
              ? Math.min(2.85, (wt.length <= 3 ? 2.45 : 1.48) + beatPulse * 0.65)
              : 0.54;
          const stMode = isAct ? 'holo' : 'hollow';
          return {
            sp: getHolo3dWordSprite(
              wt,
              stMode,
              isAct ? '#FFFFFF' : strokeCol,
              stripCapH,
              isRtl,
              foilCv,
              runtimeCache,
              elasticSx
            ),
            isAct,
          };
        });
        const totW = sprites.reduce((a, b) => a + b.sp.rawW + 18 * S, 0);
        const fit = totW > W * 0.58 ? (W * 0.58) / totW : 1.0;
        let xCursor = W * 0.39 - totW * fit * 0.5;
        for (const item of sprites) {
          const dw = item.sp.w * fit;
          const dh = item.sp.h * fit;
          const rw = item.sp.rawW * fit;
          ctx.drawImage(item.sp.cv, xCursor + rw * 0.5 - dw * 0.5, H * 0.5 - dh * 0.5, dw, dh);
          xCursor += rw + 18 * S * fit;
        }
        for (let hk = 0; hk < 3; hk++) {
          drawHolo3dHangulGlyph(
            ctx,
            activeIdx + hk,
            W * (0.14 + hk * 0.065),
            H * 0.66,
            42 * S,
            hk === 0 ? 'solid' : 'hollow',
            foilPat,
            1.8 * S
          );
        }
      } else {
        // Archetype D: Sliding Matte Inversion
        activePhase = 'Sliding Matte Alpha/Luma Inversion';
        let heroCapH = 0.27 * H;
        let spHollow = getHolo3dWordSprite(
          curWordStr,
          'hollow',
          '#F7FBFF',
          heroCapH,
          isRtl,
          foilCv,
          runtimeCache
        );
        if (spHollow.rawW > W * 0.82) {
          heroCapH *= (W * 0.82) / spHollow.rawW;
          spHollow = getHolo3dWordSprite(
            curWordStr,
            'hollow',
            '#F7FBFF',
            heroCapH,
            isRtl,
            foilCv,
            runtimeCache
          );
        }
        const spBlack = getHolo3dWordSprite(
          curWordStr,
          'solid',
          '#0B0C10',
          heroCapH,
          isRtl,
          foilCv,
          runtimeCache
        );

        ctx.drawImage(spHollow.cv, W * 0.5 - spHollow.w * 0.5, H * 0.5 - spHollow.h * 0.5);

        const sweepPhase = (t * 1.35 + curWordIdx * 0.31) % 1.0;
        const matteW = Math.max(W * 0.26, spHollow.rawW * (0.42 + beatPulse * 0.22));
        const matteH = spHollow.capH * 1.36;
        const matteX = edLerp(
          W * 0.5 - spHollow.rawW * 0.65 - matteW * 0.5,
          W * 0.5 + spHollow.rawW * 0.65 - matteW * 0.5,
          sweepPhase
        );
        const matteY = H * 0.5 - matteH * 0.5;

        ctx.save();
        ctx.beginPath();
        ctx.rect(matteX, matteY, matteW, matteH);
        ctx.clip();
        ctx.fillStyle = isCrimsonFlash ? '#E6E6EB' : foilPat;
        ctx.fillRect(matteX, matteY, matteW, matteH);
        ctx.drawImage(spBlack.cv, W * 0.5 - spBlack.w * 0.5, H * 0.5 - spBlack.h * 0.5);
        ctx.restore();
      }
    }

    // 6. Outro Holographic Crest & Signature Lockup
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const sp = getHolo3dWordSprite(sigText, 'holo', '#FFFFFF', 0.16 * H, isRtl, foilCv, runtimeCache);
      const fadeA = 1.0 - edSmoothstep(0.72, 1.0, uOut);
      ctx.save();
      ctx.globalAlpha = fadeA;
      drawHolo3dEmblemCrestStack(ctx, W * 0.5, H * 0.5, 110 * S, foilPat, S);
      ctx.drawImage(sp.cv, W * 0.5 - sp.w * 0.5, H * 0.5 - sp.h * 0.5);
      ctx.restore();
      const blk = edSmoothstep(0.76, 1.0, uOut);
      if (blk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${blk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      activePhase = `Outro • Holographic Brutalist Crest (${Math.round(uOut * 100)}%)`;
      activeWordHud = sp.disp;
    }

    // 7. Perimeter Swiss Micro-HUD + Intro Fade
    drawHolo3dPerimeterHud(
      ctx,
      W,
      H,
      t,
      activeWordHud,
      isCrimsonFlash || isVioletFlash,
      beatPulse,
      S
    );

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin ? Math.min(0.38, cfg.fade.fadeInSec * 0.3) : Math.min(1.0, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    runtimeCache.set('last:activePhase', `${activePhase} • Holographic Brutalist 3D`);
    runtimeCache.set('last:activeWord', activeWordHud);
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('holo3d:')) runtimeCache.delete(k);
    }
  },
};
