import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Disc3,
  History,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../../../config/supabase';
import { loadLocalBattleRuns } from '../../engine/localBattleStorage';
import type {
  BattleChampionshipRunSummary,
  BattleRankTier,
  BattleUserStats,
} from '../../types/battleTypes';

export interface PlayerDashboardViewProps {
  localStats: BattleUserStats;
  onReturnToArena: () => void;
}

interface GlobalLeaderboardRow {
  display_name: string | null;
  username_slug: string | null;
  avatar_url: string | null;
  rank_tier: string | null;
  battle_xp: number | null;
  championships_completed: number | null;
}

const RANK_THRESHOLDS: readonly { tier: BattleRankTier; minXp: number }[] = [
  { tier: 'Rookie', minXp: 0 },
  { tier: 'Listener', minXp: 150 },
  { tier: 'Selector', minXp: 500 },
  { tier: 'Critic', minXp: 1200 },
  { tier: 'Tastemaker', minXp: 2500 },
  { tier: 'Oracle', minXp: 5000 },
  { tier: 'Hall of Fame', minXp: 10000 },
];

function computeRankProgress(xp: number): {
  nextTier: BattleRankTier | null;
  progressPct: number;
  xpToNext: number;
} {
  const safeXp = Math.max(0, xp);
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
    const current = RANK_THRESHOLDS[i];
    const next = RANK_THRESHOLDS[i + 1];
    if (!next) return { nextTier: null, progressPct: 100, xpToNext: 0 };
    if (safeXp < next.minXp) {
      const span = Math.max(1, next.minXp - current.minXp);
      const pct = Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100));
      return { nextTier: next.tier, progressPct: pct, xpToNext: next.minXp - safeXp };
    }
  }
  return { nextTier: null, progressPct: 100, xpToNext: 0 };
}

const RunHistoryItem: React.FC<{ run: BattleChampionshipRunSummary }> = ({ run }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dateLabel = run.createdAt ? run.createdAt.slice(0, 10) : '';

  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10">
      <div className="flex items-center gap-3 min-w-0">
        {run.champion.coverUrl && !imgFailed ? (
          <img
            src={run.champion.coverUrl}
            alt={run.champion.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0"
          />
        ) : (
          <span className="w-10 h-10 rounded-lg bg-white/[0.06] border border-white/10 inline-flex items-center justify-center text-amber-300 shrink-0">
            <Disc3 className="w-4 h-4" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{run.champion.title}</div>
          <div className="text-xs text-slate-400 truncate">
            {run.champion.artistName} · {run.leagueSlug}
          </div>
        </div>
      </div>

      <div className="text-right font-mono tabular-nums text-[11px] text-slate-300 shrink-0">
        <div className="text-amber-300">
          {run.format} · {run.durationTierSec}s
        </div>
        <div className="text-slate-400">
          {run.totalMatches} duels · {dateLabel}
        </div>
      </div>
    </div>
  );
};

const GlobalLeaderboardCard: React.FC<{
  loading: boolean;
  entries: readonly GlobalLeaderboardRow[];
}> = ({ loading, entries }) => (
  <div className="nl-mb-dashboard-card rounded-2xl p-5 space-y-3.5">
    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
      <Trophy className="w-4 h-4 text-cyan-400" aria-hidden="true" />
      <span>Global Leaderboard</span>
    </h3>

    {loading ? (
      <p className="text-xs text-slate-400 py-6 text-center">Loading global leaderboard...</p>
    ) : entries.length === 0 ? (
      <div className="py-8 px-4 text-center space-y-2 rounded-xl bg-white/[0.03] border border-white/10">
        <Shield className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
        <p className="text-xs text-slate-300">
          Local Mode — Sign in to appear on Global Leaderboard
        </p>
      </div>
    ) : (
      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
        {entries.map((entry, idx) => (
          <div
            key={`${entry.username_slug ?? 'player'}-${idx}`}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono tabular-nums text-slate-400 w-5 shrink-0">#{idx + 1}</span>
              <div className="min-w-0">
                <div className="font-semibold text-white truncate">
                  {entry.display_name || entry.username_slug || 'Arena Player'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {entry.rank_tier || 'Rookie'} · {entry.championships_completed ?? 0} cups
                </div>
              </div>
            </div>
            <span className="font-mono tabular-nums font-semibold text-amber-300 shrink-0">
              {entry.battle_xp ?? 0} XP
            </span>
          </div>
        ))}
      </div>
    )}
  </div>
);

export const PlayerDashboardView: React.FC<PlayerDashboardViewProps> = ({
  localStats,
  onReturnToArena,
}) => {
  const [leaderboard, setLeaderboard] = useState<GlobalLeaderboardRow[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [runs, setRuns] = useState<BattleChampionshipRunSummary[]>(() =>
    loadLocalBattleRuns(),
  );

  useEffect(() => {
    setRuns(loadLocalBattleRuns());
  }, [localStats.championshipsCompleted]);

  const rankProgress = useMemo(
    () => computeRankProgress(localStats.battleXp),
    [localStats.battleXp],
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    setLoadingBoard(true);

    const fetchLeaderboard = async (): Promise<void> => {
      try {
        const { data, error } = await supabase
          .from('battle_leaderboard_public')
          .select(
            'display_name, username_slug, avatar_url, rank_tier, battle_xp, championships_completed',
          )
          .order('battle_xp', { ascending: false })
          .limit(15);

        if (active && !error && Array.isArray(data)) {
          setLeaderboard(data as GlobalLeaderboardRow[]);
        }
      } catch {
        // Offline or unconfigured — stay silently in local mode
      } finally {
        if (active) setLoadingBoard(false);
      }
    };

    void fetchLeaderboard();
    return () => {
      active = false;
    };
  }, []);

  const kpis = [
    { label: 'Total Duels', value: localStats.totalDuels },
    { label: 'Championships', value: localStats.championshipsCompleted },
    { label: 'Best Streak', value: localStats.bestStreak },
    { label: 'Upset Hits', value: localStats.upsetHits },
  ];

  return (
    <section
      aria-label="Player Battle Dashboard"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <span>Battle Career Dashboard</span>
          </h2>
          <p className="text-xs text-slate-400">
            Track your arena rank progression, completed championships, and global standings.
          </p>
        </div>

        <button
          type="button"
          onClick={onReturnToArena}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer"
        >
          <Swords className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <span>Return to Arena</span>
        </button>
      </div>

      <div className="nl-mb-dashboard-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-amber-400/18 border border-amber-400/40 text-amber-300">
              <Award className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-base sm:text-lg font-bold text-white">{localStats.rankTier}</div>
              <div className="text-xs font-mono tabular-nums text-amber-300">{localStats.battleXp} XP</div>
            </div>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-300">
            {rankProgress.nextTier
              ? `${rankProgress.xpToNext} XP to ${rankProgress.nextTier}`
              : 'Maximum Tier Reached'}
          </div>
        </div>

        <div
          className="nl-mb-progress-track"
          role="progressbar"
          aria-label="Rank progression"
          aria-valuenow={rankProgress.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="nl-mb-progress-fill bg-amber-400"
            style={{ transform: `scaleX(${rankProgress.progressPct / 100})` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((item) => (
          <div key={item.label} className="nl-mb-dashboard-card rounded-2xl p-4 space-y-1">
            <span className="text-xs text-slate-400">{item.label}</span>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">{item.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="nl-mb-dashboard-card rounded-2xl p-5 space-y-3.5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Recent Championships</span>
          </h3>

          {runs.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Complete a championship in the Arena to archive your winners here.
            </p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {runs.map((run) => (
                <RunHistoryItem key={run.id} run={run} />
              ))}
            </div>
          )}
        </div>

        <GlobalLeaderboardCard loading={loadingBoard} entries={leaderboard} />
      </div>
    </section>
  );
};

export default PlayerDashboardView;
