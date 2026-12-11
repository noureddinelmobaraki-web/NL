import React, { useEffect, useMemo } from 'react';
import { nextPowerOfTwo } from '../../engine/bracketHelpers';
import { getKnockoutRoundLabel } from '../../engine/championshipEngine';
import type { BattleChampionshipSession, BattleMatchup } from '../../types/battleTypes';

export interface BattleRoundSplashProps {
  session: BattleChampionshipSession;
  currentMatchup: BattleMatchup;
  onComplete: () => void;
}

interface RoundSummaryCard {
  key: string;
  shortLabel: string;
  duelsCount: number;
  state: 'done' | 'now' | 'todo';
}

function buildRoundCards(session: BattleChampionshipSession): {
  cards: RoundSummaryCard[];
  currentRoundIndex: number;
  totalRounds: number;
} {
  const bracketSize = Math.max(4, nextPowerOfTwo(session.roster.length, session.config.bracketSize));
  const totalRounds = Math.max(1, Math.round(Math.log2(bracketSize)));
  const currentRoundIndex = Math.max(0, Math.min(totalRounds - 1, session.activeRoundNumber - 1));

  const cards: RoundSummaryCard[] = [];
  for (let i = 0; i < totalRounds; i += 1) {
    const remaining = Math.max(2, Math.round(bracketSize / 2 ** i));
    const duelsCount = Math.max(1, Math.floor(remaining / 2));
    const fullLabel = getKnockoutRoundLabel(remaining);
    const shortLabel =
      fullLabel === 'Round of 64'
        ? 'RO64'
        : fullLabel === 'Round of 32'
          ? 'RO32'
          : fullLabel === 'Round of 16'
            ? 'RO16'
            : fullLabel === 'Quarterfinals'
              ? 'QF'
              : fullLabel === 'Semifinals'
                ? 'SF'
                : 'FINAL';
    cards.push({
      key: `${shortLabel}-${i}`,
      shortLabel,
      duelsCount,
      state: i < currentRoundIndex ? 'done' : i === currentRoundIndex ? 'now' : 'todo',
    });
  }

  return { cards, currentRoundIndex, totalRounds };
}

export const BattleRoundSplash: React.FC<BattleRoundSplashProps> = ({
  session,
  currentMatchup,
  onComplete,
}) => {
  const { cards, currentRoundIndex, totalRounds } = useMemo(
    () => buildRoundCards(session),
    [session],
  );

  useEffect(() => {
    const timer = setTimeout(onComplete, 1300);

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        onComplete();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onComplete]);

  const duelsInRound = Math.max(1, session.roundMatchups.length);
  const roundHeadline = currentMatchup.roundLabel.toUpperCase();

  return (
    <section
      aria-label="Round Transition"
      onClick={onComplete}
      className="min-h-[64vh] max-w-4xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center gap-6 cursor-pointer select-none"
    >
      <span className="font-mono text-xs sm:text-sm font-bold tracking-[0.24em] uppercase text-[#f5f347]">
        ROUND {currentRoundIndex + 1} OF {totalRounds}
      </span>

      <h2 className="mb-chromatic-title text-5xl sm:text-7xl md:text-8xl px-3">
        {roundHeadline}
      </h2>

      <p className="font-mono text-sm sm:text-base text-slate-200 tracking-wide">
        {duelsInRound} {duelsInRound === 1 ? 'duel' : 'duels'}.
      </p>

      <div
        className="grid gap-2.5 w-full max-w-xl pt-2"
        style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` }}
      >
        {cards.map((card) => (
          <div
            key={card.key}
            className={`rounded-xl px-3 py-3 border transition-colors ${
              card.state === 'now'
                ? 'bg-[#f5f347]/16 border-[#f5f347] text-[#f5f347] shadow-[0_0_24px_rgba(245,243,71,0.28)]'
                : card.state === 'done'
                  ? 'bg-[#22c55e]/12 border-[#22c55e]/45 text-[#22c55e]'
                  : 'bg-[#110d1b]/85 border-white/12 text-slate-400'
            }`}
          >
            <div className="font-display text-lg sm:text-xl font-black italic tracking-wide">
              {card.shortLabel}
            </div>
            <div className="font-mono text-[11px] tabular-nums opacity-85">
              {card.duelsCount} {card.duelsCount === 1 ? 'duel' : 'duels'}
            </div>
          </div>
        ))}
      </div>

      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400 pt-2">
        Click or press Space to enter duel
      </span>
    </section>
  );
};
