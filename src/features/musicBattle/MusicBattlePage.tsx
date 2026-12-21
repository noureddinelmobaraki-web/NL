import React, { Suspense, useEffect, useRef, useState } from 'react';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { NlStagLoader } from '../../components/common/NlStagLoader';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { BattleAuthGate } from './components/auth/BattleAuthGate';
import { BattleArenaStage } from './components/stage/BattleArenaStage';
import { BattleTopControlBar } from './components/topbar/BattleTopControlBar';
import { getBattleGenreById } from './data/battleGenres';
import { useMusicBattleArena } from './hooks/useMusicBattleArena';
import { useBattleProfileLibrary } from './integrations/battleProfileSync';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from './types/battleTypes';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';
import './styles/musicBattle.css';
import './styles/goticoModernoSkin.css';

const LazyChampionshipPathView = React.lazy(
  () => import('./components/path/ChampionshipPathView'),
);
const LazyLeagueStandingsView = React.lazy(
  () => import('./components/standings/LeagueStandingsView'),
);
const LazyPlayerDashboardView = React.lazy(
  () => import('./components/dashboard/PlayerDashboardView'),
);
const LazyPinGoldCardToRoomModal = React.lazy(
  () => import('./integrations/PinGoldCardToRoomModal'),
);

export interface MusicBattlePageProps {
  onClose?: () => void;
  initialLeagueSlug?: string;
}

const LazyViewFallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="py-16 flex justify-center">
    <NlStagLoader variant="compact" label={label} />
  </div>
);

interface PinModalTarget {
  competitor: BattleCompetitor;
  session: BattleChampionshipSession;
}

export const MusicBattlePage: React.FC<MusicBattlePageProps> = ({
  initialLeagueSlug,
}) => {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.gotico.id, GOOGLE_FONT_PRESETS.gotico.href);
  }, []);

  const arena = useMusicBattleArena(initialLeagueSlug);
  const profileLibrary = useBattleProfileLibrary();
  const [pinTarget, setPinTarget] = useState<PinModalTarget | null>(null);
  const arenaRef = useRef(arena);
  arenaRef.current = arena;

  useEffect(() => {
    const readBattleState = () => {
      const a = arenaRef.current;
      return {
        activeView: a.activeView,
        stageFlow: a.stageFlow,
        countryCode: a.config.countryCode,
        genreId: a.config.genreId,
        eraPreset: a.config.eraPreset,
        sfxMuted: a.sfxMuted,
        hasMatchup: Boolean(a.currentMatchup),
        sideA: a.currentMatchup?.competitorA?.title ?? null,
        sideB: a.currentMatchup?.competitorB?.title ?? null,
      };
    };

    const unregHandler = registerPageCommandHandler('music_battle', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const a = arenaRef.current;

      if (cmd === 'read_state') return { ok: true, message: 'Read Music Battle state.', data: readBattleState() };
      if (cmd === 'set_view') {
        const view = String(params.view || params.tab || params.query || '').toLowerCase();
        if (view === 'arena' || view === 'path' || view === 'standings' || view === 'dashboard') {
          a.setActiveView(view as typeof a.activeView);
          return { ok: true, message: `Switched Music Battle view to ${view}.`, data: { activeView: view } };
        }
        return { ok: false, message: `Unknown view "${view}".` };
      }
      if (cmd === 'update_filters') {
        const patch: Partial<typeof a.config> = {};
        if (typeof params.countryCode === 'string') patch.countryCode = params.countryCode.toUpperCase();
        if (typeof params.genreId === 'string') patch.genreId = params.genreId;
        if (typeof params.eraPreset === 'string') patch.eraPreset = params.eraPreset as typeof a.config.eraPreset;
        a.updateConfig(patch);
        return { ok: true, message: 'Updated Music Battle filters.', data: patch };
      }
      if (cmd === 'search') {
        const q = String(params.query ?? params.text ?? '').trim();
        a.submitSearch(q);
        return { ok: true, message: q ? `Searched Music Battle for "${q}".` : 'Cleared battle search.' };
      }
      if (cmd === 'start_battle') {
        a.enterArenaFromIntro();
        return { ok: true, message: 'Entered the Music Battle arena.' };
      }
      if (cmd === 'play_side') {
        const raw = String(params.side || params.query || 'A').trim().toUpperCase();
        const side: 'A' | 'B' = raw === 'B' || raw === 'RIGHT' ? 'B' : 'A';
        a.playSide(side);
        return { ok: true, message: `Playing contender ${side}.` };
      }
      if (cmd === 'pause_audio') {
        a.pauseAudio();
        return { ok: true, message: 'Paused battle audio.' };
      }
      if (cmd === 'toggle_sfx') {
        a.toggleSfxMuted();
        return { ok: true, message: 'Toggled battle sound effects.' };
      }
      if (cmd === 'vote' || cmd === 'restart_championship') {
        if (params.confirmed !== true) {
          return { ok: false, message: `Confirm "${cmd}" with the caller first before executing.` };
        }
        if (cmd === 'restart_championship') {
          a.restartChampionship();
          return { ok: true, message: 'Restarted championship.' };
        }
        const raw = String(params.side || 'A').trim().toUpperCase();
        const side: 'A' | 'B' = raw === 'B' || raw === 'RIGHT' ? 'B' : 'A';
        const target = side === 'B' ? a.currentMatchup?.competitorB : a.currentMatchup?.competitorA;
        if (!target) return { ok: false, message: 'No active matchup to vote on.' };
        a.voteWinner(target.id, params.bypassGate === true ? { bypassGate: true } : undefined);
        return { ok: true, message: `Voted for ${target.title}.` };
      }
      return { ok: false, message: `Unsupported music_battle command "${cmd}".` };
    });

    const unregReader = registerPageStateReader('music_battle', readBattleState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  const handleBroadenFilters = (): void => {
    arena.submitSearch('');
    arena.updateConfig({ countryCode: 'ALL', genreId: 'all', eraPreset: 'all', yearFilter: null });
  };

  const handleReturnToArena = (): void => {
    arena.setActiveView('arena');
  };

  const handleOpenPinModal = (
    competitor: BattleCompetitor,
    session: BattleChampionshipSession,
  ): void => {
    setPinTarget({ competitor, session });
  };

  const handleSaveToProfile = (
    competitor: BattleCompetitor,
    session: BattleChampionshipSession,
  ): void => {
    const genreLabel = getBattleGenreById(session.config.genreId).labelEn;
    void profileLibrary.toggleSaveToProfile(competitor, session, genreLabel);
  };

  const activeGenre = getBattleGenreById(
    (pinTarget?.session ?? arena.session)?.config.genreId ?? arena.config.genreId,
  );
  const activeGenreLabel = activeGenre.labelEn;

  const isIntroLobby = arena.activeView === 'arena' && arena.stageFlow === 'intro';
  const isFullViewportBracket =
    arena.activeView === 'path' ||
    (arena.activeView === 'arena' &&
      (arena.stageFlow === 'bracket_draw' || arena.stageFlow === 'bracket_advance'));
  const isFullWidthStage = isIntroLobby || isFullViewportBracket;

  return (
    <StudioGlassShell
      studioTone="musicBattle"
      layoutMode="scroll"
      showBackdrop={false}
      dimmerOpacity={0}
    >
      <div
        data-nl-skin="gotico-moderno-arena"
        className={`nl-mb-root relative w-full min-h-[100dvh] pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] sm:pt-[68px] ${
          isIntroLobby
            ? 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-3'
            : 'pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] sm:pb-6'
        } ${
          isFullViewportBracket ? 'px-2 sm:px-4' : 'px-3 sm:px-6 lg:px-8'
        }`}
        style={{ '--mb-scene-accent': activeGenre.accentHex } as React.CSSProperties}
      >
        <PageSkinBackdrop pageId="music-battle" variant="obsidian-studio" />
        <BattleAuthGate>
        <div
          className={`mb-shell relative z-10 w-full mx-auto flex flex-col ${
            isIntroLobby ? 'gap-2' : 'gap-4'
          } ${
            isFullWidthStage ? 'mb-shell--lobby max-w-none' : 'max-w-[1360px]'
          }`}
        >
          <BattleTopControlBar
            countries={arena.countries}
            config={arena.config}
            searchTerm={arena.searchTerm}
            localStats={arena.localStats}
            activeView={arena.activeView}
            stageFlow={arena.stageFlow}
            session={arena.session}
            currentMatchup={arena.currentMatchup}
            atlasManifest={arena.atlasManifest}
            sfxMuted={arena.sfxMuted}
            autoHandoff={arena.autoHandoff}
            onUpdateConfig={arena.updateConfig}
            onSubmitSearch={arena.submitSearch}
            onRestart={arena.restartChampionship}
            onExitToIntro={arena.exitToIntro}
            onToggleSfxMuted={arena.toggleSfxMuted}
            onToggleAutoHandoff={arena.toggleAutoHandoff}
            onSelectView={arena.setActiveView}
          />

          <main className={`flex-1 w-full ${isIntroLobby ? 'pb-0' : 'pb-8'}`}>
            {arena.activeView === 'arena' ? (
              <BattleArenaStage
                countries={arena.countries}
                config={arena.config}
                status={arena.status}
                errorMessage={arena.errorMessage}
                session={arena.session}
                currentMatchup={arena.currentMatchup}
                readiness={arena.readiness}
                deck={arena.deck}
                stageFlow={arena.stageFlow}
                lastVoteFeedback={arena.lastVoteFeedback}
                lastAdvanceSummary={arena.lastAdvanceSummary}
                atlasManifest={arena.atlasManifest}
                insufficientPool={arena.insufficientPool}
                eraExpandedNotice={arena.eraExpandedNotice}
                fullPreviewEnabled={arena.fullPreviewEnabled}
                onUpdateConfig={arena.updateConfig}
                onEnterArenaFromIntro={arena.enterArenaFromIntro}
                onBeginTournamentFromDraw={arena.beginTournamentFromDraw}
                onCompleteRoundSplash={arena.completeRoundSplash}
                onAdvanceToNextDuel={arena.advanceToNextDuel}
                onToggleFullPreview={arena.toggleFullPreview}
                onEnableFullPreview={arena.enableFullPreview}
                onPlaySide={arena.playSide}
                onToggleSide={arena.toggleSide}
                onPauseAudio={arena.pauseAudio}
                onSelectAuditionTrack={arena.selectAuditionTrack}
                onVoteWinner={arena.voteWinner}
                onRestart={arena.restartChampionship}
                onViewPath={() => arena.setActiveView('path')}
                onBroadenFilters={handleBroadenFilters}
                onPinToRoom={handleOpenPinModal}
                onSaveToProfile={handleSaveToProfile}
                isChampionSavedToProfile={profileLibrary.isSavedToProfile(arena.session?.champion)}
                championArtistProfile={arena.championArtistProfile}
              />
            ) : arena.activeView === 'path' ? (
              <Suspense fallback={<LazyViewFallback label="Loading Championship Path..." />}>
                <LazyChampionshipPathView
                  session={arena.session}
                  onReturnToArena={handleReturnToArena}
                />
              </Suspense>
            ) : arena.activeView === 'standings' ? (
              <Suspense fallback={<LazyViewFallback label="Loading League Standings..." />}>
                <LazyLeagueStandingsView
                  session={arena.session}
                  onReturnToArena={handleReturnToArena}
                />
              </Suspense>
            ) : (
              <Suspense fallback={<LazyViewFallback label="Loading Battle Dashboard..." />}>
                <LazyPlayerDashboardView
                  localStats={arena.localStats}
                  onReturnToArena={handleReturnToArena}
                />
              </Suspense>
            )}
          </main>

          {pinTarget ? (
            <Suspense fallback={null}>
              <LazyPinGoldCardToRoomModal
                isOpen={Boolean(pinTarget)}
                competitor={pinTarget.competitor}
                session={pinTarget.session}
                genreLabel={activeGenreLabel}
                mode="champion"
                onClose={() => setPinTarget(null)}
              />
            </Suspense>
          ) : null}
        </div>
        </BattleAuthGate>
      </div>
    </StudioGlassShell>
  );
};

export default MusicBattlePage;
