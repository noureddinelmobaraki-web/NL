/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure Arabic normalization & search query utilities aligned 1:1 with Stage 0 FTS5 & shard indexing.
 * - Uses `normHamzaLoose`: أإآٱ -> ا, ى -> ي, ة -> ه, ؤ -> و, ئ -> ي; preserves standalone ء to avoid
 *   false-positive collisions (e.g. المرء vs المر).
 * - Strips Arabic tashkeel (\u064B-\u065F\u0670), tatweel (\u0640), and zero-width/bidi controls.
 * - Supports proclitic prefix stripping (و / ف / ب / ل) on tokens of length >= 5.
 */

const RE_STRIP_MARKS = /[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const RE_ALEF_VARIANTS = /[أإآٱ]/g;
const RE_NON_ARABIC_OR_SPACE = /[^\u0621-\u064A\s]+/g;
const RE_MULTI_SPACE = /\s+/g;
const RE_POET_HONORIFICS = /^(الامام|الشيخ|الامير|الشاعر)\s+/;
const PROCLITIC_CHARS = new Set(['و', 'ف', 'ب', 'ل']);

export function normHamzaLoose(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(RE_STRIP_MARKS, '')
    .replace(RE_ALEF_VARIANTS, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(RE_NON_ARABIC_OR_SPACE, ' ')
    .replace(RE_MULTI_SPACE, ' ')
    .trim();
}

export function normalizePoetKey(name: string): string {
  return normHamzaLoose(name).replace(RE_POET_HONORIFICS, '').trim();
}

export function stripProclitic(token: string): string {
  if (token.length >= 5 && PROCLITIC_CHARS.has(token[0])) {
    return token.slice(1);
  }
  return token;
}

export function tokenizeArabic(input: string, includeProcliticStems = false): string[] {
  const norm = normHamzaLoose(input);
  if (!norm) return [];
  const base = norm.split(' ').filter(Boolean);
  if (!includeProcliticStems) return base;
  const out = [...base];
  for (const tok of base) {
    const stripped = stripProclitic(tok);
    if (stripped !== tok) out.push(stripped);
  }
  return out;
}

export function buildFts5Query(rawQuery: string): string {
  const tokens = tokenizeArabic(rawQuery, false).slice(0, 12);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"`).join(' ');
}

export function getTwoCharArabicShardKey(rawText: string): string {
  const norm = normHamzaLoose(rawText);
  if (norm.length < 2) return '';
  return norm.slice(0, 2).replace(/ /g, '_');
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function buildArabicHighlightSegments(rawText: string, rawQuery: string): HighlightSegment[] {
  if (!rawText) return [];
  const queryTokens = tokenizeArabic(rawQuery, true).filter((t) => t.length >= 2);
  if (queryTokens.length === 0) {
    return [{ text: rawText, matched: false }];
  }
  const querySet = new Set(queryTokens);

  const parts = rawText.split(/(\s+)/);
  const segments: HighlightSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      segments.push({ text: part, matched: false });
      continue;
    }
    const normPart = normHamzaLoose(part);
    const stripped = stripProclitic(normPart);
    const matched =
      (normPart.length > 0 && querySet.has(normPart)) ||
      (stripped.length > 0 && querySet.has(stripped));
    segments.push({ text: part, matched });
  }
  return segments;
}

/**
 * Strips internal/legal parenthetical labels like "(ملكية عامة)" or "(Public Domain)"
 * from user-facing era display labels without altering internal era IDs or filtering logic.
 */
export function sanitizeDisplayEraName(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .replace(/\s*[（(]\s*(?:ملكية\s*عامة|public\s*domain)\s*[)）]\s*/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

