import type { TimedLine, WordTiming } from '../types/editorial.types';

export interface ColorPreset {
  hex: string;
  name: string;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number;
  s: number;
  v: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface GraphemeCluster {
  label: string;
  start: number;
  end: number;
  indices: number[];
}

export interface PinnedRhymeColor {
  hex: string;
  label: string;
}

export interface ColorStudioMemory {
  recent: string[];
  pinned: PinnedRhymeColor[];
}

export type ColorToolMode = 'brush' | 'select' | 'erase';
export type ColorScopeMode = 'current' | 'selected' | 'all';

export const ED_BG_PRESETS: ReadonlyArray<ColorPreset> = [
  { hex: '#050507', name: 'أسود فحمي قياسي (#050507)' },
  { hex: '#090B12', name: 'كحلي ليلي عميق' },
  { hex: '#12080C', name: 'عنابي مخملي داكن' },
  { hex: '#07100D', name: 'زمردي ليلي داكن' },
  { hex: '#14110E', name: 'إسبريسو دافئ' },
  { hex: '#14121B', name: 'أرجواني ليلي خافت' },
  { hex: '#1C1C22', name: 'رمادي فولاذي معتم' },
  { hex: '#F4EFE6', name: 'ورق تحريري فاتح' },
];

export const ED_TEXT_PRESETS: ReadonlyArray<ColorPreset> = [
  { hex: '#F2EFE9', name: 'أبيض عاجي دافئ قياسي (#F2EFE9)' },
  { hex: '#E8DFC8', name: 'شامبانيا عاجية' },
  { hex: '#D6B882', name: 'ذهبي تحريري' },
  { hex: '#FFD700', name: 'ذهبي ملوكي' },
  { hex: '#E2E8F0', name: 'أبيض ماسي' },
  { hex: '#38BDF8', name: 'أزرق ثلجي' },
  { hex: '#F87171', name: 'ياقوتي دافئ' },
  { hex: '#121216', name: 'حبر أسود (للخلفيات الفاتحة)' },
];

export const ED_CC_QUICK_SWATCHES: ReadonlyArray<ColorPreset> = [
  { name: 'ذهب ملكي', hex: '#D4AF37' },
  { name: 'عاجي تحريري', hex: '#F2EFE9' },
  { name: 'ذهبي وردي', hex: '#E6A89C' },
  { name: 'قرمزي فاخر', hex: '#EF4444' },
  { name: 'كهرماني دافئ', hex: '#F59E0B' },
  { name: 'زمردي', hex: '#10B981' },
  { name: 'سماوي نيون', hex: '#38BDF8' },
  { name: 'أزرق ملكي', hex: '#60A5FA' },
  { name: 'بنفسجي ملكي', hex: '#A78BFA' },
  { name: 'وردي سينمائي', hex: '#EC4899' },
  { name: 'أبيض نقي', hex: '#FFFFFF' },
  { name: 'أسود أوبسيديان', hex: '#111827' },
];

const ED_CC_MEMORY_LS_KEY = 'ed_cc_color_memory_v1';

export const ED_CC_COMBINING_RX =
  /[\u0300-\u036F\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED\u200D\uFE00-\uFE0F]/;

export const ED_CC_TASHKEEL_STRIP_RX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED\u0640]/;

export const ED_COMBINING_MARK_RX =
  /[\u0300-\u036F\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED]/;

export const ED_AR_NON_LEFT_JOIN = new Set('اأإآدذرزوؤةىءٱٲٳٵٶٷٸ'.split(''));
export const ED_AR_LAM_ALEF_RIGHT = new Set('اأإآٱ'.split(''));

export function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function normalizeHex(v: unknown, fallback: string): string {
  let s = String(v ?? '').trim();
  if (!s) return fallback;
  if (!s.startsWith('#')) s = '#' + s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  return fallback;
}

export function hexToRgb(hex: string): RgbColor {
  const h = normalizeHex(hex, '#050507').slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => clampNum(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return '#' + c(r) + c(g) + c(b);
}

export function rgbaStr(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clampNum(alpha, 0, 1).toFixed(4)})`;
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function hsvToRgb(h: number, s: number, v: number): RgbColor {
  h = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hexToHsv(hex: string): HsvColor {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function rgbToHsl(r: number, g: number, b: number): HslColor {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = 60 * ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function relLuma(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const f = (c: number) => {
    const u = c / 255;
    return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relLuma(hex1);
  const l2 = relLuma(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function isArabicChar(ch: string): boolean {
  if (!ch) return false;
  const o = ch.charCodeAt(0);
  return (o >= 0x0600 && o <= 0x06ff) || (o >= 0x0750 && o <= 0x077f) || (o >= 0x08a0 && o <= 0x08ff);
}

export function isCombiningMark(ch: string): boolean {
  return Boolean(ch && ED_COMBINING_MARK_RX.test(ch));
}

export function hasArabicText(txt: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(String(txt || ''));
}

export function splitGraphemes(txt: string): GraphemeCluster[] {
  const s = String(txt || '');
  const clusters: GraphemeCluster[] = [];
  let i = 0;
  while (i < s.length) {
    const cp = s.codePointAt(i) ?? 0;
    let end = i + (cp > 0xffff ? 2 : 1);
    while (end < s.length && ED_CC_COMBINING_RX.test(s[end])) {
      end++;
    }
    const indices: number[] = [];
    for (let k = i; k < end; k++) indices.push(k);
    clusters.push({ label: s.slice(i, end), start: i, end, indices });
    i = end;
  }
  return clusters;
}

function normArabicChar(ch: string): string {
  if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') return 'ا';
  return ch.toLowerCase();
}

export function buildNormMap(str: string, ignoreTashkeel: boolean): { text: string; spans: Array<[number, number]> } {
  const s = String(str || '');
  const normChars: string[] = [];
  const spans: Array<[number, number]> = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ignoreTashkeel && ED_CC_TASHKEEL_STRIP_RX.test(ch)) {
      if (spans.length) spans[spans.length - 1][1] = i + 1;
      continue;
    }
    normChars.push(ignoreTashkeel ? normArabicChar(ch) : ch.toLowerCase());
    spans.push([i, i + 1]);
  }
  return { text: normChars.join(''), spans };
}

export function sanitizeCharColors(
  rawCc: unknown,
  textLen: number,
  defaultHex = ''
): Array<string | null> | null {
  const n = Math.max(0, textLen | 0);
  if (!n || !Array.isArray(rawCc) || !rawCc.length) return null;
  const defNorm = defaultHex ? normalizeHex(defaultHex, '') : '';
  const out: Array<string | null> = new Array(n).fill(null);
  let hasAny = false;
  for (let i = 0; i < Math.min(n, rawCc.length); i++) {
    const v = rawCc[i];
    if (!v || typeof v !== 'string') continue;
    const nh = normalizeHex(v, '');
    if (!nh) continue;
    if (defNorm && nh === defNorm) continue;
    out[i] = nh;
    hasAny = true;
  }
  return hasAny ? out : null;
}

export function getInterruptCharColors(
  cue: TimedLine | null | undefined,
  dispText: string,
  defaultHex = ''
): Array<string | null> | null {
  if (!cue || !dispText) return null;
  const direct = sanitizeCharColors(cue.char_colors, dispText.length, defaultHex);
  if (direct) return direct;
  const words = cue.words || [];
  if (!words.length || !words.some((w) => w && Array.isArray(w.char_colors) && w.char_colors.some(Boolean))) {
    return null;
  }
  const out: Array<string | null> = new Array(dispText.length).fill(null);
  const dispLow = dispText.toLowerCase();
  let cursor = 0;
  for (const w of words) {
    if (!w) continue;
    const wt = String(w.word || w.text || '').trim();
    if (!wt) continue;
    const pos = dispLow.indexOf(wt.toLowerCase(), cursor);
    if (pos < 0) continue;
    const wcc = sanitizeCharColors(w.char_colors, wt.length, defaultHex);
    if (wcc) {
      for (let ci = 0; ci < wcc.length && pos + ci < out.length; ci++) {
        if (wcc[ci]) out[pos + ci] = wcc[ci];
      }
    }
    cursor = pos + wt.length;
  }
  return out.some(Boolean) ? out : null;
}

/**
 * Computes exact horizontal character x-bounds for a rendered word while
 * preserving Arabic cursive ligatures (ZWJ + Lam-Alef splitting).
 */
export function computeCharXBounds(
  ctx: CanvasRenderingContext2D,
  text: string,
  isRtl: boolean,
  totalW: number
): number[] {
  const n = text.length;
  if (n <= 0) return [0];
  if (n === 1) return [0, Math.max(1, totalW)];

  const raw: number[] = new Array(n + 1).fill(0);
  const baseIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!isCombiningMark(text[i])) baseIndices.push(i);
  }
  const nextBaseMap = new Map<number, number>();
  for (let bi = 0; bi < baseIndices.length; bi++) {
    nextBaseMap.set(baseIndices[bi], bi + 1 < baseIndices.length ? baseIndices[bi + 1] : -1);
  }

  const fullM = ctx.measureText(text).width;
  if (fullM <= 0.5) {
    const nb = Math.max(1, baseIndices.length);
    const step = totalW / nb;
    let acc = 0;
    for (let i = 0; i < n; i++) {
      if (!isCombiningMark(text[i])) acc += step;
      raw[i + 1] = acc;
    }
    raw[n] = totalW;
    return raw;
  }

  const lamAlefPairs: Array<[number, number]> = [];
  const lamSkipMap = new Map<number, number>();
  if (isRtl) {
    for (const idx of baseIndices) {
      if (text[idx] === 'ل') {
        const nxt = nextBaseMap.has(idx) ? (nextBaseMap.get(idx) ?? -1) : -1;
        if (nxt >= 0 && ED_AR_LAM_ALEF_RIGHT.has(text[nxt])) {
          lamAlefPairs.push([idx, nxt]);
          lamSkipMap.set(idx, nxt);
        }
      }
    }
  }

  let lastBaseIdx = -1;
  for (let i = 0; i < n; i++) {
    const ch = text[i];
    if (isCombiningMark(ch)) {
      raw[i + 1] = raw[i];
      continue;
    }
    lastBaseIdx = i;
    if (i === n - 1) {
      raw[i + 1] = fullM;
      continue;
    }
    if (lamSkipMap.has(i)) {
      raw[i + 1] = -1.0;
      continue;
    }
    const pref = text.slice(0, i + 1);
    const nxtIdx = nextBaseMap.has(lastBaseIdx) ? (nextBaseMap.get(lastBaseIdx) ?? -1) : -1;
    let needZwj = false;
    if (isRtl && nxtIdx >= 0) {
      const curBase = text[lastBaseIdx];
      const nxtBase = text[nxtIdx];
      if (isArabicChar(curBase) && isArabicChar(nxtBase) && !ED_AR_NON_LEFT_JOIN.has(curBase)) {
        needZwj = true;
      }
    }
    raw[i + 1] = ctx.measureText(needZwj ? pref + '\u200D' : pref).width;
  }

  for (const [lamI, alefI] of lamAlefPairs) {
    const prevW = raw[lamI];
    const endW = Math.max(prevW, raw[alefI + 1]);
    const midW = prevW + (endW - prevW) * 0.5;
    for (let k = lamI + 1; k <= alefI; k++) raw[k] = midW;
  }

  for (let i = 1; i <= n; i++) {
    if (raw[i] < raw[i - 1]) raw[i] = raw[i - 1];
  }
  raw[n] = Math.max(raw[n], fullM);

  let bi = 0;
  while (bi < baseIndices.length) {
    const idx = baseIndices[bi];
    if (raw[idx + 1] <= raw[idx] + 1e-4) {
      let bj = bi + 1;
      while (bj < baseIndices.length && raw[baseIndices[bj] + 1] <= raw[idx] + 1e-4) bj++;
      const endPos = bj < baseIndices.length ? raw[baseIndices[bj] + 1] : raw[n];
      const startPos = raw[idx];
      const spanCnt = bj < baseIndices.length ? bj - bi + 1 : baseIndices.length - bi;
      if (spanCnt > 0 && endPos > startPos) {
        for (let kOff = 0; kOff < spanCnt; kOff++) {
          const bCur = baseIndices[bi + kOff];
          const bEnd = bi + kOff + 1 < baseIndices.length ? baseIndices[bi + kOff + 1] : n;
          const val = startPos + (endPos - startPos) * ((kOff + 1) / spanCnt);
          for (let f = bCur + 1; f <= bEnd && f <= n; f++) raw[f] = val;
        }
      }
      bi = bj + 1;
    } else {
      bi++;
    }
  }

  const scale = totalW / Math.max(1e-3, raw[n]);
  const out = raw.map((v) => v * scale);
  out[0] = 0;
  out[n] = totalW;
  return out;
}

export function cueHasCustomColors(cue: TimedLine | null | undefined): boolean {
  if (!cue) return false;
  if (Array.isArray(cue.char_colors) && cue.char_colors.some(Boolean)) return true;
  return (cue.words || []).some((w) => w && Array.isArray(w.char_colors) && w.char_colors.some(Boolean));
}

export function cueUniqueColors(cue: TimedLine | null | undefined, maxCount = 3): string[] {
  const seen = new Set<string>();
  if (!cue) return [];
  const addArr = (arr: Array<string | null> | undefined) => {
    if (!Array.isArray(arr)) return;
    for (const c of arr) {
      if (typeof c === 'string' && c.trim()) {
        const nh = normalizeHex(c, '');
        if (nh) {
          seen.add(nh);
          if (seen.size >= maxCount) return;
        }
      }
    }
  };
  for (const w of cue.words || []) {
    addArr(w?.char_colors);
    if (seen.size >= maxCount) break;
  }
  if (seen.size < maxCount) addArr(cue.char_colors);
  return [...seen];
}

export function wordDominantColor(w: WordTiming | null | undefined, defaultHex: string): string {
  if (!w || !Array.isArray(w.char_colors)) return '';
  const defNorm = normalizeHex(defaultHex, '');
  for (const c of w.char_colors) {
    if (c) {
      const nh = normalizeHex(c, '');
      if (nh && nh !== defNorm) return nh;
    }
  }
  return '';
}

function cloneLinesForColorOp(lines: TimedLine[]): TimedLine[] {
  return lines.map((line) => ({
    ...line,
    char_colors: Array.isArray(line.char_colors) ? line.char_colors.slice() : undefined,
    words: (line.words || []).map((w) => ({
      ...w,
      char_colors: Array.isArray(w.char_colors) ? w.char_colors.slice() : undefined,
    })),
  }));
}

function ensureWordColorArr(w: WordTiming): Array<string | null> {
  const txt = String(w.word || w.text || '');
  if (!Array.isArray(w.char_colors) || w.char_colors.length !== txt.length) {
    const prev = Array.isArray(w.char_colors) ? w.char_colors : [];
    const arr: Array<string | null> = new Array(txt.length).fill(null);
    for (let i = 0; i < Math.min(txt.length, prev.length); i++) {
      arr[i] = prev[i] ? normalizeHex(prev[i], '') || null : null;
    }
    w.char_colors = arr;
  }
  return w.char_colors;
}

function cleanWordColorArr(w: WordTiming): void {
  if (!w || !Array.isArray(w.char_colors)) return;
  if (!w.char_colors.some(Boolean)) {
    delete w.char_colors;
  }
}

export function paintClusterInLines(
  lines: TimedLine[],
  lineIdx: number,
  wordIdx: number,
  graphemeIdx: number,
  colorOrNull: string | null
): TimedLine[] {
  const next = cloneLinesForColorOp(lines);
  const cue = next[lineIdx];
  const w = cue?.words?.[wordIdx];
  if (!cue || !w) return lines;
  const txt = String(w.word || w.text || '');
  const clusters = splitGraphemes(txt);
  const cl = clusters[graphemeIdx];
  if (!cl) return lines;
  const arr = ensureWordColorArr(w);
  const normCol = colorOrNull ? normalizeHex(colorOrNull, '') || null : null;
  for (const ci of cl.indices) {
    if (ci >= 0 && ci < arr.length) arr[ci] = normCol;
  }
  if (!normCol) cleanWordColorArr(w);
  delete cue.char_colors;
  return next;
}

export function paintWordInLines(
  lines: TimedLine[],
  lineIdx: number,
  wordIdx: number,
  colorOrNull: string | null
): TimedLine[] {
  const next = cloneLinesForColorOp(lines);
  const cue = next[lineIdx];
  const w = cue?.words?.[wordIdx];
  if (!cue || !w) return lines;
  const txt = String(w.word || w.text || '');
  const normCol = colorOrNull ? normalizeHex(colorOrNull, '') || null : null;
  if (normCol) {
    w.char_colors = new Array(txt.length).fill(normCol);
  } else {
    delete w.char_colors;
  }
  delete cue.char_colors;
  return next;
}

export function paintLinesScope(
  lines: TimedLine[],
  lineIndices: number[],
  colorOrNull: string | null
): TimedLine[] {
  const next = cloneLinesForColorOp(lines);
  const normCol = colorOrNull ? normalizeHex(colorOrNull, '') || null : null;
  for (const li of lineIndices) {
    const cue = next[li];
    if (!cue) continue;
    delete cue.char_colors;
    for (const w of cue.words || []) {
      const txt = String(w.word || w.text || '');
      if (normCol) {
        w.char_colors = new Array(txt.length).fill(normCol);
      } else {
        delete w.char_colors;
      }
    }
  }
  return next;
}

export function paintRhymeWordInScope(
  lines: TimedLine[],
  lineIndices: number[],
  colorOrNull: string | null,
  tailGraphemeCount?: number
): TimedLine[] {
  const next = cloneLinesForColorOp(lines);
  const normCol = colorOrNull ? normalizeHex(colorOrNull, '') || null : null;
  for (const li of lineIndices) {
    const cue = next[li];
    if (!cue || !cue.words.length) continue;
    const lastW = cue.words[cue.words.length - 1];
    const txt = String(lastW.word || lastW.text || '');
    if (tailGraphemeCount && tailGraphemeCount > 0) {
      const clusters = splitGraphemes(txt);
      const startGi = Math.max(0, clusters.length - tailGraphemeCount);
      const arr = ensureWordColorArr(lastW);
      for (let gi = startGi; gi < clusters.length; gi++) {
        for (const ci of clusters[gi].indices) {
          if (ci >= 0 && ci < arr.length) arr[ci] = normCol;
        }
      }
      if (!normCol) cleanWordColorArr(lastW);
    } else if (normCol) {
      lastW.char_colors = new Array(txt.length).fill(normCol);
    } else {
      delete lastW.char_colors;
    }
    delete cue.char_colors;
  }
  return next;
}

export function paintMatchingTextInScope(
  lines: TimedLine[],
  lineIndices: number[],
  query: string,
  colorOrNull: string | null,
  ignoreTashkeel = true
): { lines: TimedLine[]; matchCount: number } {
  const qRaw = String(query || '').trim();
  if (!qRaw) return { lines, matchCount: 0 };
  const qNorm = buildNormMap(qRaw, ignoreTashkeel).text;
  if (!qNorm) return { lines, matchCount: 0 };

  const next = cloneLinesForColorOp(lines);
  const paintCol = colorOrNull ? normalizeHex(colorOrNull, '') || null : null;
  let matchCount = 0;

  for (const li of lineIndices) {
    const cue = next[li];
    if (!cue || !cue.words.length) continue;
    let joined = '';
    const charMap: Array<{ wi: number; ci: number } | null> = [];
    for (let wi = 0; wi < cue.words.length; wi++) {
      if (wi > 0) {
        joined += ' ';
        charMap.push(null);
      }
      const wt = String(cue.words[wi].word || cue.words[wi].text || '');
      for (let ci = 0; ci < wt.length; ci++) {
        joined += wt[ci];
        charMap.push({ wi, ci });
      }
    }

    const normObj = buildNormMap(joined, ignoreTashkeel);
    let pos = 0;
    while (pos <= normObj.text.length - qNorm.length) {
      const hit = normObj.text.indexOf(qNorm, pos);
      if (hit < 0) break;
      const origStart = normObj.spans[hit][0];
      const origEnd = normObj.spans[hit + qNorm.length - 1][1];
      const touched = new Set<WordTiming>();
      for (let k = origStart; k < origEnd; k++) {
        const m = charMap[k];
        if (!m) continue;
        const w = cue.words[m.wi];
        const arr = ensureWordColorArr(w);
        if (m.ci >= 0 && m.ci < arr.length) {
          arr[m.ci] = paintCol;
          touched.add(w);
        }
      }
      if (!paintCol) {
        for (const w of touched) cleanWordColorArr(w);
      }
      delete cue.char_colors;
      matchCount++;
      pos = hit + Math.max(1, qNorm.length);
    }
  }

  return { lines: next, matchCount };
}

export function loadColorStudioMemory(): ColorStudioMemory {
  const fallback: ColorStudioMemory = { recent: [], pinned: [] };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(ED_CC_MEMORY_LS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ColorStudioMemory>;
    const recent = Array.isArray(parsed.recent)
      ? [...new Set(parsed.recent.map((h) => normalizeHex(h, '')).filter(Boolean))].slice(0, 14)
      : [];
    const pinned = Array.isArray(parsed.pinned)
      ? parsed.pinned
          .filter((p): p is PinnedRhymeColor => Boolean(p && typeof p.hex === 'string'))
          .map((p, idx) => ({
            hex: normalizeHex(p.hex, ''),
            label: String(p.label || `قافية ${idx + 1}`).trim().slice(0, 26),
          }))
          .filter((p) => Boolean(p.hex))
          .slice(0, 24)
      : [];
    return { recent, pinned };
  } catch {
    return fallback;
  }
}

export function saveColorStudioMemory(mem: ColorStudioMemory): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(ED_CC_MEMORY_LS_KEY, JSON.stringify(mem));
  } catch {
    // ignore quota errors
  }
}

/**
 * Generates an inline CSS gradient string for RTL Arabic ligature-safe multi-color
 * text preview (never splits Arabic letters into separate DOM spans that break shaping).
 */
export function buildArabicLigatureSafeGradient(
  text: string,
  charColors: Array<string | null> | undefined,
  defaultHex: string,
  fontCss: string
): { singleColor?: string; gradientCss?: string } {
  const norm = sanitizeCharColors(charColors, text.length, defaultHex);
  if (!norm) return { singleColor: defaultHex };
  const eff = norm.map((c) => c || defaultHex);
  const firstC = eff[0];
  if (eff.every((c) => c === firstC)) return { singleColor: firstC };

  if (typeof document === 'undefined') return { singleColor: firstC };
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return { singleColor: firstC };
  ctx.font = fontCss;
  const totalW = Math.max(8, ctx.measureText(text).width);
  const cum = computeCharXBounds(ctx, text, true, totalW);
  const stops: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const p0 = ((cum[i] / totalW) * 100).toFixed(2);
    const p1 = ((cum[i + 1] / totalW) * 100).toFixed(2);
    if (parseFloat(p1) <= parseFloat(p0) + 0.01) continue;
    stops.push(`${eff[i]} ${p0}%`, `${eff[i]} ${p1}%`);
  }
  if (!stops.length) return { singleColor: firstC };
  return { gradientCss: `linear-gradient(to left, ${stops.join(', ')})` };
}
