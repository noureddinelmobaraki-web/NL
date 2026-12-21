import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Disc3,
  History,
  Shield,
  Swords,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../../../config/supabase';
import { useAuthSessionOptional } from '../../../../context/AuthContext';
import { loadLocalBattleRuns } from '../../engine/localBattleStorage';
import {
  fetchLivePlayerLeaderboard,
  fetchMyBattleProfile,
  type MusicBattlePlayerProfileRow,
} from '../../services/battleCloudSync';
import type {
  BattleChampionshipRunSummary,
  BattleUserStats,
} from '../../types/battleTypes';

export interface PlayerDashboardViewProps {
  localStats: BattleUserStats;
  onReturnToArena: () => void;
}

const RANK_THRESHOLDS: readonly { tier: string; minXp: number }[] = [
  { tier: 'Contender', minXp: 0 },
  { tier: 'Challenger', minXp: 250 },
  { tier: 'Virtuoso', minXp: 750 },
  { tier: 'Maestro', minXp: 1800 },
  { tier: 'Grandmaster', minXp: 4000 },
  { tier: 'Sovereign', minXp: 8000 },
];

function computeRankProgress(xp: number): {
  currentTier: string;
  nextTier: string | null;
  progressPct: number;
  xpToNext: number;
} {
  const safeXp = Math.max(0, xp);
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
    const current = RANK_THRESHOLDS[i];
    const next = RANK_THRESHOLDS[i + 1];
    if (!next) {
      return { currentTier: current.tier, nextTier: null, progressPct: 100, xpToNext: 0 };
    }
    if (safeXp < next.minXp) {
      const span = Math.max(1, next.minXp - current.minXp);
      const pct = Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100));
      return {
        currentTier: current.tier,
        nextTier: next.tier,
        progressPct: pct,
        xpToNext: next.minXp - safeXp,
      };
    }
  }
  return { currentTier: 'Sovereign', nextTier: null, progressPct: 100, xpToNext: 0 };
}

const PlayerAvatar: React.FC<{
  avatarUrl: string | null;
  displayName: string;
  size?: 'sm' | 'md';
}> = ({ avatarUrl, displayName, size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-11 h-11';
  const safeUrl = avatarUrl && avatarUrl.startsWith('https://') ? avatarUrl : null;

  if (!safeUrl || failed) {
    return (
      <span
        className={`${dim} rounded-lg bg-[#16120b] border border-[#D4AF37]/40 inline-flex items-center justify-center text-[#F3DF9C] shrink-0`}
      >
        <UserIcon className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={safeUrl}
      alt={displayName}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} rounded-lg object-cover border border-[#D4AF37]/45 shrink-0`}
    />
  );
};

const RunHistoryItem: React.FC<{ run: BattleChampionshipRunSummary }> = ({ run }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dateLabel = run.createdAt ? run.createdAt.slice(0, 10) : '';
  const champion = run.champion;
  if (!champion) return null;

  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#101013]/85 border border-[#C0C0C0]/18 hover:border-[#C0C0C0]/34 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        {champion.coverUrl && !imgFailed ? (
          <img
            src={champion.coverUrl}
            alt={champion.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-10 h-10 rounded-lg object-cover border border-[#C0C0C0]/24 shrink-0"
          />
        ) : (
          <span className="w-10 h-10 rounded-lg bg-[#1A1A1A] border border-[#C0C0C0]/24 inline-flex items-center justify-center text-[#C0C0C0] shrink-0">
            <Disc3 className="w-4 h-4" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <div
            title={champion.title}
            className="text-sm font-semibold text-[#F5F5F5] truncate"
          >
            {champion.title}
          </div>
          <div className="text-xs text-[#C0C0C0] truncate">
            {champion.artistName} · {run.leagueSlug}
          </div>
        </div>
      </div>

      <div className="text-right gm-mono-stat text-[11px] text-[#C0C0C0] shrink-0">
        <div className="text-[#F5F5F5] font-semibold uppercase">
          {run.format} · {run.durationTierSec}s
        </div>
        <div>
          {run.totalMatches} duels · {dateLabel}
        </div>
      </div>
    </div>
  );
};

const GlobalLeaderboardCard: React.FC<{
  loading: boolean;
  entries: readonly MusicBattlePlayerProfileRow[];
  currentUserId?: string;
}> = ({ loading, entries, currentUserId }) => (
  <div className="gm-glass-panel p-5 space-y-3.5 border-t-2 border-t-[#D4AF37]">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-2">
        <Trophy className="w-4 h-4 text-[#F3DF9C]" aria-hidden="true" />
        <span>Global Leaderboard</span>
      </h3>
      {isSupabaseConfigured ? (
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#C0C0C0]">
          <span className="gm-live-dot" aria-hidden="true" />
          <span>Live</span>
        </span>
      ) : null}
    </div>

    {loading ? (
      <p className="text-xs font-mono text-[#C0C0C0] py-6 text-center">
        Loading global leaderboard...
      </p>
    ) : entries.length === 0 ? (
      <div className="py-8 px-4 text-center space-y-2 rounded-lg bg-[#101013]/85 border border-[#C0C0C0]/16">
        <Shield className="w-6 h-6 text-[#C0C0C0] mx-auto" aria-hidden="true" />
        <p className="text-xs text-[#C0C0C0]">
          {isSupabaseConfigured
            ? 'No ranked battles recorded yet. Complete a duel to claim #1.'
            : 'Local Mode — Sign in to appear on Global Leaderboard'}
        </p>
      </div>
    ) : (
      <div className="space-y-2 max-h-[380px] overflow-y-auto overscroll-contain pr-1">
        {entries.map((entry, idx) => {
          const isMe = Boolean(currentUserId && entry.user_id === currentUserId);
          return (
            <div
              key={entry.user_id}
              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-xs border ${
                isMe
                  ? 'bg-[#261f12]/80 border-[#D4AF37]/60'
                  : 'bg-[#101013]/85 border-[#C0C0C0]/16'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="gm-mono-stat text-[#F3DF9C] w-6 shrink-0 font-semibold">
                  #{idx + 1}
                </span>
                <PlayerAvatar
                  avatarUrl={entry.avatar_url}
                  displayName={entry.display_name}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-[#F5F5F5] truncate">
                    {entry.display_name || 'Challenger'}
                    {isMe ? (
                      <span className="ml-1.5 text-[10px] font-mono text-[#F3DF9C] uppercase">
                        You
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-[#C0C0C0] truncate">
                    {entry.rank_tier || 'Contender'} · {entry.total_duels} duels ·{' '}
                    {entry.championships_completed} cups
                  </div>
                </div>
              </div>
              <span className="gm-mono-stat font-bold text-[#F3DF9C] shrink-0">
                {entry.battle_xp} XP
              </span>
            </div>
          );
        })}
      </div>
    )}
  </div>
);

export const PlayerDashboardView: React.FC<PlayerDashboardViewProps> = ({
  localStats,
  onReturnToArena,
}) => {
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;
  const userId = user?.id ?? null;

  const [cloudProfile, setCloudProfile] = useState<MusicBattlePlayerProfileRow | null>(null);
  const [leaderboard, setLeaderboard] = useState<MusicBattlePlayerProfileRow[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [localRuns, setLocalRuns] = useState<BattleChampionshipRunSummary[]>(() =>
    loadLocalBattleRuns(),
  );

  useEffect(() => {
    setLocalRuns(loadLocalBattleRuns());
  }, [localStats.championshipsCompleted]);

  const refreshLiveCloudData = useCallback(async (): Promise<void> => {
    if (!isSupabaseConfigured) return;
    const [board, profile] = await Promise.all([
      fetchLivePlayerLeaderboard(25),
      userId ? fetchMyBattleProfile(userId) : Promise.resolve(null),
    ]);
    setLeaderboard(board);
    setCloudProfile(profile);
  }, [userId]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    setLoadingBoard(true);

    void refreshLiveCloudData().finally(() => {
      if (active) setLoadingBoard(false);
    });

    const channel = supabase
      .channel('mb-live-player-profiles')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'music_battle_player_profiles' },
        () => {
          if (active) {
            void refreshLiveCloudData();
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [refreshLiveCloudData]);

  const userMeta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const resolvedDisplayName =
    cloudProfile?.display_name ||
    (typeof userMeta.display_name === 'string' && userMeta.display_name.trim()) ||
    (typeof userMeta.full_name === 'string' && userMeta.full_name.trim()) ||
    (user?.email ? user.email.split('@')[0] : null);
  const resolvedAvatarUrl =
    cloudProfile?.avatar_url ||
    (typeof userMeta.avatar_url === 'string' ? userMeta.avatar_url : null) ||
    (typeof userMeta.picture === 'string' ? userMeta.picture : null);

  const useCloudStats = Boolean(isSupabaseConfigured && userId && cloudProfile);
  const effectiveXp = useCloudStats ? cloudProfile!.battle_xp : localStats.battleXp;
  const effectiveDuels = useCloudStats ? cloudProfile!.total_duels : localStats.totalDuels;
  const effectiveCups = useCloudStats
    ? cloudProfile!.championships_completed
    : localStats.championshipsCompleted;
  const effectiveBestStreak = useCloudStats ? cloudProfile!.best_streak : localStats.bestStreak;
  const effectiveUpsets = useCloudStats ? cloudProfile!.upset_picks : localStats.upsetHits;

  const rankProgress = useMemo(() => computeRankProgress(effectiveXp), [effectiveXp]);
  const effectiveRankTier = useCloudStats
    ? cloudProfile!.rank_tier || rankProgress.currentTier
    : localStats.rankTier;

  const visibleRuns = useMemo(() => {
    if (useCloudStats && cloudProfile && cloudProfile.recent_runs.length > 0) {
      return cloudProfile.recent_runs.filter((r) => Boolean(r && r.champion));
    }
    return localRuns;
  }, [useCloudStats, cloudProfile, localRuns]);

  const kpis = [
    { label: 'Total Duels', value: effectiveDuels, accent: 'border-t-[#8B0000]' },
    { label: 'Championships', value: effectiveCups, accent: 'border-t-[#228B22]' },
    { label: 'Best Streak', value: effectiveBestStreak, accent: 'border-t-[#D4AF37]' },
    { label: 'Upset Picks', value: effectiveUpsets, accent: 'border-t-[#480048]' },
  ];

  return (
    <section
      aria-label="Player Battle Dashboard"
      className="max-w-6xl mx-auto w-full px-1 sm:px-2 pt-1 pb-6 space-y-5"
    >
      <div className="gm-glass-panel px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#F3DF9C]" aria-hidden="true" />
            <span>Battle Career Dashboard</span>
          </h2>
          <p className="text-xs text-[#C0C0C0]">
            {resolvedDisplayName
              ? `Signed in as ${resolvedDisplayName}`
              : 'Track your rank progression, championships, and global standings.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onReturnToArena}
          className="gm-cta-crimson inline-flex items-center gap-2 min-h-[44px] md:min-h-[40px] px-4 py-2 text-xs sm:text-sm font-mono font-bold uppercase tracking-wider cursor-pointer"
        >
          <Swords className="w-4 h-4" aria-hidden="true" />
          <span>Return to Arena</span>
        </button>
      </div>

      <div className="gm-glass-panel p-5 space-y-3.5 border-t-2 border-t-[#D4AF37]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {resolvedDisplayName ? (
              <PlayerAvatar avatarUrl={resolvedAvatarUrl} displayName={resolvedDisplayName} />
            ) : (
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#8B0000]/32 border border-[#C0C0C0]/30 text-[#F5F5F5]">
                <Award className="w-5 h-5" aria-hidden="true" />
              </span>
            )}
            <div>
              <div className="text-base sm:text-lg font-bold text-[#F5F5F5]">
                {resolvedDisplayName ? `${resolvedDisplayName} · ${effectiveRankTier}` : effectiveRankTier}
              </div>
              <div className="text-xs gm-mono-stat font-semibold text-[#F3DF9C]">
                {effectiveXp} XP
              </div>
            </div>
          </div>

          <div className="text-xs gm-mono-stat text-[#C0C0C0]">
            {rankProgress.nextTier
              ? `${rankProgress.xpToNext} XP to ${rankProgress.nextTier}`
              : 'Maximum Tier Reached'}
          </div>
        </div>

        <div
          className="w-full h-2 rounded-full bg-[#101013] border border-[#C0C0C0]/20 overflow-hidden"
          role="progressbar"
          aria-label="Rank progression"
          aria-valuenow={rankProgress.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full origin-left bg-gradient-to-r from-[#8A6D1C] via-[#D4AF37] to-[#F3DF9C] transition-transform duration-300"
            style={{ transform: `scaleX(${Math.max(0.02, rankProgress.progressPct / 100)})` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((item) => (
          <div
            key={item.label}
            className={`gm-glass-panel p-4 space-y-1 border-t-2 ${item.accent}`}
          >
            <span className="gm-eyebrow text-[10px] font-semibold block">{item.label}</span>
            <div className="text-2xl font-bold gm-mono-stat text-[#F5F5F5]">{item.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="gm-glass-panel p-5 space-y-3.5 border-t-2 border-t-[#8B0000]">
          <h3 className="text-sm font-semibold text-[#F5F5F5] flex items-center gap-2">
            <History className="w-4 h-4 text-[#C0C0C0]" aria-hidden="true" />
            <span>Recent Championships</span>
          </h3>

          {visibleRuns.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-lg bg-[#101013]/85 border border-[#C0C0C0]/16">
              <p className="text-xs text-[#C0C0C0]">
                Complete a championship in the Arena to archive your winners here.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto overscroll-contain pr-1">
              {visibleRuns.map((run) => (
                <RunHistoryItem key={run.id} run={run} />
              ))}
            </div>
          )}
        </div>

        <GlobalLeaderboardCard
          loading={loadingBoard}
          entries={leaderboard}
          currentUserId={userId ?? undefined}
        />
      </div>
    </section>
  );
};

export default PlayerDashboardView;
