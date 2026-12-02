import type {
  EditorialStudioConfig,
  StyleRenderContext,
  TimedLine,
  WordTiming,
} from '../types/editorial.types';
import {
  clampNum,
  computeCharXBounds,
  hasArabicText,
  hexToRgb,
  normalizeHex,
  relLuma,
  sanitizeCharColors,
} from '../utils/colorStudio';
import { buildUniformWords } from '../utils/subtitleParser';
import type { MasterFadeState, OutroSignatureSprite } from './shaders/optical35mmWebGL';
import {
  getBeatAuraSprite,
  getCoverBeatCompositeCanvas,
  sampleBeatState,
  type BeatSampleState,
} from './beatFxEngine';
import {
  drawAnimatedCoverFrame,
  getCoverFrameSprites,
  isAnimatedPhysicsFrame,
  normalizeCoverFrameId,
} from './coverOverlaysAndFrames';

// === Core Math & Deterministic Hashing Helpers ===

export function edClamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function edLerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function edSmoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1.0 : 0.0;
  const u = edClamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return u * u * (3.0 - 2.0 * u);
}

export function edCubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const tc = edClamp(t, 0.0, 1.0);
  if (tc <= 0.0) return 0.0;
  if (tc >= 1.0) return 1.0;
  const cx = 3.0 * x1;
  const bx = 3.0 * (x2 - x1) - cx;
  const ax = 1.0 - cx - bx;
  const cy = 3.0 * y1;
  const by = 3.0 * (y2 - y1) - cy;
  const ay = 1.0 - cy - by;
  let u = tc;
  for (let i = 0; i < 6; i++) {
    const xVal = ((ax * u + bx) * u + cx) * u - tc;
    const dx = (3.0 * ax * u + 2.0 * bx) * u + cx;
    if (Math.abs(dx) < 1e-6) break;
    u = edClamp(u - xVal / dx, 0.0, 1.0);
  }
  return ((ay * u + by) * u + cy) * u;
}

export function edStyleHash01(seed: number): number {
  let x = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  x = Math.imul((x ^ (x >>> 13)) >>> 0, 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296.0;
}

// === Offscreen Canvas Pool in runtimeCache ===

export function getOrCreateCanvas(
  runtimeCache: Map<string, unknown>,
  key: string,
  width: number,
  height: number
): HTMLCanvasElement {
  const w = Math.max(4, Math.round(width));
  const h = Math.max(4, Math.round(height));
  let cv = runtimeCache.get(key) as HTMLCanvasElement | undefined;
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    runtimeCache.set(key, cv);
  } else if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  return cv;
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  let ctx = runtimeCache.get('comp:measureCtx') as CanvasRenderingContext2D | undefined;
  if (!ctx) {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    ctx = cv.getContext('2d')!;
    runtimeCache.set('comp:measureCtx', ctx);
  }
  return ctx;
}

// === Default 1:1 Cover Art & Media Helpers ===

export function getDefaultCoverCanvas(runtimeCache: Map<string, unknown>): HTMLCanvasElement {
  let cv = runtimeCache.get('comp:defaultCover') as HTMLCanvasElement | undefined;
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 720;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 720, 720);
    g.addColorStop(0, '#18151e');
    g.addColorStop(0.5, '#0d0c12');
    g.addColorStop(1, '#1e1712');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 720, 720);
    const rg = ctx.createRadialGradient(360, 340, 20, 360, 360, 320);
    rg.addColorStop(0, 'rgba(214, 184, 130, 0.22)');
    rg.addColorStop(0.55, 'rgba(214, 184, 130, 0.05)');
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 720, 720);
    ctx.strokeStyle = 'rgba(242, 239, 233, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, 636, 636);
    ctx.beginPath();
    ctx.arc(360, 360, 170, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(214, 184, 130, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(360, 360, 118, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(242, 239, 233, 0.14)';
    ctx.stroke();
    ctx.fillStyle = '#F2EFE9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 44px "Cinzel", Georgia, serif';
    ctx.fillText('EDITION NO. I', 360, 345);
    ctx.fillStyle = 'rgba(214, 184, 130, 0.85)';
    ctx.font = '500 18px "Cinzel", Georgia, serif';
    ctx.fillText('LIQUID GLASS  •  35MM', 360, 396);
  }
  runtimeCache.set('comp:defaultCover', cv);
  return cv;
}

export function getCoverDrawSource(params: StyleRenderContext): HTMLCanvasElement {
  const media = params.coverMedia;
  const cov = params.config.cover;

  if (media instanceof HTMLVideoElement && media.readyState >= 2 && media.videoWidth > 0) {
    const cv = getOrCreateCanvas(params.runtimeCache, 'comp:squareVideoCv', 768, 768);
    const vctx = cv.getContext('2d');
    if (vctx) {
      const brt = clampNum(cov.coverVideoBrightness ?? 1.0, 0.5, 1.6);
      const ctr = clampNum(cov.coverVideoContrast ?? 1.0, 0.5, 1.6);
      const sat = clampNum(cov.coverVideoSaturation ?? 1.0, 0.0, 2.0);
      const hasGrade =
        Math.abs(brt - 1.0) > 0.005 ||
        Math.abs(ctr - 1.0) > 0.005 ||
        Math.abs(sat - 1.0) > 0.005;
      const vw = media.videoWidth;
      const vh = media.videoHeight;
      const side = Math.min(vw, vh);
      const sx = (vw - side) * 0.5;
      const sy = (vh - side) * 0.5;
      vctx.save();
      vctx.filter = hasGrade
        ? `brightness(${brt.toFixed(3)}) contrast(${ctr.toFixed(3)}) saturate(${sat.toFixed(3)})`
        : 'none';
      vctx.drawImage(media, sx, sy, side, side, 0, 0, 768, 768);
      vctx.restore();
      return cv;
    }
  }

  if (media instanceof HTMLImageElement && media.complete && media.naturalWidth > 0) {
    const cacheKey = `sq:${media.src}:${media.naturalWidth}x${media.naturalHeight}`;
    const prevKey = params.runtimeCache.get('comp:squareImgKey');
    let sqCv = params.runtimeCache.get('comp:squareImgCv') as HTMLCanvasElement | undefined;
    if (!sqCv || prevKey !== cacheKey) {
      sqCv = document.createElement('canvas');
      sqCv.width = 768;
      sqCv.height = 768;
      const sctx = sqCv.getContext('2d');
      if (sctx) {
        const sw = media.naturalWidth;
        const sh = media.naturalHeight;
        const side = Math.min(sw, sh);
        const sx = (sw - side) * 0.5;
        const sy = (sh - side) * 0.5;
        sctx.drawImage(media, sx, sy, side, side, 0, 0, 768, 768);
      }
      params.runtimeCache.set('comp:squareImgCv', sqCv);
      params.runtimeCache.set('comp:squareImgKey', cacheKey);
    }
    return sqCv;
  }

  return getDefaultCoverCanvas(params.runtimeCache);
}

export function drawMediaAspectFill(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  alpha = 1.0,
  filterStr = ''
): boolean {
  if (!media) return false;
  let sw = 0;
  let sh = 0;
  if (media instanceof HTMLVideoElement) {
    if (media.readyState < 2) return false;
    sw = media.videoWidth || 0;
    sh = media.videoHeight || 0;
  } else if (media instanceof HTMLImageElement) {
    if (!media.complete) return false;
    sw = media.naturalWidth || media.width || 0;
    sh = media.naturalHeight || media.height || 0;
  } else {
    sw = media.width || 0;
    sh = media.height || 0;
  }
  if (sw <= 0 || sh <= 0 || dstW <= 0 || dstH <= 0) return false;

  const srcAspect = sw / sh;
  const dstAspect = dstW / dstH;
  let sx = 0;
  let sy = 0;
  let sW = sw;
  let sH = sh;
  if (srcAspect > dstAspect) {
    sW = sh * dstAspect;
    sx = (sw - sW) * 0.5;
  } else {
    sH = sw / dstAspect;
    sy = (sh - sH) * 0.5;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  if (filterStr && filterStr !== 'none') ctx.filter = filterStr;
  ctx.drawImage(media, sx, sy, sW, sH, dstX, dstY, dstW, dstH);
  ctx.restore();
  return true;
}

export function getFullFrameBgSource(
  params: StyleRenderContext
): HTMLImageElement | HTMLVideoElement | null {
  const media = params.coverMedia;
  if (media instanceof HTMLVideoElement && media.readyState >= 2 && media.videoWidth > 0) {
    return media;
  }
  if (media instanceof HTMLImageElement && media.complete && media.naturalWidth > 0) {
    return media;
  }
  if (
    params.config.cover.bgTextureMode === 'custom_image' &&
    params.customBgImage &&
    params.customBgImage.complete &&
    params.customBgImage.naturalWidth > 0
  ) {
    return params.customBgImage;
  }
  return null;
}

export function drawStyleFullBackground(
  ctx: CanvasRenderingContext2D,
  params: StyleRenderContext,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  styleKind: string,
  extraDx = 0,
  extraDy = 0
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(dstX, dstY, dstW, dstH);
  ctx.clip();

  const src = getFullFrameBgSource(params);
  if (src) {
    const S_bg = Math.max(0.4, dstH / 1080.0);
    let mediaFilter = 'none';
    if (styleKind === 'kinescope') mediaFilter = 'grayscale(1) contrast(1.12) brightness(0.92)';
    else if (styleKind === 'chrome80') mediaFilter = 'contrast(1.08) saturate(1.16)';
    else if (styleKind === 'holo3d') mediaFilter = 'contrast(1.20) saturate(0.82) brightness(0.66)';
    else if (styleKind === 'botanical')
      mediaFilter = 'sepia(0.42) saturate(1.42) contrast(1.08) brightness(0.84)';
    else if (styleKind === 'noir_rays')
      mediaFilter = `contrast(1.14) saturate(0.68) brightness(0.58) blur(${(7.5 * S_bg).toFixed(1)}px)`;
    else if (styleKind === 'void_shatter')
      mediaFilter = 'grayscale(1) contrast(1.38) brightness(0.32)';
    else if (styleKind === 'nebula_pts')
      mediaFilter = `contrast(1.16) saturate(1.28) brightness(0.46) blur(${(4.5 * S_bg).toFixed(1)}px)`;
    else if (styleKind === 'cli_lowpoly')
      mediaFilter = 'contrast(1.08) saturate(1.18) brightness(0.76)';
    else if (styleKind === 'chalk_tunnel')
      mediaFilter = 'grayscale(0.65) contrast(1.12) brightness(0.50)';
    else if (styleKind === 'alien_crt')
      mediaFilter = 'contrast(1.18) saturate(1.25) hue-rotate(-16deg) brightness(0.54)';

    const padBleed =
      Math.abs(extraDx) > 0.05 ||
      Math.abs(extraDy) > 0.05 ||
      styleKind === 'noir_rays' ||
      styleKind === 'nebula_pts'
        ? Math.ceil(12 * S_bg)
        : 0;
    drawMediaAspectFill(
      ctx,
      src,
      dstX - padBleed + extraDx,
      dstY - padBleed + extraDy,
      dstW + padBleed * 2,
      dstH + padBleed * 2,
      1.0,
      mediaFilter
    );

    if (styleKind === 'ethereal') {
      ctx.fillStyle = 'rgba(3, 4, 8, 0.44)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
      const vg = ctx.createRadialGradient(
        dstX + dstW * 0.5,
        dstY + dstH * 0.5,
        dstH * 0.22,
        dstX + dstW * 0.5,
        dstY + dstH * 0.5,
        dstW * 0.72
      );
      vg.addColorStop(0.0, 'rgba(0, 0, 0, 0.04)');
      vg.addColorStop(1.0, 'rgba(0, 0, 0, 0.46)');
      ctx.fillStyle = vg;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'whip') {
      ctx.fillStyle = 'rgba(7, 9, 14, 0.28)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
      const vg = ctx.createRadialGradient(
        dstX + dstW * 0.5,
        dstY + dstH * 0.5,
        dstH * 0.26,
        dstX + dstW * 0.5,
        dstY + dstH * 0.5,
        dstW * 0.76
      );
      vg.addColorStop(0.0, 'rgba(0, 0, 0, 0.02)');
      vg.addColorStop(1.0, 'rgba(0, 0, 0, 0.30)');
      ctx.fillStyle = vg;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'crayon') {
      ctx.fillStyle = 'rgba(19, 32, 39, 0.56)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'kinescope') {
      ctx.fillStyle = 'rgba(12, 12, 12, 0.22)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'chrome80') {
      ctx.fillStyle = 'rgba(10, 8, 26, 0.38)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'holo3d') {
      ctx.fillStyle = 'rgba(11, 12, 16, 0.56)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'botanical') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, 'rgba(180, 52, 38, 0.58)');
      g.addColorStop(1.0, 'rgba(206, 86, 57, 0.52)');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'noir_rays') {
      ctx.fillStyle = 'rgba(8, 15, 17, 0.42)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'void_shatter') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.74)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'nebula_pts') {
      ctx.fillStyle = 'rgba(2, 2, 8, 0.60)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'cli_lowpoly') {
      ctx.fillStyle = 'rgba(12, 14, 28, 0.32)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'chalk_tunnel') {
      ctx.fillStyle = 'rgba(23, 23, 26, 0.66)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'alien_crt') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, 'rgba(4, 10, 43, 0.60)');
      g.addColorStop(1.0, 'rgba(22, 47, 181, 0.52)');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else {
      ctx.fillStyle = 'rgba(4, 4, 7, 0.42)';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    }
  } else {
    if (styleKind === 'ethereal') {
      const cx = dstX + dstW * 0.5;
      const cy = dstY + dstH * 0.44;
      const g = ctx.createRadialGradient(cx, cy, dstH * 0.06, cx, cy, Math.max(dstW, dstH) * 0.78);
      g.addColorStop(0.0, '#141824');
      g.addColorStop(0.55, '#090B12');
      g.addColorStop(1.0, '#020305');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'whip') {
      const cx = dstX + dstW * 0.5 + extraDx;
      const cy = dstY + dstH * 0.46 + extraDy;
      const g = ctx.createRadialGradient(cx, cy, dstH * 0.08, cx, cy, Math.max(dstW, dstH) * 0.8);
      g.addColorStop(0.0, '#1C2029');
      g.addColorStop(0.58, '#10131A');
      g.addColorStop(1.0, '#07090D');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'crayon') {
      ctx.fillStyle = '#132027';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'kinescope') {
      const cx = dstX + dstW * 0.5 + extraDx;
      const cy = dstY + dstH * 0.46 + extraDy;
      const g = ctx.createRadialGradient(cx, cy, dstH * 0.06, cx, cy, Math.max(dstW, dstH) * 0.74);
      g.addColorStop(0.0, '#2E2E2E');
      g.addColorStop(0.6, '#191919');
      g.addColorStop(1.0, '#0B0B0B');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'chrome80') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, '#060512');
      g.addColorStop(0.48, '#170B38');
      g.addColorStop(0.54, '#2E1159');
      g.addColorStop(1.0, '#080514');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'holo3d') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, '#0B0C10');
      g.addColorStop(0.5, '#14151C');
      g.addColorStop(1.0, '#0B0C10');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'botanical') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, '#B43426');
      g.addColorStop(1.0, '#CE5639');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'noir_rays') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, '#101C1F');
      g.addColorStop(1.0, '#070D0F');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'void_shatter') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'nebula_pts') {
      const cx = dstX + dstW * 0.5;
      const cy = dstY + dstH * 0.5;
      const g = ctx.createRadialGradient(cx, cy, dstH * 0.05, cx, cy, Math.max(dstW, dstH) * 0.72);
      g.addColorStop(0.0, '#0C1445');
      g.addColorStop(0.58, '#05071B');
      g.addColorStop(1.0, '#020208');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'cli_lowpoly') {
      ctx.fillStyle = '#08111A';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'chalk_tunnel') {
      ctx.fillStyle = '#17171A';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else if (styleKind === 'alien_crt') {
      const g = ctx.createLinearGradient(0, dstY, 0, dstY + dstH);
      g.addColorStop(0.0, '#040A2B');
      g.addColorStop(0.62, '#0B1A6E');
      g.addColorStop(1.0, '#162FB5');
      ctx.fillStyle = g;
      ctx.fillRect(dstX, dstY, dstW, dstH);
    } else {
      ctx.fillStyle = '#0B0A0D';
      ctx.fillRect(dstX, dstY, dstW, dstH);
    }
  }
  ctx.restore();
}

export function splitWordsBalanced<T extends { word?: string; text?: string }>(
  words: T[],
  targetLines: number
): T[][] {
  const n = words.length;
  const k = Math.max(1, Math.min(n, targetLines));
  if (k === 1) return [words.slice()];
  const weights = words.map((w) => Math.max(2, String(w.text ?? w.word ?? '').trim().length) + 1);
  const out: T[][] = [];
  let idx = 0;
  for (let li = 0; li < k; li++) {
    const remLines = k - li;
    if (remLines === 1) {
      out.push(words.slice(idx));
      break;
    }
    const remWeight = weights.slice(idx).reduce((a, b) => a + b, 0);
    const ideal = remWeight / remLines;
    let bestEnd = idx + 1;
    let bestErr = Infinity;
    let acc = 0;
    const maxEnd = n - (remLines - 1);
    for (let j = idx; j < maxEnd; j++) {
      acc += weights[j];
      const err = Math.abs(acc - ideal);
      if (err < bestErr) {
        bestErr = err;
        bestEnd = j + 1;
      }
    }
    out.push(words.slice(idx, bestEnd));
    idx = bestEnd;
  }
  return out.filter((g) => g.length > 0);
}

export function computeStyleIntroWindow(
  cfg: EditorialStudioConfig,
  lines: TimedLine[]
): { title: string; start: number; end: number } | null {
  const rawTitle = String(cfg.cover.songTitleBelow || '').trim();
  if (!rawTitle) return null;
  const tStart = Math.max(0.0, Number(cfg.cover.tIntro) || 0.0);
  let tEnd = tStart + 3.0;
  if (Array.isArray(lines) && lines.length) {
    const firstCueStart = Math.max(0.0, Number(lines[0].start) || 0.0);
    tEnd = Math.min(tStart + 3.4, firstCueStart - 0.14);
  }
  if (tEnd <= tStart + 0.45) return null;
  return { title: rawTitle, start: tStart, end: tEnd };
}

// === Master Fade In / Out & Outro Signature ===

export function computeMasterFadeState(
  t: number,
  totalDur: number,
  cfg: EditorialStudioConfig
): MasterFadeState {
  const res: MasterFadeState = {
    inActive: false,
    uIn: 1.0,
    blackAlpha: 0.0,
    inBlurNorm: 0.0,
    inBlurPx: 0.0,
    outActive: false,
    uOut: 0.0,
    whiteAlpha: 0.0,
    sigAlpha: 0.0,
  };
  if (!cfg.fade.enabled) return res;
  const fIn = Math.max(0.0, Number(cfg.fade.fadeInSec) || 0.0);
  const fOut = Math.max(0.0, Number(cfg.fade.fadeOutSec) || 0.0);
  const dur = Math.max(1.0, Number(totalDur) || 18.0);
  if (fIn > 0.01 && t < fIn) {
    res.inActive = true;
    res.uIn = edClamp(t / fIn, 0.0, 1.0);
    const eBlur = edSmoothstep(0.0, 1.0, res.uIn);
    res.inBlurNorm = Math.pow(1.0 - eBlur, 1.25);
    res.inBlurPx = Math.max(0.0, Number(cfg.fade.fadeInBlurPx ?? 32.0)) * res.inBlurNorm;
    const eBlack = edCubicBezier(0.22, 0.68, 0.35, 1.0, res.uIn);
    res.blackAlpha = edClamp(1.0 - eBlack, 0.0, 1.0);
  }
  if (fOut > 0.01) {
    const tOutStart = Math.max(0.0, dur - fOut);
    if (t >= tOutStart) {
      res.outActive = true;
      res.uOut = edClamp((t - tOutStart) / Math.max(0.05, fOut), 0.0, 1.0);
      const uWhite = edClamp(res.uOut / 0.6, 0.0, 1.0);
      res.whiteAlpha = edSmoothstep(0.0, 1.0, uWhite);
      res.sigAlpha = edSmoothstep(0.16, 0.56, res.uOut);
    }
  }
  return res;
}

export function getOutroSignatureSprite(
  W: number,
  H: number,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): OutroSignatureSprite {
  let cache = runtimeCache.get('comp:wordSprites') as Map<string, unknown> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('comp:wordSprites', cache);
  }
  const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
  const S = H / 1080.0;
  const baseFs = Math.max(20, 58 * S);
  const key = `OUTRO_SIG|${sigText}|${W}x${H}|${baseFs.toFixed(1)}|${cfg.typography.fontFamily}`;
  const hit = cache.get(key) as OutroSignatureSprite | undefined;
  if (hit) return hit;

  const ss = 2;
  const tmp = getMeasureCtx(runtimeCache);
  const lsPx = baseFs * 0.08;
  tmp.font = edFontCss(false, baseFs, cfg);
  const tw = Math.max(20, edMeasureWordWidth(tmp, sigText, false, lsPx));
  const padX = Math.max(48, Math.ceil(baseFs * 1.8));
  const padY = Math.max(42, Math.ceil(baseFs * 1.6));
  const w1 = Math.ceil(tw + padX * 2);
  const h1 = Math.ceil(baseFs * 1.55 + padY * 2);

  const cv = document.createElement('canvas');
  cv.width = w1 * ss;
  cv.height = h1 * ss;
  const ctx = cv.getContext('2d')!;
  ctx.scale(ss, ss);
  ctx.font = edFontCss(false, baseFs, cfg);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = baseFs * 0.72 * ss;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  edDrawWordText(ctx, sigText, w1 * 0.5, h1 * 0.5, false, lsPx);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = baseFs * 0.32 * ss;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  edDrawWordText(ctx, sigText, w1 * 0.5, h1 * 0.5, false, lsPx);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = baseFs * 0.12 * ss;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  edDrawWordText(ctx, sigText, w1 * 0.5, h1 * 0.5, false, lsPx);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#000000';
  edDrawWordText(ctx, sigText, w1 * 0.5, h1 * 0.5, false, lsPx);
  ctx.restore();

  const entry: OutroSignatureSprite = {
    key,
    canvas: cv,
    w1,
    h1,
    x0: Math.round((W - w1) * 0.5),
    y0: Math.round((H - h1) * 0.5),
  };
  cache.set(key, entry);
  return entry;
}

// === Typography & Arabic Ligature-Safe 2x Supersampled Word Sprites ===

export function edFontCss(
  isRtl: boolean,
  pxSize: number,
  cfg: EditorialStudioConfig,
  weightOverride?: number
): string {
  const w = weightOverride ?? cfg.typography.fontWeight ?? 600;
  const fam = isRtl
    ? `"${cfg.typography.arabicFontFamily}", "Cairo", "Noto Naskh Arabic", "Amiri", Georgia, serif`
    : `"${cfg.typography.fontFamily}", "Cinzel", "Cormorant Garamond", "Noto Serif", Georgia, serif`;
  return `${w} ${pxSize}px ${fam}`;
}

export function edFormatWordText(raw: string, isRtl: boolean, cfg: EditorialStudioConfig): string {
  const s = String(raw || '').trim();
  return !isRtl && cfg.typography.latinUppercase ? s.toUpperCase() : s;
}

export function edMeasureWordWidth(
  ctx: CanvasRenderingContext2D,
  txt: string,
  isRtl: boolean,
  lsPx: number
): number {
  if (isRtl || lsPx <= 0.1 || txt.length <= 1) return ctx.measureText(txt).width;
  let total = 0;
  for (let i = 0; i < txt.length; i++) {
    total += ctx.measureText(txt[i]).width + (i < txt.length - 1 ? lsPx : 0);
  }
  return total;
}

export function edDrawWordText(
  ctx: CanvasRenderingContext2D,
  txt: string,
  cx: number,
  cy: number,
  isRtl: boolean,
  lsPx: number
): void {
  ctx.textBaseline = 'middle';
  if (isRtl || lsPx <= 0.1 || txt.length <= 1) {
    ctx.textAlign = 'center';
    ctx.fillText(txt, cx, cy);
    return;
  }
  const totalW = edMeasureWordWidth(ctx, txt, false, lsPx);
  let x = cx - totalW * 0.5;
  ctx.textAlign = 'left';
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    ctx.fillText(ch, x, cy);
    x += ctx.measureText(ch).width + lsPx;
  }
}

export interface WordSprite2x {
  canvas: HTMLCanvasElement;
  w1: number;
  h1: number;
  tw: number;
}

export function getWordSprite2x(
  dispText: string,
  isRtl: boolean,
  fontSizePx: number,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>,
  charColors?: Array<string | null> | null
): WordSprite2x {
  let cache = runtimeCache.get('comp:wordSprites') as Map<string, unknown> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('comp:wordSprites', cache);
  }

  const lsPx = isRtl ? 0 : fontSizePx * (cfg.typography.letterSpacing || 0.12);
  const textHex = normalizeHex(cfg.typography.textColor || '#F2EFE9', '#F2EFE9');
  const normCc = sanitizeCharColors(charColors, dispText.length, textHex);
  const ccKey = normCc ? normCc.map((c) => c || '').join(',') : '';
  const key = `${dispText}|${isRtl ? 1 : 0}|${fontSizePx.toFixed(1)}|${textHex}|${
    cfg.typography.fontFamily
  }|${cfg.typography.arabicFontFamily}|${cfg.typography.fontWeight}|${lsPx.toFixed(2)}|${ccKey}`;

  const hit = cache.get(key) as WordSprite2x | undefined;
  if (hit) return hit;

  let effHex = textHex;
  let multiColor = false;
  if (normCc) {
    const effCols = normCc.map((c) => c || textHex);
    const firstC = effCols[0];
    if (effCols.every((c) => c === firstC)) {
      effHex = firstC;
    } else {
      multiColor = true;
    }
  }

  const ss = 2;
  const tmp = getMeasureCtx(runtimeCache);
  tmp.font = edFontCss(isRtl, fontSizePx, cfg);
  const tw = Math.max(8, edMeasureWordWidth(tmp, dispText, isRtl, lsPx));
  const padX = Math.max(18, Math.round(fontSizePx * 0.55));
  const padY = Math.max(16, Math.round(fontSizePx * 0.52));
  const w1 = Math.ceil(tw + padX * 2);
  const h1 = Math.ceil(fontSizePx * 1.45 + padY * 2);

  const sp = document.createElement('canvas');
  sp.width = w1 * ss;
  sp.height = h1 * ss;
  const sctx = sp.getContext('2d')!;
  sctx.scale(ss, ss);
  sctx.font = edFontCss(isRtl, fontSizePx, cfg);

  if (!multiColor) {
    sctx.fillStyle = effHex;
    edDrawWordText(sctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);
  } else if (!isRtl && lsPx > 0.1 && dispText.length > 1) {
    const totalW = edMeasureWordWidth(sctx, dispText, false, lsPx);
    let x = w1 * 0.5 - totalW * 0.5;
    sctx.textBaseline = 'middle';
    sctx.textAlign = 'left';
    for (let i = 0; i < dispText.length; i++) {
      const ch = dispText[i];
      sctx.fillStyle = (normCc && normCc[i]) || textHex;
      sctx.fillText(ch, x, h1 * 0.5);
      x += sctx.measureText(ch).width + lsPx;
    }
  } else {
    // Unbroken full-word alpha mask + vertical color bands (preserves 100% Arabic cursive ligatures!)
    sctx.fillStyle = '#FFFFFF';
    edDrawWordText(sctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);
    const cum = computeCharXBounds(sctx, dispText, isRtl, tw);
    const wordLeft = w1 * 0.5 - tw * 0.5;
    const wordRight = w1 * 0.5 + tw * 0.5;
    const visIndices: number[] = [];
    for (let i = 0; i < dispText.length; i++) {
      if (cum[i + 1] - cum[i] > 0.01) visIndices.push(i);
    }
    if (!visIndices.length && dispText.length) visIndices.push(0);
    const firstVis = visIndices[0] || 0;
    const lastVis = visIndices[visIndices.length - 1] || 0;

    sctx.save();
    sctx.globalCompositeOperation = 'source-in';
    for (const i of visIndices) {
      const cHex = (normCc && normCc[i]) || textHex;
      let x0: number;
      let x1: number;
      if (isRtl) {
        x0 = i === lastVis ? 0 : Math.max(0, Math.min(w1, wordRight - cum[i + 1]));
        x1 = i === firstVis ? w1 : Math.max(0, Math.min(w1, wordRight - cum[i]));
      } else {
        x0 = i === firstVis ? 0 : Math.max(0, Math.min(w1, wordLeft + cum[i]));
        x1 = i === lastVis ? w1 : Math.max(0, Math.min(w1, wordLeft + cum[i + 1]));
      }
      if (x1 > x0) {
        sctx.fillStyle = cHex;
        sctx.fillRect(x0, 0, x1 - x0 + 0.6, h1);
      }
    }
    sctx.restore();
  }

  const entry: WordSprite2x = { canvas: sp, w1, h1, tw };
  cache.set(key, entry);
  if (cache.size > 480) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  return entry;
}

export function drawWordOrColoredSprite(
  ctx: CanvasRenderingContext2D,
  disp: string,
  xCenter: number,
  yCenter: number,
  isRtl: boolean,
  fs: number,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>,
  charColors?: Array<string | null> | null
): void {
  const norm = sanitizeCharColors(charColors, disp.length, cfg.typography.textColor);
  if (!norm) {
    const lsPx = isRtl ? 0 : fs * (cfg.typography.letterSpacing || 0.12);
    ctx.font = edFontCss(isRtl, fs, cfg);
    ctx.fillStyle = cfg.typography.textColor;
    edDrawWordText(ctx, disp, xCenter, yCenter, isRtl, lsPx);
    return;
  }
  const sp = getWordSprite2x(disp, isRtl, fs, cfg, runtimeCache, norm);
  ctx.drawImage(sp.canvas, xCenter - sp.w1 * 0.5, yCenter - sp.h1 * 0.5, sp.w1, sp.h1);
}

// === Song Title Three-Zone Optical Halation Sprites ===

export interface SongTitleSpriteEntry {
  crispCv: HTMLCanvasElement;
  glowCv: HTMLCanvasElement;
  w1: number;
  h1: number;
  tw: number;
  baseFs: number;
  isRtl: boolean;
  dispText: string;
}

export function getSongTitleSprites(
  baseSide: number,
  S: number,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): SongTitleSpriteEntry | null {
  const rawTitle = String(cfg.cover.songTitleBelow || '').trim();
  if (!rawTitle) return null;
  let cache = runtimeCache.get('comp:wordSprites') as Map<string, unknown> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('comp:wordSprites', cache);
  }

  const isRtl = hasArabicText(rawTitle);
  const dispText = edFormatWordText(rawTitle, isRtl, cfg);
  const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);
  let baseFs = Math.max(14, effectiveFs * S * 0.82);
  const key = `TITLE|${dispText}|${isRtl ? 1 : 0}|${baseFs.toFixed(1)}|${baseSide.toFixed(1)}|${
    cfg.typography.textColor
  }|${cfg.typography.fontFamily}|${cfg.typography.arabicFontFamily}|${cfg.typography.letterSpacing.toFixed(2)}`;
  const hit = cache.get(key) as SongTitleSpriteEntry | undefined;
  if (hit) return hit;

  const ss = 2;
  const tmp = getMeasureCtx(runtimeCache);
  let lsPx = isRtl ? 0 : baseFs * cfg.typography.letterSpacing;
  tmp.font = edFontCss(isRtl, baseFs, cfg);
  let tw = Math.max(8, edMeasureWordWidth(tmp, dispText, isRtl, lsPx));
  const maxTitleW = baseSide * 1.08;
  if (tw > maxTitleW) {
    baseFs = Math.max(12, baseFs * (maxTitleW / tw));
    lsPx = isRtl ? 0 : baseFs * cfg.typography.letterSpacing;
    tmp.font = edFontCss(isRtl, baseFs, cfg);
    tw = Math.max(8, edMeasureWordWidth(tmp, dispText, isRtl, lsPx));
  }

  const padX = Math.max(36, Math.ceil(baseFs * 1.35));
  const padY = Math.max(32, Math.ceil(baseFs * 1.25));
  const w1 = Math.ceil(tw + padX * 2);
  const h1 = Math.ceil(baseFs * 1.5 + padY * 2);

  const crispCv = document.createElement('canvas');
  crispCv.width = w1 * ss;
  crispCv.height = h1 * ss;
  const cctx = crispCv.getContext('2d')!;
  cctx.scale(ss, ss);
  cctx.font = edFontCss(isRtl, baseFs, cfg);
  cctx.fillStyle = cfg.typography.textColor;
  edDrawWordText(cctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);

  const rgb = hexToRgb(cfg.typography.textColor || '#F2EFE9');
  const coreR = Math.min(255, Math.round(rgb.r * 0.55 + 255 * 0.45));
  const coreG = Math.min(255, Math.round(rgb.g * 0.55 + 255 * 0.45));
  const coreB = Math.min(255, Math.round(rgb.b * 0.55 + 255 * 0.45));

  const glowCv = document.createElement('canvas');
  glowCv.width = w1 * ss;
  glowCv.height = h1 * ss;
  const gctx = glowCv.getContext('2d')!;
  gctx.scale(ss, ss);
  gctx.font = edFontCss(isRtl, baseFs, cfg);

  gctx.save();
  gctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.52)`;
  gctx.shadowBlur = baseFs * 0.62 * ss;
  gctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`;
  edDrawWordText(gctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);
  gctx.restore();

  gctx.save();
  gctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.72)`;
  gctx.shadowBlur = baseFs * 0.26 * ss;
  gctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22)`;
  edDrawWordText(gctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);
  gctx.restore();

  gctx.save();
  gctx.shadowColor = `rgba(${coreR}, ${coreG}, ${coreB}, 0.88)`;
  gctx.shadowBlur = baseFs * 0.095 * ss;
  gctx.fillStyle = `rgba(${coreR}, ${coreG}, ${coreB}, 0.34)`;
  edDrawWordText(gctx, dispText, w1 * 0.5, h1 * 0.5, isRtl, lsPx);
  gctx.restore();

  const entry: SongTitleSpriteEntry = { crispCv, glowCv, w1, h1, tw, baseFs, isRtl, dispText };
  cache.set(key, entry);
  return entry;
}

// === Roll Layout & Critically-Damped Spring Scroll ===

export interface LaidRollWord extends WordTiming {
  disp: string;
  isRtl: boolean;
  width: number;
  xCenter: number;
  docY: number;
}

export interface LaidRollLine {
  cueIdx: number;
  line_id: number;
  start: number;
  end: number;
  isRtl: boolean;
  centerY: number;
  words: LaidRollWord[];
}

export interface EditorialRollLayout {
  key: string;
  rollLines: LaidRollLine[];
  fs: number;
  colW: number;
  colCx: number;
}

export function computeRollLayout(
  W: number,
  H: number,
  lines: TimedLine[],
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): EditorialRollLayout {
  const effectiveFs = cfg.typography.fontSizePx * (cfg.typography.fontSizeScale || 1.0);
  const colorSig = lines
    .map((c) => (c.words || []).map((w) => (w.char_colors || []).join(',')).join(';'))
    .join('|');
  const key = `${W}x${H}|${effectiveFs.toFixed(1)}|${cfg.typography.lineHeight}|${
    cfg.typography.letterSpacing
  }|${cfg.typography.latinUppercase}|${cfg.typography.fontFamily}|${
    cfg.typography.arabicFontFamily
  }|${lines.map((c) => `${c.line_id}:${c.mode}:${c.text}`).join('|')}|${colorSig}`;

  const cached = runtimeCache.get('comp:rollLayout') as EditorialRollLayout | undefined;
  if (cached && cached.key === key) return cached;

  const S = H / 1080.0;
  const fs = effectiveFs * S;
  const halfW = W * 0.5;
  const colW = halfW * 0.84;
  const colCx = halfW * 0.5;
  const rowStep = fs * cfg.typography.lineHeight;
  const entryGap = fs * 0.42;
  const ctx = getMeasureCtx(runtimeCache);

  const rollLines: LaidRollLine[] = [];
  let docY = 0;

  for (let ci = 0; ci < lines.length; ci++) {
    const cue = lines[ci];
    if (cue.mode === 'interrupt') continue;
    const lineIsRtl = hasArabicText(cue.text);
    const words =
      cue.words && cue.words.length ? cue.words : buildUniformWords(cue.text, cue.start, cue.end);
    const spaceW = fs * (lineIsRtl ? 0.3 : 0.34 + cfg.typography.letterSpacing * 0.5);

    const rows: Array<{
      items: Array<WordTiming & { disp: string; isRtl: boolean; width: number }>;
      totalW: number;
    }> = [];
    let curRow: Array<WordTiming & { disp: string; isRtl: boolean; width: number }> = [];
    let curW = 0;

    for (let wi = 0; wi < words.length; wi++) {
      const wObj = words[wi];
      const rawTxt = String(wObj.text ?? wObj.word ?? '');
      const wHasAr = hasArabicText(rawTxt);
      const wHasLat = /[A-Za-z]/.test(rawTxt);
      const wRtl = wHasAr || (lineIsRtl && !wHasLat);
      const disp = edFormatWordText(rawTxt, wRtl, cfg);
      const lsPx = wRtl ? 0 : fs * cfg.typography.letterSpacing;
      ctx.font = edFontCss(wRtl, fs, cfg);
      const ww = edMeasureWordWidth(ctx, disp, wRtl, lsPx);
      if (curRow.length && curW + spaceW + ww > colW) {
        rows.push({ items: curRow, totalW: curW });
        curRow = [];
        curW = 0;
      }
      curRow.push({ ...wObj, disp, isRtl: wRtl, width: ww });
      curW += (curRow.length > 1 ? spaceW : 0) + ww;
    }
    if (curRow.length) rows.push({ items: curRow, totalW: curW });

    const laidWords: LaidRollWord[] = [];
    const lineTopY = docY;
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      const visualOrder = lineIsRtl ? [...row.items].reverse() : row.items;
      let xCur = colCx - row.totalW * 0.5;
      for (const it of visualOrder) {
        laidWords.push({
          ...it,
          xCenter: xCur + it.width * 0.5,
          docY,
        });
        xCur += it.width + spaceW;
      }
      docY += rowStep;
    }
    const lineCenterY = rows.length ? lineTopY + (rows.length - 1) * rowStep * 0.5 : docY;
    rollLines.push({
      cueIdx: ci,
      line_id: cue.line_id,
      start: cue.start,
      end: cue.end,
      isRtl: lineIsRtl,
      centerY: lineCenterY,
      words: laidWords,
    });
    docY += entryGap;
  }

  const layout: EditorialRollLayout = { key, rollLines, fs, colW, colCx };
  runtimeCache.set('comp:rollLayout', layout);
  return layout;
}

export function getScrollYAt(
  t: number,
  duration: number,
  layout: EditorialRollLayout,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): number {
  const rollLines = layout.rollLines;
  if (!rollLines.length) return 0;
  const simFps = 60;
  const dur = Math.max(duration || 18.0, 2.0);
  const totalF = Math.ceil(dur * simFps) + 2;
  const damping = Math.max(2.0, cfg.typography.scrollDamping || 6.5);
  const tKey = `${layout.key}|${damping.toFixed(2)}|${totalF}`;

  const prev = runtimeCache.get('comp:scrollTable') as
    | { key: string; table: Float32Array }
    | undefined;
  let table: Float32Array;

  if (prev && prev.key === tKey) {
    table = prev.table;
  } else {
    table = new Float32Array(totalF);
    const omega = damping;
    const dt = 1.0 / simFps;
    const expF = Math.exp(-omega * dt);
    let curY = rollLines[0].centerY;
    let velY = 0.0;
    for (let fi = 0; fi < totalF; fi++) {
      const ts = fi * dt;
      let tgt = rollLines[0].centerY;
      for (let i = 0; i < rollLines.length; i++) {
        const L = rollLines[i];
        if (ts < L.start) {
          if (i === 0) {
            tgt = L.centerY;
          } else {
            const prevL = rollLines[i - 1];
            const gap = Math.max(0.05, L.start - prevL.end);
            const u = edSmoothstep(0.0, 1.0, (ts - prevL.end) / gap);
            tgt = edLerp(prevL.centerY, L.centerY, u);
          }
          break;
        }
        if (ts <= L.end) {
          let rowY = L.centerY;
          for (const w of L.words) {
            if (ts >= w.start && ts <= w.end) {
              rowY = w.docY;
              break;
            }
          }
          tgt = rowY;
          break;
        }
        tgt = L.centerY;
      }
      const dy = curY - tgt;
      curY = tgt + (dy + (velY + omega * dy) * dt) * expF;
      velY = (velY - omega * (velY + omega * dy) * dt) * expF;
      table[fi] = curY;
    }
    runtimeCache.set('comp:scrollTable', { key: tKey, table });
  }

  const fFloat = edClamp(t * simFps, 0, table.length - 1);
  const f0 = Math.floor(fFloat);
  const f1 = Math.min(table.length - 1, f0 + 1);
  return edLerp(table[f0], table[f1], fFloat - f0);
}

// === Intro & Split-Screen State Machine ===

export interface EditorialStateMachineResult {
  coverXNorm: number;
  coverYNorm: number;
  coverScale: number;
  coverOpacity: number;
  lyricAlpha: number;
  phaseLabel: string;
  uRev: number;
  uShift: number;
}

export function computeStateMachine(
  t: number,
  cfg: EditorialStudioConfig,
  lines: TimedLine[]
): EditorialStateMachineResult {
  const cov = cfg.cover;
  const t0 = cov.tIntro || 0.0;
  const revDur = Math.max(0.15, cov.tCenterHold || 1.2);
  const uRev = edClamp((t - t0) / revDur, 0, 1);
  const eRev = edCubicBezier(0.16, 1.0, 0.3, 1.0, uRev);
  const revealScale = edLerp(0.92, 1.0, eRev);
  const coverOpacity = eRev;

  const firstStart = lines.length ? Number(lines[0].start || 0) : 2.4;
  const tVocal = Math.max(0, cov.autoVocalEntry ? firstStart : cov.tVocalEntry || 2.4);
  const reqShift = Math.max(0.2, (cov.shiftDurationMs || 800) / 1000.0);
  const tShiftStart = Math.max(t0, tVocal - reqShift);
  const effShiftDur = Math.max(0.15, tVocal - tShiftStart);

  let uShift = 0.0;
  if (tVocal <= t0 + 0.05) {
    uShift = 1.0;
  } else if (t > tShiftStart) {
    uShift = edClamp((t - tShiftStart) / effShiftDur, 0, 1);
  }
  const eShift = edCubicBezier(0.76, 0.0, 0.24, 1.0, uShift);
  const finalXNorm = edClamp((cov.coverAnchorX ?? 74) / 100.0, 0.5, 0.9);
  const coverXNorm = edLerp(0.5, finalXNorm, eShift);
  const coverYNorm = 0.5;
  const shiftScale = edLerp(1.0, cov.coverScale || 0.84, eShift);
  const coverScale = revealScale * shiftScale;
  const lyricAlpha = tVocal <= t0 + 0.05 ? 1.0 : edSmoothstep(0.5, 1.0, eShift);

  let phaseLabel = 'Vertical Roll';
  if (uRev < 0.99 && uShift <= 0.01) phaseLabel = 'Center Reveal (0.92 → 1.0)';
  else if (uShift > 0.01 && uShift < 0.99) phaseLabel = 'Split-Screen Shift (50% → 74%)';
  else if (uShift <= 0.01) phaseLabel = 'Center Hold (Pre-Vocal)';

  return { coverXNorm, coverYNorm, coverScale, coverOpacity, lyricAlpha, phaseLabel, uRev, uShift };
}

export function getBlurredBgCanvas(
  W: number,
  H: number,
  params: StyleRenderContext
): HTMLCanvasElement | null {
  const cov = params.config.cover;
  if (cov.bgTextureMode === 'solid') return null;

  const src: HTMLImageElement | HTMLCanvasElement | null =
    cov.bgTextureMode === 'custom_image' &&
    params.customBgImage &&
    params.customBgImage.complete &&
    params.customBgImage.naturalWidth > 0
      ? params.customBgImage
      : getCoverDrawSource(params);

  if (!src) return null;

  const srcId =
    src instanceof HTMLImageElement ? src.src : params.coverMedia ? 'coverCanvas' : 'default';
  const key = `${W}x${H}|${cov.bgTextureMode}|${cov.bgBlurPx}|${srcId}`;
  const prev = params.runtimeCache.get('comp:bgBlur') as
    | { key: string; cv: HTMLCanvasElement }
    | undefined;
  if (prev && prev.key === key && !(params.coverMedia instanceof HTMLVideoElement)) {
    return prev.cv;
  }

  const cv = getOrCreateCanvas(params.runtimeCache, 'comp:bgBlurCv', W, H);
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  const S = H / 1080.0;
  const blurPx =
    cov.bgTextureMode === 'cover_blur' ? Math.max(0, cov.bgBlurPx * S) : Math.max(0, 14 * S);
  const sw = src instanceof HTMLImageElement ? src.naturalWidth || W : src.width || W;
  const sh = src instanceof HTMLImageElement ? src.naturalHeight || H : src.height || H;
  const scale = Math.max(W / sw, H / sh) * 1.12;
  const dw = sw * scale;
  const dh = sh * scale;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (blurPx > 0.5) {
    ctx.filter =
      cov.bgTextureMode === 'custom_image'
        ? `blur(${blurPx.toFixed(1)}px) contrast(0.75) brightness(0.72)`
        : `blur(${blurPx.toFixed(1)}px)`;
  }
  ctx.drawImage(src, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  ctx.restore();

  params.runtimeCache.set('comp:bgBlur', { key, cv });
  return cv;
}

// === Shared Split-Screen Background + 1:1 Cover Unit Compositor (Used by Modes 1–4) ===

export function renderEditorialSplitScreenBase(
  sceneCtx: CanvasRenderingContext2D,
  W: number,
  H: number,
  params: StyleRenderContext
): { sm: EditorialStateMachineResult; beat: BeatSampleState } {
  const cfg = params.config;
  const cov = cfg.cover;
  const t = params.timeSec;
  const S = H / 1080.0;

  // 1. Background Layer
  sceneCtx.globalAlpha = 1.0;
  sceneCtx.globalCompositeOperation = 'source-over';
  sceneCtx.fillStyle = cov.bgBaseColor || '#050507';
  sceneCtx.fillRect(0, 0, W, H);

  if (cov.bgTextureMode !== 'solid' && cov.bgTextureOpacity > 0.001) {
    const bcv = getBlurredBgCanvas(W, H, params);
    if (bcv) {
      sceneCtx.save();
      sceneCtx.globalAlpha = cov.bgTextureOpacity;
      sceneCtx.drawImage(bcv, 0, 0, W, H);
      sceneCtx.restore();
    }
  }

  // 2. Intro & Cover Art State Machine + Isolated Cover Unit Beat FX
  const sm = computeStateMachine(t, cfg, params.lines);
  const beat = sampleBeatState(params);
  const coverSrc = getCoverDrawSource(params);

  if (coverSrc && sm.coverOpacity > 0.002) {
    const baseSide = H * 0.58;
    const unitScale = beat.active ? beat.unitScale : 1.0;
    const effCovScale = sm.coverScale * unitScale;
    const side = baseSide * effCovScale;
    const baseCx = sm.coverXNorm * W;
    const baseCy = sm.coverYNorm * H;
    const cx = baseCx + (beat.active ? beat.dxPx : 0);
    const cy = baseCy + (beat.active ? beat.dyPx : 0);
    const x0 = cx - side * 0.5;
    const y0 = cy - side * 0.5;
    const bgLum = relLuma(cov.bgBaseColor || '#050507');
    const normFrameId = normalizeCoverFrameId(cov.frameId);
    const hasFrame = Boolean(normFrameId && normFrameId !== 'none');
    const coverToDraw = getCoverBeatCompositeCanvas(coverSrc, side, params, beat);

    // A) Reactive beat aura halo strictly behind the 1:1 cover square
    if (beat.active && beat.glowStrength > 0.008) {
      const auraHex = hasFrame
        ? cov.frameColor || '#D4AF37'
        : cfg.beatFx.glowColor || '#D6B882';
      const auSp = getBeatAuraSprite(side, auraHex, S, params.runtimeCache);
      const auRatio = side / auSp.side;
      const auX0 = cx - auSp.ox * auRatio;
      const auY0 = cy - auSp.oy * auRatio;
      const auW = auSp.cv.width * auRatio;
      const auH = auSp.cv.height * auRatio;
      sceneCtx.save();
      sceneCtx.globalAlpha = Math.min(1.0, sm.coverOpacity * Math.min(1.0, beat.glowStrength));
      sceneCtx.drawImage(auSp.cv, auX0, auY0, auW, auH);
      if (beat.glowStrength > 0.95) {
        const extraAu = Math.min(0.55, (beat.glowStrength - 0.95) * 0.65) * sm.coverOpacity;
        if (extraAu > 0.01) {
          sceneCtx.globalAlpha = extraAu;
          sceneCtx.drawImage(auSp.cv, auX0, auY0, auW, auH);
        }
      }
      sceneCtx.restore();
    }

    // B) Cover square (artwork/video + inner zoom + overlay + beat pulse)
    sceneCtx.save();
    sceneCtx.globalAlpha = sm.coverOpacity;
    if (cov.coverShadowStrength > 0.01) {
      sceneCtx.shadowColor =
        bgLum < 0.45
          ? `rgba(0, 0, 0, ${(0.72 * cov.coverShadowStrength).toFixed(2)})`
          : `rgba(10, 10, 18, ${(0.34 * cov.coverShadowStrength).toFixed(2)})`;
      sceneCtx.shadowBlur = 54 * S * cov.coverShadowStrength;
      sceneCtx.shadowOffsetX = 0;
      sceneCtx.shadowOffsetY = 18 * S;
    }
    sceneCtx.fillStyle = '#09090d';
    sceneCtx.fillRect(x0, y0, side, side);
    sceneCtx.shadowColor = 'transparent';
    sceneCtx.drawImage(coverToDraw, x0, y0, side, side);
    if (!hasFrame) {
      sceneCtx.strokeStyle =
        bgLum < 0.45 ? 'rgba(242, 239, 233, 0.11)' : 'rgba(0, 0, 0, 0.14)';
      sceneCtx.lineWidth = Math.max(1, S);
      sceneCtx.strokeRect(x0 + 0.5, y0 + 0.5, side - 1, side - 1);
    }
    sceneCtx.restore();

    // C) Luxury / Animated Physics cover frame
    if (hasFrame) {
      if (isAnimatedPhysicsFrame(normFrameId)) {
        const beatEnergy = beat.active
          ? Math.max(Number(beat.energy) || 0, Number(beat.glowStrength) || 0)
          : 0.0;
        drawAnimatedCoverFrame(
          sceneCtx,
          W,
          H,
          t,
          cx,
          cy,
          side,
          params,
          S,
          sm.coverOpacity,
          beatEnergy
        );
      } else {
        const frSp = getCoverFrameSprites(side, params);
        if (frSp) {
          const ratio = side / frSp.side;
          const fx0 = cx - frSp.ox * ratio;
          const fy0 = cy - frSp.oy * ratio;
          const fw = frSp.baseCv.width * ratio;
          const fh = frSp.baseCv.height * ratio;
          const breath = 0.86 + 0.14 * Math.sin(t * 2.2);
          const fgBoost = breath * (1.0 + (beat.active ? beat.glowStrength * 0.85 : 0.0));
          sceneCtx.save();
          if (frSp.glowCv) {
            sceneCtx.globalAlpha = sm.coverOpacity * Math.min(1.0, fgBoost);
            sceneCtx.drawImage(frSp.glowCv, fx0, fy0, fw, fh);
            if (fgBoost > 1.02) {
              sceneCtx.globalAlpha = sm.coverOpacity * Math.min(0.75, fgBoost - 1.0);
              sceneCtx.drawImage(frSp.glowCv, fx0, fy0, fw, fh);
            }
          }
          sceneCtx.globalAlpha = sm.coverOpacity;
          sceneCtx.drawImage(frSp.baseCv, fx0, fy0, fw, fh);
          sceneCtx.restore();
        }
      }
    }

    // D) Song Title beneath Cover Art (never shaken or scaled by Beat FX)
    if (cov.songTitleBelow) {
      const tSp = getSongTitleSprites(baseSide, S, cfg, params.runtimeCache);
      if (tSp) {
        const breathPhase = 0.5 - 0.5 * Math.cos((t * Math.PI * 2.0) / 3.2);
        const glowEnv = Math.pow(edClamp(breathPhase, 0.0, 1.0), 1.25);
        const beatPush = beat.active ? 1.0 + (unitScale - 1.0) * 0.48 : 1.0;
        const titleCY = baseCy + baseSide * 0.582 * sm.coverScale * beatPush;
        const dw = tSp.w1 * sm.coverScale;
        const dh = tSp.h1 * sm.coverScale;
        const tx0 = baseCx - dw * 0.5;
        const ty0 = titleCY - dh * 0.5;

        sceneCtx.save();
        sceneCtx.globalAlpha = sm.coverOpacity * (0.06 + 0.94 * glowEnv);
        sceneCtx.drawImage(tSp.glowCv, tx0, ty0, dw, dh);
        sceneCtx.globalAlpha = sm.coverOpacity * (0.88 + 0.12 * glowEnv);
        sceneCtx.drawImage(tSp.crispCv, tx0, ty0, dw, dh);
        sceneCtx.restore();
      }
    }
  }

  return { sm, beat };
}

export function applyFadeInBlurIfNeeded(
  sceneCv: HTMLCanvasElement,
  W: number,
  H: number,
  fadeSt: MasterFadeState,
  cfg: EditorialStudioConfig,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const S = H / 1080.0;
  if (!fadeSt.inActive || fadeSt.inBlurPx * S <= 0.35) {
    return sceneCv;
  }
  const blurCv = getOrCreateCanvas(runtimeCache, 'comp:fadeBlurCv', W, H);
  const bctx = blurCv.getContext('2d');
  if (!bctx) return sceneCv;
  const bPx = fadeSt.inBlurPx * S;
  bctx.save();
  bctx.filter = 'none';
  bctx.fillStyle = cfg.cover.bgBaseColor || '#050507';
  bctx.fillRect(0, 0, W, H);
  bctx.filter = `blur(${bPx.toFixed(1)}px)`;
  const pad = Math.ceil(bPx * 1.4);
  bctx.drawImage(sceneCv, -pad, -pad, W + pad * 2, H + pad * 2);
  bctx.restore();
  return blurCv;
}
