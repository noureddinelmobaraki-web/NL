import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  GitBranch,
  History,
  Swords,
  Zap,
} from 'lucide-react';
import type {
  BattleChampionshipSession,
  BattlePathMatchRecord,
} from '../../types/battleTypes';
import { SymmetricalTournamentBracket } from './SymmetricalTournamentBracket';

export interface ChampionshipPathViewProps {
  session: BattleChampionshipSession | null;
  onReturnToArena: () => void;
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

const MatchDetailDrawer: React.FC<{ record: BattlePathMatchRecord }> = ({ record }) => (
  <div className="mt-2 pt-2 border-t border-[#C0C0C0]/16 text-[11px] gm-mono-stat text-[#C0C0C0] space-y-1">
    <div className="flex items-center justify-between">
      <span>Listen Gate</span>
      <span className="text-[#F5F5F5]">{record.durationTierSec}s tier</span>
    </div>
    <div className="flex items-center justify-between">
      <span>Listened A / B</span>
      <span className="text-[#F5F5F5]">
        {(record.listenAMs / 1000).toFixed(1)}s / {(record.listenBMs / 1000).toFixed(1)}s
      </span>
    </div>
    <div className="flex items-center justify-between">
      <span>Elo Shift</span>
      <span className="text-[#4ade80]">+{Math.round(record.eloDeltaWinner)}</span>
    </div>
  </div>
);

const MatchTimelineList: React.FC<{
  session: BattleChampionshipSession;
  expandedId: string | null;
  onToggleExpand: (id: string) => void;
}> = ({ session, expandedId, onToggleExpand }) => {
  if (session.history.length === 0) {
    return (
      <div className="gm-glass-panel text-center py-10 px-6 flex flex-col items-center gap-2.5">
        <History className="w-7 h-7 text-[#C0C0C0]" aria-hidden="true" />
        <p className="text-sm text-[#C0C0C0]">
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
            <h3 className="gm-eyebrow text-xs font-bold">
              {round.label}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {round.matches.map((rec) => {
                const winnerIsA = rec.winnerId === rec.competitorAId;
                const expanded = expandedId === rec.matchId;
                return (
                  <div
                    key={rec.matchId}
                    className="gm-glass-panel p-3.5 border-[#C0C0C0]/20 hover:border-[#C0C0C0]/38 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleExpand(rec.matchId)}
                      className="w-full text-left space-y-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C0C0C0] focus-visible:outline-offset-2 rounded"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F5F5] min-w-0 truncate">
                          <Crown className="w-3.5 h-3.5 text-[#C0C0C0] shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {winnerIsA ? rec.competitorATitle : rec.competitorBTitle}
                          </span>
                        </span>
                        <div className="flex items-center gap-2 shrink-0 gm-mono-stat">
                          {rec.isUpset ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#480048]/60 border border-[#C0C0C0]/25 text-[#F5F5F5] text-[10px]">
                              <Zap className="w-3 h-3" aria-hidden="true" />
                              UPSET
                            </span>
                          ) : null}
                          <span className="text-[#4ade80] text-[11px]">
                            +{Math.round(rec.eloDeltaWinner)} ELO
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#C0C0C0]">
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

  if (!session) {
    return (
      <section className="max-w-xl mx-auto px-4 pt-12 pb-14">
        <div className="gm-glass-panel flex flex-col items-center text-center gap-4 py-10 px-6">
          <GitBranch className="w-8 h-8 text-[#C0C0C0]" aria-hidden="true" />
          <p className="text-sm text-[#C0C0C0]">Start a battle session to view the Championship Path.</p>
          <button
            type="button"
            onClick={onReturnToArena}
            className="gm-cta-crimson inline-flex items-center gap-2 min-h-[44px] md:min-h-[42px] px-5 py-2 font-mono font-bold uppercase tracking-wider text-xs cursor-pointer"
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
      className="w-full max-w-none px-1 sm:px-2 pt-1 pb-4 space-y-3"
    >
      <div className="gm-glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-[#C0C0C0]" aria-hidden="true" />
            <span>Championship Path</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2.5 text-xs gm-mono-stat text-[#C0C0C0]">
            <span>{completedCount} Completed</span>
            <span className="text-[#C0C0C0]/40" aria-hidden="true">·</span>
            <span>{remainingCount} Remaining</span>
            <span className="text-[#C0C0C0]/40" aria-hidden="true">·</span>
            <span className="text-[#F5F5F5]">{upsetCount} Upsets</span>
          </div>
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

      {isBracketFormat ? (
        <SymmetricalTournamentBracket session={session} mode="path" />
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
