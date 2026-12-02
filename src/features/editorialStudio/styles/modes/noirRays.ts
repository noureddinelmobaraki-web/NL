import type {
  StyleRenderContext,
  StyleRendererPlugin,
  WordTiming,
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

interface NoirTiles {
  ditherCv: HTMLCanvasElement;
  grungeCv: HTMLCanvasElement;
}

function ensureNoirDitherAndGrunge(runtimeCache: Map<string, unknown>): NoirTiles {
  const existing = runtimeCache.get('noir_rays:tiles') as NoirTiles | undefined;
  if (existing) return existing;

  // 1.5% Fine Linear Anti-Banding Dither Tile
  const dCv = document.createElement('canvas');
  dCv.width = 192;
  dCv.height = 192;
  const dCtx = dCv.getContext('2d');
  if (dCtx) {
    const dImg = dCtx.createImageData(192, 192);
    for (let i = 0; i < 192 * 192; i++) {
      const v = Math.round(128 + (edStyleHash01(i * 37 + 11) - 0.5) * 44);
      dImg.data[i * 4] = v;
      dImg.data[i * 4 + 1] = v + 2;
      dImg.data[i * 4 + 2] = v + 4;
      dImg.data[i * 4 + 3] = 15;
    }
    dCtx.putImageData(dImg, 0, 0);
  }

  // Subtle Luma Grunge Erosion Tile for Opening Title
  const gCv = document.createElement('canvas');
  gCv.width = 256;
  gCv.height = 128;
  const gCtx = gCv.getContext('2d');
  if (gCtx) {
    const gImg = gCtx.createImageData(256, 128);
    for (let i = 0; i < 256 * 128; i++) {
      const n1 = edStyleHash01(i * 17 + 53);
      const n2 = edStyleHash01(Math.floor(i / 3) * 89 + 19);
      const erode = n1 * 0.6 + n2 * 0.4 < 0.24 ? Math.round(90 + n1 * 120) : 255;
      gImg.data[i * 4] = 255;
      gImg.data[i * 4 + 1] = 255;
      gImg.data[i * 4 + 2] = 255;
      gImg.data[i * 4 + 3] = erode;
    }
    gCtx.putImageData(gImg, 0, 0);
  }

  const bundle: NoirTiles = { ditherCv: dCv, grungeCv: gCv };
  runtimeCache.set('noir_rays:tiles', bundle);
  return bundle;
}

function drawNoirSpyApertureSequence(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  progress: number,
  isClosing: boolean,
  t: number,
  S: number
): void {
  ctx.save();
  const cx = W * 0.5;
  const cy = H * 0.5;
  const openU = isClosing
    ? 1.0 - edClamp(progress * 1.15, 0, 1)
    : edCubicBezier(0.22, 0.85, 0.3, 1.0, edClamp((progress - 0.18) / 0.82, 0, 1));

  if (!isClosing && progress < 0.45) {
    const cAlpha = (1.0 - progress / 0.45) * 0.55;
    for (let k = 0; k < 3; k++) {
      const gx = edLerp(W * (0.15 + k * 0.14), cx, edClamp(progress / 0.35, 0, 1));
      ctx.beginPath();
      ctx.arc(gx, cy, (95 + k * 28) * S, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(143, 198, 206, ${(cAlpha * (0.5 + k * 0.2)).toFixed(3)})`;
      ctx.fill();
    }
  }

  const irisR = edLerp(155 * S, Math.hypot(W, H) * 0.62, openU);

  // High-contrast Duotone Teal/Black Silhouette inside Iris
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.clip();
  const ig = ctx.createRadialGradient(cx, cy, irisR * 0.08, cx, cy, irisR);
  ig.addColorStop(0.0, isClosing ? '#197278' : '#8FC6CE');
  ig.addColorStop(0.65, '#125E63');
  ig.addColorStop(1.0, '#07171A');
  ctx.fillStyle = ig;
  ctx.fillRect(cx - irisR, cy - irisR, irisR * 2, irisR * 2);

  const silX = isClosing ? cx : cx + irisR * 0.28;
  const silY = cy + irisR * 0.22;
  const silS = Math.min(220 * S, irisR * 0.62);
  ctx.fillStyle = '#04090B';
  ctx.beginPath();
  ctx.arc(silX, silY - silS * 0.54, silS * 0.24, 0, Math.PI * 2);
  ctx.moveTo(silX - silS * 0.68, silY + silS * 0.72);
  ctx.quadraticCurveTo(silX - silS * 0.55, silY - silS * 0.18, silX - silS * 0.18, silY - silS * 0.26);
  ctx.lineTo(silX + silS * 0.18, silY - silS * 0.26);
  ctx.quadraticCurveTo(silX + silS * 0.55, silY - silS * 0.18, silX + silS * 0.68, silY + silS * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Outer dark barrel mask + Curved Rifling Spiral Blades
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(4, 9, 11, 0.94)';
  ctx.fill();

  const bladeCount = 10;
  const rotBase = t * 0.28 * (isClosing ? -1 : 1);
  ctx.strokeStyle = 'rgba(180, 224, 230, 0.28)';
  ctx.lineWidth = Math.max(1.4, 2.4 * S);
  for (let b = 0; b < bladeCount; b++) {
    const a0 = rotBase + (b / bladeCount) * Math.PI * 2;
    const a1 = a0 + 0.72;
    const rOuter = Math.max(W, H) * 0.78;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * irisR, cy + Math.sin(a0) * irisR);
    ctx.quadraticCurveTo(
      cx + Math.cos(a0 + 0.36) * (irisR + 180 * S),
      cy + Math.sin(a0 + 0.36) * (irisR + 180 * S),
      cx + Math.cos(a1) * rOuter,
      cy + Math.sin(a1) * rOuter
    );
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(196, 224, 228, 0.55)';
  ctx.lineWidth = Math.max(1.5, 2.8 * S);
  ctx.stroke();
  ctx.restore();

  if (isClosing && progress > 0.25) {
    ctx.fillStyle = `rgba(196, 224, 228, ${(edClamp((progress - 0.25) / 0.4, 0, 1) * 0.58).toFixed(3)})`;
    ctx.font = `500 ${Math.max(10, Math.round(13 * S))}px "EdGeoMonoline", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(
      'ORCHESTRAL CINEMATIC TITLE SEQUENCE  •  ANAMORPHIC OPTICS  •  1080P LINEAR COMPOSITE',
      W * 0.5,
      H * 0.92
    );
  }
  ctx.restore();
}

function drawNoirAtmosphericPlates(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  songProg: number,
  energy: number,
  beatPulse: number,
  S: number
): void {
  const wAqua = 1.0 - edSmoothstep(0.28, 0.44, songProg);
  const wEmber = edSmoothstep(0.24, 0.4, songProg) * (1.0 - edSmoothstep(0.6, 0.74, songProg));
  const wSmoke = edSmoothstep(0.56, 0.72, songProg);

  ctx.save();
  // Chapter 1: Aquatic Caustics & Faint Lower Mirror Reflection
  if (wAqua > 0.01) {
    ctx.save();
    ctx.globalAlpha = wAqua * 0.44;
    ctx.globalCompositeOperation = 'screen';
    for (let k = 0; k < 7; k++) {
      const cy = H * (0.2 + k * 0.1) + Math.sin(t * 0.7 + k * 1.4) * 22 * S;
      const rx = W * (0.35 + (k % 3) * 0.14);
      const cx = W * 0.5 + Math.cos(t * 0.45 + k * 1.9) * W * 0.18;
      const g = ctx.createRadialGradient(cx, cy, 8 * S, cx, cy, rx);
      g.addColorStop(0.0, 'rgba(196, 224, 228, 0.34)');
      g.addColorStop(0.55, 'rgba(101, 115, 118, 0.14)');
      g.addColorStop(1.0, 'rgba(10, 19, 21, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const mg = ctx.createLinearGradient(0, H * 0.76, 0, H);
    mg.addColorStop(0.0, 'rgba(196, 224, 228, 0.10)');
    mg.addColorStop(0.5, 'rgba(101, 115, 118, 0.18)');
    mg.addColorStop(1.0, 'rgba(8, 15, 17, 0.04)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, H * 0.76, W, H * 0.24);
    ctx.restore();
  }

  // Chapter 2: Out-of-Focus Camera-Lens Ember & Flame Bokeh Discs
  if (wEmber > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const emberCols: Array<[number, number, number]> = [
      [245, 168, 28],
      [219, 89, 16],
      [107, 35, 10],
    ];
    for (let i = 0; i < 28; i++) {
      const h1 = edStyleHash01(i * 97 + 13);
      const h2 = edStyleHash01(i * 179 + 41);
      const rise = (t * (0.045 + h1 * 0.05) + h2) % 1.0;
      const bx = (h1 * 1.08 - 0.04 + Math.sin(t * 0.55 + i) * 0.035) * W;
      const by = (1.1 - rise * 1.2) * H;
      const rad = (34 + (i % 5) * 26) * S * (1.0 + beatPulse * 0.16);
      const c = emberCols[i % 3];
      const alpha =
        wEmber * (0.1 + (1.0 - Math.abs(rise - 0.5) * 2.0) * 0.22) * (0.85 + energy * 0.3);
      const bg = ctx.createRadialGradient(bx, by, rad * 0.15, bx, by, rad);
      bg.addColorStop(0.0, `rgba(${c[0]},${c[1]},${c[2]},${(alpha * 0.65).toFixed(3)})`);
      bg.addColorStop(0.78, `rgba(${c[0]},${c[1]},${c[2]},${(alpha * 0.95).toFixed(3)})`);
      bg.addColorStop(1.0, `rgba(${c[0]},${c[1]},${c[2]},0)`);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Chapter 3: Deep Smoke
  if (wSmoke > 0.01) {
    ctx.save();
    ctx.globalAlpha = wSmoke * 0.65;
    for (let s = 0; s < 4; s++) {
      const sx = W * (0.22 + s * 0.19) + Math.sin(t * 0.25 + s * 2.0) * 45 * S;
      const sy = H * (0.55 + (s % 2) * 0.14);
      const sg = ctx.createRadialGradient(sx, sy, 20 * S, sx, sy, 320 * S);
      sg.addColorStop(0.0, 'rgba(27, 49, 51, 0.55)');
      sg.addColorStop(0.6, 'rgba(10, 19, 21, 0.35)');
      sg.addColorStop(1.0, 'rgba(10, 19, 21, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // Always-present 3D Parallax Bokeh Dust Motes
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const moteCount = Math.round(42 + wSmoke * 38);
  for (let m = 0; m < moteCount; m++) {
    const h1 = edStyleHash01(m * 61 + 7);
    const h2 = edStyleHash01(m * 127 + 29);
    const depth = 0.25 + edStyleHash01(m * 193 + 3) * 0.75;
    const mx = ((h1 + t * 0.014 * depth + Math.sin(t * 0.4 + m) * 0.018) % 1.0) * W;
    const my = ((h2 - t * 0.019 * depth + 10.0) % 1.0) * H;
    const mr = (depth > 0.82 ? 12 + (m % 4) * 7 : 1.6 + depth * 3.8) * S;
    const ma = (depth > 0.82 ? 0.11 : 0.28) * (0.6 + 0.4 * Math.sin(t * 1.8 + m * 1.3));
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
    mg.addColorStop(0.0, `rgba(218, 240, 243, ${ma.toFixed(3)})`);
    mg.addColorStop(0.75, `rgba(168, 208, 214, ${(ma * 0.65).toFixed(3)})`);
    mg.addColorStop(1.0, 'rgba(168, 208, 214, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawNoirTrackedLine(
  tctx: CanvasRenderingContext2D,
  words: Array<{ text?: string; word?: string }>,
  cx: number,
  cy: number,
  baseCapH: number,
  pivotalIdx: number,
  revealProgress: number,
  isRtl: boolean,
  trackingEm: number,
  S: number
): void {
  if (!words || !words.length) return;
  const items = words.map((w, wi) => {
    const raw = String(w.text ?? w.word ?? '').trim();
    const disp = isRtl ? raw : raw.toUpperCase();
    const isPivotal = wi === pivotalIdx;
    const capH = baseCapH * (isPivotal ? 1.58 : 1.0);
    const fontPx = Math.max(13, Math.round(capH * (isRtl ? 1.22 : 1.36)));
    const fontStr = isRtl
      ? `700 ${fontPx}px "EdArabicCondBold", "Noto Sans Arabic", "Cairo", sans-serif`
      : `500 ${fontPx}px "EdGeoMonoline", "Space Grotesk", sans-serif`;
    const trk = isRtl ? 0 : fontPx * (isPivotal ? Math.max(trackingEm, 0.3) : trackingEm);
    return {
      disp,
      isPivotal,
      capH,
      fontPx,
      fontStr,
      trk,
      width: 0,
      chars: [] as string[],
      charWidths: [] as number[],
    };
  });

  let totalW = 0;
  const wordGap = Math.max(18 * S, baseCapH * 0.72);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    tctx.font = it.fontStr;
    if (isRtl) {
      it.width = tctx.measureText(it.disp).width;
    } else {
      const chars = Array.from(it.disp);
      it.chars = chars;
      it.charWidths = chars.map((ch) => tctx.measureText(ch).width);
      it.width =
        it.charWidths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * it.trk;
    }
    totalW += it.width + (i < items.length - 1 ? wordGap : 0);
  }

  const maxAllowW = (tctx.canvas ? tctx.canvas.width : 1920 * S) * 0.84;
  const fitScale = totalW > maxAllowW ? maxAllowW / totalW : 1.0;

  tctx.save();
  tctx.translate(cx, cy);
  tctx.scale(fitScale, fitScale);
  tctx.fillStyle = '#FFFFFF';
  tctx.textBaseline = 'alphabetic';

  if (isRtl) {
    let xRight = totalW * 0.5;
    const nW = items.length;
    for (let i = 0; i < nW; i++) {
      const it = items[i];
      const uChar = edClamp((revealProgress * (nW + 0.8) - i) / 1.1, 0, 1);
      if (uChar > 0.005) {
        const blurPx = (1.0 - uChar) * 7.5 * S;
        tctx.save();
        tctx.globalAlpha *= edSmoothstep(0, 1, uChar);
        if (blurPx > 0.35) tctx.filter = `blur(${blurPx.toFixed(1)}px)`;
        tctx.font = it.fontStr;
        tctx.direction = 'rtl';
        tctx.textAlign = 'right';
        tctx.fillText(it.disp, xRight, baseCapH * 0.38);
        tctx.restore();
      }
      xRight -= it.width + wordGap;
    }
  } else {
    const totalChars = items.reduce((acc, it) => acc + it.chars.length, 0);
    let globalCharIdx = 0;
    let xCur = -totalW * 0.5;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      tctx.font = it.fontStr;
      tctx.textAlign = 'left';
      for (let ci = 0; ci < it.chars.length; ci++) {
        const uChar = edClamp((revealProgress * (totalChars + 3.5) - globalCharIdx) / 3.5, 0, 1);
        if (uChar > 0.005) {
          const blurPx = (1.0 - uChar) * 8.0 * S;
          tctx.save();
          tctx.globalAlpha *= edSmoothstep(0, 1, uChar);
          if (blurPx > 0.35) tctx.filter = `blur(${blurPx.toFixed(1)}px)`;
          tctx.fillText(it.chars[ci], xCur, baseCapH * 0.38);
          tctx.restore();
        }
        xCur += it.charWidths[ci] + (ci < it.chars.length - 1 ? it.trk : 0);
        globalCharIdx++;
      }
      xCur += wordGap;
    }
  }
  tctx.restore();
}

function compositeNoirVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  textCv: HTMLCanvasElement,
  W: number,
  H: number,
  lightX: number,
  lightY: number,
  rayStrength: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  if (rayStrength <= 0.015) return;
  const rw = Math.max(160, Math.round(W * 0.5));
  const rh = Math.max(90, Math.round(H * 0.5));
  const cvA = getOrCreateCanvas(runtimeCache, 'noir_rays:rayCvA', rw, rh);
  const cvB = getOrCreateCanvas(runtimeCache, 'noir_rays:rayCvB', rw, rh);
  const ctxA = cvA.getContext('2d');
  const ctxB = cvB.getContext('2d');
  if (!ctxA || !ctxB) return;

  const lx = (lightX / W) * rw;
  const ly = (lightY / H) * rh;

  ctxA.clearRect(0, 0, rw, rh);
  const coreR = Math.min(rw, rh) * 0.44;
  const lg = ctxA.createRadialGradient(lx, ly, coreR * 0.04, lx, ly, coreR);
  lg.addColorStop(0.0, 'rgba(226, 246, 248, 0.92)');
  lg.addColorStop(0.38, 'rgba(156, 208, 216, 0.48)');
  lg.addColorStop(1.0, 'rgba(18, 42, 46, 0.0)');
  ctxA.fillStyle = lg;
  ctxA.fillRect(0, 0, rw, rh);

  // Punch letter stems out so dark shadow shafts alternate with piercing light beams
  ctxA.save();
  ctxA.globalCompositeOperation = 'destination-out';
  ctxA.globalAlpha = 0.88;
  ctxA.drawImage(textCv, 0, 0, rw, rh);
  ctxA.restore();

  ctxA.save();
  ctxA.globalCompositeOperation = 'lighter';
  ctxA.globalAlpha = 0.26;
  ctxA.drawImage(textCv, 0, 0, rw, rh);
  ctxA.restore();

  ctxB.clearRect(0, 0, rw, rh);
  ctxB.save();
  ctxB.globalCompositeOperation = 'lighter';
  const passes = 12;
  for (let i = 0; i < passes; i++) {
    const sc = 1.0 + i * 0.048;
    const w = Math.pow(0.86, i) * (0.2 * rayStrength);
    ctxB.globalAlpha = w;
    ctxB.setTransform(sc, 0, 0, sc, lx * (1.0 - sc), ly * (1.0 - sc));
    ctxB.drawImage(cvA, 0, 0);
  }
  ctxB.setTransform(1, 0, 0, 1, 0, 0);
  ctxB.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = edClamp(rayStrength, 0, 1);
  ctx.filter = `blur(${Math.max(1.5, 3.5 * S).toFixed(1)}px)`;
  ctx.drawImage(cvB, 0, 0, W, H);
  ctx.restore();
}

export const noirRaysStylePlugin: StyleRendererPlugin = {
  id: 'noir_rays',
  name: 'Noir Volumetric Rays',
  arabicLabel: 'أشعة نوار الحجمية وبوكيه',
  category: 'cinematic',
  usesWebGL: false,

  render(params: StyleRenderContext): void {
    const { ctx, width: W, height: H, timeSec: t, durationSec, config: cfg, lines: cues, runtimeCache } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const songProg = edClamp(t / totalDur, 0, 1);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;
    const tiles = ensureNoirDitherAndGrunge(runtimeCache);

    // 1. Extreme Shallow-DOF Desaturated Noir Backdrop
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'noir_rays');

    // 2. 3-Chapter Atmospheric Bokeh & Caustic Depth Plates
    drawNoirAtmosphericPlates(ctx, W, H, t, songProg, ar.energy, beatPulse, S);

    let activeCue = null;
    let activeIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.05 && t <= cues[i].end + 0.25) {
        activeCue = cues[i];
        activeIdx = i;
        break;
      }
    }

    let activePhase =
      songProg < 0.34
        ? 'Ch.1 • Aquatic Caustics + Velvet Wipe'
        : songProg < 0.64
          ? 'Ch.2 • Lens Ember Bokeh + Echo Ghosts'
          : 'Ch.3 • Volumetric God-Rays';
    let activeWordHud = '--';

    const fOut = cfg.fade.enabled ? Math.max(1.4, Number(cfg.fade.fadeOutSec) || 3.0) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    // 3. Spy-Noir Opening Aperture Sequence
    const spyIntroEnd = introWin ? introWin.end + 0.35 : Math.min(2.8, (cues[0]?.start || 2.2) + 0.2);
    if (t < spyIntroEnd) {
      drawNoirSpyApertureSequence(ctx, W, H, edClamp(t / Math.max(0.6, spyIntroEnd), 0, 1), false, t, S);
    }

    const textCv = getOrCreateCanvas(runtimeCache, 'noir_rays:textCv', W, H);
    const tctx = textCv.getContext('2d')!;
    tctx.clearRect(0, 0, W, H);

    // 4. Opening Title with Luma Grunge Erosion
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const uIn = edClamp(
        (t - introWin.start) / Math.max(0.35, (introWin.end - introWin.start) * 0.45),
        0,
        1
      );
      const uOut = edClamp((t - (introWin.end - 0.35)) / 0.35, 0, 1);
      const isRtl = hasArabicText(introWin.title);
      tctx.save();
      tctx.globalAlpha = 1.0 - edSmoothstep(0, 1, uOut);
      drawNoirTrackedLine(tctx, [{ text: introWin.title }], W * 0.5, H * 0.5, 98 * S, -1, uIn, isRtl, 0.35, S);
      const gPat = tctx.createPattern(tiles.grungeCv, 'repeat');
      if (gPat) {
        tctx.globalCompositeOperation = 'destination-in';
        tctx.fillStyle = gPat;
        tctx.fillRect(0, 0, W, H);
      }
      tctx.restore();
      activePhase = 'Spy-Noir Aperture + Eroded Title';
      activeWordHud = introWin.title;
    }

    // 5. Layered Vocal-Echo Ghost
    const prevIdx = activeIdx > 0 ? activeIdx - 1 : -1;
    if (prevIdx >= 0 && !inOutro) {
      const prevCue = cues[prevIdx];
      const dtAfter = t - prevCue.end;
      if (dtAfter >= -0.25 && dtAfter <= 1.15) {
        const ghostU = edClamp((dtAfter + 0.25) / 1.4, 0, 1);
        const ghostAlpha = (1.0 - edSmoothstep(0.15, 1.0, ghostU)) * 0.26;
        if (ghostAlpha > 0.01) {
          const ghostDir = prevIdx % 2 === 0 ? -1 : 1;
          const ghostDy = ghostDir * edLerp(24 * S, 56 * S, ghostU);
          const prevWords: Array<{ text?: string; word?: string }> =
            prevCue.words && prevCue.words.length ? prevCue.words : [{ text: prevCue.text }];
          ctx.save();
          ctx.globalAlpha = ghostAlpha;
          ctx.filter = `blur(${(2.8 + ghostU * 4.2 * S).toFixed(1)}px)`;
          drawNoirTrackedLine(
            ctx,
            prevWords.slice(0, 6),
            W * 0.5,
            H * 0.5 + ghostDy,
            33 * S,
            -1,
            1.0,
            hasArabicText(prevCue.text),
            0.22,
            S
          );
          ctx.restore();
        }
      }
    }

    // 6. Active Lyric Line
    if (activeCue && !inOutro) {
      const rawWords: WordTiming[] =
        activeCue.words && activeCue.words.length
          ? activeCue.words
          : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
      const isRtl = hasArabicText(activeCue.text);
      let curWordIdx = 0;
      let longestIdx = 0;
      for (let i = 0; i < rawWords.length; i++) {
        if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) curWordIdx = i;
        const curLen = String(rawWords[i].text ?? rawWords[i].word ?? '').length;
        const bestLen = String(rawWords[longestIdx].text ?? rawWords[longestIdx].word ?? '').length;
        if (curLen >= bestLen) longestIdx = i;
      }
      activeWordHud = String(
        rawWords[curWordIdx]?.text ?? rawWords[curWordIdx]?.word ?? activeCue.text
      ).trim();

      const cueDur = Math.max(0.3, activeCue.end - activeCue.start);
      const uReveal = edClamp((t - activeCue.start) / Math.min(0.95, cueDur * 0.62), 0, 1);
      const uFadeOut = edClamp((t - (activeCue.end - 0.28)) / 0.52, 0, 1);
      const zCreep = 1.0 + edClamp((t - activeCue.start) / cueDur, 0, 1) * 0.035;

      tctx.save();
      tctx.globalAlpha = 1.0 - edSmoothstep(0, 1, uFadeOut);
      if (uFadeOut > 0.02) {
        tctx.filter = `blur(${(uFadeOut * 14.0 * S).toFixed(1)}px)`;
      }
      tctx.translate(W * 0.5, H * 0.5);
      tctx.scale(zCreep, zCreep);
      tctx.translate(-W * 0.5, -H * 0.5);

      const subLines = rawWords.length > 6 ? splitWordsBalanced(rawWords, 2) : [rawWords];
      const baseCapH = (rawWords.length === 1 ? 54 : 34) * S;
      if (subLines.length === 1) {
        const piv = rawWords.length >= 2 ? longestIdx : 0;
        drawNoirTrackedLine(tctx, subLines[0], W * 0.5, H * 0.5, baseCapH, piv, uReveal, isRtl, 0.24, S);
      } else {
        const lead = baseCapH * 2.05;
        drawNoirTrackedLine(
          tctx,
          subLines[0],
          W * 0.5,
          H * 0.5 - lead * 0.5,
          baseCapH,
          -1,
          edClamp(uReveal * 1.45, 0, 1),
          isRtl,
          0.22,
          S
        );
        const piv2 = subLines[1].length - 1;
        drawNoirTrackedLine(
          tctx,
          subLines[1],
          W * 0.5,
          H * 0.5 + lead * 0.5,
          baseCapH,
          piv2,
          edClamp((uReveal - 0.28) * 1.45, 0, 1),
          isRtl,
          0.22,
          S
        );
      }
      tctx.restore();
    }

    // 7. Outro Spy-Noir Emblem + Optical Focus-Pull Dissolve
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      drawNoirSpyApertureSequence(ctx, W, H, uOut, true, t, S);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const growCapH = edLerp(54 * S, 146 * S, edSmoothstep(0.0, 0.92, uOut));
      const focusBlur = Math.pow(edClamp((uOut - 0.28) / 0.72, 0, 1), 1.7) * 44.0 * S;
      const sigAlpha = 1.0 - edSmoothstep(0.55, 0.96, uOut);
      if (sigAlpha > 0.005) {
        tctx.save();
        tctx.globalAlpha = sigAlpha;
        if (focusBlur > 0.4) tctx.filter = `blur(${focusBlur.toFixed(1)}px)`;
        drawNoirTrackedLine(tctx, [{ text: sigText }], W * 0.5, H * 0.5, growCapH, -1, 1.0, isRtl, 0.34, S);
        tctx.restore();
      }
      activePhase = `Outro • Optical Focus-Pull Dissolve (${Math.round(uOut * 100)}%)`;
      activeWordHud = sigText;
    }

    // 8. Dynamic Volumetric Light Rays (God-Rays)
    const lightOrbitX = W * 0.5 + Math.cos(t * 0.44) * W * 0.19;
    const lightOrbitY = H * 0.46 + Math.sin(t * 0.31) * H * 0.11;
    const rayStrength = edClamp(
      0.42 + edSmoothstep(0.45, 0.75, songProg) * 0.45 + beatPulse * 0.22,
      0.25,
      0.98
    );
    compositeNoirVolumetricGodRays(ctx, textCv, W, H, lightOrbitX, lightOrbitY, rayStrength, S, runtimeCache);

    ctx.drawImage(textCv, 0, 0);

    // 9. Global 1.5% Linear Anti-Banding Dither Pass
    ctx.save();
    const dPat = ctx.createPattern(tiles.ditherCv, 'repeat');
    if (dPat) {
      const stepD = Math.floor(t * 24);
      ctx.globalCompositeOperation = 'overlay';
      ctx.translate(-((stepD * 37) % 192), -((stepD * 61) % 192));
      ctx.fillStyle = dPat;
      ctx.fillRect((stepD * 37) % 192, (stepD * 61) % 192, W, H);
    }
    ctx.restore();

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin ? Math.min(0.45, cfg.fade.fadeInSec * 0.35) : Math.min(1.1, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const blk = edSmoothstep(0.82, 1.0, uOut);
      if (blk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${blk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    runtimeCache.set('last:activePhase', `${activePhase} • Noir Volumetric Bokeh`);
    runtimeCache.set('last:activeWord', activeWordHud);
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('noir_rays:')) runtimeCache.delete(k);
    }
  },
};
