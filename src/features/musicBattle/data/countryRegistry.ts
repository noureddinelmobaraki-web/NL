import type { BattleCountryEntry, BattleRegion } from '../types/battleTypes';

const FEATURED_PRIORITY_ORDER: readonly string[] = [
  'MA',
  'ALL',
  'EG',
  'SA',
  'DZ',
  'TN',
  'LB',
  'AE',
  'QA',
  'KW',
  'JO',
  'IQ',
  'OM',
  'LY',
  'PS',
  'SY',
  'US',
  'FR',
  'GB',
  'DE',
  'ES',
  'BR',
  'NG',
  'JP',
  'KR',
];

export const FEATURED_COUNTRY_PRIORITY: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(FEATURED_PRIORITY_ORDER.map((code, index) => [code, index + 1])),
);

export function getFeaturedCountryPriority(code: string): number {
  const rank = FEATURED_COUNTRY_PRIORITY[code.toUpperCase()];
  return rank ?? Number.MAX_SAFE_INTEGER;
}

export const FALLBACK_BATTLE_COUNTRIES: readonly BattleCountryEntry[] = [
  {
    code: 'MA',
    nameEn: 'Morocco',
    nameAr: 'المغرب',
    region: 'MENA',
    appleStorefront: 'ma',
    deezerHint: 'morocco-rap-top',
    featuredGenres: ['hiphop_rap', 'arab_oriental', 'pop'],
    isPinned: true,
  },
  {
    code: 'ALL',
    nameEn: 'Global Arena',
    nameAr: 'الساحة العالمية',
    region: 'ALL',
    appleStorefront: 'us',
    deezerHint: 'global-top-charts',
    featuredGenres: ['pop', 'hiphop_rap', 'electronic', 'latin'],
    isPinned: true,
  },
  {
    code: 'EG',
    nameEn: 'Egypt',
    nameAr: 'مصر',
    region: 'MENA',
    appleStorefront: 'eg',
    deezerHint: 'egypt-mahraganat-pop',
    featuredGenres: ['arab_oriental', 'hiphop_rap', 'pop'],
    isPinned: true,
  },
  {
    code: 'SA',
    nameEn: 'Saudi Arabia',
    nameAr: 'السعودية',
    region: 'MENA',
    appleStorefront: 'sa',
    deezerHint: 'saudi-khaliji-top',
    featuredGenres: ['arab_oriental', 'pop', 'hiphop_rap'],
    isPinned: true,
  },
  {
    code: 'US',
    nameEn: 'United States',
    nameAr: 'الولايات المتحدة',
    region: 'AMERICAS',
    appleStorefront: 'us',
    deezerHint: 'usa-billboard-top',
    featuredGenres: ['hiphop_rap', 'pop', 'rnb_soul', 'rock_alt'],
    isPinned: true,
  },
  {
    code: 'FR',
    nameEn: 'France',
    nameAr: 'فرنسا',
    region: 'EUROPE',
    appleStorefront: 'fr',
    deezerHint: 'france-rap-pop',
    featuredGenres: ['hiphop_rap', 'pop', 'electronic'],
    isPinned: true,
  },
  {
    code: 'GB',
    nameEn: 'United Kingdom',
    nameAr: 'المملكة المتحدة',
    region: 'EUROPE',
    appleStorefront: 'gb',
    deezerHint: 'uk-top-charts',
    featuredGenres: ['pop', 'hiphop_rap', 'rock_alt', 'electronic'],
    isPinned: true,
  },
];

const REMOTE_COUNTRIES_URL =
  'https://huggingface.co/datasets/Nordinegb/nl-music-atlas/resolve/main/meta/battle_countries_171.json';
const REMOTE_COUNTRIES_CACHE_KEY = 'nl_battle_countries_171_v2';
const REMOTE_COUNTRIES_TTL_MS = 24 * 60 * 60 * 1000;
const REMOTE_COUNTRIES_TIMEOUT_MS = 4500;

let cachedCountries: BattleCountryEntry[] | null = null;
let inflightRequest: Promise<BattleCountryEntry[]> | null = null;

export function getCachedBattleCountries(): readonly BattleCountryEntry[] {
  return cachedCountries ?? FALLBACK_BATTLE_COUNTRIES;
}

function isValidCountryEntry(value: unknown): value is BattleCountryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.nameEn === 'string' &&
    typeof candidate.nameAr === 'string' &&
    typeof candidate.region === 'string' &&
    typeof candidate.appleStorefront === 'string' &&
    typeof candidate.deezerHint === 'string' &&
    Array.isArray(candidate.featuredGenres) &&
    typeof candidate.isPinned === 'boolean'
  );
}

function readCachedRemoteCountries(): BattleCountryEntry[] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(REMOTE_COUNTRIES_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as { fetchedAt?: unknown; entries?: unknown };
    if (
      typeof record.fetchedAt !== 'number' ||
      Date.now() - record.fetchedAt >= REMOTE_COUNTRIES_TTL_MS ||
      !Array.isArray(record.entries)
    ) {
      return null;
    }
    const validEntries = record.entries.filter(isValidCountryEntry);
    return validEntries.length >= 100 ? validEntries : null;
  } catch {
    return null;
  }
}

function writeCachedRemoteCountries(entries: BattleCountryEntry[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      REMOTE_COUNTRIES_CACHE_KEY,
      JSON.stringify({ fetchedAt: Date.now(), entries }),
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function loadBattleCountries(
  fetcher: typeof fetch = globalThis.fetch,
): Promise<BattleCountryEntry[]> {
  if (cachedCountries) {
    return cachedCountries;
  }
  if (inflightRequest) {
    return inflightRequest;
  }

  const useRemoteAtlasRegistry = fetcher === globalThis.fetch;

  inflightRequest = (async () => {
    try {
      if (typeof fetcher !== 'function') {
        cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
        return cachedCountries;
      }

      if (useRemoteAtlasRegistry) {
        const localCached = readCachedRemoteCountries();
        if (localCached) {
          cachedCountries = localCached;
          return cachedCountries;
        }

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller
          ? setTimeout(() => controller.abort(), REMOTE_COUNTRIES_TIMEOUT_MS)
          : null;
        try {
          const remoteResponse = await fetcher(
            REMOTE_COUNTRIES_URL,
            controller ? { signal: controller.signal } : undefined,
          );
          if (remoteResponse.ok) {
            const remoteParsed: unknown = await remoteResponse.json();
            if (Array.isArray(remoteParsed)) {
              const validRemote = remoteParsed.filter(isValidCountryEntry);
              if (validRemote.length >= 100) {
                writeCachedRemoteCountries(validRemote);
                cachedCountries = validRemote;
                return cachedCountries;
              }
            }
          }
        } catch {
          // Fall back cleanly to bundled /data/battle-countries.json
        } finally {
          if (timeoutId !== null) {
            clearTimeout(timeoutId);
          }
        }
      }

      const response = await fetcher('/data/battle-countries.json');
      if (!response.ok) {
        cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
        return cachedCountries;
      }
      const parsed: unknown = await response.json();
      if (!Array.isArray(parsed)) {
        cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
        return cachedCountries;
      }
      const validEntries = parsed.filter(isValidCountryEntry);
      if (validEntries.length === 0) {
        cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
        return cachedCountries;
      }
      cachedCountries = validEntries;
      return cachedCountries;
    } catch {
      cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
      return cachedCountries;
    } finally {
      inflightRequest = null;
    }
  })();

  return inflightRequest;
}

export function resetBattleCountriesCache(): void {
  cachedCountries = null;
  inflightRequest = null;
}

export function normalizeArabicSearch(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim();
}

function getSearchMatchTier(entry: BattleCountryEntry, normalizedQuery: string): number {
  const codeLower = entry.code.toLowerCase();
  const enLower = entry.nameEn.toLowerCase();
  const arNorm = normalizeArabicSearch(entry.nameAr);

  if (codeLower === normalizedQuery || enLower === normalizedQuery || arNorm === normalizedQuery) {
    return 0;
  }
  if (
    codeLower.startsWith(normalizedQuery) ||
    enLower.startsWith(normalizedQuery) ||
    arNorm.startsWith(normalizedQuery)
  ) {
    return 1;
  }
  return 2;
}

export function filterBattleCountries(
  countries: readonly BattleCountryEntry[],
  query: string,
  region?: BattleRegion,
): BattleCountryEntry[] {
  const normalizedQuery = normalizeArabicSearch(query);

  const filtered = countries.filter((entry) => {
    if (region && region !== 'ALL' && entry.region !== region) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const codeMatch = entry.code.toLowerCase().includes(normalizedQuery);
    const enMatch = entry.nameEn.toLowerCase().includes(normalizedQuery);
    const arMatch = normalizeArabicSearch(entry.nameAr).includes(normalizedQuery);
    return codeMatch || enMatch || arMatch;
  });

  return [...filtered].sort((a, b) => {
    if (normalizedQuery) {
      const tierDiff = getSearchMatchTier(a, normalizedQuery) - getSearchMatchTier(b, normalizedQuery);
      if (tierDiff !== 0) {
        return tierDiff;
      }
    }

    const priorityDiff = getFeaturedCountryPriority(a.code) - getFeaturedCountryPriority(b.code);
    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }

    return a.nameEn.localeCompare(b.nameEn, 'en', { sensitivity: 'base' });
  });
}
