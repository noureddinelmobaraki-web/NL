/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Arabic Poetry & Poets API Client
 * - Routes strictly through the NL Cloudflare Worker proxy (`/poetry/*`) so AlDiwan credentials never touch the browser.
 * - Uses a 15-minute in-memory TTL cache + in-flight deduplication to avoid redundant fetches.
 * - Caches daily quote and full poem texts in `sessionStorage` to protect upstream full-text quotas.
 */

import type {
  PaginatedResult,
  PoemDisplayLayout,
  PoemFull,
  PoemItem,
  PoetryQuote,
  PoetrySearchResult,
  PoetItem,
  TaxonomyItem,
  WikiPoetInfo,
} from '../types/poetry.types';

export const POETRY_API_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev/poetry';

const MEMORY_CACHE_TTL_MS = 15 * 60 * 1000;
const QUOTE_STORAGE_PREFIX = 'nl:poetry:quote-of-day:';
const POEM_STORAGE_PREFIX = 'nl:poetry:poem:';

export const FALLBACK_DAILY_VERSE: PoetryQuote = {
  text: 'عَلى قَدرِ أَهلِ العَزمِ تَأتي العَزائِمُ\nوَتَأتي عَلى قَدرِ الكِرامِ المَكارِمُ',
  poetName: 'أبو الطيب المتنبي',
};

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightMap = new Map<string, Promise<unknown>>();

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCachedMemory<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCachedMemory<T>(key: string, data: T, ttlMs = MEMORY_CACHE_TTL_MS): void {
  if (memoryCache.size > 300) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey !== undefined) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function readSessionJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeSessionJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

async function fetchCachedJson<T>(
  cacheKey: string,
  url: string,
  signal?: AbortSignal,
): Promise<T> {
  const cached = getCachedMemory<T>(cacheKey);
  if (cached !== null) return cached;

  const existing = inFlightMap.get(cacheKey);
  if (existing && !signal) {
    return existing as Promise<T>;
  }

  const promise = (async () => {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) {
      throw new Error(`Poetry API error (${res.status})`);
    }
    const json = (await res.json()) as T;
    setCachedMemory(cacheKey, json);
    return json;
  })();

  if (!signal) {
    inFlightMap.set(cacheKey, promise);
  }
  try {
    return await promise;
  } finally {
    if (!signal) {
      inFlightMap.delete(cacheKey);
    }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function pickStr(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function pickId(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function pickNum(...values: unknown[]): number | undefined {
  for (const val of values) {
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

function extractArray(payload: unknown, keys: string[] = ['data', 'items', 'results']): unknown[] {
  if (Array.isArray(payload)) return payload;
  const obj = asRecord(payload);
  if (!obj) return [];
  for (const k of keys) {
    const v = obj[k];
    if (Array.isArray(v)) return v;
    const nested = asRecord(v);
    if (nested) {
      for (const nk of keys) {
        if (Array.isArray(nested[nk])) return nested[nk] as unknown[];
      }
    }
  }
  return [];
}

function extractPagination(
  payload: unknown,
  page: number,
  perPage: number,
  itemCount: number,
): { total: number; lastPage: number; hasMore: boolean } {
  const obj = asRecord(payload);
  const meta =
    asRecord(obj?.meta) ??
    asRecord(obj?.pagination) ??
    asRecord(asRecord(obj?.data)?.meta) ??
    asRecord(asRecord(obj?.data)?.pagination) ??
    obj;

  const total = pickNum(meta?.total, meta?.total_count, meta?.count) ?? itemCount;
  const lastPage =
    pickNum(meta?.last_page, meta?.lastPage, meta?.total_pages, meta?.totalPages) ??
    (total > perPage ? Math.ceil(total / perPage) : itemCount >= perPage ? page + 1 : page);
  const hasMore =
    typeof meta?.has_more === 'boolean'
      ? meta.has_more
      : typeof meta?.hasMore === 'boolean'
        ? meta.hasMore
        : page < lastPage || (itemCount >= perPage && total === itemCount);

  return { total, lastPage: Math.max(1, lastPage), hasMore };
}

export function normalizeQuotePayload(payload: unknown): PoetryQuote | null {
  const root = asRecord(payload);
  const inner = asRecord(root?.data) ?? asRecord(root?.quote) ?? root;
  if (!inner) return null;

  const authorObj = asRecord(inner.author) ?? asRecord(inner.poet);
  const poemObj = asRecord(inner.poem);

  const rawText = pickStr(
    inner.text,
    inner.quote,
    inner.content,
    inner.verse,
    inner.body,
    Array.isArray(inner.lines) ? inner.lines.filter((l) => typeof l === 'string').join('\n') : '',
  );
  if (!rawText) return null;

  const poetName =
    pickStr(
      authorObj?.name,
      authorObj?.full_name,
      inner.poet_name,
      inner.author_name,
      typeof inner.author === 'string' ? inner.author : '',
      typeof inner.poet === 'string' ? inner.poet : '',
    ) || 'شاعر عربي';

  const id = pickId(inner.id);
  const poetId = pickId(authorObj?.id, inner.poet_id, inner.author_id);
  const poemId = pickId(poemObj?.id, inner.poem_id);
  const poemTitle = pickStr(poemObj?.title, inner.poem_title);

  return {
    id: id || undefined,
    text: rawText,
    poetName,
    poetId: poetId || undefined,
    poemId: poemId || undefined,
    poemTitle: poemTitle || undefined,
  };
}

function normalizeTaxonomyItem(raw: unknown): TaxonomyItem | null {
  const r = asRecord(raw);
  if (!r) return null;
  const id = pickId(r.id, r.slug);
  const name = pickStr(r.name, r.title, r.label, r.arabic_name);
  if (!id || !name) return null;
  return {
    id,
    name,
    count: pickNum(r.poems_count, r.poets_count, r.count),
  };
}

function normalizePoet(raw: unknown): PoetItem | null {
  const r = asRecord(raw);
  if (!r) return null;
  const id = pickId(r.id);
  const name = pickStr(r.name, r.full_name, r.title);
  if (!id || !name) return null;
  const eraObj = asRecord(r.era);
  return {
    id,
    name,
    eraId: pickId(eraObj?.id, r.era_id) || undefined,
    eraName: pickStr(eraObj?.name, r.era_name, typeof r.era === 'string' ? r.era : '') || undefined,
    poemsCount: pickNum(r.poems_count, r.count),
    bio: pickStr(r.bio, r.biography, r.description, r.about) || undefined,
    country: pickStr(r.country, r.origin) || undefined,
  };
}

function normalizeDisplayLayout(raw: unknown): PoemDisplayLayout {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'hemistichs' || s === 'bayt' || s === 'vertical' || s === 'classical') {
    return 'hemistichs';
  }
  if (s === 'stanzas' || s === 'muwashshah') {
    return 'stanzas';
  }
  if (s === 'lines' || s === 'free' || s === 'tafila') {
    return 'lines';
  }
  return 'hemistichs';
}

function extractPoemBody(r: Record<string, unknown>): string {
  const direct = pickStr(r.content, r.body, r.text, r.poem_text, r.full_text);
  if (direct) return direct;
  if (Array.isArray(r.verses)) {
    return r.verses
      .map((v) => {
        if (typeof v === 'string') return v.trim();
        const vr = asRecord(v);
        if (!vr) return '';
        const first = pickStr(vr.first, vr.sadr, vr.right, vr.hemistich_1, vr.text);
        const second = pickStr(vr.second, vr.ajuz, vr.left, vr.hemistich_2);
        return second ? `${first}\n${second}` : first;
      })
      .filter(Boolean)
      .join('\n');
  }
  if (Array.isArray(r.lines)) {
    return r.lines
      .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
      .join('\n');
  }
  return '';
}

function normalizePoem(raw: unknown, fallbackPoet?: { id?: string; name?: string }): PoemItem | null {
  const r = asRecord(raw);
  if (!r) return null;
  const id = pickId(r.id);
  const title = pickStr(r.title, r.name);
  if (!id || !title) return null;

  const poetObj = asRecord(r.poet) ?? asRecord(r.author);
  const eraObj = asRecord(r.era);
  const meterObj = asRecord(r.meter) ?? asRecord(r.bahr);
  const rhymeObj = asRecord(r.rhyme) ?? asRecord(r.qafiya);

  const poetId = pickId(poetObj?.id, r.poet_id, r.author_id, fallbackPoet?.id);
  const poetName =
    pickStr(
      poetObj?.name,
      r.poet_name,
      r.author_name,
      typeof r.poet === 'string' ? r.poet : '',
      fallbackPoet?.name,
    ) || 'شاعر عربي';

  const rawBody = extractPoemBody(r);
  const excerpt =
    pickStr(r.excerpt, r.snippet, r.preview, r.short_text) ||
    (rawBody ? rawBody.slice(0, 240).trim() : undefined);

  return {
    id,
    title,
    poetId: poetId || undefined,
    poetName,
    eraId: pickId(eraObj?.id, r.era_id) || undefined,
    eraName: pickStr(eraObj?.name, r.era_name, typeof r.era === 'string' ? r.era : '') || undefined,
    meterId: pickId(meterObj?.id, r.meter_id) || undefined,
    meterName:
      pickStr(meterObj?.name, r.meter_name, typeof r.meter === 'string' ? r.meter : '') || undefined,
    rhymeId: pickId(rhymeObj?.id, r.rhyme_id) || undefined,
    rhymeName:
      pickStr(rhymeObj?.name, r.rhyme_name, typeof r.rhyme === 'string' ? r.rhyme : '') || undefined,
    excerpt,
    versesCount: pickNum(r.verses_count, r.lines_count, r.count),
    displayLayout: r.display_layout ? normalizeDisplayLayout(r.display_layout) : undefined,
  };
}

export async function fetchQuoteOfDay(signal?: AbortSignal): Promise<PoetryQuote> {
  const storageKey = `${QUOTE_STORAGE_PREFIX}${getTodayKey()}`;
  const stored = readSessionJson<PoetryQuote>(storageKey);
  if (stored && stored.text && stored.poetName) {
    return stored;
  }

  try {
    const raw = await fetchCachedJson<unknown>(
      `quote-of-day:${getTodayKey()}`,
      `${POETRY_API_BASE}/quote-of-day`,
      signal,
    );
    const normalized = normalizeQuotePayload(raw);
    if (normalized) {
      writeSessionJson(storageKey, normalized);
      return normalized;
    }
  } catch {
    // Fall through to graceful classical fallback verse
  }
  return FALLBACK_DAILY_VERSE;
}

export async function fetchPoets(
  params: { page?: number; perPage?: number; eraId?: string } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoetItem>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 24;
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (params.eraId) qs.set('era_id', params.eraId);

  const url = `${POETRY_API_BASE}/poets?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`poets:${qs.toString()}`, url, signal);
  const items = extractArray(raw, ['data', 'poets', 'items'])
    .map(normalizePoet)
    .filter((p): p is PoetItem => p !== null);

  const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
  return { items, page, perPage, total, lastPage, hasMore };
}

export async function fetchPoetById(id: string, signal?: AbortSignal): Promise<PoetItem | null> {
  const cleanId = encodeURIComponent(id.trim());
  const url = `${POETRY_API_BASE}/poets/${cleanId}`;
  const raw = await fetchCachedJson<unknown>(`poet:${cleanId}`, url, signal);
  const root = asRecord(raw);
  const target = asRecord(root?.data) ?? asRecord(root?.poet) ?? root;
  return normalizePoet(target);
}

export async function fetchPoetPoems(
  poetId: string,
  params: { page?: number; perPage?: number; poetName?: string } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoemItem>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 20;
  const cleanId = encodeURIComponent(poetId.trim());
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });

  const url = `${POETRY_API_BASE}/poets/${cleanId}/poems?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`poet-poems:${cleanId}:${qs.toString()}`, url, signal);
  const items = extractArray(raw, ['data', 'poems', 'items'])
    .map((item) => normalizePoem(item, { id: poetId, name: params.poetName }))
    .filter((p): p is PoemItem => p !== null);

  const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
  return { items, page, perPage, total, lastPage, hasMore };
}

export async function fetchPoems(
  params: {
    page?: number;
    perPage?: number;
    eraId?: string;
    meterId?: string;
    rhymeId?: string;
  } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoemItem>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 20;
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (params.eraId) qs.set('era_id', params.eraId);
  if (params.meterId) qs.set('meter_id', params.meterId);
  if (params.rhymeId) qs.set('rhyme_id', params.rhymeId);

  const url = `${POETRY_API_BASE}/poems?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`poems:${qs.toString()}`, url, signal);
  const items = extractArray(raw, ['data', 'poems', 'items'])
    .map((item) => normalizePoem(item))
    .filter((p): p is PoemItem => p !== null);

  const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
  return { items, page, perPage, total, lastPage, hasMore };
}

export async function fetchPoemFullText(
  poemId: string,
  signal?: AbortSignal,
): Promise<PoemFull> {
  const trimmed = poemId.trim();
  const storageKey = `${POEM_STORAGE_PREFIX}${trimmed}`;
  const stored = readSessionJson<PoemFull>(storageKey);
  if (stored && stored.id && stored.body) {
    return stored;
  }

  const cleanId = encodeURIComponent(trimmed);
  const url = `${POETRY_API_BASE}/poems/${cleanId}`;
  const raw = await fetchCachedJson<unknown>(`poem-full:${cleanId}`, url, signal);
  const root = asRecord(raw);
  const target = asRecord(root?.data) ?? asRecord(root?.poem) ?? root ?? {};

  const base = normalizePoem(target) ?? {
    id: trimmed,
    title: pickStr(target.title, target.name) || 'قصيدة',
    poetName: 'شاعر عربي',
  };
  const body = extractPoemBody(target);
  const displayLayout = normalizeDisplayLayout(
    target.display_layout ?? target.layout ?? target.style,
  );

  const full: PoemFull = {
    ...base,
    body,
    displayLayout,
  };
  if (full.body) {
    writeSessionJson(storageKey, full);
  }
  return full;
}

export async function fetchQuotes(
  params: { page?: number; perPage?: number } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoetryQuote>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 18;
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });

  const url = `${POETRY_API_BASE}/quotes?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`quotes:${qs.toString()}`, url, signal);
  const items = extractArray(raw, ['data', 'quotes', 'items'])
    .map(normalizeQuotePayload)
    .filter((q): q is PoetryQuote => q !== null);

  const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
  return { items, page, perPage, total, lastPage, hasMore };
}

export async function searchPoetry(
  query: string,
  params: { page?: number; perPage?: number } = {},
  signal?: AbortSignal,
): Promise<PoetrySearchResult> {
  const q = query.trim();
  if (!q) return { poets: [], poems: [], hasMore: false };

  const page = params.page ?? 1;
  const perPage = params.perPage ?? 20;
  const qs = new URLSearchParams({
    q,
    page: String(page),
    per_page: String(perPage),
  });

  const url = `${POETRY_API_BASE}/search?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`search:${qs.toString()}`, url, signal);
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;

  const rawPoets = Array.isArray(data?.poets)
    ? data.poets
    : extractArray(data?.poets, ['data', 'items']);
  const rawPoems = Array.isArray(data?.poems)
    ? data.poems
    : extractArray(data?.poems, ['data', 'items']);

  const poets = rawPoets.map(normalizePoet).filter((p): p is PoetItem => p !== null);
  const poems = rawPoems.map((p) => normalizePoem(p)).filter((p): p is PoemItem => p !== null);

  // Fallback when /search returns a flat array of mixed/poem objects under `data`
  if (poets.length === 0 && poems.length === 0) {
    const flat = extractArray(raw, ['data', 'results', 'items']);
    for (const item of flat) {
      const rec = asRecord(item);
      if (!rec) continue;
      const typeStr = String(rec.type ?? '').toLowerCase();
      if (typeStr === 'poet' || (!rec.title && rec.name && !rec.poet_id)) {
        const p = normalizePoet(rec);
        if (p) poets.push(p);
      } else {
        const pm = normalizePoem(rec);
        if (pm) poems.push(pm);
      }
    }
  }

  return {
    poets,
    poems,
    hasMore: poems.length >= perPage || poets.length >= perPage,
  };
}

export async function fetchEras(signal?: AbortSignal): Promise<TaxonomyItem[]> {
  const raw = await fetchCachedJson<unknown>('taxonomy:eras', `${POETRY_API_BASE}/eras`, signal);
  return extractArray(raw, ['data', 'eras', 'items'])
    .map(normalizeTaxonomyItem)
    .filter((x): x is TaxonomyItem => x !== null);
}

export async function fetchMeters(signal?: AbortSignal): Promise<TaxonomyItem[]> {
  const raw = await fetchCachedJson<unknown>('taxonomy:meters', `${POETRY_API_BASE}/meters`, signal);
  return extractArray(raw, ['data', 'meters', 'items'])
    .map(normalizeTaxonomyItem)
    .filter((x): x is TaxonomyItem => x !== null);
}

export async function fetchRhymes(signal?: AbortSignal): Promise<TaxonomyItem[]> {
  const raw = await fetchCachedJson<unknown>('taxonomy:rhymes', `${POETRY_API_BASE}/rhymes`, signal);
  return extractArray(raw, ['data', 'rhymes', 'items'])
    .map(normalizeTaxonomyItem)
    .filter((x): x is TaxonomyItem => x !== null);
}

const NON_PORTRAIT_URL_RE =
  /\.svg|flag|map|book|cover|manuscript|calligraphy|diwan|logo|icon|wikisource|commons-logo/i;

function sanitizeWikiPortraitUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  if (NON_PORTRAIT_URL_RE.test(trimmed)) return null;
  return trimmed;
}

export async function fetchPoetWikiInfo(
  poetName: string,
  signal?: AbortSignal,
): Promise<WikiPoetInfo> {
  const cleanName = poetName.trim();
  if (!cleanName) return { thumbnail: null, extract: null, pageUrl: null };
  const cacheKey = `wiki-poet:${cleanName}`;
  try {
    const raw = await fetchCachedJson<Partial<WikiPoetInfo>>(
      cacheKey,
      `${POETRY_API_BASE}/wiki-poet?name=${encodeURIComponent(cleanName)}`,
      signal,
    );
    return {
      thumbnail: sanitizeWikiPortraitUrl(raw?.thumbnail),
      extract: typeof raw?.extract === 'string' && raw.extract ? raw.extract : null,
      pageUrl: typeof raw?.pageUrl === 'string' && raw.pageUrl ? raw.pageUrl : null,
    };
  } catch {
    return { thumbnail: null, extract: null, pageUrl: null };
  }
}

export interface ParsedHemistichPair {
  right: string;
  left: string | null;
}

/**
 * Normalizes Arabic poem body text into structured hemistich pairs (صدر وعجز)
 * when `displayLayout === 'hemistichs'`, or clean stanzas/lines otherwise.
 */
export function parseHemistichPairs(body: string): ParsedHemistichPair[] {
  const rawLines = body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const pairs: ParsedHemistichPair[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    // Handle inline delimiters (`***`, `...`, ` / `, or tabs) if a single line contains both hemistichs
    const inlineSplit = line.split(/\s*(?:\*{2,}|—{2,}|\t+)\s*/).filter(Boolean);
    if (inlineSplit.length === 2) {
      pairs.push({ right: inlineSplit[0], left: inlineSplit[1] });
      continue;
    }
    const next = rawLines[i + 1];
    if (next !== undefined) {
      pairs.push({ right: line, left: next });
      i += 1;
    } else {
      pairs.push({ right: line, left: null });
    }
  }
  return pairs;
}

export function parseStanzas(body: string): string[][] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((block) => block.length > 0);
}
