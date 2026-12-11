import type { BattleCountryEntry, BattleRegion } from '../types/battleTypes';

export const FALLBACK_BATTLE_COUNTRIES: readonly BattleCountryEntry[] = [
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
];

let cachedCountries: BattleCountryEntry[] | null = null;
let inflightRequest: Promise<BattleCountryEntry[]> | null = null;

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

export async function loadBattleCountries(
  fetcher: typeof fetch = globalThis.fetch,
): Promise<BattleCountryEntry[]> {
  if (cachedCountries) {
    return cachedCountries;
  }
  if (inflightRequest) {
    return inflightRequest;
  }

  inflightRequest = (async () => {
    try {
      if (typeof fetcher !== 'function') {
        cachedCountries = [...FALLBACK_BATTLE_COUNTRIES];
        return cachedCountries;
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
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return 0;
  });
}
