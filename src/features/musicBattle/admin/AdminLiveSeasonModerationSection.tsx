import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import { isSupabaseConfigured } from '../../../config/supabase';
import {
  adminAdjustMusicBattlePlayer,
  adminResetMusicBattleSeason,
  fetchLiveCompetitorStandings,
  fetchLivePlayerLeaderboard,
  type MusicBattleCompetitorRatingRow,
  type MusicBattlePlayerProfileRow,
} from '../services/battleCloudSync';

const RANK_TIER_OPTIONS = [
  'Contender',
  'Challenger',
  'Virtuoso',
  'Maestro',
  'Grandmaster',
  'Sovereign',
] as const;

export const AdminLiveSeasonModerationSection: React.FC = () => {
  const [players, setPlayers] = useState<MusicBattlePlayerProfileRow[]>([]);
  const [ratings, setRatings] = useState<MusicBattleCompetitorRatingRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [selectedTiers, setSelectedTiers] = useState<Record<string, string>>({});

  // Two-step season reset state
  const [resetArmed, setResetArmed] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const loadLiveData = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    const [nextPlayers, nextRatings] = await Promise.all([
      fetchLivePlayerLeaderboard(20),
      fetchLiveCompetitorStandings('all', 'ALL', 'all', 20),
    ]);
    setPlayers(nextPlayers);
    setRatings(nextRatings);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLiveData();
  }, [loadLiveData]);

  const handleQuickAdjust = async (
    player: MusicBattlePlayerProfileRow,
    deltaXp: number,
    rankTierOverride?: string,
  ): Promise<void> => {
    setBusyUserId(player.user_id);
    setFeedback(null);
    const res = await adminAdjustMusicBattlePlayer(
      player.user_id,
      deltaXp,
      rankTierOverride ?? null,
    );
    if (!res.ok) {
      setFeedback({ type: 'err', message: res.error ?? 'Failed to adjust player profile.' });
    } else {
      setFeedback({
        type: 'ok',
        message: `Updated ${player.display_name} (${deltaXp >= 0 ? '+' : ''}${deltaXp} XP).`,
      });
      await loadLiveData();
    }
    setBusyUserId(null);
  };

  const handleConfirmResetSeason = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (confirmPhrase.trim() !== 'RESET SEASON') {
      setFeedback({ type: 'err', message: 'Type RESET SEASON exactly to confirm.' });
      return;
    }
    setResetBusy(true);
    setFeedback(null);
    const res = await adminResetMusicBattleSeason('RESET SEASON');
    if (!res.ok) {
      setFeedback({ type: 'err', message: res.error ?? 'Season reset failed.' });
    } else {
      setFeedback({ type: 'ok', message: 'Season leaderboard and Elo ratings have been reset.' });
      setResetArmed(false);
      setConfirmPhrase('');
      await loadLiveData();
    }
    setResetBusy(false);
  };

  return (
    <section
      className="nl-studio-glass-panel rounded-3xl p-5 space-y-5"
      dir="ltr"
      aria-label="Live Music Battle Moderation and Season Control"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Trophy className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              Live Music Battle Moderation &amp; Season Control
            </h2>
            <p className="text-xs text-slate-400 m-0">
              Manage live Supabase player XP/ranks, inspect Atlas competitor ratings, and reset seasons safely.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLiveData()}
          disabled={loading}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh Live Data</span>
        </button>
      </div>

      {feedback ? (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-2.5 text-xs flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'border-rose-400/45 bg-rose-500/15 text-rose-200'
              : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Top Live Players */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5 m-0">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Player Profiles ({players.length})</span>
            </h3>
          </div>

          {players.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              No live player profiles recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto overscroll-contain pr-1">
              {players.map((player) => {
                const busy = busyUserId === player.user_id;
                const tierValue = selectedTiers[player.user_id] ?? player.rank_tier;
                return (
                  <div
                    key={player.user_id}
                    className="rounded-xl border border-white/10 bg-black/25 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {player.display_name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {player.battle_xp} XP · {player.rank_tier} · {player.total_duels} duels ·{' '}
                          {player.championships_completed} cups
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickAdjust(player, 100)}
                          className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-mono font-bold hover:bg-emerald-500/30 cursor-pointer"
                        >
                          +100 XP
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickAdjust(player, -100)}
                          className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-mono font-bold hover:bg-rose-500/30 cursor-pointer"
                        >
                          -100 XP
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Rank tier for ${player.display_name}`}
                        value={tierValue}
                        onChange={(e) =>
                          setSelectedTiers((prev) => ({
                            ...prev,
                            [player.user_id]: e.target.value,
                          }))
                        }
                        className="flex-1 h-8 px-2 rounded-lg bg-slate-950/90 border border-white/15 text-[11px] text-white"
                      >
                        {RANK_TIER_OPTIONS.map((tier) => (
                          <option key={tier} value={tier}>
                            {tier}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickAdjust(player, 0, tierValue)}
                        className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-amber-400/20 border border-amber-400/45 text-amber-200 text-[11px] font-bold hover:bg-amber-400/30 cursor-pointer"
                      >
                        <Award className="w-3 h-3" aria-hidden="true" />
                        <span>Set Rank</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Rated Competitors */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5 m-0">
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span>Top Atlas Competitor Ratings ({ratings.length})</span>
          </h3>

          {ratings.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              No competitor Elo ratings recorded yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto overscroll-contain pr-1">
              {ratings.map((item, idx) => (
                <div
                  key={item.competitor_id}
                  className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      #{idx + 1} {item.competitor_type === 'artist' ? item.artist_name : item.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {item.artist_name} · {item.country_code} · {item.competitor_type}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] shrink-0">
                    <div className="text-amber-200 font-bold">{Math.round(item.elo_rating)} ELO</div>
                    <div className="text-slate-400">
                      {item.wins}W-{item.losses}L · {item.championships_won} cups
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Two-Step Season Reset Control */}
      <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-xs font-bold text-rose-200 m-0">Reset Season Leaderboard</h3>
              <p className="text-[11px] text-slate-400 m-0">
                Resets all player XP/ranks, Elo ratings, and match events for a fresh season.
              </p>
            </div>
          </div>

          {!resetArmed ? (
            <button
              type="button"
              onClick={() => {
                setResetArmed(true);
                setConfirmPhrase('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-200 text-xs font-bold hover:bg-rose-500/30 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Season Leaderboard</span>
            </button>
          ) : null}
        </div>

        {resetArmed ? (
          <form
            onSubmit={(e) => void handleConfirmResetSeason(e)}
            className="flex flex-wrap items-center gap-2 pt-2 border-t border-rose-500/25"
          >
            <input
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder="Type RESET SEASON to confirm"
              aria-label="Season reset confirmation phrase"
              className="flex-1 min-w-[210px] h-9 px-3 rounded-lg bg-slate-950/90 border border-rose-400/45 text-xs font-mono text-white"
            />
            <button
              type="submit"
              disabled={resetBusy || confirmPhrase.trim() !== 'RESET SEASON'}
              className="px-3.5 h-9 rounded-lg bg-rose-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {resetBusy ? 'Resetting...' : 'Confirm Season Reset'}
            </button>
            <button
              type="button"
              onClick={() => {
                setResetArmed(false);
                setConfirmPhrase('');
              }}
              className="px-3 h-9 rounded-lg border border-white/15 text-slate-300 text-xs font-semibold hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
};
