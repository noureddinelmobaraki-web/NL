/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * nameInVerseService
 * - Instant "Name-in-Verse" (اسمك في بيت شعر) lookup engine.
 *   Tier 1 (< 50ms): Pre-computed 2-char Arabic prefix shards via CORS-safe
 *     Worker Edge proxy (`/poetry/hf-public/search/names/{xx}.json`).
 *   Tier 2 (Universal Fallback): Live Worker `/poetry/search` + public HF
 *     `poems_chunks/{xx}.json` scan for rare or unlisted names.
 */

import {
  getTwoCharArabicShardKey,
  normHamzaLoose,
  sanitizeDisplayEraName,
} from './arabicSearchNormalizer';
import {
  POETRY_API_BASE,
  fetchPoemFullText,
  parseHemistichPairs,
  searchPoetry,
} from './poetryApiClient';
import { fetchPublicPoemFromChunk } from './poetrySearchEngine';
import type { NameInVerseHit } from '../types/poetry.types';

export interface NameInVerseResult extends NameInVerseHit {
  tier: 1 | 2;
}

interface RawNameShardEntry {
  p?: string;
  s?: string;
  a?: string;
  poet?: string;
  era?: string;
  title?: string;
  vi?: number;
}

export const NAME_IN_VERSE_QUICK_SAMPLES: readonly string[] = [
  'نور الدين',
  'محمد',
  'أحمد',
  'علي',
  'عمر',
  'سلمى',
  'ليلى',
  'ياسمين',
];

const MAX_SHARD_CACHE_ENTRIES = 64;
const shardCache = new Map<string, Record<string, RawNameShardEntry[]>>();

function putShardCache(key: string, data: Record<string, RawNameShardEntry[]>): void {
  if (shardCache.size >= MAX_SHARD_CACHE_ENTRIES) {
    const oldest = shardCache.keys().next().value;
    if (oldest !== undefined) shardCache.delete(oldest);
  }
  shardCache.set(key, data);
}

export function clearNameInVerseCache(): void {
  shardCache.clear();
}

async function fetchNameShard(
  xx: string,
  signal?: AbortSignal,
): Promise<Record<string, RawNameShardEntry[]> | null> {
  const cached = shardCache.get(xx);
  if (cached) return cached;

  const url = `${POETRY_API_BASE}/hf-public/search/names/${encodeURIComponent(xx)}.json`;
  try {
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, RawNameShardEntry[]>;
    if (!data || typeof data !== 'object') return null;
    putShardCache(xx, data);
    return data;
  } catch {
    return null;
  }
}

function mapRawHits(entries: RawNameShardEntry[]): NameInVerseResult[] {
  const out: NameInVerseResult[] = [];
  for (const e of entries) {
    const poemId = String(e.p || '').trim();
    const sadr = String(e.s || '').trim();
    const ajuz = String(e.a || '').trim();
    if (!poemId || !sadr || !ajuz) continue;
    out.push({
      poemId,
      sadr,
      ajuz,
      poetName: String(e.poet || 'شاعر عربي').trim(),
      eraName: sanitizeDisplayEraName(e.era ? String(e.era) : undefined),
      title: e.title ? String(e.title).trim() : undefined,
      verseIndex: typeof e.vi === 'number' && Number.isFinite(e.vi) ? e.vi : 0,
      tier: 1,
    });
  }
  return out;
}

function lookupInShard(
  shard: Record<string, RawNameShardEntry[]>,
  normQuery: string,
): NameInVerseResult[] {
  for (const [key, hits] of Object.entries(shard)) {
    if (normHamzaLoose(key) === normQuery && Array.isArray(hits) && hits.length > 0) {
      return mapRawHits(hits);
    }
  }
  return [];
}

/**
 * Look up classical Arabic verses mentioning `rawName`.
 * - Checks Tier 1 pre-indexed shards first (< 50ms).
 * - Falls back to Tier 2 live search + poem chunk scan for rare/unlisted names.
 */
export async function findNameInVerse(
  rawName: string,
  signal?: AbortSignal,
): Promise<NameInVerseResult[]> {
  const trimmed = (rawName || '').trim();
  const norm = normHamzaLoose(trimmed);
  if (norm.length < 2) return [];

  // Tier 1: Exact 2-char prefix shard lookup
  const xx = getTwoCharArabicShardKey(norm);
  if (xx.length >= 2) {
    const shard = await fetchNameShard(xx, signal);
    if (signal?.aborted) return [];
    if (shard) {
      const exactHits = lookupInShard(shard, norm);
      if (exactHits.length > 0) return exactHits;
    }
  }

  // Tier 2: Universal fallback via search + public chunk / full-text scan
  const results: NameInVerseResult[] = [];
  const seenPoems = new Set<string>();
  try {
    const searchRes = await searchPoetry(trimmed, { perPage: 6 }, signal);
    if (signal?.aborted) return [];

    for (const poem of (searchRes.poems || []).slice(0, 6)) {
      if (signal?.aborted) return results;
      if (!poem?.id || seenPoems.has(poem.id)) continue;
      seenPoems.add(poem.id);

      let pairs: [string, string][] = [];
      let resolvedPoetName = poem.poetName || 'شاعر عربي';
      let resolvedEraName = sanitizeDisplayEraName(poem.eraName);
      let resolvedTitle = poem.title;

      const chunkRaw = await fetchPublicPoemFromChunk(poem.id, signal);
      if (chunkRaw) {
        if (typeof chunkRaw.poetName === 'string' && chunkRaw.poetName.trim()) {
          resolvedPoetName = chunkRaw.poetName.trim();
        }
        if (typeof chunkRaw.eraName === 'string' && chunkRaw.eraName.trim()) {
          resolvedEraName = sanitizeDisplayEraName(chunkRaw.eraName);
        }
        if (typeof chunkRaw.title === 'string' && chunkRaw.title.trim()) {
          resolvedTitle = chunkRaw.title.trim();
        }
        if (Array.isArray(chunkRaw.verses)) {
          for (const v of chunkRaw.verses) {
            if (Array.isArray(v) && v.length >= 2) {
              pairs.push([String(v[0] || ''), String(v[1] || '')]);
            }
          }
        } else if (typeof chunkRaw.body === 'string' && chunkRaw.body.trim()) {
          pairs = parseHemistichPairs(chunkRaw.body).map((p) => [p.right, p.left || '']);
        }
      } else if (!signal?.aborted) {
        try {
          const full = await fetchPoemFullText(poem.id, signal, {
            title: poem.title,
            poetName: poem.poetName,
            eraName: poem.eraName,
            excerpt: poem.excerpt,
          });
          if (full.poetName) resolvedPoetName = full.poetName;
          if (full.eraName) resolvedEraName = sanitizeDisplayEraName(full.eraName);
          if (full.title) resolvedTitle = full.title;
          pairs =
            Array.isArray(full.verses) && full.verses.length > 0
              ? full.verses
              : parseHemistichPairs(full.body || '').map((p) => [p.right, p.left || '']);
        } catch {
          pairs = [];
        }
      }

      if (pairs.length === 0) continue;

      for (let vi = 0; vi < pairs.length; vi++) {
        const [sadr = '', ajuz = ''] = pairs[vi] || [];
        if (!sadr || !ajuz) continue;
        if (normHamzaLoose(`${sadr} ${ajuz}`).includes(norm)) {
          results.push({
            poemId: poem.id,
            sadr: sadr.trim(),
            ajuz: ajuz.trim(),
            poetName: resolvedPoetName,
            eraName: resolvedEraName,
            title: resolvedTitle,
            verseIndex: vi,
            tier: 2,
          });
          break;
        }
      }

      if (results.length >= 5) break;
    }
  } catch {
    // Graceful empty fallback if Tier 2 network fails
  }

  // If multi-word name returned nothing even in Tier 2, try first token in Tier 1
  if (results.length === 0 && norm.includes(' ')) {
    const firstWord = norm.split(' ')[0] || '';
    if (firstWord.length >= 2) {
      const firstXx = getTwoCharArabicShardKey(firstWord);
      const firstShard = await fetchNameShard(firstXx, signal);
      if (!signal?.aborted && firstShard) {
        const fallbackHits = lookupInShard(firstShard, firstWord);
        if (fallbackHits.length > 0) return fallbackHits;
      }
    }
  }

  return results;
}
