/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { m } from 'framer-motion';
import { useEffect, useRef, useState, Suspense, lazy } from 'react';
import '../../styles/aero-theme.css';
import '../../styles/aero-redesign.css';
import '../../styles/components/manga.css';
import '../../styles/components/floating-buttons.css';
import '../../styles/components/hero.css';
import '../../styles/components/streaming.css';
import '../../styles/components/mobile-gallery.css';
import '../../transitions/genie.css';
import '../../styles/home-map.css';
import '../../styles/components/home-motion-system.css';
import '../../styles/components/home-polish.css';
import { SectionErrorBoundary } from '../SectionErrorBoundary';
import { LoadingScreen } from '../Loading/LoadingScreen';
import { SkeletonSection } from '../SkeletonSection';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import {
  CONFIG_ASSETS,
  containerVariants,
  ME_BIT_IMAGES,
} from './appConstants';
import { AppBackgroundFx } from './AppBackgroundFx';
import { AppNavGrid } from './AppNavGrid';
import { AppMobileNav } from './AppMobileNav';
import { LAUNCHER_ENABLED } from '../launcher/launcher.config';
import { useDeviceType } from '../../hooks/useDeviceType';
import { useResolvedTheme } from '../../hooks/useResolvedTheme';
import { useGalleryState } from '../../hooks/useGalleryState';
import { useAudioController } from '../../hooks/useAudioController';
import { useFadeInOnView } from '../../hooks/useFadeInOnView';
import { useAppBootEffects } from '../../hooks/useAppBootEffects';
import { AeroImageViewer } from '../AeroGallery/viewer/AeroImageViewer';
import { AeroGalleryHub, type AeroAlbum } from '../AeroGallery/AeroGalleryHub';
import { ButtonProvider } from '../layout/ButtonOrchestrator';
import { HeroSection } from '../sections/HeroSection';
import { HighlightsSection } from '../sections/HighlightsSection';
import { useTubeStore } from '../../features/youtube/tubeStore';
import SongVideoTether from '../../features/songVideo/SongVideoTether';
import { SongLyricsTether } from '../../features/songLyrics';
import { HomeInteractiveMap } from '../../home/HomeInteractiveMap';
import { StationLattice, type LatticeItem } from '../../home/StationLattice';
import { STREAMING_PLATFORMS, SOCIAL_CHANNELS } from '../../config/streaming';
import { SOCIAL_ICON_URLS } from '../../config/socialIcons';
import { getThemedImage, ASSETS } from '../../constants/assets';
import { audioManager } from '../../audio/audioManager';
import { FloatingControls } from '../layout/FloatingControls';
import {
  useAppActions,
  useAppNavigation,
  useAppThemeLang,
  useAppUi,
} from '../../context/AppContext';
import { isAutomatedEnv } from '../../utils/env';
import { MobileQAOverlay } from '../dev/MobileQAOverlay';
import SearchOverlay from '../../features/search/SearchOverlay';
import { useNavigationAudioRecovery } from '../../hooks/useNavigationAudioRecovery';
import { useNavigateSection } from '../../hooks/useNavigateSection';
import { usePlaybackHotkeys } from '../../hooks/usePlaybackHotkeys';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../../features/agentControl/pageCapabilityRegistry';

const MySongs = lazyWithRetry(
  () => import('../MySongs/MySongsPage').then((m) => ({ default: m.MySongs })),
  'MySongsPage',
);
const DrawingsPage = lazyWithRetry(
  () => import('../Drawings/DrawingsPage').then((m) => ({ default: m.DrawingsPage })),
  'DrawingsPage',
);
const ContactForm = lazyWithRetry(
  () => import('../Contact/ContactForm').then((m) => ({ default: m.ContactForm })),
  'ContactForm',
);
const DesktopWheelHomeScreen = lazyWithRetry(
  () =>
    import('../../features/mobileWheelHome/MobileWheelHomeScreen').then((m) => ({
      default: m.MobileWheelHomeScreen,
    })),
  'DesktopWheelHomeScreen',
);
const GallerySection = lazyWithRetry(
  () => import('../layout/GallerySection').then((m) => ({ default: m.GallerySection })),
  'GallerySection',
);
const YouTubePortal = lazy(() => import('../../features/youtube/YouTubePortal'));

export function MainHomeScreen() {
  const { isMobile, isTablet } = useDeviceType();
  useNavigationAudioRecovery();
  const { loaded } = useAppNavigation();
  const { activeSong, currentPage, ambientColor, audioIntent } = useAppUi();
  const { theme, setTheme } = useAppThemeLang();
  const {
    setLoaded,
    setActiveSong,
    setAmbientColor,
    setAudioIntent,
    openGames,
    openMovies,
    openTv,
    openRetro,
    openXp,
    openMusic,
    openAccounts,
  } = useAppActions();

  const navigateSection = useNavigateSection();
  const tubeOpen = useTubeStore((s) => s.open);
  const tubeVideoId = useTubeStore((s) => s.videoId);
  const openTube = useTubeStore((s) => s.openTube);
  const closeTube = useTubeStore((s) => s.closeTube);

  const resolvedTheme = useResolvedTheme();

  const songsRef = useFadeInOnView<HTMLElement>();
  const contactRef = useFadeInOnView<HTMLElement>();
  const drawingsRef = useFadeInOnView<HTMLElement>();

  const {
    isGalleryOpen,
    setIsGalleryOpen,
    isLensGalleryOpen,
    selectedImageIndex,
    setSelectedImageIndex,
    openLens,
    closeLens,
    getActiveContext,
  } = useGalleryState();
  const [hubAlbum, setHubAlbum] = useState<AeroAlbum | null>(null);
  const [hasSearchQuery, setHasSearchQuery] = useState<boolean>(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('q'),
  );

  useEffect(() => {
    const syncSearchParam = () => {
      setHasSearchQuery(new URLSearchParams(window.location.search).has('q'));
    };
    window.addEventListener('popstate', syncSearchParam);
    return () => window.removeEventListener('popstate', syncSearchParam);
  }, []);

  const activeModalContext = getActiveContext() || 'page';
  const isAnyModalOpen = getActiveContext() !== null;
  const isAutomated = isAutomatedEnv();

  const {
    audioRef,
    isPlaying,
    toggleAudio,
    handleSongPlay,
    handleSongStop,
    handleGalleryOpen,
    handleGalleryClose,
    ensureMeBitLoaded,
  } = useAudioController({
    isLensGalleryOpen,
    isGalleryOpen,
    theme,
    audioIntent,
    setAudioIntent,
    loaded,
    setIsGalleryOpen,
    setSelectedImageIndex,
  });

  usePlaybackHotkeys(toggleAudio, activeSong);
  const { scrollToSection } = useAppBootEffects(isMobile);

  const homeRef = useRef({
    loaded,
    isPlaying,
    activeSong,
    toggleAudio,
    scrollToSection,
    openLens,
    handleGalleryOpen,
  });
  homeRef.current = {
    loaded,
    isPlaying,
    activeSong,
    toggleAudio,
    scrollToSection,
    openLens,
    handleGalleryOpen,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('home', () => {
      const s = homeRef.current;
      return {
        loaded: s.loaded,
        bgMusicPlaying: s.isPlaying,
        activeSongTitle: s.activeSong?.title ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('home', (command, params = {}) => {
      const s = homeRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Home screen state read.',
            data: {
              loaded: s.loaded,
              bgMusicPlaying: s.isPlaying,
              activeSongTitle: s.activeSong?.title ?? null,
            },
          };
        case 'scroll_station': {
          const station = String(params.station || '').trim();
          if (!station) return { ok: false, message: 'station is required.' };
          s.scrollToSection(station);
          return { ok: true, message: `Scrolled to ${station} section.` };
        }
        case 'scroll_top':
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return { ok: true, message: 'Scrolled to top of home screen.' };
        case 'set_bg_music': {
          const want = Boolean(params.playing);
          if (want !== s.isPlaying) s.toggleAudio();
          return { ok: true, message: `Background music playing=${want}.` };
        }
        case 'open_gallery_tab': {
          if (params.tab === 'lens') s.openLens();
          else s.handleGalleryOpen();
          return { ok: true, message: `Opened gallery tab: ${String(params.tab || 'mebit')}.` };
        }
        default:
          return { ok: false, message: `Unknown home command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const streamingItems: LatticeItem[] = STREAMING_PLATFORMS.map((p) => ({
    id: p.id,
    label: p.name,
    href: p.url,
    color: p.color,
    content: (
      <img
        className="nl-lattice-img"
        src={SOCIAL_ICON_URLS[p.id]}
        alt=""
        width={250}
        height={250}
        loading="lazy"
        decoding="async"
      />
    ),
  }));
  const socialItems: LatticeItem[] = SOCIAL_CHANNELS.map((s) => ({
    id: s.id,
    label: s.name,
    href: s.url,
    color: s.color,
    content: (
      <img
        className="nl-lattice-img"
        src={SOCIAL_ICON_URLS[s.id]}
        alt=""
        width={250}
        height={250}
        loading="lazy"
        decoding="async"
      />
    ),
  }));

  return (
    <ButtonProvider>
      <AppBackgroundFx
        resolvedTheme={resolvedTheme}
        ambientColor={ambientColor}
        heroBgUrl={getThemedImage('heroBg', resolvedTheme)}
      />

      <a href="#main-content" className="skip-to-content">
        <span lang="ar">تخطَّ إلى المحتوى</span> / <span lang="en">Skip to main content</span>
      </a>

      {loaded && (
        <FloatingControls
          isPlaying={isPlaying}
          isMobile={isMobile}
          isTablet={isTablet}
          theme={theme}
          activeSong={activeSong}
          activeCardId={activeSong?.id ?? null}
          onToggleAudio={toggleAudio}
          onThemeChange={setTheme}
          isAnyModalOpen={isAnyModalOpen}
          activeModalContext={activeModalContext}
        />
      )}

      {!loaded &&
        (LAUNCHER_ENABLED ? (
          <Suspense fallback={null}>
            <DesktopWheelHomeScreen variant={isMobile ? 'mobile' : 'desktop'} />
          </Suspense>
        ) : (
          <LoadingScreen
            onComplete={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) {
                setAudioIntent('user-playing');
              }
              setLoaded(true);
            }}
            onEnterGames={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openGames();
            }}
            onEnterCinema={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openMovies();
            }}
            onEnterTv={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openTv();
            }}
            onEnterRetro={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openRetro();
            }}
            onEnterXp={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openXp();
            }}
            onEnterMusic={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openMusic();
            }}
            onEnterAccounts={(chosenTheme, musicConsent) => {
              setTheme(chosenTheme);
              if (musicConsent) setAudioIntent('user-playing');
              setLoaded(true);
              openAccounts();
            }}
          />
        ))}

      <audio id="bg-audio" ref={audioRef} loop preload="none" crossOrigin="anonymous" aria-hidden="true" />

      {loaded && (
        <div
          style={{
            opacity: loaded ? 1 : 0,
            visibility: loaded ? 'visible' : 'hidden',
            transition: isAutomated ? 'none' : 'opacity 500ms ease-in',
          }}
        >
          <div className="min-h-screen min-h-[100dvh] w-full relative flex flex-col items-center py-10 px-4 sm:px-8 md:px-10 lg:px-10 overflow-x-hidden">
            <AeroImageViewer
              open={isGalleryOpen || isLensGalleryOpen}
              album={isLensGalleryOpen ? 'lens' : 'mebit'}
              images={isLensGalleryOpen ? ASSETS.profile.lens : ME_BIT_IMAGES}
              startIndex={selectedImageIndex ?? 0}
              onClose={() => {
                if (isLensGalleryOpen) closeLens();
                else handleGalleryClose();
              }}
            />

            {hubAlbum !== null && (
              <AeroGalleryHub
                album={hubAlbum}
                meBitImages={ME_BIT_IMAGES}
                lensImages={ASSETS.profile.lens}
                isGalleryOpen={isGalleryOpen}
                isLensGalleryOpen={isLensGalleryOpen}
                onSwitchAlbum={setHubAlbum}
                onClose={() => {
                  setHubAlbum(null);
                  handleGalleryClose();
                  closeLens();
                }}
                onOpenMeBit={handleGalleryOpen}
                onOpenLens={(index?: number) => openLens(index ?? 0)}
                onPrefetchMeBit={ensureMeBitLoaded}
              />
            )}

            <m.div
              variants={containerVariants}
              initial={isAutomated ? 'visible' : 'hidden'}
              animate="visible"
              className="relative z-10 w-full max-w-7xl flex flex-col gap-14"
              style={{
                paddingBottom:
                  isMobile || isTablet
                    ? 'calc(var(--mobile-nav-height, 76px) + env(safe-area-inset-bottom, 0px) + 24px)'
                    : undefined,
              }}
            >
              {!isMobile && (
                <AppNavGrid
                  resolvedTheme={resolvedTheme}
                  onScrollToSection={scrollToSection}
                  onOpenLens={() => setHubAlbum('lens')}
                />
              )}

              <div id="main-content" className="flex flex-col gap-14" tabIndex={-1}>
                <HomeInteractiveMap
                  stations={[
                    { id: 'profile', node: <HeroSection /> },
                    {
                      id: 'streaming',
                      node: (
                        <div className="nl-home-hub">
                          <StationLattice items={streamingItems} lite={false} cordId="streaming-hub" />
                          <StationLattice items={socialItems} lite={false} cordId="social-hub" />
                        </div>
                      ),
                    },
                    {
                      id: 'highlights',
                      node: (
                        <HighlightsSection
                          vaultPlaylistCoverUrl={CONFIG_ASSETS.vaultPlaylistCover}
                          youtubeHighlightsBgUrl={CONFIG_ASSETS.youtubeHighlightsBg}
                          onOpenTube={() => openTube()}
                        />
                      ),
                    },
                    {
                      id: 'gallery',
                      node: (
                        <div className="nl-home-hub">
                          <Suspense fallback={<SkeletonSection type="drawings" />}>
                            <GallerySection
                              resolvedTheme={resolvedTheme}
                              onGalleryOpen={() => setHubAlbum('mebit')}
                              onLensOpen={() => setHubAlbum('lens')}
                              onPrefetchMeBit={ensureMeBitLoaded}
                            />
                          </Suspense>
                        </div>
                      ),
                    },
                    {
                      id: 'songs',
                      node: (
                        <section ref={songsRef} className="fade-in-section nl-home-songs" aria-label="My Favorite Songs">
                          <SectionErrorBoundary sectionName="MySongs">
                            <Suspense fallback={<SkeletonSection type="songs" />}>
                              <MySongs
                                onSongPlay={handleSongPlay}
                                onSongStop={handleSongStop}
                                onActiveSongChange={setActiveSong}
                                onAmbientColorChange={setAmbientColor}
                              />
                            </Suspense>
                          </SectionErrorBoundary>
                        </section>
                      ),
                    },
                    {
                      id: 'contact',
                      node: (
                        <section
                          id="contact-section"
                          ref={contactRef}
                          className="fade-in-section"
                          aria-label="Contact Me"
                        >
                          <SectionErrorBoundary sectionName="ContactForm">
                            <Suspense fallback={<SkeletonSection type="contact" />}>
                              <ContactForm />
                            </Suspense>
                          </SectionErrorBoundary>
                        </section>
                      ),
                    },
                    {
                      id: 'drawings',
                      bare: true,
                      node: (
                        <section
                          id="drawings-section"
                          ref={drawingsRef}
                          className="fade-in-section"
                          aria-label="My Drawings"
                        >
                          <SectionErrorBoundary sectionName="DrawingsPage">
                            <Suspense fallback={<SkeletonSection type="drawings" />}>
                              <DrawingsPage onSongPlay={handleSongPlay} />
                            </Suspense>
                          </SectionErrorBoundary>
                        </section>
                      ),
                    },
                  ]}
                />
              </div>
            </m.div>
          </div>
        </div>
      )}

      {loaded && (
        <AppMobileNav
          isMobile={isMobile}
          isTablet={isTablet}
          currentPage={currentPage}
          isBgPlaying={isPlaying}
          onNavigate={navigateSection}
          onToggleBg={() => {
            if (isPlaying) {
              audioManager.pause('bg');
              setAudioIntent('user-paused');
            } else {
              setAudioIntent('user-playing');
              audioManager.unpauseBg();
            }
          }}
        />
      )}
      {tubeOpen ? (
        <Suspense fallback={null}>
          <YouTubePortal open={tubeOpen} initialVideoId={tubeVideoId ?? undefined} onClose={closeTube} />
        </Suspense>
      ) : null}
      <SongVideoTether />
      <SongLyricsTether />
      {hasSearchQuery ? (
        <SearchOverlay
          onClose={() => {
            const p = new URLSearchParams(window.location.search);
            p.delete('q');
            const qs = p.toString();
            window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
            setHasSearchQuery(false);
            window.dispatchEvent(new Event('popstate'));
          }}
        />
      ) : null}
      {import.meta.env.DEV && <MobileQAOverlay />}
    </ButtonProvider>
  );
}
