import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
} from '../../types/editorial.types';
import { hasArabicText, sanitizeCharColors } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edLerp,
  edMeasureWordWidth,
  edStyleHash01,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

const CRAYON_PALETTE = ['#D8CA7C', '#CA8B64', '#8CAEC4', '#9B9689'];

type CrayonFam = 'chunky' | 'casual' | 'hatched' | 'brush' | 'title';
type CrayonComp = 'chunky' | 'casual' | 'hatched' | 'polar' | 'extrude' | 'banner' | 'brush_hook';

interface CrayonWordSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  rawW: number;
  capH: number;
  fs: number;
  disp: string;
  colorHex: string;
}

interface CrayonPlacedWord {
  text: string;
  start: number;
  end: number;
  char_colors: Array<string | null> | null;
  isRtl: boolean;
  styleFam: CrayonFam;
  outlinedHatch: boolean;
  colorHex: string;
  extrudeHex: string;
  cx: number;
  cy: number;
  capH: number;
  polarR?: number;
  polarTheta?: number;
  polarDir?: number;
  blockSlant?: number;
  revealMode?: 'wipe' | 'pop';
  seed: number;
}

interface CrayonBlock {
  cueIdx: number;
  compType: CrayonComp;
  styleFam: CrayonFam;
  start: number;
  end: number;
  words: CrayonPlacedWord[];
}

interface CrayonLayout {
  key: string;
  blocks: CrayonBlock[];
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'crayon:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function crayonFont(styleFam: CrayonFam, isRtl: boolean, fontSize: number): string {
  if (isRtl) {
    if (styleFam === 'casual') {
      return `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", "Amiri", serif`;
    }
    return `800 ${fontSize.toFixed(2)}px "EdArabicHeavy", "Cairo", "Noto Naskh Arabic", sans-serif`;
  }
  if (styleFam === 'title') {
    return `400 ${fontSize.toFixed(2)}px "EdBebasNeue", "Bebas Neue", Impact, sans-serif`;
  }
  if (styleFam === 'casual') {
    return `700 ${fontSize.toFixed(2)}px "EdComicBold", "Comic Neue", "Patrick Hand", cursive`;
  }
  if (styleFam === 'hatched') {
    return `700 ${fontSize.toFixed(2)}px "EdNotoSerifBold", "Playfair Display", Georgia, serif`;
  }
  if (styleFam === 'brush') {
    return `400 ${fontSize.toFixed(2)}px "EdRoadRage", "Road Rage", cursive`;
  }
  return `700 ${fontSize.toFixed(2)}px "EdQuicksandBold", "Quicksand", sans-serif`;
}

function applyDryCrayonTooth(
  cctx: CanvasRenderingContext2D,
  cw: number,
  ch: number,
  seed: number,
  boilVariant: number
): void {
  const gw = Math.max(40, Math.min(260, Math.round(cw * 0.62)));
  const gh = Math.max(24, Math.min(120, Math.round(ch * 0.62)));
  const gCv = document.createElement('canvas');
  gCv.width = gw;
  gCv.height = gh;
  const gctx = gCv.getContext('2d')!;
  const img = gctx.createImageData(gw, gh);
  const d = img.data;
  const sd = seed * 31 + boilVariant * 997;

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const nFine = edStyleHash01(x * 374761 + y * 668265 + sd * 144269);
      const bx = Math.floor(x / 2.6);
      const by = Math.floor(y / 2.2);
      const nMed = edStyleHash01(bx * 224682 + by * 326648 + sd * 7919);
      const tooth = nFine * 0.58 + nMed * 0.42;
      const keep = tooth < 0.24 ? 0.12 : tooth < 0.4 ? 0.62 : 1.0;
      const o = (y * gw + x) * 4;
      d[o] = 255;
      d[o + 1] = 255;
      d[o + 2] = 255;
      d[o + 3] = Math.round(keep * 255);
    }
  }
  gctx.putImageData(img, 0, 0);

  cctx.save();
  cctx.globalCompositeOperation = 'destination-in';
  cctx.imageSmoothingEnabled = false;
  cctx.drawImage(gCv, 0, 0, cw, ch);
  cctx.restore();
}

function getCrayonWordSprite(
  rawText: string,
  styleFam: CrayonFam,
  isOutlinedHatch: boolean,
  isRtl: boolean,
  capH: number,
  colorHex: string,
  charColors: Array<string | null> | null,
  seed: number,
  boilVar: number,
  runtimeCache: Map<string, unknown>
): CrayonWordSprite {
  let cache = runtimeCache.get('crayon:wordCache') as Map<string, CrayonWordSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('crayon:wordCache', cache);
  }

  const bv = (boilVar | 0) % 3;
  const forceCaps =
    !isRtl &&
    (styleFam === 'chunky' || styleFam === 'title' || styleFam === 'brush' || styleFam === 'hatched');
  const disp = forceCaps
    ? String(rawText || '').trim().toUpperCase()
    : String(rawText || '').trim();
  const normCc = sanitizeCharColors(charColors, disp.length, '');
  const ccKey = normCc ? normCc.map((c) => c || '').join(',') : '';
  const key = `${disp}|${styleFam}|${isOutlinedHatch ? 1 : 0}|${isRtl ? 1 : 0}|${Math.round(
    capH
  )}|${colorHex}|${ccKey}|${seed}|${bv}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const fsMul = isRtl ? 1.26 : styleFam === 'brush' ? 1.48 : styleFam === 'title' ? 1.38 : 1.24;
  const fs = capH * fsMul;
  const lsPx =
    !isRtl && styleFam === 'title'
      ? fs * 0.22
      : !isRtl && styleFam === 'chunky'
        ? fs * 0.03
        : 0;
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = crayonFont(styleFam, isRtl, fs);
  const rawW = Math.max(10, edMeasureWordWidth(mctx, disp, isRtl, lsPx));
  const padX = Math.ceil(fs * 0.28);
  const padY = Math.ceil(fs * 0.36);
  const cw = Math.max(20, Math.ceil(rawW + padX * 2));
  const ch = Math.max(20, Math.ceil(fs * 1.38 + padY * 2));

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = crayonFont(styleFam, isRtl, fs);
  cctx.textBaseline = 'middle';
  cctx.lineJoin = 'round';
  cctx.lineCap = 'round';

  const drawGlyphs = (ctx2: CanvasRenderingContext2D, strokeOnly: boolean) => {
    if (isRtl) {
      ctx2.save();
      ctx2.translate(cw * 0.5, ch * 0.52);
      ctx2.direction = 'rtl';
      ctx2.textAlign = 'center';
      if (strokeOnly) {
        ctx2.strokeStyle = colorHex;
        ctx2.lineWidth = Math.max(2.2, fs * 0.048);
        ctx2.strokeText(disp, 0, 0);
      } else {
        ctx2.fillStyle = colorHex;
        ctx2.fillText(disp, 0, 0);
      }
      ctx2.restore();
    } else {
      const chars = [...disp];
      const advs = chars.map((c) => Math.max(2, ctx2.measureText(c).width));
      const tot = advs.reduce((a, b) => a + b, 0) + lsPx * Math.max(0, chars.length - 1);
      let xCur = cw * 0.5 - tot * 0.5;
      for (let i = 0; i < chars.length; i++) {
        const bSeed = seed * 463 + i * 137 + bv * 59;
        const jy =
          (edStyleHash01(bSeed + 7) * 2 - 1) * (capH * (styleFam === 'chunky' ? 0.055 : 0.035));
        const rot =
          ((edStyleHash01(bSeed + 23) * 2 - 1) * (styleFam === 'title' ? 5.0 : 3.2) * Math.PI) /
          180.0;
        const col = normCc && normCc[i] ? normCc[i]! : colorHex;
        ctx2.save();
        ctx2.translate(xCur + advs[i] * 0.5, ch * 0.52 + jy);
        ctx2.rotate(rot);
        ctx2.textAlign = 'center';
        if (strokeOnly) {
          ctx2.strokeStyle = col;
          ctx2.lineWidth = Math.max(2.2, fs * 0.046);
          ctx2.strokeText(chars[i], 0, 0);
        } else {
          ctx2.fillStyle = col;
          ctx2.fillText(chars[i], 0, 0);
          if (styleFam === 'chunky') {
            ctx2.strokeStyle = col;
            ctx2.lineWidth = Math.max(1.5, fs * 0.055);
            ctx2.strokeText(chars[i], 0, 0);
          }
        }
        ctx2.restore();
        xCur += advs[i] + lsPx;
      }
    }
  };

  if (styleFam === 'hatched' && isOutlinedHatch) {
    const maskCv = document.createElement('canvas');
    maskCv.width = cw;
    maskCv.height = ch;
    const mkCtx = maskCv.getContext('2d')!;
    mkCtx.font = cctx.font;
    mkCtx.textBaseline = 'middle';
    drawGlyphs(mkCtx, false);

    cctx.save();
    cctx.strokeStyle = colorHex;
    cctx.lineWidth = Math.max(1.6, fs * 0.028);
    const step = Math.max(5.5, fs * 0.115);
    cctx.beginPath();
    for (let x = -ch; x < cw + ch; x += step) {
      cctx.moveTo(x, ch);
      cctx.lineTo(x + ch * 0.78, 0);
    }
    cctx.stroke();
    cctx.globalCompositeOperation = 'destination-in';
    cctx.drawImage(maskCv, 0, 0);
    cctx.restore();
    drawGlyphs(cctx, true);
  } else {
    drawGlyphs(cctx, false);
  }

  applyDryCrayonTooth(cctx, cw, ch, seed, bv);

  const entry: CrayonWordSprite = { cv, w: cw, h: ch, rawW, capH, fs, disp, colorHex };
  cache.set(key, entry);
  if (cache.size > 520) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function ensureCrayonPaperGrain(
  W: number,
  H: number,
  runtimeCache: Map<string, unknown>
): HTMLCanvasElement {
  const cached = runtimeCache.get('crayon:grainCv') as HTMLCanvasElement | undefined;
  if (cached && cached.width === W && cached.height === H) return cached;
  const gw = Math.max(160, Math.round(W * 0.35));
  const gh = Math.max(90, Math.round(H * 0.35));
  const small = document.createElement('canvas');
  small.width = gw;
  small.height = gh;
  const sctx = small.getContext('2d')!;
  const id = sctx.createImageData(gw, gh);
  const d = id.data;
  for (let i = 0; i < gw * gh; i++) {
    const r = edStyleHash01(i * 196613 + 47);
    const v = r > 0.55 ? 235 : 8;
    const a = Math.round(Math.abs(r - 0.5) * 26);
    const o = i * 4;
    d[o] = v;
    d[o + 1] = v;
    d[o + 2] = v - (v > 100 ? 15 : 0);
    d[o + 3] = a;
  }
  sctx.putImageData(id, 0, 0);
  const full = document.createElement('canvas');
  full.width = W;
  full.height = H;
  const fctx = full.getContext('2d')!;
  fctx.imageSmoothingEnabled = false;
  fctx.drawImage(small, 0, 0, W, H);
  runtimeCache.set('crayon:grainCv', full);
  return full;
}

function computeCrayonLayout(
  W: number,
  H: number,
  lines: TimedLine[],
  runtimeCache: Map<string, unknown>
): CrayonLayout {
  const colorSig = lines
    .map((c) => (c.words || []).map((w) => (w.char_colors || []).join(',')).join(';'))
    .join('|');
  const key = `cray|${W}x${H}|${lines
    .map((c) => `${c.line_id}:${c.mode}:${c.start}:${c.end}:${c.text}`)
    .join('|')}|${colorSig}`;
  const prev = runtimeCache.get('crayon:layout') as CrayonLayout | undefined;
  if (prev && prev.key === key) return prev;

  const mctx = getMeasureCtx(runtimeCache);
  const blocks: CrayonBlock[] = [];
  const famCycle: CrayonComp[] = ['chunky', 'casual', 'hatched', 'chunky', 'polar', 'extrude', 'banner'];

  for (let ci = 0; ci < lines.length; ci++) {
    const cue = lines[ci];
    const rawWords =
      cue.words && cue.words.length ? cue.words : buildUniformWords(cue.text, cue.start, cue.end);
    if (!rawWords.length) continue;
    const trimmed = String(
      cue.text || rawWords.map((w) => String(w.text ?? w.word ?? '')).join(' ')
    ).trim();
    const isRtl = hasArabicText(trimmed);
    const wc = rawWords.length;

    let compType: CrayonComp = famCycle[ci % famCycle.length];
    if (wc === 1 || cue.mode === 'interrupt') compType = ci % 2 === 0 ? 'extrude' : 'brush_hook';
    if (isRtl && compType === 'polar') compType = 'banner';

    const styleFam: CrayonFam =
      compType === 'casual'
        ? 'casual'
        : compType === 'hatched'
          ? 'hatched'
          : compType === 'brush_hook'
            ? 'brush'
            : 'chunky';

    const placedWords: CrayonPlacedWord[] = [];

    if (compType === 'polar' && wc >= 2) {
      const ringGroups = wc >= 5 ? splitWordsBalanced(rawWords, 2) : [rawWords];
      const radii = ringGroups.length >= 2 ? [0.23 * H, 0.37 * H] : [0.29 * H];
      let flatI = 0;
      for (let ri = 0; ri < ringGroups.length; ri++) {
        const rg = ringGroups[ri];
        const rad = radii[ri];
        const capH = (ri === 0 ? 0.088 : 0.074) * H;
        const spanAng = Math.min(Math.PI * 0.78, Math.max(0.45, rg.length * 0.3));
        for (let j = 0; j < rg.length; j++) {
          const u = rg.length === 1 ? 0.5 : j / (rg.length - 1);
          const baseTheta = -Math.PI * 0.5 + (u - 0.5) * spanAng + (ri === 1 ? Math.PI : 0);
          const col = CRAYON_PALETTE[(ci + flatI) % 4];
          placedWords.push({
            text: String(rg[j].text ?? rg[j].word ?? ''),
            start: Number(rg[j].start ?? cue.start),
            end: Number(rg[j].end ?? cue.end),
            char_colors: rg[j].char_colors || null,
            isRtl: false,
            styleFam: 'chunky',
            outlinedHatch: false,
            colorHex: col,
            extrudeHex: CRAYON_PALETTE[(ci + flatI + 2) % 4],
            cx: W * 0.5,
            cy: H * 0.5,
            capH,
            polarR: rad,
            polarTheta: baseTheta,
            polarDir: ri === 0 ? 1 : -1,
            seed: ci * 149 + flatI * 29 + 5,
          });
          flatI++;
        }
      }
    } else {
      const targetLines = wc <= 2 ? 1 : wc <= 6 ? 2 : 3;
      const subLines = splitWordsBalanced(rawWords, targetLines);
      const numL = subLines.length;
      let baseCapH =
        (compType === 'casual'
          ? 0.082
          : compType === 'brush_hook'
            ? 0.175
            : numL === 1
              ? 0.148
              : 0.112) * H;
      const maxAllowedW = 0.74 * W;

      const measureLines = (cH: number) =>
        subLines.map((sl) => {
          let heroIdx = -1;
          if ((styleFam === 'chunky' || compType === 'extrude') && sl.length >= 2) {
            let bestLen = 0;
            sl.forEach((w, idx) => {
              const ln = String(w.text ?? w.word ?? '').length;
              if (ln >= bestLen) {
                bestLen = ln;
                heroIdx = idx;
              }
            });
          }
          const ws = sl.map((w, j) => {
            const mult = j === heroIdx && sl.length <= 4 ? 1.34 : 1.0;
            const fs = cH * mult * (isRtl ? 1.26 : styleFam === 'brush' ? 1.48 : 1.24);
            mctx.font = crayonFont(styleFam, isRtl, fs);
            const rawStr = String(w.text ?? w.word ?? '').trim();
            const d = !isRtl && styleFam !== 'casual' ? rawStr.toUpperCase() : rawStr;
            const ls = !isRtl && styleFam === 'chunky' ? fs * 0.03 : 0;
            return { ww: Math.max(10, edMeasureWordWidth(mctx, d, isRtl, ls)), mult, fs };
          });
          const spW = cH * 0.34;
          const totW = ws.reduce((a, b) => a + b.ww, 0) + spW * Math.max(0, ws.length - 1);
          return { ws, totW, spW };
        });

      let meas = measureLines(baseCapH);
      const widest = Math.max(...meas.map((m) => m.totW), 1);
      if (widest > maxAllowedW) {
        baseCapH *= maxAllowedW / widest;
        meas = measureLines(baseCapH);
      }

      const stepY = baseCapH * (compType === 'casual' ? 1.45 : 1.42);
      const topCy = H * 0.5 - (numL - 1) * stepY * 0.5;
      const blockSlant =
        compType === 'casual'
          ? ((edStyleHash01(ci * 311 + 9) * 2 - 1) * 9.5 * Math.PI) / 180.0
          : 0.0;

      let flatI = 0;
      for (let li = 0; li < numL; li++) {
        const sl = subLines[li];
        const lm = meas[li];
        const cy = topCy + li * stepY;
        const asymX =
          compType === 'casual' ? (edStyleHash01(ci * 97 + li * 41) * 2 - 1) * 0.06 * W : 0.0;
        const items = sl.map((w, j) => ({
          w,
          ww: lm.ws[j].ww,
          mult: lm.ws[j].mult,
          idx: flatI++,
        }));
        const order = isRtl ? [...items].reverse() : items;
        let xCur = W * 0.5 + asymX - lm.totW * 0.5;
        for (const it of order) {
          const wTxt = String(it.w.text ?? it.w.word ?? '');
          const col = CRAYON_PALETTE[(ci + li + it.idx) % 4];
          const extCol = CRAYON_PALETTE[(ci + li + it.idx + 1) % 4];
          placedWords.push({
            text: wTxt,
            start: Number(it.w.start ?? cue.start),
            end: Number(it.w.end ?? cue.end),
            char_colors: it.w.char_colors || null,
            isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
            styleFam,
            outlinedHatch: styleFam === 'hatched' && it.idx % 2 === 1,
            colorHex: col,
            extrudeHex: extCol,
            cx: xCur + it.ww * 0.5,
            cy,
            capH: baseCapH * it.mult,
            blockSlant,
            revealMode: it.idx % 3 === 1 ? 'wipe' : 'pop',
            seed: ci * 149 + it.idx * 29 + 5,
          });
          xCur += it.ww + lm.spW;
        }
      }
    }

    blocks.push({
      cueIdx: ci,
      compType,
      styleFam,
      start: Number(cue.start),
      end: Number(cue.end),
      words: placedWords,
    });
  }

  const out: CrayonLayout = { key, blocks };
  runtimeCache.set('crayon:layout', out);
  return out;
}

function drawCrayonDashedDiamondBanner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  tStep: number,
  colHex: string,
  S: number
): void {
  ctx.save();
  ctx.strokeStyle = colHex;
  ctx.lineWidth = Math.max(2.0, 3.6 * S);
  ctx.setLineDash([14 * S, 9 * S]);
  ctx.lineDashOffset = -tStep * 36 * S;
  ctx.beginPath();
  const segs = 24;
  const pts = [
    { x: cx, y: cy - halfH },
    { x: cx + halfW, y: cy },
    { x: cx, y: cy + halfH },
    { x: cx - halfW, y: cy },
    { x: cx, y: cy - halfH },
  ];
  for (let e = 0; e < 4; e++) {
    const p0 = pts[e];
    const p1 = pts[e + 1];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const px = edLerp(p0.x, p1.x, u);
      const py = edLerp(p0.y, p1.y, u) + Math.sin(px * 0.018 - tStep * 5.0) * 6.5 * S;
      if (e === 0 && s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export const crayonStylePlugin: StyleRendererPlugin = {
  id: 'crayon',
  name: 'Crayon Cel 10fps',
  arabicLabel: 'رسوم طباشير يدوية 10fps (Crayon)',
  category: 'retro',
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

    // Posterized cel-animation clock (10 fps — Animated on 2s/3s)
    const celStep = Math.floor(Math.max(0, t) * 10.0);
    const tStep = celStep / 10.0;
    const boilVar = celStep % 3;

    // 1. Matte Flat Dry-Media Petrol-Slate (#132027) or Matte-Washed Full-Frame Media
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'crayon');
    const paperCv = ensureCrayonPaperGrain(W, H, runtimeCache);
    ctx.save();
    ctx.globalAlpha = 0.55;
    const gx = ((celStep * 37) % 16) - 8;
    const gy = ((celStep * 23) % 12) - 6;
    ctx.drawImage(paperCv, gx, gy, W + 16, H + 12);
    ctx.restore();

    let activePhase = 'Crayon Cel • Standby';
    let activeWord = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.0, Number(cfg.fade.fadeOutSec) || 2.6) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;

    // 2. Opening Title Card Display
    const introWin = computeStyleIntroWindow(cfg, lines);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const isRtl = hasArabicText(introWin.title);
      const sp = getCrayonWordSprite(
        introWin.title,
        'title',
        false,
        isRtl,
        0.056 * H,
        '#D8CA7C',
        null,
        301,
        boilVar,
        runtimeCache
      );
      const fitSc = sp.rawW > 0.72 * W ? (0.72 * W) / sp.rawW : 1.0;
      const uWipe = edClamp((tStep - introWin.start) / 0.45, 0, 1);
      const jx = (edStyleHash01(celStep * 131 + 11) * 2 - 1) * 2.0 * S;
      const jy = (edStyleHash01(celStep * 197 + 29) * 2 - 1) * 2.0 * S;
      const dw = sp.w * fitSc;
      const dh = sp.h * fitSc;
      ctx.save();
      ctx.beginPath();
      ctx.rect(W * 0.5 - dw * 0.5, H * 0.5 - dh * 0.5 - 10, dw * uWipe, dh + 20);
      ctx.clip();
      ctx.drawImage(sp.cv, W * 0.5 - dw * 0.5 + jx, H * 0.5 - dh * 0.5 + jy, dw, dh);
      ctx.restore();
      activePhase = 'Title Card Display (10fps Boiling Cel)';
      activeWord = sp.disp;
    }

    // 3. Multi-Typographic Cel Blocks
    const layout = computeCrayonLayout(W, H, lines, runtimeCache);
    if (!inOutro) {
      for (const blk of layout.blocks) {
        if (t < blk.start || t > blk.end + 0.04) continue;
        activePhase =
          blk.compType === 'polar'
            ? 'Concentric Polar Rings (10fps Cel)'
            : blk.compType === 'extrude'
              ? '3D Vanishing-Point Extrude (10fps Cel)'
              : blk.compType === 'banner'
                ? 'Sinusoidal Flag-Wave Banner'
                : blk.styleFam === 'hatched'
                  ? 'Cutout Cross-Hatched Serif'
                  : `${blk.styleFam.toUpperCase()} Crayon Cel`;

        if (blk.compType === 'banner') {
          drawCrayonDashedDiamondBanner(
            ctx,
            W * 0.5,
            H * 0.5,
            0.41 * W,
            0.32 * H,
            tStep,
            '#9B9689',
            S
          );
        } else if (blk.compType === 'polar') {
          ctx.save();
          ctx.strokeStyle = 'rgba(155, 150, 137, 0.45)';
          ctx.lineWidth = Math.max(1.5, 2.5 * S);
          ctx.setLineDash([10 * S, 12 * S]);
          ctx.beginPath();
          ctx.arc(W * 0.5, H * 0.5, 0.23 * H, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (const w of blk.words) {
          if (t < w.start) continue;
          const sp = getCrayonWordSprite(
            w.text,
            w.styleFam,
            w.outlinedHatch,
            w.isRtl,
            w.capH,
            w.colorHex,
            w.char_colors,
            w.seed,
            boilVar,
            runtimeCache
          );
          if (t >= w.start && t <= w.end + 0.05) activeWord = sp.disp;

          const bHash = w.seed * 73 + celStep * 151;
          const boilX = (edStyleHash01(bHash + 3) * 2 - 1) * 2.4 * S;
          const boilY = (edStyleHash01(bHash + 17) * 2 - 1) * 2.4 * S;
          const boilRot = ((edStyleHash01(bHash + 43) * 2 - 1) * 1.6 * Math.PI) / 180.0;

          if (blk.compType === 'polar' && w.polarTheta !== undefined && w.polarR !== undefined) {
            const ang = w.polarTheta + (tStep - blk.start) * 0.42 * (w.polarDir ?? 1);
            const px = W * 0.5 + Math.cos(ang) * w.polarR + boilX;
            const py = H * 0.5 + Math.sin(ang) * w.polarR + boilY;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(ang + Math.PI * 0.5 + boilRot);
            ctx.drawImage(sp.cv, -sp.w * 0.5, -sp.h * 0.5, sp.w, sp.h);
            ctx.restore();
          } else if (blk.compType === 'extrude') {
            const uAge = edClamp((tStep - w.start) / Math.max(0.18, w.end - w.start), 0, 1);
            const zScale =
              w === blk.words[blk.words.length - 1] && blk.words.length === 1
                ? edLerp(0.72, 1.38, uAge)
                : edLerp(0.86, 1.06, Math.min(1, (tStep - w.start) / 0.22));
            const extSp = getCrayonWordSprite(
              w.text,
              w.styleFam,
              false,
              w.isRtl,
              w.capH,
              w.extrudeHex,
              null,
              w.seed + 3,
              boilVar,
              runtimeCache
            );
            const vx = (w.cx - W * 0.5) * 0.14;
            const vy = (w.cy - H * 0.5) * 0.14 + 14 * S;
            const steps = 5;
            for (let k = steps; k >= 1; k--) {
              const f = k / steps;
              const ew = extSp.w * zScale * (1 - f * 0.08);
              const eh = extSp.h * zScale * (1 - f * 0.08);
              ctx.drawImage(
                extSp.cv,
                w.cx - vx * f - ew * 0.5 + boilX,
                w.cy + vy * f - eh * 0.5 + boilY,
                ew,
                eh
              );
            }
            const dw = sp.w * zScale;
            const dh = sp.h * zScale;
            ctx.save();
            ctx.translate(w.cx + boilX, w.cy + boilY);
            ctx.rotate(boilRot);
            ctx.drawImage(sp.cv, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else {
            const waveY =
              blk.compType === 'banner' ? Math.sin(w.cx * 0.016 - tStep * 5.0) * 11.0 * S : 0.0;
            const wipeU =
              w.revealMode === 'wipe' ? edClamp((tStep - w.start) / 0.2 + 0.34, 0, 1) : 1.0;
            ctx.save();
            ctx.translate(W * 0.5, H * 0.5);
            if (w.blockSlant) ctx.rotate(w.blockSlant);
            ctx.translate(-W * 0.5, -H * 0.5);
            ctx.translate(w.cx + boilX, w.cy + waveY + boilY);
            ctx.rotate(boilRot);
            if (wipeU < 0.999) {
              ctx.beginPath();
              const rx = w.isRtl ? sp.w * 0.5 - sp.w * wipeU : -sp.w * 0.5;
              ctx.rect(rx, -sp.h * 0.5, sp.w * wipeU, sp.h);
              ctx.clip();
            }
            ctx.drawImage(sp.cv, -sp.w * 0.5, -sp.h * 0.5, sp.w, sp.h);
            ctx.restore();
          }
        }
      }
    }

    // 4. Closing Crayon Signature
    if (inOutro) {
      const uOut = edClamp((tStep - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const sp = getCrayonWordSprite(
        sigText,
        'chunky',
        false,
        hasArabicText(sigText),
        0.11 * H,
        '#D8CA7C',
        null,
        809,
        boilVar,
        runtimeCache
      );
      const fitSc = sp.rawW > 0.72 * W ? (0.72 * W) / sp.rawW : 1.0;
      const dw = sp.w * fitSc;
      const dh = sp.h * fitSc;
      const wipeIn = edClamp(uOut / 0.3 + 0.2, 0, 1);
      if (uOut < 0.86) {
        const jx = (edStyleHash01(celStep * 173 + 5) * 2 - 1) * 2.2 * S;
        const jy = (edStyleHash01(celStep * 229 + 19) * 2 - 1) * 2.2 * S;
        ctx.save();
        ctx.beginPath();
        ctx.rect(W * 0.5 - dw * 0.5, H * 0.5 - dh * 0.5, dw * wipeIn, dh);
        ctx.clip();
        ctx.drawImage(sp.cv, W * 0.5 - dw * 0.5 + jx, H * 0.5 - dh * 0.5 + jy, dw, dh);
        ctx.restore();
        drawCrayonDashedDiamondBanner(
          ctx,
          W * 0.5,
          H * 0.5,
          dw * 0.62 + 34 * S,
          dh * 0.85 + 24 * S,
          tStep,
          '#CA8B64',
          S
        );
      }
      if (uOut > 0.78) {
        const aEnd = edClamp((uOut - 0.78) / 0.22, 0, 1);
        ctx.fillStyle = `rgba(19, 32, 39, ${aEnd.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      activePhase = `Outro Crayon Signature (${Math.round(uOut * 100)}%)`;
      activeWord = sp.disp;
    }

    return {
      activePhaseLabel: `${activePhase} • Matte Dry-Crayon`,
      activeWord,
    };
  },
  dispose(runtimeCache) {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('crayon:')) runtimeCache.delete(k);
    }
  },
};
