/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { m, AnimatePresence } from "framer-motion";
import { useEffect, Suspense, lazy } from "react";
import { savePrefs } from './utils/userPrefs';
import { applyTheme as applyThemeUtil } from './utils/themeSwitcher';
import { SectionErrorBoundary } from './components/SectionErrorBoundary';
import { PageLoader } from "./components/layout/PageLoader";
import { PAGES } from './context/pages';
import { NotchIsland } from "./components/notch/NotchIsland";
import { NowPlayingBridge } from './audio/NowPlayingBridge';
import { MusicEngineHost } from './features/music/MusicEngineHost';
import { AppProvider, useAppContext } from './context/AppContext';
import { isAutomatedEnv } from './utils/env';
import { usePendingSongDeepLink } from './hooks/usePendingSongDeepLink';
import { useRouteSeo } from './hooks/useRouteSeo';
import { initLiquidGlassPhysics } from './utils/liquidGlassPhysics';
import { MainHomeScreen } from './components/app/MainHomeScreen';
import { useCloudPrefsSync } from './features/account/useCloudPrefsSync';
import { useCloudProgressHydrator } from './features/account/useCloudProgress';

const LazyCinemaDownloadHost = lazy(() =>
  import('./features/cinemaDownload').then((m) => ({
    default: m.CinemaDownloadHost,
  })),
);

const LazyAdminArchiveWindowHost = lazy(() =>
  import('./features/universalVault/adminWindows/AdminArchiveWindowHost').then((m) => ({
    default: m.AdminArchiveWindowHost,
  })),
);

const NL_ENTER_FADE = { opacity: 0 } as const;

function AppStageRouter() {
  const {
    theme,
    loaded,
    setLoaded,
    isGamesOpen,
    closeGames,
    isMoviesOpen,
    closeMovies,
    isSeriesOpen,
    closeSeries,
    isAnimeOpen,
    closeAnime,
    isCartoonOpen,
    closeCartoon,
    isSharatOpen,
    closeSharat,
    isNoirOpen,
    closeNoir,
    isCommercialsOpen,
    closeCommercials,
    isTvOpen,
    closeTv,
    isRetroOpen,
    closeRetro,
    isXpOpen,
    closeXp,
    isMusicOpen,
    isAccountsOpen,
    closeAccounts,
    isPortraitOpen,
    isLiquidGlassOpen,
    liquidGlassMode,
    closeLiquidGlass,
    isArtOpen,
    artTab,
    closeArt,
    isMagazinesOpen,
    closeMagazines,
    isPoetryOpen,
    closePoetry,
    isSubOpen,
    closeSub,
    isTxtToAudioOpen,
    closeTxtToAudio,
    isBgReOpen,
    closeBgRe,
    isAiImagesOpen,
    closeAiImages,
    isChatOpen,
    closeChat,
    isVidEditOpen,
    closeVidEdit,
    isDesignOpen,
    closeDesign,
    isConverterOpen,
    closeConverter,
    isCallOpen,
    closeCall,
    endTransition,
    openMusic,
  } = useAppContext();
  const isAutomated = isAutomatedEnv();
  const bootedFromDeepLink = usePendingSongDeepLink(loaded, setLoaded, openMusic);
  useCloudPrefsSync();
  useCloudProgressHydrator();

  useEffect(() => {
    applyThemeUtil(theme);
    savePrefs({ theme });
  }, [theme]);

  useEffect(() => {
    return initLiquidGlassPhysics();
  }, []);

  const activeOverlayId = isGamesOpen
    ? 'games'
    : isTvOpen
      ? 'tv'
      : isMoviesOpen || isSeriesOpen
        ? 'cinema'
        : isAnimeOpen
          ? 'anime'
          : isCartoonOpen
            ? 'cartoon'
            : isSharatOpen
              ? 'sharat'
              : isNoirOpen
                ? 'noir'
                : isCommercialsOpen
                  ? 'commercials'
                  : isArtOpen
                ? 'art'
                : isMagazinesOpen
                  ? 'magazines'
                  : isPoetryOpen
                    ? 'poetry'
                    : isRetroOpen
                    ? 'retro'
                    : isXpOpen
                      ? 'xp'
                      : isMusicOpen
                        ? 'music'
                        : isAccountsOpen
                          ? 'accounts'
                          : isPortraitOpen
                            ? 'portrait'
                            : isLiquidGlassOpen
                              ? 'liquidGlass'
                              : isSubOpen
                                ? 'sub'
                                : isTxtToAudioOpen
                                  ? 'txtToAudio'
                                  : isBgReOpen
                                    ? 'bgRe'
                                    : isAiImagesOpen
                                      ? 'aiImages'
                                      : isChatOpen
                                        ? 'chat'
                                        : isVidEditOpen
                                          ? 'vidEdit'
                                          : isDesignOpen
                                            ? 'design'
                                            : isConverterOpen
                                              ? 'converter'
                                              : isCallOpen
                                                ? 'call'
                                                : null;

  const isAnyPageActive = activeOverlayId !== null;
  useRouteSeo(activeOverlayId, isSeriesOpen, liquidGlassMode);

  useEffect(() => {
    if (isAnyPageActive) {
      document.documentElement.setAttribute('data-page-active', 'true');
    } else {
      document.documentElement.removeAttribute('data-page-active');
    }
  }, [isAnyPageActive]);

  const activePageKey = !loaded ? 'welcome' : activeOverlayId ?? 'home';

  useEffect(() => {
    document.documentElement.setAttribute('data-active-page', activePageKey);
  }, [activePageKey]);

  const activeDescriptor = loaded && activeOverlayId ? PAGES[activeOverlayId] : null;
  const ActiveOverlayComponent = activeDescriptor?.component ?? null;

  const overlayProps: Record<string, unknown> =
    activeOverlayId === 'games'
      ? { onClose: closeGames }
      : activeOverlayId === 'tv'
        ? { onClose: closeTv }
        : activeOverlayId === 'cinema'
          ? {
              onClose: isSeriesOpen ? closeSeries : closeMovies,
              initialTab: isSeriesOpen ? 'series' : 'movies',
            }
          : activeOverlayId === 'anime'
            ? { onClose: closeAnime }
            : activeOverlayId === 'cartoon'
              ? { onClose: closeCartoon }
              : activeOverlayId === 'sharat'
                ? { onClose: closeSharat }
                : activeOverlayId === 'noir'
                  ? { onClose: closeNoir }
                  : activeOverlayId === 'commercials'
                    ? { onClose: closeCommercials }
                    : activeOverlayId === 'art'
                  ? { onClose: closeArt, initialTab: artTab }
                  : activeOverlayId === 'magazines'
                    ? { onClose: closeMagazines }
                    : activeOverlayId === 'poetry'
                      ? { onClose: closePoetry }
                      : activeOverlayId === 'retro'
                      ? { onClose: closeRetro }
                      : activeOverlayId === 'xp'
                        ? { onClose: closeXp }
                        : activeOverlayId === 'accounts'
                          ? { onClose: closeAccounts }
                          : activeOverlayId === 'liquidGlass'
                            ? { onClose: closeLiquidGlass, initialMode: liquidGlassMode }
                            : activeOverlayId === 'sub'
                              ? { onClose: closeSub }
                              : activeOverlayId === 'txtToAudio'
                                ? { onClose: closeTxtToAudio }
                                : activeOverlayId === 'bgRe'
                                  ? { onClose: closeBgRe }
                                  : activeOverlayId === 'aiImages'
                                    ? { onClose: closeAiImages }
                                    : activeOverlayId === 'chat'
                                      ? { onClose: closeChat }
                                      : activeOverlayId === 'vidEdit'
                                        ? { onClose: closeVidEdit }
                                        : activeOverlayId === 'design'
                                          ? { onClose: closeDesign }
                                          : activeOverlayId === 'converter'
                                            ? { onClose: closeConverter }
                                            : activeOverlayId === 'call'
                                              ? { onClose: closeCall }
                                              : {};

  return (
    <>
      <Suspense fallback={null}>
        <LazyAdminArchiveWindowHost />
      </Suspense>
      {loaded && (
        <>
          <NotchIsland />
          <NowPlayingBridge />
          <MusicEngineHost />
          <Suspense fallback={null}>
            <LazyCinemaDownloadHost />
          </Suspense>
        </>
      )}
      <AnimatePresence mode="wait" onExitComplete={endTransition}>
        {activeDescriptor && ActiveOverlayComponent ? (
          <m.div
            key={activeDescriptor.key}
            data-mode={theme}
            initial={isAutomated || bootedFromDeepLink ? false : NL_ENTER_FADE}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className={activeDescriptor.wrapperClassName}
          >
            <SectionErrorBoundary sectionName={activeDescriptor.sectionName}>
              <Suspense fallback={<PageLoader pageType={activeDescriptor.loaderType} />}>
                <ActiveOverlayComponent {...overlayProps} />
              </Suspense>
            </SectionErrorBoundary>
          </m.div>
        ) : (
          <m.div
            key="main-app-screen"
            initial={isAutomated || bootedFromDeepLink ? false : NL_ENTER_FADE}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <MainHomeScreen />
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <SectionErrorBoundary sectionName="App">
      <AppProvider>
        <AppStageRouter />
      </AppProvider>
    </SectionErrorBoundary>
  );
}
