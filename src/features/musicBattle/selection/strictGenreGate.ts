import { isLeadArtistSeededForGenre } from '../data/countryArtistSeeds';
import type { BattleCompetitor } from '../types/battleTypes';
import { resolveGenre } from './resolveGenre';

export const STRICT_BATTLE_GENRE_IDS = new Set([
  'all',
  'hiphop_rap',
  'pop',
  'rock_alt',
  'rnb_soul',
  'electronic',
  'arab_oriental',
  'afrobeats',
  'latin',
  'anime_ost',
]);

const GENERIC_GENRE_LABELS = new Set([
  '',
  'all',
  'music',
  'world',
  'worldwide',
  'other',
  'unknown',
]);

const ARAB_ORIENTAL_ALLOWED_SUBGENRES = new Set([
  'rai',
  'rai_chaabi',
  'chaabi',
  'tarab',
  'khaliji',
  'pop_arabic',
]);

export type StrictGenreGateCandidate = Pick<
  BattleCompetitor,
  'primaryGenre' | 'subgenre' | 'genreConfidence' | 'artistName' | 'countryCode'
>;

function normalizeRawGenreLabel(rawLabel: string): string {
  return rawLabel
    .trim()
    .replace(/afro[\s-]+pop/gi, 'afropop')
    .replace(/r\s*&\s*b/gi, 'r&b')
    .replace(/\balternative\b/gi, 'indie rock');
}

function resolveEffectiveCountry(
  requestedCountryCode: string | undefined,
  itemCountryCode: string | undefined,
): string {
  const cleanRequested = (requestedCountryCode || '').trim().toUpperCase();
  if (cleanRequested && cleanRequested !== 'ALL') {
    return cleanRequested;
  }
  const cleanItem = (itemCountryCode || '').trim().toUpperCase();
  return cleanItem || 'ALL';
}

export function matchesStrictBattleGenre(
  item: StrictGenreGateCandidate,
  requestedGenreId: string,
  requestedCountryCode?: string,
): boolean {
  const requested = (requestedGenreId || '').trim().toLowerCase();
  if (!requested || requested === 'all') {
    return true;
  }

  const effectiveCountry = resolveEffectiveCountry(requestedCountryCode, item.countryCode);
  const rawPrimary = (item.primaryGenre || '').trim();
  const lowerPrimary = rawPrimary.toLowerCase();
  const existingSubgenre = (item.subgenre || '').trim().toLowerCase();

  // Missing, generic, or explicitly low-confidence genre -> trust only curated genre-specific lead artist seeds
  if (
    GENERIC_GENRE_LABELS.has(lowerPrimary) ||
    (typeof item.genreConfidence === 'number' && item.genreConfidence < 0.5)
  ) {
    return isLeadArtistSeededForGenre(item.artistName, effectiveCountry, requested);
  }

  let resolvedSuperGenre: string;
  let resolvedSubgenre: string;
  let confidence: number;

  if (STRICT_BATTLE_GENRE_IDS.has(lowerPrimary) && lowerPrimary !== 'all') {
    resolvedSuperGenre = lowerPrimary;
    resolvedSubgenre = existingSubgenre;
    confidence = typeof item.genreConfidence === 'number' ? item.genreConfidence : 1;
  } else {
    const normalizedLabel = normalizeRawGenreLabel(rawPrimary);
    const resolved = resolveGenre(
      [{ source: 'apple', rawLabel: normalizedLabel }],
      effectiveCountry,
    );
    resolvedSuperGenre = resolved.superGenre;
    resolvedSubgenre = existingSubgenre || resolved.subgenre;
    confidence =
      typeof item.genreConfidence === 'number'
        ? Math.min(item.genreConfidence, resolved.confidence)
        : resolved.confidence;
  }

  if (
    confidence < 0.5 ||
    !STRICT_BATTLE_GENRE_IDS.has(resolvedSuperGenre) ||
    resolvedSuperGenre === 'all'
  ) {
    return isLeadArtistSeededForGenre(item.artistName, effectiveCountry, requested);
  }

  // Explicit mutual-exclusion rule for confident genres
  if (resolvedSuperGenre === requested) {
    return true;
  }

  // Intentional narrow exception for Arabic & Oriental subgenres
  if (requested === 'arab_oriental' && ARAB_ORIENTAL_ALLOWED_SUBGENRES.has(resolvedSubgenre)) {
    return true;
  }

  // Preserve MENA Pop tracks resolved as arab_oriental/pop_arabic when Pop is explicitly requested
  if (
    requested === 'pop' &&
    resolvedSuperGenre === 'arab_oriental' &&
    resolvedSubgenre === 'pop_arabic'
  ) {
    return true;
  }

  return false;
}
