import React, { Suspense, useEffect, useState } from 'react';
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
        className={`nl-mb-root relative w-full min-h-[100dvh] pt-[64px] sm:pt-[68px] ${
          isIntroLobby ? 'pb-3' : 'pb-6'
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
