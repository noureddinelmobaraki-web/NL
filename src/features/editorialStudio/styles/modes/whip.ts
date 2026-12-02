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
  edCubicBezier,
  edLerp,
  edMeasureWordWidth,
  edSmoothstep,
  edStyleHash01,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

interface WhipWordSprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  rawW: number;
  capH: number;
  fs: number;
  disp: string;
}

interface WhipPlacedWord {
  text: string;
  start: number;
  end: number;
  char_colors: Array<string | null> | null;
  isRtl: boolean;
  persona: number;
  cx: number;
  cy: number;
  capH: number;
  seed: number;
}

interface WhipBlock {
  cueIdx: number;
  kind: 'hook' | 'ribbon' | 'stack2' | 'stack3';
  persona: number;
  isRtl: boolean;
  start: number;
  end: number;
  whipInDur: number;
  whipOutDur: number;
  dirIn: { vx: number; vy: number };
  dirOut: { vx: number; vy: number };
  blockTiltRad: number;
  driftDirX: number;
  driftDirY: number;
  prevEnd: number;
  words: WhipPlacedWord[];
}

interface WhipLayout {
  key: string;
  blocks: WhipBlock[];
}

function getMeasureCtx(runtimeCache: Map<string, unknown>): CanvasRenderingContext2D {
  const cv = getOrCreateCanvas(runtimeCache, 'whip:measureCv', 64, 64);
  return cv.getContext('2d')!;
}

function whipFont(persona: number, isRtl: boolean, fontSize: number): string {
  if (isRtl) return `400 ${fontSize.toFixed(2)}px "EdArefRuqaa", "Aref Ruqaa", "Amiri", serif`;
  return persona === 1
    ? `400 ${fontSize.toFixed(2)}px "EdWaitingSunrise", "Waiting for the Sunrise", cursive`
    : `400 ${fontSize.toFixed(2)}px "EdReenieBeanie", "Reenie Beanie", cursive`;
}

function whipFormatToken(rawTok: string, persona: number, isRtl: boolean, seed: number): string {
  const s = String(rawTok || '').trim();
  if (!s || isRtl) return s;
  if (persona === 1) {
    const low = s.toLowerCase();
    return low.replace(/\bi(?=$|['’a-z]?)/g, (m, off: number, str: string) => {
      const prev = off > 0 ? str[off - 1] : '';
      const next = off + 1 < str.length ? str[off + 1] : '';
      if (!prev && (!next || next === "'" || next === '’')) return 'I';
      return m;
    });
  }
  const exprCaps = new Set(['A', 'B', 'D', 'E', 'H', 'N', 'R', 'Y']);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const up = ch.toUpperCase();
    if (/[A-Za-z]/.test(ch)) {
      const h = edStyleHash01(seed * 977 + i * 131 + 19);
      if (i === 0 && h < 0.72) out += up;
      else if (exprCaps.has(up) && h < 0.64) out += up;
      else if (h > 0.88) out += up;
      else out += ch.toLowerCase();
    } else {
      out += ch;
    }
  }
  return out;
}

function getWhipWordSprite(
  rawText: string,
  persona: number,
  isRtl: boolean,
  capH: number,
  charColors: Array<string | null> | null,
  seed: number,
  runtimeCache: Map<string, unknown>
): WhipWordSprite {
  let cache = runtimeCache.get('whip:wordCache') as Map<string, WhipWordSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('whip:wordCache', cache);
  }

  const disp = whipFormatToken(rawText, persona, isRtl, seed);
  const normCc = sanitizeCharColors(charColors, disp.length, '');
  const ccKey = normCc ? normCc.map((c) => c || '').join(',') : '';
  const key = `${disp}|${persona}|${isRtl ? 1 : 0}|${Math.round(capH * 2)}|${ccKey}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const fs = capH * (isRtl ? 1.32 : persona === 1 ? 1.48 : 1.72);
  const mctx = getMeasureCtx(runtimeCache);
  mctx.font = whipFont(persona, isRtl, fs);
  const rawW = Math.max(
    10,
    isRtl ? edMeasureWordWidth(mctx, disp, true, 0) : mctx.measureText(disp).width * 1.06
  );
  const padX = Math.ceil(fs * 0.34);
  const padY = Math.ceil(fs * 0.44);
  const cw = Math.max(20, Math.ceil(rawW + padX * 2));
  const ch = Math.max(20, Math.ceil(fs * 1.45 + padY * 2));

  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const cctx = cv.getContext('2d')!;
  cctx.font = whipFont(persona, isRtl, fs);
  cctx.textBaseline = 'middle';

  const strokeBoost = fs * (persona === 1 ? 0.016 : 0.028);
  cctx.lineJoin = 'round';
  cctx.lineCap = 'round';

  if (isRtl) {
    const rot = ((edStyleHash01(seed * 313 + 7) * 2 - 1) * 3.2 * Math.PI) / 180.0;
    const jy = (edStyleHash01(seed * 571 + 23) * 2 - 1) * (capH * 0.035);
    cctx.save();
    cctx.translate(cw * 0.5, ch * 0.52 + jy);
    cctx.rotate(rot);
    cctx.textAlign = 'center';
    cctx.direction = 'rtl';
    if (normCc && normCc.some(Boolean)) {
      const eff = normCc.map((c) => c || '#FFFFFF');
      const cum = computeCharXBounds(cctx, disp, true, rawW);
      const grad = cctx.createLinearGradient(rawW * 0.5, 0, -rawW * 0.5, 0);
      for (let i = 0; i < disp.length; i++) {
        grad.addColorStop(edClamp(cum[i] / rawW, 0, 1), eff[i]);
        grad.addColorStop(edClamp(cum[i + 1] / rawW, 0, 1), eff[i]);
      }
      cctx.fillStyle = grad;
      cctx.strokeStyle = grad;
    } else {
      cctx.fillStyle = '#FFFFFF';
      cctx.strokeStyle = '#FFFFFF';
    }
    if (strokeBoost > 0.4) {
      cctx.lineWidth = strokeBoost;
      cctx.strokeText(disp, 0, 0);
    }
    cctx.fillText(disp, 0, 0);
    cctx.restore();
  } else {
    const chars = [...disp];
    const advances = chars.map((chStr, idx) => {
      const kernJit = 1.0 + (edStyleHash01(seed * 613 + idx * 97 + 5) * 2 - 1) * 0.06;
      return Math.max(2, cctx.measureText(chStr).width * kernJit);
    });
    const totAdv = advances.reduce((a, b) => a + b, 0);
    let xCur = cw * 0.5 - totAdv * 0.5;
    for (let i = 0; i < chars.length; i++) {
      const hAng = edStyleHash01(seed * 733 + i * 179 + 13);
      const hY = edStyleHash01(seed * 829 + i * 211 + 29);
      const hSc = edStyleHash01(seed * 919 + i * 251 + 43);
      const deg = -5.5 + hAng * 14.0;
      const jy = (hY * 2 - 1) * (capH * 0.042);
      const scX = 0.94 + hSc * 0.13;
      const scY = 0.95 + edStyleHash01(seed * 401 + i * 157 + 71) * 0.12;
      const col = normCc && normCc[i] ? normCc[i]! : '#FFFFFF';
      cctx.save();
      cctx.translate(xCur + advances[i] * 0.5, ch * 0.52 + jy);
      cctx.rotate((deg * Math.PI) / 180.0);
      cctx.scale(scX, scY);
      cctx.textAlign = 'center';
      cctx.fillStyle = col;
      if (strokeBoost > 0.4) {
        cctx.strokeStyle = col;
        cctx.lineWidth = strokeBoost * (0.82 + hSc * 0.36);
        cctx.strokeText(chars[i], 0, 0);
      }
      cctx.fillText(chars[i], 0, 0);
      cctx.restore();
      xCur += advances[i];
    }
  }

  // Organic dry-marker micro-tooth on terminals
  cctx.save();
  cctx.globalCompositeOperation = 'destination-out';
  const nNicks = Math.max(12, Math.round(cw * 0.07));
  for (let k = 0; k < nNicks; k++) {
    const rx = edStyleHash01(seed * 1201 + k * 73 + 3) * cw;
    const ry = edStyleHash01(seed * 1201 + k * 73 + 19) * ch;
    const rw = 0.7 + edStyleHash01(seed * 1201 + k * 73 + 41) * 1.4;
    const rh = 0.7 + edStyleHash01(seed * 1201 + k * 73 + 59) * 1.8;
    cctx.fillStyle = 'rgba(0,0,0,0.16)';
    cctx.fillRect(rx, ry, rw, rh);
  }
  cctx.restore();

  const entry: WhipWordSprite = { cv, w: cw, h: ch, rawW, capH, fs, disp };
  cache.set(key, entry);
  if (cache.size > 420) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

function computeWhipLayout(
  W: number,
  H: number,
  lines: TimedLine[],
  runtimeCache: Map<string, unknown>
): WhipLayout {
  const colorSig = lines
    .map((c) => (c.words || []).map((w) => (w.char_colors || []).join(',')).join(';'))
    .join('|');
  const key = `whip|${W}x${H}|${lines
    .map((c) => `${c.line_id}:${c.mode}:${c.start}:${c.end}:${c.text}`)
    .join('|')}|${colorSig}`;
  const prev = runtimeCache.get('whip:layout') as WhipLayout | undefined;
  if (prev && prev.key === key) return prev;

  const mctx = getMeasureCtx(runtimeCache);
  const blocks: WhipBlock[] = [];
  const whipDirs = [
    { vx: 1.0, vy: 0.0 },
    { vx: -1.0, vy: 0.08 },
    { vx: 0.0, vy: 1.0 },
    { vx: 0.92, vy: -0.34 },
    { vx: -1.0, vy: 0.0 },
    { vx: 0.0, vy: -1.0 },
    { vx: -0.9, vy: 0.36 },
  ];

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

    const sectionIdx = Math.floor(ci / 4);
    const persona = sectionIdx % 2 === 1 && cue.mode !== 'interrupt' && wc >= 3 ? 1 : 0;

    let hasRepeat = false;
    for (let wi = 1; wi < wc; wi++) {
      if (
        String(rawWords[wi].text ?? rawWords[wi].word ?? '').toLowerCase() ===
        String(rawWords[wi - 1].text ?? rawWords[wi - 1].word ?? '').toLowerCase()
      ) {
        hasRepeat = true;
        break;
      }
    }
    const isHook = wc === 1 || (cue.mode === 'interrupt' && wc <= 2);
    const isRibbon = !isHook && (hasRepeat || (wc >= 6 && ci % 6 === 4));

    const prevCue = ci > 0 ? lines[ci - 1] : null;
    const nextCue = ci + 1 < lines.length ? lines[ci + 1] : null;
    const gapNext = nextCue ? Math.max(0.0, Number(nextCue.start) - Number(cue.end)) : 1.0;
    const whipInDur = 0.175;
    const whipOutDur = edClamp(gapNext < 0.2 ? 0.165 : 0.185, 0.14, 0.21);
    const dirIn = whipDirs[ci % whipDirs.length];
    const dirOut = nextCue ? whipDirs[(ci + 1) % whipDirs.length] : dirIn;

    const placedWords: WhipPlacedWord[] = [];
    let kind: 'hook' | 'ribbon' | 'stack2' | 'stack3' = 'stack2';
    let blockTiltRad = 0.0;

    if (isHook) {
      kind = 'hook';
      let capH = (wc === 1 ? 0.28 : 0.2) * H;
      const fsRatio = isRtl ? 1.32 : persona === 1 ? 1.48 : 1.72;
      mctx.font = whipFont(persona, isRtl, capH * fsRatio);
      const spW = capH * fsRatio * 0.26;
      const ws = rawWords.map((w, idx) => {
        const wTxt = String(w.text ?? w.word ?? '');
        const d = whipFormatToken(wTxt, persona, isRtl, ci * 131 + idx * 37 + 11);
        return Math.max(
          12,
          (isRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width) * 1.06
        );
      });
      let totW = ws.reduce((a, b) => a + b, 0) + spW * Math.max(0, wc - 1);
      if (totW > 0.76 * W) {
        const sc = (0.76 * W) / totW;
        capH *= sc;
        totW *= sc;
        for (let i = 0; i < ws.length; i++) ws[i] *= sc;
      }
      const spScaled = capH * fsRatio * 0.26;
      const mapped = rawWords.map((w, i) => ({ w, ww: ws[i], i }));
      const order = isRtl ? [...mapped].reverse() : mapped;
      let xCur = W * 0.5 - totW * 0.5;
      for (const it of order) {
        const wTxt = String(it.w.text ?? it.w.word ?? '');
        placedWords.push({
          text: wTxt,
          start: Number(it.w.start ?? cue.start),
          end: Number(it.w.end ?? cue.end),
          char_colors: it.w.char_colors || null,
          isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
          persona,
          cx: xCur + it.ww * 0.5,
          cy: H * 0.5,
          capH,
          seed: ci * 131 + it.i * 37 + 11,
        });
        xCur += it.ww + spScaled;
      }
    } else if (isRibbon) {
      kind = 'ribbon';
      const capH = 0.152 * H;
      const fsRatio = isRtl ? 1.32 : persona === 1 ? 1.48 : 1.72;
      const fs = capH * fsRatio;
      mctx.font = whipFont(persona, isRtl, fs);
      const spW = fs * 0.3;
      const ws = rawWords.map((w, idx) => {
        const wTxt = String(w.text ?? w.word ?? '');
        const d = whipFormatToken(wTxt, persona, isRtl, ci * 131 + idx * 37 + 11);
        return Math.max(
          12,
          (isRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width) * 1.06
        );
      });
      let xCur = 0;
      for (let i = 0; i < wc; i++) {
        const wTxt = String(rawWords[i].text ?? rawWords[i].word ?? '');
        const cxLocal = isRtl ? -(xCur + ws[i] * 0.5) : xCur + ws[i] * 0.5;
        placedWords.push({
          text: wTxt,
          start: Number(rawWords[i].start ?? cue.start),
          end: Number(rawWords[i].end ?? cue.end),
          char_colors: rawWords[i].char_colors || null,
          isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
          persona,
          cx: cxLocal,
          cy: H * 0.48 + (edStyleHash01(ci * 71 + i * 19) * 2 - 1) * (0.015 * H),
          capH,
          seed: ci * 131 + i * 37 + 11,
        });
        xCur += ws[i] + spW;
      }
    } else {
      const targetLines = wc <= 5 ? 2 : 3;
      kind = targetLines === 2 ? 'stack2' : 'stack3';
      const subLines = splitWordsBalanced(rawWords, targetLines);
      const numL = subLines.length;
      let capH = (numL <= 2 ? 0.132 : 0.105) * H;
      const leadMul = isRtl ? 1.24 : 1.12;
      const fsRatio = isRtl ? 1.32 : persona === 1 ? 1.48 : 1.72;
      const maxAllowedW = (numL <= 2 ? 0.76 : 0.82) * W;
      blockTiltRad =
        ((edStyleHash01(ci * 293 + 17) * 2 - 1) * (numL >= 3 ? 2.4 : 1.6) * Math.PI) / 180.0;

      const measureLines = (cH: number) => {
        const fs = cH * fsRatio;
        const spW = fs * 0.25;
        mctx.font = whipFont(persona, isRtl, fs);
        return subLines.map((sl, li) => {
          const ws = sl.map((w, j) => {
            const wTxt = String(w.text ?? w.word ?? '');
            const wBoost = numL >= 3 && wTxt.length >= 5 && j === sl.length - 1 ? 1.14 : 1.0;
            const d = whipFormatToken(wTxt, persona, isRtl, ci * 131 + (li * 10 + j) * 37 + 11);
            mctx.font = whipFont(persona, isRtl, fs * wBoost);
            return {
              ww: Math.max(
                10,
                (isRtl ? edMeasureWordWidth(mctx, d, true, 0) : mctx.measureText(d).width) * 1.06
              ),
              wBoost,
            };
          });
          const totW = ws.reduce((a, b) => a + b.ww, 0) + spW * Math.max(0, ws.length - 1);
          return { ws, totW, spW };
        });
      };

      let meas = measureLines(capH);
      const widest = Math.max(...meas.map((m) => m.totW), 1);
      if (widest > maxAllowedW) {
        capH *= maxAllowedW / widest;
        meas = measureLines(capH);
      }

      const stepY = capH * leadMul * (persona === 1 ? 1.18 : 1.28);
      const spanH = (numL - 1) * stepY;
      const topCy = H * 0.5 - spanH * 0.5;
      let flatIdx = 0;
      for (let li = 0; li < numL; li++) {
        const sl = subLines[li];
        const lm = meas[li];
        const orgShiftX = (edStyleHash01(ci * 167 + li * 53 + 9) * 2 - 1) * (0.032 * W);
        const cy = topCy + li * stepY;
        const items = sl.map((w, j) => ({
          w,
          ww: lm.ws[j].ww,
          wBoost: lm.ws[j].wBoost,
          idx: flatIdx++,
        }));
        const order = isRtl ? [...items].reverse() : items;
        let xCur = W * 0.5 + orgShiftX - lm.totW * 0.5;
        for (const it of order) {
          const wTxt = String(it.w.text ?? it.w.word ?? '');
          placedWords.push({
            text: wTxt,
            start: Number(it.w.start ?? cue.start),
            end: Number(it.w.end ?? cue.end),
            char_colors: it.w.char_colors || null,
            isRtl: hasArabicText(wTxt) || (isRtl && !/[A-Za-z]/.test(wTxt)),
            persona,
            cx: xCur + it.ww * 0.5,
            cy,
            capH: capH * it.wBoost,
            seed: ci * 131 + it.idx * 37 + 11,
          });
          xCur += it.ww + lm.spW;
        }
      }
    }

    blocks.push({
      cueIdx: ci,
      kind,
      persona,
      isRtl,
      start: Number(cue.start),
      end: Number(cue.end),
      whipInDur,
      whipOutDur,
      dirIn,
      dirOut,
      blockTiltRad,
      driftDirX: edStyleHash01(ci * 431 + 3) * 2 - 1,
      driftDirY: edStyleHash01(ci * 509 + 27) * 2 - 1,
      prevEnd: prevCue ? Number(prevCue.end) : -10,
      words: placedWords,
    });
  }

  const out: WhipLayout = { key, blocks };
  runtimeCache.set('whip:layout', out);
  return out;
}

function drawWhipDirectionalBlurSprite(
  ctx: CanvasRenderingContext2D,
  cvSrc: HTMLCanvasElement,
  cx: number,
  cy: number,
  dw: number,
  dh: number,
  rotRad: number,
  blurVx: number,
  blurVy: number,
  baseAlpha: number
): void {
  if (baseAlpha <= 0.004) return;
  const mag = Math.hypot(blurVx, blurVy);
  if (mag < 2.2) {
    ctx.save();
    ctx.globalAlpha = baseAlpha;
    ctx.translate(cx, cy);
    if (Math.abs(rotRad) > 0.001) ctx.rotate(rotRad);
    ctx.drawImage(cvSrc, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return;
  }
  const taps = Math.min(9, Math.max(5, Math.round(mag / 18)));
  const tapWeight = baseAlpha / taps;
  ctx.save();
  for (let i = 0; i < taps; i++) {
    const u = i / (taps - 1) - 0.5;
    const tx = cx + blurVx * u;
    const ty = cy + blurVy * u;
    ctx.save();
    ctx.globalAlpha = tapWeight * (1.0 - Math.abs(u) * 0.35);
    ctx.translate(tx, ty);
    if (Math.abs(rotRad) > 0.001) ctx.rotate(rotRad);
    ctx.drawImage(cvSrc, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
  }
  ctx.restore();
}

export const whipStylePlugin: StyleRendererPlugin = {
  id: 'whip',
  name: 'Whip-Pan Kinetic',
  arabicLabel: 'تحريك كاميرا خاطف (Whip-Pan)',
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

    // Subtle organic handheld camera float on full-frame background
    const camDx = (Math.sin(t * 1.35) * 2.8 + Math.cos(t * 2.7) * 1.1) * S;
    const camDy = (Math.cos(t * 1.12) * 2.4 + Math.sin(t * 2.3) * 0.9) * S;
    drawStyleFullBackground(ctx, params, 0, 0, W, H, 'whip', camDx, camDy);

    const lcv = getOrCreateCanvas(runtimeCache, 'whip:layerCv', W, H);
    const lctx = lcv.getContext('2d')!;
    lctx.clearRect(0, 0, W, H);

    let activePhase = 'Whip-Pan • Standby';
    let activeWord = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.0, Number(cfg.fade.fadeOutSec) || 2.6) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const lyricOutroGate = inOutro ? 1.0 - edSmoothstep(tOutroStart, tOutroStart + 0.25, t) : 1.0;

    // Opening Title with Fast Whip-Pan Entry + Slow Scale Creep
    const introWin = computeStyleIntroWindow(cfg, lines);
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const isRtl = hasArabicText(introWin.title);
      const sp = getWhipWordSprite(introWin.title, 0, isRtl, 0.22 * H, null, 701, runtimeCache);
      const maxW = 0.8 * W;
      const fitSc = sp.rawW > maxW ? maxW / sp.rawW : 1.0;
      const uIn = edClamp((t - introWin.start) / 0.19, 0, 1);
      const eIn = edCubicBezier(0.16, 1.0, 0.3, 1.0, uIn);
      const uOut = edClamp((t - (introWin.end - 0.18)) / 0.18, 0, 1);
      const eOut = edCubicBezier(0.7, 0.0, 0.84, 0.0, uOut);
      const creep =
        1.0 +
        0.055 * edClamp((t - introWin.start) / Math.max(0.4, introWin.end - introWin.start), 0, 1);
      const panX = (1.0 - eIn) * (W * 0.78) - eOut * (W * 0.78);
      const velX = ((1.0 - eIn) * 140.0 + eOut * 140.0) * S;
      const alpha = edSmoothstep(0.0, 0.25, uIn) * (1.0 - edSmoothstep(0.55, 1.0, uOut));
      drawWhipDirectionalBlurSprite(
        lctx,
        sp.cv,
        W * 0.5 + panX,
        H * 0.5,
        sp.w * fitSc * creep,
        sp.h * fitSc * creep,
        -0.025,
        velX,
        0,
        alpha
      );
      activePhase = 'Whip-Pan Opening Title';
      activeWord = introWin.title;
    }

    // Phrases on 2.5D Virtual Camera Rig with Whip-Pan + Directional Shutter Blur
    const layout = computeWhipLayout(W, H, lines, runtimeCache);
    if (lyricOutroGate > 0.004) {
      for (const blk of layout.blocks) {
        const tStart = blk.start - blk.whipInDur * 0.35;
        const tEnd = blk.end + blk.whipOutDur;
        if (t < tStart || t > tEnd) continue;

        const uIn = edClamp((t - tStart) / blk.whipInDur, 0, 1);
        const eIn = edCubicBezier(0.16, 1.0, 0.3, 1.0, uIn);
        const uOut = t > blk.end ? edClamp((t - blk.end) / blk.whipOutDur, 0, 1) : 0.0;
        const eOut = uOut > 0 ? edCubicBezier(0.7, 0.0, 0.84, 0.0, uOut) : 0.0;

        const ampInX = blk.dirIn.vx * W * 0.82;
        const ampInY = blk.dirIn.vy * H * 0.74;
        const ampOutX = -blk.dirOut.vx * W * 0.82;
        const ampOutY = -blk.dirOut.vy * H * 0.74;

        const holdU = edClamp((t - blk.start) / Math.max(0.25, blk.end - blk.start), 0, 1);
        const slowScale = 1.0 + 0.058 * holdU;
        const driftX = blk.driftDirX * (holdU - 0.5) * 22.0 * S;
        const driftY = blk.driftDirY * (holdU - 0.5) * 14.0 * S;

        const camOffX = (1.0 - eIn) * ampInX + eOut * ampOutX + driftX;
        const camOffY = (1.0 - eIn) * ampInY + eOut * ampOutY + driftY;

        const vIn = (1.0 - eIn) * 4.2 * (uIn < 0.99 ? 1.0 : 0.0);
        const vOut = eOut * 4.4 * (uOut > 0.01 ? 1.0 : 0.0);
        const blurVx = (blk.dirIn.vx * vIn + blk.dirOut.vx * vOut) * 34.0 * S;
        const blurVy = (blk.dirIn.vy * vIn + blk.dirOut.vy * vOut) * 28.0 * S;

        const blkAlpha =
          edSmoothstep(0.0, 0.22, uIn) * (1.0 - edSmoothstep(0.68, 1.0, uOut)) * lyricOutroGate;
        if (blkAlpha <= 0.004) continue;

        if (uOut < 0.5) {
          const pTag = blk.persona === 1 ? 'Persona B • Condensed Cursive' : 'Persona A • Dry-Marker';
          activePhase =
            blk.kind === 'hook'
              ? `Kinetic Hook (${pTag})`
              : blk.kind === 'ribbon'
                ? `Linear Ticker Ribbon (${pTag})`
                : `Camera Whip-Pan (${pTag})`;
        }

        if (blk.kind === 'ribbon' && blk.words.length > 0) {
          let targetLocalX = blk.words[0].cx;
          for (let i = 0; i < blk.words.length; i++) {
            const w = blk.words[i];
            if (t >= w.start) {
              const nxt = blk.words[i + 1];
              if (nxt && t < nxt.start) {
                const uSeg = edClamp((t - w.start) / Math.max(0.04, nxt.start - w.start), 0, 1);
                targetLocalX = edLerp(w.cx, nxt.cx, uSeg);
              } else {
                targetLocalX = w.cx;
              }
            }
          }
          const ribShiftX = W * 0.5 - targetLocalX + camOffX * 0.45;
          for (const w of blk.words) {
            if (t < w.start - 0.14) continue;
            const uPop = edClamp((t - (w.start - 0.06)) / 0.12, 0, 1);
            const ePop = edCubicBezier(0.16, 1.0, 0.3, 1.0, uPop);
            const sp = getWhipWordSprite(
              w.text,
              w.persona,
              w.isRtl,
              w.capH,
              w.char_colors,
              w.seed,
              runtimeCache
            );
            const sc = (0.84 + 0.16 * ePop) * slowScale;
            const wx = w.cx + ribShiftX;
            const wy = w.cy + camOffY * 0.35;
            if (wx < -sp.w || wx > W + sp.w) continue;
            if (t >= w.start && t <= w.end + 0.05) activeWord = sp.disp;
            drawWhipDirectionalBlurSprite(
              lctx,
              sp.cv,
              wx,
              wy,
              sp.w * sc,
              sp.h * sc,
              0,
              blurVx + (1 - ePop) * 32 * S,
              blurVy,
              blkAlpha * ePop
            );
          }
        } else {
          lctx.save();
          lctx.translate(W * 0.5 + camOffX, H * 0.5 + camOffY);
          lctx.rotate(blk.blockTiltRad);
          lctx.scale(slowScale, slowScale);
          lctx.translate(-W * 0.5, -H * 0.5);

          for (const w of blk.words) {
            if (t < w.start - 0.04) continue;
            const uPop = edClamp((t - w.start) / 0.11, 0, 1);
            const ePop = 1.0 - Math.pow(1.0 - uPop, 3.0);
            const popScale = blk.kind === 'hook' ? 0.76 + 0.24 * ePop : 0.88 + 0.12 * ePop;
            const popKickY = (1.0 - ePop) * 14.0 * S;
            const sp = getWhipWordSprite(
              w.text,
              w.persona,
              w.isRtl,
              w.capH,
              w.char_colors,
              w.seed,
              runtimeCache
            );
            if (t >= w.start && t <= w.end + 0.05) activeWord = sp.disp;
            const wVx = blurVx + (1.0 - ePop) * blk.dirIn.vx * 24.0 * S;
            const wVy = blurVy + (1.0 - ePop) * 18.0 * S;
            drawWhipDirectionalBlurSprite(
              lctx,
              sp.cv,
              w.cx,
              w.cy + popKickY,
              sp.w * popScale,
              sp.h * popScale,
              0,
              wVx,
              wVy,
              blkAlpha * Math.max(0.22, ePop)
            );
          }
          lctx.restore();
        }
      }
    }

    // Closing Signature
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const blackout = edSmoothstep(0.52, 1.0, uOut) * 0.88;
      if (blackout > 0.002) {
        ctx.fillStyle = `rgba(0,0,0,${blackout.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const sp = getWhipWordSprite(
        sigText,
        0,
        hasArabicText(sigText),
        0.18 * H,
        null,
        907,
        runtimeCache
      );
      const fitSc = sp.rawW > 0.72 * W ? (0.72 * W) / sp.rawW : 1.0;
      const uIn = edClamp(uOut / 0.2, 0, 1);
      const eIn = edCubicBezier(0.16, 1.0, 0.3, 1.0, uIn);
      const sigOut = 1.0 - edSmoothstep(0.72, 0.98, uOut);
      const panX = (1.0 - eIn) * W * 0.65;
      const sc = fitSc * (1.0 + 0.06 * uOut);
      drawWhipDirectionalBlurSprite(
        lctx,
        sp.cv,
        W * 0.5 + panX,
        H * 0.5,
        sp.w * sc,
        sp.h * sc,
        -0.02,
        (1.0 - eIn) * 95.0 * S,
        0,
        eIn * sigOut
      );
      activePhase = `Outro Signature (${Math.round(uOut * 100)}%)`;
      activeWord = sigText;
    }

    // Optical Composite: diffused shadow -> soft outer halation -> crisp core
    const hw = Math.max(64, Math.round(W * 0.5));
    const hh = Math.max(36, Math.round(H * 0.5));
    const scv = getOrCreateCanvas(runtimeCache, 'whip:shadowCv', hw, hh);
    const sctx = scv.getContext('2d')!;
    sctx.clearRect(0, 0, hw, hh);
    sctx.save();
    sctx.filter = `blur(${(11.0 * S).toFixed(1)}px)`;
    sctx.drawImage(lcv, 0, 2 * S, hw, hh);
    sctx.globalCompositeOperation = 'source-in';
    sctx.filter = 'none';
    sctx.fillStyle = '#000000';
    sctx.fillRect(0, 0, hw, hh);
    sctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.drawImage(scv, 0, 0, W, H);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.3;
    ctx.filter = `blur(${(16.0 * S).toFixed(1)}px)`;
    ctx.drawImage(lcv, 0, 0, W, H);
    ctx.restore();

    ctx.save();
    ctx.filter = `blur(${(0.65 * S).toFixed(2)}px)`;
    ctx.drawImage(lcv, 0, 0, W, H);
    ctx.restore();

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.42, cfg.fade.fadeInSec * 0.32)
        : Math.min(1.2, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return {
      activePhaseLabel: `${activePhase} • Dual Hand-Lettered Whip-Pan`,
      activeWord,
    };
  },
  dispose(runtimeCache) {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('whip:')) runtimeCache.delete(k);
    }
  },
};
