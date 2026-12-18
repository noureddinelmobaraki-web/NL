/**
 * NL Cosmic Liquid-Glass Solar Launcher
 * - Zero video decoders inside the launcher: all 8 central worlds + celestial white orbs +
 *   ancient Arabic manuscript core run on pre-placed procedural Canvas 2D engines.
 * - Switches cleanly between DesktopSolarLauncher (>= 900px) and MobileSolarLauncher (< 900px).
 * - Dispatches every destination (Home, Accounts, بيت اليوم, and all 26 orbital sections)
 *   immediately at T = 0ms under the global GPU-composited Luminous Flash overlay.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import '../../styles/components/launcher.css';
import '../../styles/components/liquid-glass.css';
import { useAuthOverlay, useAuthSession } from '../../context/AuthContext';
import { useAppActions } from '../../context/AppContext';
import { isAdmin } from '../../config/admin';
import { useSiteControlRuntime } from '../../features/adminCommandCenter/hooks/useSiteControlRuntime';
import { introAudioController } from '../../audio/introAudioController';
import { triggerLuminousFlash } from '../../transitions/luminousFlash';
import { supportsRefraction, useGlassTier } from './glass/useGlassTier';
import { initLauncherEngines, type CapsuleId } from './engines/engineRegistry';
import { ensureAnimatedIconStyles } from './icons/iconRegistry';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { LauncherHeader } from './LauncherHeader';
import { LauncherSound } from './LauncherSound';
import { DesktopSolarLauncher } from './DesktopSolarLauncher';
import { MobileSolarLauncher } from './MobileSolarLauncher';
import { DeepSpaceCanvas } from './DeepSpaceCanvas';
import { warmLauncherAction } from './launcher.prefetch';
import type { SolarDestinationAction, WarpStyle } from './solarCatalog';

const LazyProfileTethers = lazy(() =>
  import('./ProfileTethers').then((module) => ({ default: module.ProfileTethers })),
);

function readViewport() {
  if (typeof window === 'undefined') {
    return { w: 1440, h: 900 };
  }
  return { w: window.innerWidth, h: window.innerHeight };
}

export default function LauncherPage() {
  const { user } = useAuthSession();
  const { isProfileOpen, isAuthModalOpen } = useAuthOverlay();
  const app = useAppActions();
  const { hiddenSolarOrbs } = useSiteControlRuntime();
  const isAdminUser = isAdmin(user?.email);
  const modalOpen = isProfileOpen || isAuthModalOpen;
  const [tethersRequested, setTethersRequested] = useState(modalOpen);
  const [viewport, setViewport] = useState(readViewport);

  const glassTier = useGlassTier();
  const canRefract = glassTier === 'liquid' && supportsRefraction();
  const isMobileSolar = viewport.w < 900;

  // Boot procedural Canvas 2D engines & inject animated SVG icon CSS once
  useEffect(() => {
    initLauncherEngines();
    ensureAnimatedIconStyles();
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.scheherazade.id, GOOGLE_FONT_PRESETS.scheherazade.href);
  }, []);

  useEffect(() => {
    if (modalOpen) setTethersRequested(true);
  }, [modalOpen]);

  useEffect(() => {
    let timer: number | undefined;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = readViewport();
        setViewport((prev) => {
          if (prev.w === next.w && prev.h === next.h) return prev;
          if (prev.w < 900 && next.w === prev.w && Math.abs(next.h - prev.h) < 80) {
            return prev;
          }
          return next;
        });
      }, 100);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
    };
  }, []);

  const executeDestination = useCallback(
    (action: SolarDestinationAction) => {
      try {
        introAudioController.fadeOut(450);
      } catch {
        // Never allow audio state to block navigation
      }

      if (action.kind === 'home') {
        app.setTheme('midnight');
        app.setLoaded(true);
        return;
      }

      switch (action.handler) {
        case 'openMovies':
          app.openMovies();
          break;
        case 'openAnime':
          app.openAnime();
          break;
        case 'openCartoon':
          app.openCartoon();
          break;
        case 'openSharat':
          app.openSharat();
          break;
        case 'openTv':
          app.openTv();
          break;
        case 'openNoir':
          app.openNoir();
          break;
        case 'openCommercials':
          app.openCommercials();
          break;
        case 'openMusic':
          app.openMusic();
          break;
        case 'openMusicBattle':
          app.openMusicBattle();
          break;
        case 'openRadio':
          app.openRadio();
          break;
        case 'openEarth':
          app.openEarth();
          break;
        case 'openRoom':
          app.openRoom();
          break;
        case 'openLiquidAlbums':
          app.openLiquidGlass('sun');
          break;
        case 'openLiquidAudiobooks':
          app.openLiquidGlass('audiobooks');
          break;
        case 'openLiquidBooks':
          app.openLiquidGlass('books');
          break;
        case 'openLiquidX':
          app.openLiquidGlass('video');
          break;
        case 'openPoetry':
          app.openPoetry();
          break;
        case 'openQuran':
          app.openQuran();
          break;
        case 'openMagazines':
          app.openMagazines();
          break;
        case 'openManga':
          app.openManga();
          break;
        case 'openArtPhotos':
          app.openArt('photos');
          break;
        case 'openArtDrawings':
          app.openArt('drawings');
          break;
        case 'openArtAvatars':
          app.openArt('avatars');
          break;
        case 'openGames':
          app.openGames();
          break;
        case 'openSub':
          app.openSub();
          break;
        case 'openTxtToAudio':
          app.openTxtToAudio();
          break;
        case 'openAiImages':
          app.openAiImages();
          break;
        case 'openPhotoLab':
          app.openPhotoLab();
          break;
        case 'openChat':
          app.openChat();
          break;
        case 'openCall':
          app.openCall();
          break;
        case 'openConverter':
          app.openConverter();
          break;
        case 'openBgRe':
          app.openBgRe();
          break;
        case 'openVideoLab':
          app.openVideoLab();
          break;
        case 'openAudioLab':
          app.openAudioLab();
          break;
        case 'openDesignLab':
          app.openDesignLab();
          break;
        case 'openMotionLab':
          app.openMotionLab();
          break;
        case 'openVectorLab':
          app.openVectorLab();
          break;
        case 'openPdfLab':
          app.openPdfLab();
          break;
        case 'openDeckLab':
          app.openDeckLab();
          break;
        case 'openSheetLab':
          app.openSheetLab();
          break;
        case 'openWordLab':
          app.openWordLab();
          break;
        case 'openCadLab':
          app.openCadLab();
          break;
        case 'openThreeDLab':
          app.openThreeDLab();
          break;
        case 'openXp':
          app.openXp();
          break;
        case 'openRetro':
          app.openRetro();
          break;
        case 'openAccounts':
          app.openAccounts();
          break;
        case 'openAiVideo':
          app.openAiVideo();
          break;
        case 'openVoiceCloning':
          app.openVoiceCloning();
          break;
        case 'openVocalRemover':
          app.openVocalRemover();
          break;
        case 'openAiMusic':
          app.openAiMusic();
          break;
        case 'openAiStyleLab':
          app.openAiStyleLab();
          break;
      }

      app.setTheme('midnight');
      app.setLoaded(true);
    },
    [app],
  );

  const handleLaunch = useCallback(
    (
      action: SolarDestinationAction,
      _animId: CapsuleId,
      _warpStyle: WarpStyle,
      originX: number,
      originY: number,
    ) => {
      warmLauncherAction(action);
      triggerLuminousFlash({ originX, originY, source: 'launcher' });
      executeDestination(action);
    },
    [executeDestination],
  );

  return (
    <div
      className="nl-launcher-container nl-solar-root"
      id="nl-launcher"
      data-glass={glassTier}
      data-refract={canRefract ? '1' : '0'}
    >
      <DeepSpaceCanvas paused={modalOpen} />
      <div className="nl-solar-camera-zoom">
        {isMobileSolar ? (
          <MobileSolarLauncher
            viewportW={viewport.w}
            viewportH={viewport.h}
            paused={modalOpen}
            hiddenSolarOrbs={hiddenSolarOrbs}
            isAdminUser={isAdminUser}
            onLaunch={handleLaunch}
          />
        ) : (
          <DesktopSolarLauncher
            viewportW={viewport.w}
            viewportH={viewport.h}
            paused={modalOpen}
            hiddenSolarOrbs={hiddenSolarOrbs}
            isAdminUser={isAdminUser}
            onLaunch={handleLaunch}
          />
        )}
      </div>

      <LauncherHeader onLaunch={handleLaunch} />
      <LauncherSound />

      {tethersRequested ? (
        <Suspense fallback={null}>
          <LazyProfileTethers />
        </Suspense>
      ) : null}

      <footer className="nl-launcher-sign" aria-hidden="true">
        NOUREDDIN EL MOBARAKI
      </footer>
    </div>
  );
}
