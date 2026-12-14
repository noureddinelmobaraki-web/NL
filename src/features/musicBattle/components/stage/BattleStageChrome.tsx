import React from 'react';
import { Pause, Play, SpeakerHigh, Sword } from '@phosphor-icons/react';
import type { BattleSide, DualDeckSnapshot } from '../../audio/DualBattleAudioDeck';
import { nextPowerOfTwo } from '../../engine/bracketHelpers';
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
    const bracketSize = nextPowerOfTwo(session.roster.length, session.config.bracketSize);
    const template = [
      { label: 'RO16', defaultTotal: 8 },
      { label: 'QF', defaultTotal: 4 },
      { label: 'SF', defaultTotal: 2 },
      { label: 'FINAL', defaultTotal: 1 },
    ];
    const startOffset = bracketSize <= 8 ? 1 : 0;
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
    <ol
      className="gm-round-ribbon w-full max-w-2xl mx-auto grid grid-cols-4 gap-1.5 p-1.5"
      aria-label="Tournament round progress"
    >
      {stages.map((stage) => {
        const pipCount = Math.min(8, Math.max(1, stage.totalCount));
        const activeStyle =
          stage.state === 'now'
            ? 'bg-[#8B0000]/38 border-[#F5F5F5]/40 text-[#F5F5F5]'
            : stage.state === 'done'
              ? 'bg-[#228B22]/20 border-[#228B22]/55 text-[#F5F5F5]'
              : 'bg-[#101013]/75 border-[#C0C0C0]/14 text-[#C0C0C0]/75 hover:border-[#C0C0C0]/30';
        return (
          <li key={stage.key}>
            <button
              type="button"
              onClick={onViewPath}
              data-state={stage.state}
              className={`w-full rounded-md border px-2.5 py-1.5 flex flex-col gap-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C0C0C0] focus-visible:outline-offset-2 ${activeStyle}`}
            >
              <span className="flex items-center justify-between gap-1 font-mono text-[11px]">
                <b className="font-bold tracking-wider">{stage.label}</b>
                <small className="tabular-nums opacity-85">
                  {stage.doneCount}/{stage.totalCount}
                </small>
              </span>
              <span className="flex items-center gap-0.5 w-full" aria-hidden="true">
                {Array.from({ length: pipCount }, (_, idx) => {
                  const done = idx < stage.doneCount;
                  const current = idx === stage.currentIndex;
                  return (
                    <i
                      key={`${stage.key}-pip-${idx}`}
                      className={`h-1 flex-1 rounded-full ${
                        done
                          ? 'bg-[#228B22]'
                          : current
                            ? 'bg-[#F5F5F5]'
                            : 'bg-[#C0C0C0]/22'
                      }`}
                    />
                  );
                })}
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
  voteUnlocked?: boolean;
}> = ({ deck, durationTierSec, voteUnlocked }) => {
  const isOpen = Boolean(voteUnlocked ?? deck.gateStatus.valid);
  const requiredMs = Math.max(1, deck.gateStatus.requiredMs);
  const ratioA = Math.min(1, deck.listenAMs / requiredMs);
  const ratioB = Math.min(1, deck.listenBMs / requiredMs);
  const combinedGateRatio = isOpen ? 1 : (ratioA + ratioB) / 2;

  const radius = 31;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, combinedGateRatio)));

  return (
    <div className="flex flex-row md:flex-col items-center justify-center gap-2.5 py-1 md:py-0 self-center">
      <div className="gm-vs-medallion" aria-hidden="true">
        <svg
          viewBox="0 0 72 72"
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
        >
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="rgba(192,192,192,0.18)"
            strokeWidth="2.5"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke={isOpen ? '#228B22' : '#8B0000'}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 180ms linear, stroke 220ms ease' }}
          />
        </svg>
        <span className="gm-display-title text-2xl sm:text-[26px] tracking-wider select-none">
          VS
        </span>
      </div>

      <span
        data-open={isOpen ? 'true' : 'false'}
        className={`px-2.5 py-1 rounded-md border font-mono text-[10px] font-bold tracking-[0.18em] uppercase ${
          isOpen
            ? 'bg-[#228B22]/25 border-[#228B22]/70 text-[#F5F5F5]'
            : 'bg-[#1A1A1A]/90 border-[#C0C0C0]/24 text-[#C0C0C0]'
        }`}
      >
        {isOpen ? 'VOTE OPEN' : `${durationTierSec}s Gate`}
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
  <div
    className="gm-playback-dock inline-flex flex-wrap items-center justify-center gap-2 px-3 py-2"
    role="toolbar"
    aria-label="Duel audio deck controls"
  >
    <button
      type="button"
      onClick={() => (deck.isPlaying ? onPauseAudio() : onToggleSide(deck.activeSide ?? 'A'))}
      data-active={deck.isPlaying ? 'true' : 'false'}
      className="nl-mb-chrome-chip inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
    >
      {deck.isPlaying ? (
        <Pause size={14} weight="duotone" aria-hidden="true" />
      ) : (
        <Play size={14} weight="duotone" aria-hidden="true" />
      )}
      <span>{deck.isPlaying ? 'Pause' : 'Play'}</span>
    </button>

    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => onToggleSide('A')}
        aria-label="Play Contender A"
        data-active={deck.activeSide === 'A' ? 'true' : 'false'}
        className="nl-mb-chrome-chip min-h-[38px] px-3 text-xs font-mono font-bold cursor-pointer"
      >
        A
      </button>
      <button
        type="button"
        onClick={() => onToggleSide('B')}
        aria-label="Play Contender B"
        data-active={deck.activeSide === 'B' ? 'true' : 'false'}
        className="nl-mb-chrome-chip min-h-[38px] px-3 text-xs font-mono font-bold cursor-pointer"
      >
        B
      </button>
    </div>

    <button
      type="button"
      aria-pressed={fullPreviewEnabled}
      data-active={fullPreviewEnabled ? 'true' : 'false'}
      onClick={onToggleFullPreview}
      className="nl-mb-chrome-chip inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
    >
      <SpeakerHigh size={14} weight="duotone" aria-hidden="true" />
      <span>30s Preview</span>
    </button>

    <span className="hidden md:inline-flex items-center gap-1.5 pl-2 text-[11px] font-mono text-[#C0C0C0]">
      <Sword size={13} weight="duotone" className="text-[#C0C0C0]" aria-hidden="true" />
      <kbd className="px-1.5 py-0.5 rounded bg-[#101013] border border-[#C0C0C0]/25 text-[#F5F5F5]">
        Space
      </kbd>
      <kbd className="px-1.5 py-0.5 rounded bg-[#101013] border border-[#C0C0C0]/25 text-[#F5F5F5]">
        A / B
      </kbd>
      <kbd className="px-1.5 py-0.5 rounded bg-[#101013] border border-[#C0C0C0]/25 text-[#F5F5F5]">
        1 / 2
      </kbd>
    </span>
  </div>
);
