import React, { Suspense, useState } from 'react';
import { NlStagLoader } from '../../components/common/NlStagLoader';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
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
import './styles/y2kChromeSkin.css';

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

  return (
    <StudioGlassShell
      studioTone="musicBattle"
      layoutMode="scroll"
      showBackdrop={false}
      dimmerOpacity={0}
    >
      <div
        data-nl-skin="y2k-chrome-signal-mesh"
        className="nl-mb-root relative w-full min-h-dvh pt-[76px] pb-12 px-3 sm:px-6"
        style={{ '--mb-scene-accent': activeGenre.accentHex } as React.CSSProperties}
      >
        <PageSkinBackdrop pageId="music-battle" variant="y2k-chrome" />
        <div
          className={`mb-shell relative z-10 w-full mx-auto flex flex-col gap-4 ${
            isIntroLobby ? 'mb-shell--lobby max-w-[1680px]' : 'max-w-[1320px]'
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

          <main className="flex-1 w-full pb-8">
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
      </div>
    </StudioGlassShell>
  );
};

export default MusicBattlePage;
