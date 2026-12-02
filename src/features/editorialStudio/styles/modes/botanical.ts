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
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

function ensureBotanicalRisoGrain(runtimeCache: Map<string, unknown>): HTMLCanvasElement {
  const existing = runtimeCache.get('botanical:risoTile') as HTMLCanvasElement | undefined;
  if (existing) return existing;

  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const gctx = cv.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(256, 256);
    const d = img.data;
    for (let i = 0; i < 256 * 256; i++) {
      const h1 = edStyleHash01(i * 19 + 73);
      const h2 = edStyleHash01(i * 47 + 211);
      const speck = h1 > 0.72 ? 242 : h1 < 0.24 ? 18 : 128;
      d[i * 4] = speck;
      d[i * 4 + 1] = Math.max(0, speck - 10);
      d[i * 4 + 2] = Math.max(0, speck - 22);
      d[i * 4 + 3] = Math.round(16 + h2 * 24);
    }
    gctx.putImageData(img, 0, 0);

    // Faint diagonal dry-brush scratches on Risograph plate
    gctx.strokeStyle = 'rgba(248, 236, 218, 0.08)';
    gctx.lineWidth = 1.0;
    for (let s = 0; s < 26; s++) {
      const x0 = edStyleHash01(s * 97 + 5) * 256;
      const y0 = edStyleHash01(s * 131 + 17) * 256;
      const len = 32 + edStyleHash01(s * 61 + 3) * 90;
      gctx.beginPath();
      gctx.moveTo(x0, y0);
      gctx.lineTo(x0 + len * 0.78, y0 - len * 0.62);
      gctx.stroke();
    }
  }
  runtimeCache.set('botanical:risoTile', cv);
  return cv;
}

function drawBotanicalPolygramIntro(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  progress: number,
  rotRad: number,
  S: number
): void {
  const drawPoly = (n: number, step: number, rScale: number, pLocal: number) => {
    if (pLocal <= 0.005) return;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= n; i++) {
      const idx = (i * step) % n;
      const a = rotRad - Math.PI * 0.5 + (idx / n) * Math.PI * 2.0;
      pts.push({
        x: cx + Math.cos(a) * radius * rScale,
        y: cy + Math.sin(a) * radius * rScale,
      });
    }
    const totalSegs = n * pLocal;
    const fullSegs = Math.floor(totalSegs);
    const rem = totalSegs - fullSegs;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < fullSegs && i < n; i++) {
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    }
    if (fullSegs < n && rem > 0.001) {
      const p0 = pts[fullSegs];
      const p1 = pts[fullSegs + 1];
      ctx.lineTo(edLerp(p0.x, p1.x, rem), edLerp(p0.y, p1.y, rem));
    }
    ctx.stroke();
  };

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 252, 246, 0.92)';
  ctx.lineWidth = Math.max(1.2, 1.55 * S);
  ctx.lineJoin = 'miter';
  drawPoly(7, 3, 1.0, edClamp(progress * 1.25, 0, 1));
  drawPoly(6, 2, 0.72, edClamp((progress - 0.18) * 1.22, 0, 1));
  if (progress > 0.35) {
    ctx.beginPath();
    ctx.arc(
      cx,
      cy,
      radius * 1.04,
      -Math.PI * 0.5,
      -Math.PI * 0.5 + Math.PI * 2 * edClamp((progress - 0.35) / 0.65, 0, 1)
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawBotanicalThornyVine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ctrlBias: number,
  tCel: number,
  seed: number,
  thickness: number,
  fillHex: string,
  S: number
): void {
  const steps = 18;
  const sway = Math.sin(tCel * 2.6 + seed * 1.37) * 26 * S;
  const mx = (x0 + x1) * 0.5 + ctrlBias * 85 * S + sway;
  const my = (y0 + y1) * 0.5 - Math.abs(ctrlBias) * 42 * S + Math.cos(tCel * 2.1 + seed) * 18 * S;

  const spine: Array<{
    x: number;
    y: number;
    nx: number;
    ny: number;
    tx: number;
    ty: number;
    hw: number;
    u: number;
  }> = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const iu = 1 - u;
    const bx = iu * iu * x0 + 2 * iu * u * mx + u * u * x1;
    const by = iu * iu * y0 + 2 * iu * u * my + u * u * y1;
    const wig =
      Math.sin(u * Math.PI * 3.0 + tCel * 3.2 + seed * 2.1) * (8.5 * S * Math.sin(u * Math.PI));
    const tx = 2 * iu * (mx - x0) + 2 * u * (x1 - mx);
    const ty = 2 * iu * (my - y0) + 2 * u * (y1 - my);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const halfW = thickness * (1.0 - 0.68 * u) * 0.5;
    spine.push({
      x: bx + nx * wig,
      y: by + ny * wig,
      nx,
      ny,
      tx: tx / len,
      ty: ty / len,
      hw: halfW,
      u,
    });
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(spine[0].x + spine[0].nx * spine[0].hw, spine[0].y + spine[0].ny * spine[0].hw);
  for (let i = 1; i <= steps; i++) {
    const p = spine[i];
    ctx.lineTo(p.x + p.nx * p.hw, p.y + p.ny * p.hw);
  }
  for (let i = steps; i >= 0; i--) {
    const p = spine[i];
    ctx.lineTo(p.x - p.nx * p.hw, p.y - p.ny * p.hw);
  }
  ctx.closePath();
  ctx.fillStyle = fillHex;
  ctx.fill();
  ctx.strokeStyle = '#0A0909';
  ctx.lineWidth = Math.max(1.6, 2.7 * S);
  ctx.stroke();

  for (let i = 2; i < steps - 1; i += 2) {
    const p = spine[i];
    const side = (i + seed) % 2 === 0 ? 1 : -1;
    const thornLen = (11 + (i % 3) * 4.5) * S * (1.0 - 0.35 * p.u);
    const baseW = Math.max(3.2 * S, p.hw * 0.85);
    const bx = p.x + p.nx * p.hw * side * 0.85;
    const by = p.y + p.ny * p.hw * side * 0.85;
    const tipX = bx + (p.nx * side * 0.86 + p.tx * 0.5) * thornLen;
    const tipY = by + (p.ny * side * 0.86 + p.ty * 0.5) * thornLen;
    ctx.beginPath();
    ctx.moveTo(bx - p.tx * baseW, by - p.ty * baseW);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx + p.tx * baseW, by + p.ty * baseW);
    ctx.closePath();
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawBotanicalLotusBud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  stemH: number,
  budScale: number,
  tCel: number,
  seed: number,
  beatPulse: number,
  S: number
): void {
  const swayX = Math.sin(tCel * 2.8 + seed * 1.9) * 16 * S;
  const topX = cx + swayX;
  const topY = baseY - stemH;
  const tilt = (swayX / Math.max(40 * S, stemH)) * 0.65;
  const breathe = 1.0 + Math.sin(tCel * 3.6 + seed * 1.3) * 0.08 + beatPulse * 0.12;
  const r = budScale * breathe;

  ctx.save();
  ctx.strokeStyle = '#0A0909';
  ctx.lineWidth = Math.max(2.2, 5.2 * S);
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + swayX * 0.35, baseY - stemH * 0.52, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = '#6B5338';
  ctx.lineWidth = Math.max(1.2, 2.4 * S);
  ctx.stroke();

  ctx.translate(topX, topY);
  ctx.rotate(tilt);
  ctx.lineJoin = 'miter';
  ctx.lineWidth = Math.max(1.5, 2.6 * S);
  ctx.strokeStyle = '#0A0909';

  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.15);
    ctx.quadraticCurveTo(sgn * r * 0.92, r * 0.05, sgn * r * 0.78, -r * 0.62);
    ctx.quadraticCurveTo(sgn * r * 0.3, -r * 0.28, 0, r * 0.15);
    ctx.closePath();
    ctx.fillStyle = '#C7C19E';
    ctx.fill();
    ctx.stroke();
  }
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.12);
    ctx.quadraticCurveTo(sgn * r * 0.68, -r * 0.32, sgn * r * 0.44, -r * 1.05);
    ctx.quadraticCurveTo(sgn * r * 0.1, -r * 0.72, 0, r * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#9B1C31';
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, r * 0.16);
  ctx.quadraticCurveTo(-r * 0.38, -r * 0.45, 0, -r * 1.28);
  ctx.quadraticCurveTo(r * 0.38, -r * 0.45, 0, r * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#C82E42';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBotanicalDriftingPetalOrMoth(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  tCel: number,
  idx: number,
  isFront: boolean,
  S: number
): void {
  const h1 = edStyleHash01(idx * 137 + (isFront ? 901 : 17));
  const h2 = edStyleHash01(idx * 251 + (isFront ? 433 : 89));
  const speed = (isFront ? 0.11 : 0.065) + h1 * 0.05;
  const u = (tCel * speed + h2) % 1.0;
  const dir = idx % 2 === 0 ? 1 : -1;
  const x =
    (((h1 * 1.2 - 0.1 + dir * u * 0.42 + Math.sin(u * Math.PI * 3 + idx) * 0.05 + 2.0) % 1.2) -
      0.1) *
    W;
  const y = (-0.08 + u * 1.16) * H;
  const sc = (isFront ? 1.28 : 0.82) * (10 + (idx % 4) * 3.5) * S;
  const isMoth = idx % 5 === 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(u * Math.PI * 2.2 * dir + h1 * 3.1);
  ctx.strokeStyle = '#0A0909';
  ctx.lineWidth = Math.max(1.2, 2.0 * S);
  if (isMoth) {
    const flap = Math.floor(tCel * 12 + idx) % 3 === 0 ? 0.42 : 1.0;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sgn * sc * 1.35 * flap, -sc * 0.95, sgn * sc * 0.95 * flap, sc * 0.25);
      ctx.quadraticCurveTo(sgn * sc * 0.55 * flap, sc * 0.85, 0, sc * 0.2);
      ctx.closePath();
      ctx.fillStyle = '#C7C19E';
      ctx.fill();
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-sc, 0);
    ctx.quadraticCurveTo(0, -sc * 0.78, sc, 0);
    ctx.quadraticCurveTo(0, -sc * 0.16, -sc, 0);
    ctx.closePath();
    ctx.fillStyle = idx % 2 === 0 ? '#B5727B' : '#9B1C31';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawBotanicalPaperStrip(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  capH: number,
  stripH: number,
  tiltRad: number,
  flipTheta: number,
  flipAxis: 'x' | 'y',
  seed: number,
  S: number
): void {
  const raw = String(text || '').trim();
  if (!raw) return;
  const isRtl = hasArabicText(raw);
  const disp = isRtl ? raw : raw.toUpperCase();
  const fontPx = Math.max(14, Math.round(capH * (isRtl ? 1.18 : 1.34)));

  ctx.save();
  ctx.font = isRtl
    ? `800 ${fontPx}px "EdArabicHeavy", "Noto Sans Arabic", "Cairo", sans-serif`
    : `800 ${fontPx}px "EdWideHeavy", "Montserrat", sans-serif`;
  if (!isRtl && 'letterSpacing' in ctx) {
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${(
        fontPx * 0.085
      ).toFixed(2)}px`;
    } catch {
      // ignore unsupported letterSpacing
    }
  }
  const tw = ctx.measureText(disp).width;
  const padX = Math.max(26 * S, 0.019 * (ctx.canvas ? ctx.canvas.width : 1920 * S));
  const stripW = tw + padX * 2;

  const cosT = Math.cos(flipTheta);
  const absCos = Math.max(0.05, Math.abs(cosT));
  const isBackface = cosT < 0;

  ctx.translate(cx, cy);
  ctx.rotate(tiltRad);
  if (flipAxis === 'x') ctx.scale(1.0, absCos);
  else ctx.scale(absCos, 1.0);

  const hw = stripW * 0.5;
  const hh = stripH * 0.5;
  const segX = 12;
  const segY = 4;
  const poly: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= segX; i++) {
    const u = i / segX;
    const jit = (edStyleHash01(seed * 71 + i * 13) - 0.5) * 4.2 * S;
    poly.push({ x: -hw + u * stripW, y: -hh + jit });
  }
  for (let i = 1; i <= segY; i++) {
    const u = i / segY;
    const jit = (edStyleHash01(seed * 97 + i * 29) - 0.5) * 3.8 * S;
    poly.push({ x: hw + jit, y: -hh + u * stripH });
  }
  for (let i = 1; i <= segX; i++) {
    const u = 1.0 - i / segX;
    const jit = (edStyleHash01(seed * 131 + i * 41) - 0.5) * 4.2 * S;
    poly.push({ x: -hw + u * stripW, y: hh + jit });
  }
  for (let i = 1; i < segY; i++) {
    const u = 1.0 - i / segY;
    const jit = (edStyleHash01(seed * 163 + i * 53) - 0.5) * 3.8 * S;
    poly.push({ x: -hw + jit, y: -hh + u * stripH });
  }

  // Tactile contact shadow
  ctx.save();
  ctx.translate(3.2 * S, 4.5 * S);
  ctx.beginPath();
  poly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(20, 6, 4, 0.42)';
  ctx.fill();
  ctx.restore();

  // Ivory Cut-Paper Strip Fill
  ctx.beginPath();
  poly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = isBackface ? '#DDD4C0' : '#EBE5D8';
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 9, 9, 0.28)';
  ctx.lineWidth = Math.max(1.0, 1.3 * S);
  ctx.stroke();

  // Printed Charcoal Ink (#0A0909) — mirrored horizontally at semi-translucent bleed-through on backface
  ctx.save();
  ctx.clip();
  if (isBackface) {
    ctx.scale(-1.0, 1.0);
    ctx.globalAlpha = 0.4;
  }
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A0909';
  ctx.fillText(disp, 0, isRtl ? 0 : fontPx * 0.04);
  ctx.restore();
  ctx.restore();
}

function applyBotanicalDatamoshPass(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  intensity: number,
  seedBase: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  if (intensity <= 0.02) return;
  const mCv = getOrCreateCanvas(runtimeCache, 'botanical:moshCv', W, H);
  const mCtx = mCv.getContext('2d');
  if (!mCtx) return;
  mCtx.clearRect(0, 0, W, H);
  mCtx.drawImage(ctx.canvas, 0, 0);

  const sliceCount = Math.round(6 + intensity * 18);
  ctx.save();
  for (let i = 0; i < sliceCount; i++) {
    const h1 = edStyleHash01(seedBase * 79 + i * 31);
    const h2 = edStyleHash01(seedBase * 113 + i * 59);
    const h3 = edStyleHash01(seedBase * 151 + i * 83);
    const bandY = intensity > 0.65 ? h1 * H : (0.34 + h1 * 0.34) * H;
    const bh = Math.max(4 * S, (8 + h2 * 34) * S * (0.6 + intensity * 0.7));
    const sy = edClamp(Math.round(bandY), 0, Math.max(1, H - Math.round(bh)));
    const shiftX = (h3 - 0.5) * 240 * S * intensity;
    ctx.drawImage(mCv, 0, sy, W, bh, shiftX, sy, W, bh);

    if (i % 3 === 0) {
      const smearSrcX = edClamp(Math.round((0.22 + h2 * 0.56) * W), 0, W - 8);
      const smearW = Math.round((45 + h3 * 220) * S * intensity);
      ctx.drawImage(
        mCv,
        smearSrcX,
        sy,
        Math.max(2, Math.round(5 * S)),
        bh,
        smearSrcX + shiftX * 0.6,
        sy,
        smearW,
        bh
      );
    }
  }
  ctx.restore();
}

export const botanicalStylePlugin: StyleRendererPlugin = {
  id: 'botanical',
  name: 'Cel-Botanical Datamosh',
  arabicLabel: 'كولاج نباتي وداتاموش',
  category: 'experimental',
  usesWebGL: false,

  render(params: StyleRenderContext): void {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines: cues, runtimeCache } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;

    // Stepped 12 fps cadence strictly for 2D Cel Botanical layers
    const tCel = Math.floor(t * 12.0) / 12.0;

    // 1. Warm Burnt Terracotta Backdrop
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'botanical');

    let activeCue = null;
    let activeIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.06 && t <= cues[i].end + 0.18) {
        activeCue = cues[i];
        activeIdx = i;
        break;
      }
    }

    let activePhase = 'Botanical Collage • 12fps Cel Vines';
    let activeWordHud = '--';

    const fOut = cfg.fade.enabled ? Math.max(1.2, Number(cfg.fade.fadeOutSec) || 2.8) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    const songProg = edClamp(t / totalDur, 0, 1);
    const overgrowth = edClamp(
      (songProg > 0.78 ? (songProg - 0.78) / 0.22 : 0) * 0.65 + beatPulse * 0.25,
      0,
      1
    );

    // 2. Opening Trim-Path Wireframe Polygram Star
    const polyEnd = introWin ? introWin.end + 0.6 : Math.min(3.2, (cues[0]?.start || 2.5) + 0.5);
    if (t < polyEnd) {
      const pDraw = edClamp(t / Math.max(0.8, polyEnd * 0.65), 0, 1);
      const pFade = 1.0 - edSmoothstep(polyEnd - 0.55, polyEnd, t);
      ctx.save();
      ctx.globalAlpha = pFade;
      drawBotanicalPolygramIntro(ctx, W * 0.5, H * 0.5, 185 * S, pDraw, t * 0.22, S);
      ctx.restore();
    }

    // 3. BACK-Z BOTANICAL LAYER
    const backVines = [
      { x0: -0.04 * W, y0: 0.96 * H, x1: 0.34 * W, y1: 0.24 * H, bias: -0.6, col: '#6B5338', th: 15 * S },
      { x0: 1.04 * W, y0: 0.94 * H, x1: 0.66 * W, y1: 0.22 * H, bias: 0.6, col: '#A69B78', th: 15 * S },
      { x0: 0.18 * W, y0: 1.04 * H, x1: 0.46 * W, y1: 0.32 * H, bias: -0.35, col: '#A69B78', th: 13 * S },
      { x0: 0.82 * W, y0: 1.04 * H, x1: 0.54 * W, y1: 0.3 * H, bias: 0.35, col: '#6B5338', th: 13 * S },
    ];
    for (let v = 0; v < backVines.length; v++) {
      const bv = backVines[v];
      drawBotanicalThornyVine(
        ctx,
        bv.x0,
        bv.y0,
        bv.x1,
        bv.y1 - overgrowth * 90 * S,
        bv.bias,
        tCel,
        v + 11,
        bv.th,
        bv.col,
        S
      );
    }

    const budCount = 11;
    for (let b = 0; b < budCount; b++) {
      const bx = ((b + 0.5) / budCount) * W + (edStyleHash01(b * 43 + 7) - 0.5) * 38 * S;
      const stemH = (125 + (b % 3) * 58 + overgrowth * 85) * S;
      const bSc = (26 + (b % 2) * 8) * S;
      drawBotanicalLotusBud(ctx, bx, H + 18 * S, stemH, bSc, tCel, b + 5, beatPulse, S);
    }

    for (let p = 0; p < 10; p++) {
      drawBotanicalDriftingPetalOrMoth(ctx, W, H, tCel, p, false, S);
    }

    // 4. MID-Z LAYER: PHYSICAL CUT-PAPER STRIP TYPOGRAPHY + 3D MIRROR-BACKFACE FLIP
    let moshAmt = 0.0;
    const moshSeed = Math.floor(t * 24);

    if (introWin && t >= introWin.start && t <= introWin.end) {
      const uIn = edClamp((t - introWin.start) / 0.28, 0, 1);
      const uOut = edClamp((t - (introWin.end - 0.24)) / 0.24, 0, 1);
      const flipTheta =
        (1.0 - edCubicBezier(0.2, 0.85, 0.3, 1.0, uIn)) * -Math.PI +
        edCubicBezier(0.7, 0.0, 0.85, 0.4, uOut) * Math.PI;
      drawBotanicalPaperStrip(
        ctx,
        introWin.title,
        W * 0.5,
        H * 0.5,
        48 * S,
        98 * S,
        -0.025,
        flipTheta,
        'x',
        101,
        S
      );
      if (uIn < 0.42) moshAmt = Math.max(moshAmt, (1.0 - uIn / 0.42) * 0.65);
      if (uOut > 0.35) moshAmt = Math.max(moshAmt, ((uOut - 0.35) / 0.65) * 0.72);
      activePhase = 'Intro • Polygram + Cut-Paper Strip';
      activeWordHud = introWin.title;
    }

    if (activeCue && !inOutro) {
      const rawWords =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) {
          activeWordHud = String(rawWords[i].text ?? rawWords[i].word ?? '').trim();
        }
      }
      const cueDur = Math.max(0.25, activeCue.end - activeCue.start);
      const uIn = edClamp((t - activeCue.start) / Math.min(0.26, cueDur * 0.32), 0, 1);
      const uOut = edClamp(
        (t - (activeCue.end - Math.min(0.22, cueDur * 0.28))) / Math.min(0.22, cueDur * 0.28),
        0,
        1
      );

      const flipTheta =
        (1.0 - edCubicBezier(0.22, 0.88, 0.28, 1.0, uIn)) * -Math.PI +
        edCubicBezier(0.68, 0.0, 0.88, 0.35, uOut) * Math.PI;
      const flipAxis: 'x' | 'y' = activeIdx % 2 === 0 ? 'x' : 'y';

      const isEscalating =
        activeCue.mode === 'interrupt' || ar.energy > 0.6 || activeIdx % 5 === 3;
      const shakeX = isEscalating ? Math.sin(t * 58.0) * 8.5 * S * beatPulse : 0;
      const shakeY = isEscalating ? Math.cos(t * 51.0) * 6.5 * S * beatPulse : 0;

      const subLines = rawWords.length > 4 ? splitWordsBalanced(rawWords, 2) : [rawWords];
      const capH = 43 * S;
      const stripH = 88 * S;

      if (isEscalating && uIn > 0.5 && uOut < 0.4) {
        activePhase = 'Escalating Paper-Strip Stack + Impact Shake';
        const fullTxt = subLines[0].map((w) => String(w.text ?? w.word ?? '')).join(' ');
        for (let ec = 2; ec >= 1; ec--) {
          ctx.save();
          ctx.globalAlpha = 0.55 - ec * 0.14;
          const ecTilt = ((activeIdx + ec) % 2 === 0 ? 1 : -1) * (0.035 + ec * 0.018);
          drawBotanicalPaperStrip(
            ctx,
            fullTxt,
            W * 0.5 + shakeX * 0.5 + (ec % 2 ? 18 : -18) * S,
            H * 0.5 - ec * 24 * S,
            capH * (1.0 - ec * 0.05),
            stripH * (1.0 - ec * 0.05),
            ecTilt,
            0,
            'x',
            activeIdx * 17 + ec,
            S
          );
          ctx.restore();
        }
      } else {
        activePhase =
          Math.cos(flipTheta) < 0
            ? '3D Card Flip (Mirrored Backface)'
            : '2.5D Botanical Occlusion Strip';
      }

      if (subLines.length === 1) {
        const tilt = (edStyleHash01(activeIdx * 67 + 13) - 0.5) * 2.0 * ((3.4 * Math.PI) / 180.0);
        const lineStr = subLines[0].map((w) => String(w.text ?? w.word ?? '')).join(' ');
        drawBotanicalPaperStrip(
          ctx,
          lineStr,
          W * 0.5 + shakeX,
          H * 0.5 + shakeY,
          capH,
          stripH,
          tilt,
          flipTheta,
          flipAxis,
          activeIdx * 31 + 7,
          S
        );
      } else {
        const gap = 8 * S;
        for (let li = 0; li < 2; li++) {
          const lineStr = subLines[li].map((w) => String(w.text ?? w.word ?? '')).join(' ');
          const tilt =
            (edStyleHash01(activeIdx * 89 + li * 23) - 0.5) * 2.0 * ((3.1 * Math.PI) / 180.0);
          const staggerX = (li === 0 ? -16 : 16) * S;
          const delayIn = edClamp((t - (activeCue.start + li * 0.06)) / 0.24, 0, 1);
          const thetaLi =
            (1.0 - edCubicBezier(0.22, 0.88, 0.28, 1.0, delayIn)) * -Math.PI +
            edCubicBezier(0.68, 0.0, 0.88, 0.35, uOut) * Math.PI;
          const cy =
            H * 0.5 + (li === 0 ? -(stripH * 0.5 + gap * 0.5) : stripH * 0.5 + gap * 0.5);
          drawBotanicalPaperStrip(
            ctx,
            lineStr,
            W * 0.5 + staggerX + shakeX,
            cy + shakeY,
            capH,
            stripH,
            tilt,
            thetaLi,
            flipAxis,
            activeIdx * 47 + li * 13,
            S
          );
        }
      }

      if (uIn < 0.38) moshAmt = Math.max(moshAmt, (1.0 - uIn / 0.38) * 0.68);
      if (uOut > 0.32) moshAmt = Math.max(moshAmt, ((uOut - 0.32) / 0.68) * 0.78);
      if (ar.onBeat && beatPulse > 0.54) moshAmt = Math.max(moshAmt, beatPulse * 0.52);
    }

    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const flipOut =
        uOut > 0.62
          ? edCubicBezier(0.6, 0, 0.9, 0.5, (uOut - 0.62) / 0.26) * Math.PI * 0.5
          : 0;
      if (uOut < 0.88) {
        drawBotanicalPaperStrip(
          ctx,
          sigText,
          W * 0.5,
          H * 0.5,
          46 * S,
          94 * S,
          0.02,
          flipOut,
          'x',
          999,
          S
        );
      }
      if (uOut > 0.52 && uOut < 0.86) {
        moshAmt = Math.max(moshAmt, Math.sin(((uOut - 0.52) / 0.34) * Math.PI) * 0.95);
        activePhase = 'Climax Overgrowth + Full-Frame Datamosh';
      } else {
        activePhase = `Outro • Botanical Cutout (${Math.round(uOut * 100)}%)`;
      }
      activeWordHud = sigText;
    }

    // 5. FRONT-Z BOTANICAL OCCLUSION LAYER (Passing OVER Paper Strip)
    drawBotanicalThornyVine(
      ctx,
      -0.03 * W,
      0.76 * H,
      0.33 * W,
      0.44 * H,
      0.32,
      tCel,
      301,
      11.5 * S,
      '#A69B78',
      S
    );
    drawBotanicalThornyVine(
      ctx,
      1.03 * W,
      0.72 * H,
      0.68 * W,
      0.45 * H,
      -0.3,
      tCel,
      302,
      11.5 * S,
      '#6B5338',
      S
    );
    if (overgrowth > 0.18 || inOutro) {
      drawBotanicalThornyVine(
        ctx,
        0.08 * W,
        1.02 * H,
        0.62 * W,
        0.36 * H,
        -0.22,
        tCel,
        303,
        13 * S,
        '#6B5338',
        S
      );
    }
    for (const fx of [0.11, 0.29, 0.72, 0.9]) {
      drawBotanicalLotusBud(
        ctx,
        fx * W,
        H + 24 * S,
        (180 + overgrowth * 130) * S,
        33 * S,
        tCel,
        Math.round(fx * 100),
        beatPulse,
        S
      );
    }
    for (let p = 0; p < 6; p++) {
      drawBotanicalDriftingPetalOrMoth(ctx, W, H, tCel, p + 40, true, S);
    }

    // 6. Horizontal Pixel-Tear & P-Frame Motion-Vector Datamosh Smear
    if (moshAmt > 0.02) {
      applyBotanicalDatamoshPass(ctx, W, H, moshAmt, moshSeed, S, runtimeCache);
    }

    // 7. Global Risograph Paper Grain & Rough Print Texture
    const risoTile = ensureBotanicalRisoGrain(runtimeCache);
    ctx.save();
    const risoStep = Math.floor(t * 6.0);
    const ox = (risoStep * 53) % 256;
    const oy = (risoStep * 89) % 256;
    const pat = ctx.createPattern(risoTile, 'repeat');
    if (pat) {
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.55;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat;
      ctx.fillRect(ox, oy, W, H);
    }
    ctx.restore();

    // Intro / Outro Black Cuts
    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin ? Math.min(0.38, cfg.fade.fadeInSec * 0.3) : Math.min(0.9, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const blk = edSmoothstep(0.84, 1.0, uOut);
      if (blk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${blk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    runtimeCache.set('last:activePhase', `${activePhase} • Cel-Botanical Datamosh`);
    runtimeCache.set('last:activeWord', activeWordHud);
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('botanical:')) runtimeCache.delete(k);
    }
  },
};
