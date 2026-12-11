import React, { Suspense, useEffect, useState } from 'react';
import { RotateCcw, Sparkles, Swords } from 'lucide-react';
import { NlStagLoader } from '../../../../components/common/NlStagLoader';
import type { BattleSide, DualDeckSnapshot } from '../../audio/DualBattleAudioDeck';
import { getBattleGenreById } from '../../data/battleGenres';
import type { BattleArenaStatus, BattleVoteFeedback } from '../../hooks/useMusicBattleArena';
import type { RoundReadinessStatus } from '../../preload/RoundLookaheadPipeline';
import type { BattleArtistProfile } from '../../services/battleApiClient';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
  BattleMatchup,
} from '../../types/battleTypes';
import {
  BattleContenderCard,
  type FighterSpotlightState,
} from './BattleContenderCard';
import {
  BattleAudioDeckBar,
  BattleVsCore,
  RoundProgressRibbon,
} from './BattleStageChrome';

const LazyChampionArtistShowcaseCard = React.lazy(
  () => import('../champion/ChampionArtistShowcaseCard'),
);

export interface BattleArenaStageProps {
  status: BattleArenaStatus;
  errorMessage: string | null;
  session: BattleChampionshipSession | null;
  currentMatchup: BattleMatchup | null;
  readiness: RoundReadinessStatus;
  deck: DualDeckSnapshot;
  lastVoteFeedback: BattleVoteFeedback | null;
  onToggleSide: (side: BattleSide) => void;
  onPauseAudio: () => void;
  onVoteWinner: (winnerId: string) => void;
  onRestart: () => void;
  onViewPath: () => void;
  onBroadenFilters: () => void;
  onPinToRoom?: (champion: BattleCompetitor, session: BattleChampionshipSession) => void;
  onSaveToProfile?: (champion: BattleCompetitor, session: BattleChampionshipSession) => void;
  isChampionSavedToProfile?: boolean;
  championArtistProfile?: BattleArtistProfile | null;
  eraExpandedNotice?: string | null;
  fullPreviewEnabled?: boolean;
  onToggleFullPreview?: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function useArenaKeyboardShortcuts(
  enabled: boolean,
  currentMatchup: BattleMatchup | null,
  deck: DualDeckSnapshot,
  onToggleSide: (side: BattleSide) => void,
  onPauseAudio: () => void,
  onVoteWinner: (winnerId: string) => void,
): void {
  useEffect(() => {
    if (!enabled || !currentMatchup) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      const key = event.key.toLowerCase();
      if (key === 'a') {
        event.preventDefault();
        onToggleSide('A');
      } else if (key === 'b') {
        event.preventDefault();
        onToggleSide('B');
      } else if (event.code === 'Space') {
        event.preventDefault();
        if (deck.isPlaying) onPauseAudio();
        else onToggleSide(deck.activeSide ?? 'A');
      } else if (key === '1' && deck.gateStatus.valid) {
        event.preventDefault();
        onVoteWinner(currentMatchup.competitorA.id);
      } else if (key === '2' && deck.gateStatus.valid) {
        event.preventDefault();
        onVoteWinner(currentMatchup.competitorB.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    currentMatchup,
    deck.isPlaying,
    deck.activeSide,
    deck.gateStatus.valid,
    onToggleSide,
    onPauseAudio,
    onVoteWinner,
  ]);
}

const ArenaUnavailableState: React.FC<{
  errorMessage: string | null;
  onRestart: () => void;
  onBroadenFilters: () => void;
}> = ({ errorMessage, onRestart, onBroadenFilters }) => (
  <section aria-label="Arena unavailable" className="max-w-lg mx-auto px-4 py-14">
    <div className="nl-mb-card text-center items-center gap-4 py-8">
      <Swords className="w-9 h-9 text-amber-400" aria-hidden="true" />
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold text-white">Roster Unavailable</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          {errorMessage ?? 'Could not fetch enough playable tracks for this arena configuration.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
        <button
          type="button"
          onClick={onBroadenFilters}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition-colors cursor-pointer"
        >
          <span>Broaden to Global</span>
        </button>
      </div>
    </div>
  </section>
);

export const BattleArenaStage: React.FC<BattleArenaStageProps> = ({
  status,
  errorMessage,
  session,
  currentMatchup,
  readiness,
  deck,
  lastVoteFeedback,
  onToggleSide,
  onPauseAudio,
  onVoteWinner,
  onRestart,
  onViewPath,
  onBroadenFilters,
  onPinToRoom,
  onSaveToProfile,
  isChampionSavedToProfile = false,
  championArtistProfile = null,
  eraExpandedNotice = null,
  fullPreviewEnabled: controlledFullPreview,
  onToggleFullPreview: controlledToggleFullPreview,
}) => {
  const [showVerdictFlash, setShowVerdictFlash] = useState(false);
  const [localFullPreview, setLocalFullPreview] = useState(false);
  const fullPreviewEnabled = controlledFullPreview ?? localFullPreview;
  const handleToggleFullPreview =
    controlledToggleFullPreview ?? (() => setLocalFullPreview((prev) => !prev));

  useEffect(() => {
    if (!lastVoteFeedback) return;
    setShowVerdictFlash(true);
    const timer = setTimeout(() => setShowVerdictFlash(false), 420);
    return () => clearTimeout(timer);
  }, [lastVoteFeedback]);

  useArenaKeyboardShortcuts(
    status === 'ready',
    currentMatchup,
    deck,
    onToggleSide,
    onPauseAudio,
    onVoteWinner,
  );

  if (status === 'loading') {
    return (
      <section aria-label="Loading arena" className="max-w-5xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-4">
        <NlStagLoader variant="compact" label="Loading Global Arena..." />
      </section>
    );
  }

  if (status === 'error' || !session) {
    return (
      <ArenaUnavailableState
        errorMessage={errorMessage}
        onRestart={onRestart}
        onBroadenFilters={onBroadenFilters}
      />
    );
  }

  if (session.isComplete && session.champion) {
    const genreLabel = getBattleGenreById(session.config.genreId).labelEn;
    return (
      <Suspense
        fallback={
          <div className="py-16 flex justify-center">
            <NlStagLoader variant="compact" label="Preparing Champion Showcase..." />
          </div>
        }
      >
        <LazyChampionArtistShowcaseCard
          session={session}
          champion={session.champion}
          genreLabel={genreLabel}
          onRestart={onRestart}
          onViewPath={onViewPath}
          onPinToRoom={onPinToRoom}
          onSaveToProfile={onSaveToProfile}
          isSavedToProfile={isChampionSavedToProfile}
          artistProfile={championArtistProfile}
        />
      </Suspense>
    );
  }

  if (!currentMatchup) return null;

  const totalRoundMatches = Math.max(1, session.roundMatchups.length);
  const currentMatchNumber = Math.min(totalRoundMatches, session.currentMatchIndex + 1);
  const lowerLabel = currentMatchup.roundLabel.toLowerCase();
  const isFinalRound =
    lowerLabel.includes('final') && !lowerLabel.includes('semi') && !lowerLabel.includes('quarter');

  const stateA: FighterSpotlightState = deck.isPlaying
    ? deck.activeSide === 'A'
      ? 'playing'
      : 'waiting'
    : 'idle';
  const stateB: FighterSpotlightState = deck.isPlaying
    ? deck.activeSide === 'B'
      ? 'playing'
      : 'waiting'
    : 'idle';

  return (
    <section
      aria-label="Active Music Duel"
      className="mb-duel-wrap max-w-[1080px] mx-auto w-full flex flex-col items-center gap-3.5"
      data-final={isFinalRound ? 'true' : 'false'}
    >
      {showVerdictFlash ? <div className="mb-flash" aria-hidden="true" /> : null}
      <RoundProgressRibbon session={session} onViewPath={onViewPath} />

      <div className="mb-duel-banner">
        <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
          <span className="font-bold text-white tracking-wide">{currentMatchup.roundLabel}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-300">
            Match {currentMatchNumber} / {totalRoundMatches}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-amber-300">
            {session.config.durationTierSec}s Gate
          </span>
          {session.config.blindMode ? (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-cyan-300 font-semibold">Blind Audio</span>
            </>
          ) : null}
        </div>

        {lastVoteFeedback ? (
          <div role="status" className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-amber-200">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>
              {lastVoteFeedback.isUpset ? 'Upset Bonus' : 'Vote Locked'} · +{Math.round(lastVoteFeedback.eloDelta)} ELO
            </span>
          </div>
        ) : eraExpandedNotice ? (
          <span role="status" className="text-[11px] font-medium text-amber-300/90">
            {eraExpandedNotice}
          </span>
        ) : null}
      </div>

      <div className="mb-arena w-full">
        <BattleContenderCard
          side="A"
          competitor={currentMatchup.competitorA}
          isActive={deck.activeSide === 'A'}
          isPlaying={deck.activeSide === 'A' && deck.isPlaying}
          isBuffering={deck.activeSide === 'A' && deck.isBuffering}
          hasError={deck.errorSide === 'A'}
          warmStatus={readiness.audioA}
          listenMs={deck.listenAMs}
          progressPct={deck.progressA}
          durationTierSec={session.config.durationTierSec}
          gateStatus={deck.gateStatus}
          blindMode={session.config.blindMode}
          spotlightState={stateA}
          onTogglePlay={() => onToggleSide('A')}
          onVote={() => onVoteWinner(currentMatchup.competitorA.id)}
        />

        <BattleVsCore deck={deck} durationTierSec={session.config.durationTierSec} />

        <BattleContenderCard
          side="B"
          competitor={currentMatchup.competitorB}
          isActive={deck.activeSide === 'B'}
          isPlaying={deck.activeSide === 'B' && deck.isPlaying}
          isBuffering={deck.activeSide === 'B' && deck.isBuffering}
          hasError={deck.errorSide === 'B'}
          warmStatus={readiness.audioB}
          listenMs={deck.listenBMs}
          progressPct={deck.progressB}
          durationTierSec={session.config.durationTierSec}
          gateStatus={deck.gateStatus}
          blindMode={session.config.blindMode}
          spotlightState={stateB}
          onTogglePlay={() => onToggleSide('B')}
          onVote={() => onVoteWinner(currentMatchup.competitorB.id)}
        />
      </div>

      <BattleAudioDeckBar
        deck={deck}
        fullPreviewEnabled={fullPreviewEnabled}
        onToggleFullPreview={handleToggleFullPreview}
        onToggleSide={onToggleSide}
        onPauseAudio={onPauseAudio}
      />
    </section>
  );
};
