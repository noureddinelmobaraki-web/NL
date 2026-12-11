import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  GitBranch,
  History,
  Swords,
  Zap,
} from 'lucide-react';
import { getCurrentMatchup, getKnockoutRoundLabel } from '../../engine/championshipEngine';
import type {
  BattleChampionshipSession,
  BattleMatchup,
  BattlePathMatchRecord,
} from '../../types/battleTypes';

export interface ChampionshipPathViewProps {
  session: BattleChampionshipSession | null;
  onReturnToArena: () => void;
}

interface BracketDisplayMatch {
  matchId: string;
  roundNumber: number;
  roundLabel: string;
  sideAName: string;
  sideATitle: string;
  sideBName: string;
  sideBTitle: string;
  winnerId?: string;
  competitorAId: string;
  competitorBId: string;
  eloDeltaWinner?: number;
  isUpset?: boolean;
  isLive: boolean;
  record?: BattlePathMatchRecord;
}

interface BracketColumn {
  roundNumber: number;
  label: string;
  matches: BracketDisplayMatch[];
}

function estimateRemainingMatches(session: BattleChampionshipSession): number {
  if (session.isComplete) return 0;
  if (session.config.format === 'knockout' || session.config.format === 'year_cup') {
    const totalExpected = Math.max(0, session.roster.length - 1);
    return Math.max(0, totalExpected - session.history.length);
  }
  if (session.config.format === 'season_league' && session.seasonSchedule) {
    const total = session.seasonSchedule.reduce((sum, r) => sum + r.matchups.length, 0);
    return Math.max(0, total - session.history.length);
  }
  const target = session.config.duelTargetRounds ?? 12;
  return Math.max(0, target - session.history.length);
}

function buildKnockoutColumns(
  session: BattleChampionshipSession,
  liveMatch: BattleMatchup | null,
): BracketColumn[] {
  const columns = new Map<number, BracketColumn>();

  for (const round of session.rounds) {
    const displayMatches: BracketDisplayMatch[] = round.matches.map((rec) => ({
      matchId: rec.matchId,
      roundNumber: rec.roundNumber,
      roundLabel: rec.roundLabel,
      sideAName: rec.competitorAName,
      sideATitle: rec.competitorATitle,
      sideBName: rec.competitorBName,
      sideBTitle: rec.competitorBTitle,
      winnerId: rec.winnerId,
      competitorAId: rec.competitorAId,
      competitorBId: rec.competitorBId,
      eloDeltaWinner: rec.eloDeltaWinner,
      isUpset: rec.isUpset,
      isLive: false,
      record: rec,
    }));
    columns.set(round.roundNumber, {
      roundNumber: round.roundNumber,
      label: round.label,
      matches: displayMatches,
    });
  }

  if (!session.isComplete) {
    const activeCol = columns.get(session.activeRoundNumber) ?? {
      roundNumber: session.activeRoundNumber,
      label: getKnockoutRoundLabel(Math.max(2, session.roundMatchups.length * 2)),
      matches: [],
    };
    const seenIds = new Set(activeCol.matches.map((m) => m.matchId));
    for (const matchup of session.roundMatchups) {
      if (seenIds.has(matchup.matchId)) continue;
      activeCol.matches.push({
        matchId: matchup.matchId,
        roundNumber: matchup.roundNumber,
        roundLabel: matchup.roundLabel,
        sideAName: matchup.competitorA.artistName,
        sideATitle: matchup.competitorA.title,
        sideBName: matchup.competitorB.artistName,
        sideBTitle: matchup.competitorB.title,
        competitorAId: matchup.competitorA.id,
        competitorBId: matchup.competitorB.id,
        isLive: liveMatch?.matchId === matchup.matchId,
      });
    }
    columns.set(session.activeRoundNumber, activeCol);
  }

  return [...columns.values()].sort((a, b) => a.roundNumber - b.roundNumber);
}

const MatchDetailDrawer: React.FC<{ record: BattlePathMatchRecord }> = ({ record }) => (
  <div className="mt-2 pt-2 border-t border-white/10 text-[11px] font-mono tabular-nums text-slate-300 space-y-1">
    <div className="flex items-center justify-between">
      <span className="text-slate-400">Listen Gate</span>
      <span className="text-amber-300">{record.durationTierSec}s tier</span>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-400">Listened A / B</span>
      <span>
        {(record.listenAMs / 1000).toFixed(1)}s / {(record.listenBMs / 1000).toFixed(1)}s
      </span>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-slate-400">Elo Shift</span>
      <span className="text-emerald-300">+{Math.round(record.eloDeltaWinner)}</span>
    </div>
  </div>
);

const BracketMatchCard: React.FC<{
  match: BracketDisplayMatch;
  expanded: boolean;
  onToggleExpand: () => void;
}> = ({ match, expanded, onToggleExpand }) => {
  const isAWinner = Boolean(match.winnerId && match.winnerId === match.competitorAId);
  const isBWinner = Boolean(match.winnerId && match.winnerId === match.competitorBId);
  const clickable = Boolean(match.record);

  const cardBorderStyle = match.isLive
    ? { borderColor: 'var(--mb-gold)', boxShadow: '0 0 22px -6px var(--mb-gold-glow)' }
    : match.winnerId
      ? { borderColor: 'color-mix(in srgb, var(--mb-gold) 45%, rgba(255,255,255,0.12))' }
      : undefined;

  return (
    <div
      className={`nl-mb-bracket-card rounded-xl p-3 transition-colors ${match.isLive ? 'bg-amber-400/[0.08]' : 'border-white/12 bg-white/[0.04]'}`}
      style={cardBorderStyle}
    >
      <div className="flex items-center justify-between gap-2 mb-2 text-[11px]">
        <span className="font-mono text-slate-400">{match.roundLabel}</span>
        <div className="flex items-center gap-1.5">
          {match.isLive ? (
            <span className="font-mono font-semibold text-amber-300">LIVE</span>
          ) : null}
          {match.isUpset ? (
            <span className="inline-flex items-center gap-0.5 text-cyan-300 font-mono font-semibold">
              <Zap className="w-3 h-3" aria-hidden="true" />
              <span>UPSET</span>
            </span>
          ) : null}
          {typeof match.eloDeltaWinner === 'number' ? (
            <span className="font-mono tabular-nums text-emerald-300">
              +{Math.round(match.eloDeltaWinner)}
            </span>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        disabled={!clickable}
        onClick={onToggleExpand}
        className={`w-full text-left space-y-1.5 ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
      >
        {[
          { id: match.competitorAId, title: match.sideATitle, artist: match.sideAName, won: isAWinner },
          { id: match.competitorBId, title: match.sideBTitle, artist: match.sideBName, won: isBWinner },
        ].map((side) => (
          <div
            key={`${match.matchId}-${side.id}`}
            className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg ${
              side.won
                ? 'bg-amber-400/18 text-amber-100 border border-amber-400/40'
                : 'bg-white/[0.03] text-slate-200 border border-transparent'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{side.title}</div>
              <div className="text-[11px] text-slate-400 truncate">{side.artist}</div>
            </div>
            {side.won ? <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" /> : null}
          </div>
        ))}
      </button>

      {expanded && match.record ? <MatchDetailDrawer record={match.record} /> : null}
    </div>
  );
};

const MatchTimelineList: React.FC<{
  session: BattleChampionshipSession;
  expandedId: string | null;
  onToggleExpand: (id: string) => void;
}> = ({ session, expandedId, onToggleExpand }) => {
  if (session.history.length === 0) {
    return (
      <div className="nl-mb-card text-center py-10 items-center gap-2">
        <History className="w-7 h-7 text-slate-400" aria-hidden="true" />
        <p className="text-sm text-slate-300">
          No completed duels yet. Lock your first vote in the Arena to start the match log.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {session.rounds
        .filter((round) => round.matches.length > 0)
        .map((round) => (
          <div key={round.roundNumber} className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              {round.label}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {round.matches.map((rec) => {
                const winnerIsA = rec.winnerId === rec.competitorAId;
                const expanded = expandedId === rec.matchId;
                return (
                  <div
                    key={rec.matchId}
                    className="nl-mb-bracket-card rounded-xl p-3.5 border border-white/12 bg-white/[0.04]"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleExpand(rec.matchId)}
                      className="w-full text-left space-y-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200 truncate">
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {winnerIsA ? rec.competitorATitle : rec.competitorBTitle}
                          </span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                          {rec.isUpset ? (
                            <span className="inline-flex items-center gap-0.5 text-cyan-300 text-[11px]">
                              <Zap className="w-3 h-3" aria-hidden="true" />
                              UPSET
                            </span>
                          ) : null}
                          <span className="text-emerald-300 text-[11px]">
                            +{Math.round(rec.eloDeltaWinner)} ELO
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="truncate">
                          def. {winnerIsA ? rec.competitorBTitle : rec.competitorATitle}
                        </span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                    {expanded ? <MatchDetailDrawer record={rec} /> : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
    </div>
  );
};

export const ChampionshipPathView: React.FC<ChampionshipPathViewProps> = ({
  session,
  onReturnToArena,
}) => {
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  const liveMatch = useMemo(
    () => (session ? getCurrentMatchup(session) : null),
    [session],
  );
  const knockoutColumns = useMemo(
    () => (session ? buildKnockoutColumns(session, liveMatch) : []),
    [session, liveMatch],
  );

  if (!session) {
    return (
      <section className="max-w-xl mx-auto px-4 py-14">
        <div className="nl-mb-card items-center text-center gap-4 py-10">
          <GitBranch className="w-8 h-8 text-amber-400" aria-hidden="true" />
          <p className="text-sm text-slate-300">Start a battle session to view the Championship Path.</p>
          <button
            type="button"
            onClick={onReturnToArena}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Return to Arena</span>
          </button>
        </div>
      </section>
    );
  }

  const completedCount = session.history.length;
  const remainingCount = estimateRemainingMatches(session);
  const upsetCount = session.history.filter((m) => m.isUpset).length;
  const isBracketFormat =
    session.config.format === 'knockout' || session.config.format === 'year_cup';

  const toggleExpand = (matchId: string): void => {
    setExpandedMatchId((prev) => (prev === matchId ? null : matchId));
  };

  return (
    <section
      aria-label="Championship Path"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5"
    >
      <div className="mb-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <span>Championship Path</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums text-slate-300">
            <span>{completedCount} Completed</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>{remainingCount} Remaining</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-cyan-300">{upsetCount} Upsets</span>
          </div>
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

      {isBracketFormat ? (
        <div className="nl-mb-bracket-scroll overflow-x-auto pb-3">
          <div className="flex items-start gap-4 min-w-max">
            {knockoutColumns.map((col) => (
              <div key={col.roundNumber} className="w-[264px] shrink-0 space-y-3">
                <div className="flex items-center justify-between px-1 text-xs font-mono text-slate-400">
                  <span className="font-semibold text-slate-200">{col.label}</span>
                  <span className="tabular-nums">{col.matches.length}</span>
                </div>
                <div className="space-y-3">
                  {col.matches.map((match) => (
                    <BracketMatchCard
                      key={match.matchId}
                      match={match}
                      expanded={expandedMatchId === match.matchId}
                      onToggleExpand={() => toggleExpand(match.matchId)}
                    />
                  ))}
                </div>
              </div>
            ))}

            <div className="w-[240px] shrink-0 space-y-3">
              <div className="px-1 text-xs font-mono font-semibold text-amber-300">
                Champion
              </div>
              <div className="nl-mb-champion-card rounded-2xl p-4 text-center space-y-2.5">
                <Crown className="w-6 h-6 text-amber-300 mx-auto" aria-hidden="true" />
                {session.champion ? (
                  <>
                    <div className="text-sm font-bold text-white truncate">
                      {session.champion.title}
                    </div>
                    <div className="text-xs text-slate-300 truncate">
                      {session.champion.artistName}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-amber-300">
                      {Math.round(session.champion.eloRating)} ELO
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    Awaiting Final Winner
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <MatchTimelineList
          session={session}
          expandedId={expandedMatchId}
          onToggleExpand={toggleExpand}
        />
      )}
    </section>
  );
};

export default ChampionshipPathView;
