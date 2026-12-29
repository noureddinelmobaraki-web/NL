import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { introAudioController } from '../../audio/introAudioController';
import { useIntroMusic } from '../../hooks/useIntroMusic';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../context/AuthContext';
import { useAppActions } from '../../context/AppContext';
import type { OpenHandler } from '../../components/launcher/graph.config';
import { warmLauncherAction } from '../../components/launcher/launcher.prefetch';
import { triggerLuminousFlash } from '../../transitions/luminousFlash';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { usePageSkinBackground } from '../shared/pageBackgroundsClient';
import { WheelChromeHud } from './WheelChromeHud';
import { MobileWheelAllWorldsSheet } from './MobileWheelAllWorldsSheet';
import { MobileWheelSearchSheet } from './MobileWheelSearchSheet';
import { type MobileWheelItem } from './mobileWheelCatalog';
import { useMobileWheelNavigation } from './useMobileWheelNavigation';
import { playLaunchChord, playWheelNote } from './wheelAudioEngine';
import { SpatialWheel3DCanvas } from './wheel3d/SpatialWheel3DCanvas';
import './mobileWheelHome.css';
import './wheelChromeHud.css';
import './wheelNegativeGlass.css';
import './worldSkinPreviews.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import { useElohimMediaStageStore } from '../elohimConcierge/elohimMediaStageStore';
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';

const DESKTOP_SPLIT_MEDIA_QUERY = '(min-width: 900px)';

function useDesktopSplitViewport(): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(DESKTOP_SPLIT_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(DESKTOP_SPLIT_MEDIA_QUERY);
    const update = () => setMatches(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return matches;
}

export interface MobileWheelHomeScreenProps {
  variant?: 'mobile' | 'desktop';
  mode?: 'home' | 'overlay';
  isOverlayOpen?: boolean;
  onCloseOverlay?: (options?: { navigated?: boolean }) => void;
}

export const MobileWheelHomeScreen = memo(function MobileWheelHomeScreen({
  variant = 'mobile',
  mode = 'home',
  isOverlayOpen = true,
  onCloseOverlay,
}: MobileWheelHomeScreenProps) {
  const isOverlay = mode === 'overlay';
  const isInteractive = !isOverlay || isOverlayOpen;
  const isDesktopSplit = useDesktopSplitViewport();
  const isDesktop = isDesktopSplit || variant === 'desktop';

  const auth = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const app = useAppActions();
  const { isIntroPlaying, toggleIntro } = useIntroMusic(0.6);
  const { slices, isAdminUser, hiddenSolarOrbs, openDestination, openAccounts } =
    useMobileWheelNavigation();
  const { background: welcomeBackground } = usePageSkinBackground('welcome-wheel');

  const [activeIdx, setActiveIdx] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [allWorldsOpen, setAllWorldsOpen] = useState(false);
  const [webglReady, setWebglReady] = useState(false);
  const [isWorldOpen, setIsWorldOpen] = useState(false);
  const [closeWorldSignal, setCloseWorldSignal] = useState(0);

  const safeActiveIdx = slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0;
  const activeSlice = slices[safeActiveIdx] ?? null;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeIdxRef = useRef(safeActiveIdx);
  activeIdxRef.current = safeActiveIdx;
  const soundEnabledRef = useRef(true);
  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  const warmedHandlersRef = useRef<Set<OpenHandler>>(new Set());

  const hiddenOrbSet = useMemo(() => new Set(hiddenSolarOrbs), [hiddenSolarOrbs]);

  // Reset sub-sheets whenever kept-warm Dynamic Island overlay closes
  useEffect(() => {
    if (isOverlay && !isOverlayOpen) {
      setSearchOpen(false);
      setSearchQuery('');
      setAllWorldsOpen(false);
    }
  }, [isOverlay, isOverlayOpen]);

  const wheelRef = useRef({
    slices,
    safeActiveIdx,
    activeSlice,
    searchOpen,
    allWorldsOpen,
    isIntroPlaying,
    toggleIntro,
    openDestination,
    app,
  });
  wheelRef.current = {
    slices,
    safeActiveIdx,
    activeSlice,
    searchOpen,
    allWorldsOpen,
    isIntroPlaying,
    toggleIntro,
    openDestination,
    app,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('welcome', () => {
      const s = wheelRef.current;
      return {
        activeSliceId: s.activeSlice?.id ?? null,
        activeIndex: s.safeActiveIdx,
        slices: s.slices.map((sl) => sl.id),
        searchOpen: s.searchOpen,
        allWorldsOpen: s.allWorldsOpen,
        introPlaying: s.isIntroPlaying,
      };
    });

    const unregisterHandler = registerPageCommandHandler('welcome', (command, params = {}) => {
      const s = wheelRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Welcome wheel state read.',
            data: {
              activeSliceId: s.activeSlice?.id ?? null,
              searchOpen: s.searchOpen,
              allWorldsOpen: s.allWorldsOpen,
              introPlaying: s.isIntroPlaying,
            },
          };
        case 'select_slice': {
          const target = String(params.slice || '').trim().toLowerCase();
          const idx = s.slices.findIndex((sl) => sl.id.toLowerCase() === target);
          if (idx < 0) return { ok: false, message: `Slice not found: ${target}` };
          setActiveIdx(idx);
          return { ok: true, message: `Selected wheel slice ${s.slices[idx].id}.` };
        }
        case 'open_sheet': {
          const sheet = String(params.sheet || '');
          if (sheet === 'all_worlds') {
            setSearchOpen(false);
            setAllWorldsOpen(true);
            return { ok: true, message: 'Opened all worlds sheet.' };
          }
          if (sheet === 'search') {
            setAllWorldsOpen(false);
            setSearchOpen(true);
            return { ok: true, message: 'Opened launcher search.' };
          }
          setAllWorldsOpen(false);
          setSearchOpen(false);
          return { ok: true, message: 'Closed launcher sheets.' };
        }
        case 'set_intro_music': {
          const want = Boolean(params.playing);
          if (want !== s.isIntroPlaying) s.toggleIntro();
          return { ok: true, message: `Intro music playing=${want}.` };
        }
        case 'go_classic_home':
          s.app.setLoaded(true);
          return { ok: true, message: 'Entered classic home screen.' };
        case 'launch_app': {
          const pageId = String(params.pageId || '').trim().toLowerCase();
          for (const sl of s.slices) {
            const match = sl.items.find(
              (it) => it.id.toLowerCase() === pageId || it.handler.toLowerCase() === pageId,
            );
            if (match) {
              s.openDestination(match.handler);
              return { ok: true, message: `Launched ${match.id}.` };
            }
          }
          return { ok: false, message: `App not found on welcome wheel: ${pageId}` };
        }
        default:
          return { ok: false, message: `Unknown welcome command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const warmHandlerOnce = useCallback((handler: OpenHandler) => {
    if (warmedHandlersRef.current.has(handler)) return;
    warmedHandlersRef.current.add(handler);
    warmLauncherAction({ kind: 'open', handler });
  }, []);

  const warmItem = useCallback(
    (item: MobileWheelItem) => warmHandlerOnce(item.handler),
    [warmHandlerOnce],
  );

  const launchItem = useCallback(
    (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => {
      onCloseOverlay?.({ navigated: true });
      playLaunchChord(soundEnabledRef.current);
      try {
        introAudioController.fadeOut(450);
      } catch {
        /* never block navigation */
      }
      triggerLuminousFlash({
        originX: typeof origin?.clientX === 'number' ? origin.clientX : undefined,
        originY: typeof origin?.clientY === 'number' ? origin.clientY : undefined,
        source: 'launcher',
      });
      openDestination(item.handler);
    },
    [onCloseOverlay, openDestination],
  );

  const handleActiveIdxChange = useCallback((nextIdx: number) => {
    const count = slicesRef.current.length;
    if (count === 0) return;
    const bounded = ((nextIdx % count) + count) % count;
    if (bounded !== activeIdxRef.current) {
      activeIdxRef.current = bounded;
      setActiveIdx(bounded);
      playWheelNote(bounded, soundEnabledRef.current);
    }
  }, []);

  useEffect(() => {
    if (isOverlay) return;
    document.documentElement.setAttribute('data-mobile-wheel-home', 'true');
    return () => {
      document.documentElement.removeAttribute('data-mobile-wheel-home');
    };
  }, [isOverlay]);

  // Escape handling for inner sheets & Dynamic Island overlay (capture phase so outer NotchIsland doesn't steal Escape)
  useEffect(() => {
    if (!isInteractive) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (searchOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setSearchOpen(false);
        setSearchQuery('');
      } else if (allWorldsOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setAllWorldsOpen(false);
      } else if (isWorldOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setCloseWorldSignal((n) => n + 1);
      } else if (isOverlay) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseOverlay?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [allWorldsOpen, isInteractive, isOverlay, isWorldOpen, onCloseOverlay, searchOpen]);

  // Keyboard navigation (ArrowLeft / ArrowRight + 1-9 instant launch of items in active world)
  useEffect(() => {
    if (!isInteractive || searchOpen || allWorldsOpen) return;

    const stepSlice = (delta: 1 | -1) => {
      const count = slicesRef.current.length;
      if (count === 0) return;
      handleActiveIdxChange((activeIdxRef.current + delta + count) % count);
    };

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepSlice(1);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepSlice(-1);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const slot = Number.parseInt(e.key, 10) - 1;
        const currentSlice = slicesRef.current[activeIdxRef.current];
        const targetItem = currentSlice?.items[slot];
        if (targetItem) {
          e.preventDefault();
          launchItem(targetItem);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allWorldsOpen, handleActiveIdxChange, isInteractive, launchItem, searchOpen]);

  const handleOpenClassicHome = useCallback(() => {
    onCloseOverlay?.({ navigated: true });
    playLaunchChord(soundEnabledRef.current);
    try {
      introAudioController.fadeOut(450);
    } catch {
      /* never block navigation */
    }
    app.openMainHome();
  }, [app, onCloseOverlay]);

  const handleOpenElohimSanctum = useCallback(() => {
    onCloseOverlay?.({ navigated: true });
    playLaunchChord(soundEnabledRef.current);
    try {
      introAudioController.fadeOut(450);
    } catch {
      /* never block navigation */
    }
    useElohimMediaStageStore.getState().requestOpenSanctum();
  }, [onCloseOverlay]);

  const handleAccountsClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      onCloseOverlay?.({ navigated: true });
      playLaunchChord(soundEnabledRef.current);
      try {
        introAudioController.fadeOut(450);
      } catch {
        /* never block navigation */
      }
      triggerLuminousFlash({ originX: e.clientX, originY: e.clientY, source: 'launcher' });
      openAccounts();
    },
    [onCloseOverlay, openAccounts],
  );

  const handleHotlineAction = useCallback(() => {
    onCloseOverlay?.({ navigated: true });
    try {
      introAudioController.fadeOut(450);
    } catch {
      /* never block navigation */
    }
    if (typeof app.openCall === 'function') {
      app.openCall();
    } else {
      openDestination('openCall');
    }
  }, [app, onCloseOverlay, openDestination]);

  const handleProfileAction = useCallback(() => {
    onCloseOverlay?.({ navigated: true });
    if (auth?.user) {
      authActions?.openProfile();
    } else {
      authActions?.openAuthModal();
    }
  }, [auth?.user, authActions, onCloseOverlay]);

  const handleAdminClick = useCallback(() => {
    if (!isAdminUser) return;
    onCloseOverlay?.({ navigated: true });
    playLaunchChord(soundEnabledRef.current);
    try {
      introAudioController.fadeOut(450);
    } catch {
      /* never block navigation */
    }
    app.openAdminCommandCenter();
    app.setTheme('midnight');
    app.setLoaded(true);
  }, [isAdminUser, onCloseOverlay, app]);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery('');
  }, []);

  const totalDestinations = useMemo(
    () => slices.reduce((sum, slice) => sum + slice.items.length, 0),
    [slices],
  );

  const { wheelHudStyle } = useSiteControlRuntime();
  const isSheetOpen = searchOpen || allWorldsOpen;

  return (
    <div
      ref={rootRef}
      className={`mwh-root mwh-3d-optical${isDesktop ? ' mwh-desktop' : ''}${isDesktopSplit ? ' mwh-split-mode' : ' mwh-mobile-drawer-mode'}${isOverlay ? ' mwh-overlay-mode' : ''}`}
      data-variant={isDesktopSplit ? 'desktop' : 'mobile'}
      data-mode={mode}
      data-wheel-hud-style={wheelHudStyle}
      data-modal-open={isSheetOpen ? 'true' : undefined}
      aria-label={
        isOverlay ? 'NL World Switcher' : isDesktop ? 'NL Radial Worlds Home' : 'NL Mobile Radial Home'
      }
    >
      {!isOverlay && !webglReady && (
        <PageSkinBackdrop
          pageId="welcome-wheel"
          variant="welcome-wheel-obsidian"
          paused={isSheetOpen}
        />
      )}

      <WheelChromeHud
        isOverlay={isOverlay}
        isInteractive={isInteractive}
        isAdminUser={isAdminUser}
        allWorldsOpen={allWorldsOpen}
        searchOpen={searchOpen}
        totalDestinations={totalDestinations}
        isIntroPlaying={isIntroPlaying}
        onOpenAllWorlds={() => setAllWorldsOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onToggleIntro={toggleIntro}
        onOpenHotline={handleHotlineAction}
        onOpenClassicHome={handleOpenClassicHome}
        onOpenElohimSanctum={handleOpenElohimSanctum}
        onWarmAccounts={() => warmHandlerOnce('openAccounts')}
        onOpenAccounts={handleAccountsClick}
        onOpenProfile={handleProfileAction}
        onOpenAdmin={handleAdminClick}
      />

      <main className="mwh-orbital-layout mwh-orbital-layout--3d" aria-hidden={isSheetOpen || undefined}>
        <SpatialWheel3DCanvas
          slices={slices}
          activeIdx={safeActiveIdx}
          onActiveIdxChange={handleActiveIdxChange}
          isDesktop={isDesktop}
          isOverlay={isOverlay}
          isInteractive={isInteractive}
          paused={isSheetOpen}
          isAdminUser={isAdminUser}
          hiddenOrbSet={hiddenOrbSet}
          backgroundEntry={welcomeBackground}
          onWarmItem={warmItem}
          onLaunchItem={launchItem}
          onCloseOverlay={onCloseOverlay}
          onWebglReadyChange={setWebglReady}
          onWorldOpenChange={setIsWorldOpen}
          closeWorldSignal={closeWorldSignal}
        />
      </main>

      {activeSlice && (
        <div className="sr-only" aria-live="polite">
          {activeSlice.title} ({activeSlice.items.length})
        </div>
      )}

      {searchOpen && (
        <MobileWheelSearchSheet
          slices={slices}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          onClose={handleCloseSearch}
          isAdminUser={isAdminUser}
          hiddenOrbSet={hiddenOrbSet}
          onWarmItem={warmItem}
          onLaunchItem={launchItem}
        />
      )}

      {allWorldsOpen && (
        <MobileWheelAllWorldsSheet
          slices={slices}
          onClose={() => setAllWorldsOpen(false)}
          isAdminUser={isAdminUser}
          hiddenOrbSet={hiddenOrbSet}
          onWarmItem={warmItem}
          onLaunchItem={launchItem}
        />
      )}
    </div>
  );
});
