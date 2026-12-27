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

const HIPHOP_RAP_POSITIVE_RE =
  /\b(hip[\s-]?hop|rap|trap|drill|grime|boom[\s-]?bap|hiphop_rap|darija\s+rap|french\s+rap|uk\s+rap)\b/i;

const HIPHOP_RAP_ACOUSTIC_WORLD_EXCLUDED_RE =
  /\b(oud|world|world\s+music|classical|jazz|acoustic|instrumental|amazigh|berber|malhoun|mediterranean|north\s+african|chaabi|shaabi|rai|raï|tarab|gnawa|andalusi|folk|traditional|singer[\s-]?songwriter)\b/i;

const HIPHOP_RAP_EXCLUDED_RE =
  /\b(oud|world|world\s+music|classical|jazz|acoustic|instrumental|amazigh|berber|malhoun|mediterranean|north\s+african|chaabi|shaabi|rai|raï|tarab|arabic\s+pop|arab_oriental|pop_arabic|pop|khaliji|khaleeji|gnawa|andalusi|mahraganat|folk|traditional|singer[\s-]?songwriter|rock|rock_alt|electronic|r\s*&\s*b|rnb|rnb_soul|soul|afrobeat|afrobeats|latin|reggaeton|anime_ost)\b/i;

export const NON_MUSIC_EXCLUDED_RE =
  /\b(adhan|azan|athaan|call\s+to\s+prayer|islamic\s+call|quran|qur['’]?an|surah|sura\b|tilawat|recitation|ruqyah|khutbah|sermon|nasheed|naat|white\s+noise|brown\s+noise|rain\s+sounds|sleep\s+sounds|asmr)\b/i;

export function isNonMusicExcludedEntry(title?: string, artistName?: string): boolean {
  const combined = `${title ?? ''} ${artistName ?? ''}`.trim();
  return Boolean(combined) && NON_MUSIC_EXCLUDED_RE.test(combined);
}

export type StrictGenreGateCandidate = Pick<
  BattleCompetitor,
  'primaryGenre' | 'subgenre' | 'genreConfidence' | 'artistName' | 'countryCode'
> & {
  title?: string;
  genres?: readonly string[];
};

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
  if (isNonMusicExcludedEntry((item as { title?: string }).title, item.artistName)) {
    return false;
  }

  const requested = (requestedGenreId || '').trim().toLowerCase();
  if (!requested || requested === 'all') {
    return true;
  }

  const effectiveCountry = resolveEffectiveCountry(requestedCountryCode, item.countryCode);
  const rawPrimary = (item.primaryGenre || '').trim();
  const lowerPrimary = rawPrimary.toLowerCase();
  const existingSubgenre = (item.subgenre || '').trim().toLowerCase();

  // Negative Exclusion Rule for hiphop_rap:
  // Always reject acoustic/oud/world/classical/jazz/traditional/amazigh tags (even when
  // co-listed alongside hiphop_rap in older shards), and reject other explicit non-rap
  // metadata unless the item's own primary genre is unambiguously Hip-Hop/Rap.
  const hasExplicitConfidence =
    typeof item.genreConfidence !== 'number' || item.genreConfidence >= 0.5;
  if (requested === 'hiphop_rap') {
    const allCandidateTags = [
      rawPrimary,
      existingSubgenre,
      ...(Array.isArray(item.genres) ? item.genres : []),
    ].filter((tag): tag is string => Boolean(tag && tag.trim()));

    const hasAcousticWorldConflict = allCandidateTags.some((tag) =>
      HIPHOP_RAP_ACOUSTIC_WORLD_EXCLUDED_RE.test(tag),
    );
    if (hasAcousticWorldConflict) {
      return false;
    }

    if (hasExplicitConfidence) {
      const primaryIsExplicitRap =
        lowerPrimary === 'hiphop_rap' || HIPHOP_RAP_POSITIVE_RE.test(rawPrimary);
      const primaryIsExcluded =
        !primaryIsExplicitRap &&
        Boolean(rawPrimary) &&
        !GENERIC_GENRE_LABELS.has(lowerPrimary) &&
        HIPHOP_RAP_EXCLUDED_RE.test(rawPrimary);
      if (primaryIsExcluded) {
        return false;
      }
      if (!primaryIsExplicitRap && existingSubgenre && HIPHOP_RAP_EXCLUDED_RE.test(existingSubgenre)) {
        return false;
      }
      if (
        !primaryIsExplicitRap &&
        Array.isArray(item.genres) &&
        item.genres.length > 0 &&
        item.genres.some((g) => HIPHOP_RAP_EXCLUDED_RE.test(g) && !HIPHOP_RAP_POSITIVE_RE.test(g))
      ) {
        return false;
      }
    }
  }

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
