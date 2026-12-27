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
  PoemCacheTier,
  PoemDisplayLayout,
  PoemFull,
  PoemItem,
  PoemProviderName,
  PoemResolutionMeta,
  PoemVerseAnnotation,
  PoetPortraitSource,
  PoetryQuote,
  PoetrySearchResult,
  PoetItem,
  TaxonomyItem,
  WikiPoetInfo,
} from '../types/poetry.types';
import { fetchPublicPoemFromChunk, searchPoetryInstant } from './poetrySearchEngine';
import { sanitizeDisplayEraName } from './arabicSearchNormalizer';
export { sanitizeDisplayEraName };

export const POETRY_API_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev/poetry';

const MEMORY_CACHE_TTL_MS = 15 * 60 * 1000;
const QUOTE_STORAGE_PREFIX = 'nl:poetry:quote-of-day-v2:';
const QUOTES_POOL_STORAGE_PREFIX = 'nl:poetry:quotes-pool-v2:';
const VERSE_BAG_STORAGE_KEY = 'nl:poetry:verse-bag-v2';
const POEM_STORAGE_PREFIX = 'nl:poetry:poem-v2:';
const LEGACY_POEM_STORAGE_PREFIX = 'nl:poetry:poem:';

export const FALLBACK_DAILY_VERSE: PoetryQuote = {
  id: 'curated-mutanabbi',
  text: 'عَلى قَدرِ أَهلِ العَزمِ تَأتي العَزائِمُ\nوَتَأتي عَلى قَدرِ الكِرامِ المَكارِمُ',
  poetName: 'أبو الطيب المتنبي',
};

export const CURATED_CLASSICAL_VERSES: readonly PoetryQuote[] = [
  FALLBACK_DAILY_VERSE,
  {
    id: 'curated-atahiya',
    text: 'تَرْجُو النَّجَاةَ وَلَمْ تَسْلُكْ مَسَالِكَهَا\nإِنَّ السَّفِينَةَ لَا تَجْرِي عَلَى اليَبَسِ',
    poetName: 'أبو العتاهية',
  },
  {
    id: 'curated-maarri',
    text: 'خَفِّفِ الوَطْءَ مَا أَظُنُّ أَدِيمَ\nالأَرْضِ إِلَّا مِنْ هَذِهِ الأَجْسَادِ',
    poetName: 'أبو العلاء المعري',
  },
  {
    id: 'curated-antarah',
    text: 'لَا تَسْقِنِي مَاءَ الحَيَاةِ بِذِلَّةٍ\nبَلْ فَاسْقِنِي بِالعِزِّ كَأْسَ الحَنْظَلِ',
    poetName: 'عنترة بن شداد',
  },
  {
    id: 'curated-khansa',
    text: 'وَإِنَّ صَخْراً لَتَأْتَمُّ الهُدَاةُ بِهِ\nكَأَنَّهُ عَلَمٌ فِي رَأْسِهِ نَارُ',
    poetName: 'الخنساء',
  },
  {
    id: 'curated-qabbani',
    text: 'قُولِي أُحِبُّكَ كَيْ تَزِيدَ وَسَامَتِي\nفَبِغَيْرِ حُبِّكِ لَا أَكُونُ جَمِيلَا',
    poetName: 'نزار قباني',
  },
  {
    id: 'curated-imru-al-qais',
    text: 'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ وَمَنْزِلِ\nبِسِقْطِ اللِّوَى بَيْنَ الدَّخُولِ فَحَوْمَلِ',
    poetName: 'امرؤ القيس',
  },
  {
    id: 'curated-shawqi',
    text: 'وَطَنِي لَوْ شُغِلْتُ بِالخُلْدِ عَنْهُ\nنَازَعَتْنِي إِلَيْهِ فِي الخُلْدِ نَفْسِي',
    poetName: 'أحمد شوقي',
  },
  {
    id: 'curated-darwish',
    text: 'عَلَى هَذِهِ الأَرْضِ مَا يَسْتَحِقُّ الحَيَاةْ\nعَلَى هَذِهِ الأَرْضِ سَيِّدَةُ الأَرْضِ',
    poetName: 'محمود درويش',
  },
  {
    id: 'curated-abu-tammam',
    text: 'السَّيْفُ أَصْدَقُ أَنْبَاءً مِنَ الكُتُبِ\nفِي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ',
    poetName: 'أبو تمام',
  },
  {
    id: 'curated-buhturi',
    text: 'أَتَاكَ الرَّبِيعُ الطَّلْقُ يَخْتَالُ ضَاحِكاً\nمِنَ الحُسْنِ حَتَّى كَادَ أَنْ يَتَكَلَّمَا',
    poetName: 'البحتري',
  },
  {
    id: 'curated-ibn-zaydun',
    text: 'أَضْحَى التَّنَائِي بَدِيلاً مِنْ تَدَانِينَا\nوَنَابَ عَنْ طِيبِ لُقْيَانَا تَجَافِينَا',
    poetName: 'ابن زيدون',
  },
];

const ARABIC_TASHKEEL_RE = /[\u064B-\u065F\u0670]/g;
const AR_LETTER = '[\\u0621-\\u064A\\u0671]';
const AR_MARKS = '[\\u064B-\\u065F\\u0670]*';
const AR_DIACRITIC_AND_TATWEEL_RE = /[\u064B-\u065F\u0670\u0640]/g;
const DEFINITE_PREFIX_SET = new Set(['ال', 'وال', 'فال', 'بال', 'كال', 'لل']);

const FATHATAN_WITH_TRAILER_RE = new RegExp(`(\\u064B[\\u0627\\u0649])(?=${AR_LETTER})`, 'g');
const ALIF_FATHATAN_BOUNDARY_RE = new RegExp(`(\\u0627\\u064B)(?=${AR_LETTER})`, 'g');
const FATHATAN_BARE_BOUNDARY_RE = new RegExp(`(\\u064B)(?=(?![\\u0627\\u0649])${AR_LETTER})`, 'g');
const DAMMATAN_KASRATAN_BOUNDARY_RE = new RegExp(`([\\u064C\\u064D])(?=${AR_LETTER})`, 'g');
const TAA_MARBUTA_BOUNDARY_RE = new RegExp(`(\\u0629${AR_MARKS})(?=${AR_LETTER})`, 'g');
const ALIF_MAKSURA_BOUNDARY_RE = new RegExp(`(\\u0649${AR_MARKS})(?=${AR_LETTER})`, 'g');
const HAMZA_BELOW_ALIF_BOUNDARY_RE = new RegExp(`((?:${AR_LETTER}${AR_MARKS}){2,})(?=\\u0625)`, 'g');

/**
 * Zero-false-positive boundary repair for classical vocalized Arabic text
 * where adjacent hemistichs were flattened without whitespace:
 * - Tanween (ً ٌ ٍ, including silent Alif/Alif-Maksura in either Unicode order) can only terminate a word.
 * - Taa Marbuta (ة) can only terminate a word.
 * - Alif Maksura (ى) can only terminate a word.
 * - Hamza-below-Alif (إ) after >=2 stem letters (excluding ال/وال/فال/بال/كال/لل) starts a new word.
 */
export function repairGluedArabicBoundaries(text: string): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(FATHATAN_WITH_TRAILER_RE, '$1 ')
    .replace(ALIF_FATHATAN_BOUNDARY_RE, '$1 ')
    .replace(FATHATAN_BARE_BOUNDARY_RE, '$1 ')
    .replace(DAMMATAN_KASRATAN_BOUNDARY_RE, '$1 ')
    .replace(TAA_MARBUTA_BOUNDARY_RE, '$1 ')
    .replace(ALIF_MAKSURA_BOUNDARY_RE, '$1 ')
    .replace(HAMZA_BELOW_ALIF_BOUNDARY_RE, (match: string, stem: string) => {
      const bare = stem.replace(AR_DIACRITIC_AND_TATWEEL_RE, '');
      if (DEFINITE_PREFIX_SET.has(bare)) return match;
      return `${stem} `;
    });
}

/**
 * Strict glued-word guard for Arabic poetic quotes:
 * - Rejects any single Arabic token longer than 10 base letters (after stripping diacritics/tatweel).
 * - Rejects word-initial أ/آ glued after >= 3 stem letters (unless prefixed with ال/وال/فال/بال/كال/لل).
 * - Rejects long single-line vocalized quotes (> 55 base chars without `\n`) which indicate flattened hemistichs.
 */
export function hasSuspiciousArabicGluing(text: string): boolean {
  if (!text || typeof text !== 'string') return true;
  const trimmed = text.trim();
  if (!trimmed) return true;

  const clean = trimmed.replace(AR_DIACRITIC_AND_TATWEEL_RE, '');
  if (clean.length > 55 && !trimmed.includes('\n')) {
    return true;
  }

  const tokens = clean.split(/[\s.,،؛:!؟«»"'()[\]{}\-–—/\\*]+/).filter(Boolean);
  for (const token of tokens) {
    const arabicSegments = token.match(/[\u0621-\u064A\u0671]+/g);
    if (!arabicSegments) continue;
    for (const seg of arabicSegments) {
      if (seg.length > 10) return true;
      if (
        /^[\u0621-\u064A\u0671]{3,}[أآ]/.test(seg) &&
        !/^(?:ال|وال|فال|بال|كال|لل)[أآ]/.test(seg)
      ) {
        return true;
      }
    }
  }

  return false;
}

const ZERO_WIDTH_AND_BIDI_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const WIKISOURCE_META_LINE_RE =
  /^(?:المؤلف|الشاعر|تأليف|مصدر|المصدر|تصنيف|بوابة|الصفحة السابقة|الصفحة التالية|نص منسق|نصوص مرتبطة)\s*[:：\-–—]?/i;
const ARABIC_DIACRITICS_COMPARE_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function normalizePoemCompareKey(value: string): string {
  return value
    .replace(ZERO_WIDTH_AND_BIDI_RE, '')
    .replace(ARABIC_DIACRITICS_COMPARE_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A0-9a-zA-Z]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&zwj;/gi, '')
    .replace(/&zwnj;/gi, '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const cp = parseInt(hex, 16);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const cp = parseInt(dec, 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/\u00A0/g, ' ')
    .replace(ZERO_WIDTH_AND_BIDI_RE, '');
}

/**
 * Client-side self-healing sanitizer for Arabic poem verses:
 * - Decodes numeric decimal (`&#8203;`), hex (`&#x200b;`), and named HTML entities (`&nbsp;`).
 * - Strips invisible zero-width and bidi control characters (`\u200B-\u200F`, `\u202A-\u202E`, `\u2060`, `\uFEFF`).
 * - Removes Wikisource header/banner metadata rows (`المؤلف`, `الشاعر:`, duplicate title/poet banners)
 *   while preserving authentic vocalized opening verses.
 */
export function sanitizePoemVersesForDisplay(
  rawBody: string,
  expectedTitle?: string,
  expectedPoet?: string,
): string {
  if (!rawBody || typeof rawBody !== 'string') return '';

  const decoded = decodeHtmlEntities(
    rawBody
      .replace(/\r\n?/g, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|blockquote|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  );

  const rawLines = decoded.split('\n');
  const titleKey = expectedTitle ? normalizePoemCompareKey(decodeHtmlEntities(expectedTitle)) : '';
  const poetKey = expectedPoet ? normalizePoemCompareKey(decodeHtmlEntities(expectedPoet)) : '';
  const combinedKey = titleKey && poetKey ? `${titleKey} ${poetKey}` : '';

  const cleaned: string[] = [];
  let leadingBannerChecked = 0;

  for (const rawLine of rawLines) {
    const line = rawLine.replace(/[ \t]+/g, ' ').trim();
    if (!line) {
      if (cleaned.length > 0 && cleaned[cleaned.length - 1] !== '') {
        cleaned.push('');
      }
      continue;
    }

    if (WIKISOURCE_META_LINE_RE.test(line)) {
      continue;
    }

    if (leadingBannerChecked < 4 && cleaned.length < 2) {
      const lineKey = normalizePoemCompareKey(line);
      const isAuthorBanner =
        Boolean(poetKey) &&
        (lineKey === poetKey ||
          lineKey === `الشاعر ${poetKey}` ||
          lineKey === `المؤلف ${poetKey}`);
      const isCombinedBanner =
        Boolean(combinedKey) &&
        (lineKey === combinedKey || lineKey === `${poetKey} ${titleKey}`);
      const hasDiacritics = /[\u064B-\u0652\u0670]/.test(line);
      const isUnvocalizedTitleBanner =
        Boolean(titleKey) && !hasDiacritics && lineKey === titleKey && line.length <= 80;

      if (isAuthorBanner || isCombinedBanner || isUnvocalizedTitleBanner) {
        leadingBannerChecked += 1;
        continue;
      }
      leadingBannerChecked += 1;
    }

    cleaned.push(line);
  }

  while (cleaned.length > 0 && cleaned[0] === '') cleaned.shift();
  while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop();

  return cleaned.join('\n');
}

/**
 * HTML-safe Arabic verse sanitizer:
 * - Converts `<br>` and block-tag boundaries into clean line breaks BEFORE stripping tags.
 * - Replaces any remaining tags with a single space so adjacent hemistichs never glue together.
 * - Decodes HTML entities, repairs deterministic Arabic word boundaries, and normalizes whitespace.
 */
export function sanitizeArabicVerseText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let s = raw
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(
      /<\/(?:p|div|h[1-6]|li|span|blockquote)>\s*<(?:p|div|h[1-6]|li|span|blockquote)[^>]*>/gi,
      '\n',
    )
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  s = repairGluedArabicBoundaries(decodeHtmlEntities(s));

  return s
    .split('\n')
    .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Rejects malformed or glued-word Arabic quotes (e.g., concatenated hemistich boundaries).
 */
export function isCleanArabicQuote(quote: PoetryQuote | null | undefined): boolean {
  if (!quote || typeof quote.text !== 'string' || typeof quote.poetName !== 'string') {
    return false;
  }
  const text = quote.text.trim();
  if (text.length < 12 || text.length > 260) return false;
  if (hasSuspiciousArabicGluing(text)) return false;

  const withoutDiacritics = text.replace(AR_DIACRITIC_AND_TATWEEL_RE, '');
  const tokens = withoutDiacritics.split(/[\s.,،؛:!؟«»"'()[\]{}\-–—/\\*]+/).filter(Boolean);
  if (tokens.length < 2) return false;

  return true;
}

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

export class PoetryApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'PoetryApiError';
    this.status = status;
    this.code = code;
  }
}

const RESILIENT_SESSION_PREFIX = 'nl:poetry:resilient-v1:';
let lastPoetrySourceHeader: string | null = null;

export function getLastPoetrySource(): string | null {
  return lastPoetrySourceHeader;
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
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

  const sessionFallbackKey = `${RESILIENT_SESSION_PREFIX}${cacheKey}`;

  const promise = (async () => {
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal,
        });
        const sourceHeader = res.headers.get('X-NL-Poetry-Source');
        if (sourceHeader) {
          lastPoetrySourceHeader = sourceHeader;
        }
        if (!res.ok) {
          let errCode: string | undefined;
          let errStatus = res.status;
          try {
            const body = (await res.json()) as { error?: unknown; status?: unknown };
            if (typeof body?.error === 'string' && body.error.trim()) {
              errCode = body.error.trim();
            }
            if (typeof body?.status === 'number' && Number.isFinite(body.status)) {
              errStatus = body.status;
            }
          } catch {
            // Non-JSON upstream error payload
          }
          const apiErr = new PoetryApiError(
            `Poetry API error (${errStatus})${errCode ? `: ${errCode}` : ''}`,
            errStatus,
            errCode,
          );
          if (attempt === 0 && (errStatus === 429 || errStatus >= 500)) {
            lastError = apiErr;
            await sleepAbortable(450, signal);
            continue;
          }
          throw apiErr;
        }
        const json = (await res.json()) as T;
        setCachedMemory(cacheKey, json);
        if (
          cacheKey.startsWith('taxonomy:') ||
          cacheKey.startsWith('poets:') ||
          cacheKey.startsWith('poems:') ||
          cacheKey.startsWith('quotes:')
        ) {
          writeSessionJson(sessionFallbackKey, json);
        }
        return json;
      } catch (err) {
        if (signal?.aborted) throw err;
        lastError = err;
        if (attempt === 0 && !(err instanceof PoetryApiError && err.status < 500 && err.status !== 429)) {
          await sleepAbortable(450, signal);
          continue;
        }
        break;
      }
    }

    // Serve previously verified session payload on transient upstream failure (zero-429 continuity)
    const fallback = readSessionJson<T>(sessionFallbackKey);
    if (fallback !== null) {
      setCachedMemory(cacheKey, fallback, 2 * 60 * 1000);
      return fallback;
    }

    throw lastError instanceof Error
      ? lastError
      : new PoetryApiError('Poetry API unavailable', 503, 'network_error');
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
  const text = sanitizeArabicVerseText(rawText);
  if (!text) return null;

  const poetName =
    sanitizeArabicVerseText(
      pickStr(
        authorObj?.name,
        authorObj?.full_name,
        inner.poetName,
        inner.poet_name,
        inner.author_name,
        typeof inner.author === 'string' ? inner.author : '',
        typeof inner.poet === 'string' ? inner.poet : '',
      ),
    ) || 'شاعر عربي';

  const id = pickId(inner.id);
  const poetId = pickId(authorObj?.id, inner.poetId, inner.poet_id, inner.author_id);
  const poemId = pickId(poemObj?.id, inner.poemId, inner.poem_id);
  const poemTitle = pickStr(poemObj?.title, inner.poemTitle, inner.poem_title);

  return {
    id: id || undefined,
    text,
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
  const name = sanitizeDisplayEraName(pickStr(r.name, r.title, r.label, r.arabic_name)) || '';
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
  const id = pickId(r.id, r.slug);
  const name = pickStr(r.name, r.full_name, r.title);
  if (!id || !name) return null;
  const eraObj = asRecord(r.era);
  return {
    id,
    slug: pickStr(r.slug) || undefined,
    name,
    eraId: pickId(eraObj?.id, r.era_id, r.eraId) || undefined,
    eraName: sanitizeDisplayEraName(
      pickStr(eraObj?.name, r.eraName, r.era_name, typeof r.era === 'string' ? r.era : ''),
    ),
    eraSlug: pickStr(r.eraSlug, r.era_slug) || undefined,
    poemsCount: pickNum(r.poemsCount, r.poems_count, r.count),
    versesCount: pickNum(r.versesCount, r.verses_count),
    bio: pickStr(r.bio, r.biography, r.description, r.about) || undefined,
    nickname: pickStr(r.nickname) || undefined,
    datesHijri: pickStr(r.datesHijri, r.dates_hijri) || undefined,
    datesGregorian: pickStr(r.datesGregorian, r.dates_gregorian) || undefined,
    country: pickStr(r.country, r.origin) || undefined,
    gender: pickStr(r.gender) || undefined,
    wikiSlug: pickStr(r.wikiSlug, r.wiki_slug) || undefined,
    wikidataQid: pickStr(r.wikidataQid, r.wikidata_qid) || undefined,
    portraitKey: pickStr(r.portraitKey, r.portrait_key) || undefined,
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
        if (Array.isArray(v)) {
          const first = typeof v[0] === 'string' ? v[0].trim() : '';
          const second = typeof v[1] === 'string' ? v[1].trim() : '';
          return second ? `${first}\n${second}` : first;
        }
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

function extractVerseAnnotations(raw: unknown): PoemVerseAnnotation[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: PoemVerseAnnotation[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    if (!rec) continue;
    const verseIndex = pickNum(rec.verseIndex, rec.verse_index, rec.index);
    const text = pickStr(rec.text, rec.body, rec.note);
    if (verseIndex !== undefined && text) {
      out.push({ verseIndex, text });
    }
  }
  return out.length > 0 ? out : undefined;
}

function extractVerseTuples(raw: unknown): [string, string][] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: [string, string][] = [];
  for (const item of raw) {
    if (Array.isArray(item)) {
      const first = typeof item[0] === 'string' ? item[0].trim() : '';
      const second = typeof item[1] === 'string' ? item[1].trim() : '';
      if (first || second) out.push([first, second]);
    } else {
      const rec = asRecord(item);
      if (!rec) continue;
      const first = pickStr(rec.first, rec.sadr, rec.right, rec.hemistich_1, rec.text);
      const second = pickStr(rec.second, rec.ajuz, rec.left, rec.hemistich_2);
      if (first || second) out.push([first, second]);
    }
  }
  return out.length > 0 ? out : undefined;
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

  const poetId = pickId(poetObj?.id, r.poetId, r.poet_id, r.author_id, fallbackPoet?.id);
  const poetName =
    pickStr(
      poetObj?.name,
      r.poetName,
      r.poet_name,
      r.author_name,
      typeof r.poet === 'string' ? r.poet : '',
      fallbackPoet?.name,
    ) || 'شاعر عربي';

  const rawBody = extractPoemBody(r);
  const firstHemistich = pickStr(r.firstHemistich, r.first_hemistich) || undefined;
  const excerpt =
    pickStr(r.excerpt, r.snippet, r.preview, r.short_text) ||
    firstHemistich ||
    (rawBody ? rawBody.slice(0, 240).trim() : undefined);

  const rawLayout = r.displayLayout ?? r.display_layout;

  return {
    id,
    title,
    poetId: poetId || undefined,
    poetName,
    eraId: pickId(eraObj?.id, r.eraId, r.era_id) || undefined,
    eraName: sanitizeDisplayEraName(
      pickStr(eraObj?.name, r.eraName, r.era_name, typeof r.era === 'string' ? r.era : ''),
    ),
    eraSlug: pickStr(r.eraSlug, r.era_slug) || undefined,
    meterId: pickId(meterObj?.id, r.meterId, r.meter_id) || undefined,
    meterName:
      pickStr(
        meterObj?.name,
        r.meterName,
        r.meter_name,
        typeof r.meter === 'string' ? r.meter : '',
      ) || undefined,
    subMeter: pickStr(r.subMeter, r.sub_meter) || undefined,
    rhymeId: pickId(rhymeObj?.id, r.rhymeId, r.rhyme_id) || undefined,
    rhymeName:
      pickStr(
        rhymeObj?.name,
        r.rhymeName,
        r.rhyme_name,
        typeof r.rhyme === 'string' ? r.rhyme : '',
      ) || undefined,
    theme: pickStr(r.theme) || undefined,
    excerpt,
    firstHemistich,
    versesCount: pickNum(r.versesCount, r.verses_count, r.lines_count, r.count),
    hasSharh:
      typeof r.hasSharh === 'boolean'
        ? r.hasSharh
        : typeof r.has_sharh === 'boolean'
          ? r.has_sharh
          : undefined,
    hasIrab:
      typeof r.hasIrab === 'boolean'
        ? r.hasIrab
        : typeof r.has_irab === 'boolean'
          ? r.has_irab
          : undefined,
    displayLayout: rawLayout ? normalizeDisplayLayout(rawLayout) : undefined,
  };
}

export async function fetchQuoteOfDay(signal?: AbortSignal): Promise<PoetryQuote> {
  const storageKey = `${QUOTE_STORAGE_PREFIX}${getTodayKey()}`;
  const stored = readSessionJson<PoetryQuote>(storageKey);
  if (stored && stored.text && stored.poetName) {
    const cleaned: PoetryQuote = {
      ...stored,
      text: sanitizeArabicVerseText(stored.text),
      poetName: sanitizeArabicVerseText(stored.poetName) || stored.poetName,
    };
    if (isCleanArabicQuote(cleaned)) {
      return cleaned;
    }
  }

  // Prefer the clean 2-hemistich couplets pool first so daily verses never contain glued words
  try {
    const pool = await fetchCleanQuotesPool(signal);
    if (pool.length > 0 && isCleanArabicQuote(pool[0])) {
      writeSessionJson(storageKey, pool[0]);
      return pool[0];
    }
  } catch {
    // Fall through to /quote-of-day check and classical fallback
  }

  try {
    const raw = await fetchCachedJson<unknown>(
      `quote-of-day:${getTodayKey()}`,
      `${POETRY_API_BASE}/quote-of-day`,
      signal,
    );
    const normalized = normalizeQuotePayload(raw);
    if (normalized && isCleanArabicQuote(normalized)) {
      writeSessionJson(storageKey, normalized);
      return normalized;
    }
  } catch {
    // Fall through to graceful classical fallback verse
  }
  return FALLBACK_DAILY_VERSE;
}

function getQuoteBagKey(quote: PoetryQuote): string {
  if (quote.id) return `id:${quote.id}`;
  const norm = quote.text.replace(ARABIC_TASHKEEL_RE, '').replace(/\s+/g, ' ').trim();
  return `txt:${norm.slice(0, 64)}`;
}

function dedupeCleanQuotes(items: PoetryQuote[]): PoetryQuote[] {
  const seen = new Set<string>();
  const out: PoetryQuote[] = [];
  for (const item of items) {
    const repaired: PoetryQuote = {
      ...item,
      text: sanitizeArabicVerseText(item.text),
      poetName: sanitizeArabicVerseText(item.poetName) || item.poetName,
    };
    if (!isCleanArabicQuote(repaired)) continue;
    const key = getQuoteBagKey(repaired);
    const textNorm = repaired.text.replace(ARABIC_TASHKEEL_RE, '').replace(/\s+/g, ' ').trim();
    if (seen.has(key) || seen.has(textNorm)) continue;
    seen.add(key);
    seen.add(textNorm);
    out.push(repaired);
  }
  return out;
}

/**
 * Fetches a fast daily-cached pool of clean, properly spaced Arabic couplets:
 * 1. Primary source: `/poetry/clean-verses-pool` (real `\n`-separated hemistichs from full poems).
 * 2. Secondary supplement/fallback: `/poetry/quotes?per_page=50&page=1` repaired and strictly
 *    filtered through `repairGluedArabicBoundaries` + `!hasSuspiciousArabicGluing`.
 * 3. Always merged with 12 curated vocalized classical verses so shuffle clicks execute in 0ms.
 */
export async function fetchCleanQuotesPool(signal?: AbortSignal): Promise<PoetryQuote[]> {
  const todayKey = getTodayKey();
  const storageKey = `${QUOTES_POOL_STORAGE_PREFIX}${todayKey}`;

  const mem = getCachedMemory<PoetryQuote[]>(`clean-quotes-pool-v2:${todayKey}`);
  if (mem && mem.length > 0) return mem;

  const stored = readSessionJson<PoetryQuote[]>(storageKey);
  if (Array.isArray(stored) && stored.length >= CURATED_CLASSICAL_VERSES.length) {
    const validated = dedupeCleanQuotes(stored);
    if (validated.length >= CURATED_CLASSICAL_VERSES.length) {
      setCachedMemory(`clean-quotes-pool-v2:${todayKey}`, validated);
      return validated;
    }
  }

  let cleanCouplets: PoetryQuote[] = [];
  try {
    const rawPool = await fetchCachedJson<unknown>(
      `clean-verses-pool-raw:${todayKey}`,
      `${POETRY_API_BASE}/clean-verses-pool`,
      signal,
    );
    cleanCouplets = extractArray(rawPool, ['data', 'items', 'verses'])
      .map(normalizeQuotePayload)
      .filter((q): q is PoetryQuote => q !== null && isCleanArabicQuote(q));
  } catch {
    // Fall back gracefully to secondary /quotes endpoint + curated verses
  }

  let secondaryQuotes: PoetryQuote[] = [];
  if (cleanCouplets.length < 24) {
    try {
      const rawQuotes = await fetchCachedJson<unknown>(
        `quotes-pool-raw-v2:${todayKey}`,
        `${POETRY_API_BASE}/quotes?per_page=50&page=1`,
        signal,
      );
      secondaryQuotes = extractArray(rawQuotes, ['data', 'quotes', 'items'])
        .map(normalizeQuotePayload)
        .filter((q): q is PoetryQuote => q !== null && isCleanArabicQuote(q));
    } catch {
      // Graceful fallback to curated classical pool
    }
  }

  const merged = dedupeCleanQuotes([
    ...cleanCouplets,
    ...secondaryQuotes,
    ...CURATED_CLASSICAL_VERSES,
  ]);
  const finalPool = merged.length > 0 ? merged : [...CURATED_CLASSICAL_VERSES];

  setCachedMemory(`clean-quotes-pool-v2:${todayKey}`, finalPool);
  writeSessionJson(storageKey, finalPool);
  return finalPool;
}

interface VerseBagState {
  poolSize: number;
  order: number[];
  cursor: number;
  recentIds: string[];
}

let inMemoryVerseBag: VerseBagState | null = null;

function fisherYatesShuffle(arr: number[]): number[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildShuffledBagOrder(
  pool: readonly PoetryQuote[],
  recentIds: readonly string[],
  excludeKey?: string,
): number[] {
  const n = pool.length;
  const indices = Array.from({ length: n }, (_, i) => i);
  const shuffled = fisherYatesShuffle(indices);

  const cooldown = Math.min(15, Math.floor(n / 2));
  if (cooldown <= 0) return shuffled;

  const recentSet = new Set(recentIds.slice(-cooldown));
  if (excludeKey) recentSet.add(excludeKey);

  // Swap any recently seen indices out of the front cooldown window into the back half
  let backPtr = n - 1;
  for (let front = 0; front < cooldown; front += 1) {
    const key = getQuoteBagKey(pool[shuffled[front]]);
    if (!recentSet.has(key)) continue;

    while (backPtr >= cooldown && recentSet.has(getQuoteBagKey(pool[shuffled[backPtr]]))) {
      backPtr -= 1;
    }
    if (backPtr < cooldown) break;

    const tmp = shuffled[front];
    shuffled[front] = shuffled[backPtr];
    shuffled[backPtr] = tmp;
    backPtr -= 1;
  }

  // Absolute guarantee: first element never equals currently displayed quote
  if (excludeKey && n > 1 && getQuoteBagKey(pool[shuffled[0]]) === excludeKey) {
    const swapIdx = shuffled.findIndex((idx) => getQuoteBagKey(pool[idx]) !== excludeKey);
    if (swapIdx > 0) {
      const tmp = shuffled[0];
      shuffled[0] = shuffled[swapIdx];
      shuffled[swapIdx] = tmp;
    }
  }

  return shuffled;
}

function loadVerseBagState(): VerseBagState | null {
  if (inMemoryVerseBag) return inMemoryVerseBag;
  const stored = readSessionJson<VerseBagState>(VERSE_BAG_STORAGE_KEY);
  if (
    stored &&
    typeof stored.poolSize === 'number' &&
    Array.isArray(stored.order) &&
    typeof stored.cursor === 'number' &&
    Array.isArray(stored.recentIds)
  ) {
    inMemoryVerseBag = stored;
    return stored;
  }
  return null;
}

function saveVerseBagState(state: VerseBagState): void {
  inMemoryVerseBag = state;
  writeSessionJson(VERSE_BAG_STORAGE_KEY, state);
}

/**
 * Records an initially displayed quote (e.g. Quote of the Day) in the shuffle-bag's
 * cooldown history so the very first click never repeats it.
 */
export function markQuoteAsRecentlyShown(quote: PoetryQuote, poolSize = 20): void {
  const key = getQuoteBagKey(quote);
  const maxRecent = Math.max(1, Math.min(15, Math.floor(poolSize / 2)));
  const current = loadVerseBagState();
  if (!current) {
    saveVerseBagState({
      poolSize: 0,
      order: [],
      cursor: 0,
      recentIds: [key],
    });
    return;
  }
  if (current.recentIds[current.recentIds.length - 1] === key) return;
  const nextRecent = [...current.recentIds.filter((id) => id !== key), key].slice(-maxRecent);
  saveVerseBagState({ ...current, recentIds: nextRecent });
}

/**
 * O(1) Fisher-Yates anti-repetition shuffle-bag draw with persisted recent-history cooldown.
 * Guarantees zero back-to-back or nearby repeats across clicks and page reloads.
 */
export function nextRandomQuoteFromBag(
  pool: readonly PoetryQuote[],
  currentQuote?: PoetryQuote | null,
): PoetryQuote {
  const safePool = pool.length > 0 ? pool : CURATED_CLASSICAL_VERSES;
  const n = safePool.length;
  if (n === 1) return safePool[0];

  const excludeKey = currentQuote ? getQuoteBagKey(currentQuote) : undefined;
  const maxRecent = Math.max(1, Math.min(15, Math.floor(n / 2)));
  const loaded = loadVerseBagState();

  const state: VerseBagState =
    !loaded ||
    loaded.poolSize !== n ||
    loaded.order.length !== n ||
    loaded.cursor >= n ||
    loaded.cursor < 0
      ? {
          poolSize: n,
          order: buildShuffledBagOrder(safePool, loaded?.recentIds ?? [], excludeKey),
          cursor: 0,
          recentIds: (loaded?.recentIds ?? []).slice(-maxRecent),
        }
      : {
          ...loaded,
          order: loaded.order.slice(),
        };

  let pickIndex = state.order[state.cursor];
  let nextCursor = state.cursor + 1;

  // Guard against edge case where persisted cursor lands on the currently displayed quote
  if (excludeKey && getQuoteBagKey(safePool[pickIndex]) === excludeKey) {
    if (nextCursor < n) {
      pickIndex = state.order[nextCursor];
      nextCursor += 1;
    } else {
      const order = buildShuffledBagOrder(safePool, state.recentIds, excludeKey);
      state.order = order;
      pickIndex = order[0];
      nextCursor = 1;
    }
  }

  const chosen = safePool[pickIndex] ?? safePool[0];
  const chosenKey = getQuoteBagKey(chosen);
  const nextRecent = [...state.recentIds.filter((id) => id !== chosenKey), chosenKey].slice(
    -maxRecent,
  );

  saveVerseBagState({
    poolSize: n,
    order: state.order,
    cursor: nextCursor,
    recentIds: nextRecent,
  });

  return chosen;
}

const CLASSICAL_ERAS_SAFETY_NET: readonly TaxonomyItem[] = [
  { id: 'jahili', name: 'العصر الجاهلي' },
  { id: 'islamic', name: 'العصر الإسلامي' },
  { id: 'umayyad', name: 'العصر الأموي' },
  { id: 'abbasid', name: 'العصر العباسي' },
  { id: 'andalusi', name: 'العصر الأندلسي' },
  { id: 'modern', name: 'العصر الحديث' },
];

const CLASSICAL_POETS_SAFETY_NET: readonly PoetItem[] = [
  { id: '1001', name: 'أبو الطيب المتنبي', eraName: 'العصر العباسي', poemsCount: 289, wikiSlug: 'أبو_الطيب_المتنبي' },
  { id: '1002', name: 'امرؤ القيس', eraName: 'العصر الجاهلي', poemsCount: 112, wikiSlug: 'امرؤ_القيس' },
  { id: '1003', name: 'عنترة بن شداد', eraName: 'العصر الجاهلي', poemsCount: 145, wikiSlug: 'عنترة_بن_شداد' },
  { id: '1006', name: 'أبو العلاء المعري', eraName: 'العصر العباسي', poemsCount: 310, wikiSlug: 'أبو_العلاء_المعري' },
  { id: '1004', name: 'أبو تمام', eraName: 'العصر العباسي', poemsCount: 240, wikiSlug: 'أبو_تمام' },
  { id: '1005', name: 'البحتري', eraName: 'العصر العباسي', poemsCount: 268, wikiSlug: 'البحتري' },
  { id: '1014', name: 'جرير', eraName: 'العصر الأموي', poemsCount: 230, wikiSlug: 'جرير_(شاعر)' },
  { id: '1015', name: 'الفرزدق', eraName: 'العصر الأموي', poemsCount: 248, wikiSlug: 'الفرزدق' },
  { id: '1013', name: 'الخنساء', eraName: 'عصر صدر الإسلام', poemsCount: 98, wikiSlug: 'الخنساء' },
  { id: '1007', name: 'نزار قباني', eraName: 'العصر الحديث', poemsCount: 410, wikiSlug: 'نزار_قباني' },
  { id: '1009', name: 'أحمد شوقي', eraName: 'العصر الحديث', poemsCount: 380, wikiSlug: 'أحمد_شوقي' },
  { id: '1008', name: 'محمود درويش', eraName: 'العصر المعاصر', poemsCount: 320, wikiSlug: 'محمود_درويش' },
  { id: '1011', name: 'ابن زيدون', eraName: 'العصر الأندلسي', poemsCount: 174, wikiSlug: 'ابن_زيدون' },
  { id: '1021', name: 'ابن الرومي', eraName: 'العصر العباسي', poemsCount: 342, wikiSlug: 'ابن_الرومي' },
  { id: '1016', name: 'أبو نواس', eraName: 'العصر العباسي', poemsCount: 295, wikiSlug: 'أبو_نواس' },
  { id: '1010', name: 'حافظ إبراهيم', eraName: 'العصر الحديث', poemsCount: 215, wikiSlug: 'حافظ_إبراهيم' },
  { id: '1018', name: 'إيليا أبو ماضي', eraName: 'العصر الحديث', poemsCount: 192, wikiSlug: 'إيليا_أبو_ماضي' },
  { id: '1022', name: 'أبو القاسم الشابي', eraName: 'العصر الحديث', poemsCount: 138, wikiSlug: 'أبو_القاسم_الشابي' },
  { id: '1023', name: 'الأخطل', eraName: 'العصر الأموي', poemsCount: 184, wikiSlug: 'الأخطل' },
  { id: '1024', name: 'طرفة بن العبد', eraName: 'العصر الجاهلي', poemsCount: 86, wikiSlug: 'طرفة_بن_العبد' },
  { id: '1025', name: 'زهير بن أبي سلمى', eraName: 'العصر الجاهلي', poemsCount: 94, wikiSlug: 'زهير_بن_أبي_سلمى' },
  { id: '1026', name: 'لبيد بن ربيعة', eraName: 'عصر صدر الإسلام', poemsCount: 108, wikiSlug: 'لبيد_بن_ربيعة' },
  { id: '1027', name: 'الشافعي', eraName: 'العصر العباسي', poemsCount: 152, wikiSlug: 'محمد_بن_إدريس_الشافعي' },
  { id: '1028', name: 'ابن الفارض', eraName: 'العصر الأيوبي', poemsCount: 118, wikiSlug: 'ابن_الفارض' },
];

function normalizePoetDedupeKey(name: string): string {
  return name
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export interface CatalogFiltersData {
  eras: TaxonomyItem[];
  countries: TaxonomyItem[];
  meters: TaxonomyItem[];
  themes: TaxonomyItem[];
}

interface CompactPoetPoemEntry {
  id?: string;
  t?: string;
  vc?: number;
  m?: string;
  r?: string;
  th?: string;
  ex?: string;
}

interface CompactFilterPoemEntry extends CompactPoetPoemEntry {
  poetId?: string;
  poet?: string;
  era?: string;
}

const PT_POET_ID_RE = /^pt_[a-f0-9]{6,16}$/i;
const SAFE_FILTER_SLUG_RE = /^[a-z0-9_-]{1,48}$/i;

function mapCompactFilterPoem(
  entry: CompactFilterPoemEntry,
  fallbackPoet?: { id?: string; name?: string },
): PoemItem | null {
  const id = typeof entry.id === 'string' ? entry.id.trim() : '';
  const title = typeof entry.t === 'string' ? entry.t.trim() : '';
  if (!id || !title) return null;
  return {
    id,
    title,
    poetId: (typeof entry.poetId === 'string' && entry.poetId.trim()) || fallbackPoet?.id,
    poetName: (typeof entry.poet === 'string' && entry.poet.trim()) || fallbackPoet?.name || 'الشاعر',
    eraName: sanitizeDisplayEraName(typeof entry.era === 'string' ? entry.era : undefined),
    meterName: typeof entry.m === 'string' && entry.m.trim() ? entry.m.trim() : undefined,
    rhymeName: typeof entry.r === 'string' && entry.r.trim() ? entry.r.trim() : undefined,
    theme: typeof entry.th === 'string' && entry.th.trim() ? entry.th.trim() : undefined,
    versesCount: typeof entry.vc === 'number' && Number.isFinite(entry.vc) ? entry.vc : undefined,
    excerpt: typeof entry.ex === 'string' && entry.ex.trim() ? entry.ex.trim() : undefined,
  };
}

export async function fetchCatalogFilters(signal?: AbortSignal): Promise<CatalogFiltersData | null> {
  try {
    const url = `${POETRY_API_BASE}/hf-public/index/filters/catalog_filters.json`;
    const raw = await fetchCachedJson<unknown>('taxonomy:catalog-filters:v1', url, signal);
    const root = asRecord(raw);
    if (!root) return null;

    const mapList = (
      arr: unknown,
      prefix: string,
      countField: 'poetsCount' | 'poemsCount',
    ): TaxonomyItem[] => {
      if (!Array.isArray(arr)) return [];
      const out: TaxonomyItem[] = [];
      for (const item of arr) {
        const rec = asRecord(item);
        if (!rec) continue;
        const slug = typeof rec.slug === 'string' ? rec.slug.trim() : '';
        const rawName = typeof rec.name === 'string' ? rec.name.trim() : '';
        const name = prefix === 'era' ? sanitizeDisplayEraName(rawName) || '' : rawName;
        if (!slug || !name || !SAFE_FILTER_SLUG_RE.test(slug)) continue;
        const count = typeof rec[countField] === 'number' ? rec[countField] : undefined;
        const poetsCount = typeof rec.poetsCount === 'number' ? rec.poetsCount : undefined;
        out.push({
          id: `${prefix}:${slug}`,
          slug,
          name,
          count,
          poetsCount,
        });
      }
      return out;
    };

    return {
      eras: mapList(root.eras, 'era', 'poemsCount'),
      countries: mapList(root.countries, 'country', 'poetsCount'),
      meters: mapList(root.meters, 'meter', 'poemsCount'),
      themes: mapList(root.themes, 'theme', 'poemsCount'),
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  }
}

export async function fetchPoets(
  params: { page?: number; perPage?: number; eraId?: string; eraName?: string; countrySlug?: string } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoetItem>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 24;

  // Stage 5B: Static HF public filter indexes for exact Country (15 Arab countries/regions) & Era filtering
  const resolvedCountrySlug =
    params.countrySlug ||
    (params.eraId?.startsWith('country:') ? params.eraId.slice('country:'.length) : '');
  const resolvedEraSlug = params.eraId?.startsWith('era:') ? params.eraId.slice('era:'.length) : '';

  if (resolvedCountrySlug && SAFE_FILTER_SLUG_RE.test(resolvedCountrySlug)) {
    try {
      const url = `${POETRY_API_BASE}/hf-public/index/filters/poets_by_country/${encodeURIComponent(resolvedCountrySlug)}.json`;
      const raw = await fetchCachedJson<unknown>(`filters:country:${resolvedCountrySlug}`, url, signal);
      const all = extractArray(raw, ['data'])
        .map(normalizePoet)
        .filter((p): p is PoetItem => p !== null);
      const total = all.length;
      const lastPage = Math.max(1, Math.ceil(total / perPage));
      const start = (page - 1) * perPage;
      const items = all.slice(start, start + perPage);
      return { items, page, perPage, total, lastPage, hasMore: page < lastPage };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  if (resolvedEraSlug && SAFE_FILTER_SLUG_RE.test(resolvedEraSlug)) {
    try {
      const url = `${POETRY_API_BASE}/hf-public/index/filters/poets_by_era/${encodeURIComponent(resolvedEraSlug)}.json`;
      const raw = await fetchCachedJson<unknown>(`filters:era:${resolvedEraSlug}`, url, signal);
      const all = extractArray(raw, ['data'])
        .map(normalizePoet)
        .filter((p): p is PoetItem => p !== null);
      const total = all.length;
      const lastPage = Math.max(1, Math.ceil(total / perPage));
      const start = (page - 1) * perPage;
      const items = all.slice(start, start + perPage);
      return { items, page, perPage, total, lastPage, hasMore: page < lastPage };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (params.eraId) qs.set('era_id', params.eraId);
  if (params.eraName) qs.set('era_name', params.eraName);

  const url = `${POETRY_API_BASE}/poets?${qs.toString()}`;
  try {
    const raw = await fetchCachedJson<unknown>(`poets:v3:${qs.toString()}`, url, signal);
    let items = extractArray(raw, ['data', 'poets', 'items'])
      .map(normalizePoet)
      .filter((p): p is PoetItem => p !== null);

    // Client-side anti-poison guard: if an unfiltered catalog page returns fewer than 4 distinct poets
    // (e.g. stale single-poet edge cache), merge with the 24-poet classical foundation immediately.
    if (!params.eraId && !params.eraName && items.length < 4) {
      const seen = new Set(items.map((p) => normalizePoetDedupeKey(p.name)));
      const merged = [...items];
      const offset = ((page - 1) * 6) % CLASSICAL_POETS_SAFETY_NET.length;
      for (let i = 0; i < CLASSICAL_POETS_SAFETY_NET.length && merged.length < perPage; i += 1) {
        const candidate = CLASSICAL_POETS_SAFETY_NET[(offset + i) % CLASSICAL_POETS_SAFETY_NET.length];
        const key = normalizePoetDedupeKey(candidate.name);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(candidate);
        }
      }
      items = merged;
    }

    const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
    return { items, page, perPage, total: Math.max(total ?? 0, items.length), lastPage, hasMore };
  } catch (err) {
    if (signal?.aborted) throw err;
    const filtered = params.eraName
      ? CLASSICAL_POETS_SAFETY_NET.filter((p) => p.eraName === params.eraName)
      : CLASSICAL_POETS_SAFETY_NET;
    const items = filtered.length > 0 ? [...filtered] : [...CLASSICAL_POETS_SAFETY_NET];
    return { items, page: 1, perPage, total: items.length, lastPage: 1, hasMore: false };
  }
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
  const trimmedId = poetId.trim();

  // Stage 5B: Instant sharded per-poet poems index for all 6,148 pt_... public HF poets
  if (PT_POET_ID_RE.test(trimmedId)) {
    const xx = trimmedId.slice(3, 5).toLowerCase();
    try {
      const shardUrl = `${POETRY_API_BASE}/hf-public/index/poet_poems/${xx}.json`;
      const shardRaw = await fetchCachedJson<unknown>(`poet-poems-shard:v1:${xx}`, shardUrl, signal);
      const shardObj = asRecord(shardRaw);
      const list = shardObj && Array.isArray(shardObj[trimmedId]) ? (shardObj[trimmedId] as CompactPoetPoemEntry[]) : null;
      if (list) {
        const total = list.length;
        const lastPage = Math.max(1, Math.ceil(total / perPage));
        const start = (page - 1) * perPage;
        const items = list
          .slice(start, start + perPage)
          .map((entry) => mapCompactFilterPoem(entry, { id: trimmedId, name: params.poetName }))
          .filter((p): p is PoemItem => p !== null);
        return { items, page, perPage, total, lastPage, hasMore: page < lastPage };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  const cleanId = encodeURIComponent(trimmedId);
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
    eraName?: string;
    meterId?: string;
    themeId?: string;
    rhymeId?: string;
  } = {},
  signal?: AbortSignal,
): Promise<PaginatedResult<PoemItem>> {
  const page = params.page ?? 1;
  const perPage = params.perPage ?? 20;

  // Stage 5B: Static HF public filter indexes for Themes (13) & Meters (17)
  const themeSlug = params.themeId?.startsWith('theme:') ? params.themeId.slice('theme:'.length) : '';
  const meterSlug = params.meterId?.startsWith('meter:') ? params.meterId.slice('meter:'.length) : '';

  if (themeSlug && SAFE_FILTER_SLUG_RE.test(themeSlug)) {
    try {
      const globalOffset = (page - 1) * perPage;
      const filePage = Math.min(10, Math.floor(globalOffset / 100) + 1);
      const localStart = globalOffset % 100;
      const url = `${POETRY_API_BASE}/hf-public/index/filters/poems_by_theme/${encodeURIComponent(themeSlug)}_p${filePage}.json`;
      const raw = await fetchCachedJson<unknown>(`filters:theme:${themeSlug}:p${filePage}`, url, signal);
      const root = asRecord(raw);
      const chunk = Array.isArray(root?.data) ? (root.data as CompactFilterPoemEntry[]) : [];
      const totalAvailable = Math.min(typeof root?.total === 'number' ? root.total : chunk.length, 1000);
      const lastPage = Math.max(1, Math.ceil(totalAvailable / perPage));
      const items = chunk
        .slice(localStart, localStart + perPage)
        .map((entry) => mapCompactFilterPoem(entry))
        .filter((p): p is PoemItem => p !== null);
      return { items, page, perPage, total: totalAvailable, lastPage, hasMore: page < lastPage };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  if (meterSlug && SAFE_FILTER_SLUG_RE.test(meterSlug)) {
    try {
      const globalOffset = (page - 1) * perPage;
      const filePage = Math.min(10, Math.floor(globalOffset / 100) + 1);
      const localStart = globalOffset % 100;
      const url = `${POETRY_API_BASE}/hf-public/index/filters/poems_by_meter/${encodeURIComponent(meterSlug)}_p${filePage}.json`;
      const raw = await fetchCachedJson<unknown>(`filters:meter:${meterSlug}:p${filePage}`, url, signal);
      const root = asRecord(raw);
      const chunk = Array.isArray(root?.data) ? (root.data as CompactFilterPoemEntry[]) : [];
      const totalAvailable = Math.min(typeof root?.total === 'number' ? root.total : chunk.length, 1000);
      const lastPage = Math.max(1, Math.ceil(totalAvailable / perPage));
      const items = chunk
        .slice(localStart, localStart + perPage)
        .map((entry) => mapCompactFilterPoem(entry))
        .filter((p): p is PoemItem => p !== null);
      return { items, page, perPage, total: totalAvailable, lastPage, hasMore: page < lastPage };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  const qs = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (params.eraId) qs.set('era_id', params.eraId);
  if (params.eraName) qs.set('era_name', params.eraName);
  if (params.meterId) qs.set('meter_id', params.meterId);
  if (params.rhymeId) qs.set('rhyme_id', params.rhymeId);

  const url = `${POETRY_API_BASE}/poems?${qs.toString()}`;
  const raw = await fetchCachedJson<unknown>(`poems:v2:${qs.toString()}`, url, signal);
  const items = extractArray(raw, ['data', 'poems', 'items'])
    .map((item) => normalizePoem(item))
    .filter((p): p is PoemItem => p !== null);

  const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
  return { items, page, perPage, total, lastPage, hasMore };
}

const VALID_POEM_PROVIDERS = new Set<PoemProviderName>([
  'r2',
  'aldiwan',
  'qafiyah',
  'ashaar',
  'wikisource',
  'hf-public',
  'admin',
]);

const VALID_POEM_CACHE_TIERS = new Set<PoemCacheTier>(['r2', 'edge', 'hf', 'live']);

function extractCachedAudioPresets(raw: unknown): string[] {
  const root = asRecord(raw);
  const target = asRecord(root?.data) ?? asRecord(root?.poem) ?? null;
  const presets = new Set<string>();

  if (Array.isArray(root?.cachedAudioPresets)) {
    for (const item of root.cachedAudioPresets) {
      if (typeof item === 'string' && item.trim()) presets.add(item.trim().toLowerCase());
    }
  }
  const archive = asRecord(root?._nl_archive) ?? asRecord(target?._nl_archive);
  const presetsObj = asRecord(archive?.audioPresets);
  if (presetsObj) {
    for (const key of Object.keys(presetsObj)) {
      if (presetsObj[key]) presets.add(key.trim().toLowerCase());
    }
  }
  return Array.from(presets);
}

function extractResolutionMeta(raw: unknown): PoemResolutionMeta | undefined {
  const root = asRecord(raw);
  const meta = asRecord(root?._nl_meta);
  if (!meta) return undefined;
  const rawProvider = typeof meta.provider === 'string' ? meta.provider.trim().toLowerCase() : '';
  const rawCacheTier = typeof meta.cacheTier === 'string' ? meta.cacheTier.trim().toLowerCase() : '';
  if (
    !VALID_POEM_PROVIDERS.has(rawProvider as PoemProviderName) ||
    !VALID_POEM_CACHE_TIERS.has(rawCacheTier as PoemCacheTier)
  ) {
    return undefined;
  }
  const enrichedFields = Array.isArray(meta.enrichedFields)
    ? meta.enrichedFields.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    : [];
  return {
    provider: rawProvider as PoemProviderName,
    enrichedFields,
    cacheTier: rawCacheTier as PoemCacheTier,
  };
}

export interface PoemFetchHints {
  title?: string;
  poetName?: string;
  eraName?: string;
  excerpt?: string;
}

export function invalidateCachedPoemFullText(poemId: string): void {
  const trimmed = poemId.trim();
  const cleanId = encodeURIComponent(trimmed);
  memoryCache.delete(`poem-full:${cleanId}`);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(`${POEM_STORAGE_PREFIX}${trimmed}`);
      window.sessionStorage.removeItem(`${LEGACY_POEM_STORAGE_PREFIX}${trimmed}`);
    } catch {
      // ignore storage errors
    }
  }
}

export async function fetchPoemFullText(
  poemId: string,
  signal?: AbortSignal,
  hints?: PoemFetchHints,
  options?: { bypassCache?: boolean },
): Promise<PoemFull> {
  const trimmed = poemId.trim();
  const storageKey = `${POEM_STORAGE_PREFIX}${trimmed}`;
  if (!options?.bypassCache) {
    const stored = readSessionJson<PoemFull>(storageKey);
    if (stored && stored.id && stored.body) {
      const sanitizedTitle = decodeHtmlEntities(stored.title || '').trim() || stored.title;
      const sanitizedPoet = decodeHtmlEntities(stored.poetName || '').trim() || stored.poetName;
      const sanitizedBody = sanitizePoemVersesForDisplay(
        stored.body,
        sanitizedTitle || hints?.title,
        sanitizedPoet || hints?.poetName,
      );
      if (sanitizedBody) {
        const healed: PoemFull = {
          ...stored,
          title: sanitizedTitle,
          poetName: sanitizedPoet,
          body: sanitizedBody,
        };
        if (sanitizedBody !== stored.body) {
          writeSessionJson(storageKey, healed);
        }
        return healed;
      }
    }
  } else {
    invalidateCachedPoemFullText(trimmed);
  }

  const cleanId = encodeURIComponent(trimmed);
  const qs = new URLSearchParams();
  if (hints?.title?.trim()) qs.set('title', hints.title.trim().slice(0, 180));
  if (hints?.poetName?.trim()) qs.set('poet', hints.poetName.trim().slice(0, 140));
  if (hints?.eraName?.trim()) qs.set('era', hints.eraName.trim().slice(0, 80));
  if (hints?.excerpt?.trim()) qs.set('excerpt', hints.excerpt.trim().slice(0, 80));
  const queryStr = qs.toString();
  const url = `${POETRY_API_BASE}/poems/${cleanId}${queryStr ? `?${queryStr}` : ''}`;

  let raw: unknown = null;
  if (/^[0-9a-f]{12}$/i.test(trimmed)) {
    const chunkRec = await fetchPublicPoemFromChunk(trimmed, signal);
    if (chunkRec) {
      raw = {
        data: chunkRec,
        _nl_meta: {
          provider: 'hf-public',
          enrichedFields: [],
          cacheTier: 'hf',
        },
      };
    }
  }
  if (!raw) {
    raw = await fetchCachedJson<unknown>(`poem-full:${cleanId}`, url, signal);
  }
  const root = asRecord(raw);
  const target = asRecord(root?.data) ?? asRecord(root?.poem) ?? root ?? {};

  const base = normalizePoem(target) ?? {
    id: trimmed,
    title: pickStr(target.title, target.name) || 'قصيدة',
    poetName: 'شاعر عربي',
  };
  const cleanTitle = decodeHtmlEntities(base.title || '').trim() || base.title;
  const cleanPoet = decodeHtmlEntities(base.poetName || '').trim() || base.poetName;
  const body = sanitizePoemVersesForDisplay(
    extractPoemBody(target),
    cleanTitle || hints?.title,
    cleanPoet || hints?.poetName,
  );
  const verses = extractVerseTuples(target.verses);
  const sharh = extractVerseAnnotations(target.sharh);
  const vocab = extractVerseAnnotations(target.vocab);
  const irab = extractVerseAnnotations(target.irab);
  const qualityScore = pickNum(target.qualityScore, target.quality_score);
  const displayLayout = normalizeDisplayLayout(
    target.displayLayout ?? target.display_layout ?? target.layout ?? target.style,
  );
  const poetObj = asRecord(target.poet) ?? asRecord(target.author);
  const poetBio =
    pickStr(target.poetBio, target.poet_bio, poetObj?.bio, poetObj?.biography, poetObj?.description) ||
    undefined;
  const cachedAudioPresets = extractCachedAudioPresets(raw);
  const archiveRec = asRecord(root?._nl_archive);
  const archiveSource = typeof archiveRec?.source === 'string' ? archiveRec.source : undefined;
  const resolutionMeta = extractResolutionMeta(raw);

  const full: PoemFull = {
    ...base,
    title: cleanTitle,
    poetName: cleanPoet,
    body,
    verses,
    displayLayout,
    poetBio,
    sharh,
    vocab,
    irab,
    hasSharh: base.hasSharh ?? Boolean(sharh && sharh.length > 0),
    hasIrab: base.hasIrab ?? Boolean(irab && irab.length > 0),
    qualityScore,
    cachedAudioPresets,
    archiveSource,
    _nl_meta: resolutionMeta,
  };
  if (full.body) {
    writeSessionJson(storageKey, full);
  }
  return full;
}

export interface AdminSavePoemPayload {
  title?: string;
  poetName?: string;
  eraName?: string;
  meterName?: string;
  rhymeName?: string;
  body: string;
  displayLayout: PoemDisplayLayout;
}

/**
 * Admin-only: persists or fixes a poem's full text directly in Cloudflare R2 (`poems/v1/${poemId}.json`)
 * so readers and Gemini TTS work permanently even if AlDiwan's full-text quota is exhausted.
 */
export async function saveAdminPoemToCloudCache(
  poemId: string,
  payload: AdminSavePoemPayload,
  adminEmail: string,
): Promise<PoemFull> {
  const trimmed = poemId.trim();
  const cleanId = encodeURIComponent(trimmed);
  const res = await fetch(`${POETRY_API_BASE}/poems/${cleanId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-NL-Admin-Email': adminEmail,
    },
    body: JSON.stringify({
      title: payload.title?.trim() || undefined,
      poetName: payload.poetName?.trim() || undefined,
      eraName: payload.eraName?.trim() || undefined,
      meterName: payload.meterName?.trim() || undefined,
      rhymeName: payload.rhymeName?.trim() || undefined,
      body: payload.body,
      displayLayout: payload.displayLayout,
    }),
  });

  if (!res.ok) {
    let errCode: string | undefined;
    try {
      const errJson = (await res.json()) as { error?: string };
      errCode = errJson?.error;
    } catch {
      // ignore non-JSON error
    }
    throw new PoetryApiError(
      `Failed to save poem to R2 (${res.status})`,
      res.status,
      errCode,
    );
  }

  const raw = (await res.json()) as unknown;
  invalidateCachedPoemFullText(trimmed);

  const root = asRecord(raw);
  const target = asRecord(root?.data) ?? {};
  const base = normalizePoem(target) ?? {
    id: trimmed,
    title: payload.title?.trim() || 'قصيدة',
    poetName: payload.poetName?.trim() || 'شاعر عربي',
  };
  const body = extractPoemBody(target) || payload.body.trim();
  const displayLayout = normalizeDisplayLayout(
    target.display_layout ?? payload.displayLayout,
  );
  const cachedAudioPresets = extractCachedAudioPresets(raw);

  const full: PoemFull = {
    ...base,
    id: trimmed,
    body,
    displayLayout,
    cachedAudioPresets,
    archiveSource: 'admin',
    _nl_meta: extractResolutionMeta(raw) ?? {
      provider: 'admin',
      enrichedFields: [],
      cacheTier: 'r2',
    },
  };
  writeSessionJson(`${POEM_STORAGE_PREFIX}${trimmed}`, full);
  setCachedMemory(`poem-full:${cleanId}`, raw);
  return full;
}

/**
 * Admin-only: removes a poem's cached JSON from Cloudflare R2 & Edge Cache.
 */
export async function deleteAdminPoemFromCloudCache(
  poemId: string,
  adminEmail: string,
): Promise<boolean> {
  const trimmed = poemId.trim();
  const cleanId = encodeURIComponent(trimmed);
  const res = await fetch(`${POETRY_API_BASE}/poems/${cleanId}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      'X-NL-Admin-Email': adminEmail,
    },
  });

  if (!res.ok) {
    let errCode: string | undefined;
    try {
      const errJson = (await res.json()) as { error?: string };
      errCode = errJson?.error;
    } catch {
      // ignore
    }
    throw new PoetryApiError(
      `Failed to delete poem from R2 (${res.status})`,
      res.status,
      errCode,
    );
  }

  invalidateCachedPoemFullText(trimmed);
  return true;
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
  try {
    const raw = await fetchCachedJson<unknown>(`quotes:${qs.toString()}`, url, signal);
    const items = extractArray(raw, ['data', 'quotes', 'items'])
      .map(normalizeQuotePayload)
      .filter((q): q is PoetryQuote => q !== null);

    const { total, lastPage, hasMore } = extractPagination(raw, page, perPage, items.length);
    return { items, page, perPage, total, lastPage, hasMore };
  } catch (err) {
    if (signal?.aborted) throw err;
    const items = [...CURATED_CLASSICAL_VERSES];
    return { items, page: 1, perPage, total: items.length, lastPage: 1, hasMore: false };
  }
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
  const [instantSettled, remoteSettled] = await Promise.allSettled([
    page === 1
      ? searchPoetryInstant(q, { limitPoets: perPage, limitPoems: perPage, signal })
      : Promise.resolve({ poets: [] as PoetItem[], poems: [] as PoemItem[], suggestions: [] }),
    fetchCachedJson<unknown>(`search:${qs.toString()}`, url, signal),
  ]);

  if (instantSettled.status === 'rejected' && remoteSettled.status === 'rejected') {
    throw remoteSettled.reason;
  }

  const instantPoets = instantSettled.status === 'fulfilled' ? instantSettled.value.poets : [];
  const instantPoems = instantSettled.status === 'fulfilled' ? instantSettled.value.poems : [];

  const remotePoets: PoetItem[] = [];
  const remotePoems: PoemItem[] = [];

  if (remoteSettled.status === 'fulfilled') {
    const raw = remoteSettled.value;
    const root = asRecord(raw);
    const data = asRecord(root?.data) ?? root;

    const rawPoets = Array.isArray(data?.poets)
      ? data.poets
      : extractArray(data?.poets, ['data', 'items']);
    const rawPoems = Array.isArray(data?.poems)
      ? data.poems
      : extractArray(data?.poems, ['data', 'items']);

    remotePoets.push(...rawPoets.map(normalizePoet).filter((p): p is PoetItem => p !== null));
    remotePoems.push(...rawPoems.map((p) => normalizePoem(p)).filter((p): p is PoemItem => p !== null));

    // Fallback when /search returns a flat array of mixed/poem objects under `data`
    if (remotePoets.length === 0 && remotePoems.length === 0) {
      const flat = extractArray(raw, ['data', 'results', 'items']);
      for (const item of flat) {
        const rec = asRecord(item);
        if (!rec) continue;
        const typeStr = String(rec.type ?? '').toLowerCase();
        if (typeStr === 'poet' || (!rec.title && rec.name && !rec.poet_id && !rec.poetId)) {
          const p = normalizePoet(rec);
          if (p) remotePoets.push(p);
        } else {
          const pm = normalizePoem(rec);
          if (pm) remotePoems.push(pm);
        }
      }
    }
  }

  const poets: PoetItem[] = [];
  const seenPoetKeys = new Set<string>();
  for (const p of [...instantPoets, ...remotePoets]) {
    const key = normalizePoetDedupeKey(p.name) || p.id;
    if (seenPoetKeys.has(key)) continue;
    seenPoetKeys.add(key);
    poets.push(p);
  }

  const poems: PoemItem[] = [];
  const seenPoemIds = new Set<string>();
  for (const pm of [...instantPoems, ...remotePoems]) {
    if (seenPoemIds.has(pm.id)) continue;
    seenPoemIds.add(pm.id);
    poems.push(pm);
  }

  return {
    poets,
    poems,
    hasMore: poems.length >= perPage || poets.length >= perPage,
  };
}

export async function fetchEras(signal?: AbortSignal): Promise<TaxonomyItem[]> {
  try {
    const raw = await fetchCachedJson<unknown>('taxonomy:eras', `${POETRY_API_BASE}/eras`, signal);
    const items = extractArray(raw, ['data', 'eras', 'items'])
      .map(normalizeTaxonomyItem)
      .filter((x): x is TaxonomyItem => x !== null);
    return items.length > 0 ? items : [...CLASSICAL_ERAS_SAFETY_NET];
  } catch (err) {
    if (signal?.aborted) throw err;
    return [...CLASSICAL_ERAS_SAFETY_NET];
  }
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
  /\.(svg|pdf|tiff?|djvu)(\b|$)|book|cover|manuscript|calligraphy|signature|tomb|grave|stamp|flag|map|logo|icon|diwan|wikisource|commons-logo|mosque|building|street|bridge|coin|seal/i;

const MUSEUM_POOL_STORAGE_KEY = 'nl:poetry:museum-pool:v1';
const MUSEUM_POOL_TTL_MS = 24 * 60 * 60 * 1000;
const AI_PORTRAIT_FAIL_TTL_MS = 10 * 60 * 1000;
const MAX_CONCURRENT_AI_PORTRAITS = 2;

const VALID_PORTRAIT_SOURCES = new Set<PoetPortraitSource>([
  'admin',
  'wiki',
  'wikidata',
  'commons',
  'ai',
  'museum',
  'medallion',
]);

function sanitizeWikiPortraitUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  if (NON_PORTRAIT_URL_RE.test(trimmed)) return null;
  return trimmed;
}

function sanitizeAiPortraitUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

function normalizePortraitSource(raw: unknown, hasThumbnail: boolean): PoetPortraitSource {
  if (typeof raw === 'string' && VALID_PORTRAIT_SOURCES.has(raw as PoetPortraitSource)) {
    return raw as PoetPortraitSource;
  }
  return hasThumbnail ? 'wiki' : 'medallion';
}

export const PORTRAIT_PIPELINE_VERSION = '2';

export function buildPoetAiPortraitUrl(params: {
  poetId?: string;
  poetName: string;
  eraName?: string;
  enName?: string | null;
  gender?: 'm' | 'f' | null;
  refresh?: boolean;
}): string {
  const qs = new URLSearchParams({
    id: (params.poetId || params.poetName).trim(),
    name: params.poetName.trim(),
    era: (params.eraName || '').trim(),
    en: (params.enName || '').trim(),
    pv: PORTRAIT_PIPELINE_VERSION,
  });
  if (params.gender === 'm' || params.gender === 'f') {
    qs.set('g', params.gender);
  }
  if (params.refresh) {
    qs.set('refresh', '1');
    qs.set('v', String(Date.now()));
  }
  return `${POETRY_API_BASE}/poet-portrait?${qs.toString()}`;
}

/* ---------------- Persistent Tier-0 Portrait URL Cache (localStorage, max 600 entries) ---------------- */

export const POET_PORTRAIT_URL_CACHE_KEY = 'nl_poet_portrait_url_cache_v2';
const MAX_PORTRAIT_URL_CACHE_ENTRIES = 600;

export interface CachedPoetPortraitEntry {
  url: string;
  source: PoetPortraitSource;
}

let inMemoryPortraitUrlCache: Map<string, CachedPoetPortraitEntry> | null = null;

function ensurePortraitUrlCacheLoaded(): Map<string, CachedPoetPortraitEntry> {
  if (inMemoryPortraitUrlCache) return inMemoryPortraitUrlCache;
  inMemoryPortraitUrlCache = new Map<string, CachedPoetPortraitEntry>();
  if (typeof window === 'undefined') return inMemoryPortraitUrlCache;
  try {
    const raw = window.localStorage.getItem(POET_PORTRAIT_URL_CACHE_KEY);
    if (!raw) return inMemoryPortraitUrlCache;
    const parsed = JSON.parse(raw) as Record<string, { url?: unknown; source?: unknown }>;
    if (!parsed || typeof parsed !== 'object') return inMemoryPortraitUrlCache;
    for (const [k, v] of Object.entries(parsed)) {
      if (
        k &&
        v &&
        typeof v.url === 'string' &&
        /^https?:\/\//i.test(v.url) &&
        typeof v.source === 'string' &&
        VALID_PORTRAIT_SOURCES.has(v.source as PoetPortraitSource)
      ) {
        inMemoryPortraitUrlCache.set(k, {
          url: v.url.trim(),
          source: v.source as PoetPortraitSource,
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return inMemoryPortraitUrlCache;
}

function flushPortraitUrlCacheToStorage(): void {
  if (typeof window === 'undefined' || !inMemoryPortraitUrlCache) return;
  try {
    const obj: Record<string, CachedPoetPortraitEntry> = {};
    for (const [k, v] of inMemoryPortraitUrlCache.entries()) {
      obj[k] = v;
    }
    window.localStorage.setItem(POET_PORTRAIT_URL_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore quota errors
  }
}

export function getCachedPoetPortraitUrl(poetKey: string): CachedPoetPortraitEntry | null {
  const cleanKey = poetKey.trim();
  if (!cleanKey) return null;
  const map = ensurePortraitUrlCacheLoaded();
  return map.get(cleanKey) ?? null;
}

export function setCachedPoetPortraitUrl(
  poetKey: string,
  url: string,
  source: PoetPortraitSource,
): void {
  const cleanKey = poetKey.trim();
  const cleanUrl = url.trim();
  if (!cleanKey || !cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;
  const map = ensurePortraitUrlCacheLoaded();
  if (map.has(cleanKey)) {
    map.delete(cleanKey);
  } else if (map.size >= MAX_PORTRAIT_URL_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(cleanKey, { url: cleanUrl, source });
  flushPortraitUrlCacheToStorage();
}

export function removeCachedPoetPortraitUrl(poetKey: string): void {
  const cleanKey = poetKey.trim();
  if (!cleanKey) return;
  const map = ensurePortraitUrlCacheLoaded();
  if (map.delete(cleanKey)) {
    flushPortraitUrlCacheToStorage();
  }
}

export async function fetchPoetWikiInfo(
  poetName: string,
  signal?: AbortSignal,
  options?: { poetId?: string; eraName?: string; wikiSlug?: string },
): Promise<WikiPoetInfo> {
  const cleanName = poetName.trim();
  if (!cleanName) {
    return {
      thumbnail: null,
      aiPortraitUrl: null,
      aiPortraitCached: false,
      portraitSource: 'medallion',
      isPortrait: false,
      extract: null,
      pageUrl: null,
      enName: null,
      gender: null,
    };
  }

  const qs = new URLSearchParams({
    name: cleanName,
    pv: PORTRAIT_PIPELINE_VERSION,
  });
  const cleanId = options?.poetId?.trim();
  const cleanEra = options?.eraName?.trim();
  const cleanSlug = options?.wikiSlug?.trim();
  if (cleanId) qs.set('id', cleanId);
  if (cleanEra) qs.set('era', cleanEra);
  if (cleanSlug) qs.set('slug', cleanSlug);

  const poetKey = (cleanId || cleanName).trim();
  const cacheKey = `wiki-poet-v4:${poetKey}:${cleanEra || ''}`;
  try {
    const raw = await fetchCachedJson<
      Partial<WikiPoetInfo> & {
        portraitSource?: string;
        gender?: string | null;
        aiPortraitCached?: boolean;
      }
    >(cacheKey, `${POETRY_API_BASE}/wiki-poet?${qs.toString()}`, signal);
    const thumbnail = sanitizeWikiPortraitUrl(raw?.thumbnail);
    const aiPortraitUrl = sanitizeAiPortraitUrl(raw?.aiPortraitUrl);
    const aiPortraitCached = Boolean(raw?.aiPortraitCached);
    const portraitSource = normalizePortraitSource(raw?.portraitSource, Boolean(thumbnail));
    const gender: 'm' | 'f' | null =
      raw?.gender === 'f' || raw?.gender === 'm' ? raw.gender : null;

    if (thumbnail) {
      const src: PoetPortraitSource =
        portraitSource === 'wikidata' || portraitSource === 'commons' || portraitSource === 'wiki'
          ? portraitSource
          : 'wiki';
      setCachedPoetPortraitUrl(poetKey, thumbnail, src);
    } else if (aiPortraitCached && aiPortraitUrl) {
      verifiedAiPortraits.add(aiPortraitUrl);
      setCachedPoetPortraitUrl(poetKey, aiPortraitUrl, 'ai');
    }

    return {
      thumbnail,
      aiPortraitUrl,
      aiPortraitCached,
      portraitSource,
      isPortrait: Boolean(thumbnail) && raw?.isPortrait !== false,
      extract: typeof raw?.extract === 'string' && raw.extract ? raw.extract : null,
      pageUrl: typeof raw?.pageUrl === 'string' && raw.pageUrl ? raw.pageUrl : null,
      enName: typeof raw?.enName === 'string' && raw.enName ? raw.enName : null,
      gender,
    };
  } catch {
    return {
      thumbnail: null,
      aiPortraitUrl: null,
      aiPortraitCached: false,
      portraitSource: 'medallion',
      isPortrait: false,
      extract: null,
      pageUrl: null,
      enName: null,
      gender: null,
    };
  }
}

interface StoredMuseumPool {
  items: string[];
  expiresAt: number;
}

/**
 * Fetches the Open-Access Islamic Art museum portrait pool (Cleveland + Art Institute of Chicago).
 * Cached in memory and `sessionStorage` for 24 hours.
 */
export async function fetchPoetryMuseumPool(signal?: AbortSignal): Promise<string[]> {
  const mem = getCachedMemory<string[]>('poetry:museum-pool');
  if (mem) return mem;

  const stored = readSessionJson<StoredMuseumPool>(MUSEUM_POOL_STORAGE_KEY);
  if (stored && Array.isArray(stored.items) && stored.expiresAt > Date.now()) {
    setCachedMemory('poetry:museum-pool', stored.items, MUSEUM_POOL_TTL_MS);
    return stored.items;
  }

  try {
    const raw = await fetchCachedJson<{ items?: unknown }>(
      'poetry:museum-pool-raw',
      `${POETRY_API_BASE}/museum-pool`,
      signal,
    );
    const items = Array.isArray(raw?.items)
      ? raw.items.filter(
          (u): u is string => typeof u === 'string' && /^https:\/\//i.test(u.trim()),
        )
      : [];
    setCachedMemory('poetry:museum-pool', items, MUSEUM_POOL_TTL_MS);
    writeSessionJson<StoredMuseumPool>(MUSEUM_POOL_STORAGE_KEY, {
      items,
      expiresAt: Date.now() + MUSEUM_POOL_TTL_MS,
    });
    return items;
  } catch {
    return [];
  }
}

/* ---------------- Global Client-Side Portrait Deduplication Registry ---------------- */

const claimedPortraitUrlToPoetKey = new Map<string, string>();
const poetKeyToClaimedUrl = new Map<string, string>();

function normalizeClaimUrl(url: string): string {
  return url.trim().replace(/#.*$/, '');
}

function hashPoetKey(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Releases any previously claimed portrait URL for `poetKey` (e.g. when an Admin overrides a portrait).
 */
export function releasePoetPortraitClaim(poetKey: string): void {
  const cleanKey = poetKey.trim();
  const prevUrl = poetKeyToClaimedUrl.get(cleanKey);
  if (prevUrl && claimedPortraitUrlToPoetKey.get(prevUrl) === cleanKey) {
    claimedPortraitUrlToPoetKey.delete(prevUrl);
  }
  poetKeyToClaimedUrl.delete(cleanKey);
}

/**
 * Guarantees two different poets NEVER display the same image URL.
 * Returns `candidateUrl` if unclaimed or already owned by `poetKey`; otherwise returns `null`.
 */
export function claimUniquePoetPortrait(
  poetKey: string,
  candidateUrl: string | null | undefined,
): string | null {
  if (!candidateUrl || typeof candidateUrl !== 'string') return null;
  const cleanKey = poetKey.trim();
  const normalizedUrl = normalizeClaimUrl(candidateUrl);
  if (!cleanKey || !normalizedUrl) return null;

  const owner = claimedPortraitUrlToPoetKey.get(normalizedUrl);
  if (owner && owner !== cleanKey) {
    return null;
  }

  const prevUrl = poetKeyToClaimedUrl.get(cleanKey);
  if (prevUrl && prevUrl !== normalizedUrl && claimedPortraitUrlToPoetKey.get(prevUrl) === cleanKey) {
    claimedPortraitUrlToPoetKey.delete(prevUrl);
  }

  claimedPortraitUrlToPoetKey.set(normalizedUrl, cleanKey);
  poetKeyToClaimedUrl.set(cleanKey, normalizedUrl);
  return candidateUrl.trim();
}

/**
 * Deterministically assigns a unique Open-Access museum artwork to `poetKey` via linear probing.
 * Returns `null` if the entire pool is already claimed (triggering the bespoke Calligraphy Medallion).
 */
export function pickUniqueMuseumFallback(
  poetKey: string,
  pool: readonly string[],
): string | null {
  const cleanKey = poetKey.trim();
  if (!cleanKey || pool.length === 0) return null;

  // If this poet already owns a museum URL from the pool, return it deterministically
  const existing = poetKeyToClaimedUrl.get(cleanKey);
  if (existing && pool.includes(existing)) {
    return existing;
  }

  const start = hashPoetKey(cleanKey) % pool.length;
  for (let offset = 0; offset < pool.length; offset += 1) {
    const candidate = pool[(start + offset) % pool.length];
    const claimed = claimUniquePoetPortrait(cleanKey, candidate);
    if (claimed) return claimed;
  }
  return null;
}

/* ---------------- Concurrency-Limited AI Portrait Preload Queue (Max 2) ---------------- */

const verifiedAiPortraits = new Set<string>();
const failedAiPortraits = new Map<string, number>();
const inFlightAiPortraits = new Map<string, Promise<string | null>>();

interface AiPortraitQueueTask {
  url: string;
  signal?: AbortSignal;
  resolve: (value: string | null) => void;
}

const aiPortraitQueue: AiPortraitQueueTask[] = [];
let activeAiPortraitLoads = 0;

export function clearFailedAiPortrait(urlPrefix?: string): void {
  if (!urlPrefix) {
    failedAiPortraits.clear();
    return;
  }
  for (const key of Array.from(failedAiPortraits.keys())) {
    if (key.startsWith(urlPrefix)) {
      failedAiPortraits.delete(key);
    }
  }
}

export function isAiPortraitVerified(url: string | null | undefined): boolean {
  return Boolean(url && verifiedAiPortraits.has(url.trim()));
}

export function markAiPortraitVerified(url: string | null | undefined): void {
  if (url && typeof url === 'string' && url.trim()) {
    verifiedAiPortraits.add(url.trim());
    failedAiPortraits.delete(url.trim());
  }
}

function drainAiPortraitQueue(): void {
  while (activeAiPortraitLoads < MAX_CONCURRENT_AI_PORTRAITS && aiPortraitQueue.length > 0) {
    const task = aiPortraitQueue.shift()!;
    if (task.signal?.aborted) {
      task.resolve(null);
      continue;
    }

    activeAiPortraitLoads += 1;
    const runPromise = (async (): Promise<string | null> => {
      try {
        const res = await fetch(task.url, {
          method: 'GET',
          signal: task.signal,
        });
        const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
        if (res.ok && contentType.startsWith('image/')) {
          // Consume body so the browser HTTP cache stores the immutable JPEG before <img> reads it
          await res.arrayBuffer();
          verifiedAiPortraits.add(task.url);
          failedAiPortraits.delete(task.url);
          return task.url;
        }
        failedAiPortraits.set(task.url, Date.now() + AI_PORTRAIT_FAIL_TTL_MS);
        return null;
      } catch {
        if (!task.signal?.aborted) {
          failedAiPortraits.set(task.url, Date.now() + AI_PORTRAIT_FAIL_TTL_MS);
        }
        return null;
      } finally {
        inFlightAiPortraits.delete(task.url);
        activeAiPortraitLoads = Math.max(0, activeAiPortraitLoads - 1);
        drainAiPortraitQueue();
      }
    })();

    inFlightAiPortraits.set(task.url, runPromise);
    void runPromise.then(task.resolve);
  }
}

/**
 * Preloads an on-demand Worker AI portrait with a strict concurrency cap of 2 simultaneous
 * requests, preventing rapid grid scrolling from firing dozens of Workers AI calls at once.
 */
export function enqueueAiPortraitLoad(
  url: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const cleanUrl = url.trim();
  if (!cleanUrl || signal?.aborted) return Promise.resolve(null);

  if (verifiedAiPortraits.has(cleanUrl)) {
    return Promise.resolve(cleanUrl);
  }

  const failedUntil = failedAiPortraits.get(cleanUrl);
  if (failedUntil && Date.now() < failedUntil) {
    return Promise.resolve(null);
  }

  const existing = inFlightAiPortraits.get(cleanUrl);
  if (existing && !signal) {
    return existing;
  }

  return new Promise<string | null>((resolve) => {
    const onAbort = () => {
      const idx = aiPortraitQueue.findIndex((t) => t.resolve === resolve);
      if (idx !== -1) {
        aiPortraitQueue.splice(idx, 1);
        resolve(null);
      }
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    aiPortraitQueue.push({
      url: cleanUrl,
      signal,
      resolve: (val) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
    });

    drainAiPortraitQueue();
  });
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

/* ---------------- Arabic Poetry Audio Recitation (Gemini 3.8 TTS via Cloudflare Worker) ---------------- */

export type PoemAudioPreset = 'auto' | 'majestic' | 'lyrical' | 'heroic' | 'poetess' | 'xd';
export type ResolvedPoemAudioPreset = Exclude<PoemAudioPreset, 'auto'>;

export interface PoemAudioFetchResult {
  blob: Blob;
  truncated: boolean;
  model: string | null;
  cacheStatus: string | null;
  preset: ResolvedPoemAudioPreset;
}

export interface PoemAudioDiagnosticAttempt {
  model: string;
  status: number;
  snippet?: string;
}

export class PoemAudioError extends Error {
  status: number;
  code: string;
  detail?: string;
  attempts?: PoemAudioDiagnosticAttempt[];

  constructor(
    message: string,
    status: number,
    code: string,
    detail?: string,
    attempts?: PoemAudioDiagnosticAttempt[],
  ) {
    super(message);
    this.name = 'PoemAudioError';
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.attempts = attempts;
  }
}

const ARABIC_DIACRITICS_FOR_AUDIO_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

const FEMALE_POET_PREFIX_AUDIO_RE =
  /^(?:ابنة|بنت|أم|ام|أخت|اخت|السيدة|سيدة|الشيخة|شيخة|الشاعرة|شاعرة)\s+/;

const MALE_POET_PREFIX_AUDIO_RE =
  /^(?:أبو|ابو|أبي|ابي|ابن|بن|عبد|ذو|امرؤ|امرو|الإمام|الامام|الشيخ|الملك|الأمير|الامير)\s+/;

const FEMALE_POET_EXACT_AUDIO_RE =
  /(?:^|\s)(?:الخنساء|ولادة|نازك|فدوى|مي\s+زيادة|ليلى\s+الأخيلية|ليلى\s+الاخيلية|علية\s+بنت|حفصة|سكينة|رابعة\s+العدوية|عائشة\s+الباعونية|عائشة\s+التيمورية|سعاد\s+الصباح|أحلام\s+مستغانمي|غادة\s+السمان|ميسون\s+صقر|روضة\s+الحاج|فاطمة|زينب|مريم|سلمى|سعاد|نوال|هند|أروى|خديجة|صفية|سمية|عمرة|تماضر|عاتكة|أسماء|اسماء|رقية|أميمة|اميمة|نوار|مية|دعد|عبلة|بثينة|عزة|جميلة|كريمة|سهام|حنان|ليلى|نجوى|وداد|لمياء|أمل\s+الجبوري|بروين|عشتار|نبيلة|هدى|سمر|رنا|ريما|ديما|ندى|نهى|منال|أماني|اماني|جمانة|شيرين|نادية|لطيفة|مليكة|صباح\s+الحكيم)(?:\s|$)/;

const LYRICAL_ERA_AUDIO_RE = /(?:الأندلسي|الاندلسي|الحديث|المعاصر|المهجر|الرومانسي)/;

function normalizeArabicForAudioDetect(text: string): string {
  return text
    .replace(ARABIC_DIACRITICS_FOR_AUDIO_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Predicts the most authentic recitation persona for a poem based on the poet's name and literary era.
 * Mirrors the Cloudflare Worker's gender & era resolver so UI preset pills pre-select accurately.
 */
export function detectDefaultPoemAudioPreset(
  poetName?: string,
  eraName?: string,
): ResolvedPoemAudioPreset {
  const rawName = (poetName || '').trim();
  const normalizedName = normalizeArabicForAudioDetect(rawName);
  const rawEra = (eraName || '').trim();

  if (normalizedName) {
    if (FEMALE_POET_PREFIX_AUDIO_RE.test(rawName) || FEMALE_POET_PREFIX_AUDIO_RE.test(normalizedName)) {
      return 'poetess';
    }
    const isStrongMalePrefix =
      MALE_POET_PREFIX_AUDIO_RE.test(rawName) || MALE_POET_PREFIX_AUDIO_RE.test(normalizedName);
    if (!isStrongMalePrefix && (FEMALE_POET_EXACT_AUDIO_RE.test(rawName) || FEMALE_POET_EXACT_AUDIO_RE.test(normalizedName))) {
      return 'poetess';
    }
  }

  if (rawEra && LYRICAL_ERA_AUDIO_RE.test(rawEra)) {
    return 'lyrical';
  }

  return 'majestic';
}

export function buildPoemAudioUrl(params: {
  poemId: string;
  preset: PoemAudioPreset;
  poetName?: string;
  eraName?: string;
  title?: string;
  excerpt?: string;
  download?: boolean;
  refresh?: boolean;
  customStyle?: string;
  cacheBust?: number;
}): string {
  const qs = new URLSearchParams({
    poemId: params.poemId.trim(),
    preset: params.preset,
  });
  if (params.poetName?.trim()) qs.set('poetName', params.poetName.trim());
  if (params.eraName?.trim()) qs.set('era', params.eraName.trim());
  if (params.title?.trim()) qs.set('title', params.title.trim());
  if (params.excerpt?.trim()) qs.set('excerpt', params.excerpt.trim().slice(0, 80));
  if (params.download) qs.set('download', '1');
  if (params.refresh) qs.set('refresh', '1');
  if (params.customStyle?.trim()) qs.set('customStyle', params.customStyle.trim().slice(0, 400));
  if (params.cacheBust) qs.set('v', String(params.cacheBust));
  return `${POETRY_API_BASE}/poem-audio?${qs.toString()}`;
}

export async function fetchPoemAudioRecitation(params: {
  poemId: string;
  preset: ResolvedPoemAudioPreset;
  poetName?: string;
  eraName?: string;
  title?: string;
  excerpt?: string;
  download?: boolean;
  cacheBust?: number;
  adminEmail?: string;
  signal?: AbortSignal;
}): Promise<PoemAudioFetchResult> {
  const url = buildPoemAudioUrl({
    poemId: params.poemId,
    preset: params.preset,
    poetName: params.poetName,
    eraName: params.eraName,
    title: params.title,
    excerpt: params.excerpt,
    download: params.download,
    cacheBust: params.cacheBust,
  });

  const headers: Record<string, string> = {};
  if (params.adminEmail?.trim()) {
    headers['X-NL-Admin-Email'] = params.adminEmail.trim();
  }

  const res = await fetch(url, {
    method: 'GET',
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    signal: params.signal,
  });

  if (!res.ok) {
    let code = 'audio_failed';
    let detail: string | undefined;
    let attempts: PoemAudioDiagnosticAttempt[] | undefined;
    try {
      const errJson = (await res.json()) as {
        error?: string;
        detail?: string;
        attempts?: PoemAudioDiagnosticAttempt[];
      };
      if (errJson?.error) code = errJson.error;
      if (typeof errJson?.detail === 'string' && errJson.detail.trim()) {
        detail = errJson.detail.trim();
      }
      if (Array.isArray(errJson?.attempts)) {
        attempts = errJson.attempts.filter(
          (a): a is PoemAudioDiagnosticAttempt =>
            Boolean(a) && typeof a.model === 'string' && typeof a.status === 'number',
        );
      }
    } catch {
      // Non-JSON error response
    }
    throw new PoemAudioError(
      `Poem audio request failed (${res.status})`,
      res.status,
      code,
      detail,
      attempts,
    );
  }

  const blob = await res.blob();
  if (!blob.size) {
    throw new PoemAudioError('Empty audio payload', 502, 'empty_audio');
  }

  const resolvedHeader = (res.headers.get('X-Audio-Preset') || params.preset) as ResolvedPoemAudioPreset;
  const isTruncated =
    res.headers.get('X-Audio-Truncated') === 'true' || res.headers.get('X-Poem-Truncated') === 'true';
  return {
    blob,
    truncated: isTruncated,
    model: res.headers.get('X-Audio-Model'),
    cacheStatus: res.headers.get('X-Audio-Cache'),
    preset: resolvedHeader,
  };
}

/**
 * Admin-only: regenerates the poem recitation via Gemini 3.8 TTS and overwrites Cloudflare R2, HF Archive & Edge Cache.
 */
export async function regeneratePoemAudio(params: {
  poemId: string;
  preset: ResolvedPoemAudioPreset;
  poetName?: string;
  eraName?: string;
  title?: string;
  excerpt?: string;
  customStyle?: string;
  adminEmail: string;
  signal?: AbortSignal;
}): Promise<PoemAudioFetchResult> {
  const res = await fetch(`${POETRY_API_BASE}/poem-audio`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-Admin-Email': params.adminEmail,
    },
    body: JSON.stringify({
      poemId: params.poemId.trim(),
      preset: params.preset,
      poetName: params.poetName?.trim() || undefined,
      era: params.eraName?.trim() || undefined,
      title: params.title?.trim() || undefined,
      excerpt: params.excerpt?.trim().slice(0, 80) || undefined,
      refresh: true,
      customStyle: params.customStyle?.trim().slice(0, 400) || undefined,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let code = 'regenerate_failed';
    let detail: string | undefined;
    let attempts: PoemAudioDiagnosticAttempt[] | undefined;
    try {
      const errJson = (await res.json()) as {
        error?: string;
        detail?: string;
        attempts?: PoemAudioDiagnosticAttempt[];
      };
      if (errJson?.error) code = errJson.error;
      if (typeof errJson?.detail === 'string' && errJson.detail.trim()) {
        detail = errJson.detail.trim();
      }
      if (Array.isArray(errJson?.attempts)) {
        attempts = errJson.attempts.filter(
          (a): a is PoemAudioDiagnosticAttempt =>
            Boolean(a) && typeof a.model === 'string' && typeof a.status === 'number',
        );
      }
    } catch {
      // Non-JSON error response
    }
    throw new PoemAudioError(
      `Admin regenerate failed (${res.status})`,
      res.status,
      code,
      detail,
      attempts,
    );
  }

  const blob = await res.blob();
  if (!blob.size) {
    throw new PoemAudioError('Empty audio payload', 502, 'empty_audio');
  }

  const resolvedHeader = (res.headers.get('X-Audio-Preset') || params.preset) as ResolvedPoemAudioPreset;
  const isTruncated =
    res.headers.get('X-Audio-Truncated') === 'true' || res.headers.get('X-Poem-Truncated') === 'true';
  return {
    blob,
    truncated: isTruncated,
    model: res.headers.get('X-Audio-Model'),
    cacheStatus: res.headers.get('X-Audio-Cache'),
    preset: resolvedHeader,
  };
}

/**
 * Admin-only: deletes cached recitation WAV from Cloudflare R2 & Edge Cache for a given poem and preset.
 */
export async function deleteCachedPoemAudio(params: {
  poemId: string;
  preset: ResolvedPoemAudioPreset;
  poetName?: string;
  eraName?: string;
  adminEmail: string;
}): Promise<boolean> {
  const qs = new URLSearchParams({
    poemId: params.poemId.trim(),
    preset: params.preset,
  });
  if (params.poetName?.trim()) qs.set('poetName', params.poetName.trim());
  if (params.eraName?.trim()) qs.set('era', params.eraName.trim());

  const res = await fetch(`${POETRY_API_BASE}/poem-audio?${qs.toString()}`, {
    method: 'DELETE',
    headers: {
      'X-NL-Admin-Email': params.adminEmail,
    },
  });

  if (!res.ok) {
    let code = 'delete_failed';
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson?.error) code = errJson.error;
    } catch {
      // ignore
    }
    throw new PoemAudioError(`Admin delete failed (${res.status})`, res.status, code);
  }

  return true;
}

