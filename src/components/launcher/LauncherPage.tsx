/**
 * NL Cosmic Liquid-Glass Solar Launcher
 * - Zero video decoders inside the launcher: all 8 central worlds + celestial white orbs +
 *   ancient Arabic manuscript core run on pre-placed procedural Canvas 2D engines.
 * - Switches cleanly between DesktopSolarLauncher (>= 900px) and MobileSolarLauncher (< 900px).
 * - Dispatches every destination (Home, Accounts, بيت اليوم, and all 26 orbital sections)
 *   through the seamless additive WarpTransition with CameraZoom acceleration to 5.6x.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import { introAudioController } from '../../audio/introAudioController';
import { supportsRefraction, useGlassTier } from './glass/useGlassTier';
import { initLauncherEngines, type CapsuleId } from './engines/engineRegistry';
import { ensureAnimatedIconStyles } from './icons/iconRegistry';
import { LauncherHeader } from './LauncherHeader';
import { LauncherSound } from './LauncherSound';
import { DesktopSolarLauncher } from './DesktopSolarLauncher';
import { MobileSolarLauncher } from './MobileSolarLauncher';
import { DeepSpaceCanvas } from './DeepSpaceCanvas';
import { WarpTransition, type WarpPayload } from './WarpTransition';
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
  const { isProfileOpen, isAuthModalOpen } = useAuth();
  const app = useAppContext();
  const modalOpen = isProfileOpen || isAuthModalOpen;
  const [tethersRequested, setTethersRequested] = useState(modalOpen);
  const [viewport, setViewport] = useState(readViewport);
  const [warp, setWarp] = useState<WarpPayload | null>(null);

  const glassTier = useGlassTier();
  const canRefract = glassTier === 'liquid' && supportsRefraction();
  const isMobileSolar = viewport.w < 900;

  // Boot procedural Canvas 2D engines & inject animated SVG icon CSS once
  useEffect(() => {
    initLauncherEngines();
    ensureAnimatedIconStyles();
  }, []);

  useEffect(() => {
    if (modalOpen) setTethersRequested(true);
  }, [modalOpen]);

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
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
        case 'openMagazines':
          app.openMagazines();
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
        case 'openVidEdit':
          app.openVidEdit();
          break;
        case 'openDesign':
          app.openDesign();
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
      }

      app.setTheme('midnight');
      app.setLoaded(true);
    },
    [app],
  );

  const handleLaunch = useCallback(
    (
      action: SolarDestinationAction,
      animId: CapsuleId,
      warpStyle: WarpStyle,
      originX: number,
      originY: number,
    ) => {
      if (warp) return;

      // T=0ms: immediately warm the destination lazy JS chunk during the warp animation
      warmLauncherAction(action);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        executeDestination(action);
        return;
      }

      setWarp({
        animId,
        warpStyle,
        originX,
        originY,
        onPeak: () => {
          if (typeof document === 'undefined' || !document.body) {
            executeDestination(action);
            return;
          }

          // Spawn a self-cleaning pure-white dissolve veil on document.body so the peak
          // white flash survives LauncherPage unmounting and melts silkily over the target page.
          const veil = document.createElement('div');
          veil.setAttribute('aria-hidden', 'true');
          veil.style.cssText =
            'position: fixed; inset: 0; background: #ffffff; opacity: 1; z-index: 99999; pointer-events: none; transition: opacity 360ms cubic-bezier(0.22, 1, 0.36, 1);';
          document.body.appendChild(veil);

          try {
            executeDestination(action);
          } finally {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                veil.style.opacity = '0';
                window.setTimeout(() => {
                  veil.remove();
                }, 400);
              });
            });
          }
        },
      });
    },
    [warp, executeDestination],
  );

  const handleWarpComplete = useCallback(() => {
    setWarp(null);
  }, []);

  return (
    <div
      className="nl-launcher-container nl-solar-root"
      id="nl-launcher"
      data-glass={glassTier}
      data-refract={canRefract ? '1' : '0'}
      data-warping={warp ? 'true' : 'false'}
    >
      <DeepSpaceCanvas />
      <div className={`nl-solar-camera-zoom${warp ? ' is-warping' : ''}`}>
        {isMobileSolar ? (
          <MobileSolarLauncher
            viewportW={viewport.w}
            viewportH={viewport.h}
            paused={false}
            warpOrigin={warp ? { x: warp.originX, y: warp.originY } : null}
            onLaunch={handleLaunch}
          />
        ) : (
          <DesktopSolarLauncher
            viewportW={viewport.w}
            viewportH={viewport.h}
            paused={false}
            warpOrigin={warp ? { x: warp.originX, y: warp.originY } : null}
            onLaunch={handleLaunch}
          />
        )}
      </div>

      <LauncherHeader onLaunch={handleLaunch} />
      <LauncherSound />

      <WarpTransition warp={warp} onComplete={handleWarpComplete} />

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
