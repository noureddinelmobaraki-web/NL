import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Home,
  LayoutGrid,
  Phone,
  Search,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { introAudioController } from '../../audio/introAudioController';
import { useIntroMusic } from '../../hooks/useIntroMusic';
import { useAuthOptional } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import type { OpenHandler } from '../../components/launcher/graph.config';
import { warmLauncherAction } from '../../components/launcher/launcher.prefetch';
import { triggerLuminousFlash } from '../../transitions/luminousFlash';
import { MoireBackdropCanvas } from './MoireBackdropCanvas';
import { MobileWheelAllWorldsSheet } from './MobileWheelAllWorldsSheet';
import { MobileWheelIcon } from './MobileWheelIcon';
import { MobileWheelSearchSheet } from './MobileWheelSearchSheet';
import {
  buildCrimsonBrushSwipe,
  buildPaintedHubPaths,
  buildPaintedWedgeData,
  polar,
  type CrimsonBrushSwipeData,
  type PaintedWedgeData,
} from './painterlyGeometry';
import { type MobileWheelItem, type MobileWheelSlice } from './mobileWheelCatalog';
import { useMobileWheelNavigation } from './useMobileWheelNavigation';
import { shortestAngleTarget, useMobileWheelSpring } from './useMobileWheelSpring';
import { playExpandSound, playLaunchChord, playWheelNote } from './wheelAudioEngine';
import { WorldWheelSkinDefs } from './WorldWheelSkinDefs';
import { WORLD_SKIN_META, resolveItemSkin, resolveSliceSkin } from './worldSkinPreviews';
import './mobileWheelHome.css';
import './worldSkinPreviews.css';

const WHEEL_VIEW_HALF = 170;
const WHEEL_VIEW_SIZE = WHEEL_VIEW_HALF * 2;
const WEDGE_INNER_R = 62;
const WEDGE_OUTER_R = 148;
const WEDGE_ICON_R = 104;
const CRIMSON_ARC_R = 152;
const HUB_RADIUS = 54;
const DESKTOP_SPLIT_MEDIA_QUERY = '(min-width: 900px)';

interface SliceGeometry {
  slice: MobileWheelSlice;
  index: number;
  iconLeftPct: number;
  iconTopPct: number;
  wedge: PaintedWedgeData;
  crimson: CrimsonBrushSwipeData;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) + 17;
}

function buildSliceGeometries(slices: readonly MobileWheelSlice[]): readonly SliceGeometry[] {
  const count = slices.length;
  if (count === 0) return [];
  const sliceDeg = 360 / count;
  const gapDeg = count > 1 ? 3.2 : 0;

  return slices.map((slice, index) => {
    const midDeg = -90 + index * sliceDeg;
    const startDeg = midDeg - sliceDeg * 0.5 + gapDeg * 0.5;
    const endDeg = midDeg + sliceDeg * 0.5 - gapDeg * 0.5;
    const [ix, iy] = polar(WEDGE_ICON_R, midDeg);
    const seedBase = hashSeed(slice.id) + index * 97;

    return {
      slice,
      index,
      iconLeftPct: ((ix + WHEEL_VIEW_HALF) / WHEEL_VIEW_SIZE) * 100,
      iconTopPct: ((iy + WHEEL_VIEW_HALF) / WHEEL_VIEW_SIZE) * 100,
      wedge: buildPaintedWedgeData(seedBase, startDeg, endDeg, WEDGE_INNER_R, WEDGE_OUTER_R),
      crimson: buildCrimsonBrushSwipe(seedBase + 503, startDeg + 1, endDeg - 1, CRIMSON_ARC_R),
    };
  });
}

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

export function MobileWheelHomeScreen({
  variant = 'mobile',
  mode = 'home',
  isOverlayOpen = true,
  onCloseOverlay,
}: MobileWheelHomeScreenProps) {
  const isOverlay = mode === 'overlay';
  const isInteractive = !isOverlay || isOverlayOpen;
  const isDesktopSplit = useDesktopSplitViewport();
  const isDesktop = isDesktopSplit || variant === 'desktop';

  const auth = useAuthOptional();
  const app = useAppContext();
  const { isIntroPlaying, toggleIntro } = useIntroMusic(0.6);
  const { slices, isAdminUser, hiddenSolarOrbs, openDestination, openAccounts } =
    useMobileWheelNavigation();

  const [activeIdx, setActiveIdx] = useState(0);
  const [lockedSliceIdx, setLockedSliceIdx] = useState<number | null>(null);
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [allWorldsOpen, setAllWorldsOpen] = useState(false);

  const safeActiveIdx = slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0;
  const activeSlice = slices[safeActiveIdx] ?? null;

  const activeIdxRef = useRef(safeActiveIdx);
  activeIdxRef.current = safeActiveIdx;
  const soundEnabledRef = useRef(true);
  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  const warmedHandlersRef = useRef<Set<OpenHandler>>(new Set());
  const dockFirstCardRef = useRef<HTMLButtonElement | null>(null);
  const drawerSwipeStartYRef = useRef<number | null>(null);

  const sliceGeometries = useMemo(() => buildSliceGeometries(slices), [slices]);
  const hubPaths = useMemo(() => buildPaintedHubPaths(HUB_RADIUS), []);
  const hiddenOrbSet = useMemo(() => new Set(hiddenSolarOrbs), [hiddenSolarOrbs]);

  // Reset sub-sheets whenever kept-warm overlay closes
  useEffect(() => {
    if (isOverlay && !isOverlayOpen) {
      setSearchOpen(false);
      setSearchQuery('');
      setAllWorldsOpen(false);
      setLockedSliceIdx(null);
      setDrawerExpanded(false);
    }
  }, [isOverlay, isOverlayOpen]);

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

  const wedgeTapHandlerRef = useRef<
    (index: number, origin?: { clientX?: number; clientY?: number }) => void
  >(() => {});

  const spring = useMobileWheelSpring({
    slicesRef,
    activeIdxRef,
    soundEnabledRef,
    isDesktop: isDesktopSplit,
    anchorWheel: true,
    onActiveSliceChange: setActiveIdx,
    onWedgeTap: useCallback(
      (index: number, origin?: { clientX?: number; clientY?: number }) => {
        wedgeTapHandlerRef.current(index, origin);
      },
      [],
    ),
  });

  const selectSlice = useCallback(
    (index: number, opts?: { playSound?: boolean; rotate?: boolean }) => {
      const currentSlices = slicesRef.current;
      if (currentSlices.length === 0) return;

      const bounded = ((index % currentSlices.length) + currentSlices.length) % currentSlices.length;
      if (bounded !== activeIdxRef.current) {
        activeIdxRef.current = bounded;
        setActiveIdx(bounded);
        if (opts?.playSound !== false) {
          playWheelNote(bounded, soundEnabledRef.current);
        }
      }

      if (opts?.rotate !== false) {
        const desiredRot = -bounded * (360 / currentSlices.length);
        const s = spring.springRef.current;
        s.rotTarget = shortestAngleTarget(s.rot, desiredRot);
        spring.ensureSpringLoop();
      }
    },
    [spring],
  );

  wedgeTapHandlerRef.current = (index) => {
    const targetSlice = slicesRef.current[index];
    if (!targetSlice) return;
    try {
      navigator.vibrate?.(7);
    } catch {
      /* ignore */
    }
    selectSlice(index, { playSound: true, rotate: true });
    if (isDesktopSplit) {
      setLockedSliceIdx((prev) => (prev === index ? null : index));
      window.setTimeout(() => {
        dockFirstCardRef.current?.focus();
      }, 20);
    }
  };

  const handleSliceHover = useCallback(
    (index: number) => {
      if (!isDesktopSplit || !isInteractive) return;
      if (lockedSliceIdx !== null && lockedSliceIdx !== index) return;
      if (index === activeIdxRef.current) return;
      selectSlice(index, { playSound: false, rotate: false });
    },
    [isDesktopSplit, isInteractive, lockedSliceIdx, selectSlice],
  );

  const handleHubToggle = useCallback(() => {
    if (isDesktopSplit) {
      setAllWorldsOpen((prev) => !prev);
      playExpandSound(!allWorldsOpen, soundEnabledRef.current);
      return;
    }
    setDrawerExpanded((prev) => {
      const next = !prev;
      playExpandSound(next, soundEnabledRef.current);
      return next;
    });
  }, [allWorldsOpen, isDesktopSplit]);

  useEffect(() => {
    if (isOverlay) return;
    document.documentElement.setAttribute('data-mobile-wheel-home', 'true');
    return () => {
      document.documentElement.removeAttribute('data-mobile-wheel-home');
    };
  }, [isOverlay]);

  // Pre-warm first 3 destinations in the active slice
  useEffect(() => {
    if (!isInteractive || !activeSlice) return;
    activeSlice.items.slice(0, 3).forEach((item) => warmHandlerOnce(item.handler));
  }, [activeSlice, isInteractive, warmHandlerOnce]);

  // Escape handling for inner sheets & drawer
  useEffect(() => {
    if (!isInteractive) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (searchOpen) {
        e.stopPropagation();
        setSearchOpen(false);
        setSearchQuery('');
      } else if (allWorldsOpen) {
        e.stopPropagation();
        setAllWorldsOpen(false);
      } else if (drawerExpanded) {
        e.stopPropagation();
        setDrawerExpanded(false);
      } else if (lockedSliceIdx !== null) {
        e.stopPropagation();
        setLockedSliceIdx(null);
      } else if (isOverlay) {
        onCloseOverlay?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allWorldsOpen, drawerExpanded, isInteractive, isOverlay, lockedSliceIdx, onCloseOverlay, searchOpen]);

  // Desktop keyboard navigation (ArrowLeft / ArrowRight + 1-9 instant launch + wheel spin)
  useEffect(() => {
    if (!isInteractive || !isDesktopSplit || searchOpen || allWorldsOpen) return;

    const stepSlice = (delta: 1 | -1) => {
      const count = slicesRef.current.length;
      if (count === 0) return;
      setLockedSliceIdx(null);
      const nextIdx = (activeIdxRef.current + delta + count) % count;
      selectSlice(nextIdx, { playSound: true, rotate: true });
    };

    const onDesktopKeyDown = (e: globalThis.KeyboardEvent) => {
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

      // 1-9 instant launch of sub-items in active slice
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

    let lastWheelTs = 0;
    const onDesktopWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.mwh-split-dock-grid, .mwh-search-list, .mwh-allworlds-scroll, .mwh-thumb-drawer-grid',
        )
      ) {
        return;
      }
      const absY = Math.abs(e.deltaY);
      const absX = Math.abs(e.deltaX);
      const primary = absY >= absX ? e.deltaY : e.deltaX;
      if (Math.abs(primary) < 12) return;
      const now = performance.now();
      if (now - lastWheelTs < 150) return;
      lastWheelTs = now;
      stepSlice(primary > 0 ? 1 : -1);
    };

    window.addEventListener('keydown', onDesktopKeyDown);
    window.addEventListener('wheel', onDesktopWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onDesktopKeyDown);
      window.removeEventListener('wheel', onDesktopWheel);
    };
  }, [allWorldsOpen, isDesktopSplit, isInteractive, launchItem, searchOpen, selectSlice]);

  const handleWedgeKeyDown = useCallback((index: number, e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      wedgeTapHandlerRef.current(index);
    }
  }, []);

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
      auth.openProfile();
    } else if (typeof auth?.openAuthModal === 'function') {
      auth.openAuthModal();
    }
  }, [auth, onCloseOverlay]);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery('');
  }, []);

  const handleDrawerPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    drawerSwipeStartYRef.current = e.clientY;
  }, []);

  const handleDrawerPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (drawerSwipeStartYRef.current === null) return;
    const dy = e.clientY - drawerSwipeStartYRef.current;
    drawerSwipeStartYRef.current = null;
    if (dy < -28) {
      setDrawerExpanded(true);
    } else if (dy > 28) {
      setDrawerExpanded(false);
    }
  }, []);

  const backdropPointerDownRef = useRef(false);

  const isBackdropElement = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement &&
    (target.classList.contains('mwh-root') ||
      target.classList.contains('mwh-orbital-layout') ||
      target.classList.contains('mwh-wheel-stage'));

  const totalDestinations = useMemo(
    () => slices.reduce((sum, slice) => sum + slice.items.length, 0),
    [slices],
  );

  return (
    <div
      className={`mwh-root${isDesktop ? ' mwh-desktop' : ''}${isDesktopSplit ? ' mwh-split-mode' : ' mwh-mobile-drawer-mode'}${isOverlay ? ' mwh-overlay-mode' : ''}${drawerExpanded ? ' is-drawer-expanded' : ''}`}
      data-variant={isDesktopSplit ? 'desktop' : 'mobile'}
      data-mode={mode}
      aria-label={isOverlay ? 'NL World Switcher' : isDesktop ? 'NL Radial Worlds Home' : 'NL Mobile Radial Home'}
      onPointerDown={(e) => {
        if (isOverlay) {
          backdropPointerDownRef.current = isBackdropElement(e.target);
        }
      }}
      onClick={(e) => {
        if (isOverlay && backdropPointerDownRef.current && isBackdropElement(e.target)) {
          onCloseOverlay?.();
        }
        backdropPointerDownRef.current = false;
      }}
    >
      {!isOverlay && <MoireBackdropCanvas />}

      <header className="mwh-topbar">
        {isOverlay ? (
          <div className="mwh-overlay-left">
            <button
              type="button"
              className="mwh-brand-pill mwh-overlay-home-btn"
              aria-label="Open Classic Home"
              onClick={handleOpenClassicHome}
            >
              <Home size={15} strokeWidth={2.3} aria-hidden="true" />
              <span className="mwh-brand-mark">NL</span>
            </button>
            <span className="mwh-overlay-paused-pill">PAUSED · SWITCH WORLD</span>
          </div>
        ) : (
          <div className="mwh-brand-pill">
            <span className="mwh-brand-mark">NL</span>
            <span className="mwh-brand-sep" aria-hidden="true" />
            <span className="mwh-brand-sub">Worlds</span>
          </div>
        )}

        <div className="mwh-top-actions">
          <button
            type="button"
            className="mwh-top-pill-btn"
            aria-label="All Worlds"
            aria-expanded={allWorldsOpen}
            onClick={() => setAllWorldsOpen(true)}
          >
            <LayoutGrid size={16} strokeWidth={2.2} aria-hidden="true" />
            <span className="mwh-top-pill-label">All Worlds</span>
            <span className="mwh-top-pill-count">{totalDestinations}</span>
          </button>

          <button
            type="button"
            className="mwh-top-btn"
            aria-label="Search destinations"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>

          {isOverlay ? (
            <>
              <button
                type="button"
                className="mwh-top-btn"
                aria-label="Open AI Hotline"
                onClick={handleHotlineAction}
              >
                <Phone size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="mwh-top-btn mwh-home-nav-btn"
                aria-label="Open Classic Home"
                title="Classic Home (/home)"
                onClick={handleOpenClassicHome}
              >
                <Home size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="mwh-top-btn"
                aria-label="Open Accounts"
                title="Accounts (/accounts)"
                onPointerDown={() => warmHandlerOnce('openAccounts')}
                onClick={handleAccountsClick}
              >
                <Users size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="mwh-top-btn"
                aria-label={auth?.user ? 'Open Profile' : 'Sign In'}
                title={auth?.user ? 'Profile' : 'Sign In'}
                onClick={handleProfileAction}
              >
                <User size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`mwh-top-btn${isIntroPlaying ? '' : ' is-muted'}`}
                aria-label={isIntroPlaying ? 'Mute background music' : 'Play background music'}
                aria-pressed={isIntroPlaying}
                title={isIntroPlaying ? 'Background music on' : 'Play background music'}
                onClick={toggleIntro}
              >
                {isIntroPlaying ? (
                  <Volume2 size={18} strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <VolumeX size={18} strokeWidth={2.2} aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                className="mwh-top-btn mwh-home-nav-btn"
                aria-label="Open Classic Home"
                title="Classic Home (/home)"
                onClick={handleOpenClassicHome}
              >
                <Home size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="mwh-top-btn"
                aria-label="Open Accounts"
                title="Accounts (/accounts)"
                onPointerDown={() => warmHandlerOnce('openAccounts')}
                onClick={handleAccountsClick}
              >
                <Users size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="mwh-top-btn"
                aria-label={auth?.user ? 'Open Profile' : 'Sign In'}
                title={auth?.user ? 'Profile' : 'Sign In'}
                onClick={handleProfileAction}
              >
                <User size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mwh-orbital-layout">
        <div ref={spring.wheelStageRef} className="mwh-wheel-stage">
          <div
            ref={spring.wheelMoverRef}
            className="mwh-wheel-mover"
            onPointerDown={spring.handleWheelPointerDown}
          >
            <div className="mwh-wheel-shadow" aria-hidden="true" />
            <div ref={spring.wheelRotatorRef} className="mwh-wheel-rotator">
              <svg
                className="mwh-wheel-svg"
                viewBox={`${-WHEEL_VIEW_HALF} ${-WHEEL_VIEW_HALF} ${WHEEL_VIEW_SIZE} ${WHEEL_VIEW_SIZE}`}
                role="menu"
                aria-label="NL Worlds Radial Wheel"
              >
                <WorldWheelSkinDefs />
                {sliceGeometries.map(({ slice, index, wedge, crimson }) => {
                  const isActive = index === safeActiveIdx;
                  const skinId = resolveSliceSkin(slice.id);
                  const skinMeta = WORLD_SKIN_META[skinId];
                  return (
                    <g
                      key={slice.id}
                      data-slice-idx={index}
                      data-slice-id={slice.id}
                      data-skin-preview={skinId}
                      role="menuitem"
                      tabIndex={0}
                      aria-label={`${slice.title} (${slice.items.length})`}
                      className={`mwh-wedge${isActive ? ' is-active' : ''}`}
                      onMouseEnter={() => handleSliceHover(index)}
                      onFocus={() => {
                        if (isDesktopSplit) {
                          selectSlice(index, { playSound: false, rotate: false });
                        }
                      }}
                      onKeyDown={(e) => handleWedgeKeyDown(index, e)}
                    >
                      <path
                        className="mwh-wedge-path"
                        d={wedge.bodyD}
                        style={isActive ? { fill: `url(#${skinMeta.svgPatternId})` } : undefined}
                      />
                      {wedge.wisps.map((wispD, wi) => (
                        <path
                          key={wi}
                          className="mwh-wedge-dry"
                          d={wispD}
                          style={isActive ? { fill: skinMeta.dryInkFill } : undefined}
                        />
                      ))}
                      {wedge.specks.map((sp, si) => (
                        <circle
                          key={si}
                          className="mwh-wedge-speck"
                          cx={sp.x}
                          cy={sp.y}
                          r={sp.r}
                          style={isActive ? { fill: skinMeta.dryInkFill } : undefined}
                        />
                      ))}
                      <g className="mwh-brush-group" aria-hidden="true">
                        <path className="mwh-brush-main" d={crimson.mainD} />
                        {crimson.tails.map((tailD, ti) => (
                          <path key={ti} className="mwh-brush-tail" d={tailD} />
                        ))}
                      </g>
                    </g>
                  );
                })}
              </svg>

              <div className="mwh-wedge-icons" aria-hidden="true">
                {sliceGeometries.map(({ slice, index, iconLeftPct, iconTopPct }) => {
                  const isActive = index === safeActiveIdx;
                  const skinId = resolveSliceSkin(slice.id);
                  const skinMeta = WORLD_SKIN_META[skinId];
                  return (
                    <div
                      key={slice.id}
                      data-skin-preview={skinId}
                      className={`mwh-wedge-icon-slot${isActive ? ' is-active' : ''}`}
                      style={{ left: `${iconLeftPct}%`, top: `${iconTopPct}%` }}
                    >
                      <span
                        ref={(el) => {
                          spring.counterRotRefs.current[index] = el;
                        }}
                        className="mwh-counter-rot"
                      >
                        <MobileWheelIcon name={slice.icon} size={22} active={isActive} />
                        <span
                          className="mwh-wedge-count"
                          style={isActive ? { color: skinMeta.accentInk } : undefined}
                        >
                          {slice.items.length}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeSlice && (
              <button
                ref={spring.wheelHubRef}
                type="button"
                className="mwh-hub"
                onClick={handleHubToggle}
                aria-label={
                  isDesktopSplit
                    ? `Open All Worlds map from ${activeSlice.title}`
                    : drawerExpanded
                      ? 'Collapse world drawer'
                      : `Expand ${activeSlice.title} drawer`
                }
              >
                <svg className="mwh-hub-bg" viewBox="-62 -62 124 124" aria-hidden="true">
                  <path className="mwh-hub-ring" d={hubPaths.ringD} />
                  <path className="mwh-hub-dry" d={hubPaths.dryArc1} />
                  <path className="mwh-hub-dry" d={hubPaths.dryArc2} />
                </svg>

                <div className="mwh-hub-hole" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>

                <div className="mwh-hub-content">
                  <span className="mwh-hub-code">{activeSlice.code}</span>
                  <MobileWheelIcon key={activeSlice.icon} name={activeSlice.icon} size={22} active />
                  <span className="mwh-hub-title">{activeSlice.title}</span>
                  <span className="mwh-hub-count">
                    {activeSlice.items.length} {activeSlice.items.length === 1 ? 'world' : 'worlds'}
                  </span>
                  <span className="mwh-hub-cta">
                    {isDesktopSplit
                      ? lockedSliceIdx === safeActiveIdx
                        ? 'LOCKED'
                        : 'ALL WORLDS'
                      : drawerExpanded
                        ? 'COMPACT'
                        : 'EXPAND'}
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Hover Split Showcase (min-width: 900px) */}
        {isDesktopSplit && activeSlice && (
          <aside
            className="mwh-split-dock"
            aria-label={`${activeSlice.title} destinations`}
            data-active-slice={activeSlice.id}
          >
            <div className="mwh-split-dock-header">
              <div className="mwh-split-dock-title-group">
                <span className="mwh-split-dock-code">
                  {activeSlice.code}
                  {lockedSliceIdx === safeActiveIdx ? ' · LOCKED' : ''}
                </span>
                <h2 className="mwh-split-dock-title">{activeSlice.title}</h2>
                <p className="mwh-split-dock-tagline">{activeSlice.tagline}</p>
              </div>

              <div className="mwh-split-dock-meta">
                <span className="mwh-split-dock-count">
                  {activeSlice.items.length} destinations
                </span>
                <span className="mwh-split-dock-hint">Keys 1–{activeSlice.items.length}</span>
              </div>
            </div>

            <div className="mwh-split-dock-grid">
              {activeSlice.items.map((item, idx) => {
                const isHidden = isAdminUser && hiddenOrbSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    ref={idx === 0 ? dockFirstCardRef : undefined}
                    type="button"
                    className="mwh-dock-card"
                    data-skin-preview={resolveItemSkin(item.id)}
                    onPointerEnter={() => warmItem(item)}
                    onFocus={() => warmItem(item)}
                    onClick={(e) =>
                      launchItem(item, { clientX: e.clientX, clientY: e.clientY })
                    }
                  >
                    <span className="mwh-dock-card-top">
                      <span className="mwh-dock-card-icon">
                        <MobileWheelIcon name={item.icon} size={20} active />
                      </span>
                      <span className="mwh-dock-card-badges">
                        <span className="mwh-dock-route-badge">{item.route}</span>
                        {idx < 9 && (
                          <kbd className="mwh-dock-hotkey" aria-hidden="true">
                            {idx + 1}
                          </kbd>
                        )}
                      </span>
                    </span>
                    <span className="mwh-dock-card-label">
                      {item.label}
                      {isHidden && <span className="mwh-admin-hidden-tag"> (Hidden)</span>}
                    </span>
                    <span className="mwh-dock-card-sub">{item.sub}</span>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Mobile Orbital Peek + Thumb-Zone Snap Preview Drawer (max-width: 899px) */}
        {!isDesktopSplit && activeSlice && (
          <section
            className={`mwh-thumb-drawer${drawerExpanded ? ' is-expanded' : ''}`}
            aria-label={`${activeSlice.title} quick launch drawer`}
            data-active-slice={activeSlice.id}
          >
            <div
              className="mwh-thumb-drawer-handle-bar"
              onPointerDown={handleDrawerPointerDown}
              onPointerUp={handleDrawerPointerUp}
            >
              <span className="mwh-thumb-drawer-grip" aria-hidden="true" />
              <div className="mwh-thumb-drawer-head">
                <div className="mwh-thumb-drawer-titles">
                  <span className="mwh-thumb-drawer-code">{activeSlice.code}</span>
                  <h2 className="mwh-thumb-drawer-title">{activeSlice.title}</h2>
                  <span className="mwh-thumb-drawer-badge">{activeSlice.items.length}</span>
                </div>

                <button
                  type="button"
                  className="mwh-thumb-drawer-toggle"
                  aria-expanded={drawerExpanded}
                  aria-label={drawerExpanded ? 'Collapse drawer' : 'Expand drawer'}
                  onClick={() => setDrawerExpanded((prev) => !prev)}
                >
                  {drawerExpanded ? (
                    <>
                      <span>Compact</span>
                      <ChevronDown size={15} strokeWidth={2.4} aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <span>Expand</span>
                      <ChevronUp size={15} strokeWidth={2.4} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mwh-thumb-drawer-grid">
              {activeSlice.items.map((item) => {
                const isHidden = isAdminUser && hiddenOrbSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="mwh-thumb-card"
                    data-skin-preview={resolveItemSkin(item.id)}
                    onPointerDown={() => warmItem(item)}
                    onClick={(e) =>
                      launchItem(item, { clientX: e.clientX, clientY: e.clientY })
                    }
                  >
                    <span className="mwh-thumb-card-icon">
                      <MobileWheelIcon name={item.icon} size={18} active />
                    </span>
                    <span className="mwh-thumb-card-text">
                      <span className="mwh-thumb-card-label">
                        {item.label}
                        {isHidden && <span className="mwh-admin-hidden-tag"> (Hidden)</span>}
                      </span>
                      <span className="mwh-thumb-card-sub">{item.sub}</span>
                    </span>
                    <ArrowUpRight
                      size={13}
                      strokeWidth={2.2}
                      className="mwh-thumb-card-arrow"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {isDesktopSplit && (
        <div ref={spring.bottomHintRef} className="mwh-bottom-hint">
          <span className="mwh-hint-text">
            Hover or spin the wheel · Press 1–9 to launch · Click a slice to lock
          </span>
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
}
