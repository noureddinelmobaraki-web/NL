/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef, useState, Suspense, memo, lazy } from "react";
import { lazyWithRetry } from './utils/lazyWithRetry';
import { savePrefs } from './utils/userPrefs';
import { applyTheme as applyThemeUtil } from './utils/themeSwitcher';
import { SectionErrorBoundary } from './components/SectionErrorBoundary';
import { PageLoader } from "./components/layout/PageLoader";
import { NlStagLoader } from './components/common/NlStagLoader';
import { PAGES } from './context/pages';
import {
  AppProvider,
  useAppActions,
  useAppNavigation,
  useAppThemeLang,
  useAppUi,
} from './context/AppContext';
import { usePendingSongDeepLink } from './hooks/usePendingSongDeepLink';
import { useRouteSeo } from './hooks/useRouteSeo';
import { initLiquidGlassPhysics } from './utils/liquidGlassPhysics';
import { useDeviceType } from './hooks/useDeviceType';
import { isTimeFrozen } from './utils/timeFreezeController';
import { useCloudPrefsSync } from './features/account/useCloudPrefsSync';
import { useCloudProgressHydrator } from './features/account/useCloudProgress';
import { LuminousFlashOverlay } from './transitions/luminousFlash';
import { isAdmin } from './config/admin';
import { useAuthSessionOptional } from './context/AuthContext';
import { useSiteControlRuntime } from './features/adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from './features/adminCommandCenter/utils/hiddenOrbRouteMap';
import {
  AI_STUDIO_CATALOG_META,
  MAINTENANCE_SECTION_OPTIONS,
} from './features/adminCommandCenter/types/adminCommandCenter.types';
import type { StudioConfigId } from './features/studioAdmin/studioAdminTypes';
import { setVaultActivityUser } from './features/universalVault/vaultActivityQueue';
import {
  persistAlwaysSkipPreference,
  shouldBypassElohimEntry,
} from './features/elohimConcierge/elohimTypes';
import { useElohimMediaStageStore } from './features/elohimConcierge/elohimMediaStageStore';
import { useCommandPaletteStore } from './features/commandPalette/commandPaletteStore';
import { useGlobalHotkeys } from './features/commandPalette/useGlobalHotkeys';
import { isAutomatedEnv } from './utils/env';

const LazyCinemaDownloadHost = lazyWithRetry(
  () =>
    import('./features/cinemaDownload/CinemaDownloadModal').then((m) => ({
      default: m.CinemaDownloadHost,
    })),
  'nl_cinema_download_host',
);

const LazyMainHomeScreen = lazyWithRetry(
  () =>
    import('./components/app/MainHomeScreen').then((m) => ({
      default: m.MainHomeScreen,
    })),
  'nl_main_home',
);

const LazyMobileWheelHomeScreen = lazyWithRetry(
  () =>
    import('./features/mobileWheelHome/MobileWheelHomeScreen').then((m) => ({
      default: m.MobileWheelHomeScreen,
    })),
  'nl_wheel_home',
);

const LazyElohimConciergeScreen = lazyWithRetry(
  () => import('./features/elohimConcierge/ElohimConciergeScreen'),
  'nl_elohim',
);

const LazyAdminArchiveWindowHost = lazyWithRetry(
  () =>
    import('./features/universalVault/adminWindows/AdminArchiveWindowHost').then((m) => ({
      default: m.AdminArchiveWindowHost,
    })),
  'nl_admin_archive',
);

const LazyNotchIsland = lazyWithRetry(
  () =>
    import('./components/notch/NotchIsland').then((m) => ({
      default: m.NotchIsland,
    })),
  'nl_notch',
);

const LazyMusicEngineHost = lazyWithRetry(
  () =>
    import('./features/music/MusicEngineHost').then((m) => ({
      default: m.MusicEngineHost,
    })),
  'nl_music_engine',
);

const LazyGlobalBroadcastBanner = lazyWithRetry(
  () =>
    import('./features/adminCommandCenter/components/GlobalBroadcastBanner').then((m) => ({
      default: m.GlobalBroadcastBanner,
    })),
  'nl_broadcast_banner',
);

const LazyCallEngineHost = lazyWithRetry(
  () =>
    import('./features/call/CallEngineHost').then((m) => ({
      default: m.CallEngineHost,
    })),
  'nl_call_engine',
);

const LazyNowPlayingBridge = lazyWithRetry(
  () =>
    import('./audio/NowPlayingBridge').then((m) => ({
      default: m.NowPlayingBridge,
    })),
  'nl_now_playing_bridge',
);

const LazyRadioNowPlayingHost = lazyWithRetry(
  () =>
    import('./features/radio/hooks/useRadioNowPlayingBridge').then((m) => ({
      default: m.RadioNowPlayingHost,
    })),
  'nl_radio_now_playing',
);

const LazyMaintenanceScreen = lazyWithRetry(
  () =>
    import('./features/adminCommandCenter/components/SiteEnforcerScreens').then((m) => ({
      default: m.MaintenanceScreen,
    })),
  'nl_maintenance',
);

const LazyRestrictedStudioScreen = lazyWithRetry(
  () =>
    import('./features/adminCommandCenter/components/SiteEnforcerScreens').then((m) => ({
      default: m.RestrictedStudioScreen,
    })),
  'nl_restricted_studio',
);

const LazyGlobalCommandPalette = lazy(() =>
  import('./features/commandPalette/GlobalCommandPalette').then((m) => ({
    default: m.GlobalCommandPalette,
  })),
);

const LazyFirstRunCoach = lazy(() =>
  import('./features/onboarding/FirstRunCoach').then((m) => ({
    default: m.FirstRunCoach,
  })),
);

const RadioNowPlayingBridgeHost = memo(function RadioNowPlayingBridgeHost() {
  const { activeSong } = useAppUi();
  const { isRadioOpen } = useAppNavigation();
  const { setActiveSong } = useAppActions();
  return (
    <Suspense fallback={null}>
      <LazyRadioNowPlayingHost
        activeSong={activeSong}
        setActiveSong={setActiveSong}
        isRadioOpen={isRadioOpen}
      />
    </Suspense>
  );
});

const AI_STUDIO_PAGE_IDS: ReadonlySet<string> = new Set([
  'aiImages',
  'photoLab',
  'aiVideo',
  'voiceCloning',
  'vocalRemover',
  'aiMusic',
  'aiStyleLab',
]);

function AppStageRouter() {
  const { theme } = useAppThemeLang();
  const {
    loaded,
    activePage,
    isGamesOpen,
    isMoviesOpen,
    isSeriesOpen,
    isAnimeOpen,
    isCartoonOpen,
    isSharatOpen,
    isNoirOpen,
    isCommercialsOpen,
    isTvOpen,
    isRetroOpen,
    isXpOpen,
    isMusicOpen,
    isMusicBattleOpen,
    musicBattleLeagueSlug,
    isRadioOpen,
    isEarthOpen,
    isRoomOpen,
    isAccountsOpen,
    isPortraitOpen,
    isLiquidGlassOpen,
    liquidGlassMode,
    isArtOpen,
    artTab,
    isMagazinesOpen,
    isMangaOpen,
    isPoetryOpen,
    isQuranOpen,
    isSubOpen,
    isTxtToAudioOpen,
    isBgReOpen,
    isAiImagesOpen,
    isPhotoLabOpen,
    isChatOpen,
    isVideoLabOpen,
    isAudioLabOpen,
    isDesignLabOpen,
    isMotionLabOpen,
    isVectorLabOpen,
    isPdfLabOpen,
    isDeckLabOpen,
    isSheetLabOpen,
    isWordLabOpen,
    isCadLabOpen,
    isThreeDLabOpen,
    isConverterOpen,
    isCallOpen,
    isAiVideoOpen,
    isVoiceCloningOpen,
    isVocalRemoverOpen,
    isAiMusicOpen,
    isAiStyleLabOpen,
    isAdminPageOpen,
  } = useAppNavigation();
  const {
    setLoaded,
    closeGames,
    closeMovies,
    closeSeries,
    closeAnime,
    closeCartoon,
    closeSharat,
    closeNoir,
    closeCommercials,
    closeTv,
    closeRetro,
    closeXp,
    closeMusicBattle,
    closeRadio,
    closeEarth,
    closeRoom,
    closeAccounts,
    closeLiquidGlass,
    closeArt,
    closeMagazines,
    closeManga,
    closePoetry,
    closeQuran,
    closeSub,
    closeTxtToAudio,
    closeBgRe,
    closeAiImages,
    closePhotoLab,
    closeChat,
    closeVideoLab,
    closeAudioLab,
    closeDesignLab,
    closeMotionLab,
    closeVectorLab,
    closePdfLab,
    closeDeckLab,
    closeSheetLab,
    closeWordLab,
    closeCadLab,
    closeThreeDLab,
    closeConverter,
    closeCall,
    closeAiVideo,
    closeVoiceCloning,
    closeVocalRemover,
    closeAiMusic,
    closeAiStyleLab,
    closeAdminCommandCenter,
    navigateTo,
    returnToWelcome,
    endTransition,
    openMusic,
  } = useAppActions();
  const auth = useAuthSessionOptional();
  const adminUser = isAdmin(auth?.user?.email);
  const siteControl = useSiteControlRuntime();
  const { isMobile } = useDeviceType();

  useEffect(() => {
    setVaultActivityUser(auth?.user ?? null);
  }, [auth?.user]);

  const [elohimDismissed, setElohimDismissed] = useState<boolean>(() => shouldBypassElohimEntry());
  const openSanctumNonce = useElohimMediaStageStore((s) => s.openSanctumNonce);
  const handledSanctumNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!elohimDismissed && activePage !== 'home') {
      setElohimDismissed(true);
    }
  }, [elohimDismissed, activePage]);

  useEffect(() => {
    if (openSanctumNonce <= handledSanctumNonceRef.current) return;
    handledSanctumNonceRef.current = openSanctumNonce;
    setElohimDismissed(false);
    if (activePage !== 'home' || loaded) {
      returnToWelcome();
    }
  }, [openSanctumNonce, activePage, loaded, returnToWelcome]);

  const [callHostMounted, setCallHostMounted] = useState(false);
  useEffect(() => {
    if (isCallOpen && !callHostMounted) {
      setCallHostMounted(true);
    }
  }, [isCallOpen, callHostMounted]);

  const [radioHostMounted, setRadioHostMounted] = useState(false);
  useEffect(() => {
    if ((isRadioOpen || isEarthOpen) && !radioHostMounted) {
      setRadioHostMounted(true);
    }
  }, [isRadioOpen, isEarthOpen, radioHostMounted]);

  const [cinemaDownloadHostMounted, setCinemaDownloadHostMounted] = useState(false);
  useEffect(() => {
    if (
      (isMoviesOpen || isSeriesOpen || isAnimeOpen || isCartoonOpen) &&
      !cinemaDownloadHostMounted
    ) {
      setCinemaDownloadHostMounted(true);
    }
  }, [isMoviesOpen, isSeriesOpen, isAnimeOpen, isCartoonOpen, cinemaDownloadHostMounted]);

  // Site-wide Maintenance flag (Admin bypasses automatically)
  const showGlobalMaintenance = !adminUser && siteControl.maintenanceGlobal;

  const paletteOpen = useCommandPaletteStore((s) => s.open);
  const [paletteMounted, setPaletteMounted] = useState(false);
  useEffect(() => {
    if (paletteOpen && !paletteMounted) {
      setPaletteMounted(true);
    }
  }, [paletteOpen, paletteMounted]);

  useGlobalHotkeys({ enabled: !showGlobalMaintenance });

  usePendingSongDeepLink(loaded, setLoaded, openMusic);
  useCloudPrefsSync();
  useCloudProgressHydrator();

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
                                                    : isVocalRemoverOpen
                                                      ? 'vocalRemover'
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
                                                  : activeOverlayId === 'vocalRemover'
                                                    ? { onClose: closeVocalRemover }
                                                    : activeOverlayId === 'aiMusic'
                                                      ? { onClose: closeAiMusic }
                                                      : activeOverlayId === 'aiStyleLab'
                                                        ? { onClose: closeAiStyleLab }
                                                        : activeOverlayId === 'admin'
                                                          ? { onClose: closeAdminCommandCenter }
                                                          : {};

  // Site-wide Maintenance & AI Studio Enforcers (Admin bypasses automatically)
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
      {adminUser && (
        <Suspense fallback={null}>
          <LazyAdminArchiveWindowHost />
        </Suspense>
      )}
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
          <Suspense fallback={null}>
            <LazyNowPlayingBridge />
          </Suspense>
          <Suspense fallback={null}>
            <LazyMusicEngineHost />
          </Suspense>
          {cinemaDownloadHostMounted && (
            <Suspense fallback={null}>
              <LazyCinemaDownloadHost />
            </Suspense>
          )}
        </>
      )}
      {radioHostMounted && <RadioNowPlayingBridgeHost />}
      {callHostMounted && (
        <Suspense fallback={null}>
          <LazyCallEngineHost />
        </Suspense>
      )}
      {paletteMounted && !showGlobalMaintenance && (
        <Suspense fallback={null}>
          <LazyGlobalCommandPalette />
        </Suspense>
      )}
      {!showGlobalMaintenance && !isAdminPageOpen && !isAutomatedEnv() && (
        <Suspense fallback={null}>
          <LazyFirstRunCoach />
        </Suspense>
      )}
      <LuminousFlashOverlay />
      {showGlobalMaintenance ? (
        <Suspense fallback={null}>
          <LazyMaintenanceScreen messageAr={siteControl.maintenanceMessageAr} />
        </Suspense>
      ) : isHiddenByAdminOrb ? (
        <Suspense fallback={null}>
          <LazyMaintenanceScreen
            sectionLabelAr="قسم غير متاح"
            messageAr="تم إخفاء هذا القسم مؤقتاً من قِبل الإدارة ولا يمكن الوصول إليه حالياً."
            onGoHome={() => navigateTo('home')}
          />
        </Suspense>
      ) : isSectionUnderMaintenance ? (
        <Suspense fallback={null}>
          <LazyMaintenanceScreen
            messageAr={siteControl.maintenanceMessageAr}
            sectionLabelAr={sectionMaintenanceLabel}
            onGoHome={() => navigateTo('home')}
          />
        </Suspense>
      ) : isStudioGloballyDisabled || isUserRestrictedAiStudio || isUserRestrictedChat ? (
        <Suspense fallback={null}>
          <LazyRestrictedStudioScreen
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
        </Suspense>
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
          {(() => {
            const hasSearchParam =
              typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).has('q');
            const showElohimEntry = !loaded && !elohimDismissed && !hasSearchParam;
            return (
              <SectionErrorBoundary
                sectionName={
                  showElohimEntry
                    ? 'ElohimConcierge'
                    : !loaded
                      ? isMobile
                        ? 'MobileWheelHome'
                        : 'DesktopWheelHome'
                      : 'MainHomeScreen'
                }
              >
                <Suspense fallback={<NlStagLoader variant="fullscreen" />}>
                  {showElohimEntry ? (
                    <LazyElohimConciergeScreen
                      onSkipToWheel={(alwaysSkip) => {
                        if (alwaysSkip) persistAlwaysSkipPreference(true);
                        setElohimDismissed(true);
                      }}
                      onDismissForNavigation={() => setElohimDismissed(true)}
                      onStartVoiceCall={() => {
                        setCallHostMounted(true);
                      }}
                    />
                  ) : !loaded && !hasSearchParam ? (
                    <LazyMobileWheelHomeScreen variant={isMobile ? 'mobile' : 'desktop'} />
                  ) : (
                    <LazyMainHomeScreen />
                  )}
                </Suspense>
              </SectionErrorBoundary>
            );
          })()}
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
