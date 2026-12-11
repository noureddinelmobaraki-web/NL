import React from 'react';
import { Pause, Play, Swords, Volume2 } from 'lucide-react';
import type { BattleSide, DualDeckSnapshot } from '../../audio/DualBattleAudioDeck';
import type { BattleChampionshipSession } from '../../types/battleTypes';

interface RibbonStage {
  key: string;
  label: string;
  doneCount: number;
  totalCount: number;
  currentIndex: number;
  state: 'done' | 'now' | 'todo';
}

function buildRibbonStages(session: BattleChampionshipSession): RibbonStage[] {
  const isKnockout = session.config.format === 'knockout' || session.config.format === 'year_cup';
  if (isKnockout) {
    const template = [
      { label: 'Ro16', defaultTotal: 8 },
      { label: 'QF', defaultTotal: 4 },
      { label: 'SF', defaultTotal: 2 },
      { label: 'Final', defaultTotal: 1 },
    ];
    const startOffset = session.roster.length <= 8 ? 1 : 0;
    const activeIndex = Math.min(3, startOffset + Math.max(0, session.activeRoundNumber - 1));

    return template.map((slot, idx) => {
      const roundIdx = idx - startOffset;
      const recordedRound = roundIdx >= 0 ? session.rounds[roundIdx] : undefined;
      const totalCount = recordedRound?.totalSlots || slot.defaultTotal;
      if (idx < activeIndex) {
        return {
          key: slot.label,
          label: slot.label,
          doneCount: totalCount,
          totalCount,
          currentIndex: -1,
          state: 'done',
        };
      }
      if (idx === activeIndex && !session.isComplete) {
        const doneCount = Math.min(totalCount, recordedRound?.matches.length ?? session.currentMatchIndex);
        return {
          key: slot.label,
          label: slot.label,
          doneCount,
          totalCount,
          currentIndex: Math.min(totalCount - 1, session.currentMatchIndex),
          state: 'now',
        };
      }
      return {
        key: slot.label,
        label: slot.label,
        doneCount: session.isComplete ? totalCount : 0,
        totalCount,
        currentIndex: -1,
        state: session.isComplete ? 'done' : 'todo',
      };
    });
  }

  const stages: RibbonStage[] = session.rounds.slice(-4).map((round) => {
    const total = Math.max(1, round.totalSlots);
    const done = Math.min(total, round.matches.length);
    const isCurrent = !session.isComplete && round.roundNumber === session.activeRoundNumber;
    return {
      key: `r-${round.roundNumber}`,
      label: round.label,
      doneCount: done,
      totalCount: total,
      currentIndex: isCurrent ? Math.min(total - 1, done) : -1,
      state: isCurrent ? 'now' : done >= total ? 'done' : 'todo',
    };
  });

  while (stages.length < 4) {
    const nextNum = stages.length + 1;
    stages.push({
      key: `upcoming-${nextNum}`,
      label: `Round ${nextNum}`,
      doneCount: 0,
      totalCount: 1,
      currentIndex: -1,
      state: 'todo',
    });
  }
  return stages.slice(0, 4);
}

export const RoundProgressRibbon: React.FC<{
  session: BattleChampionshipSession;
  onViewPath: () => void;
}> = ({ session, onViewPath }) => {
  const stages = buildRibbonStages(session);

  return (
    <ol className="mb-progress-ribbon" aria-label="Tournament round progress">
      {stages.map((stage) => {
        const pipCount = Math.min(8, Math.max(1, stage.totalCount));
        return (
          <li key={stage.key}>
            <button
              type="button"
              onClick={onViewPath}
              className="mb-round-chip w-full"
              data-state={stage.state}
            >
              <span className="mb-round-chip-head">
                <b>{stage.label}</b>
                <small>
                  {stage.doneCount}/{stage.totalCount}
                </small>
              </span>
              <span className="mb-pips" aria-hidden="true">
                {Array.from({ length: pipCount }, (_, idx) => (
                  <i
                    key={`${stage.key}-pip-${idx}`}
                    data-on={idx < stage.doneCount ? 'true' : 'false'}
                    data-current={idx === stage.currentIndex ? 'true' : 'false'}
                  />
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
};

export const BattleVsCore: React.FC<{
  deck: DualDeckSnapshot;
  durationTierSec: number;
}> = ({ deck, durationTierSec }) => {
  const requiredMs = Math.max(1, deck.gateStatus.requiredMs);
  const ratioA = Math.min(1, deck.listenAMs / requiredMs);
  const ratioB = Math.min(1, deck.listenBMs / requiredMs);
  const combinedGateRatio = deck.gateStatus.valid ? 1 : (ratioA + ratioB) / 2;

  return (
    <div className="mb-vs-core">
      <div className="mb-vs-ring">
        <svg className="mb-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke={deck.gateStatus.valid ? '#10b981' : '#f59e0b'}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={289}
            strokeDashoffset={289 * (1 - combinedGateRatio)}
          />
        </svg>
        <span className="mb-vs-text">VS</span>
      </div>
      <span className="mb-gate-label" data-open={deck.gateStatus.valid ? 'true' : 'false'}>
        {deck.gateStatus.valid ? 'VOTE OPEN' : `${durationTierSec}s GATE`}
      </span>
    </div>
  );
};

export const BattleAudioDeckBar: React.FC<{
  deck: DualDeckSnapshot;
  fullPreviewEnabled: boolean;
  onToggleFullPreview: () => void;
  onToggleSide: (side: BattleSide) => void;
  onPauseAudio: () => void;
}> = ({ deck, fullPreviewEnabled, onToggleFullPreview, onToggleSide, onPauseAudio }) => (
  <div className="mb-deck mb-glass" role="toolbar" aria-label="Duel audio deck controls">
    <button
      type="button"
      onClick={() => (deck.isPlaying ? onPauseAudio() : onToggleSide(deck.activeSide ?? 'A'))}
      className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
    >
      {deck.isPlaying ? (
        <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
      ) : (
        <Play className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
      )}
      <span>{deck.isPlaying ? 'Pause' : 'Play'}</span>
    </button>

    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => onToggleSide('A')}
        className={`min-h-[34px] px-3 rounded-full text-xs font-mono font-bold cursor-pointer transition-colors ${
          deck.activeSide === 'A'
            ? 'bg-[#22d3ee] text-[#070a12]'
            : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
        }`}
      >
        Side A
      </button>
      <button
        type="button"
        onClick={() => onToggleSide('B')}
        className={`min-h-[34px] px-3 rounded-full text-xs font-mono font-bold cursor-pointer transition-colors ${
          deck.activeSide === 'B'
            ? 'bg-[#f43f5e] text-[#070a12]'
            : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
        }`}
      >
        Side B
      </button>
    </div>

    <button
      type="button"
      aria-pressed={fullPreviewEnabled}
      onClick={onToggleFullPreview}
      className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-mono font-semibold cursor-pointer transition-colors whitespace-nowrap ${
        fullPreviewEnabled
          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
          : 'bg-white/[0.05] text-slate-300 border border-white/10 hover:bg-white/[0.1]'
      }`}
    >
      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
      <span>30s Full Preview</span>
    </button>

    <span className="hidden md:inline-flex items-center gap-1.5 pl-2 text-[11px] font-mono text-slate-400">
      <Swords className="w-3 h-3 text-amber-400" aria-hidden="true" />
      <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/15 text-slate-200">
        Space
      </kbd>
      <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/15 text-slate-200">
        A / B
      </kbd>
      <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/15 text-slate-200">
        1 / 2
      </kbd>
    </span>
  </div>
);
