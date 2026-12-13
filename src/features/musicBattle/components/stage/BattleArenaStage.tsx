import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CalendarRange, Globe, Layers, RotateCcw, SkipForward, Swords } from 'lucide-react';
import { NlStagLoader } from '../../../../components/common/NlStagLoader';
import type { BattleSide, DualDeckSnapshot } from '../../audio/DualBattleAudioDeck';
import { getBattleGenreById } from '../../data/battleGenres';
import type {
  BattleAdvanceSummary,
  BattleArenaStatus,
  BattleStageFlow,
  BattleVoteFeedback,
  VoteWinnerOptions,
} from '../../hooks/useMusicBattleArena';
import type { RoundReadinessStatus } from '../../preload/RoundLookaheadPipeline';
import type { BattleArtistProfile } from '../../services/battleApiClient';
import type { InsufficientVerifiedPoolInfo } from '../../services/battleCatalogTypes';
import type { AtlasManifest } from '../../services/musicAtlasClient';
import type {
  BattleBackupSource,
  BattleChampionshipSession,
  BattleCompetitor,
  BattleCountryEntry,
  BattleMatchup,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { SymmetricalTournamentBracket } from '../path/SymmetricalTournamentBracket';
import {
  BattleContenderCard,
  type FighterSpotlightState,
} from './BattleContenderCard';
import { BattleIntroSplash } from './BattleIntroSplash';
import { BattleRoundSplash } from './BattleRoundSplash';
import {
  BattleAudioDeckBar,
  BattleVsCore,
  RoundProgressRibbon,
} from './BattleStageChrome';
import { HardwareRivetCorners } from '../chrome/Y2kChromeMotifs';

const LazyChampionArtistShowcaseCard = React.lazy(
  () => import('../champion/ChampionArtistShowcaseCard'),
);

export type DuelRevealPhase = 'red' | 'blue' | 'vote';

export interface BattleArenaStageProps {
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  status: BattleArenaStatus;
  errorMessage: string | null;
  session: BattleChampionshipSession | null;
  currentMatchup: BattleMatchup | null;
  readiness: RoundReadinessStatus;
  deck: DualDeckSnapshot;
  stageFlow: BattleStageFlow;
  lastVoteFeedback: BattleVoteFeedback | null;
  lastAdvanceSummary: BattleAdvanceSummary | null;
  atlasManifest?: AtlasManifest | null;
  insufficientPool?: InsufficientVerifiedPoolInfo | null;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onEnterArenaFromIntro: () => void;
  onBeginTournamentFromDraw: () => void;
  onCompleteRoundSplash: () => void;
  onAdvanceToNextDuel: () => void;
  onPlaySide: (side: BattleSide) => void;
  onToggleSide: (side: BattleSide) => void;
  onPauseAudio: () => void;
  onSelectAuditionTrack?: (side: BattleSide, source: BattleBackupSource) => Promise<void> | void;
  onVoteWinner: (winnerId: string, options?: VoteWinnerOptions) => void;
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
  voteUnlocked: boolean,
  bypassGate: boolean,
  onRevealBlue: () => void,
  onToggleSide: (side: BattleSide) => void,
  onPauseAudio: () => void,
  onVoteWinner: (winnerId: string, options?: VoteWinnerOptions) => void,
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
        onRevealBlue();
        onToggleSide('B');
      } else if (event.code === 'Space') {
        event.preventDefault();
        if (deck.isPlaying) onPauseAudio();
        else onToggleSide(deck.activeSide ?? 'A');
      } else if (key === '1' && voteUnlocked) {
        event.preventDefault();
        onVoteWinner(currentMatchup.competitorA.id, { bypassGate });
      } else if (key === '2' && voteUnlocked) {
        event.preventDefault();
        onVoteWinner(currentMatchup.competitorB.id, { bypassGate });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    currentMatchup,
    deck.isPlaying,
    deck.activeSide,
    voteUnlocked,
    bypassGate,
    onRevealBlue,
    onToggleSide,
    onPauseAudio,
    onVoteWinner,
  ]);
}

const ArenaUnavailableState: React.FC<{
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  errorMessage: string | null;
  insufficientPool: InsufficientVerifiedPoolInfo | null;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onRestart: () => void;
  onBroadenFilters: () => void;
}> = ({
  countries,
  config,
  errorMessage,
  insufficientPool,
  onUpdateConfig,
  onRestart,
  onBroadenFilters,
}) => {
  const countryLabel =
    countries.find((c) => c.code === config.countryCode)?.nameEn ?? config.countryCode;
  const showWidenEra = Boolean(insufficientPool?.hasYearFilter || config.yearFilter);
  const showAllGenres = config.countryCode !== 'ALL' && config.genreId !== 'all';

  return (
    <section aria-label="Arena unavailable" className="max-w-xl mx-auto px-4 py-14">
      <div className="mb-glass rounded-3xl text-center flex flex-col items-center gap-4 p-7 sm:p-8 border border-[#9cb0c5]">
        <Swords className="w-9 h-9 text-[#b8295b]" aria-hidden="true" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-display font-bold text-[#162736]">
            Verified Roster Unavailable
          </h2>
          <p className="text-sm text-[#466178] leading-relaxed">
            {errorMessage ?? 'Could not fetch enough verified contenders for this arena configuration.'}
          </p>
          {insufficientPool ? (
            <p className="text-xs font-mono text-[#466178]">
              Found {insufficientPool.foundCount} of {insufficientPool.requiredCount} required — foreign storefront tracks are never mixed in.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {showWidenEra ? (
            <button
              type="button"
              onClick={() => onUpdateConfig({ eraPreset: 'all', yearFilter: null })}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-full bg-[#20627a] text-white font-bold text-xs hover:bg-[#174c60] transition-colors cursor-pointer"
            >
              <CalendarRange className="w-4 h-4" aria-hidden="true" />
              <span>Widen Era</span>
            </button>
          ) : null}
          {showAllGenres ? (
            <button
              type="button"
              onClick={() => onUpdateConfig({ genreId: 'all' })}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-full bg-[#20627a] text-white font-bold text-xs hover:bg-[#174c60] transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>All Genres in {countryLabel}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onRestart}
            className="mb-topbar-pill inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-full font-semibold text-xs transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={onBroadenFilters}
            className="mb-topbar-pill inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-full font-semibold text-xs transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4 text-[#20627a]" aria-hidden="true" />
            <span>Switch to Global Arena</span>
          </button>
        </div>
      </div>
    </section>
  );
};

export const BattleArenaStage: React.FC<BattleArenaStageProps> = ({
  countries,
  config,
  status,
  errorMessage,
  session,
  currentMatchup,
  readiness,
  deck,
  stageFlow,
  lastVoteFeedback,
  lastAdvanceSummary,
  atlasManifest = null,
  insufficientPool = null,
  onUpdateConfig,
  onEnterArenaFromIntro,
  onBeginTournamentFromDraw,
  onCompleteRoundSplash,
  onAdvanceToNextDuel,
  onPlaySide,
  onToggleSide,
  onPauseAudio,
  onSelectAuditionTrack,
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
  const [revealPhase, setRevealPhase] = useState<DuelRevealPhase>('red');
  const [voteUnlockedBySkip, setVoteUnlockedBySkip] = useState(false);
  const lastAutoPlayedMatchRef = useRef<string>('');
  const autoRevealedBlueMatchRef = useRef<string>('');

  const fullPreviewEnabled = controlledFullPreview ?? localFullPreview;
  const handleToggleFullPreview =
    controlledToggleFullPreview ?? (() => setLocalFullPreview((prev) => !prev));

  useEffect(() => {
    if (!lastVoteFeedback) return;
    setShowVerdictFlash(true);
    const timer = setTimeout(() => setShowVerdictFlash(false), 420);
    return () => clearTimeout(timer);
  }, [lastVoteFeedback]);

  // Reset sequential reveal and auto-play Red Corner strictly once when entering a duel matchup
  const activeMatchId = stageFlow === 'duel' ? currentMatchup?.matchId ?? '' : '';
  useEffect(() => {
    if (!activeMatchId) {
      lastAutoPlayedMatchRef.current = '';
      autoRevealedBlueMatchRef.current = '';
      return;
    }
    if (lastAutoPlayedMatchRef.current === activeMatchId) return;
    lastAutoPlayedMatchRef.current = activeMatchId;
    autoRevealedBlueMatchRef.current = '';
    setRevealPhase('red');
    setVoteUnlockedBySkip(false);
    onPlaySide('A');
  }, [activeMatchId, onPlaySide]);

  // Auto-advance Red -> Blue when Red Corner reaches gate duration
  useEffect(() => {
    if (stageFlow !== 'duel' || !currentMatchup) return;
    if (
      revealPhase === 'red' &&
      deck.gateStatus.requiredMs > 0 &&
      deck.listenAMs >= deck.gateStatus.requiredMs &&
      autoRevealedBlueMatchRef.current !== currentMatchup.matchId
    ) {
      autoRevealedBlueMatchRef.current = currentMatchup.matchId;
      setRevealPhase('blue');
      onPlaySide('B');
    }
  }, [stageFlow, currentMatchup, revealPhase, deck.listenAMs, deck.gateStatus.requiredMs, onPlaySide]);

  // Auto-advance Blue -> Vote when listen gate is met
  useEffect(() => {
    if (stageFlow !== 'duel') return;
    if (revealPhase === 'blue' && deck.gateStatus.valid) {
      setRevealPhase('vote');
    }
  }, [stageFlow, revealPhase, deck.gateStatus.valid]);

  const handleRevealBlue = useCallback(() => {
    if (currentMatchup) {
      autoRevealedBlueMatchRef.current = currentMatchup.matchId;
    }
    setRevealPhase((prev) => (prev === 'red' ? 'blue' : prev));
    onPlaySide('B');
  }, [currentMatchup, onPlaySide]);

  const handleSkipToVote = useCallback(() => {
    if (currentMatchup) {
      autoRevealedBlueMatchRef.current = currentMatchup.matchId;
    }
    setRevealPhase('vote');
    setVoteUnlockedBySkip(true);
  }, [currentMatchup]);

  const voteUnlocked = deck.gateStatus.valid || voteUnlockedBySkip;

  useArenaKeyboardShortcuts(
    status === 'ready' && stageFlow === 'duel',
    currentMatchup,
    deck,
    voteUnlocked,
    voteUnlockedBySkip,
    handleRevealBlue,
    onToggleSide,
    onPauseAudio,
    onVoteWinner,
  );

  // Stage 1 — Hero Intro Splash
  if (stageFlow === 'intro') {
    return (
      <BattleIntroSplash
        countries={countries}
        config={config}
        status={status}
        errorMessage={errorMessage}
        eraExpandedNotice={eraExpandedNotice}
        session={session}
        atlasManifest={atlasManifest}
        insufficientPool={insufficientPool}
        onUpdateConfig={onUpdateConfig}
        onEnterArena={onEnterArenaFromIntro}
        onRestart={onRestart}
        onBroadenFilters={onBroadenFilters}
      />
    );
  }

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
        countries={countries}
        config={config}
        errorMessage={errorMessage}
        insufficientPool={insufficientPool}
        onUpdateConfig={onUpdateConfig}
        onRestart={onRestart}
        onBroadenFilters={onBroadenFilters}
      />
    );
  }

  // Stage 5 — Champion Crown Screen
  if (stageFlow === 'champion' || (session.isComplete && session.champion)) {
    if (!session.champion) return null;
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

  // Stage 2A — Bracket Draw ("THE DRAW IS DONE")
  if (stageFlow === 'bracket_draw') {
    return (
      <SymmetricalTournamentBracket
        session={session}
        mode="draw"
        onContinue={onBeginTournamentFromDraw}
        onViewPath={onViewPath}
      />
    );
  }

  // Stage 2B — Bracket Advance ("{WINNER} GOES THROUGH")
  if (stageFlow === 'bracket_advance') {
    return (
      <SymmetricalTournamentBracket
        session={session}
        mode="advance"
        advanceSummary={lastAdvanceSummary}
        onContinue={onAdvanceToNextDuel}
        onViewPath={onViewPath}
      />
    );
  }

  if (!currentMatchup) return null;

  // Stage 3 — Dramatic Round Transition Splash
  if (stageFlow === 'round_splash') {
    return (
      <BattleRoundSplash
        session={session}
        currentMatchup={currentMatchup}
        onComplete={onCompleteRoundSplash}
      />
    );
  }

  // Stage 4 — Sequential-Reveal Duel Arena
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

  const blueRevealed = revealPhase === 'blue' || revealPhase === 'vote';

  return (
    <section
      aria-label="Active Music Duel"
      className="mb-duel-wrap max-w-[1040px] mx-auto w-full flex flex-col items-center gap-3.5"
      data-final={isFinalRound ? 'true' : 'false'}
    >
      {showVerdictFlash ? <div className="mb-flash" aria-hidden="true" /> : null}
      <RoundProgressRibbon session={session} onViewPath={onViewPath} />

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono text-[#466178]">
        <span className="px-2.5 py-0.5 rounded-full bg-[#21394e] text-[#e5f4fa] border border-[#66c5e0] font-bold">
          {session.config.durationTierSec}s Gate
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-[#d7e3ee] text-[#162736] border border-[#9cb0c5] font-semibold uppercase">
          {session.config.scope === 'artist'
            ? 'Artist Mode'
            : session.config.scope === 'album'
              ? 'Album Mode'
              : 'Track Mode'}
        </span>
        {session.config.blindMode ? (
          <>
            <span className="text-[#8fa6bc]" aria-hidden="true">·</span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#d7e3ee] text-[#162736] border border-[#9cb0c5] font-semibold">
              Blind Audio
            </span>
          </>
        ) : null}
        {eraExpandedNotice ? (
          <>
            <span className="text-[#8fa6bc]" aria-hidden="true">·</span>
            <span role="status" className="text-[#20627a] font-semibold">
              {eraExpandedNotice}
            </span>
          </>
        ) : null}
      </div>

      <div className="mb-duel-deck-frame w-full">
        <HardwareRivetCorners />
        <div className="mb-arena w-full relative z-10">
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
            isRevealed={true}
            voteUnlocked={voteUnlocked}
            spotlightState={stateA}
            onSelectAuditionTrack={
              onSelectAuditionTrack
                ? (source) => onSelectAuditionTrack('A', source)
                : undefined
            }
            onTogglePlay={() => onToggleSide('A')}
            onVote={() =>
              onVoteWinner(currentMatchup.competitorA.id, { bypassGate: voteUnlockedBySkip })
            }
          />

          <BattleVsCore
            deck={deck}
            durationTierSec={session.config.durationTierSec}
            voteUnlocked={voteUnlocked}
          />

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
            isRevealed={blueRevealed}
            voteUnlocked={voteUnlocked}
            spotlightState={stateB}
            onRevealCorner={handleRevealBlue}
            onSelectAuditionTrack={
              onSelectAuditionTrack
                ? (source) => onSelectAuditionTrack('B', source)
                : undefined
            }
            onTogglePlay={() => {
              if (!blueRevealed) handleRevealBlue();
              else onToggleSide('B');
            }}
            onVote={() =>
              onVoteWinner(currentMatchup.competitorB.id, { bypassGate: voteUnlockedBySkip })
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {!voteUnlocked ? (
          <button
            type="button"
            onClick={handleSkipToVote}
            className="mb-topbar-pill inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <SkipForward className="w-4 h-4 text-[#20627a]" strokeWidth={1.75} aria-hidden="true" />
            <span>Skip to the vote</span>
          </button>
        ) : null}

        <BattleAudioDeckBar
          deck={deck}
          fullPreviewEnabled={fullPreviewEnabled}
          onToggleFullPreview={handleToggleFullPreview}
          onToggleSide={(side) => {
            if (side === 'B' && !blueRevealed) handleRevealBlue();
            else onToggleSide(side);
          }}
          onPauseAudio={onPauseAudio}
        />
      </div>
    </section>
  );
};
