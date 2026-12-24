import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Move, Play, Trophy, ZoomIn, ZoomOut } from 'lucide-react';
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

const BracketSlotPill: React.FC<{ slot: BracketNodeSlot }> = ({ slot }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const competitor = slot.competitor;
  const isArtist = competitor?.competitorType === 'artist';
  const artworkUrl = competitor
    ? isArtist
      ? competitor.artistPortraitUrl || competitor.coverUrl
      : competitor.coverUrl
    : null;

  useEffect(() => {
    setImgFailed(false);
  }, [artworkUrl]);

  const accentEdgeClass =
    slot.tone === 'left'
      ? 'gm-bracket-plate--left'
      : slot.tone === 'right'
        ? 'gm-bracket-plate--right'
        : 'border-[#C0C0C0]/35';

  if (slot.state === 'mystery' || (!competitor && !slot.fallbackName)) {
    return (
      <div
        className={`gm-bracket-plate ${accentEdgeClass} flex items-center justify-center h-9 px-2.5 text-xs font-mono text-[#C0C0C0]/55`}
        data-tone={slot.tone}
        data-state="mystery"
      >
        <span>?</span>
      </div>
    );
  }

  const label =
    competitor?.competitorType === 'album'
      ? competitor.title
      : competitor?.artistName ?? slot.fallbackName ?? 'Contender';

  const isEliminated = slot.state === 'eliminated';
  const isJustWon = slot.state === 'just_won';

  const stateClass = isJustWon
    ? 'border-[#228B22] ring-1 ring-[#E8C15A]/55 shadow-[0_0_16px_rgba(34,139,34,0.38)]'
    : isEliminated
      ? 'opacity-55 border-[#C0C0C0]/15'
      : 'border-[#D4AF37]/30';

  return (
    <div
      className={`gm-bracket-plate relative overflow-hidden ${accentEdgeClass} ${stateClass} flex items-center justify-between gap-2 min-h-[42px] min-w-0 px-2.5 py-1.5 text-xs font-semibold`}
      data-tone={slot.tone}
      data-state={slot.state}
      title={competitor ? `${competitor.artistName} — ${competitor.title}` : label}
    >
      {/* Full-bleed contender artwork filling the entire bracket slot */}
      {artworkUrl && !imgFailed ? (
        <img
          src={artworkUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`pointer-events-none absolute inset-0 w-full h-full object-cover ${
            isArtist ? 'object-[50%_22%]' : 'object-center'
          } ${isEliminated ? 'grayscale brightness-50' : 'brightness-[0.82]'}`}
        />
      ) : null}

      {/* Cinematic legibility scrim so text stays crystal-clear over any artwork */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isJustWon
            ? 'bg-gradient-to-r from-[#08150b]/88 via-[#0c1c10]/65 to-[#0b100d]/45'
            : 'bg-gradient-to-r from-[#09090d]/90 via-[#09090d]/62 to-[#09090d]/35'
        }`}
      />

      {/* Overlaid Name & Flag */}
      <span
        className={`relative z-10 truncate flex-1 min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
          isEliminated ? 'line-through text-[#C0C0C0]/80' : 'text-[#FFFDF5]'
        }`}
      >
        {label}
      </span>
      {competitor?.countryCode ? (
        <span className="relative z-10 shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
          <CountryFlagBadge code={competitor.countryCode} size="sm" />
        </span>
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

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const treeContentRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, originX: 0, originY: 0 });

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [cinematicTransition, setCinematicTransition] = useState(false);
  const [autoAdvanceActive, setAutoAdvanceActive] = useState(false);
  const manualOverrideRef = useRef(false);
  const cinematicActiveRef = useRef(false);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  const cancelAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    cinematicActiveRef.current = false;
    setAutoAdvanceActive(false);
  }, []);

  const computeAndApplyFit = useCallback(() => {
    const vp = viewportRef.current;
    const content = treeContentRef.current;
    if (!vp || !content) return;

    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    const treeW = content.scrollWidth;
    const treeH = content.scrollHeight;
    if (vpW <= 0 || vpH <= 0 || treeW <= 0 || treeH <= 0) return;

    const padX = 24;
    const padY = 24;
    const fitScale = Math.max(
      0.16,
      Math.min((vpW - padX) / treeW, (vpH - padY) / treeH, 1),
    );
    const roundedScale = Math.round(fitScale * 1000) / 1000;
    const centeredX = Math.round((vpW - treeW * roundedScale) / 2);
    const centeredY = Math.max(12, Math.round((vpH - treeH * roundedScale) / 2));

    setZoom(roundedScale);
    setPan({ x: centeredX, y: centeredY });
  }, []);

  useEffect(() => {
    manualOverrideRef.current = false;
    cinematicActiveRef.current = false;
    setCinematicTransition(false);

    if (mode === 'advance' && onContinueRef.current) {
      const targetScale = 1.48;
      let innerRaf = 0;

      const rafId = window.requestAnimationFrame(() => {
        computeAndApplyFit();

        innerRaf = window.requestAnimationFrame(() => {
          const vp = viewportRef.current;
          const content = treeContentRef.current;
          if (!vp || !content || manualOverrideRef.current) return;

          const winnerNode = content.querySelector<HTMLElement>('[data-state="just_won"]');
          if (!winnerNode) return;

          let cx = winnerNode.offsetWidth / 2;
          let cy = winnerNode.offsetHeight / 2;
          let cur: HTMLElement | null = winnerNode;
          while (cur && cur !== content) {
            cx += cur.offsetLeft;
            cy += cur.offsetTop;
            cur = cur.offsetParent as HTMLElement | null;
          }

          const vpW = vp.clientWidth;
          const vpH = vp.clientHeight;
          if (vpW <= 0 || vpH <= 0) return;

          const targetX = Math.round(vpW / 2 - cx * targetScale);
          const targetY = Math.round(vpH / 2 - cy * targetScale);

          cinematicActiveRef.current = true;
          setCinematicTransition(true);
          setZoom(targetScale);
          setPan({ x: targetX, y: targetY });
        });
      });

      setAutoAdvanceActive(true);
      autoAdvanceTimerRef.current = setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        if (!manualOverrideRef.current) {
          onContinueRef.current?.();
        }
      }, 2100);

      return () => {
        window.cancelAnimationFrame(rafId);
        if (innerRaf) window.cancelAnimationFrame(innerRaf);
        if (autoAdvanceTimerRef.current) {
          clearTimeout(autoAdvanceTimerRef.current);
          autoAdvanceTimerRef.current = null;
        }
        setAutoAdvanceActive(false);
      };
    }

    setAutoAdvanceActive(false);
    const rafId = window.requestAnimationFrame(() => {
      computeAndApplyFit();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [tree.bracketSize, mode, advanceSummary?.matchId, computeAndApplyFit]);

  useEffect(() => {
    const vp = viewportRef.current;
    const content = treeContentRef.current;
    if (!vp || !content || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      if (!manualOverrideRef.current && !cinematicActiveRef.current) {
        computeAndApplyFit();
      }
    });
    ro.observe(vp);
    ro.observe(content);
    return () => ro.disconnect();
  }, [computeAndApplyFit]);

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

  const handleZoomOut = (): void => {
    manualOverrideRef.current = true;
    cancelAutoAdvance();
    setCinematicTransition(false);
    setZoom((prev) => Math.max(0.16, Math.round((prev - 0.14) * 100) / 100));
  };

  const handleZoomIn = (): void => {
    manualOverrideRef.current = true;
    cancelAutoAdvance();
    setCinematicTransition(false);
    setZoom((prev) => Math.min(1.5, Math.round((prev + 0.14) * 100) / 100));
  };

  const handleZoomFit = (): void => {
    manualOverrideRef.current = false;
    cancelAutoAdvance();
    setCinematicTransition(false);
    computeAndApplyFit();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    manualOverrideRef.current = true;
    cancelAutoAdvance();
    setCinematicTransition(false);
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    setIsDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture errors in synthetic test environments
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setPan({ x: drag.originX + dx, y: drag.originY + dy });
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>): void => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const winnerDisplayName = advanceSummary
    ? advanceSummary.winner.artistName.toUpperCase()
    : 'WINNER';

  const isCompactBracket = tree.bracketSize >= 32;
  const colMatchGapClass = tree.bracketSize >= 128 ? 'gap-1.5' : isCompactBracket ? 'gap-2' : 'gap-3';

  return (
    <section
      aria-label={mode === 'draw' ? 'Tournament Draw' : mode === 'advance' ? 'Bracket Progression' : 'Championship Path'}
      className="w-full max-w-none px-0.5 sm:px-2 py-1 flex flex-col items-center gap-3"
    >
      {mode === 'advance' ? (
        <div className="w-full">
          <RoundProgressRibbon session={session} onViewPath={onViewPath ?? (() => {})} />
        </div>
      ) : null}

      {/* Header + Compact Floating Zoom Toolbar Row */}
      <div className="w-full flex flex-col lg:flex-row items-center justify-between gap-2.5 px-1">
        <div className="hidden lg:block w-[220px]" aria-hidden="true" />

        {mode === 'draw' ? (
          <header className="text-center space-y-1 max-w-2xl">
            <div className="gm-eyebrow text-[11px] font-bold">
              MUSIC BATTLE · OFFICIAL BRACKET DRAW
            </div>
            <h2
              className={`gm-display-title px-2 ${
                isCompactBracket ? 'text-3xl sm:text-5xl' : 'text-4xl sm:text-5xl'
              }`}
            >
              THE DRAW IS DONE
            </h2>
            <p className="text-xs sm:text-sm text-[#C0C0C0]">
              {session.roster.length} contenders have been seeded. Meet them one duel at a time.
            </p>
          </header>
        ) : mode === 'advance' && advanceSummary ? (
          <header className="text-center space-y-1 max-w-3xl">
            <div className="gm-eyebrow text-[11px] font-bold">
              {advanceSummary.roundLabel.toUpperCase()} · {advanceSummary.playedInRound} OF{' '}
              {advanceSummary.totalInRound} DUELS PLAYED
            </div>
            <h2
              className={`gm-display-title px-2 ${
                isCompactBracket ? 'text-3xl sm:text-5xl' : 'text-3xl sm:text-5xl'
              }`}
            >
              {winnerDisplayName} GOES THROUGH
            </h2>
            <p className="gm-mono-stat text-xs text-[#C0C0C0]">
              {advanceSummary.isUpset ? 'UPSET BONUS' : 'ADVANCING'} · +
              {Math.round(advanceSummary.eloDelta)} ELO
            </p>
          </header>
        ) : (
          <div className="text-center font-mono text-xs text-[#C0C0C0]">
            {tree.bracketSize}-Seed Knockout Tree · Drag to pan
          </div>
        )}

        <div
          className="gm-glass-panel inline-flex items-center gap-1.5 px-2.5 py-1 shrink-0"
          role="toolbar"
          aria-label="Bracket zoom controls"
        >
          <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#C0C0C0] px-1">
            <Move className="w-3 h-3" aria-hidden="true" />
            <span>{tree.bracketSize}</span>
          </span>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out bracket"
            className="nl-mb-chrome-chip inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] px-2 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="gm-mono-stat text-xs font-bold min-w-[44px] text-center text-[#F5F5F5]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in bracket"
            className="nl-mb-chrome-chip inline-flex items-center justify-center min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] px-2 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomFit}
            aria-label="Fit bracket to screen"
            className="nl-mb-chrome-chip inline-flex items-center gap-1 min-h-[44px] md:min-h-[34px] px-2.5 text-xs font-mono font-bold cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Full-Viewport Edge-to-Edge Interactive Bracket Canvas */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`gm-bracket-stage relative w-full h-[calc(100dvh-214px)] min-h-[420px] overflow-hidden select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        data-bracket-size={String(tree.bracketSize)}
        data-bracket-mode={mode}
      >
        <div
          ref={treeContentRef}
          className="relative inline-flex items-stretch justify-between gap-4 p-4 min-w-max"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'top left',
            willChange: isDragging || cinematicTransition ? 'transform' : 'auto',
            transition:
              cinematicTransition && !isDragging
                ? 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1)'
                : undefined,
          }}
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

        {(mode === 'draw' || mode === 'advance') && onContinue ? (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] md:bottom-4 z-20 flex justify-center px-3"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                cancelAutoAdvance();
                onContinue();
              }}
              className="pointer-events-auto relative overflow-hidden gm-cta-crimson min-h-[48px] px-7 py-3 inline-flex items-center justify-center gap-2.5 text-sm font-mono font-bold tracking-[0.18em] uppercase cursor-pointer shadow-[0_14px_38px_rgba(0,0,0,0.72)]"
            >
              <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span>{mode === 'draw' ? 'LET THE BATTLE BEGIN' : 'NEXT DUEL'}</span>
              {mode === 'advance' && autoAdvanceActive ? (
                <span
                  key={`auto-bar-${advanceSummary?.matchId ?? 'next'}`}
                  aria-hidden="true"
                  className="gm-auto-advance-bar"
                />
              ) : null}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
};
