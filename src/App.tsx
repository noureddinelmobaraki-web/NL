/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, Suspense, lazy } from "react";
import { savePrefs } from './utils/userPrefs';
import { applyTheme as applyThemeUtil } from './utils/themeSwitcher';
import { SectionErrorBoundary } from './components/SectionErrorBoundary';
import { PageLoader } from "./components/layout/PageLoader";
import { NlStagLoader } from './components/common/NlStagLoader';
import { PAGES } from './context/pages';
import { NowPlayingBridge } from './audio/NowPlayingBridge';
import { AppProvider, useAppContext } from './context/AppContext';
import { usePendingSongDeepLink } from './hooks/usePendingSongDeepLink';
import { useRouteSeo } from './hooks/useRouteSeo';
import { initLiquidGlassPhysics } from './utils/liquidGlassPhysics';
import { useDeviceType } from './hooks/useDeviceType';
import { isTimeFrozen } from './utils/timeFreezeController';
import { useCloudPrefsSync } from './features/account/useCloudPrefsSync';
import { useCloudProgressHydrator } from './features/account/useCloudProgress';
import { LuminousFlashOverlay } from './transitions/luminousFlash';
import { CallEngineHost } from './features/call/CallEngineHost';
import { isAdmin } from './config/admin';
import { useAuthOptional } from './context/AuthContext';
import {
  MaintenanceScreen,
  RestrictedStudioScreen,
} from './features/adminCommandCenter/components/SiteEnforcerScreens';
import { useSiteControlRuntime } from './features/adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from './features/adminCommandCenter/utils/hiddenOrbRouteMap';
import {
  AI_STUDIO_CATALOG_META,
  MAINTENANCE_SECTION_OPTIONS,
} from './features/adminCommandCenter/types/adminCommandCenter.types';
import type { StudioConfigId } from './features/studioAdmin/studioAdminTypes';
import { useRadioNowPlayingBridge } from './features/radio/hooks/useRadioNowPlayingBridge';

const LazyCinemaDownloadHost = lazy(() =>
  import('./features/cinemaDownload').then((m) => ({
    default: m.CinemaDownloadHost,
  })),
);

const LazyMainHomeScreen = lazy(() =>
  import('./components/app/MainHomeScreen').then((m) => ({
    default: m.MainHomeScreen,
  })),
);

const LazyMobileWheelHomeScreen = lazy(() =>
  import('./features/mobileWheelHome/MobileWheelHomeScreen').then((m) => ({
    default: m.MobileWheelHomeScreen,
  })),
);

const LazyAdminArchiveWindowHost = lazy(() =>
  import('./features/universalVault/adminWindows/AdminArchiveWindowHost').then((m) => ({
    default: m.AdminArchiveWindowHost,
  })),
);

const LazyNotchIsland = lazy(() =>
  import('./components/notch/NotchIsland').then((m) => ({
    default: m.NotchIsland,
  })),
);

const LazyMusicEngineHost = lazy(() =>
  import('./features/music/MusicEngineHost').then((m) => ({
    default: m.MusicEngineHost,
  })),
);

const LazyGlobalBroadcastBanner = lazy(() =>
  import('./features/adminCommandCenter/components/GlobalBroadcastBanner').then((m) => ({
    default: m.GlobalBroadcastBanner,
  })),
);

const AI_STUDIO_PAGE_IDS: ReadonlySet<string> = new Set([
  'aiImages',
  'photoLab',
  'aiVideo',
  'voiceCloning',
  'aiMusic',
  'aiStyleLab',
]);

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
    isMusicBattleOpen,
    musicBattleLeagueSlug,
    closeMusicBattle,
    isRadioOpen,
    closeRadio,
    isEarthOpen,
    closeEarth,
    isRoomOpen,
    closeRoom,
    activeSong,
    setActiveSong,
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
    isMangaOpen,
    closeManga,
    isPoetryOpen,
    closePoetry,
    isQuranOpen,
    closeQuran,
    isSubOpen,
    closeSub,
    isTxtToAudioOpen,
    closeTxtToAudio,
    isBgReOpen,
    closeBgRe,
    isAiImagesOpen,
    closeAiImages,
    isPhotoLabOpen,
    closePhotoLab,
    isChatOpen,
    closeChat,
    isVideoLabOpen,
    closeVideoLab,
    isAudioLabOpen,
    closeAudioLab,
    isDesignLabOpen,
    closeDesignLab,
    isMotionLabOpen,
    closeMotionLab,
    isVectorLabOpen,
    closeVectorLab,
    isPdfLabOpen,
    closePdfLab,
    isDeckLabOpen,
    closeDeckLab,
    isSheetLabOpen,
    closeSheetLab,
    isWordLabOpen,
    closeWordLab,
    isCadLabOpen,
    closeCadLab,
    isThreeDLabOpen,
    closeThreeDLab,
    isConverterOpen,
    closeConverter,
    isCallOpen,
    closeCall,
    isAiVideoOpen,
    closeAiVideo,
    isVoiceCloningOpen,
    closeVoiceCloning,
    isAiMusicOpen,
    closeAiMusic,
    isAiStyleLabOpen,
    closeAiStyleLab,
    isAdminPageOpen,
    closeAdminCommandCenter,
    navigateTo,
    endTransition,
    openMusic,
  } = useAppContext();
  const auth = useAuthOptional();
  const adminUser = isAdmin(auth?.user?.email);
  const siteControl = useSiteControlRuntime();
  const { isMobile } = useDeviceType();

  usePendingSongDeepLink(loaded, setLoaded, openMusic);
  useCloudPrefsSync();
  useCloudProgressHydrator();
  useRadioNowPlayingBridge(activeSong, setActiveSong, isRadioOpen);

  // Strict Stealth Zero-Leakage: silently redirect any non-admin visiting /admin back to /
  useEffect(() => {
    if (isAdminPageOpen && !auth?.loading && !adminUser) {
      closeAdminCommandCenter();
    }
  }, [isAdminPageOpen, auth?.loading, adminUser, closeAdminCommandCenter]);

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
                  : isMangaOpen
                    ? 'manga'
                    : isPoetryOpen
                      ? 'poetry'
                      : isQuranOpen
                        ? 'quran'
                      : isRetroOpen
                    ? 'retro'
                    : isXpOpen
                      ? 'xp'
                      : isMusicOpen
                        ? 'music'
                        : isMusicBattleOpen
                          ? 'musicBattle'
                          : isRadioOpen
                            ? 'radio'
                          : isEarthOpen
                            ? 'earth'
                            : isRoomOpen
                              ? 'room'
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
                                      : isPhotoLabOpen
                                        ? 'photoLab'
                                        : isChatOpen
                                        ? 'chat'
                                        : isVideoLabOpen
                                          ? 'videoLab'
                                          : isAudioLabOpen
                                            ? 'audioLab'
                                            : isDesignLabOpen
                                              ? 'designLab'
                                              : isMotionLabOpen
                                                ? 'motionLab'
                                                : isVectorLabOpen
                                                  ? 'vectorLab'
                                                  : isPdfLabOpen
                                                    ? 'pdfLab'
                                                    : isDeckLabOpen
                                                      ? 'deckLab'
                                                      : isSheetLabOpen
                                                        ? 'sheetLab'
                                                        : isWordLabOpen
                                                          ? 'wordLab'
                                                          : isCadLabOpen
                                                            ? 'cadLab'
                                                            : isThreeDLabOpen
                                                              ? 'threeDLab'
                                            : isConverterOpen
                                              ? 'converter'
                                              : isCallOpen
                                                ? 'call'
                                                : isAiVideoOpen
                                                  ? 'aiVideo'
                                                  : isVoiceCloningOpen
                                                    ? 'voiceCloning'
                                                    : isAiMusicOpen
                                                      ? 'aiMusic'
                                                        : isAiStyleLabOpen
                                                          ? 'aiStyleLab'
                                                          : isAdminPageOpen && adminUser
                                                            ? 'admin'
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
    endTransition();
  }, [activePageKey, endTransition]);

  useEffect(() => {
    const syncInert = (frozen: boolean) => {
      document.querySelectorAll<HTMLElement>('.nl-time-freeze-stage').forEach((el) => {
        el.inert = frozen;
      });
    };

    const handleTimeFreeze = (e: Event) => {
      const frozen = Boolean((e as CustomEvent<{ frozen?: boolean }>).detail?.frozen);
      syncInert(frozen);
    };

    syncInert(isTimeFrozen() || document.documentElement.hasAttribute('data-nl-time-freeze'));
    window.addEventListener('nl:time-freeze', handleTimeFreeze);
    return () => {
      window.removeEventListener('nl:time-freeze', handleTimeFreeze);
      syncInert(false);
    };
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
                    : activeOverlayId === 'manga'
                      ? { onClose: closeManga }
                      : activeOverlayId === 'poetry'
                        ? { onClose: closePoetry }
                        : activeOverlayId === 'quran'
                          ? { onClose: closeQuran }
                        : activeOverlayId === 'retro'
                      ? { onClose: closeRetro }
                      : activeOverlayId === 'xp'
                        ? { onClose: closeXp }
                        : activeOverlayId === 'musicBattle'
                          ? { onClose: closeMusicBattle, initialLeagueSlug: musicBattleLeagueSlug }
                          : activeOverlayId === 'radio'
                            ? { onClose: closeRadio }
                          : activeOverlayId === 'earth'
                            ? { onClose: closeEarth }
                            : activeOverlayId === 'room'
                              ? { onClose: closeRoom }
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
                                    : activeOverlayId === 'photoLab'
                                      ? { onClose: closePhotoLab }
                                      : activeOverlayId === 'chat'
                                      ? { onClose: closeChat }
                                      : activeOverlayId === 'videoLab'
                                        ? { onClose: closeVideoLab }
                                        : activeOverlayId === 'audioLab'
                                          ? { onClose: closeAudioLab }
                                          : activeOverlayId === 'designLab'
                                            ? { onClose: closeDesignLab }
                                            : activeOverlayId === 'motionLab'
                                              ? { onClose: closeMotionLab }
                                              : activeOverlayId === 'vectorLab'
                                                ? { onClose: closeVectorLab }
                                                : activeOverlayId === 'pdfLab'
                                                  ? { onClose: closePdfLab }
                                                  : activeOverlayId === 'deckLab'
                                                    ? { onClose: closeDeckLab }
                                                    : activeOverlayId === 'sheetLab'
                                                      ? { onClose: closeSheetLab }
                                                      : activeOverlayId === 'wordLab'
                                                        ? { onClose: closeWordLab }
                                                        : activeOverlayId === 'cadLab'
                                                          ? { onClose: closeCadLab }
                                                          : activeOverlayId === 'threeDLab'
                                                            ? { onClose: closeThreeDLab }
                                          : activeOverlayId === 'converter'
                                            ? { onClose: closeConverter }
                                            : activeOverlayId === 'call'
                                              ? { onClose: closeCall }
                                              : activeOverlayId === 'aiVideo'
                                                ? { onClose: closeAiVideo }
                                                : activeOverlayId === 'voiceCloning'
                                                  ? { onClose: closeVoiceCloning }
                                                  : activeOverlayId === 'aiMusic'
                                                    ? { onClose: closeAiMusic }
                                                    : activeOverlayId === 'aiStyleLab'
                                                      ? { onClose: closeAiStyleLab }
                                                      : activeOverlayId === 'admin'
                                                        ? { onClose: closeAdminCommandCenter }
                                                        : {};

  // Site-wide Maintenance & AI Studio Enforcers (Admin bypasses automatically)
  const showGlobalMaintenance = !adminUser && siteControl.maintenanceGlobal;
  const isHiddenByAdminOrb =
    !adminUser &&
    Boolean(activeOverlayId) &&
    activeOverlayId !== 'admin' &&
    isPageBlockedByHiddenOrbs(activeOverlayId, siteControl.hiddenSolarOrbs, {
      liquidGlassMode,
    });
  const isSectionUnderMaintenance =
    !adminUser &&
    Boolean(activeOverlayId && siteControl.maintenanceSections.includes(activeOverlayId));
  const sectionMaintenanceLabel = isSectionUnderMaintenance
    ? MAINTENANCE_SECTION_OPTIONS.find((s) => s.id === activeOverlayId)?.labelAr ??
      activeOverlayId ??
      undefined
    : undefined;

  const isStudioGloballyDisabled =
    !adminUser &&
    Boolean(
      activeOverlayId &&
        AI_STUDIO_PAGE_IDS.has(activeOverlayId) &&
        siteControl.disabledStudios.includes(activeOverlayId as StudioConfigId),
    );
  const isUserRestrictedAiStudio =
    !adminUser &&
    Boolean(
      activeOverlayId &&
        AI_STUDIO_PAGE_IDS.has(activeOverlayId) &&
        auth?.accountEnforcement?.restrictedFeatures?.aiStudios,
    );
  const isUserRestrictedChat =
    !adminUser &&
    activeOverlayId === 'chat' &&
    Boolean(auth?.accountEnforcement?.restrictedFeatures?.chat);

  const restrictedStudioMeta =
    activeOverlayId && AI_STUDIO_PAGE_IDS.has(activeOverlayId)
      ? AI_STUDIO_CATALOG_META.find((s) => s.id === activeOverlayId)
      : null;

  return (
    <>
      <Suspense fallback={null}>
        <LazyAdminArchiveWindowHost />
      </Suspense>
      {loaded && !isAdminPageOpen && !showGlobalMaintenance && (
        <Suspense fallback={null}>
          <LazyGlobalBroadcastBanner />
        </Suspense>
      )}
      {loaded && !showGlobalMaintenance && (
        <>
          <Suspense fallback={null}>
            <LazyNotchIsland />
          </Suspense>
          <NowPlayingBridge />
          <Suspense fallback={null}>
            <LazyMusicEngineHost />
          </Suspense>
          <Suspense fallback={null}>
            <LazyCinemaDownloadHost />
          </Suspense>
        </>
      )}
      <CallEngineHost />
      <LuminousFlashOverlay />
      {showGlobalMaintenance ? (
        <MaintenanceScreen messageAr={siteControl.maintenanceMessageAr} />
      ) : isHiddenByAdminOrb ? (
        <MaintenanceScreen
          sectionLabelAr="قسم غير متاح"
          messageAr="تم إخفاء هذا القسم مؤقتاً من قِبل الإدارة ولا يمكن الوصول إليه حالياً."
          onGoHome={() => navigateTo('home')}
        />
      ) : isSectionUnderMaintenance ? (
        <MaintenanceScreen
          messageAr={siteControl.maintenanceMessageAr}
          sectionLabelAr={sectionMaintenanceLabel}
          onGoHome={() => navigateTo('home')}
        />
      ) : isStudioGloballyDisabled || isUserRestrictedAiStudio || isUserRestrictedChat ? (
        <RestrictedStudioScreen
          titleAr={
            isUserRestrictedChat
              ? 'استوديو المحادثة الذكية مقيّد لحسابك'
              : isUserRestrictedAiStudio
                ? 'صلاحية استوديوهات الذكاء الاصطناعي مقيّدة لحسابك'
                : `${restrictedStudioMeta?.titleAr ?? 'هذا الاستوديو'} متوقف مؤقتاً`
          }
          reasonAr={
            isUserRestrictedChat
              ? 'تم تقييد استخدام استوديو المحادثة على حسابك من قِبل الإدارة.'
              : isUserRestrictedAiStudio
                ? 'تم تقييد إمكانية استخدام استوديوهات التوليد بالذكاء الاصطناعي على حسابك من قِبل الإدارة.'
                : 'تم إيقاف هذا الاستوديو مؤقتاً للصيانة أو التحديث من مركز القيادة الإداري، نعود قريباً.'
          }
          onGoHome={() => navigateTo('home')}
        />
      ) : activeDescriptor && ActiveOverlayComponent ? (
        <div
          key={activeDescriptor.key}
          data-mode={theme}
          className={`${activeDescriptor.wrapperClassName ? `${activeDescriptor.wrapperClassName} ` : ''}nl-time-freeze-stage`}
        >
          <SectionErrorBoundary sectionName={activeDescriptor.sectionName}>
            <Suspense fallback={<PageLoader pageType={activeDescriptor.loaderType} />}>
              <ActiveOverlayComponent {...overlayProps} />
            </Suspense>
          </SectionErrorBoundary>
        </div>
      ) : (
        <div className="nl-time-freeze-stage">
          <SectionErrorBoundary
            sectionName={isMobile && !loaded ? 'MobileWheelHome' : 'MainHomeScreen'}
          >
            <Suspense fallback={<NlStagLoader variant="fullscreen" />}>
              {isMobile && !loaded ? <LazyMobileWheelHomeScreen /> : <LazyMainHomeScreen />}
            </Suspense>
          </SectionErrorBoundary>
        </div>
      )}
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
