import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
} from '../../types/editorial.types';
import {
  computeCharXBounds,
  hasArabicText,
  sanitizeCharColors,
} from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edDrawWordText,
  edLerp,
  edMeasureWordWidth,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

interface EtherealTitleSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  tw: number;
  capH: number;
  fs: number;
}

interface EtherealWordSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  rawW: number;
  capH: number;
  fs: number;
}

interface EtherealPlacedWord {
  text: string;
  start: number;
  end: number;
  revealDur: number;
  char_colors: Array<string | null> | null;
  isRtl: boolean;
  cx: number;
  cy: number;
  capH: number;
  seed: number;
}

interface EtherealBlock {
  cueIdx: number;
  kind: 'cascade' | 'hook' | 'parenthetical';
  start: number;
  end: number;
  exitDur: number;
  text: string;
  words: EtherealPlacedWord[];
}

interface EtherealLayout {
  key: string;
  blocks: EtherealBlock[];
}

interface EtherealDissolveNoise {
  nw: number;
  nh: number;
  grid: Float32Array;
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'ethereal:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function etherealLyricsFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", "Amiri", serif`
    : `400 ${fontSize.toFixed(2)}px "EdRoadRage", "Road Rage", cursive`;
}

function etherealTitleFont(isRtl: boolean, fontSize: number): string {
  return isRtl
    ? `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", "Amiri", serif`
    : `400 ${fontSize.toFixed(2)}px "EdBebasNeue", "Bebas Neue", Impact, sans-serif`;
}

function applyEtherealGrungeMatte(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number
): void {
  const gw = Math.max(64, Math.min(320, Math.round(w * 0.5)));
  const gh = Math.max(32, Math.min(128, Math.round(h * 0.5)));
  const gCv = document.createElement('canvas');
  gCv.width = gw;
  gCv.height = gh;
  const gctx = gCv.getContext('2d')!;
  const img = gctx.createImageData(gw, gh);
  const data = img.data;

  const valNoise = (x: number, y: number, sx: number, sy: number, sd: number): number => {
    const px = x / sx;
    const py = y / sy;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const h00 = edStyleHash01(x0 * 374761 + y0 * 668265 + sd * 144269);
    const h10 = edStyleHash01((x0 + 1) * 374761 + y0 * 668265 + sd * 144269);
    const h01 = edStyleHash01(x0 * 374761 + (y0 + 1) * 668265 + sd * 144269);
    const h11 = edStyleHash01((x0 + 1) * 374761 + (y0 + 1) * 668265 + sd * 144269);
    return (h00 + (h10 - h00) * u) * (1 - v) + (h01 + (h11 - h01) * u) * v;
  };

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const n1 = valNoise(x, y, 7.5, 22.0, seed * 3 + 1);
      const n2 = valNoise(x, y, 3.2, 8.5, seed * 5 + 2);
      const n3 = valNoise(x, y, 1.35, 1.8, seed * 7 + 3);
      const fbm = n1 * 0.48 + n2 * 0.32 + n3 * 0.2;
      let keep = 1.0;
      if (fbm < 0.43) {
        const t = Math.max(0.0, Math.min(1.0, (0.43 - fbm) / 0.28));
        keep = 1.0 - t * t * (3.0 - 2.0 * t) * 0.78;
      }
      const off = (y * gw + x) * 4;
      data[off] = 255;
      data[off + 1] = 255;
      data[off + 2] = 255;
      data[off + 3] = Math.round(Math.max(0.16, Math.min(1.0, keep)) * 255);
    }
  }
  gctx.putImageData(img, 0, 0);

  const mCv = document.createElement('canvas');
  mCv.width = w;
  mCv.height = h;
  const mctx = mCv.getContext('2d')!;
  mctx.imageSmoothingEnabled = true;
  mctx.drawImage(gCv, 0, 0, w, h);

  mctx.globalCompositeOperation = 'destination-out';
  const scratchCount = Math.max(28, Math.round(w * 0.14));
  const scaleH = h / 180.0;
  for (let i = 0; i < scratchCount; i++) {
    const r0 = edStyleHash01(seed * 7919 + i * 131 + 17);
    const r1 = edStyleHash01(seed * 7919 + i * 131 + 53);
    const r2 = edStyleHash01(seed * 7919 + i * 131 + 89);
    const r3 = edStyleHash01(seed * 7919 + i * 131 + 127);
    const sx = r0 * w;
    const sy = (r1 - 0.1) * h;
    const sw = Math.max(0.55, (0.35 + r2 * 0.95) * scaleH);
    const sh = (0.14 + r3 * 0.65) * h;
    mctx.fillStyle = `rgba(0,0,0,${(0.24 + r2 * 0.44).toFixed(3)})`;
    mctx.fillRect(sx, sy, sw, sh);
  }

  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mCv, 0, 0);
  ctx.restore();
}

function getEtherealTitleSprite(
  rawTitle: string,
  capHInput: number,
  maxW: number,
  seed: number,
  runtimeCache: Map<string, unknown>
): EtherealTitleSprite {
  let cache = runtimeCache.get('ethereal:titleCache') as Map<string, EtherealTitleSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('ethereal:titleCache', cache);
  }

  let capH = capHInput;
  const isRtl = hasArabicText(rawTitle);
  const disp = isRtl ? String(rawTitle || '').trim() : String(rawTitle || '').trim().toUpperCase();
  const key = `${disp}|${isRtl ? 1 : 0}|${Math.round(capH * 2)}|${Math.round(maxW)}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;

  let fs = capH * 1.43;
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = etherealTitleFont(isRtl, fs);
  const lsRatio = isRtl ? 0.0 : -0.015;
  let tw = edMeasureWordWidth(mctx, disp, isRtl, fs * lsRatio);
  if (tw > maxW && tw > 1) {
    const sc = maxW / tw;
    fs *= sc;
    capH *= sc;
    mctx.font = etherealTitleFont(isRtl, fs);
    tw = edMeasureWordWidth(mctx, disp, isRtl, fs * lsRatio);
  }
  const padX = Math.ceil(fs * 0.25);
  const padY = Math.ceil(fs * 0.35);
  const cw = Math.max(16, Math.ceil(tw + padX * 2));
  const ch = Math.max(16, Math.ceil(fs * 1.35 + padY * 2));
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = etherealTitleFont(isRtl, fs);
  cctx.fillStyle = '#FFFFFF';
  cctx.textAlign = 'center';
  cctx.textBaseline = 'middle';
  edDrawWordText(cctx, disp, cw * 0.5, ch * 0.52, isRtl, fs * lsRatio);
  applyEtherealGrungeMatte(cctx, cw, ch, seed);

  const entry: EtherealTitleSprite = { cv, w: cw, h: ch, tw, capH, fs };
  cache.set(key, entry);
  if (cache.size > 48) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function getEtherealWordSprite(
  text: string,
  isRtl: boolean,
  capH: number,
  charColors: Array<string | null> | null,
  seed: number,
  runtimeCache: Map<string, unknown>
): EtherealWordSprite {
  let cache = runtimeCache.get('ethereal:wordCache') as Map<string, EtherealWordSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('ethereal:wordCache', cache);
  }

  const disp = isRtl ? String(text || '').trim() : String(text || '').trim().toUpperCase();
  const normCc = sanitizeCharColors(charColors, disp.length, '');
  const ccKey = normCc ? normCc.map((c) => c || '').join(',') : '';
  const key = `${disp}|${isRtl ? 1 : 0}|${Math.round(capH * 2)}|${ccKey}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const fs = capH * (isRtl ? 1.43 : 1.58);
  const shear = isRtl ? 0.0 : Math.tan((14.0 * Math.PI) / 180.0);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = etherealLyricsFont(isRtl, fs);
  const rawW = isRtl
    ? Math.max(8, edMeasureWordWidth(mctx, disp, true, 0))
    : Math.max(8, mctx.measureText(disp).width);
  const shearExtra = Math.ceil(fs * shear * 0.55);
  const padX = Math.ceil(fs * 0.28 + shearExtra);
  const padY = Math.ceil(fs * 0.42);
  const cw = Math.max(16, Math.ceil(rawW + padX * 2));
  const ch = Math.max(16, Math.ceil(fs * 1.45 + padY * 2));

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = etherealLyricsFont(isRtl, fs);
  cctx.textBaseline = 'middle';

  if (isRtl) {
    const jitterY = (edStyleHash01(seed * 3571 + 19) * 2 - 1) * (capH * 0.025);
    cctx.textAlign = 'center';
    if (normCc && normCc.some(Boolean)) {
      const eff = normCc.map((c) => c || '#FFFFFF');
      const cum = computeCharXBounds(cctx, disp, true, rawW);
      const grad = cctx.createLinearGradient(cw * 0.5 + rawW * 0.5, 0, cw * 0.5 - rawW * 0.5, 0);
      for (let i = 0; i < disp.length; i++) {
        const t0 = edClamp(cum[i] / Math.max(1, rawW), 0, 1);
        const t1 = edClamp(cum[i + 1] / Math.max(1, rawW), 0, 1);
        grad.addColorStop(t0, eff[i]);
        grad.addColorStop(t1, eff[i]);
      }
      cctx.fillStyle = grad;
    } else {
      cctx.fillStyle = '#FFFFFF';
    }
    edDrawWordText(cctx, disp, cw * 0.5, ch * 0.52 + jitterY, true, 0);
  } else {
    cctx.save();
    cctx.translate(cw * 0.5, ch * 0.52);
    cctx.transform(1, 0, -shear, 1, 0, 0);
    cctx.textAlign = 'left';
    const chars = [...disp];
    const advances = chars.map((ch) => Math.max(1, cctx.measureText(ch).width));
    const totalAdv = advances.reduce((a, b) => a + b, 0);
    let xCur = -totalAdv * 0.5;
    for (let i = 0; i < chars.length; i++) {
      const jy = (edStyleHash01(seed * 5381 + i * 271 + 31) * 2 - 1) * (capH * 0.025);
      cctx.fillStyle = normCc && normCc[i] ? normCc[i]! : '#FFFFFF';
      cctx.fillText(chars[i], xCur, jy);
      xCur += advances[i];
    }
    cctx.restore();
  }

  const entry: EtherealWordSprite = { cv, w: cw, h: ch, rawW, capH, fs };
  cache.set(key, entry);
  if (cache.size > 400) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function computeEtherealLayout(
  W: number,
  H: number,
  lines: TimedLine[],
  runtimeCache: Map<string, unknown>
): EtherealLayout {
  const colorSig = lines
    .map((c) => (c.words || []).map((w) => (w.char_colors || []).join(',')).join(';'))
    .join('|');
  const key = `eth|${W}x${H}|${lines
    .map((c) => `${c.line_id}:${c.mode}:${c.start}:${c.end}:${c.text}`)
    .join('|')}|${colorSig}`;
  const prev = runtimeCache.get('ethereal:layout') as EtherealLayout | undefined;
  if (prev && prev.key === key) return prev;

  const mctx = getMeasureCtx(runtimeCache);
  const blocks: EtherealBlock[] = [];

  for (let ci = 0; ci < lines.length; ci++) {
    const cue = lines[ci];
    const rawWords =
      cue.words && cue.words.length ? cue.words : buildUniformWords(cue.text, cue.start, cue.end);
    if (!rawWords.length) continue;
    const trimmed = String(
      cue.text || rawWords.map((w) => String(w.text ?? w.word ?? '')).join(' ')
    ).trim();
    const isRtl = hasArabicText(trimmed);
    const isParen = trimmed.startsWith('(') && trimmed.endsWith(')');
    const isHook = !isParen && (cue.mode === 'interrupt' || rawWords.length === 1);

    const nextCue = ci + 1 < lines.length ? lines[ci + 1] : null;
    const gapNext = nextCue ? Math.max(0.0, nextCue.start - cue.end) : 1.0;
    const exitDur = edClamp(gapNext < 0.22 ? 0.2 : 0.22, 0.16, 0.26);

    const placedWords: EtherealPlacedWord[] = [];
    let kind: 'cascade' | 'hook' | 'parenthetical' = 'cascade';

    if (isParen || isHook) {
      kind = isParen ? 'parenthetical' : 'hook';
      let capH = (isParen ? 0.038 : 0.11) * H;
      const maxW = (isParen ? 0.8 : 0.82) * W;
      const fsRatio = isRtl ? 1.43 : 1.58;
      let fs = capH * fsRatio;
      mctx.font = etherealLyricsFont(isRtl, fs);
      const spaceW = fs * (isRtl ? 0.28 : 0.3);
      const widths = rawWords.map((w) => {
        const txt = String(w.text ?? w.word ?? '').trim();
        const d = isRtl ? txt : txt.toUpperCase();
        return Math.max(6, isRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width);
      });
      let lineW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, widths.length - 1);
      if (lineW > maxW && lineW > 1) {
        const sc = maxW / lineW;
        capH *= sc;
        fs *= sc;
        lineW *= sc;
        for (let i = 0; i < widths.length; i++) widths[i] *= sc;
      }
      const spW = fs * (isRtl ? 0.28 : 0.3);
      const cy = (isParen ? 0.8 : 0.5) * H;
      const mapped = rawWords.map((w, i) => ({ w, ww: widths[i], idx: i }));
      const order = isRtl ? [...mapped].reverse() : mapped;
      let xCur = W * 0.5 - lineW * 0.5;
      for (const item of order) {
        const wTxt = String(item.w.text ?? item.w.word ?? '');
        const wDur = Math.max(0.08, (item.w.end || cue.end) - (item.w.start || cue.start));
        placedWords.push({
          text: wTxt,
          start: Number(item.w.start ?? cue.start),
          end: Number(item.w.end ?? cue.end),
          revealDur: edClamp(wDur * 0.8, 0.15, 0.25),
          char_colors: item.w.char_colors || null,
          isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
          cx: xCur + item.ww * 0.5,
          cy,
          capH,
          seed: ci * 97 + item.idx * 13 + 7,
        });
        xCur += item.ww + spW;
      }
    } else {
      const wc = rawWords.length;
      const targetLines = wc <= 5 ? 2 : wc <= 9 ? 3 : 4;
      const subLines = splitWordsBalanced(rawWords, targetLines);
      const numL = subLines.length;
      let capH = 0.085 * H;
      const leadMul = isRtl ? 1.42 : 1.24;
      const fsRatio = isRtl ? 1.43 : 1.58;
      const activeLeft = 0.08 * W;
      const activeRight = 0.92 * W;
      const activeW = activeRight - activeLeft;
      const activeTop = 0.22 * H;
      const activeBot = 0.8 * H;
      const activeH = activeBot - activeTop;

      const measureSubLines = (cH: number) => {
        const fs = cH * fsRatio;
        const spW = fs * (isRtl ? 0.28 : 0.3);
        mctx.font = etherealLyricsFont(isRtl, fs);
        return subLines.map((sl) => {
          const ws = sl.map((w) => {
            const wTxt = String(w.text ?? w.word ?? '');
            const wRtl = hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt));
            const d = wRtl ? wTxt.trim() : wTxt.trim().toUpperCase();
            mctx.font = etherealLyricsFont(wRtl, cH * (wRtl ? 1.43 : 1.58));
            return Math.max(
              6,
              wRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width
            );
          });
          const totalW = ws.reduce((a, b) => a + b, 0) + spW * Math.max(0, ws.length - 1);
          return { ws, totalW, spW };
        });
      };

      let meas = measureSubLines(capH);
      const maxLineW = Math.max(...meas.map((m) => m.totalW), 1);
      const maxAllowedLineW = activeW * (numL > 1 ? 0.84 : 0.96);
      const totalSpanH = capH + (numL - 1) * (capH * leadMul);
      let fitScale = 1.0;
      if (maxLineW > maxAllowedLineW) fitScale = Math.min(fitScale, maxAllowedLineW / maxLineW);
      if (totalSpanH > activeH * 0.92) fitScale = Math.min(fitScale, (activeH * 0.92) / totalSpanH);
      if (fitScale < 0.999) {
        capH *= fitScale;
        meas = measureSubLines(capH);
      }

      const lineStepY = capH * leadMul;
      const blockH = capH + (numL - 1) * lineStepY;
      const topCenterY = activeTop + (activeH - blockH) * 0.5 + capH * 0.5;

      const desiredStep = 0.088 * W;
      let maxSafeStep = desiredStep;
      for (let r = 1; r < numL; r++) {
        const availForLine = Math.max(0, activeW - meas[r].totalW - 0.04 * W);
        maxSafeStep = Math.min(maxSafeStep, availForLine / r);
      }
      const stepX = Math.max(0.025 * W, Math.min(desiredStep, maxSafeStep));
      let minSpanL = Infinity;
      let maxSpanR = -Infinity;
      for (let r = 0; r < numL; r++) {
        const x0 = isRtl ? -(r * stepX) - meas[r].totalW : r * stepX;
        minSpanL = Math.min(minSpanL, x0);
        maxSpanR = Math.max(maxSpanR, x0 + meas[r].totalW);
      }
      const stairW = maxSpanR - minSpanL;
      const baseOriginX = activeLeft + Math.max(0, (activeW - stairW) * 0.5) - minSpanL;

      let flatWi = 0;
      for (let r = 0; r < numL; r++) {
        const sl = subLines[r];
        const lm = meas[r];
        const cy = topCenterY + r * lineStepY;
        const rawLineLeft = isRtl
          ? baseOriginX - r * stepX - lm.totalW
          : baseOriginX + r * stepX;
        const lineLeft = edClamp(
          rawLineLeft,
          activeLeft,
          Math.max(activeLeft, activeRight - lm.totalW)
        );
        const items = sl.map((w, j) => ({ w, ww: lm.ws[j], idx: flatWi++ }));
        const order = isRtl ? [...items].reverse() : items;
        let xCur = lineLeft;
        for (const item of order) {
          const wTxt = String(item.w.text ?? item.w.word ?? '');
          const wDur = Math.max(0.08, (item.w.end || cue.end) - (item.w.start || cue.start));
          placedWords.push({
            text: wTxt,
            start: Number(item.w.start ?? cue.start),
            end: Number(item.w.end ?? cue.end),
            revealDur: edClamp(wDur * 0.8, 0.15, 0.25),
            char_colors: item.w.char_colors || null,
            isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
            cx: xCur + item.ww * 0.5,
            cy,
            capH,
            seed: ci * 97 + item.idx * 13 + 7,
          });
          xCur += item.ww + lm.spW;
        }
      }
    }

    blocks.push({
      cueIdx: ci,
      kind,
      start: Number(cue.start),
      end: Number(cue.end),
      exitDur,
      text: trimmed,
      words: placedWords,
    });
  }

  const out: EtherealLayout = { key, blocks };
  runtimeCache.set('ethereal:layout', out);
  return out;
}

function ensureEtherealDissolveNoise(runtimeCache: Map<string, unknown>): EtherealDissolveNoise {
  const cached = runtimeCache.get('ethereal:dissolveNoise') as EtherealDissolveNoise | undefined;
  if (cached) return cached;
  const nw = 192;
  const nh = 96;
  const grid = new Float32Array(nw * nh);
  const sampleOct = (gx: number, gy: number, scale: number, seed: number): number => {
    const x = gx / scale;
    const y = gy / scale;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const h = (ix: number, iy: number) =>
      edStyleHash01(ix * 374761 + iy * 668265 + seed * 144269);
    const a = h(x0, y0);
    const b = h(x0 + 1, y0);
    const c = h(x0, y0 + 1);
    const d = h(x0 + 1, y0 + 1);
    return edLerp(edLerp(a, b, u), edLerp(c, d, u), v);
  };
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const n =
        0.55 * sampleOct(x, y, 16, 1) +
        0.3 * sampleOct(x, y, 7, 2) +
        0.15 * sampleOct(x, y, 3, 3);
      grid[y * nw + x] = edClamp(n, 0, 1);
    }
  }
  const entry: EtherealDissolveNoise = { nw, nh, grid };
  runtimeCache.set('ethereal:dissolveNoise', entry);
  return entry;
}

function drawEtherealTurbulentTitle(
  layerCtx: CanvasRenderingContext2D,
  sp: EtherealTitleSprite,
  cx: number,
  cy: number,
  uReveal: number,
  alpha: number,
  S: number
): void {
  if (uReveal >= 0.995) {
    layerCtx.save();
    layerCtx.globalAlpha = alpha;
    layerCtx.drawImage(sp.cv, cx - sp.w * 0.5, cy - sp.h * 0.5, sp.w, sp.h);
    layerCtx.restore();
    return;
  }
  const e = 1.0 - Math.pow(1.0 - edClamp(uReveal, 0, 1), 3.0);
  const amp = Math.pow(1.0 - e, 2.0) * 86.0 * S;
  const blurPx = (1.0 - e) * 18.0 * S;
  const slices = 36;
  const sliceH = sp.h / slices;
  layerCtx.save();
  layerCtx.globalAlpha = alpha * edSmoothstep(0.0, 0.55, uReveal);
  if (blurPx > 0.4) layerCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
  for (let i = 0; i < slices; i++) {
    const sy = i * sliceH;
    const ny = (i / slices) * Math.PI * 4.0;
    const rN = edStyleHash01(i * 409 + 77) * 2.0 - 1.0;
    const dx = (Math.sin(ny + uReveal * 8.0) * 0.6 + rN * 0.9) * amp;
    const dy =
      (Math.cos(ny * 1.7 + uReveal * 6.0) * 0.45 +
        (edStyleHash01(i * 617 + 13) * 2 - 1) * 0.55) *
      amp *
      0.48;
    layerCtx.drawImage(
      sp.cv,
      0,
      sy,
      sp.w,
      sliceH + 0.8,
      cx - sp.w * 0.5 + dx,
      cy - sp.h * 0.5 + sy + dy,
      sp.w,
      sliceH + 0.8
    );
  }
  layerCtx.restore();
}

function drawEtherealDissolveTitle(
  layerCtx: CanvasRenderingContext2D,
  sp: EtherealTitleSprite,
  cx: number,
  cy: number,
  scale: number,
  dissolveU: number,
  alpha: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  const dw = sp.w * scale;
  const dh = sp.h * scale;
  if (dissolveU <= 0.002) {
    layerCtx.save();
    layerCtx.globalAlpha = alpha;
    layerCtx.drawImage(sp.cv, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    layerCtx.restore();
    return;
  }
  const cw = Math.max(16, Math.ceil(dw));
  const ch = Math.max(16, Math.ceil(dh));
  const dcv = getOrCreateCanvas(runtimeCache, 'ethereal:disCv', cw, ch);
  const dctx = dcv.getContext('2d')!;
  dctx.clearRect(0, 0, cw, ch);
  dctx.drawImage(sp.cv, 0, 0, cw, ch);

  const noise = ensureEtherealDissolveNoise(runtimeCache);
  const maskCv = getOrCreateCanvas(runtimeCache, 'ethereal:turbCv', noise.nw, noise.nh);
  const mctx = maskCv.getContext('2d')!;
  const idata = mctx.createImageData(noise.nw, noise.nh);
  const d = idata.data;
  const thresh = edLerp(-0.12, 1.15, dissolveU);
  const feather = 0.16;
  for (let i = 0; i < noise.grid.length; i++) {
    const a = edSmoothstep(thresh - feather, thresh + feather, noise.grid[i]);
    const o = i * 4;
    d[o] = 255;
    d[o + 1] = 255;
    d[o + 2] = 255;
    d[o + 3] = Math.round(a * 255);
  }
  mctx.putImageData(idata, 0, 0);

  dctx.save();
  dctx.globalCompositeOperation = 'destination-in';
  dctx.drawImage(maskCv, 0, 0, cw, ch);
  dctx.restore();

  layerCtx.save();
  layerCtx.globalAlpha = alpha * (1.0 - dissolveU * 0.35);
  const disBlur = dissolveU * 14.0 * S;
  if (disBlur > 0.4) layerCtx.filter = `blur(${disBlur.toFixed(1)}px)`;
  layerCtx.drawImage(dcv, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
  layerCtx.restore();
}

export const etherealStylePlugin: StyleRendererPlugin = {
  id: 'ethereal',
  name: 'Ethereal Glow',
  arabicLabel: 'فرشاة جافة متوهجة (Ethereal)',
  category: 'cinematic',
  render(params: StyleRenderContext) {
    const {
      ctx,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);

    // 1. Full-Frame Background
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'ethereal');

    // 2. Transparent luminance layer for Dual-Tier Radial Bloom
    const lcv = getOrCreateCanvas(runtimeCache, 'ethereal:layerCv', W, H);
    const lctx = lcv.getContext('2d')!;
    lctx.clearRect(0, 0, W, H);

    let activePhase = 'Ethereal Glow • Standby';
    let activeWord = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.2, Number(cfg.fade.fadeOutSec) || 3.0) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const lyricOutroGate = inOutro ? 1.0 - edSmoothstep(tOutroStart, tOutroStart + 0.32, t) : 1.0;

    // 3. Opening Title (All-Caps Condensed Grunge + 0.8s Turbulent UV Displacement Reveal)
    const introWin = computeStyleIntroWindow(cfg, lines);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const uRev = edClamp((t - introWin.start) / 0.8, 0, 1);
      const fadeOutDur = Math.min(0.35, (introWin.end - introWin.start) * 0.28);
      const outA = 1.0 - edSmoothstep(introWin.end - fadeOutDur, introWin.end, t);
      const sp = getEtherealTitleSprite(introWin.title, 0.18 * H, 0.78 * W, 101, runtimeCache);
      drawEtherealTurbulentTitle(lctx, sp, W * 0.5, H * 0.5, uRev, outA, S);
      activePhase =
        uRev < 0.99
          ? `Opening Title (Turbulent UV Reveal ${Math.round(uRev * 100)}%)`
          : 'Opening Title (Distressed Grunge Hold)';
      activeWord = introWin.title.toUpperCase();
    }

    // 4. Word-by-Word Additive Un-Blur + Phrase Hold + Simultaneous Clear
    const layout = computeEtherealLayout(W, H, lines, runtimeCache);
    if (lyricOutroGate > 0.005) {
      for (const blk of layout.blocks) {
        if (t < blk.start - 0.01 || t > blk.end + blk.exitDur + 0.02) continue;
        let exitU = 0.0;
        if (t > blk.end) {
          exitU = edClamp((t - blk.end) / Math.max(0.05, blk.exitDur), 0, 1);
        }
        const exitEase = exitU * exitU * (3 - 2 * exitU);
        const exitAlpha = (1.0 - exitEase) * lyricOutroGate;
        if (exitAlpha <= 0.004) continue;
        const exitBlur = exitEase * 44.0 * S;
        const exitScale = 1.0 + 0.03 * exitEase;

        if (exitU < 0.5) {
          activePhase =
            blk.kind === 'hook'
              ? 'Single-Word Hook (Centered 11%)'
              : blk.kind === 'parenthetical'
                ? 'Parenthetical Side-Note (3.8%)'
                : 'Diagonal Stepped Cascade';
        }

        for (const w of blk.words) {
          if (t < w.start) continue;
          const uIn = edClamp((t - w.start) / Math.max(0.05, w.revealDur), 0, 1);
          const eIn = 1.0 - Math.pow(1.0 - uIn, 3.0);
          const inBlur = (1.0 - eIn) * 42.0 * S;
          const blurPx = Math.max(inBlur, exitBlur);
          const wAlpha = eIn * exitAlpha;
          if (wAlpha <= 0.004) continue;
          const wScale = (0.96 + 0.04 * eIn) * exitScale;
          const dy = (1.0 - eIn) * 8.0 * S;

          if (t >= w.start && t <= w.end + 0.06) activeWord = String(w.text || '').toUpperCase();

          const sp = getEtherealWordSprite(
            w.text,
            w.isRtl,
            w.capH,
            w.char_colors,
            w.seed,
            runtimeCache
          );
          const dw = sp.w * wScale;
          const dh = sp.h * wScale;
          lctx.save();
          lctx.globalAlpha = wAlpha;
          if (blurPx > 0.45) lctx.filter = `blur(${blurPx.toFixed(1)}px)`;
          lctx.drawImage(sp.cv, w.cx - dw * 0.5, w.cy - dh * 0.5 + dy, dw, dh);
          lctx.restore();
        }
      }
    }

    // 5. Closing Escalating Title (4% -> 25% CapH, Y: 80% -> 50% + Non-Uniform Noise Dissolve)
    let outroBlackout = 0.0;
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const maxCapH = 0.25 * H;
      const sp = getEtherealTitleSprite(sigText, maxCapH, 0.68 * W, 307, runtimeCache);
      const uGrow = edClamp(uOut / 0.62, 0, 1);
      const eGrow = 1.0 - Math.pow(1.0 - uGrow, 2.4);
      const curCapH = edLerp(0.04 * H, sp.capH, eGrow);
      const scale = edClamp(curCapH / Math.max(1, sp.capH), 0.12, 1.0);
      const cy = edLerp(0.8 * H, 0.5 * H, eGrow);
      const inA = edSmoothstep(0.0, 0.16, uOut);
      const disU = edClamp((uOut - 0.65) / 0.35, 0, 1);
      outroBlackout = edSmoothstep(0.55, 1.0, uOut) * 0.88;
      drawEtherealDissolveTitle(lctx, sp, W * 0.5, cy, scale, disU, inA, S, runtimeCache);
      activePhase =
        disU > 0.01
          ? `Outro Noise Dissolve (${Math.round(disU * 100)}%)`
          : `Outro Escalation 4% -> 25% (${Math.round(uGrow * 100)}%)`;
      activeWord = sigText.toUpperCase();
    }

    if (outroBlackout > 0.002) {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${outroBlackout.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 6. Dual-Tier Radial Bloom / Halation + Pure Crisp #FFFFFF Core
    const bw = Math.max(64, Math.round(W * 0.5));
    const bh = Math.max(36, Math.round(H * 0.5));
    const bcv = getOrCreateCanvas(runtimeCache, 'ethereal:bloomCv', bw, bh);
    const bctx = bcv.getContext('2d')!;
    bctx.clearRect(0, 0, bw, bh);
    bctx.save();
    bctx.filter = `blur(${(24.0 * S).toFixed(1)}px)`;
    bctx.drawImage(lcv, 0, 0, bw, bh);
    bctx.restore();

    // Tier 2: Wide Atmospheric Halation
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.68;
    ctx.drawImage(bcv, 0, 0, W, H);
    ctx.globalAlpha = 0.34;
    ctx.filter = `blur(${(18.0 * S).toFixed(1)}px)`;
    ctx.drawImage(bcv, 0, 0, W, H);
    ctx.restore();

    // Tier 1: Tight Core Glow
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.86;
    ctx.filter = `blur(${(14.0 * S).toFixed(1)}px)`;
    ctx.drawImage(lcv, 0, 0, W, H);
    ctx.restore();

    // Crisp pure #FFFFFF luminance core on top
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
    ctx.drawImage(lcv, 0, 0, W, H);
    ctx.restore();

    // Gentle intro black fade-in
    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFadeIn = introWin
        ? Math.min(0.45, cfg.fade.fadeInSec * 0.35)
        : Math.min(1.6, cfg.fade.fadeInSec);
      if (t < effFadeIn) {
        const aBlack = 1.0 - edSmoothstep(0.0, effFadeIn, t);
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${aBlack.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }

    return {
      activePhaseLabel: `${activePhase} • Ethereal Glow`,
      activeWord,
    };
  },
  dispose(runtimeCache) {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('ethereal:')) runtimeCache.delete(k);
    }
  },
};
