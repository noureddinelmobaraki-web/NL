import {
  getSeedArtistsForCountryGenre,
  isArtistVerifiedForCountry,
  isJunkChannelOrCompilation,
} from '../data/countryArtistSeeds';
import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import {
  assignInitialNewcomerElo,
  filterEligibleCompetitors,
  matchesStrictBattleGenre,
  normalizeArtistName,
  resolveGenre,
} from '../selection';
import type { BattleCompetitor } from '../types/battleTypes';
import type {
  BattleCatalogProvider,
  BattleCatalogQuery,
} from './battleCatalogTypes';

interface ItunesSearchTrackRaw {
  wrapperType?: string;
  kind?: string;
  artistId?: number;
  collectionId?: number;
  trackId?: number;
  artistName?: string;
  collectionName?: string;
  collectionType?: string;
  trackCount?: number;
  trackName?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  releaseDate?: string;
  country?: string;
  primaryGenreName?: string;
}

interface ItunesSearchResponseRaw {
  resultCount?: number;
  results?: ItunesSearchTrackRaw[];
}

interface CacheEnvelope {
  fetchedAt: number;
  items: BattleCompetitor[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_L1_CACHE_ENTRIES = 40;
const SESSION_CACHE_PREFIX = 'nl_mb_cat_v2:';
const FETCH_TIMEOUT_MS = 8000;
const MAX_FANOUT_QUERIES = 3;
const SEEDED_ROTATION_BATCH_SIZE = 12;

function shuffleSeeds<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const l1Cache = new Map<string, CacheEnvelope>();

const GENRE_SEARCH_TERMS: Record<string, readonly string[]> = {
  all: ['top hits', 'viral music', 'popular songs'],
  hiphop_rap: ['hip hop rap', 'trap drill', 'rap hits'],
  pop: ['pop hits', 'dance pop', 'synth pop'],
  rock_alt: ['rock alternative', 'indie rock', 'classic rock'],
  rnb_soul: ['rnb soul', 'neo soul', 'contemporary rnb'],
  electronic: ['electronic house', 'techno club', 'dance electronic'],
  arab_oriental: ['arabic pop', 'arabic rai', 'oriental tarab'],
  afrobeats: ['afrobeats', 'amapiano', 'afropop'],
  latin: ['reggaeton latin', 'latin urbano', 'latin pop'],
  anime_ost: ['anime soundtrack', 'film score ost', 'japanese anime'],
};

function resolveStorefront(countryCode: string): string {
  const clean = countryCode.trim().toUpperCase();
  if (!clean || clean === 'ALL' || clean.length !== 2) {
    return 'us';
  }
  return clean === 'UK' ? 'gb' : clean.toLowerCase();
}

interface SearchSpec {
  term: string;
  byArtistTerm: boolean;
}

function buildSearchSpecs(query: BattleCatalogQuery): {
  specs: SearchSpec[];
  usedSeededArtists: boolean;
} {
  const customTerm = query.searchTerm?.trim();
  if (customTerm) {
    return {
      specs: [{ term: customTerm, byArtistTerm: false }],
      usedSeededArtists: false,
    };
  }

  const code = query.countryCode.trim().toUpperCase() || 'ALL';
  const genre = query.genreId.trim().toLowerCase() || 'all';

  if (code !== 'ALL' && code.length === 2) {
    const artistSeeds = getSeedArtistsForCountryGenre(code, genre);
    if (artistSeeds.length > 0) {
      const [anchorSeed, ...restSeeds] = artistSeeds;
      const rotated = [anchorSeed, ...shuffleSeeds(restSeeds)].slice(
        0,
        Math.min(artistSeeds.length, SEEDED_ROTATION_BATCH_SIZE),
      );
      return {
        specs: rotated.map((term) => ({ term, byArtistTerm: true })),
        usedSeededArtists: true,
      };
    }
    // Unseeded country: do NOT query foreign storefront charts as verified locals
    return {
      specs: [],
      usedSeededArtists: false,
    };
  }

  const baseTerms = GENRE_SEARCH_TERMS[genre] ?? GENRE_SEARCH_TERMS.all;
  return {
    specs: [...baseTerms]
      .slice(0, MAX_FANOUT_QUERIES)
      .map((term) => ({ term, byArtistTerm: false })),
    usedSeededArtists: false,
  };
}

function makeCacheKey(query: BattleCatalogQuery, storefront: string, _specs: readonly SearchSpec[]): string {
  const yf = query.yearFilter ? `${query.yearFilter.from}-${query.yearFilter.to}` : 'any';
  const customSearch = (query.searchTerm ?? '').trim().toLowerCase();
  return [
    storefront,
    query.countryCode.toUpperCase(),
    query.genreId.toLowerCase(),
    query.scope,
    query.limit,
    yf,
    customSearch,
  ].join('::');
}

function writeL1Cache(key: string, envelope: CacheEnvelope): void {
  if (l1Cache.has(key)) {
    l1Cache.delete(key);
  } else if (l1Cache.size >= MAX_L1_CACHE_ENTRIES) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey !== undefined) {
      l1Cache.delete(oldestKey);
    }
  }
  l1Cache.set(key, envelope);
}

function readFromCache(key: string): BattleCompetitor[] | null {
  const now = Date.now();
  const l1 = l1Cache.get(key);
  if (l1 && now - l1.fetchedAt < CACHE_TTL_MS) {
    l1Cache.delete(key);
    l1Cache.set(key, l1);
    return l1.items;
  }
  if (l1) {
    l1Cache.delete(key);
  }

  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Array.isArray(parsed.items)) {
      return null;
    }
    if (now - parsed.fetchedAt >= CACHE_TTL_MS) {
      sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${key}`);
      return null;
    }
    writeL1Cache(key, parsed);
    return parsed.items;
  } catch {
    return null;
  }
}

function writeCache(key: string, items: BattleCompetitor[]): void {
  const envelope: CacheEnvelope = { fetchedAt: Date.now(), items };
  writeL1Cache(key, envelope);
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearItunesCatalogCache(): void {
  l1Cache.clear();
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(SESSION_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore sessionStorage failures
  }
}

export function upgradeItunesArtworkUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return undefined;
  return trimmed.replace(/\/\d+x\d+bb\./, '/600x600bb.');
}

function parseReleaseYear(releaseDate?: string): number | undefined {
  if (!releaseDate) return undefined;
  const year = Number.parseInt(releaseDate.slice(0, 4), 10);
  return Number.isFinite(year) && year >= 1900 && year <= 2100 ? year : undefined;
}

function balanceTracksByArtist(items: readonly BattleCompetitor[], limit: number): BattleCompetitor[] {
  const primaryPass: BattleCompetitor[] = [];
  const overflowPass: BattleCompetitor[] = [];
  const seenArtists = new Set<string>();

  for (const item of items) {
    const key = normalizeArtistName(item.artistName) || item.id;
    if (!seenArtists.has(key)) {
      seenArtists.add(key);
      primaryPass.push(item);
    } else {
      overflowPass.push(item);
    }
  }

  return [...primaryPass, ...overflowPass].slice(0, Math.max(1, limit));
}

function normalizeTrackItem(
  raw: ItunesSearchTrackRaw,
  countryCode: string,
  genreId: string,
  enforceCountrySeeds: boolean,
): BattleCompetitor | null {
  if (!raw.trackId || !raw.trackName || !raw.artistName) return null;
  const previewUrl = raw.previewUrl?.trim();
  if (!previewUrl || !previewUrl.startsWith('https://')) return null;

  const title = raw.trackName.trim();
  const artistName = raw.artistName.trim();
  if (isJunkChannelOrCompilation(artistName, title)) {
    return null;
  }

  const normalizedCountry = countryCode.trim().toUpperCase() || 'ALL';
  if (
    enforceCountrySeeds &&
    normalizedCountry !== 'ALL' &&
    !isArtistVerifiedForCountry(artistName, normalizedCountry, genreId)
  ) {
    return null;
  }

  const externalId = String(raw.trackId);
  const coverUrl = upgradeItunesArtworkUrl(raw.artworkUrl100 ?? raw.artworkUrl60);
  const releaseYear = parseReleaseYear(raw.releaseDate);
  const resolvedGenre = resolveGenre(
    [{ source: 'apple', rawLabel: raw.primaryGenreName || '' }],
    normalizedCountry,
  );
  const rawGenreLabel = raw.primaryGenreName?.trim() || '';
  const confidentPrimaryGenre =
    resolvedGenre.confidence >= 0.5 ? resolvedGenre.superGenre : undefined;
  const normalizedGenre = genreId.trim().toLowerCase() || 'all';
  if (
    normalizedGenre !== 'all' &&
    !matchesStrictBattleGenre(
      {
        primaryGenre: rawGenreLabel || confidentPrimaryGenre,
        subgenre: resolvedGenre.confidence >= 0.5 ? resolvedGenre.subgenre : undefined,
        genres: rawGenreLabel ? [rawGenreLabel] : undefined,
        genreConfidence: resolvedGenre.confidence,
        artistName,
        countryCode: normalizedCountry,
      },
      normalizedGenre,
      normalizedCountry,
    )
  ) {
    return null;
  }

  return assignInitialNewcomerElo({
    id: `itunes:${externalId}`,
    provider: 'itunes',
    externalId,
    backupSources: [
      {
        provider: 'itunes',
        externalId,
        title,
        previewUrl,
        coverUrl,
        itunesId: externalId,
      },
    ],
    competitorType: 'track',
    title,
    artistName,
    artistExternalId: raw.artistId ? String(raw.artistId) : undefined,
    albumTitle: raw.collectionName?.trim(),
    albumTrackCount:
      typeof raw.trackCount === 'number' && Number.isFinite(raw.trackCount) && raw.trackCount > 0
        ? raw.trackCount
        : undefined,
    recordType: raw.collectionType?.trim().toLowerCase(),
    releaseYear,
    countryCode: normalizedCountry,
    coverUrl,
    storeUrl: raw.trackViewUrl ?? raw.collectionViewUrl,
    previewUrl,
    itunesPreviewUrl: previewUrl,
    eloRating: 1500,
    rd: 350,
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    votesFor: 0,
    votesAgainst: 0,
    division: 1,
    recentForm: [],
    isActive: true,
    isPinned: false,
    primaryGenre: confidentPrimaryGenre,
    subgenre: resolvedGenre.confidence >= 0.5 ? resolvedGenre.subgenre : undefined,
    genreConfidence: resolvedGenre.confidence,
    countryConfidence:
      normalizedCountry === 'ALL' ? 1.0 : enforceCountrySeeds ? 0.75 : 0.1,
    atlasSource: 'itunes_live',
  });
}

async function fetchJsonWithTimeout(url: string, parentSignal?: AbortSignal): Promise<ItunesSearchResponseRaw> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`iTunes request failed with HTTP ${response.status}`);
    }
    return (await response.json()) as ItunesSearchResponseRaw;
  } finally {
    clearTimeout(timeoutId);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

export async function fetchItunesCatalogWithMeta(
  query: BattleCatalogQuery,
): Promise<{ items: BattleCompetitor[]; fromCache: boolean }> {
  const storefront = resolveStorefront(query.countryCode);
  const { specs, usedSeededArtists } = buildSearchSpecs(query);
  if (specs.length === 0) {
    return { items: [], fromCache: false };
  }
  const cacheKey = makeCacheKey(query, storefront, specs);

  const cached = readFromCache(cacheKey);
  if (cached) {
    return { items: cached, fromCache: true };
  }

  const perRequestLimit = usedSeededArtists
    ? 8
    : Math.min(100, Math.max(query.limit * 2, 40));
  const urls = specs.map((spec) => {
    const attrParam = spec.byArtistTerm ? '&attribute=artistTerm' : '';
    return `https://itunes.apple.com/search?term=${encodeURIComponent(spec.term)}&media=music&entity=song${attrParam}&country=${encodeURIComponent(storefront)}&limit=${perRequestLimit}`;
  });

  const settled = await Promise.allSettled(
    urls.map((url) => fetchJsonWithTimeout(url, query.signal)),
  );

  if (query.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const rawItems: BattleCompetitor[] = [];
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    const rows = Array.isArray(result.value.results) ? result.value.results : [];
    for (const row of rows) {
      const normalized = normalizeTrackItem(
        row,
        query.countryCode,
        query.genreId,
        usedSeededArtists,
      );
      if (!normalized) continue;
      rawItems.push(normalized);
    }
  }

  const eligible = filterEligibleCompetitors(rawItems, {
    yearFilter: query.yearFilter,
    genreId: query.genreId,
    countryCode: query.countryCode,
  });

  const scoped = buildTrackVsArtistRoster(eligible, query.scope);
  const balancedRoster =
    query.scope === 'track'
      ? balanceTracksByArtist(scoped, query.limit)
      : scoped.slice(0, Math.max(1, query.limit));

  if (balancedRoster.length > 0) {
    writeCache(cacheKey, balancedRoster);
  }
  return { items: balancedRoster, fromCache: false };
}

export const itunesGlobalCatalogProvider: BattleCatalogProvider = {
  id: 'itunes',
  priority: 50,

  async fetchCatalog(query: BattleCatalogQuery): Promise<BattleCompetitor[]> {
    const { items } = await fetchItunesCatalogWithMeta(query);
    return items;
  },

  async resolveFreshPreview(
    competitor: BattleCompetitor,
    signal?: AbortSignal,
  ): Promise<string | null> {
    if (!competitor.externalId) return null;
    const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(competitor.externalId)}&entity=song`;
    try {
      const payload = await fetchJsonWithTimeout(lookupUrl, signal);
      const rows = Array.isArray(payload.results) ? payload.results : [];
      for (const row of rows) {
        const preview = row.previewUrl?.trim();
        if (preview && preview.startsWith('https://')) {
          return preview;
        }
      }
      return null;
    } catch {
      return null;
    }
  },
};
