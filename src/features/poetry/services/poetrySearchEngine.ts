/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 3-Tier Instant Arabic Poetry Search & Public HF Static Data Engine
 */

import MiniSearch from 'minisearch';
import type {
  PoemItem,
  PoetItem,
  PoetrySearchSuggestion,
  PublicPortraitsManifest,
} from '../types/poetry.types';
import {
  getTwoCharArabicShardKey,
  normHamzaLoose,
  sanitizeDisplayEraName,
  tokenizeArabic,
} from './arabicSearchNormalizer';

const HF_PUBLIC_PROXY_BASE =
  'https://broad-block-7bd7.nordinegb2018.workers.dev/poetry/hf-public';

interface PoetsSearchIndexPayload {
  v: number;
  eras: string[];
  p: [string, string, string, number, number, number, string][];
  f: [string, number, string, string][];
}

type OpeningShardTuple = [string, string, string, string];

interface IndexedSearchDoc {
  uid: string;
  kind: 'poet' | 'poem';
  id: string;
  title: string;
  normText: string;
  eraName: string;
  poetId?: string;
  poetName?: string;
  poemsCount?: number;
  portraitKey?: string;
  rank: number;
}

const MAX_LRU_SHARDS = 32;
const MAX_LRU_CHUNKS = 24;

let indexPromise: Promise<{
  payload: PoetsSearchIndexPayload;
  mini: MiniSearch<IndexedSearchDoc>;
  poetById: Map<string, PoetItem>;
} | null> | null = null;

const openingShardCache = new Map<string, OpeningShardTuple[]>();
const openingShardInFlight = new Map<string, Promise<OpeningShardTuple[]>>();

const poemChunkCache = new Map<string, Record<string, Record<string, unknown>>>();
const poemChunkInFlight = new Map<string, Promise<Record<string, Record<string, unknown>> | null>>();

let portraitsManifestPromise: Promise<PublicPortraitsManifest | null> | null = null;

function setLru<K, V>(map: Map<K, V>, key: K, value: V, limit: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

async function fetchPublicHfJson<T>(relPath: string, signal?: AbortSignal): Promise<T | null> {
  const cleanRel = relPath.replace(/^\/+/, '');
  const url = `${HF_PUBLIC_PROXY_BASE}/${cleanRel}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function loadTierAIndex(signal?: AbortSignal) {
  if (!indexPromise) {
    indexPromise = (async () => {
      const payload = await fetchPublicHfJson<PoetsSearchIndexPayload>(
        'search/poets-search-index.json',
        signal,
      );
      if (!payload || !Array.isArray(payload.p)) {
        indexPromise = null;
        return null;
      }
      const eras = Array.isArray(payload.eras)
        ? payload.eras.map((e) => sanitizeDisplayEraName(e) || '')
        : [];
      const poetById = new Map<string, PoetItem>();
      const docs: IndexedSearchDoc[] = [];

      for (let i = 0; i < payload.p.length; i += 1) {
        const row = payload.p[i];
        if (!Array.isArray(row) || row.length < 5) continue;
        const [id, name, normKey, eraIdx, poemsCount, rank, portraitKey] = row;
        const eraName = eras[eraIdx] || '';
        const poet: PoetItem = {
          id,
          slug: id,
          name,
          eraName: eraName || undefined,
          poemsCount,
          portraitKey: portraitKey || null,
        };
        poetById.set(id, poet);
        docs.push({
          uid: `p:${id}`,
          kind: 'poet',
          id,
          title: name,
          normText: normKey || normHamzaLoose(name),
          eraName,
          poemsCount,
          portraitKey: portraitKey || undefined,
          rank: rank || i + 1,
        });
      }

      if (Array.isArray(payload.f)) {
        for (let i = 0; i < payload.f.length; i += 1) {
          const row = payload.f[i];
          if (!Array.isArray(row) || row.length < 4) continue;
          const [poemId, poetRankIdx, title, firstHemistich] = row;
          const poetRow = payload.p[poetRankIdx];
          const poetId = poetRow?.[0] || '';
          const poetName = poetRow?.[1] || 'شاعر عربي';
          const eraName = poetRow ? eras[poetRow[3]] || '' : '';
          docs.push({
            uid: `f:${poemId}`,
            kind: 'poem',
            id: poemId,
            title: title || firstHemistich,
            normText: `${normHamzaLoose(title)} ${normHamzaLoose(firstHemistich)} ${normHamzaLoose(poetName)}`.trim(),
            eraName,
            poetId,
            poetName,
            rank: 10000 + i,
          });
        }
      }

      const mini = new MiniSearch<IndexedSearchDoc>({
        idField: 'uid',
        fields: ['normText'],
        storeFields: ['kind', 'id', 'title', 'eraName', 'poetId', 'poetName', 'poemsCount', 'portraitKey', 'rank'],
        tokenize: (text) => tokenizeArabic(text, true),
        processTerm: (term) => normHamzaLoose(term) || null,
      });
      mini.addAll(docs);
      return { payload, mini, poetById };
    })();
  }
  return indexPromise;
}

async function loadOpeningShard(shardKey: string, signal?: AbortSignal): Promise<OpeningShardTuple[]> {
  if (!shardKey) return [];
  const cached = openingShardCache.get(shardKey);
  if (cached) return cached;

  let inflight = openingShardInFlight.get(shardKey);
  if (!inflight) {
    inflight = (async () => {
      const data = await fetchPublicHfJson<OpeningShardTuple[]>(
        `search/opening/${encodeURIComponent(shardKey)}.json`,
        signal,
      );
      const list = Array.isArray(data) ? data : [];
      setLru(openingShardCache, shardKey, list, MAX_LRU_SHARDS);
      return list;
    })();
    openingShardInFlight.set(shardKey, inflight);
  }
  try {
    return await inflight;
  } finally {
    openingShardInFlight.delete(shardKey);
  }
}

export async function searchPoetryInstant(
  rawQuery: string,
  options: { limitPoets?: number; limitPoems?: number; signal?: AbortSignal } = {},
): Promise<{ poets: PoetItem[]; poems: PoemItem[]; suggestions: PoetrySearchSuggestion[] }> {
  const normQ = normHamzaLoose(rawQuery);
  if (normQ.length < 2) {
    return { poets: [], poems: [], suggestions: [] };
  }

  const limitPoets = options.limitPoets ?? 12;
  const limitPoems = options.limitPoems ?? 16;

  const [tierA, shardEntries] = await Promise.all([
    loadTierAIndex(options.signal),
    loadOpeningShard(getTwoCharArabicShardKey(normQ), options.signal),
  ]);

  const poets: PoetItem[] = [];
  const poems: PoemItem[] = [];
  const suggestions: PoetrySearchSuggestion[] = [];
  const seenPoetIds = new Set<string>();
  const seenPoemIds = new Set<string>();

  if (tierA) {
    const hits = tierA.mini.search(normQ, {
      prefix: true,
      fuzzy: normQ.length >= 4 ? 0.2 : 0,
      combineWith: 'AND',
    });

    const fallbackHits =
      hits.length > 0
        ? hits
        : tierA.mini.search(normQ, {
            prefix: true,
            fuzzy: 0.25,
            combineWith: 'OR',
          });

    for (const h of fallbackHits) {
      const kind = String(h.kind || '');
      const id = String(h.id || '');
      if (kind === 'poet' && !seenPoetIds.has(id) && poets.length < limitPoets) {
        seenPoetIds.add(id);
        const poet: PoetItem = {
          id,
          slug: id,
          name: String(h.title || ''),
          eraName: h.eraName ? String(h.eraName) : undefined,
          poemsCount: typeof h.poemsCount === 'number' ? h.poemsCount : undefined,
          portraitKey: h.portraitKey ? String(h.portraitKey) : null,
        };
        poets.push(poet);
        suggestions.push({
          kind: 'poet',
          id,
          title: poet.name,
          eraName: poet.eraName,
          portraitKey: poet.portraitKey || undefined,
          score: h.score,
        });
      } else if (kind === 'poem' && !seenPoemIds.has(id) && poems.length < limitPoems) {
        seenPoemIds.add(id);
        const poem: PoemItem = {
          id,
          title: String(h.title || ''),
          poetId: h.poetId ? String(h.poetId) : undefined,
          poetName: String(h.poetName || 'شاعر عربي'),
          eraName: h.eraName ? String(h.eraName) : undefined,
        };
        poems.push(poem);
        suggestions.push({
          kind: 'poem',
          id,
          title: poem.title,
          subtitle: poem.poetName,
          poetId: poem.poetId,
          poetName: poem.poetName,
          eraName: poem.eraName,
          score: h.score,
        });
      }
    }
  }

  if (shardEntries.length > 0 && poems.length < limitPoems) {
    for (const entry of shardEntries) {
      if (poems.length >= limitPoems) break;
      const [poemId, poetId, title, firstHemistich] = entry;
      if (!poemId || seenPoemIds.has(poemId)) continue;
      const normLine = normHamzaLoose(firstHemistich || title);
      if (normLine.startsWith(normQ) || normLine.includes(normQ)) {
        seenPoemIds.add(poemId);
        const poetInfo = tierA?.poetById.get(poetId);
        const poem: PoemItem = {
          id: poemId,
          title: title || firstHemistich,
          poetId: poetId || undefined,
          poetName: poetInfo?.name || 'شاعر عربي',
          eraName: poetInfo?.eraName,
          firstHemistich,
          excerpt: firstHemistich,
        };
        poems.push(poem);
        suggestions.push({
          kind: 'opening',
          id: poemId,
          title: poem.title,
          subtitle: poem.poetName,
          poetId: poem.poetId,
          poetName: poem.poetName,
          eraName: poem.eraName,
          score: normLine.startsWith(normQ) ? 50 : 25,
        });
      }
    }
  }

  return { poets, poems, suggestions };
}

export async function fetchPublicPoemFromChunk(
  poemId: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown> | null> {
  const cleanId = poemId.trim().toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(cleanId)) return null;
  const xx = cleanId.slice(0, 2);

  const cached = poemChunkCache.get(xx);
  if (cached) return cached[cleanId] || null;

  let inflight = poemChunkInFlight.get(xx);
  if (!inflight) {
    inflight = (async () => {
      const data = await fetchPublicHfJson<Record<string, Record<string, unknown>>>(
        `poems_chunks/${xx}.json`,
        signal,
      );
      if (data && typeof data === 'object') {
        setLru(poemChunkCache, xx, data, MAX_LRU_CHUNKS);
        return data;
      }
      return null;
    })();
    poemChunkInFlight.set(xx, inflight);
  }
  try {
    const chunk = await inflight;
    return chunk?.[cleanId] || null;
  } finally {
    poemChunkInFlight.delete(xx);
  }
}

export async function fetchPublicPortraitsManifest(
  signal?: AbortSignal,
): Promise<PublicPortraitsManifest | null> {
  if (!portraitsManifestPromise) {
    portraitsManifestPromise = fetchPublicHfJson<PublicPortraitsManifest>(
      'portraits/portraits-manifest.json',
      signal,
    ).then((res) => {
      if (!res || !res.items) {
        portraitsManifestPromise = null;
        return null;
      }
      return res;
    });
  }
  return portraitsManifestPromise;
}

export function prewarmPoetrySearchIndex(): void {
  if (typeof window === 'undefined') return;
  const run = () => {
    void loadTierAIndex();
  };
  if ('requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(run);
  } else {
    setTimeout(run, 1200);
  }
}
