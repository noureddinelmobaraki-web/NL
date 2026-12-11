import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import {
  assignInitialNewcomerElo,
  filterEligibleCompetitors,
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
const SESSION_CACHE_PREFIX = 'nl_mb_cat_v1:';
const FETCH_TIMEOUT_MS = 8000;
const MAX_FANOUT_QUERIES = 3;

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

const COUNTRY_GENRE_HINTS: Record<string, Partial<Record<string, readonly string[]>>> = {
  MA: {
    all: ['moroccan rap', 'elgrande toto', 'morocco chaabi'],
    hiphop_rap: ['moroccan rap', 'darija rap', 'casablanca rap'],
    arab_oriental: ['moroccan rai', 'gnawa fusion', 'chaabi maroc'],
  },
  EG: {
    all: ['egyptian pop', 'amr diab', 'egypt mahraganat'],
    hiphop_rap: ['egyptian rap', 'wegz', 'marwan pablo'],
    arab_oriental: ['egyptian tarab', 'amr diab', 'tamer hosny'],
  },
  SA: {
    all: ['khaliji music', 'saudi pop', 'abdulmajeed abdullah'],
    arab_oriental: ['khaliji tarab', 'rached el majed', 'saudi oud'],
    hiphop_rap: ['saudi rap', 'arabic hip hop'],
  },
  FR: {
    all: ['french hits', 'chanson pop', 'french rap'],
    hiphop_rap: ['rap francais', 'ninho', 'booba'],
    electronic: ['french house', 'daft punk', 'french electro'],
  },
  US: {
    all: ['billboard hot', 'us top songs', 'american pop'],
    hiphop_rap: ['american rap', 'atlanta trap', 'kendrick lamar'],
    rnb_soul: ['american rnb', 'the weeknd', 'sza'],
  },
  GB: {
    all: ['uk charts', 'british pop', 'uk top hits'],
    hiphop_rap: ['uk drill', 'grime', 'central cee'],
    rock_alt: ['british indie', 'britpop', 'arctic monkeys'],
  },
  NG: {
    all: ['nigerian afrobeats', 'burna boy', 'wizkid'],
    afrobeats: ['afrobeats lagos', 'wizkid', 'davido'],
  },
  JP: {
    all: ['jpop hits', 'japanese music', 'yoasobi'],
    anime_ost: ['anime opening', 'sawano hiroyuki', 'studio ghibli'],
    pop: ['jpop', 'kenshi yonezu', 'ado'],
  },
  KR: {
    all: ['kpop hits', 'korean pop', 'seoul music'],
    pop: ['kpop', 'bts', 'newjeans'],
    hiphop_rap: ['khiphop', 'korean rap'],
  },
  BR: {
    all: ['brazil hits', 'sertanejo', 'mpb brasil'],
    latin: ['baile funk', 'anitta', 'funk carioca'],
  },
  ES: {
    all: ['spain top hits', 'spanish pop', 'rosalia'],
    latin: ['reggaeton spain', 'urbano espanol', 'quevedo'],
  },
  DE: {
    all: ['german hits', 'deutschpop', 'berlin club'],
    hiphop_rap: ['deutschrap', 'apache 207', 'german rap'],
    electronic: ['berlin techno', 'german house', 'paul kalkbrenner'],
  },
};

function resolveStorefront(countryCode: string): string {
  const clean = countryCode.trim().toUpperCase();
  if (!clean || clean === 'ALL' || clean.length !== 2) {
    return 'us';
  }
  return clean.toLowerCase();
}

function buildSearchTerms(query: BattleCatalogQuery): string[] {
  const customTerm = query.searchTerm?.trim();
  if (customTerm) {
    return [customTerm];
  }

  const code = query.countryCode.trim().toUpperCase() || 'ALL';
  const genre = query.genreId.trim().toLowerCase() || 'all';
  const countryMap = COUNTRY_GENRE_HINTS[code];
  const hinted = countryMap?.[genre] ?? countryMap?.all;
  if (hinted && hinted.length > 0) {
    return [...hinted].slice(0, MAX_FANOUT_QUERIES);
  }

  const baseTerms = GENRE_SEARCH_TERMS[genre] ?? GENRE_SEARCH_TERMS.all;
  if (code !== 'ALL' && code.length === 2) {
    return [`${baseTerms[0]} ${code}`, baseTerms[1] ?? baseTerms[0]].slice(0, MAX_FANOUT_QUERIES);
  }
  return [...baseTerms].slice(0, MAX_FANOUT_QUERIES);
}

function makeCacheKey(query: BattleCatalogQuery, storefront: string, terms: readonly string[]): string {
  const yf = query.yearFilter ? `${query.yearFilter.from}-${query.yearFilter.to}` : 'any';
  return [
    storefront,
    query.countryCode.toUpperCase(),
    query.genreId.toLowerCase(),
    query.scope,
    query.limit,
    yf,
    terms.join('|').toLowerCase(),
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

function normalizeTrackItem(
  raw: ItunesSearchTrackRaw,
  countryCode: string,
): BattleCompetitor | null {
  if (!raw.trackId || !raw.trackName || !raw.artistName) return null;
  const previewUrl = raw.previewUrl?.trim();
  if (!previewUrl || !previewUrl.startsWith('https://')) return null;

  const externalId = String(raw.trackId);
  const coverUrl = upgradeItunesArtworkUrl(raw.artworkUrl100 ?? raw.artworkUrl60);
  const releaseYear = parseReleaseYear(raw.releaseDate);
  const normalizedCountry = countryCode.toUpperCase() || 'ALL';
  const resolvedGenre = resolveGenre(
    [{ source: 'apple', rawLabel: raw.primaryGenreName || '' }],
    normalizedCountry,
  );

  return assignInitialNewcomerElo({
    id: `itunes:${externalId}`,
    provider: 'itunes',
    externalId,
    backupSources: [
      {
        provider: 'itunes',
        externalId,
        title: raw.trackName,
        previewUrl,
        coverUrl,
      },
    ],
    competitorType: 'track',
    title: raw.trackName.trim(),
    artistName: raw.artistName.trim(),
    artistExternalId: raw.artistId ? String(raw.artistId) : undefined,
    albumTitle: raw.collectionName?.trim(),
    releaseYear,
    countryCode: normalizedCountry,
    coverUrl,
    storeUrl: raw.trackViewUrl ?? raw.collectionViewUrl,
    previewUrl,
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
    primaryGenre: resolvedGenre.superGenre,
    subgenre: resolvedGenre.subgenre,
    genreConfidence: resolvedGenre.confidence,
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
  const terms = buildSearchTerms(query);
  const cacheKey = makeCacheKey(query, storefront, terms);

  const cached = readFromCache(cacheKey);
  if (cached) {
    return { items: cached, fromCache: true };
  }

  const perRequestLimit = Math.min(100, Math.max(query.limit * 2, 40));
  const urls = terms.map(
    (term) =>
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&country=${encodeURIComponent(storefront)}&limit=${perRequestLimit}`,
  );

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
      const normalized = normalizeTrackItem(row, query.countryCode);
      if (!normalized) continue;
      rawItems.push(normalized);
    }
  }

  const eligible = filterEligibleCompetitors(rawItems, {
    yearFilter: query.yearFilter,
  });

  const scopedRoster = buildTrackVsArtistRoster(eligible, query.scope).slice(0, Math.max(1, query.limit));
  if (scopedRoster.length > 0) {
    writeCache(cacheKey, scopedRoster);
  }
  return { items: scopedRoster, fromCache: false };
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
