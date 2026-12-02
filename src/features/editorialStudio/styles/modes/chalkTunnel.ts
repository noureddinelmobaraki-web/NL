import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
  WordTiming,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import { sampleStyleAudioReactive, type StyleAudioReactive } from '../../engine/beatFxEngine';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edCubicBezier,
  edSmoothstep,
  edStyleHash01,
} from '../../engine/compositor2D';

interface ChalkHalftoneCache {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
}

function createPastelSunsetGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0.0, '#DDD96E');
  g.addColorStop(0.24, '#E3CA72');
  g.addColorStop(0.54, '#F0997E');
  g.addColorStop(0.82, '#E95CA2');
  g.addColorStop(1.0, '#DE4A8B');
  return g;
}

function ensureChalkHalftoneOverlay(
  W: number,
  H: number,
  S: number,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const tw = Math.max(64, Math.round(W * 0.5));
  const th = Math.max(36, Math.round(H * 0.5));
  const cached = runtimeCache.get('chalk_tunnel:halftone') as ChalkHalftoneCache | undefined;
  if (cached && cached.w === tw && cached.h === th) return cached.cv;

  const cv = cached?.cv || document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const hctx = cv.getContext('2d')!;
  hctx.clearRect(0, 0, tw, th);

  // Ben-Day Halftone Dot Clusters across chalkboard
  const step = Math.max(5, Math.round(7.5 * S));
  for (let row = 0, y = 0; y < th + step; row++, y += step * 0.866) {
    const xOff = row & 1 ? step * 0.5 : 0;
    for (let x = xOff; x < tw + step; x += step) {
      const n1 = Math.sin(x * 0.032 + y * 0.021) * Math.cos(x * 0.019 - y * 0.029);
      const n2 = edStyleHash01(((x | 0) * 73856093) ^ ((y | 0) * 19349663));
      const cluster = 0.5 + 0.5 * n1;
      if (cluster * 0.72 + n2 * 0.28 > 0.44) {
        const rDot = Math.max(0.65, (0.7 + cluster * 1.25) * Math.max(0.55, S * 0.55));
        const aDot = 0.045 + 0.095 * cluster * n2;
        const warm = n2 > 0.52;
        hctx.fillStyle = warm
          ? `rgba(240, 198, 162, ${aDot.toFixed(3)})`
          : `rgba(232, 228, 238, ${aDot.toFixed(3)})`;
        hctx.beginPath();
        hctx.arc(x, y, rDot, 0, Math.PI * 2);
        hctx.fill();
      }
    }
  }

  // Tactile chalk dust specks & faint slate scuffs
  for (let i = 0; i < 420; i++) {
    const px = edStyleHash01(i * 17 + 3) * tw;
    const py = edStyleHash01(i * 31 + 11) * th;
    const pr = 0.5 + edStyleHash01(i * 47 + 5) * 1.6;
    const pa = 0.03 + edStyleHash01(i * 61 + 19) * 0.09;
    hctx.fillStyle = `rgba(245, 240, 232, ${pa.toFixed(3)})`;
    hctx.fillRect(px, py, pr, pr);
  }

  runtimeCache.set('chalk_tunnel:halftone', { cv, w: tw, h: th } satisfies ChalkHalftoneCache);
  return cv;
}

type ChalkDecoMode =
  | 'hollow_grad'
  | 'solid_grad'
  | 'solid_white'
  | 'solid_charcoal'
  | 'hollow_charcoal';

function drawChalkDecoText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontPx: number,
  isRtl: boolean,
  mode: ChalkDecoMode,
  gradSpanW: number,
  S: number,
  heavyGrotesque = false,
  inkJitterT = 0
): void {
  if (!text) return;
  ctx.save();
  ctx.translate(x, y);
  if (inkJitterT > 0) {
    const jb = Math.floor(inkJitterT * 18.0);
    const jx = (edStyleHash01(jb * 13 + text.length) - 0.5) * 3.4 * S;
    const jy = (edStyleHash01(jb * 29 + 7) - 0.5) * 2.8 * S;
    const sk = (edStyleHash01(jb * 43 + 3) - 0.5) * 0.035;
    ctx.transform(1, sk * 0.4, sk, 1, jx, jy);
  }
  if (isRtl) {
    ctx.font = heavyGrotesque
      ? `800 ${Math.round(fontPx * 0.96)}px "EdArabicHeavy", "Cairo", sans-serif`
      : `700 ${Math.round(fontPx * 0.95)}px "EdArabicCondBold", "EdArabicHeavy", "Cairo", sans-serif`;
    ctx.direction = 'rtl';
  } else {
    ctx.font = heavyGrotesque
      ? `800 ${Math.round(fontPx)}px "EdWideHeavy", "EdGeoMonoline", sans-serif`
      : `600 ${Math.round(fontPx)}px "EdArtDecoGeo", "EdGeoMonoline", sans-serif`;
    ctx.direction = 'ltr';
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const span = Math.max(fontPx * 2.2, gradSpanW || fontPx * 5.0);
  const pGrad = createPastelSunsetGradient(ctx, -span * 0.5, -fontPx * 0.4, span * 0.5, fontPx * 0.4);

  if (mode === 'hollow_grad') {
    ctx.strokeStyle = pGrad;
    ctx.lineWidth = Math.max(1.8, 4.2 * S);
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 3;
    ctx.shadowColor = 'rgba(233, 92, 162, 0.30)';
    ctx.shadowBlur = 8 * S;
    ctx.strokeText(text, 0, 0);
  } else if (mode === 'solid_grad') {
    ctx.fillStyle = pGrad;
    ctx.shadowColor = 'rgba(240, 153, 126, 0.28)';
    ctx.shadowBlur = 10 * S;
    ctx.fillText(text, 0, 0);
  } else if (mode === 'solid_white') {
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(233, 92, 162, 0.52)';
    ctx.shadowBlur = 14 * S;
    ctx.fillText(text, 0, 0);
  } else if (mode === 'solid_charcoal') {
    ctx.fillStyle = '#0A0A0C';
    ctx.fillText(text, 0, 0);
  } else if (mode === 'hollow_charcoal') {
    ctx.strokeStyle = '#0A0A0C';
    ctx.lineWidth = Math.max(1.8, 3.8 * S);
    ctx.strokeText(text, 0, 0);
  }
  ctx.restore();
}

function drawChalkTriangleTunnel(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  S: number,
  ar: StyleAudioReactive,
  alphaMul = 1.0
): void {
  if (alphaMul <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alphaMul;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const speed = 0.42 + 0.16 * ar.energy;
  const nTri = 18;
  const maxR = Math.hypot(W, H) * 0.68;

  // 1. Flying Micro-Triangle Confetti in 3D space
  for (let i = 0; i < 26; i++) {
    const h1 = edStyleHash01(i * 37 + 11);
    const h2 = edStyleHash01(i * 59 + 23);
    const h3 = edStyleHash01(i * 83 + 7);
    const zDepth = (h1 + t * (0.28 + 0.22 * h2)) % 1.0;
    const persp = Math.pow(zDepth, 1.85);
    const angPos = h3 * Math.PI * 2 + t * (0.25 * (h2 - 0.5));
    const radPos = (0.12 + 0.78 * persp) * maxR * 0.85;
    const px = cx + Math.cos(angPos) * radPos;
    const py = cy + Math.sin(angPos) * radPos * 0.68;
    const rShard = (4.5 + 16.0 * persp) * S;
    const spin = t * (1.8 + h1 * 2.6) + i;
    const aShard = Math.sin(zDepth * Math.PI) * 0.78;
    if (aShard <= 0.02) continue;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(spin);
    ctx.globalAlpha = alphaMul * aShard;
    const cPick = i % 3;
    ctx.strokeStyle = cPick === 0 ? '#DDD96E' : cPick === 1 ? '#F0997E' : '#E95CA2';
    ctx.lineWidth = Math.max(1.2, 2.2 * S);
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI * 0.5 + k * ((Math.PI * 2) / 3);
      const vx = Math.cos(a) * rShard;
      const vy = Math.sin(a) * rShard;
      if (k === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    if (i % 4 === 0) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    } else {
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Procedural 3D Z-Instanced Rotating Equilateral Triangle Tunnel
  for (let i = 0; i < nTri; i++) {
    const zFrac = (i / nTri + t * speed) % 1.0;
    const pScale = Math.pow(zFrac, 2.35);
    const rTri = Math.max(8 * S, pScale * maxR * (1.0 + 0.06 * ar.pulse));
    const rot = (1.0 - zFrac) * 1.45 + Math.sin(t * 0.65 + zFrac * 3.1) * 0.22;
    const fadeIn = edSmoothstep(0.02, 0.18, zFrac);
    const fadeOut = 1.0 - edSmoothstep(0.88, 1.0, zFrac);
    const triA = fadeIn * fadeOut;
    if (triA <= 0.015) continue;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.globalAlpha = alphaMul * triA;
    ctx.strokeStyle = createPastelSunsetGradient(ctx, -rTri, -rTri * 0.5, rTri, rTri * 0.6);
    ctx.lineWidth = Math.max(1.4, (1.8 + 4.2 * pScale) * S);
    ctx.shadowColor = 'rgba(233, 92, 162, 0.50)';
    ctx.shadowBlur = (6 + 14 * pScale) * S;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI * 0.5 + k * ((Math.PI * 2) / 3);
      const vx = Math.cos(a) * rTri;
      const vy = Math.sin(a) * rTri;
      if (k === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawChalkOscilloscopeMatrix(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  S: number,
  ar: StyleAudioReactive,
  alphaMul = 1.0
): void {
  if (alphaMul <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alphaMul;

  const bgG = ctx.createLinearGradient(0, 0, W, H);
  bgG.addColorStop(0.0, 'rgba(92, 68, 28, 0.34)');
  bgG.addColorStop(0.5, 'rgba(38, 18, 34, 0.40)');
  bgG.addColorStop(1.0, 'rgba(96, 22, 58, 0.38)');
  ctx.fillStyle = bgG;
  ctx.fillRect(0, 0, W, H);

  const cy = H * 0.5;
  const nRows = 7;
  const nCols = 44;
  for (let side = -1; side <= 1; side += 2) {
    for (let r = 1; r <= nRows; r++) {
      const u = (r - 0.5 + ((t * 0.55) % 1.0)) / nRows;
      const persp = Math.pow(u, 1.75);
      const yRow = cy + side * (58 * S + persp * H * 0.44);
      if (yRow < -10 || yRow > H + 10) continue;
      const xSpread = W * (0.42 + 0.72 * persp);
      const dotR = Math.max(1.0, (1.1 + 2.6 * persp) * S);
      const aRow = edSmoothstep(0.0, 0.25, u) * (1.0 - edSmoothstep(0.85, 1.0, u)) * 0.78;
      for (let c = 0; c < nCols; c++) {
        const cu = c / (nCols - 1) - 0.5;
        const px = W * 0.5 + cu * xSpread;
        if (px < -10 || px > W + 10) continue;
        const waveLift = Math.sin(cu * 9.0 + t * 3.4 + r) * (4.5 * S * ar.energy);
        const cMix = cu + 0.5;
        ctx.fillStyle = cMix < 0.35 ? '#DDD96E' : cMix < 0.68 ? '#F0997E' : '#E95CA2';
        ctx.globalAlpha = alphaMul * aRow;
        ctx.beginPath();
        ctx.arc(px, yRow + waveLift, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Real-Time Glowing Pink-White Audio Waveform along Y=50%
  const amp = (22 + 96 * ar.energy + 44 * ar.bass + 28 * ar.pulse) * S;
  const nPts = 180;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i <= nPts; i++) {
      const u = i / nPts;
      const px = u * W;
      const env = Math.sin(u * Math.PI);
      const w1 = Math.sin(u * 26.0 - t * 11.5);
      const w2 = 0.55 * Math.sin(u * 61.0 + t * 19.2);
      const w3 = 0.32 * Math.cos(u * 113.0 - t * 27.0);
      const py = cy + (w1 + w2 + w3) * 0.54 * amp * Math.pow(env, 0.65);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (pass === 0) {
      ctx.strokeStyle = '#E95CA2';
      ctx.lineWidth = Math.max(3.0, 7.5 * S);
      ctx.shadowColor = '#FF6EC7';
      ctx.shadowBlur = 18 * S;
      ctx.globalAlpha = alphaMul * 0.62;
    } else {
      ctx.strokeStyle = '#FFF4FA';
      ctx.lineWidth = Math.max(1.6, 3.0 * S);
      ctx.shadowColor = '#E95CA2';
      ctx.shadowBlur = 8 * S;
      ctx.globalAlpha = alphaMul * 0.96;
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawChalkDuotoneWaves(
  ctx: CanvasRenderingContext2D,
  W: number,
  _H: number,
  t: number,
  S: number,
  ar: StyleAudioReactive,
  yTop: number,
  hBand: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, yTop, W, hBand);
  ctx.clip();

  const nLayers = 5;
  for (let l = 0; l < nLayers; l++) {
    const lu = l / Math.max(1, nLayers - 1);
    const baseY = yTop + hBand * (0.2 + 0.68 * lu);
    ctx.beginPath();
    ctx.moveTo(0, yTop + hBand);
    const steps = 72;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = u * W;
      const crest =
        Math.sin(u * (8.0 + l * 2.5) + t * (1.8 + l * 0.45) + l * 1.4) *
          (16 + 18 * ar.energy) *
          S +
        Math.cos(u * 19.0 - t * 2.9 + l) * 7.5 * S;
      ctx.lineTo(px, baseY + crest);
    }
    ctx.lineTo(W, yTop + hBand);
    ctx.closePath();
    if (l % 2 === 0) {
      ctx.fillStyle = createPastelSunsetGradient(ctx, 0, baseY - 30 * S, W, baseY + 60 * S);
      ctx.globalAlpha = 0.85;
    } else {
      ctx.fillStyle = l === nLayers - 1 ? '#FFFFFF' : '#17171A';
      ctx.globalAlpha = l === nLayers - 1 ? 0.88 : 0.92;
    }
    ctx.fill();
  }

  const foamDots = 68;
  for (let i = 0; i < foamDots; i++) {
    const u = (i / foamDots + t * 0.06) % 1.0;
    const px = u * W;
    const py =
      yTop +
      hBand * (0.24 + 0.55 * edStyleHash01(i * 23 + 5)) +
      Math.sin(u * 12.0 + t * 2.4) * 14 * S;
    const r = (1.8 + 3.8 * edStyleHash01(i * 41 + 9)) * S;
    ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#DDD96E';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawChalkGeometricWipe(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  uWipe: number,
  wipeIdx: number,
  S: number
): void {
  if (uWipe <= 0.01 || uWipe >= 0.99) return;
  const bell = Math.sin(uWipe * Math.PI);
  ctx.save();
  const kind = ((wipeIdx % 3) + 3) % 3;
  if (kind === 0) {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const maxR = Math.hypot(W, H) * 0.56;
    for (let k = 0; k < 3; k++) {
      const r = maxR * edClamp(uWipe * 1.15 - k * 0.12, 0.02, 1.2);
      const a0 = k * 2.09 + uWipe * 5.2;
      const span = Math.PI * (0.65 + 1.15 * bell);
      ctx.strokeStyle = k === 0 ? '#DDD96E' : k === 1 ? '#F0997E' : '#E95CA2';
      ctx.lineWidth = Math.max(3, (18 - k * 4) * bell * S);
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a0 + span);
      ctx.stroke();
    }
  } else if (kind === 1) {
    const cols = 8;
    const rows = 5;
    const cw = W / cols;
    const ch = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const d = (c + r) / (cols + rows - 2);
        const local = 1.0 - Math.min(1.0, Math.abs(uWipe - d) * 3.4);
        if (local <= 0.02) continue;
        const sz = local * 0.92;
        ctx.fillStyle = (c + r) & 1 ? '#E95CA2' : '#DDD96E';
        ctx.globalAlpha = local * 0.68;
        ctx.fillRect(
          c * cw + cw * (1 - sz) * 0.5,
          r * ch + ch * (1 - sz) * 0.5,
          cw * sz,
          ch * sz
        );
      }
    }
  } else {
    ctx.translate(W * 0.5, H * 0.5);
    const R = Math.hypot(W, H) * 0.65;
    const aStart = -Math.PI + uWipe * Math.PI * 2;
    const aSpan = Math.PI * 0.55 * bell;
    ctx.fillStyle = createPastelSunsetGradient(ctx, -R * 0.5, -R * 0.5, R * 0.5, R * 0.5);
    ctx.globalAlpha = 0.65 * bell;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, aStart, aStart + aSpan);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export const chalkTunnelStylePlugin: StyleRendererPlugin = {
  id: 'chalk_tunnel',
  name: 'Pastel Chalkboard & 3D Tunnel',
  arabicLabel: 'سبورة باستيل ونفق مثلثات 3D',
  category: 'retro',
  usesWebGL: false,

  render(params: StyleRenderContext): { activePhaseLabel?: string; activeWord?: string } {
    const {
      ctx,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines: cues,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const ar = sampleStyleAudioReactive(params);
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const fOut = cfg.fade.enabled ? Math.max(0.8, cfg.fade.fadeOutSec || 3.0) : 0.0;
    const tOutroStart = Math.max(0.5, totalDur - fOut);
    const inOutro = cfg.fade.enabled && fOut > 0.05 && t >= tOutroStart;

    const introWin = computeStyleIntroWindow(cfg, cues);
    const inIntro = Boolean(introWin && t >= introWin.start && t < introWin.end && !inOutro);

    // 1. Matte Charcoal Chalkboard Base
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'chalk_tunnel');

    let activeCue: TimedLine | null = null;
    let activeCueIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.04 && t <= cues[i].end + 0.16) {
        activeCue = cues[i];
        activeCueIdx = i;
        break;
      }
    }

    let activePhase = 'Chalkboard Pastel Tunnel';
    let activeWordHud = '—';

    // 2. INTRO: Oscilloscope + 3D Triangle Tunnel + Fanned Accordion Echo Title
    if (inIntro && introWin) {
      const durI = Math.max(0.35, introWin.end - introWin.start);
      const uI = edClamp((t - introWin.start) / durI, 0, 1);
      const envI = edSmoothstep(0.0, 0.16, uI) * (1.0 - edSmoothstep(0.84, 1.0, uI));
      drawChalkTriangleTunnel(ctx, W, H, t, S, ar, 0.85 * envI);
      drawChalkOscilloscopeMatrix(ctx, W, H, t, S, ar, 0.45 * envI);

      const rawTitle = String(introWin.title || cfg.cover.songTitleBelow || '').trim();
      if (rawTitle) {
        const isRtl = hasArabicText(rawTitle);
        const disp = isRtl ? rawTitle : rawTitle.toUpperCase();
        const fontPx = Math.max(28, Math.round(118 * S));
        const converge = 1.0 - edCubicBezier(0.22, 1.0, 0.36, 1.0, edClamp(uI / 0.58, 0, 1));
        ctx.save();
        ctx.globalAlpha = envI;
        for (let k = 10; k >= 1; k--) {
          ctx.save();
          ctx.translate(W * 0.5 - k * 15 * S * converge, H * 0.5 - k * 9 * S * converge);
          ctx.rotate(-k * 0.042 * converge);
          const scK = Math.pow(0.955, k * (0.35 + 0.65 * converge));
          ctx.scale(scK, scK);
          ctx.globalAlpha = envI * Math.pow(0.84, k) * 0.78;
          drawChalkDecoText(ctx, disp, 0, 0, fontPx, isRtl, 'hollow_grad', W * 0.68, S, false, 0);
          ctx.restore();
        }
        drawChalkDecoText(ctx, disp, W * 0.5, H * 0.5, fontPx, isRtl, 'solid_white', W * 0.68, S, false, 0);
        ctx.restore();
        activeWordHud = rawTitle;
      }
      activePhase = 'Intro • 3D Neon Triangle Tunnel + Echo Title';
    } else if (!inOutro && activeCue) {
      // 3. ACTIVE LYRIC CUE: 5 Spatial Kinetic Layouts
      const rawWords: WordTiming[] =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) curWordIdx = i;
      }
      const curWordObj = rawWords[curWordIdx] || {
        word: activeCue.text,
        text: activeCue.text,
        start: activeCue.start,
        end: activeCue.end,
      };
      const rawWordTxt = String(curWordObj.text || curWordObj.word || activeCue.text || '').trim();
      const dispWord = isRtl ? rawWordTxt : rawWordTxt.toUpperCase();
      const dispCue = isRtl
        ? String(activeCue.text || '').trim()
        : String(activeCue.text || '').trim().toUpperCase();
      activeWordHud = rawWordTxt || dispCue;

      const cueDur = Math.max(0.28, activeCue.end - activeCue.start);
      const uCue = edClamp((t - activeCue.start) / cueDur, 0, 1);
      const wDur = Math.max(
        0.16,
        Number(curWordObj.end ?? activeCue.end) - Number(curWordObj.start ?? activeCue.start)
      );
      const uWord = edClamp((t - Number(curWordObj.start ?? activeCue.start)) / wDur, 0, 1);

      const layoutMode = ((activeCueIdx % 5) + 5) % 5;

      if (layoutMode === 0) {
        drawChalkTriangleTunnel(ctx, W, H, t, S, ar, 1.0);
        const fontPx = Math.max(30, Math.round((dispWord.length > 9 ? 112 : 146) * S));
        const fanOpen = 1.0 - edCubicBezier(0.18, 0.95, 0.32, 1.0, edClamp(uWord / 0.68, 0, 1));
        const echoCount = 12;
        for (let k = echoCount; k >= 1; k--) {
          ctx.save();
          const diagDir = curWordIdx & 1 ? 1 : -1;
          const dx = diagDir * k * (16 * S * (0.22 + 0.78 * fanOpen));
          const dy = -k * (10.5 * S * (0.22 + 0.78 * fanOpen));
          const dAng = diagDir * k * 0.052 * (0.18 + 0.82 * fanOpen);
          const dSc = Math.pow(0.945, k);
          ctx.translate(W * 0.5 + dx, H * 0.5 + dy);
          ctx.rotate(dAng);
          ctx.scale(dSc, dSc);
          ctx.globalAlpha = Math.pow(0.84, k) * 0.85;
          drawChalkDecoText(ctx, dispWord, 0, 0, fontPx, isRtl, 'hollow_grad', W * 0.6, S, false, 0);
          ctx.restore();
        }
        drawChalkDecoText(ctx, dispWord, W * 0.5, H * 0.5, fontPx, isRtl, 'solid_white', W * 0.62, S, false, 0);
        if (rawWords.length > 1) {
          ctx.save();
          ctx.globalAlpha = 0.78;
          drawChalkDecoText(
            ctx,
            dispCue,
            W * 0.5,
            H * 0.84,
            Math.max(18, Math.round(44 * S)),
            isRtl,
            'solid_grad',
            W * 0.75,
            S,
            false,
            0
          );
          ctx.restore();
        }
        activePhase = '3D Neon Triangle Tunnel + Fanned Echo';
      } else if (layoutMode === 1) {
        const clapIn = edCubicBezier(0.22, 1.0, 0.36, 1.0, edClamp(uCue / 0.18, 0, 1));
        const whipU = edSmoothstep(0.8, 0.98, uCue);
        const whipAng = whipU * (Math.PI * 0.5);
        const shutterH = H * (0.5 - 0.14 * clapIn);

        const nBlur = whipU > 0.02 && whipU < 0.98 ? 5 : 1;
        for (let b = nBlur - 1; b >= 0; b--) {
          const bAng = whipAng - b * 0.045 * Math.sin(whipU * Math.PI);
          ctx.save();
          ctx.globalAlpha = b === 0 ? 1.0 : 0.24 / b;
          ctx.translate(W * 0.5, H * 0.5);
          ctx.rotate(bAng);
          const spanD = Math.hypot(W, H) * 0.65;
          const bandHalf = H * 0.5 - shutterH;
          const topGrad = createPastelSunsetGradient(ctx, -W * 0.5, 0, W * 0.5, 0);
          const botGrad = createPastelSunsetGradient(ctx, W * 0.5, 0, -W * 0.5, 0);
          ctx.fillStyle = topGrad;
          ctx.fillRect(-spanD, -spanD, spanD * 2, spanD - bandHalf);
          ctx.fillStyle = botGrad;
          ctx.fillRect(-spanD, bandHalf, spanD * 2, spanD - bandHalf);

          const fontPx = Math.max(28, Math.round((dispCue.length > 16 ? 108 : 142) * S));
          const fillStyleMode: ChalkDecoMode = curWordIdx % 2 === 0 ? 'solid_grad' : 'hollow_grad';
          drawChalkDecoText(
            ctx,
            rawWords.length > 4 ? dispWord : dispCue,
            0,
            0,
            fontPx,
            isRtl,
            fillStyleMode,
            W * 0.76,
            S,
            false,
            0
          );
          ctx.restore();
        }
        activePhase = 'Gradient Shutters + 90° Whip Spin';
      } else if (layoutMode === 2) {
        ctx.save();
        const miniPx = Math.max(12, Math.round(21 * S));
        ctx.font = isRtl
          ? `700 ${miniPx}px "EdArabicCondBold", "Cairo", sans-serif`
          : `600 ${miniPx}px "EdArtDecoGeo", sans-serif`;
        ctx.textBaseline = 'middle';
        const tileTxt = `${dispWord}   `;
        const tw = Math.max(48 * S, ctx.measureText(tileTxt).width);
        const rowH = Math.max(20, Math.round(32 * S));
        const nRows = Math.ceil(H / rowH) + 1;
        ctx.fillStyle = createPastelSunsetGradient(ctx, 0, 0, W, H);
        for (let r = 0; r < nRows; r++) {
          const dir = r & 1 ? 1 : -1;
          const xShift = (((t * 58 * S * dir) % tw) + tw) % tw - tw;
          const yRow = r * rowH + rowH * 0.5;
          ctx.globalAlpha = r & 1 ? 0.34 : 0.22;
          for (let x = xShift - tw; x < W + tw; x += tw) {
            ctx.fillText(tileTxt, x, yRow);
          }
        }
        ctx.restore();

        const cx0 = W * 0.22;
        const cy0 = H * 0.25;
        const cw = W * 0.56;
        const ch = H * 0.5;
        const pop = edCubicBezier(0.2, 1.0, 0.3, 1.0, edClamp(uCue / 0.16, 0, 1));
        ctx.save();
        ctx.translate(W * 0.5, H * 0.5);
        ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);
        ctx.translate(-W * 0.5, -H * 0.5);

        ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
        ctx.shadowBlur = 28 * S;
        ctx.fillStyle = createPastelSunsetGradient(ctx, cx0, cy0, cx0 + cw, cy0 + ch);
        ctx.fillRect(cx0, cy0, cw, ch);
        ctx.shadowBlur = 0;

        const pad = 14 * S;
        ctx.strokeStyle = '#0A0A0C';
        ctx.lineWidth = Math.max(1.5, 2.8 * S);
        ctx.strokeRect(cx0 + pad, cy0 + pad, cw - pad * 2, ch - pad * 2);

        const fontPx = Math.max(30, Math.round((dispWord.length > 9 ? 112 : 148) * S));
        const cardMode: ChalkDecoMode =
          ar.onBeat || (curWordIdx & 1) === 1 ? 'hollow_charcoal' : 'solid_charcoal';
        drawChalkDecoText(ctx, dispWord, W * 0.5, H * 0.47, fontPx, isRtl, cardMode, cw * 0.86, S, true, t);
        if (rawWords.length > 1) {
          drawChalkDecoText(
            ctx,
            dispCue,
            W * 0.5,
            cy0 + ch - 42 * S,
            Math.max(15, Math.round(28 * S)),
            isRtl,
            'solid_charcoal',
            cw * 0.86,
            S,
            false,
            0
          );
        }
        ctx.restore();
        activePhase = 'Framed Pastel Card + Wallpaper Grid';
      } else if (layoutMode === 3) {
        ctx.save();
        ctx.fillStyle = createPastelSunsetGradient(ctx, 0, 0, W, H * 0.5);
        ctx.fillRect(0, 0, W, H * 0.5);
        ctx.restore();
        drawChalkDuotoneWaves(ctx, W, H, t, S, ar, H * 0.5, H * 0.5);

        const fontPx = Math.max(26, Math.round((dispCue.length > 16 ? 88 : 112) * S));
        const dispTxt = rawWords.length > 4 ? dispWord : dispCue;
        const spread =
          (1.0 - edCubicBezier(0.22, 1.0, 0.36, 1.0, edClamp(uWord / 0.55, 0, 1)) * 0.32) *
          fontPx *
          0.96;
        for (let k = -2; k <= 2; k++) {
          if (k === 0) continue;
          ctx.save();
          ctx.globalAlpha = k === -1 || k === 1 ? 0.52 : 0.24;
          const mStyle: ChalkDecoMode = k < 0 ? 'hollow_charcoal' : 'hollow_grad';
          drawChalkDecoText(ctx, dispTxt, W * 0.5, H * 0.5 + k * spread, fontPx, isRtl, mStyle, W * 0.8, S, false, 0);
          ctx.restore();
        }
        drawChalkDecoText(
          ctx,
          dispTxt,
          W * 0.5,
          H * 0.5,
          fontPx,
          isRtl,
          'solid_charcoal',
          W * 0.82,
          S,
          true,
          ar.energy > 0.55 ? t : 0
        );
        activePhase = 'Split Horizon + Duotone Halftone Waves';
      } else {
        ctx.save();
        const leftG = ctx.createLinearGradient(0, 0, W * 0.2, H);
        leftG.addColorStop(0.0, '#DDD96E');
        leftG.addColorStop(1.0, '#F0997E');
        ctx.fillStyle = leftG;
        ctx.fillRect(0, 0, W * 0.2, H);

        const rightG = ctx.createLinearGradient(W * 0.8, 0, W, H);
        rightG.addColorStop(0.0, '#F0997E');
        rightG.addColorStop(1.0, '#E95CA2');
        ctx.fillStyle = rightG;
        ctx.fillRect(W * 0.8, 0, W * 0.2, H);

        ctx.strokeStyle = '#FFFFFF';
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(1.2, 2.5 * S);
        ctx.beginPath();
        ctx.moveTo(W * 0.2, 0);
        ctx.lineTo(W * 0.2, H);
        ctx.moveTo(W * 0.8, 0);
        ctx.lineTo(W * 0.8, H);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(W * 0.205, 0, W * 0.59, H);
        ctx.clip();

        const fontPx = Math.max(24, Math.round(98 * S));
        const rowStep = fontPx * 1.24;
        const scrollCenterY = H * 0.54 - (uCue - 0.5) * 48 * S;
        for (let wi = 0; wi < rawWords.length; wi++) {
          const wRaw = String(rawWords[wi].text || rawWords[wi].word || '').trim();
          const wTxt = isRtl ? wRaw : wRaw.toUpperCase();
          const rel = wi - curWordIdx;
          const wy = scrollCenterY + rel * rowStep;
          if (wy < -fontPx || wy > H + fontPx) continue;
          const isCur = wi === curWordIdx;
          ctx.save();
          ctx.globalAlpha = isCur ? 1.0 : Math.max(0.24, 0.78 - Math.abs(rel) * 0.22);
          drawChalkDecoText(
            ctx,
            wTxt,
            W * 0.5,
            wy,
            isCur ? Math.round(fontPx * 1.08) : fontPx,
            isRtl,
            isCur ? 'solid_grad' : 'hollow_grad',
            W * 0.54,
            S,
            false,
            0
          );
          ctx.restore();
        }
        ctx.restore();
        activePhase = 'Side-Banked Vertical Chalk Scroll';
      }

      if (uCue < 0.14) {
        drawChalkGeometricWipe(ctx, W, H, 0.5 + (uCue / 0.14) * 0.5, activeCueIdx, S);
      } else if (uCue > 0.88) {
        drawChalkGeometricWipe(ctx, W, H, ((uCue - 0.88) / 0.12) * 0.5, activeCueIdx + 1, S);
      }
    } else if (!inOutro) {
      drawChalkOscilloscopeMatrix(ctx, W, H, t, S, ar, 1.0);
      activePhase = 'Live Audio Oscilloscope + 3D Dotted Matrix';
    }

    // 5. OUTRO
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const fadeSig = 1.0 - edSmoothstep(0.72, 0.96, uOut);
      drawChalkTriangleTunnel(ctx, W, H, t, S, ar, 0.75 * fadeSig);
      drawChalkOscilloscopeMatrix(ctx, W, H, t, S, ar, 0.65 * fadeSig);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const dispSig = isRtl ? sigText : sigText.toUpperCase();
      ctx.save();
      ctx.globalAlpha = fadeSig;
      drawChalkDecoText(ctx, dispSig, W * 0.5, H * 0.48, Math.max(26, Math.round(96 * S)), isRtl, 'solid_grad', W * 0.6, S, false, 0);
      drawChalkDecoText(ctx, dispSig, W * 0.5, H * 0.48, Math.max(26, Math.round(96 * S)), isRtl, 'hollow_grad', W * 0.6, S, false, 0);
      ctx.restore();
      activePhase = `Outro • Chalk Tunnel Signature (${Math.round(uOut * 100)}%)`;
      activeWordHud = sigText;
    }

    // 6. GLOBAL UNIFIED TACTILE CHALKBOARD OVERLAY
    const htCv = ensureChalkHalftoneOverlay(W, H, S, runtimeCache);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.85;
    ctx.drawImage(htCv, 0, 0, W, H);
    ctx.restore();

    ctx.save();
    const vig = ctx.createRadialGradient(
      W * 0.5,
      H * 0.5,
      H * 0.3,
      W * 0.5,
      H * 0.5,
      Math.hypot(W, H) * 0.6
    );
    vig.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
    vig.addColorStop(0.72, 'rgba(10, 10, 14, 0.16)');
    vig.addColorStop(1.0, 'rgba(6, 6, 9, 0.54)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // 7. Master Fade-In & Fade-Out
    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.38, cfg.fade.fadeInSec * 0.3)
        : Math.min(0.9, cfg.fade.fadeInSec);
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

    const activePhaseLabel = `${activePhase} • Pastel Chalkboard & 3D Tunnel`;
    runtimeCache.set('last:activePhase', activePhaseLabel);
    runtimeCache.set('last:activeWord', activeWordHud);
    return { activePhaseLabel, activeWord: activeWordHud };
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('chalk_tunnel:')) runtimeCache.delete(k);
    }
  },
};
