import {
  fetchWithCache,
  getBackdropSrc_static,
  getPosterSrc_static,
  normalizeItem,
  TMDB_BASE_URL,
  TMDB_IMAGE_BASE,
} from '../../../components/Movies/moviesDataClient';
import { PUBLIC_TMDB_KEY } from '../../../config/publicKeys';
import { buildNlUrl } from '../../../utils/nlRouter';
import {
  CURATED_ARABIC_DUB_ANIME,
  searchAnimeMultiSource,
} from '../../anime/services/animeCatalogClient';
import {
  fetchUnifiedArtGallery,
  getMuseumBadgeLabel,
} from '../../art/services/artMuseumService';
import {
  resolveSafeMangaImageFallback,
  searchMangaCatalog,
} from '../../manga/services/mangaCatalogService';
import type { RoomCatalogKind, RoomCatalogMeta } from '../types/roomTypes';

const CATALOG_SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
const CATALOG_SEARCH_CACHE_MAX = 80;

interface CatalogSearchCacheEntry {
  ts: number;
  data: RoomCatalogMeta[];
}

const catalogSearchCache = new Map<string, CatalogSearchCacheEntry>();

function readCatalogSearchCache(key: string): RoomCatalogMeta[] | null {
  const entry = catalogSearchCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CATALOG_SEARCH_CACHE_TTL_MS) {
    catalogSearchCache.delete(key);
    return null;
  }
  return entry.data;
}

function writeCatalogSearchCache(key: string, data: RoomCatalogMeta[]): void {
  if (catalogSearchCache.size >= CATALOG_SEARCH_CACHE_MAX) {
    const oldestKey = catalogSearchCache.keys().next().value;
    if (oldestKey !== undefined) {
      catalogSearchCache.delete(oldestKey);
    }
  }
  catalogSearchCache.set(key, { ts: Date.now(), data });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}

function getTmdbKey(): string {
  return import.meta.env.VITE_TMDB_API_KEY || PUBLIC_TMDB_KEY;
}

export async function fetchTmdbTitleLogo(
  mediaType: 'movie' | 'tv',
  id: string | number,
): Promise<string | undefined> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return undefined;

  try {
    const tmdbKey = getTmdbKey();
    const url = `${TMDB_BASE_URL}/${mediaType}/${encodeURIComponent(cleanId)}/images?api_key=${tmdbKey}&include_image_language=en,ar,null`;
    const data = await fetchWithCache(url);
    const logos = Array.isArray(data?.logos) ? data.logos : [];
    if (logos.length === 0) return undefined;

    const preferred =
      logos.find(
        (entry: { file_path?: string; iso_639_1?: string }) =>
          typeof entry?.file_path === 'string' &&
          entry.file_path.endsWith('.png') &&
          (entry.iso_639_1 === 'en' || entry.iso_639_1 === 'ar'),
      ) ||
      logos.find(
        (entry: { file_path?: string }) =>
          typeof entry?.file_path === 'string' && entry.file_path.endsWith('.png'),
      ) ||
      logos.find(
        (entry: { file_path?: string }) =>
          typeof entry?.file_path === 'string' && entry.file_path.length > 0,
      );

    if (!preferred?.file_path) return undefined;
    return `${TMDB_IMAGE_BASE}/w500${preferred.file_path}`;
  } catch {
    return undefined;
  }
}

async function searchCinemaWorks(
  kind: 'movie' | 'series',
  query: string,
  signal?: AbortSignal,
): Promise<RoomCatalogMeta[]> {
  const mediaType: 'movie' | 'tv' = kind === 'series' ? 'tv' : 'movie';
  const tmdbKey = getTmdbKey();
  const cleanQuery = query.trim();

  const endpoint = cleanQuery
    ? `${TMDB_BASE_URL}/search/${mediaType}?api_key=${tmdbKey}&language=en-US&include_adult=false&query=${encodeURIComponent(cleanQuery)}`
    : `${TMDB_BASE_URL}/trending/${mediaType}/week?api_key=${tmdbKey}&language=en-US`;

  const data = await fetchWithCache(endpoint, signal);
  const rawResults = Array.isArray(data?.results) ? data.results : [];

  const items: RoomCatalogMeta[] = [];
  for (let i = 0; i < rawResults.length && items.length < 24; i += 1) {
    const normalized = normalizeItem(rawResults[i], mediaType, 'en');
    if (!normalized.posterPath && !normalized.backdropPath) continue;
    const posterUrl = getPosterSrc_static(
      normalized.posterPath,
      normalized.trailerKey,
      normalized.backdropPath,
    );
    const backdropUrl = normalized.backdropPath
      ? getBackdropSrc_static(
          normalized.backdropPath,
          normalized.trailerKey,
          normalized.posterPath,
        )
      : undefined;

    items.push({
      kind,
      sourceId: String(normalized.id),
      title: normalized.title,
      originalTitle: normalized.originalTitle,
      posterUrl,
      backdropUrl,
      rating:
        typeof normalized.rating === 'number' && normalized.rating > 0
          ? Math.round(normalized.rating * 10) / 10
          : undefined,
      year: normalized.year || undefined,
      overview:
        normalized.overview &&
        !normalized.overview.toLowerCase().includes('not available')
          ? normalized.overview
          : undefined,
      genres:
        normalized.genreNames.length > 0 ? normalized.genreNames : undefined,
      routeUrl: buildNlUrl({
        page: 'cinema',
        cinemaTab: kind === 'series' ? 'series' : 'movies',
        itemId: String(normalized.id),
      }),
    });
  }

  return items;
}

async function searchAnimeWorks(
  query: string,
  signal?: AbortSignal,
): Promise<RoomCatalogMeta[]> {
  throwIfAborted(signal);
  const cleanQuery = query.trim();
  const list = cleanQuery
    ? await searchAnimeMultiSource(cleanQuery)
    : CURATED_ARABIC_DUB_ANIME;
  throwIfAborted(signal);

  return list
    .filter((anime) => Boolean(anime.posterUrl))
    .slice(0, 24)
    .map((anime): RoomCatalogMeta => ({
      kind: 'anime',
      sourceId: String(anime.id),
      title: anime.title || anime.titleAr || anime.titleRomaji || 'Anime',
      originalTitle: anime.titleRomaji || anime.titleNative,
      posterUrl: anime.posterUrl,
      backdropUrl: anime.bannerUrl || undefined,
      rating:
        typeof anime.score === 'number' && anime.score > 0
          ? Math.round(anime.score * 10) / 10
          : undefined,
      year: anime.year ? String(anime.year) : undefined,
      overview: anime.synopsis || anime.synopsisAr || undefined,
      genres:
        Array.isArray(anime.genres) && anime.genres.length > 0
          ? anime.genres
          : undefined,
      routeUrl: buildNlUrl({
        page: 'anime',
        itemId: String(anime.id),
      }),
    }));
}

async function searchMangaWorks(
  query: string,
  signal?: AbortSignal,
): Promise<RoomCatalogMeta[]> {
  const list = await searchMangaCatalog(query.trim(), {}, signal);
  return list
    .filter((work) => Boolean(work.coverUrl))
    .slice(0, 24)
    .map((work): RoomCatalogMeta => ({
      kind: 'manga',
      sourceId: work.mangadexId || work.id,
      title: work.title || work.arabicTitle || 'Manga',
      originalTitle: work.arabicTitle || work.altTitles?.[0],
      posterUrl: resolveSafeMangaImageFallback(work.coverUrl) || work.coverUrl,
      rating:
        typeof work.rating === 'number' && work.rating > 0
          ? Math.round(work.rating * 10) / 10
          : undefined,
      year: work.year ? String(work.year) : undefined,
      overview: work.description || undefined,
      genres:
        Array.isArray(work.genres) && work.genres.length > 0
          ? work.genres
          : undefined,
      artist: work.author || undefined,
      routeUrl: buildNlUrl({
        page: 'manga',
        itemId: work.mangadexId || work.id,
      }),
    }));
}

async function searchArtWorks(
  query: string,
  signal?: AbortSignal,
): Promise<RoomCatalogMeta[]> {
  throwIfAborted(signal);
  const pieces = await fetchUnifiedArtGallery('paintings', query.trim(), 1);
  throwIfAborted(signal);
  return pieces
    .filter((piece) => Boolean(piece.thumbnailUrl || piece.imageUrl))
    .slice(0, 24)
    .map((piece): RoomCatalogMeta => ({
      kind: 'art',
      sourceId: piece.id,
      title: piece.title || 'Artwork',
      posterUrl: piece.thumbnailUrl || piece.imageUrl,
      backdropUrl: piece.highResUrl || piece.imageUrl,
      year: piece.dateDisplay || undefined,
      overview:
        [piece.mediumDisplay, piece.dimensions]
          .filter(Boolean)
          .join(' · ') || undefined,
      artist: piece.artist || undefined,
      museum: getMuseumBadgeLabel(piece.source),
      routeUrl: buildNlUrl({
        page: 'art',
        itemId: piece.id,
      }),
    }));
}

export async function searchRoomCatalogWorks(
  kind: RoomCatalogKind,
  query: string,
  signal?: AbortSignal,
): Promise<RoomCatalogMeta[]> {
  throwIfAborted(signal);
  const normalizedQuery = query.trim().toLowerCase();
  const cacheKey = `${kind}:${normalizedQuery}`;
  const cached = readCatalogSearchCache(cacheKey);
  if (cached) {
    return cached;
  }

  let results: RoomCatalogMeta[];
  switch (kind) {
    case 'movie':
    case 'series':
      results = await searchCinemaWorks(kind, query, signal);
      break;
    case 'anime':
      results = await searchAnimeWorks(query, signal);
      break;
    case 'manga':
      results = await searchMangaWorks(query, signal);
      break;
    case 'art':
      results = await searchArtWorks(query, signal);
      break;
  }

  throwIfAborted(signal);
  writeCatalogSearchCache(cacheKey, results);
  return results;
}
