import type { BattleBackupSource, BattleCompetitor } from '../types/battleTypes';

/**
 * Selects up to 3 playable, year-diverse signature tracks for Artist Battle mode.
 * Pass 1: maximize year diversity (at most 1 track per releaseYear).
 * Pass 2: fill remaining slots up to maxTracks by best chart rank / Elo.
 */
export function selectSignatureTracks(
  artistTracks: readonly BattleCompetitor[],
  maxTracks = 3,
): BattleBackupSource[] {
  const playable = artistTracks.filter(
    (t) => Boolean(t.previewUrl && t.previewUrl.startsWith('https://')),
  );

  const sorted = [...playable].sort((a, b) => {
    const rankA = Math.min(a.chartRankApple ?? 9999, a.chartRankDeezer ?? 9999);
    const rankB = Math.min(b.chartRankApple ?? 9999, b.chartRankDeezer ?? 9999);
    if (rankA !== rankB) return rankA - rankB;
    if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
    return (b.releaseYear ?? 0) - (a.releaseYear ?? 0);
  });

  const chosen: BattleCompetitor[] = [];
  const usedYears = new Set<number>();

  for (const track of sorted) {
    if (chosen.length >= maxTracks) break;
    if (typeof track.releaseYear === 'number') {
      if (usedYears.has(track.releaseYear)) continue;
      usedYears.add(track.releaseYear);
    }
    chosen.push(track);
  }

  if (chosen.length < maxTracks) {
    for (const track of sorted) {
      if (chosen.length >= maxTracks) break;
      if (chosen.some((c) => c.id === track.id)) continue;
      chosen.push(track);
    }
  }

  return chosen.map((item) => ({
    provider: item.provider,
    externalId: item.externalId,
    title: item.title,
    previewUrl: item.previewUrl,
    coverUrl: item.coverUrl,
  }));
}
