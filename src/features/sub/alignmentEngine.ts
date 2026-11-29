/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bilingual AR <-> EN / Code-Switching Word-Level Forced Alignment Engine
 * - Script detection & Arabic/Latin normalization
 * - Cross-script phonetic bridge (Arabic -> simplified Latin phonetics)
 * - Banded Needleman-Wunsch global dynamic programming alignment
 * - Proportional acoustic gap interpolation by word character length
 * - Post-alignment monotonic healing & zero-overlap enforcement
 */

import type {
  AlignedLine,
  AlignedResult,
  AlignedWord,
  SubActiveProvider,
  WhisperWord,
  WordScript,
} from './types';

const AR_CHAR_RE = /[\u0600-\u06FF]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;
const BIDI_CONTROL_RE = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const AR_DIACRITICS_TATWEEL_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const AR_ALEF_RE = /[أإآٱ]/g;
const AR_HAMZA_COMPOSITE_RE = /[ؤئ]/g;
const NON_AR_ALNUM_RE = /[^\u0600-\u06FF0-9]/g;
const NON_LATIN_ALNUM_RE = /[^a-z0-9]/g;
const LATIN_COMBINING_MARKS_RE = /[\u0300-\u036f]/g;

const AR_PHONETIC_MAP: Record<string, string> = {
  ا: 'a',
  أ: 'a',
  إ: 'a',
  آ: 'a',
  ٱ: 'a',
  ع: 'a',
  ء: 'a',
  ب: 'b',
  ت: 't',
  ة: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  ه: 'h',
  خ: 'kh',
  د: 'd',
  ض: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  ظ: 'z',
  س: 's',
  ص: 's',
  ش: 'sh',
  ط: 't',
  غ: 'gh',
  ف: 'f',
  ق: 'k',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  و: 'w',
  ي: 'y',
  ى: 'y',
  پ: 'p',
  چ: 'ch',
  ڤ: 'v',
  گ: 'g',
  ڨ: 'g',
};

/**
 * Classifies a word by dominant script ('ar' | 'en' | 'other').
 */
export function getWordScript(word: string): WordScript {
  if (!word) return 'other';
  const arMatches = word.match(AR_CHAR_RE);
  const enMatches = word.match(LATIN_CHAR_RE);
  const arCount = arMatches ? arMatches.length : 0;
  const enCount = enMatches ? enMatches.length : 0;
  if (arCount === 0 && enCount === 0) return 'other';
  return arCount >= enCount ? 'ar' : 'en';
}

/**
 * Normalizes an Arabic word for fuzzy acoustic matching:
 * strips tashkeel/diacritics/tatweel, unifies Alef, Teh Marbuta, Alef Maksura,
 * composite Hamza, apostrophes, and punctuation.
 */
export function normalizeArWordForMatch(word: string): string {
  if (!word) return '';
  return word
    .replace(BIDI_CONTROL_RE, '')
    .replace(AR_DIACRITICS_TATWEEL_RE, '')
    .replace(AR_ALEF_RE, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(AR_HAMZA_COMPOSITE_RE, 'ء')
    .replace(/['’`ʼ\-_]/g, '')
    .replace(NON_AR_ALNUM_RE, '')
    .trim();
}

/**
 * Normalizes any Arabic, Latin, or mixed word for matching.
 */
export function normalizeAnyWordForMatch(word: string): string {
  if (!word) return '';
  const stripped = word.replace(BIDI_CONTROL_RE, '').trim();
  if (!stripped) return '';
  const script = getWordScript(stripped);
  if (script === 'ar') {
    return normalizeArWordForMatch(stripped);
  }
  const nfkd = stripped
    .normalize('NFKD')
    .replace(LATIN_COMBINING_MARKS_RE, '')
    .toLowerCase();
  if (script === 'en') {
    return nfkd.replace(/['’`ʼ]/g, '').replace(NON_LATIN_ALNUM_RE, '');
  }
  return nfkd.replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * Converts Arabic letters to simplified Latin phonetics and collapses
 * consecutive duplicate characters for cross-script AR <-> EN bridging.
 */
export function transliterateArLatPhonetic(word: string): string {
  if (!word) return '';
  const cleaned = word
    .replace(BIDI_CONTROL_RE, '')
    .replace(AR_DIACRITICS_TATWEEL_RE, '')
    .toLowerCase();

  let out = '';
  for (const ch of cleaned) {
    if (ch in AR_PHONETIC_MAP) {
      out += AR_PHONETIC_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    }
  }
  return out.replace(/(.)\1+/g, '$1');
}

function normalizeLatPhonetic(word: string): string {
  const cleaned = word
    .normalize('NFKD')
    .replace(LATIN_COMBINING_MARKS_RE, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/ck|q|c(?=[aou]|$)/g, 'k')
    .replace(/[eiou]/g, 'a');
  return cleaned.replace(/(.)\1+/g, '$1');
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (a === b) return 0;

  let prev = new Int32Array(n + 1);
  let curr = new Int32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function normalizedLevenshteinWithPrefixBonus(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1.0;
  const maxLen = Math.max(a.length, b.length);
  const minLen = Math.min(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  let sim = Math.max(0, 1 - dist / maxLen);

  // Prefix / stem bonus for morphological inflections (e.g. Arabic clitics or English suffixes)
  let sharedPrefix = 0;
  while (sharedPrefix < minLen && a.charCodeAt(sharedPrefix) === b.charCodeAt(sharedPrefix)) {
    sharedPrefix++;
  }
  if (sharedPrefix >= 3) {
    const prefixRatio = sharedPrefix / maxLen;
    sim = Math.min(0.98, sim + prefixRatio * 0.14);
  } else if (minLen >= 3 && (a.includes(b) || b.includes(a))) {
    sim = Math.min(0.95, sim + 0.1);
  }
  return sim;
}

/**
 * Computes similarity score in [0, 1] between two normalized words,
 * optionally bridging Arabic <-> Latin phonetics for bilingual code-switching.
 */
export function wordSimilarityScore(
  normA: string,
  normB: string,
  allowPhoneticBridge = true,
): number {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1.0;

  const scriptA = getWordScript(normA);
  const scriptB = getWordScript(normB);

  if (scriptA === scriptB || scriptA === 'other' || scriptB === 'other') {
    return normalizedLevenshteinWithPrefixBonus(normA, normB);
  }

  if (!allowPhoneticBridge) return 0;

  const phA =
    scriptA === 'ar'
      ? transliterateArLatPhonetic(normA).replace(/[eiou]/g, 'a').replace(/(.)\1+/g, '$1')
      : normalizeLatPhonetic(normA);
  const phB =
    scriptB === 'ar'
      ? transliterateArLatPhonetic(normB).replace(/[eiou]/g, 'a').replace(/(.)\1+/g, '$1')
      : normalizeLatPhonetic(normB);

  if (!phA || !phB) return 0;
  if (phA === phB) return 0.92;
  const rawPhSim = normalizedLevenshteinWithPrefixBonus(phA, phB);
  return Math.min(0.92, rawPhSim * 0.94);
}

/**
 * Banded Needleman-Wunsch Global DP word alignment.
 * Returns an array of length `refWords.length` where each element is the matched
 * index into `acWords` or `null` if unmatched.
 */
export function dpMatchWords(
  refWords: string[],
  acWords: string[],
  minSim = 0.45,
  allowPhoneticBridge = true,
): Array<number | null> {
  const N = refWords.length;
  const M = acWords.length;
  if (N === 0) return [];
  if (M === 0) return new Array<number | null>(N).fill(null);

  const normRef = refWords.map(normalizeAnyWordForMatch);
  const normAc = acWords.map(normalizeAnyWordForMatch);
  const scriptRef = refWords.map(getWordScript);
  const scriptAc = acWords.map(getWordScript);

  const GAP_REF = -0.2;
  const GAP_AC = -0.1;
  const CROSS_SCRIPT_PENALTY = -0.6;
  const MISMATCH_PENALTY = -0.25;
  const NEG_INF = -1e9;

  const band = Math.max(80, Math.floor(0.2 * Math.max(N, M)));
  const ratio = M / Math.max(1, N);

  // Per-row bounded intervals [jStart, jEnd] inside [0, M]
  const jStarts = new Int32Array(N + 1);
  const jEnds = new Int32Array(N + 1);
  const rowOffsets = new Int32Array(N + 1);
  let totalCells = 0;

  for (let i = 0; i <= N; i++) {
    const center = Math.round(i * ratio);
    const jStart = Math.max(0, center - band);
    const jEnd = Math.min(M, center + band);
    jStarts[i] = jStart;
    jEnds[i] = jEnd;
    rowOffsets[i] = totalCells;
    totalCells += jEnd - jStart + 1;
  }

  // Flat typed arrays for high speed and minimal GC
  const dp = new Float32Array(totalCells);
  dp.fill(NEG_INF);
  // Trace codes: 1 = diag match, 2 = diag mismatch, 3 = up (ref gap), 4 = left (ac gap)
  const trace = new Uint8Array(totalCells);

  const getCellIdx = (i: number, j: number): number => {
    const js = jStarts[i];
    const je = jEnds[i];
    if (j < js || j > je) return -1;
    return rowOffsets[i] + (j - js);
  };

  // Base row i = 0
  for (let j = jStarts[0]; j <= jEnds[0]; j++) {
    const idx = getCellIdx(0, j);
    dp[idx] = j * GAP_AC;
    trace[idx] = j === 0 ? 0 : 4;
  }

  for (let i = 1; i <= N; i++) {
    const js = jStarts[i];
    const je = jEnds[i];
    const rNorm = normRef[i - 1];
    const rScript = scriptRef[i - 1];

    for (let j = js; j <= je; j++) {
      const idx = rowOffsets[i] + (j - js);
      let best = NEG_INF;
      let bestDir = 0;

      // Up (reference word skipped -> GAP_REF)
      const upIdx = getCellIdx(i - 1, j);
      if (upIdx >= 0 && dp[upIdx] > NEG_INF / 2) {
        const score = dp[upIdx] + GAP_REF;
        if (score > best) {
          best = score;
          bestDir = 3;
        }
      }

      // Left (acoustic word skipped -> GAP_AC)
      if (j > js) {
        const leftVal = dp[idx - 1];
        if (leftVal > NEG_INF / 2) {
          const score = leftVal + GAP_AC;
          if (score > best) {
            best = score;
            bestDir = 4;
          }
        }
      }

      // Diagonal (match or mismatch)
      if (j > 0) {
        const diagIdx = getCellIdx(i - 1, j - 1);
        if (diagIdx >= 0 && dp[diagIdx] > NEG_INF / 2) {
          const aNorm = normAc[j - 1];
          const aScript = scriptAc[j - 1];
          const isCrossScript =
            (rScript === 'ar' && aScript === 'en') || (rScript === 'en' && aScript === 'ar');

          let stepScore: number;
          let isMatch = false;

          if (isCrossScript && !allowPhoneticBridge) {
            stepScore = CROSS_SCRIPT_PENALTY;
          } else {
            const sim = wordSimilarityScore(rNorm, aNorm, allowPhoneticBridge);
            if (sim >= minSim) {
              stepScore = sim + 0.1;
              isMatch = true;
            } else {
              stepScore = isCrossScript ? CROSS_SCRIPT_PENALTY : MISMATCH_PENALTY;
            }
          }

          const score = dp[diagIdx] + stepScore;
          if (score > best) {
            best = score;
            bestDir = isMatch ? 1 : 2;
          }
        }
      }

      dp[idx] = best;
      trace[idx] = bestDir;
    }
  }

  // Backtrace from (N, M) (or best reachable cell in final row if M is outside band)
  const mapping = new Array<number | null>(N).fill(null);
  let i = N;
  let j = Math.min(M, jEnds[N]);
  if (j < jStarts[N]) j = jStarts[N];

  while (i > 0 || j > 0) {
    const idx = getCellIdx(i, j);
    if (idx < 0) break;
    const dir = trace[idx];
    if (dir === 1) {
      mapping[i - 1] = j - 1;
      i--;
      j--;
    } else if (dir === 2) {
      mapping[i - 1] = null;
      i--;
      j--;
    } else if (dir === 3) {
      mapping[i - 1] = null;
      i--;
    } else if (dir === 4) {
      j--;
    } else {
      if (i > 0) i--;
      else if (j > 0) j--;
      else break;
    }
  }

  return mapping;
}

/**
 * Cleans pasted or imported lyrics (.txt, .lrc, .srt) into clean non-empty text lines.
 */
export function cleanLyricsInput(rawText: string): string[] {
  if (!rawText || !rawText.trim()) return [];
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  // Detect SRT timestamp pattern
  const srtTimeRe =
    /^\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}.*$/;
  const vttTimeRe =
    /^(?:\d{1,2}:)?\d{2}:\d{2}\.\d{3}\s*-->\s*(?:\d{1,2}:)?\d{2}:\d{2}\.\d{3}.*$/;
  const lrcMetaRe = /^\[(ti|ar|al|by|offset|re|ve|length):.*\]$/i;
  const lrcTagRe = /\[(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g;
  const inlineKaraokeTagRe = /<(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g;
  const htmlTagRe = /<\/?(?:c|b|i|u|v|font)[^>]*>/gi;

  const isSrtOrVtt = rawLines.some((l) => srtTimeRe.test(l.trim()) || vttTimeRe.test(l.trim()));

  const cleaned: string[] = [];
  for (let idx = 0; idx < rawLines.length; idx++) {
    let line = rawLines[idx].replace(/^\uFEFF/, '').trim();
    if (!line) continue;
    if (/^WEBVTT\b/i.test(line)) continue;
    if (lrcMetaRe.test(line)) continue;
    if (srtTimeRe.test(line) || vttTimeRe.test(line)) continue;
    if (isSrtOrVtt && /^\d+$/.test(line)) {
      const next = (rawLines[idx + 1] || '').trim();
      if (srtTimeRe.test(next) || vttTimeRe.test(next)) continue;
    }

    line = line
      .replace(lrcTagRe, ' ')
      .replace(inlineKaraokeTagRe, ' ')
      .replace(htmlTagRe, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (line) cleaned.push(line);
  }
  return cleaned;
}

function roundTime(t: number): number {
  return Math.round(t * 1000) / 1000;
}

/**
 * Post-alignment monotonic word healing:
 * - Ensures every word has duration >= minDur
 * - Forward monotonic pass (never reverses word order)
 * - Backward clamp to audioDur
 */
export function healForcedWords(
  words: AlignedWord[],
  audioDur: number,
  minDur = 0.04,
): AlignedWord[] {
  if (words.length === 0) return [];
  const safeDur = Math.max(audioDur, words.length * minDur);
  const out = words.map((w) => ({
    ...w,
    start: Number.isFinite(w.start) ? Math.max(0, w.start) : 0,
    end: Number.isFinite(w.end) ? Math.max(0, w.end) : minDur,
  }));

  // Forward pass
  for (let i = 0; i < out.length; i++) {
    const prevEnd = i > 0 ? out[i - 1].end : 0;
    if (out[i].start < prevEnd) {
      out[i].start = prevEnd;
    }
    if (out[i].end < out[i].start + minDur) {
      out[i].end = out[i].start + minDur;
    }
  }

  // Backward clamp to safeDur
  if (out[out.length - 1].end > safeDur) {
    out[out.length - 1].end = safeDur;
    if (out[out.length - 1].start > out[out.length - 1].end - minDur) {
      out[out.length - 1].start = Math.max(0, out[out.length - 1].end - minDur);
    }
    for (let i = out.length - 2; i >= 0; i--) {
      const nextStart = out[i + 1].start;
      if (out[i].end > nextStart) {
        out[i].end = nextStart;
      }
      if (out[i].start > out[i].end - minDur) {
        out[i].start = Math.max(0, out[i].end - minDur);
      }
    }
    // Re-ensure non-negative monotonic after backward squeeze
    let cursor = 0;
    for (let i = 0; i < out.length; i++) {
      if (out[i].start < cursor) out[i].start = cursor;
      if (out[i].end < out[i].start + 0.01) {
        out[i].end = Math.min(safeDur, out[i].start + 0.01);
      }
      cursor = out[i].end;
    }
  }

  return out.map((w) => ({
    ...w,
    start: roundTime(w.start),
    end: roundTime(w.end),
  }));
}

/**
 * Guarantees strictly non-overlapping lines with >= minGap between consecutive lines,
 * line duration >= minDur when space allows, and clamps every child word inside its parent line.
 */
export function enforceNoOverlap(
  lines: AlignedLine[],
  minGap = 0.02,
  minDur = 0.3,
  audioDur = 0,
): AlignedLine[] {
  if (lines.length === 0) return [];

  const maxObservedEnd = lines.reduce((acc, l) => Math.max(acc, l.end), 0);
  const safeAudioDur = Math.max(audioDur, maxObservedEnd, 0.5);

  const cloned: AlignedLine[] = lines.map((line, idx) => ({
    line_idx: idx,
    text: line.text,
    start: Math.max(0, line.start),
    end: Math.max(line.start + 0.05, line.end),
    words: line.words.map((w, wIdx) => ({ ...w, line_idx: idx, word_idx: wIdx })),
  }));

  // Forward pass over lines
  for (let i = 0; i < cloned.length; i++) {
    const line = cloned[i];
    if (i > 0) {
      const minAllowedStart = cloned[i - 1].end + minGap;
      if (line.start < minAllowedStart) {
        line.start = minAllowedStart;
      }
    }
    if (line.end < line.start + minDur) {
      line.end = line.start + minDur;
    }

    // Prevent spilling past next line if next line is anchored later
    if (i < cloned.length - 1) {
      const nextStart = cloned[i + 1].start;
      const maxAllowedEnd = nextStart - minGap;
      if (maxAllowedEnd > line.start + 0.08 && line.end > maxAllowedEnd) {
        line.end = maxAllowedEnd;
      }
    }
  }

  // Clamp last line to safeAudioDur and pull backwards if needed
  const last = cloned[cloned.length - 1];
  if (last.end > safeAudioDur) {
    last.end = safeAudioDur;
    if (last.start > last.end - 0.08) {
      last.start = Math.max(0, last.end - 0.08);
    }
    for (let i = cloned.length - 2; i >= 0; i--) {
      const maxEnd = Math.max(0.05, cloned[i + 1].start - minGap);
      if (cloned[i].end > maxEnd) {
        cloned[i].end = maxEnd;
      }
      if (cloned[i].start > cloned[i].end - 0.05) {
        cloned[i].start = Math.max(0, cloned[i].end - 0.05);
      }
    }
  }

  // Clamp every word strictly inside its parent line [line.start, line.end]
  for (let i = 0; i < cloned.length; i++) {
    const line = cloned[i];
    line.start = roundTime(Math.max(0, line.start));
    line.end = roundTime(Math.max(line.start + 0.04, Math.min(safeAudioDur, line.end)));
    if (i > 0 && line.start < cloned[i - 1].end + minGap) {
      line.start = roundTime(cloned[i - 1].end + minGap);
      if (line.end <= line.start) {
        line.end = roundTime(line.start + 0.04);
      }
    }

    const nWords = line.words.length;
    if (nWords === 0) continue;

    const lineSpan = Math.max(0.04, line.end - line.start);
    const wordMinDur = Math.min(0.04, lineSpan / (nWords * 1.5));

    // Scale or clamp words cleanly into [line.start, line.end]
    const firstStart = line.words[0].start;
    const lastEnd = line.words[nWords - 1].end;
    const rawSpan = lastEnd - firstStart;

    if (firstStart < line.start || lastEnd > line.end) {
      if (rawSpan > 0.01) {
        for (const w of line.words) {
          const relStart = (w.start - firstStart) / rawSpan;
          const relEnd = (w.end - firstStart) / rawSpan;
          w.start = line.start + relStart * lineSpan;
          w.end = line.start + relEnd * lineSpan;
        }
      } else {
        const step = lineSpan / nWords;
        for (let k = 0; k < nWords; k++) {
          line.words[k].start = line.start + k * step;
          line.words[k].end = line.start + (k + 1) * step;
        }
      }
    }

    // Monotonic guard inside parent line
    for (let k = 0; k < nWords; k++) {
      const w = line.words[k];
      const prevEnd = k > 0 ? line.words[k - 1].end : line.start;
      w.start = Math.max(line.start, Math.max(prevEnd, w.start));
      w.end = Math.min(line.end, Math.max(w.start + wordMinDur, w.end));
      if (w.start > line.end) w.start = line.end;
      if (w.end < w.start) w.end = w.start;
      w.start = roundTime(w.start);
      w.end = roundTime(w.end);
    }
    // Snap last word end safely inside line.end
    line.words[nWords - 1].end = roundTime(Math.min(line.end, line.words[nWords - 1].end));
  }

  return cloned;
}

/**
 * Auto-Transcribe Mode: groups Whisper words into clean subtitle lines
 * based on word count, silence gaps, and maximum line duration.
 */
export function groupWordsIntoAutoLines(
  whisperWords: WhisperWord[],
  maxWords = 9,
  maxGap = 0.75,
  maxDur = 5.0,
): AlignedLine[] {
  const valid = whisperWords
    .map((w) => ({
      word: (w.word || '').trim(),
      start: Math.max(0, Number(w.start) || 0),
      end: Math.max(0, Number(w.end) || 0),
      probability: Number.isFinite(w.probability) ? w.probability : 0.85,
    }))
    .filter((w) => w.word.length > 0);

  if (valid.length === 0) return [];

  const groups: WhisperWord[][] = [];
  let current: WhisperWord[] = [];

  for (const w of valid) {
    if (current.length === 0) {
      current.push(w);
      continue;
    }
    const prev = current[current.length - 1];
    const gap = w.start - prev.end;
    const projectedDur = w.end - current[0].start;
    const endsSentence = /[.!?؟،؛]$/.test(prev.word);

    if (
      current.length >= maxWords ||
      gap >= maxGap ||
      projectedDur >= maxDur ||
      (endsSentence && current.length >= 4)
    ) {
      groups.push(current);
      current = [w];
    } else {
      current.push(w);
    }
  }
  if (current.length > 0) groups.push(current);

  return groups.map((grp, lineIdx) => {
    const words: AlignedWord[] = grp.map((w, wordIdx) => ({
      word: w.word,
      start: roundTime(w.start),
      end: roundTime(Math.max(w.start + 0.04, w.end)),
      confidence: roundTime(w.probability),
      matched: true,
      line_idx: lineIdx,
      word_idx: wordIdx,
    }));
    return {
      line_idx: lineIdx,
      text: words.map((w) => w.word).join(' '),
      start: words[0].start,
      end: words[words.length - 1].end,
      words,
    };
  });
}

export interface AlignOptions {
  lyricsText: string;
  whisperWords: WhisperWord[];
  audioDuration: number;
  provider: SubActiveProvider;
  minSim?: number;
  allowPhoneticBridge?: boolean;
}

/**
 * Main two-stage forced-alignment orchestrator:
 * - If `lyricsText` is empty -> Auto-Transcribe grouping mode.
 * - Otherwise:
 *   Stage 1: Banded Needleman-Wunsch DP anchors matched reference words to real Whisper timestamps.
 *   Stage 2: Proportional acoustic interpolation by word character length for unmatched gaps.
 *   Stage 3: Monotonic healing (`healForcedWords`) + line zero-overlap enforcement (`enforceNoOverlap`).
 */
export function alignLinesWithWhisperWords({
  lyricsText,
  whisperWords,
  audioDuration,
  provider,
  minSim = 0.45,
  allowPhoneticBridge = true,
}: AlignOptions): AlignedResult {
  const cleanAcWords: WhisperWord[] = whisperWords
    .map((w) => ({
      word: (w.word || '').trim(),
      start: Math.max(0, Number(w.start) || 0),
      end: Math.max(0, Number(w.end) || 0),
      probability: Number.isFinite(w.probability) ? w.probability : 0.85,
    }))
    .filter((w) => w.word.length > 0)
    .sort((a, b) => a.start - b.start);

  const inferredDuration =
    audioDuration > 0
      ? audioDuration
      : cleanAcWords.length > 0
        ? cleanAcWords[cleanAcWords.length - 1].end
        : 1;

  const cleanedLines = cleanLyricsInput(lyricsText);

  // Auto-transcribe mode when no lyrics provided
  if (cleanedLines.length === 0) {
    const autoLines = groupWordsIntoAutoLines(cleanAcWords);
    const healedLines = enforceNoOverlap(autoLines, 0.02, 0.3, inferredDuration);
    const totalWords = healedLines.reduce((sum, l) => sum + l.words.length, 0);
    return {
      lines: healedLines,
      stats: {
        totalLines: healedLines.length,
        totalWords,
        matchedWords: totalWords,
        interpolatedWords: 0,
        matchRatePct: totalWords > 0 ? 100 : 0,
        audioDuration: roundTime(inferredDuration),
        provider,
      },
    };
  }

  // Flatten reference words while preserving line/word indices
  interface RefToken {
    word: string;
    lineIdx: number;
    wordIdx: number;
    charWeight: number;
  }

  const refTokens: RefToken[] = [];
  const lineTokenCounts: number[] = [];

  for (let lineIdx = 0; lineIdx < cleanedLines.length; lineIdx++) {
    const tokens = cleanedLines[lineIdx].split(/\s+/).filter(Boolean);
    lineTokenCounts.push(tokens.length);
    for (let wordIdx = 0; wordIdx < tokens.length; wordIdx++) {
      const token = tokens[wordIdx];
      const normLen = normalizeAnyWordForMatch(token).length;
      refTokens.push({
        word: token,
        lineIdx,
        wordIdx,
        charWeight: Math.max(1, normLen || token.length),
      });
    }
  }

  if (refTokens.length === 0) {
    return {
      lines: [],
      stats: {
        totalLines: 0,
        totalWords: 0,
        matchedWords: 0,
        interpolatedWords: 0,
        matchRatePct: 0,
        audioDuration: roundTime(inferredDuration),
        provider,
      },
    };
  }

  // Stage 1: DP matching
  const dpMap = dpMatchWords(
    refTokens.map((t) => t.word),
    cleanAcWords.map((w) => w.word),
    minSim,
    allowPhoneticBridge,
  );

  const rawAligned: Array<AlignedWord | null> = new Array(refTokens.length).fill(null);
  const anchorIndices: number[] = [];

  for (let i = 0; i < refTokens.length; i++) {
    const acIdx = dpMap[i];
    if (acIdx !== null && cleanAcWords[acIdx]) {
      const ac = cleanAcWords[acIdx];
      const start = Math.max(0, Math.min(inferredDuration, ac.start));
      const end = Math.max(start + 0.04, Math.min(inferredDuration, ac.end));
      rawAligned[i] = {
        word: refTokens[i].word,
        start,
        end,
        confidence: roundTime(ac.probability),
        matched: true,
        line_idx: refTokens[i].lineIdx,
        word_idx: refTokens[i].wordIdx,
      };
      anchorIndices.push(i);
    }
  }

  // Stage 2: Proportional acoustic interpolation by word character length
  const interpolateRange = (
    startIdx: number,
    endIdx: number,
    windowStart: number,
    windowEnd: number,
  ) => {
    if (startIdx > endIdx) return;
    const safeStart = Math.max(0, windowStart);
    const count = endIdx - startIdx + 1;
    const safeEnd = Math.max(safeStart + count * 0.04, windowEnd);
    const totalSpan = safeEnd - safeStart;

    let totalWeight = 0;
    for (let k = startIdx; k <= endIdx; k++) {
      totalWeight += refTokens[k].charWeight;
    }
    if (totalWeight <= 0) totalWeight = count;

    let cursor = safeStart;
    for (let k = startIdx; k <= endIdx; k++) {
      const share = (refTokens[k].charWeight / totalWeight) * totalSpan;
      const wStart = cursor;
      const wEnd = k === endIdx ? safeEnd : cursor + share;
      rawAligned[k] = {
        word: refTokens[k].word,
        start: wStart,
        end: Math.max(wStart + 0.04, wEnd),
        confidence: 0.35,
        matched: false,
        line_idx: refTokens[k].lineIdx,
        word_idx: refTokens[k].wordIdx,
      };
      cursor = wEnd;
    }
  };

  if (anchorIndices.length === 0) {
    // Fallback: proportional across full audio span
    const firstAcStart = cleanAcWords.length > 0 ? cleanAcWords[0].start : 0;
    const lastAcEnd =
      cleanAcWords.length > 0 ? cleanAcWords[cleanAcWords.length - 1].end : inferredDuration;
    interpolateRange(0, refTokens.length - 1, firstAcStart, Math.max(lastAcEnd, firstAcStart + 0.5));
  } else {
    // Leading gap before first anchor
    const firstAnchor = anchorIndices[0];
    if (firstAnchor > 0) {
      const rightStart = rawAligned[firstAnchor]!.start;
      const estimatedLeadSpan = Math.min(rightStart, Math.max(0.25 * firstAnchor, rightStart));
      const leadWindowStart = Math.max(0, rightStart - estimatedLeadSpan);
      interpolateRange(0, firstAnchor - 1, leadWindowStart, rightStart);
    }

    // Internal gaps between consecutive anchors
    for (let a = 0; a < anchorIndices.length - 1; a++) {
      const leftIdx = anchorIndices[a];
      const rightIdx = anchorIndices[a + 1];
      if (rightIdx > leftIdx + 1) {
        const leftEnd = rawAligned[leftIdx]!.end;
        const rightStart = rawAligned[rightIdx]!.start;
        interpolateRange(leftIdx + 1, rightIdx - 1, leftEnd, rightStart);
      }
    }

    // Trailing gap after last anchor
    const lastAnchor = anchorIndices[anchorIndices.length - 1];
    if (lastAnchor < refTokens.length - 1) {
      const leftEnd = rawAligned[lastAnchor]!.end;
      const remainingWords = refTokens.length - 1 - lastAnchor;
      const maxWindowEnd = Math.max(
        leftEnd + remainingWords * 0.06,
        Math.min(inferredDuration, leftEnd + Math.max(remainingWords * 0.45, inferredDuration - leftEnd)),
      );
      interpolateRange(lastAnchor + 1, refTokens.length - 1, leftEnd, maxWindowEnd);
    }
  }

  // Stage 3: Monotonic healing across all flattened words
  const healedFlat = healForcedWords(rawAligned as AlignedWord[], inferredDuration, 0.04);

  // Reconstruct lines
  const builtLines: AlignedLine[] = [];
  let cursor = 0;
  for (let lineIdx = 0; lineIdx < cleanedLines.length; lineIdx++) {
    const count = lineTokenCounts[lineIdx];
    const lineWords = healedFlat.slice(cursor, cursor + count);
    cursor += count;
    if (lineWords.length === 0) continue;
    builtLines.push({
      line_idx: lineIdx,
      text: cleanedLines[lineIdx],
      start: lineWords[0].start,
      end: lineWords[lineWords.length - 1].end,
      words: lineWords,
    });
  }

  const finalLines = enforceNoOverlap(builtLines, 0.02, 0.3, inferredDuration);
  const totalWords = finalLines.reduce((sum, l) => sum + l.words.length, 0);
  const matchedWords = finalLines.reduce(
    (sum, l) => sum + l.words.filter((w) => w.matched).length,
    0,
  );
  const interpolatedWords = Math.max(0, totalWords - matchedWords);
  const matchRatePct = totalWords > 0 ? Math.round((matchedWords / totalWords) * 1000) / 10 : 0;

  return {
    lines: finalLines,
    stats: {
      totalLines: finalLines.length,
      totalWords,
      matchedWords,
      interpolatedWords,
      matchRatePct,
      audioDuration: roundTime(inferredDuration),
      provider,
    },
  };
}

/**
 * Applies a uniform timing offset in milliseconds to aligned lines and words
 * without mutating the source array.
 */
export function applyTimingOffsetToLines(
  lines: AlignedLine[],
  offsetMs: number,
  audioDuration: number,
): AlignedLine[] {
  if (!offsetMs || lines.length === 0) return lines;
  const delta = offsetMs / 1000;
  const maxDur = Math.max(audioDuration, 0.5);

  const shifted: AlignedLine[] = lines.map((line) => ({
    ...line,
    start: roundTime(Math.max(0, Math.min(maxDur - 0.05, line.start + delta))),
    end: roundTime(Math.max(0.05, Math.min(maxDur, line.end + delta))),
    words: line.words.map((w) => {
      const start = Math.max(0, Math.min(maxDur - 0.04, w.start + delta));
      const end = Math.max(start + 0.04, Math.min(maxDur, w.end + delta));
      return {
        ...w,
        start: roundTime(start),
        end: roundTime(end),
      };
    }),
  }));

  return enforceNoOverlap(shifted, 0.02, 0.2, maxDur);
}
