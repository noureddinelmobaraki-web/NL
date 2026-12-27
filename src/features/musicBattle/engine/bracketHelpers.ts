import { fisherYatesShuffle, mulberry32 } from '../selection/drawWithPots';
import type {
  BattleBackupSource,
  BattleBracketSize,
  BattleChampionshipSession,
  BattleCompetitor,
  BattleMatchup,
  BattlePathMatchRecord,
  BattlePathRound,
  BattleSeasonRoundSchedule,
} from '../types/battleTypes';

export function getKnockoutRoundLabel(remainingCompetitors: number): string {
  switch (remainingCompetitors) {
    case 128:
      return 'Round of 128';
    case 64:
      return 'Round of 64';
    case 32:
      return 'Round of 32';
    case 16:
      return 'Round of 16';
    case 8:
      return 'Quarterfinals';
    case 4:
      return 'Semifinals';
    case 2:
      return 'Final';
    default:
      return 'Round';
  }
}

export function nextPowerOfTwo(count: number, maxSize: BattleBracketSize): number {
  let size = 2;
  while (size < count && size < maxSize) {
    size *= 2;
  }
  return size;
}

export function buildCanonicalSeedOrder(size: number): number[] {
  let order = [0, 1];
  while (order.length < size) {
    const nextTotal = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextTotal - 1 - seed);
    }
    order = expanded;
  }
  return order;
}

function hashStringToUint32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function getBackupTrackKey(source: Pick<BattleBackupSource, 'externalId' | 'previewUrl'>): string {
  return (source.externalId || source.previewUrl || '').trim();
}

function collectDistinctTrackPool(competitor: BattleCompetitor): BattleBackupSource[] {
  const rawPool: BattleBackupSource[] = [
    ...(competitor.signatureTracks ?? []),
    ...(competitor.auditionTracks ?? []),
  ];

  const distinctPool: BattleBackupSource[] = [];
  const seenKeys = new Set<string>();
  for (const track of rawPool) {
    const key = getBackupTrackKey(track);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    distinctPool.push(track);
  }
  return distinctPool;
}

/**
 * Deterministically shuffles an Artist or Album competitor's distinct track deck
 * once at session creation so each session opens with a fresh track and advances
 * through the deck without replacement.
 */
export function initializeCompetitorTrackDeck(
  competitor: BattleCompetitor,
  sessionSeed: number,
): BattleCompetitor {
  if (competitor.competitorType !== 'artist' && competitor.competitorType !== 'album') {
    return competitor;
  }

  const distinctPool = collectDistinctTrackPool(competitor);
  if (distinctPool.length < 2) {
    return competitor;
  }

  const rng = mulberry32((sessionSeed ^ hashStringToUint32(competitor.id)) >>> 0);
  const shuffledDeck = fisherYatesShuffle(distinctPool, rng);
  const openingTrack = shuffledDeck[0];
  const openingKey = getBackupTrackKey(openingTrack);
  const reorderedBackups = [
    openingTrack,
    ...competitor.backupSources.filter((b) => getBackupTrackKey(b) !== openingKey),
  ];

  const preservePortraitCover =
    competitor.competitorType === 'artist' && Boolean(competitor.artistPortraitUrl);

  return {
    ...competitor,
    provider: openingTrack.provider,
    externalId: openingTrack.externalId,
    previewUrl: openingTrack.previewUrl,
    itunesPreviewUrl: openingTrack.itunesPreviewUrl,
    deezerPreviewUrl: openingTrack.deezerPreviewUrl,
    coverUrl: preservePortraitCover
      ? competitor.artistPortraitUrl
      : openingTrack.coverUrl ?? competitor.coverUrl,
    signatureTracks: shuffledDeck,
    auditionTracks: shuffledDeck.slice(0, 3),
    backupSources: reorderedBackups,
    playedTrackIds: [],
  };
}

/**
 * Rotates an advancing artist/album competitor to an unplayed track from their
 * `signatureTracks` / `auditionTracks` pool so advancing winners showcase a fresh
 * hit in the next round instead of repeating the same snippet all tournament.
 */
export function rotateCompetitorTrackForNextRound(
  competitor: BattleCompetitor,
  rotationSeed?: number,
): BattleCompetitor {
  if (competitor.competitorType === 'track') {
    return competitor;
  }

  const distinctPool = collectDistinctTrackPool(competitor);
  if (distinctPool.length < 2) {
    return competitor;
  }

  const currentKey = (competitor.externalId || competitor.previewUrl || '').trim();
  const playedSet = new Set<string>(competitor.playedTrackIds ?? []);
  if (currentKey) {
    playedSet.add(currentKey);
  }

  const unplayedPool = distinctPool.filter((track) => {
    const k = getBackupTrackKey(track);
    return Boolean(k) && !playedSet.has(k);
  });

  const hasSeed = typeof rotationSeed === 'number' && Number.isFinite(rotationSeed);
  let nextTrack: BattleBackupSource | undefined;

  if (unplayedPool.length > 0) {
    if (hasSeed) {
      const rng = mulberry32(((rotationSeed as number) ^ hashStringToUint32(competitor.id)) >>> 0);
      nextTrack = unplayedPool[Math.floor(rng() * unplayedPool.length)];
    } else {
      nextTrack = unplayedPool[0];
    }
  } else {
    // All distinct tracks used: cycle fresh while avoiding immediate back-to-back repeat
    playedSet.clear();
    if (currentKey) playedSet.add(currentKey);
    const fallbackPool = distinctPool.filter((track) => getBackupTrackKey(track) !== currentKey);
    if (fallbackPool.length > 0) {
      if (hasSeed) {
        const rng = mulberry32(((rotationSeed as number) ^ hashStringToUint32(competitor.id)) >>> 0);
        nextTrack = fallbackPool[Math.floor(rng() * fallbackPool.length)];
      } else {
        nextTrack = fallbackPool[0];
      }
    } else {
      nextTrack = distinctPool[0];
    }
  }

  const nextKey = nextTrack ? getBackupTrackKey(nextTrack) : '';
  if (!nextTrack || (nextKey && nextKey === currentKey)) {
    return competitor;
  }

  const remainingUnplayed = distinctPool.filter((t) => {
    const k = getBackupTrackKey(t);
    return k !== nextKey && !playedSet.has(k);
  });
  const remainingPlayed = distinctPool.filter((t) => {
    const k = getBackupTrackKey(t);
    return k !== nextKey && playedSet.has(k);
  });
  const syncedAuditionTracks = [nextTrack, ...[...remainingUnplayed, ...remainingPlayed].slice(0, 2)];

  const reorderedBackups = [
    nextTrack,
    ...competitor.backupSources.filter((b) => getBackupTrackKey(b) !== nextKey),
  ];

  const preservePortraitCover =
    competitor.competitorType === 'artist' && Boolean(competitor.artistPortraitUrl);

  return {
    ...competitor,
    provider: nextTrack.provider,
    externalId: nextTrack.externalId,
    previewUrl: nextTrack.previewUrl,
    itunesPreviewUrl: nextTrack.itunesPreviewUrl,
    deezerPreviewUrl: nextTrack.deezerPreviewUrl,
    coverUrl: preservePortraitCover
      ? competitor.artistPortraitUrl
      : nextTrack.coverUrl ?? competitor.coverUrl,
    auditionTracks: syncedAuditionTracks,
    backupSources: reorderedBackups,
    playedTrackIds: Array.from(playedSet),
  };
}

export function buildRoundFromSlots(
  slots: readonly (BattleCompetitor | null)[],
  roundNumber: number,
  matchIdPrefix = '',
): { matchups: BattleMatchup[]; autoWinners: Map<number, BattleCompetitor>; slotCount: number } {
  const totalSlots = Math.max(1, Math.floor(slots.length / 2));
  const label = getKnockoutRoundLabel(slots.length);
  const matchups: BattleMatchup[] = [];
  const autoWinners = new Map<number, BattleCompetitor>();
  const prefix = matchIdPrefix ? `${matchIdPrefix}-` : '';

  for (let slotIndex = 0; slotIndex < totalSlots; slotIndex += 1) {
    const a = slots[slotIndex * 2] ?? null;
    const b = slots[slotIndex * 2 + 1] ?? null;
    if (a && b) {
      matchups.push({
        matchId: `${prefix}r${roundNumber}-s${slotIndex}`,
        roundNumber,
        roundLabel: label,
        slotIndex,
        competitorA: a,
        competitorB: b,
      });
    } else if (a) {
      autoWinners.set(slotIndex, a);
    } else if (b) {
      autoWinners.set(slotIndex, b);
    }
  }

  return { matchups, autoWinners, slotCount: totalSlots };
}

export function buildRoundRobinSchedule(
  competitors: readonly BattleCompetitor[],
): BattleSeasonRoundSchedule[] {
  const participants: Array<BattleCompetitor | null> = [...competitors];
  if (participants.length % 2 === 1) {
    participants.push(null);
  }
  const n = participants.length;
  if (n < 2) return [];

  const totalRounds = n - 1;
  const rotating = participants.slice(1);
  const fixed = participants[0];
  const schedule: BattleSeasonRoundSchedule[] = [];

  for (let roundIdx = 0; roundIdx < totalRounds; roundIdx += 1) {
    const ring = [fixed, ...rotating];
    const matchups: BattleMatchup[] = [];
    const roundNumber = roundIdx + 1;
    const label = `Matchday ${roundNumber}`;

    for (let i = 0; i < n / 2; i += 1) {
      const a = ring[i];
      const b = ring[n - 1 - i];
      if (a && b) {
        matchups.push({
          matchId: `md${roundNumber}-s${matchups.length}`,
          roundNumber,
          roundLabel: label,
          slotIndex: matchups.length,
          competitorA: a,
          competitorB: b,
        });
      }
    }

    schedule.push({ roundNumber, label, matchups });
    const last = rotating.pop();
    if (last !== undefined) {
      rotating.unshift(last);
    }
  }

  return schedule;
}

export function sortBySeedPriority(items: readonly BattleCompetitor[]): BattleCompetitor[] {
  return [...items].sort((a, b) => {
    if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

export function refreshMatchupCompetitors(
  matchups: readonly BattleMatchup[],
  rosterById: ReadonlyMap<string, BattleCompetitor>,
): BattleMatchup[] {
  return matchups.map((m) => ({
    ...m,
    competitorA: rosterById.get(m.competitorA.id) ?? m.competitorA,
    competitorB: rosterById.get(m.competitorB.id) ?? m.competitorB,
  }));
}

export function advanceKnockoutRound(
  session: BattleChampionshipSession,
  updatedRoster: readonly BattleCompetitor[],
  updatedRounds: BattlePathRound[],
  recentPairKeys: string[],
  history: BattlePathMatchRecord[],
  nowIso: string,
): BattleChampionshipSession {
  const rosterById = new Map(updatedRoster.map((c) => [c.id, c]));
  const nextIndex = session.currentMatchIndex + 1;

  if (nextIndex < session.roundMatchups.length) {
    return {
      ...session,
      roster: [...updatedRoster],
      roundMatchups: refreshMatchupCompetitors(session.roundMatchups, rosterById),
      currentMatchIndex: nextIndex,
      rounds: updatedRounds,
      history,
      recentPairKeys,
      updatedAt: nowIso,
    };
  }

  const currentRoundRecord = updatedRounds.find((r) => r.roundNumber === session.activeRoundNumber);
  const totalSlots = currentRoundRecord?.totalSlots ?? session.roundMatchups.length;
  const slotWinners = new Map<number, BattleCompetitor>();

  for (const match of currentRoundRecord?.matches ?? []) {
    const winner = rosterById.get(match.winnerId);
    if (winner) slotWinners.set(match.slotIndex, winner);
  }

  if (slotWinners.size < totalSlots) {
    const playedSlots = new Set((currentRoundRecord?.matches ?? []).map((m) => m.slotIndex));
    const advancingCandidates = updatedRoster.filter(
      (c) => ![...slotWinners.values()].some((w) => w.id === c.id) && !history.some((h) => h.loserId === c.id),
    );
    let idx = 0;
    for (let slot = 0; slot < totalSlots; slot += 1) {
      if (!playedSlots.has(slot) && !slotWinners.has(slot) && advancingCandidates[idx]) {
        slotWinners.set(slot, advancingCandidates[idx]);
        idx += 1;
      }
    }
  }

  if (totalSlots <= 1 && slotWinners.size === 1) {
    return {
      ...session,
      roster: [...updatedRoster],
      roundMatchups: [],
      currentMatchIndex: 0,
      rounds: updatedRounds,
      history,
      recentPairKeys,
      champion: [...slotWinners.values()][0],
      isComplete: true,
      updatedAt: nowIso,
    };
  }

  // Rotate each advancing winner to a fresh unplayed signature/audition track for the next round
  const rotationSeed = hashStringToUint32(`${session.sessionId}:r${session.activeRoundNumber + 1}`);
  const rotatedWinners = new Map<number, BattleCompetitor>();
  const rotatedById = new Map<string, BattleCompetitor>();
  for (const [slot, winner] of slotWinners.entries()) {
    const rotated = rotateCompetitorTrackForNextRound(winner, rotationSeed);
    rotatedWinners.set(slot, rotated);
    rotatedById.set(rotated.id, rotated);
  }

  const nextRoster = updatedRoster.map((c) => rotatedById.get(c.id) ?? c);

  let nextRoundNumber = session.activeRoundNumber + 1;
  let nextSlots: Array<BattleCompetitor | null> = Array.from(
    { length: totalSlots },
    (_, i) => rotatedWinners.get(i) ?? null,
  );
  let built = buildRoundFromSlots(nextSlots, nextRoundNumber);

  while (built.matchups.length === 0 && built.autoWinners.size > 1) {
    nextSlots = Array.from({ length: built.slotCount }, (_, i) => built.autoWinners.get(i) ?? null);
    nextRoundNumber += 1;
    built = buildRoundFromSlots(nextSlots, nextRoundNumber);
  }

  if (built.matchups.length === 0) {
    return {
      ...session,
      roster: nextRoster,
      activeRoundNumber: nextRoundNumber,
      roundMatchups: [],
      currentMatchIndex: 0,
      rounds: updatedRounds,
      history,
      recentPairKeys,
      champion: [...built.autoWinners.values()][0] ?? null,
      isComplete: true,
      updatedAt: nowIso,
    };
  }

  return {
    ...session,
    roster: nextRoster,
    activeRoundNumber: nextRoundNumber,
    roundMatchups: built.matchups,
    currentMatchIndex: 0,
    rounds: [
      ...updatedRounds,
      {
        roundNumber: nextRoundNumber,
        label: getKnockoutRoundLabel(built.slotCount * 2),
        matches: [],
        totalSlots: built.slotCount,
      },
    ],
    history,
    recentPairKeys,
    updatedAt: nowIso,
  };
}
