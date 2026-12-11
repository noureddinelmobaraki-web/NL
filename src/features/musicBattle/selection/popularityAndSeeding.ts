import type { BattleCompetitor } from '../types/battleTypes';

export interface PopularityInputs {
  chartRankApple?: number;
  chartRankDeezer?: number;
  recentMomentum?: number; // 0..1
  fanbaseScore?: number;   // 0..1
  trackDepth?: number;     // 0..1
}

function rankToUnitScore(rank?: number): number {
  if (typeof rank !== 'number' || !Number.isFinite(rank) || rank <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - (rank - 1) / 100));
}

export function computePopularityIndex(inputs: PopularityInputs): number {
  const cApple = rankToUnitScore(inputs.chartRankApple);
  const cDeezer = rankToUnitScore(inputs.chartRankDeezer);
  const r = Math.max(0, Math.min(1, inputs.recentMomentum ?? Math.max(cApple, cDeezer) * 0.8));
  const f = Math.max(0, Math.min(1, inputs.fanbaseScore ?? (cApple + cDeezer) * 0.5));
  const t = Math.max(0, Math.min(1, inputs.trackDepth ?? 0.4));

  const raw = 100 * (0.30 * cApple + 0.25 * cDeezer + 0.20 * r + 0.15 * f + 0.10 * t);
  return Math.round(raw * 100) / 100;
}

export function computeSeedScore(competitor: BattleCompetitor): number {
  const pi =
    typeof competitor.popularityIndex === 'number'
      ? competitor.popularityIndex
      : computePopularityIndex({
          chartRankApple: competitor.chartRankApple,
          chartRankDeezer: competitor.chartRankDeezer,
          trackDepth: Math.min(1, ((competitor.signatureTracks?.length ?? 0) + 1) / 3),
        });

  const eloNorm = Math.max(0, Math.min(100, ((competitor.eloRating - 1200) / 600) * 100));
  const alpha = Math.max(0.2, 1 - competitor.matchesPlayed / 30);
  return Math.round((alpha * pi + (1 - alpha) * eloNorm) * 100) / 100;
}

/**
 * Top 10 chart newcomers start between 1520..1580 Elo instead of flat 1500
 * so early upsets and rankings reflect real-world momentum.
 */
export function assignInitialNewcomerElo(competitor: BattleCompetitor): BattleCompetitor {
  const pi = computePopularityIndex({
    chartRankApple: competitor.chartRankApple,
    chartRankDeezer: competitor.chartRankDeezer,
    trackDepth: Math.min(1, ((competitor.signatureTracks?.length ?? 0) + 1) / 3),
  });

  if (competitor.matchesPlayed > 0) {
    return { ...competitor, popularityIndex: pi };
  }

  const bestRank = Math.min(
    competitor.chartRankApple ?? 9999,
    competitor.chartRankDeezer ?? 9999,
  );

  let initialElo = competitor.eloRating;
  if (bestRank >= 1 && bestRank <= 10 && competitor.eloRating === 1500) {
    // Rank 1 -> 1580, Rank 10 -> 1520
    initialElo = Math.round(1580 - ((bestRank - 1) / 9) * 60);
  }

  return {
    ...competitor,
    eloRating: initialElo,
    popularityIndex: pi,
  };
}
