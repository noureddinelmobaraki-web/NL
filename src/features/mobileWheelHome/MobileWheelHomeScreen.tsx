import {
  memo,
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
  Home,
  LayoutGrid,
  Phone,
  Search,
  ShieldCheck,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { introAudioController } from '../../audio/introAudioController';
import { useIntroMusic } from '../../hooks/useIntroMusic';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../context/AuthContext';
import { useAppActions } from '../../context/AppContext';
import type { OpenHandler } from '../../components/launcher/graph.config';
import { warmLauncherAction } from '../../components/launcher/launcher.prefetch';
import { triggerLuminousFlash } from '../../transitions/luminousFlash';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { ElohimWheelAvatarButton } from './ElohimWheelAvatarButton';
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
import { WORLD_SKIN_META, resolveSliceSkin } from './worldSkinPreviews';
import { SpiritConstellationStage } from './spiritCards/SpiritConstellationStage';
import { prefetchSpiritSlice } from './spiritCards/hooks/useSpiritSliceLoader';
import './mobileWheelHome.css';
import './worldSkinPreviews.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import { useElohimMediaStageStore } from '../elohimConcierge/elohimMediaStageStore';

const WHEEL_VIEW_HALF = 170;
const WHEEL_VIEW_SIZE = WHEEL_VIEW_HALF * 2;
const WEDGE_INNER_R = 62;
const WEDGE_OUTER_R = 148;
const WEDGE_ICON_R = 104;
const CRIMSON_ARC_R = 152;
const HUB_RADIUS = 54;
const DESKTOP_SPLIT_MEDIA_QUERY = '(min-width: 900px)';
const HOVER_INTENT_DEBOUNCE_MS = 160;
const POINTER_TRAIL_MAX_AGE_MS = 140;

function sign2d(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  return (px - bx) * (ay - by) - (ax - bx) * (py - by);
}

function isPointInSafeTriangle(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): boolean {
  const d1 = sign2d(px, py, ax, ay, bx, by);
  const d2 = sign2d(px, py, bx, by, cx, cy);
  const d3 = sign2d(px, py, cx, cy, ax, ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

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

  const [activeIdx, setActiveIdx] = useState(0);
  const [lockedSliceIdx, setLockedSliceIdx] = useState<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [allWorldsOpen, setAllWorldsOpen] = useState(false);

  const safeActiveIdx = slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0;
  const activeSlice = slices[safeActiveIdx] ?? null;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeIdxRef = useRef(safeActiveIdx);
  activeIdxRef.current = safeActiveIdx;
  const soundEnabledRef = useRef(true);
  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  const warmedHandlersRef = useRef<Set<OpenHandler>>(new Set());
  const dockFirstCardRef = useRef<HTMLButtonElement | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const hoverIntentTimerRef = useRef<number | null>(null);
  const pointerTrailRef = useRef<Array<{ x: number; y: number; t: number }>>([]);

  const clearHoverIntentTimer = useCallback(() => {
    if (hoverIntentTimerRef.current !== null) {
      window.clearTimeout(hoverIntentTimerRef.current);
      hoverIntentTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      if (hoverIntentTimerRef.current !== null) {
        window.clearTimeout(hoverIntentTimerRef.current);
        hoverIntentTimerRef.current = null;
      }
    };
  }, []);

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
      clearHoverIntentTimer();
      pointerTrailRef.current = [];
    }
  }, [clearHoverIntentTimer, isOverlay, isOverlayOpen]);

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
          const idx = s.slices.findIndex(
            (sl) => sl.id.toLowerCase() === target,
          );
          if (idx < 0) return { ok: false, message: `Slice not found: ${target}` };
          setActiveIdx(idx);
          setLockedSliceIdx(idx);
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

  const wedgeTapHandlerRef = useRef<
    (index: number, origin?: { clientX?: number; clientY?: number }) => void
  >(() => {});

  const spring = useMobileWheelSpring({
    slicesRef,
    activeIdxRef,
    soundEnabledRef,
    isDesktop: isDesktopSplit,
    anchorWheel: true,
    isActive: isInteractive,
    ignoreTimeFreeze: isOverlay,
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
    clearHoverIntentTimer();
    try {
      navigator.vibrate?.(7);
    } catch {
      /* ignore */
    }
    selectSlice(index, { playSound: true, rotate: true });
    if (isDesktopSplit) {
      setLockedSliceIdx(index);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        dockFirstCardRef.current?.focus();
      }, 20);
    }
  };

  const handleWheelPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!isDesktopSplit || !isInteractive) return;
      const now = performance.now();
      const trail = pointerTrailRef.current;
      trail.push({ x: e.clientX, y: e.clientY, t: now });
      while (trail.length > 6 || (trail.length > 1 && now - trail[0].t > POINTER_TRAIL_MAX_AGE_MS)) {
        trail.shift();
      }
    },
    [isDesktopSplit, isInteractive],
  );

  const handleWheelPointerLeave = useCallback(() => {
    clearHoverIntentTimer();
    pointerTrailRef.current = [];
  }, [clearHoverIntentTimer]);

  const handleSliceHover = useCallback(
    (index: number, e: MouseEvent<SVGGElement>) => {
      const hoveredSlice = slicesRef.current[index];
      if (hoveredSlice) {
        prefetchSpiritSlice(hoveredSlice.id);
      }
      clearHoverIntentTimer();
      if (!isDesktopSplit || !isInteractive) return;
      if (lockedSliceIdx !== null && lockedSliceIdx !== index) return;
      if (index === activeIdxRef.current) return;

      const currX = e.clientX;
      const currY = e.clientY;
      const now = performance.now();
      const trail = pointerTrailRef.current;
      const prev = trail.find(
        (pt) =>
          now - pt.t <= POINTER_TRAIL_MAX_AGE_MS &&
          (Math.abs(currX - pt.x) > 1 || Math.abs(currY - pt.y) > 1),
      );

      if (prev && currX > prev.x + 1) {
        const constellationEl = rootRef.current?.querySelector('.mwh-spirit-constellation');
        const rect = constellationEl?.getBoundingClientRect();
        if (
          rect &&
          rect.width > 0 &&
          rect.height > 0 &&
          prev.x < rect.left &&
          isPointInSafeTriangle(
            currX,
            currY,
            prev.x,
            prev.y,
            rect.left,
            rect.top,
            rect.left,
            rect.bottom,
          )
        ) {
          hoverIntentTimerRef.current = window.setTimeout(() => {
            hoverIntentTimerRef.current = null;
            if (!isInteractive) return;
            if (lockedSliceIdx !== null && lockedSliceIdx !== index) return;
            if (index === activeIdxRef.current) return;
            selectSlice(index, { playSound: false, rotate: false });
          }, HOVER_INTENT_DEBOUNCE_MS);
          return;
        }
      }

      selectSlice(index, { playSound: false, rotate: false });
    },
    [clearHoverIntentTimer, isDesktopSplit, isInteractive, lockedSliceIdx, selectSlice],
  );

  const handleHubToggle = useCallback(() => {
    setAllWorldsOpen((prev) => {
      const next = !prev;
      playExpandSound(next, soundEnabledRef.current);
      return next;
    });
  }, []);

  useEffect(() => {
    if (isOverlay) return;
    document.documentElement.setAttribute('data-mobile-wheel-home', 'true');
    return () => {
      document.documentElement.removeAttribute('data-mobile-wheel-home');
    };
  }, [isOverlay]);

  // Gently prefetch only the adjacent spirit slice when idle
  useEffect(() => {
    if (!isInteractive || !activeSlice) return;

    const nextSlice = slices[(safeActiveIdx + 1) % Math.max(1, slices.length)];
    if (!nextSlice || nextSlice.id === activeSlice.id) return;

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(() => prefetchSpiritSlice(nextSlice.id), {
        timeout: 1200,
      });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const timerId = window.setTimeout(() => prefetchSpiritSlice(nextSlice.id), 450);
    return () => window.clearTimeout(timerId);
  }, [activeSlice, isInteractive, safeActiveIdx, slices]);

  // Escape handling for inner sheets & slice lock (capture phase so outer NotchIsland doesn't steal Escape)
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
      } else if (lockedSliceIdx !== null) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setLockedSliceIdx(null);
      } else if (isOverlay) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseOverlay?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [allWorldsOpen, isInteractive, isOverlay, lockedSliceIdx, onCloseOverlay, searchOpen]);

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
      if (document.hidden) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '.mwh-search-list, .mwh-allworlds-scroll, .nl-spirit-stage, .mwh-spirit-constellation, .mwh-spirit-arc-grid',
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

  const activeSkinId = activeSlice ? resolveSliceSkin(activeSlice.id) : undefined;

  return (
    <div
      ref={rootRef}
      className={`mwh-root${isDesktop ? ' mwh-desktop' : ''}${isDesktopSplit ? ' mwh-split-mode' : ' mwh-mobile-drawer-mode'}${isOverlay ? ' mwh-overlay-mode' : ''}`}
      data-variant={isDesktopSplit ? 'desktop' : 'mobile'}
      data-mode={mode}
      data-slice-locked={lockedSliceIdx !== null ? 'true' : undefined}
      aria-label={isOverlay ? 'NL World Switcher' : isDesktop ? 'NL Radial Worlds Home' : 'NL Mobile Radial Home'}
      onPointerDown={(e) => {
        backdropPointerDownRef.current = isBackdropElement(e.target);
      }}
      onClick={(e) => {
        if (backdropPointerDownRef.current && isBackdropElement(e.target)) {
          if (isOverlay) {
            onCloseOverlay?.();
          } else if (lockedSliceIdx !== null) {
            setLockedSliceIdx(null);
          }
        }
        backdropPointerDownRef.current = false;
      }}
    >
      {!isOverlay && (
        <PageSkinBackdrop
          pageId="welcome-wheel"
          variant="welcome-wheel-obsidian"
          paused={searchOpen || allWorldsOpen}
        />
      )}

      <header className="mwh-topbar">
        {isOverlay ? (
          <div className="mwh-overlay-left">
            <button
              type="button"
              data-compact-touch="true"
              className="mwh-brand-pill mwh-overlay-home-btn"
              aria-label="Open Classic Home"
              onClick={handleOpenClassicHome}
            >
              <Home size={15} strokeWidth={2.3} aria-hidden="true" />
              <span className="mwh-brand-mark">NL</span>
            </button>
            <ElohimWheelAvatarButton
              variant="overlay"
              active={isInteractive}
              onClick={handleOpenElohimSanctum}
            />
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
            data-compact-touch="true"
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
            data-compact-touch="true"
            className="mwh-top-btn"
            aria-label="Search destinations"
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen(true)}
          >
            <Search size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>

          {isOverlay ? (
            <>
              <button
                type="button"
                data-compact-touch="true"
                className="mwh-top-btn"
                aria-label="Open AI Hotline"
                onClick={handleHotlineAction}
              >
                <Phone size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <button
                type="button"
                data-compact-touch="true"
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
                data-compact-touch="true"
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
                data-compact-touch="true"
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
                data-compact-touch="true"
                className="mwh-top-btn mwh-home-nav-btn"
                aria-label="Open Classic Home"
                title="Classic Home (/home)"
                onClick={handleOpenClassicHome}
              >
                <Home size={18} strokeWidth={2.2} aria-hidden="true" />
              </button>

              <ElohimWheelAvatarButton
                variant="topbar"
                active={isInteractive}
                onClick={handleOpenElohimSanctum}
              />

              <button
                type="button"
                data-compact-touch="true"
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
                data-compact-touch="true"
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
        {isAdminUser && (
          <button
            type="button"
            data-compact-touch="true"
            data-nl-admin-wheel-btn="true"
            className="mwh-admin-quick-btn"
            aria-label="Open Admin Command Center"
            title="Admin Command Center (/admin)"
            onClick={handleAdminClick}
          >
            <ShieldCheck size={14} strokeWidth={2.2} aria-hidden="true" />
            <span className="mwh-admin-quick-label">Admin</span>
          </button>
        )}
      </header>

      <main className="mwh-orbital-layout">
        <div ref={spring.wheelStageRef} className="mwh-wheel-stage">
          <div
            ref={spring.wheelMoverRef}
            className="mwh-wheel-mover"
            onPointerDown={spring.handleWheelPointerDown}
            onPointerMove={handleWheelPointerMove}
            onPointerLeave={handleWheelPointerLeave}
          >
            <div className="mwh-wheel-shadow" aria-hidden="true" />
            <div ref={spring.wheelRotatorRef} className="mwh-wheel-rotator">
              <svg
                className="mwh-wheel-svg"
                viewBox={`${-WHEEL_VIEW_HALF} ${-WHEEL_VIEW_HALF} ${WHEEL_VIEW_SIZE} ${WHEEL_VIEW_SIZE}`}
                role="menu"
                aria-label="NL Worlds Radial Wheel"
              >
                <WorldWheelSkinDefs activeSkinId={activeSkinId} />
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
                      onMouseEnter={(e) => handleSliceHover(index, e)}
                      onFocus={() => {
                        prefetchSpiritSlice(slice.id);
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
                      {isActive && (
                        <g className="mwh-brush-group" aria-hidden="true">
                          <path className="mwh-brush-main" d={crimson.mainD} />
                          {crimson.tails.map((tailD, ti) => (
                            <path key={ti} className="mwh-brush-tail" d={tailD} />
                          ))}
                        </g>
                      )}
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
                aria-label={`Open All Worlds map from ${activeSlice.title}`}
              >
                <svg className="mwh-hub-bg" viewBox="-62 -62 124 124" aria-hidden="true">
                  <path className="mwh-hub-ring" d={hubPaths.ringD} />
                  <path className="mwh-hub-dry" d={hubPaths.dryArc1} />
                  <path className="mwh-hub-dry" d={hubPaths.dryArc2} />
                </svg>

                {isInteractive && (
                  <div className="mwh-hub-hole" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                )}

                <div className="mwh-hub-content">
                  <span className="mwh-hub-code">{activeSlice.code}</span>
                  <MobileWheelIcon key={activeSlice.icon} name={activeSlice.icon} size={22} active />
                  <span className="mwh-hub-title">{activeSlice.title}</span>
                  <span className="mwh-hub-count">
                    {activeSlice.items.length} {activeSlice.items.length === 1 ? 'world' : 'worlds'}
                  </span>
                  <span className="mwh-hub-cta">
                    {isDesktopSplit && lockedSliceIdx === safeActiveIdx ? 'LOCKED' : 'ALL WORLDS'}
                  </span>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Borderless 46-Page Spirit-Cards Constellation (Desktop Orbital Arc + Permanent Mobile Grid) */}
        {isInteractive && activeSlice && (
          <SpiritConstellationStage
            activeSlice={activeSlice}
            isDesktop={isDesktopSplit}
            isLocked={lockedSliceIdx !== null}
            isAdminUser={isAdminUser}
            hiddenOrbSet={hiddenOrbSet}
            dockFirstCardRef={dockFirstCardRef}
            onWarmItem={warmItem}
            onLaunchItem={launchItem}
          />
        )}
      </main>

      {activeSlice && (
        <div className="sr-only" aria-live="polite">
          {activeSlice.title} ({activeSlice.items.length})
        </div>
      )}

      {isDesktopSplit ? (
        <div ref={spring.bottomHintRef} className="mwh-bottom-hint">
          <span className="mwh-hint-text">
            Hover or spin the wheel · Press 1–9 to launch · Click a slice to lock
          </span>
        </div>
      ) : (
        <div className="mwh-bottom-hint mwh-bottom-hint--mobile">
          <span className="mwh-hint-text">
            اسحب العجلة أو اضغط على أي شريحة للتصفح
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
});
