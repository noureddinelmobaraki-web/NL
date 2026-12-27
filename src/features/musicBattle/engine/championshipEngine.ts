import {
  assignInitialNewcomerElo,
  createFreshDrawSeed,
  drawWithPots,
  type SeenRecencyMap,
} from '../selection';
import type {
  BattleChampionshipRunSummary,
  BattleChampionshipSession,
  BattleCompetitor,
  BattleMatchup,
  BattlePathMatchRecord,
  BattlePathRound,
  BattleSessionConfig,
  BattleStandingRow,
} from '../types/battleTypes';
import {
  advanceKnockoutRound,
  buildCanonicalSeedOrder,
  buildRoundFromSlots,
  buildRoundRobinSchedule,
  getKnockoutRoundLabel,
  initializeCompetitorTrackDeck,
  nextPowerOfTwo,
  refreshMatchupCompetitors,
  rotateCompetitorTrackForNextRound,
  sortBySeedPriority,
} from './bracketHelpers';
import {
  buildTrackVsArtistRoster,
  makeUnorderedPairKey,
  selectNextDuelPair,
} from './matchmakingEngine';
import {
  appendRecentForm,
  calculateDuelRatingUpdate,
  validateListenGate,
  type DuelRatingUpdate,
} from './ratingEngine';

export { getKnockoutRoundLabel };

export interface CreateChampionshipOptions {
  recentPairKeys?: readonly string[];
  recentOpeningDuelIds?: readonly string[];
  seed?: number;
  seenRecency?: SeenRecencyMap;
}

export interface RecordMatchWinnerMeta {
  listenAMs: number;
  listenBMs: number;
  blindMode?: boolean;
  guessCorrect?: boolean;
  bypassGate?: boolean;
}

export interface RecordMatchWinnerResult {
  session: BattleChampionshipSession;
  record: BattlePathMatchRecord;
  ratingUpdate: DuelRatingUpdate;
}

function resolvePlayableRoster(
  config: BattleSessionConfig,
  rawRoster: readonly BattleCompetitor[],
): BattleCompetitor[] {
  const scoped = buildTrackVsArtistRoster(rawRoster, config.scope).filter((item) => item.isActive);
  if (config.yearFilter) {
    const { from, to } = config.yearFilter;
    const yearFiltered = scoped.filter(
      (item) => typeof item.releaseYear === 'number' && item.releaseYear >= from && item.releaseYear <= to,
    );
    if (yearFiltered.length >= 4) return yearFiltered;
  }
  return scoped;
}

export function createChampionshipSession(
  config: BattleSessionConfig,
  rawRoster: readonly BattleCompetitor[],
  options?: CreateChampionshipOptions,
): BattleChampionshipSession {
  const nowIso = new Date().toISOString();
  const roster = resolvePlayableRoster(config, rawRoster);
  const recentKeys = [...(options?.recentPairKeys ?? [])];
  const seed = options?.seed ?? createFreshDrawSeed();
  const sessionNonce = createFreshDrawSeed().toString(36).slice(0, 5);
  const sessionId = `mb-${config.leagueSlug}-${Date.now().toString(36)}-${sessionNonce}`;

  if (roster.length < 2) {
    return {
      sessionId, config, roster, activeRoundNumber: 1, roundMatchups: [], currentMatchIndex: 0,
      rounds: [], history: [], recentPairKeys: recentKeys, champion: roster[0] ?? null,
      isComplete: true, createdAt: nowIso, updatedAt: nowIso,
    };
  }

  const initDeckForScope = (items: readonly BattleCompetitor[]): BattleCompetitor[] =>
    config.scope === 'artist' || config.scope === 'album'
      ? items.map((c) => initializeCompetitorTrackDeck(c, seed))
      : [...items];

  if (config.format === 'knockout' || config.format === 'year_cup') {
    const calibratedRoster = roster.map(assignInitialNewcomerElo);
    const rawSeeded =
      calibratedRoster.length >= 8
        ? drawWithPots(calibratedRoster, {
            bracketSize: config.bracketSize,
            drawSeed: options?.seed,
            seenRecency: options?.seenRecency,
            scope: config.scope,
          }).seededRoster
        : sortBySeedPriority(calibratedRoster).slice(0, config.bracketSize);
    const seeded = initDeckForScope(rawSeeded);
    const bracketSize = nextPowerOfTwo(seeded.length, config.bracketSize);
    const slots = buildCanonicalSeedOrder(bracketSize).map((idx) => seeded[idx] ?? null);
    let activeRoundNumber = 1;
    let built = buildRoundFromSlots(slots, activeRoundNumber, sessionId);
    while (built.matchups.length === 0 && built.autoWinners.size > 1) {
      const nextSlots = Array.from({ length: built.slotCount }, (_, i) => built.autoWinners.get(i) ?? null);
      activeRoundNumber += 1;
      built = buildRoundFromSlots(nextSlots, activeRoundNumber, sessionId);
    }

    // Opening-Duel Anti-Repeat: avoid opening with a competitor from the previous tournament's Duel 1
    const recentOpeningSet = new Set(options?.recentOpeningDuelIds ?? []);
    if (recentOpeningSet.size > 0 && built.matchups.length >= 2) {
      const firstMatch = built.matchups[0];
      const repeatsOpening =
        recentOpeningSet.has(firstMatch.competitorA.id) ||
        recentOpeningSet.has(firstMatch.competitorB.id);
      if (repeatsOpening) {
        const swapIdx = built.matchups.findIndex(
          (m, idx) =>
            idx > 0 &&
            !recentOpeningSet.has(m.competitorA.id) &&
            !recentOpeningSet.has(m.competitorB.id),
        );
        const fallbackIdx =
          swapIdx > 0
            ? swapIdx
            : built.matchups.findIndex(
                (m, idx) =>
                  idx > 0 &&
                  !(
                    recentOpeningSet.has(m.competitorA.id) &&
                    recentOpeningSet.has(m.competitorB.id)
                  ),
              );
        if (fallbackIdx > 0) {
          const target = built.matchups[fallbackIdx];
          built.matchups[0] = {
            ...target,
            slotIndex: firstMatch.slotIndex,
            matchId: firstMatch.matchId,
          };
          built.matchups[fallbackIdx] = {
            ...firstMatch,
            slotIndex: target.slotIndex,
            matchId: target.matchId,
          };
        }
      }
    }

    return {
      sessionId, config, roster: seeded, activeRoundNumber, roundMatchups: built.matchups, currentMatchIndex: 0,
      rounds: [{ roundNumber: activeRoundNumber, label: getKnockoutRoundLabel(built.slotCount * 2), matches: [], totalSlots: built.slotCount }],
      history: [], recentPairKeys: recentKeys,
      champion: built.matchups.length === 0 ? [...built.autoWinners.values()][0] ?? null : null,
      isComplete: built.matchups.length === 0, createdAt: nowIso, updatedAt: nowIso,
    };
  }

  if (config.format === 'season_league') {
    const leagueRoster = initDeckForScope(sortBySeedPriority(roster).slice(0, 12));
    const schedule = buildRoundRobinSchedule(leagueRoster);
    const firstRound = schedule[0];
    return {
      sessionId, config, roster: leagueRoster, activeRoundNumber: 1,
      roundMatchups: firstRound?.matchups ?? [], currentMatchIndex: 0,
      rounds: firstRound ? [{ roundNumber: 1, label: firstRound.label, matches: [], totalSlots: firstRound.matchups.length }] : [],
      history: [], recentPairKeys: recentKeys, seasonSchedule: schedule,
      champion: null, isComplete: schedule.length === 0, createdAt: nowIso, updatedAt: nowIso,
    };
  }

  const duelRoster = initDeckForScope(roster);
  const pair = selectNextDuelPair(duelRoster, new Set(recentKeys), { seed });
  const initialMatchups: BattleMatchup[] = pair
    ? [{ matchId: 'duel-r1', roundNumber: 1, roundLabel: 'Duel 1', slotIndex: 0, competitorA: pair[0], competitorB: pair[1] }]
    : [];

  return {
    sessionId, config, roster: duelRoster, activeRoundNumber: 1, roundMatchups: initialMatchups, currentMatchIndex: 0,
    rounds: [{ roundNumber: 1, label: 'Elo Duels', matches: [], totalSlots: config.duelTargetRounds ?? 12 }],
    history: [], recentPairKeys: recentKeys, champion: null,
    isComplete: initialMatchups.length === 0, createdAt: nowIso, updatedAt: nowIso,
  };
}

export function getCurrentMatchup(session: BattleChampionshipSession): BattleMatchup | null {
  return session.isComplete ? null : session.roundMatchups[session.currentMatchIndex] ?? null;
}

export function getUpcomingMatchups(session: BattleChampionshipSession, lookaheadCount = 2): BattleMatchup[] {
  if (session.isComplete || lookaheadCount <= 0) return [];
  if (session.config.format === 'duel_elo') {
    const current = getCurrentMatchup(session);
    const upcoming: BattleMatchup[] = [];
    const tempRecent = new Set(session.recentPairKeys);
    const excludeIds = new Set<string>();
    if (current) {
      tempRecent.add(makeUnorderedPairKey(current.competitorA.id, current.competitorB.id));
      if (session.roster.length >= 4) {
        excludeIds.add(current.competitorA.id);
        excludeIds.add(current.competitorB.id);
      }
    }
    for (let i = 0; i < lookaheadCount; i += 1) {
      const nextRound = session.history.length + 2 + i;
      const target = session.config.duelTargetRounds ?? 12;
      if (target > 0 && nextRound > target) break;
      const available = session.roster.filter((c) => !excludeIds.has(c.id)).length;
      const pair = selectNextDuelPair(session.roster, tempRecent, {
        seed: nextRound * 17,
        excludeIds: available >= 2 ? excludeIds : undefined,
      });
      if (!pair) break;
      tempRecent.add(makeUnorderedPairKey(pair[0].id, pair[1].id));
      excludeIds.add(pair[0].id);
      excludeIds.add(pair[1].id);
      upcoming.push({ matchId: `duel-r${nextRound}`, roundNumber: nextRound, roundLabel: `Duel ${nextRound}`, slotIndex: 0, competitorA: pair[0], competitorB: pair[1] });
    }
    return upcoming;
  }

  const upcoming = session.roundMatchups.slice(session.currentMatchIndex + 1, session.currentMatchIndex + 1 + lookaheadCount);
  if (session.config.format === 'season_league' && upcoming.length < lookaheadCount && session.seasonSchedule) {
    let nextRoundIdx = session.activeRoundNumber;
    while (upcoming.length < lookaheadCount && nextRoundIdx < session.seasonSchedule.length) {
      for (const m of session.seasonSchedule[nextRoundIdx].matchups) {
        if (upcoming.length >= lookaheadCount) break;
        upcoming.push(m);
      }
      nextRoundIdx += 1;
    }
  }
  return upcoming;
}

function applyRosterRatingUpdate(
  roster: readonly BattleCompetitor[],
  winnerId: string,
  loserId: string,
  update: DuelRatingUpdate,
): BattleCompetitor[] {
  return roster.map((item) => {
    if (item.id === winnerId) {
      return {
        ...item, eloRating: update.winnerNewElo, rd: update.winnerNewRd,
        matchesPlayed: item.matchesPlayed + 1, wins: item.wins + 1, votesFor: item.votesFor + 1,
        recentForm: appendRecentForm(item.recentForm, 'W'),
      };
    }
    if (item.id === loserId) {
      return {
        ...item, eloRating: update.loserNewElo, rd: update.loserNewRd,
        matchesPlayed: item.matchesPlayed + 1, losses: item.losses + 1, votesAgainst: item.votesAgainst + 1,
        recentForm: appendRecentForm(item.recentForm, 'L'),
      };
    }
    return item;
  });
}

export function computeStandings(roster: readonly BattleCompetitor[]): BattleStandingRow[] {
  const sorted = [...roster].sort((a, b) => {
    const ptsA = a.wins * 3 + a.draws;
    const ptsB = b.wins * 3 + b.draws;
    if (ptsB !== ptsA) return ptsB - ptsA;
    if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
    const diffA = a.votesFor - a.votesAgainst;
    const diffB = b.votesFor - b.votesAgainst;
    return diffB !== diffA ? diffB - diffA : b.wins - a.wins;
  });

  const total = sorted.length;
  const promoCutoff = total >= 4 ? Math.max(1, Math.floor(total * 0.25)) : 0;
  const relegStart = total >= 4 ? total - Math.max(1, Math.floor(total * 0.25)) : total;

  return sorted.map((competitor, index) => ({
    rank: index + 1,
    competitor,
    points: competitor.wins * 3 + competitor.draws,
    voteDiff: competitor.votesFor - competitor.votesAgainst,
    winRate: competitor.matchesPlayed > 0 ? Math.round((competitor.wins / competitor.matchesPlayed) * 1000) / 10 : 0,
    zone: index < promoCutoff ? 'promotion' : index >= relegStart ? 'relegation' : 'safe',
  }));
}

function rotateCompletedMatchCompetitors(
  session: BattleChampionshipSession,
  roster: BattleCompetitor[],
  updatedHistoryLength: number,
): BattleCompetitor[] {
  const currentMatchup = getCurrentMatchup(session);
  if (!currentMatchup) return roster;
  const playedIds = new Set<string>([
    currentMatchup.competitorA.id,
    currentMatchup.competitorB.id,
  ]);
  const rotationSeed = (session.activeRoundNumber + 1) * 97 + updatedHistoryLength;
  return roster.map((c) =>
    playedIds.has(c.id) ? rotateCompetitorTrackForNextRound(c, rotationSeed) : c,
  );
}

function advanceSeasonLeague(
  session: BattleChampionshipSession,
  updatedRoster: BattleCompetitor[],
  updatedRounds: BattlePathRound[],
  updatedRecentKeys: string[],
  updatedHistory: BattlePathMatchRecord[],
  nowIso: string,
): BattleChampionshipSession {
  const rotatedRoster = rotateCompletedMatchCompetitors(
    session,
    updatedRoster,
    updatedHistory.length,
  );
  const rosterById = new Map(rotatedRoster.map((c) => [c.id, c]));
  const nextIdx = session.currentMatchIndex + 1;
  if (nextIdx < session.roundMatchups.length) {
    return {
      ...session, roster: rotatedRoster,
      roundMatchups: refreshMatchupCompetitors(session.roundMatchups, rosterById),
      currentMatchIndex: nextIdx, rounds: updatedRounds, history: updatedHistory,
      recentPairKeys: updatedRecentKeys, updatedAt: nowIso,
    };
  }
  const schedule = session.seasonSchedule ?? [];
  if (session.activeRoundNumber < schedule.length) {
    const nextSched = schedule[session.activeRoundNumber];
    return {
      ...session, roster: rotatedRoster, activeRoundNumber: nextSched.roundNumber,
      roundMatchups: refreshMatchupCompetitors(nextSched.matchups, rosterById),
      currentMatchIndex: 0,
      rounds: [...updatedRounds, { roundNumber: nextSched.roundNumber, label: nextSched.label, matches: [], totalSlots: nextSched.matchups.length }],
      history: updatedHistory, recentPairKeys: updatedRecentKeys, updatedAt: nowIso,
    };
  }
  const standings = computeStandings(rotatedRoster);
  return {
    ...session, roster: rotatedRoster, roundMatchups: [], currentMatchIndex: 0,
    rounds: updatedRounds, history: updatedHistory, recentPairKeys: updatedRecentKeys,
    champion: standings[0]?.competitor ?? null, isComplete: true, updatedAt: nowIso,
  };
}

function advanceDuelElo(
  session: BattleChampionshipSession,
  updatedRoster: BattleCompetitor[],
  updatedRounds: BattlePathRound[],
  updatedRecentKeys: string[],
  updatedHistory: BattlePathMatchRecord[],
  nowIso: string,
): BattleChampionshipSession {
  const rotatedRoster = rotateCompletedMatchCompetitors(
    session,
    updatedRoster,
    updatedHistory.length,
  );
  const targetRounds = session.config.duelTargetRounds ?? 12;
  if (targetRounds > 0 && updatedHistory.length >= targetRounds) {
    return {
      ...session, roster: rotatedRoster, roundMatchups: [], currentMatchIndex: 0,
      rounds: updatedRounds, history: updatedHistory, recentPairKeys: updatedRecentKeys,
      champion: sortBySeedPriority(rotatedRoster)[0] ?? null, isComplete: true, updatedAt: nowIso,
    };
  }
  const nextRoundNumber = updatedHistory.length + 1;
  const nextPair = selectNextDuelPair(rotatedRoster, new Set(updatedRecentKeys), { seed: nextRoundNumber * 31 });
  return {
    ...session, roster: rotatedRoster, activeRoundNumber: nextRoundNumber,
    roundMatchups: nextPair
      ? [{ matchId: `duel-r${nextRoundNumber}`, roundNumber: nextRoundNumber, roundLabel: `Duel ${nextRoundNumber}`, slotIndex: 0, competitorA: nextPair[0], competitorB: nextPair[1] }]
      : [],
    currentMatchIndex: 0, rounds: updatedRounds, history: updatedHistory, recentPairKeys: updatedRecentKeys,
    champion: nextPair ? null : sortBySeedPriority(rotatedRoster)[0] ?? null,
    isComplete: nextPair === null, updatedAt: nowIso,
  };
}

export function recordMatchWinner(
  session: BattleChampionshipSession,
  winnerId: string,
  meta: RecordMatchWinnerMeta,
): RecordMatchWinnerResult {
  if (session.isComplete) throw new Error('Cannot record winner on a completed battle session.');
  const matchup = getCurrentMatchup(session);
  if (!matchup) throw new Error('No active matchup available in session.');
  if (!meta.bypassGate) {
    const gate = validateListenGate(meta.listenAMs, meta.listenBMs, session.config.durationTierSec);
    if (!gate.valid) {
      throw new Error(`Listen gate not satisfied: required ${gate.requiredMs}ms on both tracks (remaining A=${gate.remainingAMs}ms, B=${gate.remainingBMs}ms).`);
    }
  }
  const isAWinner = matchup.competitorA.id === winnerId;
  if (!isAWinner && matchup.competitorB.id !== winnerId) {
    throw new Error(`Invalid winnerId "${winnerId}" for matchup "${matchup.matchId}".`);
  }
  const winner = isAWinner ? matchup.competitorA : matchup.competitorB;
  const loser = isAWinner ? matchup.competitorB : matchup.competitorA;
  const ratingUpdate = calculateDuelRatingUpdate(winner, loser);
  const nowIso = new Date().toISOString();

  const record: BattlePathMatchRecord = {
    matchId: matchup.matchId, roundNumber: matchup.roundNumber, roundLabel: matchup.roundLabel, slotIndex: matchup.slotIndex,
    competitorAId: matchup.competitorA.id, competitorAName: matchup.competitorA.artistName, competitorATitle: matchup.competitorA.title,
    competitorBId: matchup.competitorB.id, competitorBName: matchup.competitorB.artistName, competitorBTitle: matchup.competitorB.title,
    winnerId: winner.id, loserId: loser.id, durationTierSec: session.config.durationTierSec,
    listenAMs: meta.listenAMs, listenBMs: meta.listenBMs, isUpset: ratingUpdate.isUpset,
    eloDeltaWinner: ratingUpdate.winnerDelta, eloDeltaLoser: ratingUpdate.loserDelta, decidedAt: nowIso,
  };

  const updatedRoster = applyRosterRatingUpdate(session.roster, winner.id, loser.id, ratingUpdate);
  const updatedHistory = [...session.history, record];
  const pairKey = makeUnorderedPairKey(matchup.competitorA.id, matchup.competitorB.id);
  const updatedRecentKeys = [...new Set([...session.recentPairKeys, pairKey])];
  const updatedRounds = session.rounds.map((r) =>
    r.roundNumber === matchup.roundNumber || session.config.format === 'duel_elo' ? { ...r, matches: [...r.matches, record] } : r,
  );

  const nextSession =
    session.config.format === 'knockout' || session.config.format === 'year_cup'
      ? advanceKnockoutRound(session, updatedRoster, updatedRounds, updatedRecentKeys, updatedHistory, nowIso)
      : session.config.format === 'season_league'
        ? advanceSeasonLeague(session, updatedRoster, updatedRounds, updatedRecentKeys, updatedHistory, nowIso)
        : advanceDuelElo(session, updatedRoster, updatedRounds, updatedRecentKeys, updatedHistory, nowIso);

  return { session: nextSession, record, ratingUpdate };
}

export function buildChampionshipRunSummary(session: BattleChampionshipSession): BattleChampionshipRunSummary {
  const fallbackId = session.history[session.history.length - 1]?.winnerId;
  const resolvedChampion =
    session.champion ??
    sortBySeedPriority(session.roster)[0] ??
    (fallbackId ? session.roster.find((c) => c.id === fallbackId) : undefined);
  if (!resolvedChampion) throw new Error('Cannot build run summary without a resolved champion.');
  const upsetCount = session.history.filter((m) => m.isUpset).length;
  return {
    id: session.sessionId,
    leagueSlug: session.config.leagueSlug,
    format: session.config.format,
    durationTierSec: session.config.durationTierSec,
    championId: resolvedChampion.id,
    champion: resolvedChampion,
    pathSummary: { rounds: session.rounds, totalMatches: session.history.length, upsetCount },
    totalMatches: session.history.length,
    upsetCount,
    createdAt: session.updatedAt || session.createdAt,
  };
}
