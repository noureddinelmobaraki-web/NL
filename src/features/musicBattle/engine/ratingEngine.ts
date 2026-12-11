import type {
  BattleCompetitor,
  BattleDurationTierSec,
  BattleFormResult,
  BattleRankTier,
} from '../types/battleTypes';

export interface DuelRatingUpdate {
  winnerNewElo: number;
  loserNewElo: number;
  winnerDelta: number;
  loserDelta: number;
  winnerNewRd: number;
  loserNewRd: number;
  isUpset: boolean;
}

export interface ListenGateResult {
  valid: boolean;
  requiredMs: number;
  remainingAMs: number;
  remainingBMs: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function expectedScore(eloA: number, eloB: number): number {
  return 1 / (1 + 10 ** ((eloB - eloA) / 400));
}

export function computeDynamicK(
  matchesPlayed: number,
  rd: number,
  weight = 1,
): number {
  const baseK = matchesPlayed < 10 ? 40 : matchesPlayed < 30 ? 28 : 18;
  const rdBoost = Math.min(1.25, Math.max(0.85, rd / 220));
  const clampedWeight = Math.min(2.0, Math.max(0.5, weight));
  return round2(baseK * rdBoost * clampedWeight);
}

function decayRd(rd: number): number {
  const clamped = Math.max(60, rd);
  return Math.max(60, round2(60 + (clamped - 60) * 0.92));
}

export function calculateDuelRatingUpdate(
  winner: Pick<BattleCompetitor, 'eloRating' | 'rd' | 'matchesPlayed'>,
  loser: Pick<BattleCompetitor, 'eloRating' | 'rd' | 'matchesPlayed'>,
  weight = 1,
): DuelRatingUpdate {
  const expWinner = expectedScore(winner.eloRating, loser.eloRating);
  const expLoser = 1 - expWinner;

  const kWinner = computeDynamicK(winner.matchesPlayed, winner.rd, weight);
  const kLoser = computeDynamicK(loser.matchesPlayed, loser.rd, weight);

  const winnerDelta = round2(kWinner * (1 - expWinner));
  const loserDelta = round2(kLoser * (0 - expLoser));

  const winnerNewElo = round2(winner.eloRating + winnerDelta);
  const loserNewElo = round2(loser.eloRating + loserDelta);

  return {
    winnerNewElo,
    loserNewElo,
    winnerDelta,
    loserDelta,
    winnerNewRd: decayRd(winner.rd),
    loserNewRd: decayRd(loser.rd),
    isUpset: loser.eloRating - winner.eloRating >= 100,
  };
}

export function computeBattleRankTier(xp: number): BattleRankTier {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  if (safeXp >= 10000) return 'Hall of Fame';
  if (safeXp >= 5000) return 'Oracle';
  if (safeXp >= 2500) return 'Tastemaker';
  if (safeXp >= 1200) return 'Critic';
  if (safeXp >= 500) return 'Selector';
  if (safeXp >= 150) return 'Listener';
  return 'Rookie';
}

export function validateListenGate(
  listenAMs: number,
  listenBMs: number,
  durationTierSec: BattleDurationTierSec,
  toleranceMs = 500,
): ListenGateResult {
  const requiredMs = Math.max(0, durationTierSec * 1000 - toleranceMs);
  const safeA = Number.isFinite(listenAMs) ? Math.max(0, listenAMs) : 0;
  const safeB = Number.isFinite(listenBMs) ? Math.max(0, listenBMs) : 0;
  const remainingAMs = Math.max(0, requiredMs - safeA);
  const remainingBMs = Math.max(0, requiredMs - safeB);

  return {
    valid: remainingAMs === 0 && remainingBMs === 0,
    requiredMs,
    remainingAMs,
    remainingBMs,
  };
}

export function appendRecentForm(
  form: readonly BattleFormResult[],
  result: BattleFormResult,
): BattleFormResult[] {
  const next = [...form, result];
  return next.slice(-5);
}
