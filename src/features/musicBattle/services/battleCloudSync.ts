import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import { computeBattleRankTier } from '../engine/ratingEngine';
import type {
  BattleChampionshipRunSummary,
  BattleChampionshipSession,
  BattlePathMatchRecord,
  BattleUserStats,
} from '../types/battleTypes';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function computeNextLocalStats(
  prev: BattleUserStats,
  record: BattlePathMatchRecord,
  updatedSession: BattleChampionshipSession,
): BattleUserStats {
  const today = new Date().toISOString().slice(0, 10);
  const gainedXp =
    20 + (record.isUpset ? 15 : 0) + (updatedSession.isComplete ? 50 : 0);
  const nextXp = prev.battleXp + gainedXp;
  const nextStreak = prev.currentStreak + 1;
  const dailyCount =
    prev.lastActiveDate === today ? prev.dailyDuelsCount + 1 : 1;

  return {
    ...prev,
    battleXp: nextXp,
    rankTier: computeBattleRankTier(nextXp),
    totalDuels: prev.totalDuels + 1,
    championshipsCompleted:
      prev.championshipsCompleted + (updatedSession.isComplete ? 1 : 0),
    upsetHits: prev.upsetHits + (record.isUpset ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    favoriteCountry: updatedSession.config.countryCode,
    favoriteGenre: updatedSession.config.genreId,
    crownedChampion: updatedSession.champion ?? prev.crownedChampion,
    dailyDuelsCount: dailyCount,
    lastActiveDate: today,
  };
}

export async function syncVoteToSupabaseIfEligible(
  record: BattlePathMatchRecord,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (!UUID_REGEX.test(record.winnerId) || !UUID_REGEX.test(record.loserId)) {
    return;
  }
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user?.id) return;
    await supabase.rpc('record_battle_vote', {
      p_winner_id: record.winnerId,
      p_loser_id: record.loserId,
      p_duration_tier_sec: record.durationTierSec,
      p_listen_a_ms: Math.round(record.listenAMs),
      p_listen_b_ms: Math.round(record.listenBMs),
    });
  } catch {
    // Non-blocking cloud sync — never interrupt instant local duel flow
  }
}

export async function syncRunToSupabaseIfEligible(
  summary: BattleChampionshipRunSummary,
): Promise<void> {
  if (!isSupabaseConfigured) return;
  if (!UUID_REGEX.test(summary.championId)) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user?.id) return;
    await supabase.rpc('complete_championship_run', {
      p_league_slug: summary.leagueSlug,
      p_format: summary.format,
      p_duration_tier_sec: summary.durationTierSec,
      p_champion_id: summary.championId,
      p_champion_snapshot: summary.champion,
      p_path_summary: summary.pathSummary,
    });
  } catch {
    // Non-blocking cloud sync
  }
}
