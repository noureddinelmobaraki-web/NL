import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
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
  edMeasureWordWidth,
  edSmoothstep,
  edStyleHash01,
  getFullFrameBgSource,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

interface Chrome80WordSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  rawW: number;
  capH: number;
  fs: number;
  disp: string;
}

interface Chrome80SigSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  tw: number;
  disp: string;
}

interface Chrome80LayoutItem {
  text: string;
  disp: string;
  isRtl: boolean;
  isHero: boolean;
  capH: number;
  start: number;
  end: number;
  cx?: number;
  cy?: number;
  rawW?: number;
  lineIdx?: number;
  totalLines?: number;
  heroWord?: string;
}

interface Chrome80Block {
  cueIdx: number;
  kMode: 'fly' | 'crawl' | 'marquee' | 'lockup';
  isRtl: boolean;
  start: number;
  end: number;
  starWipeOut: boolean;
  items: Chrome80LayoutItem[];
}

interface Chrome80Layout {
  key: string;
  blocks: Chrome80Block[];
  barW: number;
  activeW: number;
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'chrome80:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function chrome80DisplayFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `800 ${fontSize.toFixed(2)}px "EdArabicHeavy", "Noto Naskh Arabic", "Cairo", sans-serif`
    : `800 ${fontSize.toFixed(2)}px "EdWideHeavy", "Archivo Black", sans-serif`;
}

function chrome80SigFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", serif`
    : `400 ${fontSize.toFixed(2)}px "EdRoadRage", "Road Rage", cursive`;
}

function getChrome80WordSprite(
  rawText: string,
  isHeroSlats: boolean,
  isRtl: boolean,
  capH: number,
  runtimeCache: Map<string, unknown>
): Chrome80WordSprite {
  let cache = runtimeCache.get('chrome80:wordCache') as Map<string, Chrome80WordSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('chrome80:wordCache', cache);
  }
  const disp = isRtl ? String(rawText || '').trim() : String(rawText || '').trim().toUpperCase();
  const key = `ch80|${disp}|${isHeroSlats ? 1 : 0}|${isRtl ? 1 : 0}|${Math.round(capH)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const fs = capH * (isRtl ? 1.24 : 1.32);
  const scaleX = isRtl ? 1.05 : 1.32;
  const shear = isRtl ? Math.tan((9.0 * Math.PI) / 180.0) : Math.tan((16.0 * Math.PI) / 180.0);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = chrome80DisplayFont(isRtl, fs);
  const baseW = Math.max(
    12,
    isRtl ? edMeasureWordWidth(mctx, disp, true, 0) : mctx.measureText(disp).width
  );
  const rawW = baseW * scaleX;
  const padX = Math.ceil(fs * 0.55);
  const padY = Math.ceil(fs * 0.45);
  const cw = Math.max(28, Math.ceil(rawW + padX * 2));
  const ch = Math.max(28, Math.ceil(fs * 1.48 + padY * 2));

  // Build interior Chrome Face on offscreen canvas
  const faceCv = document.createElement('canvas');
  faceCv.width = cw;
  faceCv.height = ch;
  const fctx = faceCv.getContext('2d')!;
  fctx.save();
  fctx.translate(cw * 0.5, ch * 0.52);
  fctx.transform(scaleX, 0, -shear, 1, 0, 0);
  fctx.font = chrome80DisplayFont(isRtl, fs);
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  if (isRtl) fctx.direction = 'rtl';
  fctx.fillStyle = '#FFFFFF';
  fctx.fillText(disp, 0, 0);
  fctx.restore();

  // Multi-Stop 1980s Airbrush Horizon Chrome Gradient
  const topY = ch * 0.52 - fs * 0.54;
  const botY = ch * 0.52 + fs * 0.50;
  fctx.save();
  fctx.globalCompositeOperation = 'source-in';
  const cg = fctx.createLinearGradient(0, topY, 0, botY);
  cg.addColorStop(0.0, '#E8FBFF');
  cg.addColorStop(0.22, '#7CE2FF');
  cg.addColorStop(0.46, '#14387A');
  cg.addColorStop(0.495, '#070E28');
  cg.addColorStop(0.515, '#FFFFFF');
  cg.addColorStop(0.57, '#FF3E9D');
  cg.addColorStop(0.74, '#F59E0B');
  cg.addColorStop(0.92, '#FFE838');
  cg.addColorStop(1.0, '#FFF8C8');
  fctx.fillStyle = cg;
  fctx.fillRect(0, 0, cw, ch);
  fctx.restore();

  // Venetian Blind Horizontal Scanline Slats inside upper half of Hero words
  if (isHeroSlats) {
    fctx.save();
    fctx.globalCompositeOperation = 'destination-out';
    const slatPitch = Math.max(4, Math.round(fs * 0.055));
    const slatCut = Math.max(1.2, slatPitch * 0.34);
    fctx.fillStyle = 'rgba(0,0,0,0.82)';
    for (let y = Math.floor(topY); y < ch * 0.5; y += slatPitch) {
      fctx.fillRect(0, y, cw, slatCut);
    }
    fctx.restore();
  }

  // Final Composite Sprite: Hard Black 3D Extrude Shadow + Specular Bevel Rim + Chrome Face
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;

  const drawSilhouette = (ox: number, oy: number, col: string, lw = 0) => {
    cctx.save();
    cctx.translate(cw * 0.5 + ox, ch * 0.52 + oy);
    cctx.transform(scaleX, 0, -shear, 1, 0, 0);
    cctx.font = chrome80DisplayFont(isRtl, fs);
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    if (isRtl) cctx.direction = 'rtl';
    if (lw > 0) {
      cctx.lineJoin = 'miter';
      cctx.miterLimit = 3;
      cctx.strokeStyle = col;
      cctx.lineWidth = lw;
      cctx.strokeText(disp, 0, 0);
    } else {
      cctx.fillStyle = col;
      cctx.fillText(disp, 0, 0);
    }
    cctx.restore();
  };

  const extrudeD = Math.max(3, Math.round(fs * 0.075));
  for (let d = extrudeD; d >= 1; d -= Math.max(1, Math.floor(extrudeD / 4))) {
    drawSilhouette(d * 0.85, d * 1.0, '#070412', Math.max(2.0, fs * 0.04));
  }
  drawSilhouette(-1.4, -1.6, '#CFF9FF', Math.max(1.6, fs * 0.028));
  drawSilhouette(1.2, 1.4, '#2A083B', Math.max(1.8, fs * 0.032));
  cctx.drawImage(faceCv, 0, 0);

  const entry: Chrome80WordSprite = { cv, w: cw, h: ch, rawW, capH, fs, disp };
  cache.set(key, entry);
  if (cache.size > 340) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  return entry;
}

function getChrome80BrushSigSprite(
  rawText: string,
  capH: number,
  maxW: number,
  runtimeCache: Map<string, unknown>
): Chrome80SigSprite {
  let cache = runtimeCache.get('chrome80:sigCache') as Map<string, Chrome80SigSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('chrome80:sigCache', cache);
  }
  const isRtl = hasArabicText(rawText);
  const disp = String(rawText || '').trim();
  const key = `ch80Sig|${disp}|${Math.round(capH)}|${Math.round(maxW)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let fs = capH * (isRtl ? 1.35 : 1.55);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = chrome80SigFont(isRtl, fs);
  let tw = Math.max(
    16,
    isRtl ? edMeasureWordWidth(mctx, disp, true, 0) : mctx.measureText(disp).width
  );
  if (tw > maxW) {
    const sc = maxW / tw;
    fs *= sc;
    tw *= sc;
  }
  const cw = Math.max(36, Math.ceil(tw + fs * 0.8));
  const ch = Math.max(36, Math.ceil(fs * 1.7));

  const faceCv = document.createElement('canvas');
  faceCv.width = cw;
  faceCv.height = ch;
  const fctx = faceCv.getContext('2d')!;
  fctx.font = chrome80SigFont(isRtl, fs);
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  if (isRtl) fctx.direction = 'rtl';
  fctx.fillStyle = '#FFFFFF';
  fctx.fillText(disp, cw * 0.5, ch * 0.52);
  fctx.globalCompositeOperation = 'source-in';
  const g = fctx.createLinearGradient(0, ch * 0.2, cw, ch * 0.8);
  g.addColorStop(0.0, '#9CF3FF');
  g.addColorStop(0.35, '#FFFFFF');
  g.addColorStop(0.58, '#FF47A3');
  g.addColorStop(0.85, '#FFE838');
  g.addColorStop(1.0, '#FFF6B8');
  fctx.fillStyle = g;
  fctx.fillRect(0, 0, cw, ch);

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = chrome80SigFont(isRtl, fs);
  cctx.textAlign = 'center';
  cctx.textBaseline = 'middle';
  if (isRtl) cctx.direction = 'rtl';
  cctx.fillStyle = '#070310';
  cctx.strokeStyle = '#070310';
  cctx.lineWidth = Math.max(3, fs * 0.055);
  cctx.strokeText(disp, cw * 0.5 + fs * 0.055, ch * 0.52 + fs * 0.065);
  cctx.fillText(disp, cw * 0.5 + fs * 0.055, ch * 0.52 + fs * 0.065);
  cctx.drawImage(faceCv, 0, 0);

  const entry: Chrome80SigSprite = { cv, w: cw, h: ch, tw, disp };
  cache.set(key, entry);
  return entry;
}

function drawChrome80CosmicSynthBackdrop(
  ctx: CanvasRenderingContext2D,
  t: number,
  barW: number,
  activeW: number,
  H: number,
  hasMedia: boolean
): void {
  const S = H / 1080.0;
  const horY = H * 0.54;
  ctx.save();
  ctx.beginPath();
  ctx.rect(barW, 0, activeW, H);
  ctx.clip();

  // Twinkling cosmic starfield in upper sky
  const starAlphaMul = hasMedia ? 0.45 : 0.9;
  for (let i = 0; i < 46; i++) {
    const sx = barW + edStyleHash01(i * 317 + 11) * activeW;
    const sy = edStyleHash01(i * 491 + 29) * (horY * 0.94);
    const twk = 0.45 + 0.55 * Math.sin(t * (2.2 + (i % 5) * 0.7) + i);
    const sz = (1.1 + (i % 3) * 0.8) * S;
    ctx.fillStyle = `rgba(215, 248, 255, ${(twk * starAlphaMul).toFixed(3)})`;
    ctx.fillRect(sx, sy, sz, sz);
  }

  // Horizon neon glow + Scrolling perspective wireframe floor grid
  const hg = ctx.createLinearGradient(0, horY - 46 * S, 0, horY + 64 * S);
  hg.addColorStop(0.0, 'rgba(255, 42, 133, 0)');
  hg.addColorStop(0.48, `rgba(255, 42, 133, ${hasMedia ? 0.22 : 0.42})`);
  hg.addColorStop(0.54, `rgba(0, 240, 255, ${hasMedia ? 0.26 : 0.48})`);
  hg.addColorStop(1.0, 'rgba(0, 240, 255, 0)');
  ctx.fillStyle = hg;
  ctx.fillRect(barW, horY - 46 * S, activeW, 110 * S);

  ctx.strokeStyle = `rgba(255, 42, 145, ${hasMedia ? 0.2 : 0.36})`;
  ctx.lineWidth = Math.max(1.0, 1.6 * S);
  const cx = barW + activeW * 0.5;
  const floorH = H - horY;
  ctx.beginPath();
  for (let k = -7; k <= 7; k++) {
    ctx.moveTo(cx + k * (activeW * 0.032), horY);
    ctx.lineTo(cx + k * (activeW * 0.22), H);
  }
  const scrollPhase = (t * 0.85) % 1.0;
  for (let r = 0; r < 8; r++) {
    const u = Math.pow((r + scrollPhase) / 8.0, 1.9);
    const y = horY + u * floorH;
    ctx.moveTo(barW, y);
    ctx.lineTo(barW + activeW, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawChrome80StarFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  S: number
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(x, y);
  // Horizontal Anamorphic Streak
  const ag = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 2.6);
  ag.addColorStop(0.0, `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(3)})`);
  ag.addColorStop(0.25, `rgba(120, 242, 255, ${(alpha * 0.62).toFixed(3)})`);
  ag.addColorStop(0.65, `rgba(255, 62, 157, ${(alpha * 0.22).toFixed(3)})`);
  ag.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.scale(2.8, 0.14);
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ±45° Cross-Screen 4-Point Star Spikes
  ctx.strokeStyle = `rgba(235, 252, 255, ${(alpha * 0.85).toFixed(3)})`;
  ctx.lineWidth = Math.max(1.2, 2.2 * S);
  for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-radius * 0.95, 0);
    ctx.lineTo(radius * 0.95, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawChrome80StarIrisWipe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  colorFill: string
): void {
  ctx.save();
  ctx.fillStyle = colorFill;
  ctx.beginPath();
  const pts = 5;
  const innerR = outerR * 0.42;
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI * 0.5 + (i * Math.PI) / pts;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function computeChrome80Layout(
  W: number,
  H: number,
  cues: TimedLine[],
  runtimeCache: Map<string, unknown>
): Chrome80Layout {
  const key = `ch80L|${W}x${H}|${cues.map((c) => `${c.line_id}:${c.mode}:${c.start}:${c.end}:${c.text}`).join('|')}`;
  const prev = runtimeCache.get('chrome80:layout') as Chrome80Layout | undefined;
  if (prev && prev.key === key) return prev;

  const barW = Math.round(W * 0.125);
  const activeW = W - barW * 2;
  const maxSafeW = activeW * 0.88;
  const blocks: Chrome80Block[] = [];

  for (let ci = 0; ci < cues.length; ci++) {
    const cue = cues[ci];
    const rawWords: WordTiming[] =
      cue.words && cue.words.length
        ? cue.words
        : buildUniformWords(cue.text, cue.start, cue.end);
    if (!rawWords.length) continue;
    const trimmed = String(cue.text || rawWords.map((w) => w.text || w.word).join(' ')).trim();
    const isRtl = hasArabicText(trimmed);
    const wc = rawWords.length;

    let kMode: Chrome80Block['kMode'] = 'lockup';
    if (wc <= 2 || cue.mode === 'interrupt') kMode = 'fly';
    else if (wc >= 7) kMode = 'crawl';
    else if (ci % 5 === 3) kMode = 'marquee';

    const items: Chrome80LayoutItem[] = [];
    if (kMode === 'fly') {
      const capH = 0.145 * H;
      for (let i = 0; i < wc; i++) {
        const w = rawWords[i];
        const wText = w.text || w.word;
        const sp = getChrome80WordSprite(wText, true, isRtl, capH, runtimeCache);
        const fitSc = sp.rawW > maxSafeW ? maxSafeW / sp.rawW : 1.0;
        items.push({
          text: wText,
          disp: sp.disp,
          isRtl,
          isHero: true,
          capH: capH * fitSc,
          start: Number(w.start ?? cue.start),
          end: Number(w.end ?? cue.end),
          cx: W * 0.5,
          cy: H * 0.5,
        });
      }
    } else if (kMode === 'marquee') {
      const capH = 0.115 * H;
      let xCur = 0;
      for (let i = 0; i < wc; i++) {
        const w = rawWords[i];
        const wText = w.text || w.word;
        const sp = getChrome80WordSprite(wText, true, isRtl, capH, runtimeCache);
        const spGap = capH * 0.42;
        items.push({
          text: wText,
          disp: sp.disp,
          isRtl,
          isHero: true,
          capH,
          start: Number(w.start ?? cue.start),
          end: Number(w.end ?? cue.end),
          cx: isRtl ? -(xCur + sp.rawW * 0.5) : xCur + sp.rawW * 0.5,
          cy: H * 0.5,
          rawW: sp.rawW,
        });
        xCur += sp.rawW + spGap;
      }
    } else if (kMode === 'crawl') {
      const subLines = splitWordsBalanced(rawWords, Math.min(4, Math.max(3, Math.ceil(wc / 2.5))));
      for (let li = 0; li < subLines.length; li++) {
        const sl = subLines[li];
        const lineStr = sl.map((w) => w.text || w.word).join(' ');
        const isHeroLine = li === subLines.length - 1;
        let capH = (isHeroLine ? 0.095 : 0.068) * H;
        const sp = getChrome80WordSprite(lineStr, isHeroLine, isRtl, capH, runtimeCache);
        if (sp.rawW > maxSafeW) capH *= maxSafeW / sp.rawW;
        const lastW = sl[sl.length - 1];
        items.push({
          text: lineStr,
          disp: sp.disp,
          isRtl,
          isHero: isHeroLine,
          capH,
          start: Number(sl[0].start ?? cue.start),
          end: Number(lastW.end ?? cue.end),
          lineIdx: li,
          totalLines: subLines.length,
          heroWord: lastW.text || lastW.word,
        });
      }
    } else {
      const subLines = splitWordsBalanced(rawWords, wc >= 5 ? 3 : 2);
      const heroLi = subLines.length - 1;
      const lineHeights = subLines.map((_, li) => (li === heroLi ? 0.152 : 0.066) * H);
      const lineMeas = subLines.map((sl, li) => {
        const lStr = sl.map((w) => w.text || w.word).join(' ');
        let cH = lineHeights[li];
        const sp = getChrome80WordSprite(lStr, li === heroLi, isRtl, cH, runtimeCache);
        if (sp.rawW > maxSafeW) cH *= maxSafeW / sp.rawW;
        return {
          lStr,
          cH,
          isHero: li === heroLi,
          s0: Number(sl[0].start ?? cue.start),
          e1: Number(sl[sl.length - 1].end ?? cue.end),
        };
      });
      const totH = lineMeas.reduce((a, b) => a + b.cH * 1.42, 0);
      let yCur = H * 0.5 - totH * 0.5;
      for (let li = 0; li < lineMeas.length; li++) {
        const lm = lineMeas[li];
        const cy = yCur + lm.cH * 0.71;
        items.push({
          text: lm.lStr,
          disp: isRtl ? lm.lStr : lm.lStr.toUpperCase(),
          isRtl,
          isHero: lm.isHero,
          capH: lm.cH,
          start: lm.s0,
          end: lm.e1,
          cx: W * 0.5,
          cy,
        });
        yCur += lm.cH * 1.42;
      }
    }

    blocks.push({
      cueIdx: ci,
      kMode,
      isRtl,
      start: Number(cue.start),
      end: Number(cue.end),
      starWipeOut: ci % 4 === 3,
      items,
    });
  }

  const layout: Chrome80Layout = { key, blocks, barW, activeW };
  runtimeCache.set('chrome80:layout', layout);
  return layout;
}

export const chrome80StylePlugin: StyleRendererPlugin = {
  id: 'chrome80',
  name: '1980s Chrome & VHS',
  arabicLabel: 'كروم الثمانينات و VHS',
  category: 'retro',
  usesWebGL: false,

  render(params: StyleRenderContext): { activePhaseLabel?: string; activeWord?: string } {
    const {
      ctx,
      canvas,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines: cues,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);

    const layout = computeChrome80Layout(W, H, cues, runtimeCache);
    const barW = layout.barW;
    const activeW = layout.activeW;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // 1. 4:3 Active Viewport Background + Cosmic Synthwave Horizon & Grid
    const hasMedia = Boolean(getFullFrameBgSource(params));
    drawStyleFullBackground(ctx, params, barW, 0, activeW, H, 'chrome80');
    drawChrome80CosmicSynthBackdrop(ctx, t, barW, activeW, H, hasMedia);

    let activePhase = '80s Chrome VHS • Standby';
    let activeWordHud = '—';
    const audioReact = sampleStyleAudioReactive(params);
    let beatTransient = audioReact.hasAudio ? audioReact.pulse : 0.0;

    const fOut = cfg.fade.enabled ? Math.max(1.2, Number(cfg.fade.fadeOutSec) || 2.8) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const lyricOutroGate = inOutro ? 1.0 - edSmoothstep(tOutroStart, tOutroStart + 0.25, t) : 1.0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(barW, 0, activeW, H);
    ctx.clip();

    // 2. Artist Brush Signature Logo (Opening — +14° Ascending Axis + Progressive Write-On + Star Iris Wipe)
    const introWin = computeStyleIntroWindow(cfg, cues);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const sp = getChrome80BrushSigSprite(introWin.title, 0.22 * H, activeW * 0.76, runtimeCache);
      const uIn = edClamp((t - introWin.start) / 0.55, 0, 1);
      const uOut = edClamp((t - (introWin.end - 0.34)) / 0.34, 0, 1);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate((-14.0 * Math.PI) / 180.0);
      ctx.beginPath();
      ctx.rect(-sp.w * 0.5, -sp.h * 0.5, sp.w * edSmoothstep(0, 1, uIn), sp.h);
      ctx.clip();
      ctx.globalAlpha = 1.0 - edSmoothstep(0.45, 1.0, uOut);
      ctx.drawImage(sp.cv, -sp.w * 0.5, -sp.h * 0.5);
      ctx.restore();
      if (uIn > 0.2 && uOut < 0.7) {
        drawChrome80StarFlare(
          ctx,
          W * 0.5 + sp.tw * 0.28 * uIn,
          H * 0.5 - sp.tw * 0.08,
          48 * S,
          (1 - uOut) * 0.85,
          S
        );
      }
      if (uOut > 0.05) {
        drawChrome80StarIrisWipe(
          ctx,
          W * 0.5,
          H * 0.5,
          Math.pow(uOut, 1.8) * activeW * 0.9,
          'rgba(255, 232, 56, 0.22)'
        );
      }
      activePhase = '80s Airbrush Signature (Write-On + Star Wipe)';
      activeWordHud = sp.disp;
    }

    // 3. High-Energy Chrome Kinetic Blocks
    if (lyricOutroGate > 0.005) {
      for (const blk of layout.blocks) {
        if (t < blk.start - 0.02 || t > blk.end + 0.16) continue;
        const uBlkOut = t > blk.end ? edClamp((t - blk.end) / 0.16, 0, 1) : 0.0;
        const blkA = (1.0 - uBlkOut) * lyricOutroGate;
        if (blkA <= 0.004) continue;

        if (blk.kMode === 'fly') {
          activePhase = 'Exponential Z-Axis Fly-Through';
          for (const it of blk.items) {
            if (t < it.start) continue;
            const dur = Math.max(0.18, it.end - it.start);
            const u = edClamp((t - it.start) / (dur + 0.12), 0, 1);
            const zSc = 0.18 * Math.pow(13.0, Math.pow(u, 1.35));
            const flashA = edSmoothstep(0.76, 0.95, u) * (1.0 - edSmoothstep(0.95, 1.0, u));
            const spA = edSmoothstep(0.0, 0.12, u) * (1.0 - edSmoothstep(0.8, 1.0, u)) * blkA;
            if (u < 0.25) beatTransient = Math.max(beatTransient, 1.0 - u / 0.25);
            if (spA > 0.005) {
              const sp = getChrome80WordSprite(it.text, true, it.isRtl, it.capH, runtimeCache);
              const dw = sp.w * zSc;
              const dh = sp.h * zSc;
              const icx = it.cx ?? W * 0.5;
              const icy = it.cy ?? H * 0.5;
              for (let ec = 2; ec >= 1; ec--) {
                const esc = zSc * (1.0 - ec * 0.16);
                ctx.save();
                ctx.globalAlpha = spA * 0.24;
                ctx.drawImage(
                  sp.cv,
                  icx - sp.w * esc * 0.5,
                  icy - sp.h * esc * 0.5,
                  sp.w * esc,
                  sp.h * esc
                );
                ctx.restore();
              }
              ctx.save();
              ctx.globalAlpha = spA;
              ctx.drawImage(sp.cv, icx - dw * 0.5, icy - dh * 0.5, dw, dh);
              ctx.restore();
              drawChrome80StarFlare(
                ctx,
                icx + dw * 0.26,
                icy - dh * 0.18,
                54 * S * Math.min(1.5, zSc),
                spA * 0.85,
                S
              );
              activeWordHud = sp.disp;
            }
            if (flashA > 0.01) {
              ctx.fillStyle = `rgba(255, 244, 140, ${(flashA * 0.34).toFixed(3)})`;
              ctx.fillRect(barW, 0, activeW, H);
            }
          }
        } else if (blk.kMode === 'marquee') {
          activePhase = 'High-Velocity Horizontal Chrome Ribbon';
          let focusX = blk.items[0]?.cx ?? 0;
          for (let i = 0; i < blk.items.length; i++) {
            const it = blk.items[i];
            if (t >= it.start) {
              const nx = blk.items[i + 1];
              const icx = it.cx ?? 0;
              focusX =
                nx && t < nx.start
                  ? edLerp(
                      icx,
                      nx.cx ?? icx,
                      edClamp((t - it.start) / Math.max(0.04, nx.start - it.start), 0, 1)
                    )
                  : icx;
            }
          }
          for (const it of blk.items) {
            if (t < it.start - 0.18) continue;
            const sp = getChrome80WordSprite(it.text, true, it.isRtl, it.capH, runtimeCache);
            const wx = W * 0.5 + ((it.cx ?? 0) - focusX);
            const wy = it.cy ?? H * 0.5;
            if (wx < barW - sp.w || wx > barW + activeW + sp.w) continue;
            const uPop = edClamp((t - it.start) / 0.12, 0, 1);
            if (uPop > 0 && uPop < 0.5) beatTransient = Math.max(beatTransient, 1.0 - uPop * 2);
            ctx.save();
            ctx.globalAlpha = blkA;
            ctx.drawImage(sp.cv, wx - sp.w * 0.5, wy - sp.h * 0.5);
            ctx.restore();
            if (Math.abs(wx - W * 0.5) < sp.w * 0.6) {
              drawChrome80StarFlare(
                ctx,
                wx + sp.rawW * 0.32,
                wy - sp.capH * 0.35,
                42 * S,
                blkA * 0.75,
                S
              );
              activeWordHud = sp.disp;
            }
          }
        } else if (blk.kMode === 'crawl') {
          activePhase = 'Teleprompter Crawl + Giant Ghost Echo';
          const uCrawl = edClamp((t - blk.start) / Math.max(0.25, blk.end - blk.start), 0, 1);
          const heroItem = blk.items[blk.items.length - 1];
          const ghostSp = getChrome80WordSprite(
            heroItem.heroWord || heroItem.text,
            true,
            blk.isRtl,
            0.22 * H,
            runtimeCache
          );
          const gPulse = 1.0 + 0.08 * Math.sin(t * 9.0) + 0.06 * beatTransient;
          ctx.save();
          ctx.globalAlpha = 0.15 * blkA;
          ctx.drawImage(
            ghostSp.cv,
            W * 0.5 - ghostSp.w * gPulse * 0.5,
            H * 0.5 - ghostSp.h * gPulse * 0.5,
            ghostSp.w * gPulse,
            ghostSp.h * gPulse
          );
          ctx.restore();

          const stepY = 0.118 * H;
          const baseCrawlY = edLerp(0.76 * H, 0.3 * H, uCrawl);
          for (const it of blk.items) {
            if (t < it.start - 0.15) continue;
            const sp = getChrome80WordSprite(it.text, it.isHero, it.isRtl, it.capH, runtimeCache);
            const ly = baseCrawlY + (it.lineIdx ?? 0) * stepY;
            const edgeFade =
              edSmoothstep(0.1 * H, 0.24 * H, ly) * (1.0 - edSmoothstep(0.78 * H, 0.92 * H, ly));
            ctx.save();
            ctx.globalAlpha = blkA * edgeFade;
            ctx.drawImage(sp.cv, W * 0.5 - sp.w * 0.5, ly - sp.h * 0.5);
            ctx.restore();
            if (t >= it.start && t <= it.end + 0.05) activeWordHud = sp.disp;
          }
        } else {
          activePhase = 'Stacked Chrome Center Lockup';
          for (const it of blk.items) {
            if (t < it.start - 0.03) continue;
            const uIn = edClamp((t - it.start) / 0.14, 0, 1);
            const eIn = edCubicBezier(0.16, 1.0, 0.3, 1.0, uIn);
            if (uIn < 0.45) beatTransient = Math.max(beatTransient, 1.0 - uIn / 0.45);
            const sp = getChrome80WordSprite(it.text, it.isHero, it.isRtl, it.capH, runtimeCache);
            const sc = it.isHero ? 0.74 + 0.26 * eIn : 0.9 + 0.1 * eIn;
            const icx = it.cx ?? W * 0.5;
            const icy = it.cy ?? H * 0.5;
            ctx.save();
            ctx.globalAlpha = blkA * edSmoothstep(0, 0.3, uIn);
            ctx.drawImage(
              sp.cv,
              icx - sp.w * sc * 0.5,
              icy - sp.h * sc * 0.5,
              sp.w * sc,
              sp.h * sc
            );
            ctx.restore();
            if (it.isHero && uIn > 0.15) {
              drawChrome80StarFlare(
                ctx,
                icx + sp.rawW * 0.36,
                icy - sp.capH * 0.38,
                52 * S,
                blkA * 0.82 * (0.65 + 0.35 * Math.sin(t * 7.0)),
                S
              );
            }
            if (t >= it.start && t <= it.end + 0.06) activeWordHud = sp.disp;
          }
        }

        if (blk.starWipeOut && uBlkOut > 0.02) {
          drawChrome80StarIrisWipe(
            ctx,
            W * 0.5,
            H * 0.5,
            uBlkOut * activeW * 0.85,
            'rgba(0, 240, 255, 0.20)'
          );
        }
      }
    }

    // 4. Closing Diagonal Brush Signature
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const sp = getChrome80BrushSigSprite(sigText, 0.22 * H, activeW * 0.76, runtimeCache);
      const uWipe = edClamp(uOut / 0.34, 0, 1);
      const sigOut = 1.0 - edSmoothstep(0.74, 0.98, uOut);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate((-14.0 * Math.PI) / 180.0);
      ctx.beginPath();
      ctx.rect(-sp.w * 0.5, -sp.h * 0.5, sp.w * edSmoothstep(0, 1, uWipe), sp.h);
      ctx.clip();
      ctx.globalAlpha = sigOut;
      ctx.drawImage(sp.cv, -sp.w * 0.5, -sp.h * 0.5);
      ctx.restore();
      drawChrome80StarFlare(
        ctx,
        W * 0.5 + sp.tw * 0.25,
        H * 0.5 - sp.tw * 0.08,
        52 * S,
        sigOut * 0.85,
        S
      );
      const endBlk = edSmoothstep(0.76, 1.0, uOut);
      if (endBlk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${endBlk.toFixed(3)})`;
        ctx.fillRect(barW, 0, activeW, H);
      }
      activePhase = `Outro Chrome Brush Signature (${Math.round(uOut * 100)}%)`;
      activeWordHud = sp.disp;
    }

    // 5. GLOBAL VHS ANALOG PASS over 4:3 Active Viewport
    const rgbShift = (3.2 + beatTransient * 3.8) * S;
    const rcv = getOrCreateCanvas(runtimeCache, 'chrome80:rgbCv', activeW, H);
    const rctx = rcv.getContext('2d')!;
    rctx.clearRect(0, 0, activeW, H);
    rctx.drawImage(canvas, barW, 0, activeW, H, 0, 0, activeW, H);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 + beatTransient * 0.14;
    ctx.filter = `blur(${(1.2 * S).toFixed(1)}px)`;
    ctx.drawImage(rcv, barW - rgbShift, 0);
    ctx.drawImage(rcv, barW + rgbShift, 0);
    ctx.restore();

    // VHS Horizontal Tracking Glitch Tear Band + Interlaced Scanlines + Tape Noise
    const f30 = Math.floor(Math.max(0, t) * 30.0);
    const trackY = ((t * 145 * S) % (H * 1.3)) - H * 0.15;
    if (trackY >= 0 && trackY < H) {
      const bandH = Math.max(4, Math.round(14 * S));
      const tearDx = (edStyleHash01(f30 * 197 + 13) * 2 - 1) * 10.0 * S;
      ctx.drawImage(
        rcv,
        0,
        Math.max(0, Math.min(H - bandH, trackY)),
        activeW,
        bandH,
        barW + tearDx,
        trackY,
        activeW,
        bandH
      );
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(barW, trackY, activeW, Math.max(1, 2 * S));
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    const vhsPitch = Math.max(2, Math.round(3.0 * S));
    for (let y = 0; y < H; y += vhsPitch) {
      ctx.fillRect(barW, y, activeW, 1);
    }

    ctx.fillStyle = 'rgba(220, 245, 255, 0.14)';
    for (let s = 0; s < 18; s++) {
      const sx = barW + edStyleHash01(f30 * 409 + s * 67 + 5) * activeW;
      const sy = edStyleHash01(f30 * 409 + s * 67 + 29) * H;
      const sw = (4 + edStyleHash01(f30 * 409 + s * 67 + 53) * 22) * S;
      ctx.fillRect(sx, sy, sw, Math.max(1, 1.4 * S));
    }

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.42, cfg.fade.fadeInSec * 0.32)
        : Math.min(1.2, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(barW, 0, activeW, H);
      }
    }
    ctx.restore();

    // 6. Crisp Pure #000000 4:3 Pillarboxes painted LAST
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, barW, H);
    ctx.fillRect(W - barW, 0, barW, H);

    const activePhaseLabel = `${activePhase} • 1980s Chrome & VHS (4:3)`;
    runtimeCache.set('last:activePhase', activePhaseLabel);
    runtimeCache.set('last:activeWord', activeWordHud);
    return { activePhaseLabel, activeWord: activeWordHud };
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('chrome80:')) runtimeCache.delete(k);
    }
  },
};
