import type { BattleCompetitor, BattleYearFilter } from '../types/battleTypes';
import { makeCanonicalTrackKey } from './normalizeArtistName';
import { matchesStrictBattleGenre } from './strictGenreGate';

export const VERSION_NOISE_RE =
  /\b(remix|sped\s?up|slowed|reverb|live|instrumental|karaoke|acoustic\s+version|8d|nightcore|tribute\s+to|ringtone|lullaby)\b/i;

export type ExplicitPolicy = 'allow' | 'prefer_clean' | 'exclude';

export interface EligibilityOptions {
  explicitPolicy?: ExplicitPolicy;
  yearFilter?: BattleYearFilter | null;
  genreId?: string;
  countryCode?: string;
  minGenreConfidence?: number;
  minCountryConfidence?: number;
  allowVersionNoise?: boolean;
}

export function isVersionNoiseTitle(title: string): boolean {
  return VERSION_NOISE_RE.test(title);
}

function getBestChartRank(item: BattleCompetitor): number {
  const apple = typeof item.chartRankApple === 'number' && item.chartRankApple > 0 ? item.chartRankApple : 9999;
  const deezer = typeof item.chartRankDeezer === 'number' && item.chartRankDeezer > 0 ? item.chartRankDeezer : 9999;
  return Math.min(apple, deezer);
}

export function filterEligibleCompetitors(
  items: readonly BattleCompetitor[],
  options?: EligibilityOptions,
): BattleCompetitor[] {
  const explicitPolicy = options?.explicitPolicy ?? 'allow';
  const minGenreConfidence = options?.minGenreConfidence ?? 0;
  const minCountryConfidence = options?.minCountryConfidence ?? 0;
  const allowVersionNoise = options?.allowVersionNoise ?? false;
  const yearFilter = options?.yearFilter ?? null;
  const genreId = options?.genreId?.trim().toLowerCase();
  const countryCode = options?.countryCode?.trim().toUpperCase();

  const deduped = new Map<string, BattleCompetitor>();

  for (const item of items) {
    if (!item.isActive) continue;
    if (!item.previewUrl || !item.previewUrl.startsWith('https://')) continue;
    if (!allowVersionNoise && isVersionNoiseTitle(item.title)) continue;
    if (explicitPolicy === 'exclude' && item.isExplicit) continue;
    if (yearFilter) {
      if (typeof item.releaseYear !== 'number') continue;
      if (item.releaseYear < yearFilter.from || item.releaseYear > yearFilter.to) continue;
    }
    if (genreId && genreId !== 'all' && !matchesStrictBattleGenre(item, genreId, countryCode)) {
      continue;
    }
    if (typeof item.genreConfidence === 'number' && item.genreConfidence < minGenreConfidence) {
      continue;
    }
    if (typeof item.countryConfidence === 'number' && item.countryConfidence < minCountryConfidence) {
      continue;
    }

    const key = makeCanonicalTrackKey(item.artistName, item.title, item.isrc);
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, item);
      continue;
    }

    const existingRank = getBestChartRank(existing);
    const candidateRank = getBestChartRank(item);
    const preferCleanSwap = explicitPolicy === 'prefer_clean' && existing.isExplicit && !item.isExplicit;
    const betterRank = candidateRank < existingRank;
    const betterElo = candidateRank === existingRank && item.eloRating > existing.eloRating;

    if (preferCleanSwap || betterRank || betterElo) {
      const mergedBackups = [...item.backupSources];
      for (const b of existing.backupSources) {
        if (!mergedBackups.some((m) => m.provider === b.provider && m.externalId === b.externalId)) {
          mergedBackups.push(b);
        }
      }
      deduped.set(key, {
        ...item,
        backupSources: mergedBackups,
        coverUrl: item.coverUrl ?? existing.coverUrl,
        releaseYear: item.releaseYear ?? existing.releaseYear,
        chartRankApple: item.chartRankApple ?? existing.chartRankApple,
        chartRankDeezer: item.chartRankDeezer ?? existing.chartRankDeezer,
      });
    }
  }

  return [...deduped.values()];
}
