import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import type {
  BattleChampionshipRunSummary,
  BattleChampionshipSession,
  BattleCompetitor,
  BattleCompetitorScope,
  BattlePathMatchRecord,
  BattleRankTier,
  BattleUserStats,
} from '../types/battleTypes';

export interface MusicBattlePlayerProfileRow {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  battle_xp: number;
  rank_tier: string;
  total_duels: number;
  championships_completed: number;
  blind_duels: number;
  upset_picks: number;
  current_streak: number;
  best_streak: number;
  recent_runs: BattleChampionshipRunSummary[];
  updated_at: string;
}

export interface MusicBattleCompetitorRatingRow {
  competitor_id: string;
  competitor_type: BattleCompetitorScope;
  title: string;
  artist_name: string;
  cover_url: string | null;
  country_code: string;
  primary_genre: string;
  elo_rating: number;
  wins: number;
  losses: number;
  matches_played: number;
  championships_won: number;
  updated_at: string;
}

export interface VoteCloudSyncContext {
  winner: BattleCompetitor;
  loser: BattleCompetitor;
  competitorType: BattleCompetitorScope;
  countryCode: string;
  genreId: string;
  blindMode: boolean;
  isUpset: boolean;
}

function resolveRankTierForXp(xp: number): BattleRankTier {
  if (xp >= 10000) return 'Hall of Fame';
  if (xp >= 5000) return 'Oracle';
  if (xp >= 2500) return 'Tastemaker';
  if (xp >= 1200) return 'Critic';
  if (xp >= 500) return 'Selector';
  if (xp >= 150) return 'Listener';
  return 'Rookie';
}

export function computeNextLocalStats(
  prev: BattleUserStats,
  record: BattlePathMatchRecord,
  updatedSession: BattleChampionshipSession,
): BattleUserStats {
  const today = new Date().toISOString().slice(0, 10);
  const sameDay = prev.lastActiveDate === today;
  const baseXp = 25 + (updatedSession.config.blindMode ? 10 : 0) + (record.isUpset ? 10 : 0);
  const bonusXp = updatedSession.isComplete ? 150 : 0;
  const nextXp = prev.battleXp + baseXp + bonusXp;
  const nextStreak = prev.currentStreak + 1;

  return {
    ...prev,
    battleXp: nextXp,
    rankTier: resolveRankTierForXp(nextXp),
    totalDuels: prev.totalDuels + 1,
    championshipsCompleted: prev.championshipsCompleted + (updatedSession.isComplete ? 1 : 0),
    upsetHits: prev.upsetHits + (record.isUpset ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    favoriteCountry: updatedSession.config.countryCode || prev.favoriteCountry,
    favoriteGenre: updatedSession.config.genreId || prev.favoriteGenre,
    crownedChampion: updatedSession.isComplete && updatedSession.champion
      ? updatedSession.champion
      : prev.crownedChampion,
    dailyDuelsCount: sameDay ? prev.dailyDuelsCount + 1 : 1,
    lastActiveDate: today,
  };
}

function sanitizeHttpsUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.startsWith('https://') ? trimmed : null;
}

function extractUserProfileMeta(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): { displayName: string; avatarUrl: string | null } {
  const meta = user.user_metadata ?? {};
  const rawName =
    (typeof meta.display_name === 'string' && meta.display_name.trim()) ||
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (typeof user.email === 'string' && user.email.includes('@')
      ? user.email.split('@')[0]
      : 'Challenger');
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;

  return {
    displayName: rawName.slice(0, 60),
    avatarUrl: sanitizeHttpsUrl(rawAvatar),
  };
}

/**
 * Persists a completed duel vote to Supabase via atomic `record_atlas_battle_vote` RPC.
 * Supports all Atlas/iTunes/Deezer competitor IDs (no UUID restriction).
 */
export async function syncVoteToSupabaseIfEligible(
  record: BattlePathMatchRecord,
  context?: VoteCloudSyncContext,
): Promise<boolean> {
  if (!isSupabaseConfigured || !context) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return false;

    const { displayName, avatarUrl } = extractUserProfileMeta(user);
    const winnerCover = sanitizeHttpsUrl(
      context.winner.competitorType === 'artist'
        ? context.winner.artistPortraitUrl || context.winner.coverUrl
        : context.winner.coverUrl,
    );
    const loserCover = sanitizeHttpsUrl(
      context.loser.competitorType === 'artist'
        ? context.loser.artistPortraitUrl || context.loser.coverUrl
        : context.loser.coverUrl,
    );

    const { error } = await supabase.rpc('record_atlas_battle_vote', {
      p_winner_id: context.winner.id,
      p_winner_title: context.winner.title,
      p_winner_artist: context.winner.artistName,
      p_winner_cover_url: winnerCover,
      p_winner_country: context.winner.countryCode || context.countryCode || 'ALL',
      p_winner_genre: context.winner.primaryGenre || context.genreId || 'all',
      p_loser_id: context.loser.id,
      p_loser_title: context.loser.title,
      p_loser_artist: context.loser.artistName,
      p_loser_cover_url: loserCover,
      p_loser_country: context.loser.countryCode || context.countryCode || 'ALL',
      p_loser_genre: context.loser.primaryGenre || context.genreId || 'all',
      p_competitor_type: context.competitorType,
      p_duration_tier_sec: record.durationTierSec,
      p_blind_mode: context.blindMode,
      p_is_upset: context.isUpset,
      p_display_name: displayName,
      p_avatar_url: avatarUrl,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Persists a finished championship run to Supabase via atomic `complete_atlas_championship_run` RPC.
 */
export async function syncRunToSupabaseIfEligible(
  run: BattleChampionshipRunSummary,
  context?: { countryCode?: string; genreId?: string },
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return false;

    const { displayName, avatarUrl } = extractUserProfileMeta(user);
    const champ = run.champion;
    const championCover = sanitizeHttpsUrl(
      champ.competitorType === 'artist'
        ? champ.artistPortraitUrl || champ.coverUrl
        : champ.coverUrl,
    );

    const { error } = await supabase.rpc('complete_atlas_championship_run', {
      p_champion_id: champ.id || run.championId,
      p_champion_title: champ.title,
      p_champion_artist: champ.artistName,
      p_champion_cover_url: championCover,
      p_competitor_type: champ.competitorType || 'track',
      p_country_code: context?.countryCode || champ.countryCode || 'ALL',
      p_genre_id: context?.genreId || champ.primaryGenre || 'all',
      p_run_summary: run,
      p_display_name: displayName,
      p_avatar_url: avatarUrl,
    });
    return !error;
  } catch {
    return false;
  }
}

const BATTLE_CLOUD_CACHE_TTL_MS = 30_000;

interface TimedCacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const leaderboardCache = new Map<number, TimedCacheEntry<MusicBattlePlayerProfileRow[]>>();
const leaderboardInFlight = new Map<number, Promise<MusicBattlePlayerProfileRow[]>>();

const standingsCache = new Map<string, TimedCacheEntry<MusicBattleCompetitorRatingRow[]>>();
const standingsInFlight = new Map<string, Promise<MusicBattleCompetitorRatingRow[]>>();

function clearBattleCloudCaches(): void {
  leaderboardCache.clear();
  standingsCache.clear();
}

export async function fetchMyBattleProfile(
  userId: string,
): Promise<MusicBattlePlayerProfileRow | null> {
  if (!isSupabaseConfigured || !userId) return null;
  try {
    const { data, error } = await supabase
      .from('music_battle_player_profiles')
      .select(
        'user_id, display_name, avatar_url, battle_xp, rank_tier, total_duels, championships_completed, blind_duels, upset_picks, current_streak, best_streak, recent_runs, updated_at',
      )
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as MusicBattlePlayerProfileRow;
    return {
      ...row,
      recent_runs: Array.isArray(row.recent_runs) ? row.recent_runs : [],
    };
  } catch {
    return null;
  }
}

export async function fetchLivePlayerLeaderboard(
  limit = 25,
  force = false,
): Promise<MusicBattlePlayerProfileRow[]> {
  if (!isSupabaseConfigured) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const now = Date.now();
  const cached = leaderboardCache.get(safeLimit);
  if (!force && cached && now - cached.fetchedAt < BATTLE_CLOUD_CACHE_TTL_MS) {
    return cached.data;
  }

  const existing = leaderboardInFlight.get(safeLimit);
  if (existing) return existing;

  const task = (async (): Promise<MusicBattlePlayerProfileRow[]> => {
    try {
      const { data, error } = await supabase
        .from('music_battle_player_profiles')
        .select(
          'user_id, display_name, avatar_url, battle_xp, rank_tier, total_duels, championships_completed',
        )
        .order('battle_xp', { ascending: false })
        .order('total_duels', { ascending: false })
        .limit(safeLimit);

      if (error || !Array.isArray(data)) return cached?.data ?? [];
      const rows = (data as Partial<MusicBattlePlayerProfileRow>[]).map((row) => ({
        user_id: row.user_id ?? '',
        display_name: row.display_name ?? 'Challenger',
        avatar_url: row.avatar_url ?? null,
        battle_xp: Number(row.battle_xp) || 0,
        rank_tier: row.rank_tier ?? 'Contender',
        total_duels: Number(row.total_duels) || 0,
        championships_completed: Number(row.championships_completed) || 0,
        blind_duels: Number(row.blind_duels) || 0,
        upset_picks: Number(row.upset_picks) || 0,
        current_streak: Number(row.current_streak) || 0,
        best_streak: Number(row.best_streak) || 0,
        recent_runs: [],
        updated_at: row.updated_at ?? '',
      }));
      leaderboardCache.set(safeLimit, { data: rows, fetchedAt: Date.now() });
      return rows;
    } catch {
      return cached?.data ?? [];
    } finally {
      leaderboardInFlight.delete(safeLimit);
    }
  })();

  leaderboardInFlight.set(safeLimit, task);
  return task;
}

export async function fetchLiveCompetitorStandings(
  scope?: BattleCompetitorScope | 'all',
  countryCode?: string,
  genreId?: string,
  limit = 30,
  force = false,
): Promise<MusicBattleCompetitorRatingRow[]> {
  if (!isSupabaseConfigured) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const cacheKey = `${scope ?? 'all'}|${countryCode ?? 'ALL'}|${genreId ?? 'all'}|${safeLimit}`;
  const now = Date.now();
  const cached = standingsCache.get(cacheKey);
  if (!force && cached && now - cached.fetchedAt < BATTLE_CLOUD_CACHE_TTL_MS) {
    return cached.data;
  }

  const existing = standingsInFlight.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<MusicBattleCompetitorRatingRow[]> => {
    try {
      let query = supabase
        .from('music_battle_competitor_ratings')
        .select(
          'competitor_id, competitor_type, title, artist_name, cover_url, country_code, primary_genre, elo_rating, wins, losses, matches_played, championships_won',
        )
        .order('elo_rating', { ascending: false })
        .order('wins', { ascending: false })
        .limit(safeLimit);

      if (scope && scope !== 'all') {
        query = query.eq('competitor_type', scope);
      }
      if (countryCode && countryCode !== 'ALL') {
        query = query.eq('country_code', countryCode);
      }
      if (genreId && genreId !== 'all') {
        query = query.eq('primary_genre', genreId);
      }

      const { data, error } = await query;
      if (error || !Array.isArray(data)) return cached?.data ?? [];
      const rows = (data as Partial<MusicBattleCompetitorRatingRow>[]).map((row) => ({
        competitor_id: row.competitor_id ?? '',
        competitor_type: (row.competitor_type ?? 'track') as BattleCompetitorScope,
        title: row.title ?? '',
        artist_name: row.artist_name ?? '',
        cover_url: row.cover_url ?? null,
        country_code: row.country_code ?? 'ALL',
        primary_genre: row.primary_genre ?? 'all',
        elo_rating: Number(row.elo_rating) || 1500,
        wins: Number(row.wins) || 0,
        losses: Number(row.losses) || 0,
        matches_played: Number(row.matches_played) || 0,
        championships_won: Number(row.championships_won) || 0,
        updated_at: row.updated_at ?? '',
      }));
      standingsCache.set(cacheKey, { data: rows, fetchedAt: Date.now() });
      return rows;
    } catch {
      return cached?.data ?? [];
    } finally {
      standingsInFlight.delete(cacheKey);
    }
  })();

  standingsInFlight.set(cacheKey, task);
  return task;
}

export async function adminAdjustMusicBattlePlayer(
  targetUserId: string,
  deltaXp: number,
  rankTier?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' };
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: 'Authentication required' };
  const { error } = await supabase.rpc('admin_music_battle_adjust_player', {
    p_target_user_id: targetUserId,
    p_delta_xp: Math.round(deltaXp),
    p_rank_tier: rankTier?.trim() || null,
  });
  if (!error) clearBattleCloudCaches();
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function adminResetMusicBattleSeason(
  confirmPhrase: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { ok: false, error: 'Supabase not configured' };
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { ok: false, error: 'Authentication required' };
  const { error } = await supabase.rpc('admin_music_battle_reset_season', {
    p_confirm_phrase: confirmPhrase,
  });
  if (!error) clearBattleCloudCaches();
  return error ? { ok: false, error: error.message } : { ok: true };
}
