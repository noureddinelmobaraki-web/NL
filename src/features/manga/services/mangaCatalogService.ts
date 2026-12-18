/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Multi-Source Free Manga Catalog Service:
 * - MangaDex API v5 + MangaDex@Home (primary chapter/page source; reuses liquid-glass/services/mangadexClient.ts)
 * - AniList GraphQL Manga (trending & adaptation relations bridge to /anime)
 * - Jikan v4 Manga (fallback top/search metadata)
 * - Cached Cloudflare Worker /api/manga/proxy fallback for CORS or rate-limit resilience
 */

import {
  fetchMangaDexChapterPages,
  fetchMangaDexChapters,
  searchMangaDexCatalog,
} from '../../liquid-glass/services/mangadexClient';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type {
  MangaAnimeAdaptation,
  MangaChapter,
  MangaChapterPagesResult,
  MangaSearchFilters,
  MangaShelf,
  MangaWork,
} from '../types/manga.types';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_ENDPOINT = 'https://api.jikan.moe/v4';
const MANGADEX_API = 'https://api.mangadex.org';
const MANGADEX_UPLOADS = 'https://uploads.mangadex.org';

const SHELVES_TTL_MS = 5 * 60 * 1000;
const QUERY_TTL_MS = 3 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const shelvesCache: { entry: CacheEntry<MangaShelf[]> | null; inflight: Promise<MangaShelf[]> | null } = {
  entry: null,
  inflight: null,
};

const searchCache = new Map<string, CacheEntry<MangaWork[]>>();
const workByIdCache = new Map<string, CacheEntry<MangaWork>>();
const chaptersCache = new Map<string, CacheEntry<MangaChapter[]>>();
const pagesCache = new Map<string, CacheEntry<MangaChapterPagesResult>>();
const animeRelationCache = new Map<string, MangaAnimeAdaptation | null>();
const resolvedMangaDexIdCache = new Map<string, string | null>();

const MANGADEX_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isMangaDexUuid(rawId?: string | null): boolean {
  if (!rawId || typeof rawId !== 'string') return false;
  return MANGADEX_UUID_RE.test(rawId.replace(/^mangadex:/, '').trim());
}

let preferWorkerProxyForApi = true;

export const MANGA_GENRE_OPTIONS: ReadonlyArray<{ id: string; labelAr: string; tagMatch: string }> = [
  { id: 'all', labelAr: 'كل التصنيفات', tagMatch: '' },
  { id: 'action', labelAr: 'أكشن', tagMatch: 'action' },
  { id: 'adventure', labelAr: 'مغامرة', tagMatch: 'adventure' },
  { id: 'fantasy', labelAr: 'فانتازيا', tagMatch: 'fantasy' },
  { id: 'drama', labelAr: 'دراما', tagMatch: 'drama' },
  { id: 'mystery', labelAr: 'غموض', tagMatch: 'mystery' },
  { id: 'psychological', labelAr: 'نفسي', tagMatch: 'psychological' },
  { id: 'sci-fi', labelAr: 'خيال علمي', tagMatch: 'sci-fi' },
  { id: 'romance', labelAr: 'رومانسي', tagMatch: 'romance' },
  { id: 'historical', labelAr: 'تاريخي', tagMatch: 'historical' },
  { id: 'sports', labelAr: 'رياضة', tagMatch: 'sports' },
];

export function buildMangaProxyUrl(rawHttpsUrl: string): string {
  return `${WORKER_STUDIO_BASE}/api/manga/proxy?url=${encodeURIComponent(rawHttpsUrl)}`;
}

export function sanitizeExternalHttpUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

export function resolveSafeMangaImageFallback(rawUrl: string): string {
  const safe = sanitizeExternalHttpUrl(rawUrl);
  if (!safe) return '';
  try {
    const host = new URL(safe).hostname.toLowerCase();
    if (
      host === 'uploads.mangadex.org' ||
      /^[a-z0-9-]{1,64}\.mangadex\.network$/i.test(host)
    ) {
      return buildMangaProxyUrl(safe);
    }
  } catch {
    // ignore
  }
  return safe;
}

async function fetchJsonWithMangaProxy<T = unknown>(
  targetUrl: string,
  signal?: AbortSignal,
): Promise<T | null> {
  const isMangaDexHost = targetUrl.startsWith(MANGADEX_API);
  const tryDirect = !preferWorkerProxyForApi || !isMangaDexHost;

  if (tryDirect) {
    try {
      const res = await fetch(targetUrl, {
        signal: signal ?? AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        return (await res.json()) as T;
      }
      if (res.status === 429 || res.status >= 500) {
        preferWorkerProxyForApi = true;
      }
    } catch {
      if (isMangaDexHost) {
        preferWorkerProxyForApi = true;
      }
    }
  }

  if (isMangaDexHost) {
    try {
      const proxiedRes = await fetch(buildMangaProxyUrl(targetUrl), {
        signal: signal ?? AbortSignal.timeout(9500),
        headers: { Accept: 'application/json' },
      });
      if (proxiedRes.ok) {
        return (await proxiedRes.json()) as T;
      }
    } catch {
      return null;
    }
  }
  return null;
}

interface RawMangaDexRelationship {
  id: string;
  type: string;
  attributes?: {
    fileName?: string;
    name?: string;
  };
}

interface RawMangaDexTag {
  id: string;
  attributes?: {
    name?: Record<string, string>;
    group?: string;
  };
}

interface RawMangaDexEntry {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    originalLanguage?: string;
    lastChapter?: string | null;
    status?: string;
    year?: number | null;
    availableTranslatedLanguages?: string[];
    tags?: RawMangaDexTag[];
    links?: Record<string, string>;
  };
  relationships?: RawMangaDexRelationship[];
}

function cleanDescription(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapMangaDexEntryToWork(entry: RawMangaDexEntry): MangaWork {
  const attrs = entry.attributes || {};
  const titleMap = attrs.title || {};
  const altList = Array.isArray(attrs.altTitles) ? attrs.altTitles : [];

  const arabicAlt = altList.find((t) => typeof t.ar === 'string' && t.ar.trim())?.ar?.trim();
  const englishAlt = altList.find((t) => typeof t.en === 'string' && t.en.trim())?.en?.trim();
  const arabicTitle = (typeof titleMap.ar === 'string' && titleMap.ar.trim()) || arabicAlt || undefined;
  const primaryTitle =
    titleMap.en ||
    titleMap['ja-ro'] ||
    englishAlt ||
    arabicTitle ||
    Object.values(titleMap)[0] ||
    'Manga Series';

  const altTitles = Array.from(
    new Set(
      [
        ...Object.values(titleMap),
        ...altList.flatMap((obj) => Object.values(obj)),
      ]
        .map((v) => String(v || '').trim())
        .filter((v) => Boolean(v) && v !== primaryTitle),
    ),
  ).slice(0, 8);

  const descMap = attrs.description || {};
  const rawDesc =
    descMap.ar ||
    descMap.en ||
    Object.values(descMap)[0] ||
    'سلسلة مانجا متاحة للقراءة المتكاملة عبر المكتبة.';

  const rels = Array.isArray(entry.relationships) ? entry.relationships : [];
  const coverFileName = rels.find((r) => r.type === 'cover_art')?.attributes?.fileName;
  const authorName =
    rels.find((r) => r.type === 'author')?.attributes?.name ||
    rels.find((r) => r.type === 'artist')?.attributes?.name ||
    'مؤلف غير محدد';

  const rawCoverUrl = coverFileName
    ? `${MANGADEX_UPLOADS}/covers/${entry.id}/${coverFileName}.512.jpg`
    : '';
  const rawBannerUrl = coverFileName
    ? `${MANGADEX_UPLOADS}/covers/${entry.id}/${coverFileName}`
    : '';
  const coverUrl = rawCoverUrl ? buildMangaProxyUrl(rawCoverUrl) : '';
  const bannerUrl = rawBannerUrl ? buildMangaProxyUrl(rawBannerUrl) : undefined;

  const genres = Array.isArray(attrs.tags)
    ? attrs.tags
        .map((t) => t.attributes?.name?.en || Object.values(t.attributes?.name || {})[0] || '')
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const availableLanguages = Array.isArray(attrs.availableTranslatedLanguages)
    ? Array.from(new Set(attrs.availableTranslatedLanguages.filter(Boolean)))
    : ['en'];

  const links = attrs.links || {};
  const anilistId = links.al && /^\d+$/.test(links.al) ? Number(links.al) : undefined;
  const malId = links.mal && /^\d+$/.test(links.mal) ? Number(links.mal) : undefined;

  const work: MangaWork = {
    id: entry.id,
    mangadexId: entry.id,
    anilistId,
    malId,
    title: primaryTitle,
    altTitles,
    arabicTitle,
    coverUrl,
    bannerUrl,
    description: cleanDescription(rawDesc).slice(0, 900),
    author: authorName,
    status: String(attrs.status || 'ongoing'),
    year: typeof attrs.year === 'number' && attrs.year > 1940 ? attrs.year : undefined,
    genres,
    availableLanguages,
    latestChapter: attrs.lastChapter ? String(attrs.lastChapter) : undefined,
    originalLanguage: attrs.originalLanguage ? String(attrs.originalLanguage) : undefined,
  };

  workByIdCache.set(work.mangadexId, {
    data: work,
    expiresAt: Date.now() + SHELVES_TTL_MS,
  });
  return work;
}

async function fetchMangaDexList(
  configureParams: (u: URL) => void,
  signal?: AbortSignal,
): Promise<MangaWork[]> {
  const u = new URL(`${MANGADEX_API}/manga`);
  u.searchParams.append('includes[]', 'cover_art');
  u.searchParams.append('includes[]', 'author');
  u.searchParams.append('contentRating[]', 'safe');
  u.searchParams.append('contentRating[]', 'suggestive');
  u.searchParams.set('hasAvailableChapters', 'true');
  configureParams(u);

  const json = await fetchJsonWithMangaProxy<{ data?: RawMangaDexEntry[] }>(u.toString(), signal);
  const entries = Array.isArray(json?.data) ? json.data : [];
  return entries.map(mapMangaDexEntryToWork);
}

interface AniListMangaNode {
  id?: number;
  idMal?: number;
  title?: { romaji?: string; english?: string; native?: string };
  description?: string;
  averageScore?: number;
  startDate?: { year?: number };
  status?: string;
  genres?: string[];
  coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string;
  staff?: { edges?: Array<{ role?: string; node?: { name?: { full?: string } } }> };
  relations?: {
    edges?: Array<{
      relationType?: string;
      node?: {
        id?: number;
        idMal?: number;
        type?: string;
        format?: string;
        title?: { romaji?: string; english?: string };
        coverImage?: { large?: string };
      };
    }>;
  };
}

async function queryAniListManga(
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<AniListMangaNode[]> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal: signal ?? AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: { Page?: { media?: AniListMangaNode[] } };
    };
    return Array.isArray(json?.data?.Page?.media) ? json.data.Page.media : [];
  } catch {
    return [];
  }
}

function mapAniListAdaptation(node: AniListMangaNode): MangaAnimeAdaptation | null {
  const edges = node.relations?.edges || [];
  const adaptationEdge =
    edges.find(
      (e) => e.relationType === 'ADAPTATION' && e.node?.type === 'ANIME' && e.node?.id,
    ) || edges.find((e) => e.node?.type === 'ANIME' && e.node?.id);
  if (!adaptationEdge?.node?.id) return null;
  return {
    anilistId: adaptationEdge.node.id,
    malId: adaptationEdge.node.idMal,
    title:
      adaptationEdge.node.title?.english ||
      adaptationEdge.node.title?.romaji ||
      node.title?.english ||
      node.title?.romaji ||
      'Anime Adaptation',
    coverUrl: sanitizeExternalHttpUrl(adaptationEdge.node.coverImage?.large) || undefined,
  };
}

async function enrichAniListNodesWithMangaDex(
  nodes: AniListMangaNode[],
  signal?: AbortSignal,
): Promise<MangaWork[]> {
  const topNodes = nodes.slice(0, 12);
  const resolved = await Promise.all(
    topNodes.map(async (node): Promise<MangaWork | null> => {
      const searchTitle = node.title?.english || node.title?.romaji || '';
      if (!searchTitle) return null;

      const mdMatches = await fetchMangaDexList((u) => {
        u.searchParams.set('title', searchTitle);
        u.searchParams.set('limit', '2');
        u.searchParams.set('order[followedCount]', 'desc');
      }, signal);

      const best = mdMatches[0];
      const adaptation = mapAniListAdaptation(node);
      if (best) {
        const enriched: MangaWork = {
          ...best,
          anilistId: best.anilistId || node.id,
          malId: best.malId || node.idMal,
          rating: node.averageScore ? Number((node.averageScore / 10).toFixed(1)) : best.rating,
          bannerUrl: sanitizeExternalHttpUrl(node.bannerImage) || best.bannerUrl,
          coverUrl: best.coverUrl || sanitizeExternalHttpUrl(node.coverImage?.extraLarge || node.coverImage?.large),
          genres: best.genres.length > 0 ? best.genres : (node.genres || []).slice(0, 5),
          animeAdaptation: adaptation,
        };
        if (adaptation) {
          animeRelationCache.set(enriched.mangadexId, adaptation);
        }
        workByIdCache.set(enriched.mangadexId, {
          data: enriched,
          expiresAt: Date.now() + SHELVES_TTL_MS,
        });
        return enriched;
      }
      return null;
    }),
  );

  const seen = new Set<string>();
  return resolved.filter((item): item is MangaWork => {
    if (!item || seen.has(item.mangadexId)) return false;
    seen.add(item.mangadexId);
    return true;
  });
}

async function fetchJikanTopMangaFallback(signal?: AbortSignal): Promise<MangaWork[]> {
  try {
    const res = await fetch(`${JIKAN_ENDPOINT}/top/manga?limit=12`, {
      signal: signal ?? AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        mal_id?: number;
        title?: string;
        title_english?: string;
        synopsis?: string;
        score?: number;
        status?: string;
        published?: { prop?: { from?: { year?: number } } };
        images?: { webp?: { large_image_url?: string }; jpg?: { large_image_url?: string } };
        authors?: Array<{ name?: string }>;
        genres?: Array<{ name?: string }>;
      }>;
    };
    const list = Array.isArray(json?.data) ? json.data : [];
    const results = await Promise.all(
      list.slice(0, 8).map(async (item): Promise<MangaWork | null> => {
        const t = item.title_english || item.title || '';
        if (!t) return null;
        const md = await fetchMangaDexList((u) => {
          u.searchParams.set('title', t);
          u.searchParams.set('limit', '1');
        }, signal);
        if (!md[0]) return null;
        return {
          ...md[0],
          malId: item.mal_id || md[0].malId,
          rating: typeof item.score === 'number' ? Number(item.score.toFixed(1)) : md[0].rating,
        };
      }),
    );
    return results.filter((x): x is MangaWork => x !== null);
  } catch {
    return [];
  }
}

const ANILIST_TRENDING_MANGA_GQL = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $search: String) {
    Page(page: $page, perPage: $perPage) {
      media(type: MANGA, sort: $sort, search: $search, isAdult: false) {
        id
        idMal
        title { romaji english native }
        description(asHtml: false)
        averageScore
        startDate { year }
        status
        genres
        coverImage { extraLarge large }
        bannerImage
        relations {
          edges {
            relationType
            node {
              id
              idMal
              type
              format
              title { romaji english }
              coverImage { large }
            }
          }
        }
      }
    }
  }
`;

const ARCHIVE_MANGA_QUERY =
  '(subject:"manga" OR title:"manga") AND mediatype:texts AND NOT subject:(erotica OR adult OR porn OR hentai)';
const ARCHIVE_MANGA_SEARCH_URL = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
  ARCHIVE_MANGA_QUERY,
)}&fl[]=identifier,title,creator,date,description,downloads&sort[]=downloads+desc&rows=24&output=json`;
const ARCHIVE_BLOCKED_CONTENT_RE = /\b(?:hentai|erotica|ecchi|porn|xxx|nsfw|adult\s+only|18\+)\b/i;

const archiveShelfCache: {
  entry: CacheEntry<MangaWork[]> | null;
  inflight: Promise<MangaWork[]> | null;
} = {
  entry: null,
  inflight: null,
};

interface RawArchiveMangaDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  date?: string;
  description?: string | string[];
  downloads?: number;
}

function mapArchiveDocToMangaWork(doc: RawArchiveMangaDoc): MangaWork | null {
  const identifier = typeof doc.identifier === 'string' ? doc.identifier.trim() : '';
  if (!identifier) return null;

  const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
  const title = cleanDescription(String(rawTitle || identifier)) || identifier;

  const rawCreator = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator;
  const author = cleanDescription(String(rawCreator || 'Internet Archive Manga')) || 'Internet Archive Manga';

  const rawDesc = Array.isArray(doc.description) ? doc.description.join(' ') : doc.description;
  const cleanDesc = cleanDescription(String(rawDesc || ''));
  if (ARCHIVE_BLOCKED_CONTENT_RE.test(`${identifier} ${title} ${cleanDesc}`)) {
    return null;
  }

  const description =
    cleanDesc.slice(0, 420) ||
    'نسخة مانجا مصورة كاملة من أرشيف Internet Archive متاحة للقراءة المباشرة.';

  const yearMatch = typeof doc.date === 'string' ? doc.date.match(/\b(19\d{2}|20\d{2})\b/) : null;
  const year = yearMatch ? Number(yearMatch[1]) : undefined;

  return {
    id: `archive:${identifier}`,
    mangadexId: `archive:${identifier}`,
    source: 'archive',
    archiveIdentifier: identifier,
    title,
    altTitles: [],
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    description,
    author,
    status: 'completed',
    year,
    genres: ['Archive', 'Classic Manga'],
    availableLanguages: ['en'],
  };
}

/**
 * Queries Internet Archive (`archive.org`) for top classic manga & comic books (5-minute cache).
 */
export async function fetchArchiveMangaAndComicsShelf(
  signal?: AbortSignal,
): Promise<MangaWork[]> {
  if (archiveShelfCache.entry && archiveShelfCache.entry.expiresAt > Date.now()) {
    return archiveShelfCache.entry.data;
  }
  if (archiveShelfCache.inflight) {
    return archiveShelfCache.inflight;
  }

  const run = (async (): Promise<MangaWork[]> => {
    try {
      const res = await fetch(ARCHIVE_MANGA_SEARCH_URL, {
        signal: signal ?? AbortSignal.timeout(4500),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        response?: { docs?: RawArchiveMangaDoc[] };
      };
      const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
      const mapped = docs
        .map(mapArchiveDocToMangaWork)
        .filter((x): x is MangaWork => x !== null);
      if (mapped.length > 0) {
        archiveShelfCache.entry = {
          data: mapped,
          expiresAt: Date.now() + SHELVES_TTL_MS,
        };
        for (const item of mapped) {
          workByIdCache.set(item.mangadexId, {
            data: item,
            expiresAt: Date.now() + SHELVES_TTL_MS,
          });
        }
      }
      return mapped;
    } catch {
      return [];
    }
  })();

  archiveShelfCache.inflight = run;
  try {
    return await run;
  } finally {
    if (archiveShelfCache.inflight === run) {
      archiveShelfCache.inflight = null;
    }
  }
}

interface WorkerShelvesResponse {
  ok?: boolean;
  shelves?: {
    arabic?: MangaWork[];
    trending?: MangaWork[];
    classics?: MangaWork[];
    manhwa?: MangaWork[];
  };
}

function mapAniListNodeDirect(node: AniListMangaNode): MangaWork {
  const title = node.title?.english || node.title?.romaji || node.title?.native || 'Manga Series';
  const altTitles = Array.from(
    new Set(
      [node.title?.romaji, node.title?.english, node.title?.native].filter(
        (t): t is string => Boolean(t) && t !== title,
      ),
    ),
  );
  const statusMap: Record<string, string> = {
    RELEASING: 'ongoing',
    FINISHED: 'completed',
    HIATUS: 'hiatus',
    CANCELLED: 'cancelled',
  };
  const id = `anilist:${node.id || Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    mangadexId: id,
    source: 'mangadex',
    anilistId: node.id,
    malId: node.idMal,
    title,
    altTitles,
    coverUrl: sanitizeExternalHttpUrl(node.coverImage?.extraLarge || node.coverImage?.large),
    bannerUrl: sanitizeExternalHttpUrl(node.bannerImage) || undefined,
    description:
      cleanDescription(node.description || '').slice(0, 700) ||
      'سلسلة مانجا رائجة عالمياً مع ربط تلقائي بالفصول المتاحة.',
    author: 'Manga Creator',
    status: statusMap[String(node.status || 'RELEASING').toUpperCase()] || 'ongoing',
    year: node.startDate?.year,
    rating: node.averageScore ? Number((node.averageScore / 10).toFixed(1)) : undefined,
    genres: Array.isArray(node.genres) ? node.genres.slice(0, 6) : [],
    availableLanguages: ['en', 'ar'],
    animeAdaptation: mapAniListAdaptation(node),
  };
}

async function fetchJikanDirectShelf(queryString: string, signal?: AbortSignal): Promise<MangaWork[]> {
  try {
    const res = await fetch(`${JIKAN_ENDPOINT}/top/manga?${queryString}`, {
      signal: signal ?? AbortSignal.timeout(6500),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        mal_id?: number;
        title?: string;
        title_english?: string;
        title_japanese?: string;
        synopsis?: string;
        score?: number;
        status?: string;
        type?: string;
        chapters?: number;
        published?: { prop?: { from?: { year?: number } } };
        images?: { webp?: { large_image_url?: string }; jpg?: { large_image_url?: string } };
        authors?: Array<{ name?: string }>;
        genres?: Array<{ name?: string }>;
      }>;
    };
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map((item) => {
      const title = item.title_english || item.title || 'Manga Series';
      const id = `jikan:${item.mal_id || title}`;
      return {
        id,
        mangadexId: id,
        source: 'mangadex',
        malId: item.mal_id,
        title,
        altTitles: Array.from(
          new Set([item.title, item.title_japanese].filter((t): t is string => Boolean(t) && t !== title)),
        ),
        coverUrl: sanitizeExternalHttpUrl(
          item.images?.webp?.large_image_url || item.images?.jpg?.large_image_url,
        ),
        description:
          cleanDescription(item.synopsis || '').slice(0, 700) ||
          'سلسلة مانجا متميزة متاحة مع ربط تلقائي بالفصول.',
        author: item.authors?.[0]?.name || 'Manga Creator',
        status: String(item.status || '').toLowerCase().includes('finish') ? 'completed' : 'ongoing',
        year: item.published?.prop?.from?.year,
        rating: typeof item.score === 'number' ? Number(item.score.toFixed(1)) : undefined,
        genres: Array.isArray(item.genres)
          ? item.genres.map((g) => String(g.name || '')).filter(Boolean).slice(0, 6)
          : [],
        availableLanguages: ['en', 'ar'],
        latestChapter: item.chapters ? String(item.chapters) : undefined,
        originalLanguage: String(item.type || '').toLowerCase() === 'manhwa' ? 'ko' : 'ja',
      };
    });
  } catch {
    return [];
  }
}

async function fetchWorkerMangaShelves(signal?: AbortSignal): Promise<WorkerShelvesResponse['shelves'] | null> {
  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/api/manga/shelves`, {
      signal: signal ?? AbortSignal.timeout(8500),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as WorkerShelvesResponse;
    if (!json?.ok || !json.shelves) return null;
    const { arabic = [], trending = [], classics = [], manhwa = [] } = json.shelves;
    if (arabic.length === 0 && trending.length === 0 && classics.length === 0 && manhwa.length === 0) {
      return null;
    }
    return { arabic, trending, classics, manhwa };
  } catch {
    return null;
  }
}

/**
 * Resolves an AniList / Jikan MangaWork item into a real MangaDex UUID via `/api/manga/proxy`
 * so chapters load smoothly when the user opens MangaDetailModal.
 */
export async function resolveMangaDexIdForWork(
  work: MangaWork,
  signal?: AbortSignal,
): Promise<string | null> {
  if (!work || work.source === 'archive' || work.mangadexId.startsWith('archive:')) {
    return null;
  }
  if (isMangaDexUuid(work.mangadexId)) {
    return work.mangadexId.replace(/^mangadex:/, '').trim();
  }

  const cacheKey = work.id || work.title.toLowerCase();
  if (resolvedMangaDexIdCache.has(cacheKey)) {
    return resolvedMangaDexIdCache.get(cacheKey) ?? null;
  }

  const candidateTitles = Array.from(
    new Set([work.title, ...(work.altTitles || [])].map((t) => String(t || '').trim()).filter(Boolean)),
  ).slice(0, 3);

  for (const titleQuery of candidateTitles) {
    try {
      const u = new URL(`${MANGADEX_API}/manga`);
      u.searchParams.set('title', titleQuery);
      u.searchParams.set('limit', '4');
      u.searchParams.set('hasAvailableChapters', 'true');
      u.searchParams.set('order[followedCount]', 'desc');
      u.searchParams.append('contentRating[]', 'safe');
      u.searchParams.append('contentRating[]', 'suggestive');

      let json: { data?: RawMangaDexEntry[] } | null = null;
      try {
        const proxiedRes = await fetch(buildMangaProxyUrl(u.toString()), {
          signal: signal ?? AbortSignal.timeout(7000),
          headers: { Accept: 'application/json' },
        });
        if (proxiedRes.ok) {
          json = (await proxiedRes.json()) as { data?: RawMangaDexEntry[] };
        }
      } catch {
        json = await fetchJsonWithMangaProxy<{ data?: RawMangaDexEntry[] }>(u.toString(), signal);
      }

      const entries = Array.isArray(json?.data) ? json.data : [];
      if (entries.length > 0) {
        // Prefer exact malId/anilistId link match, otherwise top followed match
        const linkedMatch = entries.find((e) => {
          const links = e.attributes?.links || {};
          if (work.anilistId && links.al && Number(links.al) === work.anilistId) return true;
          if (work.malId && links.mal && Number(links.mal) === work.malId) return true;
          return false;
        });
        const bestId = (linkedMatch || entries[0]).id;
        if (isMangaDexUuid(bestId)) {
          resolvedMangaDexIdCache.set(cacheKey, bestId);
          return bestId;
        }
      }
    } catch {
      // continue trying alternate title
    }
  }

  resolvedMangaDexIdCache.set(cacheKey, null);
  return null;
}

/**
 * Fetches the 5 curated Liquid Glass /manga shelves with memory cache & deduplication.
 * Primary source: Cloudflare Worker `GET /api/manga/shelves` (15-min edge cached, server-side MangaDex + AniList + Jikan).
 * Falls back to direct client AniList/Jikan/MangaDex only if the Worker is unreachable.
 */
export async function fetchMangaShelves(forceRefresh = false): Promise<MangaShelf[]> {
  if (!forceRefresh && shelvesCache.entry && shelvesCache.entry.expiresAt > Date.now()) {
    return shelvesCache.entry.data;
  }
  if (!forceRefresh && shelvesCache.inflight) {
    return shelvesCache.inflight;
  }

  const run = (async (): Promise<MangaShelf[]> => {
    const archiveFastPromise = Promise.race<MangaWork[]>([
      fetchArchiveMangaAndComicsShelf(),
      new Promise<MangaWork[]>((resolve) => window.setTimeout(() => resolve([]), 3200)),
    ]).catch(() => []);

    const [workerShelves, archiveClassics] = await Promise.all([
      fetchWorkerMangaShelves(),
      archiveFastPromise,
    ]);

    let arabicPopular: MangaWork[] = Array.isArray(workerShelves?.arabic) ? workerShelves.arabic : [];
    let trendingItems: MangaWork[] = Array.isArray(workerShelves?.trending) ? workerShelves.trending : [];
    let classicsRated: MangaWork[] = Array.isArray(workerShelves?.classics) ? workerShelves.classics : [];
    let webtoonManhwa: MangaWork[] = Array.isArray(workerShelves?.manhwa) ? workerShelves.manhwa : [];

    // Direct client fallback ONLY for any shelf that wasn't populated by the Worker
    const needsFallback =
      arabicPopular.length === 0 ||
      trendingItems.length === 0 ||
      classicsRated.length === 0 ||
      webtoonManhwa.length === 0;

    if (needsFallback) {
      const [fbArabic, fbTrendingRaw, fbClassics, fbManhwa] = await Promise.all([
        arabicPopular.length > 0
          ? Promise.resolve(arabicPopular)
          : fetchMangaDexList((u) => {
              u.searchParams.append('availableTranslatedLanguage[]', 'ar');
              u.searchParams.set('order[followedCount]', 'desc');
              u.searchParams.set('limit', '18');
            }).then((items) =>
              items.length > 0
                ? items
                : fetchJikanDirectShelf('filter=bypopularity&limit=18'),
            ),
        trendingItems.length > 0
          ? Promise.resolve<AniListMangaNode[]>([])
          : queryAniListManga(ANILIST_TRENDING_MANGA_GQL, {
              page: 1,
              perPage: 18,
              sort: ['TRENDING_DESC', 'POPULARITY_DESC'],
            }),
        classicsRated.length > 0
          ? Promise.resolve(classicsRated)
          : fetchMangaDexList((u) => {
              u.searchParams.append('availableTranslatedLanguage[]', 'ar');
              u.searchParams.append('availableTranslatedLanguage[]', 'en');
              u.searchParams.set('order[rating]', 'desc');
              u.searchParams.set('limit', '18');
            }).then((items) =>
              items.length > 0 ? items : fetchJikanDirectShelf('limit=18'),
            ),
        webtoonManhwa.length > 0
          ? Promise.resolve(webtoonManhwa)
          : fetchMangaDexList((u) => {
              u.searchParams.append('originalLanguage[]', 'ko');
              u.searchParams.set('order[followedCount]', 'desc');
              u.searchParams.set('limit', '18');
            }).then((items) =>
              items.length > 0
                ? items
                : fetchJikanDirectShelf('type=manhwa&limit=18'),
            ),
      ]);

      arabicPopular = fbArabic;
      classicsRated = fbClassics;
      webtoonManhwa = fbManhwa;

      if (trendingItems.length === 0) {
        if (fbTrendingRaw.length > 0) {
          trendingItems = fbTrendingRaw.map(mapAniListNodeDirect);
        } else {
          const jikanPub = await fetchJikanDirectShelf('filter=publishing&limit=18');
          trendingItems =
            jikanPub.length > 0 ? jikanPub : await fetchJikanTopMangaFallback();
        }
      }
    }

    // Cache every loaded work for instant lookup
    for (const work of [...arabicPopular, ...trendingItems, ...classicsRated, ...webtoonManhwa]) {
      const key = work.mangadexId || work.id;
      if (key) {
        workByIdCache.set(key, {
          data: work,
          expiresAt: Date.now() + SHELVES_TTL_MS,
        });
      }
    }

    const shelves: MangaShelf[] = [
      {
        id: 'arabic-top',
        titleAr: 'الأكثر قراءة بالعربية',
        subtitleAr: 'أشهر السلاسل المترجمة إلى العربية من مجتمع المترجمين',
        items: arabicPopular,
      },
      {
        id: 'global-trending',
        titleAr: 'المانجا الرائجة عالمياً',
        subtitleAr: 'الأعمال الأكثر متابعة وتداولاً عالمياً مع ربط فصولها المباشرة',
        items: trendingItems,
      },
      {
        id: 'top-classics',
        titleAr: 'كلاسيكيات وأعلى تقييم',
        subtitleAr: 'روائع السينين والشونين الأعلى تقييماً في تاريخ المانجا',
        items: classicsRated,
      },
      {
        id: 'manhwa-webtoon',
        titleAr: 'مانهوا وويب-تون',
        subtitleAr: 'أعمال ملونة مصممة للقراءة العمودية الانسيابية',
        items: webtoonManhwa,
      },
      {
        id: 'internet-archive-manga',
        titleAr: 'أرشيف المانجا الكلاسيكية (Internet Archive)',
        subtitleAr: 'مجلدات مانجا كلاسيكية متاحة للقراءة المباشرة عبر قارئ الأرشيف',
        items: archiveClassics,
      },
    ];

    shelvesCache.entry = {
      data: shelves,
      expiresAt: Date.now() + SHELVES_TTL_MS,
    };

    // If archiveFastPromise timed out on first paint, backfill the 5th shelf asynchronously once it resolves
    if (archiveClassics.length === 0) {
      void fetchArchiveMangaAndComicsShelf().then((lateItems) => {
        if (lateItems.length > 0 && shelvesCache.entry) {
          const updated = shelvesCache.entry.data.map((s) =>
            s.id === 'internet-archive-manga' ? { ...s, items: lateItems } : s,
          );
          shelvesCache.entry = {
            data: updated,
            expiresAt: Date.now() + SHELVES_TTL_MS,
          };
        }
      });
    }

    return shelves;
  })();

  shelvesCache.inflight = run;
  try {
    return await run;
  } finally {
    if (shelvesCache.inflight === run) {
      shelvesCache.inflight = null;
    }
  }
}

/**
 * Unified live catalog search across MangaDex + AniList / Jikan fallback.
 */
export async function searchMangaCatalog(
  query: string,
  filters: MangaSearchFilters = {},
  signal?: AbortSignal,
): Promise<MangaWork[]> {
  const cleanQuery = query.trim();
  const lang = filters.language || 'all';
  const genre = (filters.genre || 'all').toLowerCase();
  const status = (filters.status || 'all').toLowerCase();

  const cacheKey = `${cleanQuery.toLowerCase()}|${lang}|${genre}|${status}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let items = await fetchMangaDexList((u) => {
    if (cleanQuery) {
      u.searchParams.set('title', cleanQuery);
      u.searchParams.set('order[relevance]', 'desc');
    } else {
      u.searchParams.set('order[followedCount]', 'desc');
    }
    if (lang !== 'all') {
      u.searchParams.append('availableTranslatedLanguage[]', lang);
    } else {
      u.searchParams.append('availableTranslatedLanguage[]', 'ar');
      u.searchParams.append('availableTranslatedLanguage[]', 'en');
      u.searchParams.append('availableTranslatedLanguage[]', 'fr');
    }
    if (status && status !== 'all') {
      u.searchParams.append('status[]', status);
    }
    u.searchParams.set('limit', '28');
  }, signal);

  // If primary search yields very few hits, reuse existing mangadexClient & try AniList title resolution
  if (cleanQuery && items.length < 4) {
    const [legacyFallback, anilistNodes] = await Promise.all([
      searchMangaDexCatalog(cleanQuery, lang === 'ar' ? 'ar' : 'all', signal),
      queryAniListManga(
        ANILIST_TRENDING_MANGA_GQL,
        { page: 1, perPage: 6, sort: ['SEARCH_MATCH'], search: cleanQuery },
        signal,
      ),
    ]);

    const anilistMapped = await enrichAniListNodesWithMangaDex(anilistNodes, signal);
    const seen = new Set(items.map((x) => x.mangadexId));

    for (const extra of anilistMapped) {
      if (!seen.has(extra.mangadexId)) {
        seen.add(extra.mangadexId);
        items.push(extra);
      }
    }
    for (const b of legacyFallback) {
      const mdId = b.id.replace(/^mangadex:/, '');
      if (!seen.has(mdId)) {
        seen.add(mdId);
        items.push({
          id: mdId,
          mangadexId: mdId,
          title: b.title,
          altTitles: [],
          arabicTitle: b.language === 'ar' ? b.title : undefined,
          coverUrl: b.coverUrl || '',
          description: b.description || '',
          author: b.author || 'MangaDex Creator',
          status: 'ongoing',
          year: Number(b.year) || undefined,
          genres: [],
          availableLanguages: b.language ? [b.language] : ['en'],
        });
      }
    }
  }

  if (genre && genre !== 'all') {
    const tagMatch =
      MANGA_GENRE_OPTIONS.find((g) => g.id === genre)?.tagMatch || genre;
    items = items.filter((work) =>
      work.genres.some((g) => g.toLowerCase().includes(tagMatch)),
    );
  }

  searchCache.set(cacheKey, {
    data: items,
    expiresAt: Date.now() + QUERY_TTL_MS,
  });
  return items;
}

/**
 * Fetches full MangaWork metadata by MangaDex UUID (used by /manga/:mangaId and Profile Showcase deep links).
 */
export async function fetchMangaWorkById(
  rawId: string,
  signal?: AbortSignal,
): Promise<MangaWork | null> {
  const trimmed = rawId.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('archive:')) {
    const archiveId = trimmed.slice('archive:'.length).trim();
    if (!archiveId) return null;
    const cachedArchive = workByIdCache.get(`archive:${archiveId}`);
    if (cachedArchive && cachedArchive.expiresAt > Date.now()) {
      return cachedArchive.data;
    }
    const work: MangaWork = {
      id: `archive:${archiveId}`,
      mangadexId: `archive:${archiveId}`,
      source: 'archive',
      archiveIdentifier: archiveId,
      title: archiveId,
      altTitles: [],
      coverUrl: `https://archive.org/services/img/${encodeURIComponent(archiveId)}`,
      description: 'نسخة مصورة كاملة من أرشيف المانجا والكوميكس الكلاسيكية على Internet Archive.',
      author: 'Internet Archive Classics',
      status: 'completed',
      genres: ['Archive', 'Classic Comics & Manga'],
      availableLanguages: ['en'],
    };
    workByIdCache.set(work.mangadexId, {
      data: work,
      expiresAt: Date.now() + SHELVES_TTL_MS,
    });
    return work;
  }

  const cleanId = trimmed.replace(/^mangadex:/, '').trim();
  if (!cleanId) return null;

  const cached = workByIdCache.get(cleanId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const u = new URL(`${MANGADEX_API}/manga/${encodeURIComponent(cleanId)}`);
  u.searchParams.append('includes[]', 'cover_art');
  u.searchParams.append('includes[]', 'author');

  const json = await fetchJsonWithMangaProxy<{ data?: RawMangaDexEntry }>(u.toString(), signal);
  if (!json?.data) return null;
  const work = mapMangaDexEntryToWork(json.data);
  workByIdCache.set(cleanId, {
    data: work,
    expiresAt: Date.now() + SHELVES_TTL_MS,
  });
  return work;
}

/**
 * Resolves whether a Manga series has an Anime adaptation on AniList so the Hero/Modal can deep-link to `/anime`.
 */
export async function resolveAnimeAdaptationForManga(
  work: MangaWork,
  signal?: AbortSignal,
): Promise<MangaAnimeAdaptation | null> {
  if (work.animeAdaptation !== undefined) {
    return work.animeAdaptation;
  }
  const cacheHit = animeRelationCache.get(work.mangadexId);
  if (cacheHit !== undefined) {
    return cacheHit;
  }

  const ANILIST_BY_MANGA = `
    query ($id: Int, $search: String) {
      Page(page: 1, perPage: 3) {
        media(type: MANGA, id: $id, search: $search, isAdult: false) {
          id
          idMal
          title { romaji english }
          relations {
            edges {
              relationType
              node {
                id
                idMal
                type
                format
                title { romaji english }
                coverImage { large }
              }
            }
          }
        }
      }
    }
  `;

  try {
    const vars = work.anilistId ? { id: work.anilistId } : { search: work.title };
    const nodes = await queryAniListManga(ANILIST_BY_MANGA, vars, signal);
    const match = nodes[0] ? mapAniListAdaptation(nodes[0]) : null;
    animeRelationCache.set(work.mangadexId, match);
    return match;
  } catch {
    return null;
  }
}

interface RawMangaDexFeedChapter {
  id: string;
  attributes?: {
    chapter?: string | null;
    volume?: string | null;
    title?: string | null;
    translatedLanguage?: string | null;
    pages?: number;
    publishAt?: string | null;
    externalUrl?: string | null;
  };
  relationships?: Array<{
    id: string;
    type: string;
    attributes?: { name?: string };
  }>;
}

const LANG_PRIORITY: Record<string, number> = {
  ar: 0,
  en: 1,
  fr: 2,
  ja: 3,
};

function parseChapterNumeric(raw: string): number {
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

/**
 * Fetches paginated chapters for a manga, groups cleanly (`ar` first, then `en`, `fr`, `ja`),
 * removes empty/external-only chapters, deduplicates per language + chapter number, and sorts cleanly.
 */
export async function fetchMangaChapters(
  mangadexId: string,
  languageFilter: 'all' | 'ar' | 'en' | 'fr' | 'ja' = 'all',
  signal?: AbortSignal,
): Promise<MangaChapter[]> {
  const cleanId = mangadexId.replace(/^mangadex:/, '').trim();
  const cacheKey = `${cleanId}|${languageFilter}`;
  const cached = chaptersCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const allRaw: RawMangaDexFeedChapter[] = [];
  const limit = 100;
  let offset = 0;
  let total = 0;

  try {
    for (let page = 0; page < 5; page++) {
      const u = new URL(`${MANGADEX_API}/manga/${encodeURIComponent(cleanId)}/feed`);
      if (languageFilter === 'all') {
        u.searchParams.append('translatedLanguage[]', 'ar');
        u.searchParams.append('translatedLanguage[]', 'en');
        u.searchParams.append('translatedLanguage[]', 'fr');
        u.searchParams.append('translatedLanguage[]', 'ja');
      } else {
        u.searchParams.append('translatedLanguage[]', languageFilter);
      }
      u.searchParams.append('includes[]', 'scanlation_group');
      u.searchParams.set('order[chapter]', 'asc');
      u.searchParams.set('limit', String(limit));
      u.searchParams.set('offset', String(offset));
      u.searchParams.set('includeEmptyPages', '0');
      u.searchParams.set('includeFutureUpdates', '0');

      const json = await fetchJsonWithMangaProxy<{
        data?: RawMangaDexFeedChapter[];
        total?: number;
      }>(u.toString(), signal);
      if (!json || !Array.isArray(json.data) || json.data.length === 0) break;

      allRaw.push(...json.data);
      total = Number(json.total) || allRaw.length;
      offset += limit;
      if (offset >= total || allRaw.length >= 500) break;
    }
  } catch {
    // Fallback to existing mangadexClient if paginated feed fails
    if (allRaw.length === 0) {
      const legacy = await fetchMangaDexChapters(cleanId, signal);
      const mapped = legacy
        .filter((ch) => languageFilter === 'all' || ch.translatedLanguage === languageFilter)
        .map((ch) => ({
          id: ch.id,
          chapter: ch.chapter,
          volume: ch.volume,
          title: ch.title,
          language: ch.translatedLanguage,
          pagesCount: ch.pages,
          scanlationGroup: 'MangaDex',
          publishAt: ch.publishAt,
        }));
      return mapped;
    }
  }

  // Deduplicate cleanly per `(language, chapterNumber)` preferring highest page count & named group
  const dedupMap = new Map<string, MangaChapter>();

  for (const ch of allRaw) {
    const attrs = ch.attributes;
    if (!attrs || (attrs.pages || 0) <= 0 || attrs.externalUrl) continue;
    const lang = String(attrs.translatedLanguage || 'en').toLowerCase();
    const chapNum = String(attrs.chapter || '0').trim() || '0';
    const key = `${lang}::${chapNum}`;

    const groupRel = ch.relationships?.find((r) => r.type === 'scanlation_group');
    const candidate: MangaChapter = {
      id: ch.id,
      chapter: chapNum,
      volume: String(attrs.volume || ''),
      title: String(attrs.title || '').trim(),
      language: lang,
      pagesCount: Number(attrs.pages) || 0,
      scanlationGroup: groupRel?.attributes?.name || 'فريق ترجمة',
      publishAt: String(attrs.publishAt || ''),
    };

    const existing = dedupMap.get(key);
    if (!existing) {
      dedupMap.set(key, candidate);
    } else {
      const existingNamed = existing.scanlationGroup !== 'فريق ترجمة';
      const candNamed = candidate.scanlationGroup !== 'فريق ترجمة';
      if (
        candidate.pagesCount > existing.pagesCount ||
        (candidate.pagesCount === existing.pagesCount && candNamed && !existingNamed)
      ) {
        dedupMap.set(key, candidate);
      }
    }
  }

  const cleanList = Array.from(dedupMap.values()).sort((a, b) => {
    const pA = LANG_PRIORITY[a.language] ?? 99;
    const pB = LANG_PRIORITY[b.language] ?? 99;
    if (pA !== pB) return pA - pB;
    const nA = parseChapterNumeric(a.chapter);
    const nB = parseChapterNumeric(b.chapter);
    if (nA !== nB) return nA - nB;
    return a.chapter.localeCompare(b.chapter);
  });

  chaptersCache.set(cacheKey, {
    data: cleanList,
    expiresAt: Date.now() + QUERY_TTL_MS,
  });
  return cleanList;
}

/**
 * Resolves MangaDex@Home image URLs for a chapter (supports `data-saver` toggle + Worker proxy fallback).
 */
export async function fetchChapterPages(
  chapterId: string,
  dataSaver = false,
  signal?: AbortSignal,
): Promise<MangaChapterPagesResult | null> {
  const cacheKey = `${chapterId}|${dataSaver ? 'saver' : 'hq'}`;
  const cached = pagesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const targetUrl = `${MANGADEX_API}/at-home/server/${encodeURIComponent(chapterId)}`;
  const json = await fetchJsonWithMangaProxy<{
    baseUrl?: string;
    chapter?: {
      hash?: string;
      data?: string[];
      dataSaver?: string[];
    };
  }>(targetUrl, signal);

  let rawUrls: string[] = [];
  let dataSaverUrls: string[] = [];

  if (json?.baseUrl && json?.chapter?.hash) {
    const baseUrl = String(json.baseUrl).replace(/\/+$/, '');
    const hash = String(json.chapter.hash);
    const dataFiles = Array.isArray(json.chapter.data) ? json.chapter.data : [];
    const saverFiles = Array.isArray(json.chapter.dataSaver) ? json.chapter.dataSaver : dataFiles;
    rawUrls = dataFiles.map((f) => `${baseUrl}/data/${hash}/${f}`);
    dataSaverUrls = saverFiles.map((f) => `${baseUrl}/data-saver/${hash}/${f}`);
  } else {
    const legacyBundle = await fetchMangaDexChapterPages(chapterId, signal);
    if (legacyBundle) {
      rawUrls = legacyBundle.pageUrls;
      dataSaverUrls = legacyBundle.dataSaverUrls;
    }
  }

  if (rawUrls.length === 0 && dataSaverUrls.length === 0) return null;

  const result: MangaChapterPagesResult = {
    chapterId,
    urls: dataSaver && dataSaverUrls.length > 0 ? dataSaverUrls : rawUrls,
    rawUrls,
    dataSaverUrls,
    isDataSaver: dataSaver,
  };

  pagesCache.set(cacheKey, {
    data: result,
    expiresAt: Date.now() + QUERY_TTL_MS,
  });
  return result;
}
