import React, { useEffect, useMemo } from 'react';
import { m } from 'framer-motion';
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
      fullLabel === 'Round of 128'
        ? 'RO128'
        : fullLabel === 'Round of 64'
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
    <m.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 120, damping: 20 }}
      aria-label="Round Transition"
      onClick={onComplete}
      className="min-h-[64dvh] max-w-4xl mx-auto px-4 py-12 flex flex-col items-center justify-center text-center gap-6 cursor-pointer select-none"
    >
      <span className="gm-eyebrow text-xs sm:text-sm font-bold">
        ROUND {currentRoundIndex + 1} OF {totalRounds}
      </span>

      <h2 className="gm-display-title text-5xl sm:text-7xl md:text-8xl px-3">
        {roundHeadline}
      </h2>

      <p className="gm-mono-stat text-sm sm:text-base text-[#C0C0C0] tracking-wide">
        {duelsInRound} {duelsInRound === 1 ? 'duel' : 'duels'} await in this round.
      </p>

      <div
        className="flex flex-wrap justify-center sm:grid gap-2 sm:gap-2.5 w-full max-w-2xl pt-2"
        style={{ gridTemplateColumns: `repeat(${Math.min(cards.length, 7)}, minmax(0, 1fr))` }}
      >
        {cards.map((card) => (
          <div
            key={card.key}
            className={`rounded-lg min-w-[74px] sm:min-w-0 px-2.5 py-2 sm:px-3 sm:py-3 border transition-colors ${
              card.state === 'now'
                ? 'bg-[#8B0000]/38 border-[#F5F5F5]/45 text-[#F5F5F5] shadow-[0_0_24px_rgba(139,0,0,0.38)]'
                : card.state === 'done'
                  ? 'bg-[#228B22]/22 border-[#228B22]/60 text-[#F5F5F5]'
                  : 'bg-[#1A1A1A]/90 border-[#C0C0C0]/18 text-[#C0C0C0]/75'
            }`}
          >
            <div className="font-mono text-sm sm:text-base font-bold tracking-wider">
              {card.shortLabel}
            </div>
            <div className="gm-mono-stat text-[11px] opacity-85 mt-0.5">
              {card.duelsCount} {card.duelsCount === 1 ? 'duel' : 'duels'}
            </div>
          </div>
        ))}
      </div>

      <span className="gm-eyebrow text-[11px] pt-2 opacity-80">
        Click or press Space to enter duel
      </span>
    </m.section>
  );
};
