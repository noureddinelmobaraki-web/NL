import React, { useEffect, useMemo, useState } from 'react';
import { Disc3, Maximize2, Play, Trophy, ZoomIn, ZoomOut } from 'lucide-react';
import { nextPowerOfTwo } from '../../engine/bracketHelpers';
import { getKnockoutRoundLabel } from '../../engine/championshipEngine';
import type { BattleAdvanceSummary } from '../../hooks/useMusicBattleArena';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
  BattlePathMatchRecord,
} from '../../types/battleTypes';
import { CountryFlagBadge } from '../common/CountryFlagBadge';
import { RoundProgressRibbon } from '../stage/BattleStageChrome';

export interface SymmetricalTournamentBracketProps {
  session: BattleChampionshipSession;
  mode: 'draw' | 'advance' | 'path';
  advanceSummary?: BattleAdvanceSummary | null;
  onContinue?: () => void;
  onViewPath?: () => void;
}

type SlotTone = 'left' | 'right' | 'semi';
type SlotVisualState = 'mystery' | 'revealed' | 'eliminated' | 'just_won';

interface BracketNodeSlot {
  competitor: BattleCompetitor | null;
  fallbackName?: string;
  state: SlotVisualState;
  tone: SlotTone;
}

interface BracketNodeMatch {
  key: string;
  roundNumber: number;
  slotIndex: number;
  isLive: boolean;
  half: SlotTone;
  slotA: BracketNodeSlot;
  slotB: BracketNodeSlot;
}

function resolveSlotTone(halfSide: 'left' | 'right', roundNumber: number, totalRounds: number): SlotTone {
  if (roundNumber >= totalRounds - 1) return 'semi';
  return halfSide;
}

function resolveRoundShortTitle(remainingCompetitors: number): string {
  const full = getKnockoutRoundLabel(remainingCompetitors);
  if (full === 'Round of 128') return 'RO128';
  if (full === 'Round of 64') return 'RO64';
  if (full === 'Round of 32') return 'RO32';
  if (full === 'Round of 16') return 'RO16';
  if (full === 'Quarterfinals') return 'QF';
  if (full === 'Semifinals') return 'SF';
  return 'FINAL';
}

const MiniSlotCover: React.FC<{ competitor: BattleCompetitor }> = ({ competitor }) => {
  const [failed, setFailed] = useState(false);
  const isArtist = competitor.competitorType === 'artist';
  const imgUrl = isArtist
    ? competitor.artistPortraitUrl || competitor.coverUrl
    : competitor.coverUrl;

  if (!imgUrl || failed) {
    return (
      <span className="w-5 h-5 rounded bg-[#101013] border border-[#C0C0C0]/20 inline-flex items-center justify-center shrink-0 text-[#C0C0C0]">
        <Disc3 className="w-3 h-3" aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={imgUrl}
      alt={competitor.artistName}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-5 h-5 rounded object-cover shrink-0 border border-[#C0C0C0]/25 ${
        isArtist ? 'object-top' : ''
      }`}
    />
  );
};

const BracketSlotPill: React.FC<{ slot: BracketNodeSlot }> = ({ slot }) => {
  const accentEdgeClass =
    slot.tone === 'left'
      ? 'gm-bracket-plate--left'
      : slot.tone === 'right'
        ? 'gm-bracket-plate--right'
        : 'border-[#C0C0C0]/35';

  if (slot.state === 'mystery' || (!slot.competitor && !slot.fallbackName)) {
    return (
      <div
        className={`gm-bracket-plate ${accentEdgeClass} flex items-center justify-center h-8 px-2.5 text-xs font-mono text-[#C0C0C0]/55`}
        data-tone={slot.tone}
        data-state="mystery"
      >
        <span>?</span>
      </div>
    );
  }

  const label =
    slot.competitor?.competitorType === 'album'
      ? slot.competitor.title
      : slot.competitor?.artistName ?? slot.fallbackName ?? 'Contender';

  const stateClass =
    slot.state === 'just_won'
      ? 'border-[#228B22] bg-[#228B22]/22 text-[#F5F5F5] shadow-[0_0_14px_rgba(34,139,34,0.28)]'
      : slot.state === 'eliminated'
        ? 'opacity-45 line-through text-[#C0C0C0]'
        : 'text-[#F5F5F5]';

  return (
    <div
      className={`gm-bracket-plate ${accentEdgeClass} ${stateClass} flex items-center gap-2 min-h-[34px] px-2.5 py-1 text-xs font-medium`}
      data-tone={slot.tone}
      data-state={slot.state}
      title={slot.competitor ? `${slot.competitor.artistName} — ${slot.competitor.title}` : label}
    >
      {slot.competitor ? <MiniSlotCover competitor={slot.competitor} /> : null}
      <span className="truncate flex-1">{label}</span>
      {slot.competitor?.countryCode ? (
        <CountryFlagBadge code={slot.competitor.countryCode} size="sm" />
      ) : null}
    </div>
  );
};

const BracketMatchBox: React.FC<{ match: BracketNodeMatch }> = ({ match }) => (
  <div
    className={`rounded-lg p-1.5 space-y-1 border transition-colors ${
      match.isLive
        ? 'bg-[#1f1417]/95 border-[#8B0000] shadow-[0_0_18px_rgba(139,0,0,0.34)]'
        : 'bg-[#101013]/82 border-[#C0C0C0]/16'
    }`}
    data-half={match.half}
    data-live={match.isLive ? 'true' : 'false'}
  >
    <BracketSlotPill slot={match.slotA} />
    <BracketSlotPill slot={match.slotB} />
  </div>
);

interface SymmetricalTreeModel {
  bracketSize: number;
  leftColumns: Array<{ roundNumber: number; label: string; matches: BracketNodeMatch[] }>;
  rightColumns: Array<{ roundNumber: number; label: string; matches: BracketNodeMatch[] }>;
  finalMatch: BracketNodeMatch;
  championSlot: BracketNodeSlot;
}

function buildSymmetricalTree(
  session: BattleChampionshipSession,
  highlightWinnerId: string | null,
): SymmetricalTreeModel {
  const bracketSize = Math.max(8, nextPowerOfTwo(session.roster.length, session.config.bracketSize));
  const totalRounds = Math.max(3, Math.round(Math.log2(bracketSize)));
  const rosterById = new Map(session.roster.map((c) => [c.id, c]));

  const playedByRoundSlot = new Map<string, BattlePathMatchRecord>();
  for (const round of session.rounds) {
    for (const rec of round.matches) {
      playedByRoundSlot.set(`${rec.roundNumber}-${rec.slotIndex}`, rec);
    }
  }

  const currentMatch = !session.isComplete
    ? session.roundMatchups[session.currentMatchIndex] ?? null
    : null;

  const getWinnerFromRoundSlot = (
    roundNum: number,
    slotIdx: number,
  ): { competitor: BattleCompetitor | null; fallbackName?: string } => {
    const rec = playedByRoundSlot.get(`${roundNum}-${slotIdx}`);
    if (!rec) return { competitor: null };
    const comp = rosterById.get(rec.winnerId) ?? null;
    const fallbackName =
      rec.winnerId === rec.competitorAId ? rec.competitorAName : rec.competitorBName;
    return { competitor: comp, fallbackName };
  };

  const buildMatchNode = (
    roundNumber: number,
    slotIndex: number,
    halfSide: 'left' | 'right',
  ): BracketNodeMatch => {
    const tone = resolveSlotTone(halfSide, roundNumber, totalRounds);
    const rec = playedByRoundSlot.get(`${roundNumber}-${slotIndex}`);
    const isLive = Boolean(
      currentMatch &&
        currentMatch.roundNumber === roundNumber &&
        currentMatch.slotIndex === slotIndex,
    );

    if (rec) {
      const compA = rosterById.get(rec.competitorAId) ?? null;
      const compB = rosterById.get(rec.competitorBId) ?? null;
      const aWon = rec.winnerId === rec.competitorAId;
      const stateA: SlotVisualState = aWon
        ? rec.winnerId === highlightWinnerId
          ? 'just_won'
          : 'revealed'
        : 'eliminated';
      const stateB: SlotVisualState = !aWon
        ? rec.winnerId === highlightWinnerId
          ? 'just_won'
          : 'revealed'
        : 'eliminated';

      return {
        key: `r${roundNumber}-s${slotIndex}`,
        roundNumber,
        slotIndex,
        isLive: false,
        half: tone,
        slotA: { competitor: compA, fallbackName: rec.competitorAName, state: stateA, tone },
        slotB: { competitor: compB, fallbackName: rec.competitorBName, state: stateB, tone },
      };
    }

    if (roundNumber > 1) {
      const prevA = getWinnerFromRoundSlot(roundNumber - 1, slotIndex * 2);
      const prevB = getWinnerFromRoundSlot(roundNumber - 1, slotIndex * 2 + 1);
      const stateA: SlotVisualState = prevA.competitor
        ? prevA.competitor.id === highlightWinnerId
          ? 'just_won'
          : 'revealed'
        : 'mystery';
      const stateB: SlotVisualState = prevB.competitor
        ? prevB.competitor.id === highlightWinnerId
          ? 'just_won'
          : 'revealed'
        : 'mystery';

      return {
        key: `r${roundNumber}-s${slotIndex}`,
        roundNumber,
        slotIndex,
        isLive,
        half: tone,
        slotA: { competitor: prevA.competitor, fallbackName: prevA.fallbackName, state: stateA, tone },
        slotB: { competitor: prevB.competitor, fallbackName: prevB.fallbackName, state: stateB, tone },
      };
    }

    return {
      key: `r${roundNumber}-s${slotIndex}`,
      roundNumber,
      slotIndex,
      isLive,
      half: tone,
      slotA: { competitor: null, state: 'mystery', tone },
      slotB: { competitor: null, state: 'mystery', tone },
    };
  };

  const leftColumns: SymmetricalTreeModel['leftColumns'] = [];
  const rightColumns: SymmetricalTreeModel['rightColumns'] = [];

  for (let r = 1; r < totalRounds; r += 1) {
    const slotsInRound = Math.max(2, Math.floor(bracketSize / 2 ** r));
    const halfCount = Math.floor(slotsInRound / 2);
    const remaining = slotsInRound * 2;
    const label = resolveRoundShortTitle(remaining);

    const leftMatches: BracketNodeMatch[] = [];
    for (let s = 0; s < halfCount; s += 1) {
      leftMatches.push(buildMatchNode(r, s, 'left'));
    }
    leftColumns.push({ roundNumber: r, label, matches: leftMatches });

    const rightMatches: BracketNodeMatch[] = [];
    for (let s = halfCount; s < slotsInRound; s += 1) {
      rightMatches.push(buildMatchNode(r, s, 'right'));
    }
    rightColumns.push({ roundNumber: r, label, matches: rightMatches });
  }

  rightColumns.reverse();

  const finalMatch = buildMatchNode(totalRounds, 0, 'left');
  finalMatch.half = 'semi';
  finalMatch.slotA.tone = 'semi';
  finalMatch.slotB.tone = 'semi';

  const championSlot: BracketNodeSlot = session.champion
    ? {
        competitor: session.champion,
        fallbackName: session.champion.artistName,
        state: 'just_won',
        tone: 'semi',
      }
    : {
        competitor: null,
        state: 'mystery',
        tone: 'semi',
      };

  return { bracketSize, leftColumns, rightColumns, finalMatch, championSlot };
}

export const SymmetricalTournamentBracket: React.FC<SymmetricalTournamentBracketProps> = ({
  session,
  mode,
  advanceSummary,
  onContinue,
  onViewPath,
}) => {
  const highlightWinnerId =
    mode === 'advance' ? advanceSummary?.winner.id ?? null : null;

  const tree = useMemo(
    () => buildSymmetricalTree(session, highlightWinnerId),
    [session, highlightWinnerId],
  );

  useEffect(() => {
    if (mode !== 'advance' && mode !== 'draw') return;
    if (!onContinue) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement) {
        const tag = event.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      }
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        onContinue();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onContinue]);

  const winnerDisplayName = advanceSummary
    ? advanceSummary.winner.artistName.toUpperCase()
    : 'WINNER';

  const isCompactBracket = tree.bracketSize >= 32;
  const isMegaBracket = tree.bracketSize >= 64;
  const defaultFitZoom = tree.bracketSize >= 128 ? 0.68 : tree.bracketSize >= 64 ? 0.84 : 1;
  const [zoom, setZoom] = useState<number>(defaultFitZoom);

  useEffect(() => {
    setZoom(defaultFitZoom);
  }, [defaultFitZoom]);

  const handleZoomOut = (): void =>
    setZoom((prev) => Math.max(0.45, Math.round((prev - 0.15) * 100) / 100));
  const handleZoomIn = (): void =>
    setZoom((prev) => Math.min(1.35, Math.round((prev + 0.15) * 100) / 100));
  const handleZoomFit = (): void => setZoom(defaultFitZoom);

  const colMatchGapClass = tree.bracketSize >= 128 ? 'gap-1.5' : isCompactBracket ? 'gap-2' : 'gap-3';

  return (
    <section
      aria-label={mode === 'draw' ? 'Tournament Draw' : mode === 'advance' ? 'Bracket Progression' : 'Championship Path'}
      className="w-full max-w-[1440px] mx-auto px-1 sm:px-3 py-2 flex flex-col items-center gap-4"
    >
      {mode === 'advance' ? (
        <div className="w-full">
          <RoundProgressRibbon session={session} onViewPath={onViewPath ?? (() => {})} />
        </div>
      ) : null}

      {mode === 'draw' ? (
        <header className="text-center space-y-1.5 max-w-2xl">
          <div className="gm-eyebrow text-[11px] font-bold">
            MUSIC BATTLE · OFFICIAL BRACKET DRAW
          </div>
          <h2
            className={`gm-display-title px-2 ${
              isCompactBracket ? 'text-4xl sm:text-5xl' : 'text-4xl sm:text-6xl'
            }`}
          >
            THE DRAW IS DONE
          </h2>
          <p className="text-xs sm:text-sm text-[#C0C0C0]">
            {session.roster.length} contenders have been seeded. Meet them one duel at a time.
          </p>
        </header>
      ) : mode === 'advance' && advanceSummary ? (
        <header className="text-center space-y-1.5 max-w-3xl">
          <div className="gm-eyebrow text-[11px] font-bold">
            {advanceSummary.roundLabel.toUpperCase()} · {advanceSummary.playedInRound} OF{' '}
            {advanceSummary.totalInRound} DUELS PLAYED
          </div>
          <h2
            className={`gm-display-title px-2 ${
              isCompactBracket ? 'text-3xl sm:text-5xl' : 'text-4xl sm:text-5xl'
            }`}
          >
            {winnerDisplayName} GOES THROUGH
          </h2>
          <p className="gm-mono-stat text-xs text-[#C0C0C0]">
            {advanceSummary.isUpset ? 'UPSET BONUS' : 'ADVANCING'} · +
            {Math.round(advanceSummary.eloDelta)} ELO
          </p>
        </header>
      ) : null}

      {isMegaBracket ? (
        <div
          className="gm-glass-panel inline-flex items-center gap-1.5 px-3 py-1.5"
          role="toolbar"
          aria-label="Bracket zoom controls"
        >
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#C0C0C0] px-1">
            {tree.bracketSize}-Seed Tree
          </span>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out bracket"
            className="nl-mb-chrome-chip inline-flex items-center justify-center min-w-[36px] min-h-[36px] px-2 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="gm-mono-stat text-xs font-bold min-w-[46px] text-center text-[#F5F5F5]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in bracket"
            className="nl-mb-chrome-chip inline-flex items-center justify-center min-w-[36px] min-h-[36px] px-2 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomFit}
            aria-label="Fit bracket to screen"
            className="nl-mb-chrome-chip inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-mono font-bold cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      ) : null}

      <div
        className={`gm-bracket-stage w-full overflow-x-auto p-4 sm:p-6 ${
          isMegaBracket ? 'max-h-[68dvh] overflow-y-auto' : ''
        }`}
        data-bracket-size={String(tree.bracketSize)}
      >
        <div
          className="flex items-stretch justify-between gap-4 min-w-max"
          style={
            isMegaBracket
              ? {
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }
              : undefined
          }
        >
          {/* Left Half — Blood Red Crimson Edge */}
          {tree.leftColumns.map((col) => (
            <div key={`left-${col.roundNumber}`} className="w-[176px] shrink-0 flex flex-col gap-2">
              <div className="text-center font-mono text-[11px] font-bold tracking-[0.2em] uppercase text-[#C0C0C0] pb-1 border-b border-[#8B0000]/65">
                {col.label}
              </div>
              <div className={`flex-1 flex flex-col justify-around ${colMatchGapClass}`}>
                {col.matches.map((m) => (
                  <BracketMatchBox key={m.key} match={m} />
                ))}
              </div>
            </div>
          ))}

          {/* Center Championship Crest & Final */}
          <div className="w-[208px] shrink-0 flex flex-col items-center justify-center gap-4 px-2 border-x border-[#C0C0C0]/16">
            <div
              className="gm-trophy-crest w-16 h-16 flex items-center justify-center text-[#F5F5F5]"
              aria-hidden="true"
            >
              <Trophy className={isCompactBracket ? 'w-7 h-7' : 'w-8 h-8'} strokeWidth={1.7} />
            </div>

            <div className="w-full space-y-1.5">
              <div className="text-center gm-eyebrow text-[10px] font-bold">
                CHAMPION
              </div>
              <BracketSlotPill slot={tree.championSlot} />
            </div>

            <div className="w-full space-y-1.5 pt-1">
              <div className="gm-display-title text-center text-2xl sm:text-3xl">
                FINAL
              </div>
              <BracketMatchBox match={tree.finalMatch} />
            </div>
          </div>

          {/* Right Half — Deep Purple Plum Edge */}
          {tree.rightColumns.map((col) => (
            <div key={`right-${col.roundNumber}`} className="w-[176px] shrink-0 flex flex-col gap-2">
              <div className="text-center font-mono text-[11px] font-bold tracking-[0.2em] uppercase text-[#C0C0C0] pb-1 border-b border-[#480048]/85">
                {col.label}
              </div>
              <div className={`flex-1 flex flex-col justify-around ${colMatchGapClass}`}>
                {col.matches.map((m) => (
                  <BracketMatchBox key={m.key} match={m} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {(mode === 'draw' || mode === 'advance') && onContinue ? (
        <div className="sticky bottom-3 z-20 pt-1 flex justify-center">
          <button
            type="button"
            onClick={onContinue}
            className="gm-cta-crimson min-h-[48px] px-7 py-3 inline-flex items-center justify-center gap-2.5 text-sm font-mono font-bold tracking-[0.18em] uppercase cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span>{mode === 'draw' ? 'LET THE BATTLE BEGIN' : 'NEXT DUEL'}</span>
          </button>
        </div>
      ) : null}
    </section>
  );
};
