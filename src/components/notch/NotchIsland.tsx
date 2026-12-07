/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Desktop & Mobile Crystal Smoked-Glass Dynamic Island.
 * - Reuses existing animated launcher icons (paused at rest, animate only on interaction).
 * - Integrates live NL AI Voice Call (formerly FloatingCallBubble.tsx) + Hotline quick-call button.
 * - Always stays visible during active AI voice calls even over modals/fullscreen.
 * - Driven by lightweight GPU-composited animations & damped harmonic spring physics.
 */

import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from 'framer-motion';
import {
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuthOptional } from '../../context/AuthContext';
import { audioManager } from '../../audio/audioManager';
import { useSongSurface } from '../../audio/songSurfaceBus';
import { AnimatedIcon } from '../launcher/icons/AnimatedIcon';
import {
  getCallMeterSnapshot,
  isCallPhaseActive,
  useCallSessionStore,
} from '../../features/call/callSessionStore';
import { useSiteControlRuntime } from '../../features/adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../../features/adminCommandCenter/utils/hiddenOrbRouteMap';
import {
  getNotchVisualMeta,
  NOTCH_CATEGORIES,
  type NotchCategoryId,
} from './notch.constants';
import { useNowPlayingNotch } from './hooks/useNowPlayingNotch';
import { useNotchMode } from './hooks/useNotchVisibility';
import { useSwitcherState } from './hooks/useSwitcherState';
import { useDeviceLayout } from './hooks/useDeviceLayout';
import { useOutsideClose } from './hooks/useOutsideClose';
import { useIdleCollapse } from './hooks/useIdleCollapse';
import { useBackdropDim } from './hooks/useBackdropDim';
import { useAudioConflict } from './hooks/useAudioConflict';
import { useNotchNavigationActions } from './hooks/useNotchNavigationActions';
import { useIslandSpring } from './hooks/useIslandSpring';
import { useNotchCollisionAvoidance } from './hooks/useNotchCollisionAvoidance';

const MANUAL_OFFSET_STORAGE_KEY = 'nl_notch_manual_x';

function readSavedManualOffsetX(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(MANUAL_OFFSET_STORAGE_KEY);
    if (raw === null || raw.trim() === '') return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.round(parsed) : null;
  } catch {
    return null;
  }
}

function saveManualOffsetX(val: number | null) {
  if (typeof window === 'undefined') return;
  try {
    if (val === null) {
      window.sessionStorage.removeItem(MANUAL_OFFSET_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(MANUAL_OFFSET_STORAGE_KEY, String(Math.round(val)));
    }
  } catch {
    // ignore storage restrictions
  }
}

interface BoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface BoundaryState {
  hasError: boolean;
  recoveryCount: number;
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false, recoveryCount: 0 };
  private recoverTimer: number | null = null;

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.warn('[NotchIsland] transient render error, scheduling recovery:', err);
    this.scheduleRecovery();
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      if (this.recoverTimer !== null) {
        window.clearTimeout(this.recoverTimer);
        this.recoverTimer = null;
      }
      this.setState({ hasError: false });
    }
  }

  componentWillUnmount() {
    if (this.recoverTimer !== null) {
      window.clearTimeout(this.recoverTimer);
      this.recoverTimer = null;
    }
  }

  private scheduleRecovery() {
    if (typeof window === 'undefined') return;
    if (this.state.recoveryCount >= 5) return;
    if (this.recoverTimer !== null) window.clearTimeout(this.recoverTimer);
    this.recoverTimer = window.setTimeout(() => {
      this.recoverTimer = null;
      this.setState((prev) => ({
        hasError: false,
        recoveryCount: prev.recoveryCount + 1,
      }));
    }, 1200);
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

const CALL_PHASE_COLORS = {
  connecting: { color: '#38bdf8', accent2: '#6366f1', label: 'جاري الاتصال' },
  listening:  { color: '#38bdf8', accent2: '#2dd4bf', label: 'يستمع' },
  thinking:   { color: '#ff9f0a', accent2: '#bf5af2', label: 'يفكر...' },
  speaking:   { color: '#30d158', accent2: '#38bdf8', label: 'يتحدث' },
} as const;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function checkTrueOsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null })
        .webkitFullscreenElement,
  );
}

function NotchIslandInner() {
  const { isCallOpen, openRadio } = useAppContext();
  const auth = useAuthOptional();
  const reduceMotion = useReducedMotion();
  const { isDesktop, isTouch } = useDeviceLayout();
  const isMobile = !isDesktop;

  const transport = useNowPlayingNotch();
  const hasSong = Boolean(transport && transport.title);
  useNotchMode({ hasSong });
  const onSongSurface = useSongSurface();

  const [isTrueOsFullscreen, setIsTrueOsFullscreen] = useState<boolean>(() => checkTrueOsFullscreen());
  const [cat, setCat] = useState<NotchCategoryId>('all');
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  // ── Live AI Call Store (Replaces FloatingCallBubble.tsx natively) ──
  const callPhase = useCallSessionStore((s) => s.phase);
  const callViewMode = useCallSessionStore((s) => s.viewMode);
  const callMuted = useCallSessionStore((s) => s.muted);
  const silenceWarningSecondsLeft = useCallSessionStore((s) => s.silenceWarningSecondsLeft);
  const startCall = useCallSessionStore((s) => s.startCall);
  const toggleCallMute = useCallSessionStore((s) => s.toggleMute);
  const endCall = useCallSessionStore((s) => s.endCall);
  const restoreFullCall = useCallSessionStore((s) => s.restoreFullCall);
  const keepCallActive = useCallSessionStore((s) => s.keepActive);

  const isCallRunning = isCallPhaseActive(callPhase);
  const showLiveCallInIsland = isCallRunning && (callViewMode === 'floating' || !isCallOpen);

  // Live call duration timer
  const [callSeconds, setCallSeconds] = useState(0);
  useEffect(() => {
    if (!isCallRunning) {
      setCallSeconds(0);
      return;
    }
    const id = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isCallRunning]);

  // Global site audio mute subscription (exact audioManager API)
  const isSiteMuted = useSyncExternalStore(
    (cb) => audioManager.subscribeMuted(cb),
    () => audioManager.isMuted(),
    () => false,
  );

  const { open, toggle, close, openPanel } = useSwitcherState();
  const { returnToWelcome, pageKey, destinations, vibrate } = useNotchNavigationActions({
    close,
    isTouch,
  });
  const { hiddenSolarOrbs } = useSiteControlRuntime();

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const callRingCompactRef = useRef<HTMLSpanElement | null>(null);
  const callRingExpandedRef = useRef<HTMLSpanElement | null>(null);
  const callBarsCompactRef = useRef<HTMLSpanElement | null>(null);
  const callBarsExpandedRef = useRef<HTMLSpanElement | null>(null);

  const [manualOffsetX, setManualOffsetX] = useState<number | null>(() => readSavedManualOffsetX());
  const [dragging, setDragging] = useState(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef(0);
  const dragBaseOffsetXRef = useRef(0);
  const dragMovedPxRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  const conflict = useAudioConflict();

  useOutsideClose({ enabled: open, rootRef: anchorRef, onClose: close });
  const { schedule: scheduleIdleCollapse, keepAlive: keepIdleAlive } = useIdleCollapse({
    open,
    isDesktop,
    onCollapse: close,
  });
  useBackdropDim(open, {
    opacity: isMobile ? 0.42 : 0.24,
    ms: reduceMotion ? 0 : 220,
    color: '#03050a',
  });

  useEffect(() => {
    if (open) scheduleIdleCollapse();
    else keepIdleAlive();
  }, [open, scheduleIdleCollapse, keepIdleAlive]);

  // Cleanup hover intent timer on unmount
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
  }, []);

  // Track true browser OS fullscreen & tab visibility changes reactively so hiddenByOverlay never stays stuck true
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFullscreen = () => {
      try {
        setIsTrueOsFullscreen(checkTrueOsFullscreen());
      } catch {
        setIsTrueOsFullscreen(false);
      }
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    document.addEventListener('visibilitychange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
      document.removeEventListener('visibilitychange', syncFullscreen);
    };
  }, [pageKey]);

  // Only hide Dynamic Island during TRUE browser OS fullscreen video or when the user's Profile modal is open.
  // NEVER hide on arbitrary dialogs/drawers/classes so the Island NEVER vanishes unexpectedly!
  const hiddenByOverlay =
    !showLiveCallInIsland && (isTrueOsFullscreen || Boolean(auth?.isProfileOpen));

  useEffect(() => {
    if (hiddenByOverlay && open) {
      close();
    }
  }, [hiddenByOverlay, open, close]);

  // Track viewport size for responsive island geometry
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Expose open flag on <html> for any legacy listeners
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (open) document.documentElement.setAttribute('data-island-open', 'true');
    else document.documentElement.removeAttribute('data-island-open');
    return () => document.documentElement.removeAttribute('data-island-open');
  }, [open]);

  // Shift+M / Escape keyboard shortcuts (safe when typing inside inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        close();
        return;
      }
      if (e.shiftKey && (e.key === 'M' || e.key === 'm')) {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) {
          return;
        }
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, toggle]);

  // Lightweight ~18fps GPU-only voice visualizer loop (runs ONLY while call is shown in island)
  useEffect(() => {
    if (!showLiveCallInIsland || reduceMotion) return;
    let timerId = 0;
    let rafId = 0;
    let phaseT = 0;

    const tick = () => {
      phaseT += 0.16;
      const meter = getCallMeterSnapshot();
      const isMutedListen = callMuted && callPhase === 'listening';
      const rawEnergy = isMutedListen
        ? 0.04
        : Math.min(1, Math.max(meter.outputLevel * 1.55, meter.inputLevel * 1.35));
      const energy =
        rawEnergy > 0.05
          ? rawEnergy
          : callPhase === 'speaking'
            ? 0.35 + 0.32 * Math.abs(Math.sin(phaseT * 1.4))
            : callPhase === 'thinking'
              ? 0.20 + 0.16 * Math.sin(phaseT * 0.9)
              : isMutedListen
                ? 0.04
                : 0.16 + 0.14 * Math.abs(Math.sin(phaseT));

      const ringScale = 1 + energy * 0.36;
      const ringOpacity = 0.22 + energy * 0.64;
      for (const ring of [callRingCompactRef.current, callRingExpandedRef.current]) {
        if (ring) {
          ring.style.transform = `scale3d(${ringScale.toFixed(3)}, ${ringScale.toFixed(3)}, 1)`;
          ring.style.opacity = ringOpacity.toFixed(3);
        }
      }

      for (const group of [callBarsCompactRef.current, callBarsExpandedRef.current]) {
        if (!group) continue;
        const bars = group.children;
        for (let i = 0; i < bars.length; i++) {
          const bar = bars[i] as HTMLElement;
          const level = isMutedListen
            ? 0.18
            : callPhase === 'thinking'
              ? 0.24 + 0.44 * (0.5 + 0.5 * Math.sin(phaseT * 1.5 - i * 0.8))
              : 0.18 + energy * (0.45 + 0.55 * Math.abs(Math.sin(phaseT * (1.2 + i * 0.26) + i)));
          bar.style.transform = `scaleY(${Math.min(1, level).toFixed(3)})`;
        }
      }

      timerId = window.setTimeout(() => {
        rafId = window.requestAnimationFrame(tick);
      }, 55);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (timerId) window.clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [showLiveCallInIsland, callPhase, callMuted, reduceMotion]);

  const nameOnlySong =
    hasSong && (onSongSurface || transport?.hasControls === false || Boolean(conflict.active));

  // Determine active shell state
  type ShellState = 'idle' | 'compact' | 'compact-controls' | 'call-compact' | 'expanded';
  const shellState: ShellState = open
    ? 'expanded'
    : showLiveCallInIsland
      ? 'call-compact'
      : hasSong
        ? nameOnlySong
          ? 'compact'
          : 'compact-controls'
        : 'idle';

  const prevStateRef = useRef<ShellState>(shellState);
  const stateChanged = prevStateRef.current !== shellState;
  const collapsing = prevStateRef.current === 'expanded' && shellState !== 'expanded';
  useEffect(() => {
    prevStateRef.current = shellState;
  }, [shellState]);

  const showSplit = Boolean(conflict.active && !open && !showLiveCallInIsland);

  // Target geometry for spring physics
  const springTarget = useMemo(() => {
    const sw = Math.max(300, viewport.w);
    const sh = Math.max(420, viewport.h);
    const impX = stateChanged ? (collapsing ? -0.48 : 0.36) : 0;
    const impY = stateChanged ? (collapsing ? 0.42 : -0.30) : 0;

    if (shellState === 'expanded') {
      const w = isMobile ? Math.min(368, sw - 20) : Math.min(492, sw - 28);
      const maxSafeH = isMobile ? Math.max(330, sh - 44) : Math.max(350, sh - 120);
      const extraCall = showLiveCallInIsland ? 116 : 0;
      const extraSong = hasSong ? 104 : 0;
      const desiredH = (isMobile ? 434 : 404) + extraCall + extraSong;
      return { w, h: Math.min(desiredH, maxSafeH), r: isMobile ? 42 : 36, pressed, dragging, collapsing, impulseX: impX, impulseY: impY };
    }
    if (shellState === 'call-compact') {
      return { w: Math.min(isMobile ? 286 : 322, sw - 20), h: isMobile ? 39 : 42, r: 21, pressed, dragging, collapsing, impulseX: impX, impulseY: impY };
    }
    if (shellState === 'compact') {
      const baseW = showSplit ? (isMobile ? 196 : 210) : (isMobile ? 242 : 264);
      return { w: Math.min(baseW, showSplit ? sw - 70 : sw - 24), h: isMobile ? 37 : 40, r: 20, pressed, dragging, collapsing, impulseX: impX, impulseY: impY };
    }
    if (shellState === 'compact-controls') {
      const baseW = showSplit ? (isMobile ? 202 : 220) : (isMobile ? 314 : 332);
      return { w: Math.min(baseW, showSplit ? sw - 70 : sw - 24), h: isMobile ? 37 : 40, r: 20, pressed, dragging, collapsing, impulseX: impX, impulseY: impY };
    }
    if (isMobile) {
      return { w: 48, h: 40, r: 20, pressed, dragging: false, collapsing, impulseX: impX, impulseY: impY };
    }
    return { w: hovered ? 52 : 48, h: 40, r: 20, pressed, dragging, collapsing, impulseX: impX, impulseY: impY };
  }, [shellState, viewport.w, viewport.h, isMobile, showLiveCallInIsland, hasSong, showSplit, hovered, pressed, dragging, stateChanged, collapsing]);

  useIslandSpring(shellRef, springTarget, reduceMotion);
  const avoidOffsetX = useNotchCollisionAvoidance(
    shellState === 'idle' && manualOffsetX === null,
    pageKey,
  );

  // Clamp manual horizontal offset along the top rail whenever viewport or pill width changes
  const collapsedPillWidth = shellState === 'expanded' ? 48 : springTarget.w;
  const maxCollapsedRailOffset = Math.max(0, Math.floor(viewport.w / 2 - collapsedPillWidth / 2 - 12));

  useEffect(() => {
    if (manualOffsetX === null) return;
    const clamped = Math.max(-maxCollapsedRailOffset, Math.min(maxCollapsedRailOffset, manualOffsetX));
    if (clamped !== manualOffsetX) {
      setManualOffsetX(clamped);
      saveManualOffsetX(clamped);
    }
  }, [manualOffsetX, maxCollapsedRailOffset]);

  const currentOffsetX =
    manualOffsetX !== null
      ? Math.max(-maxCollapsedRailOffset, Math.min(maxCollapsedRailOffset, manualOffsetX))
      : Math.max(-maxCollapsedRailOffset, Math.min(maxCollapsedRailOffset, avoidOffsetX));

  const expandedWidth = isMobile
    ? Math.min(368, Math.max(300, viewport.w) - 20)
    : Math.min(492, Math.max(300, viewport.w) - 28);
  const maxExpandedOffset = Math.max(0, Math.floor((viewport.w - expandedWidth) / 2) - 12);
  const clampedExpandedOffsetX = Math.max(
    -maxExpandedOffset,
    Math.min(maxExpandedOffset, currentOffsetX),
  );
  const activeTranslateX = open ? clampedExpandedOffsetX : currentOffsetX;

  const resetManualPosition = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      setManualOffsetX(null);
      saveManualOffsetX(null);
      vibrate();
    },
    [vibrate],
  );

  const handleRailPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (open || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      if (hoverTimerRef.current) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      setPressed(true);
      dragPointerIdRef.current = e.pointerId;
      dragStartXRef.current = e.clientX;
      dragBaseOffsetXRef.current = currentOffsetX;
      dragMovedPxRef.current = 0;
      suppressNextClickRef.current = false;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failure
      }
    },
    [open, currentOffsetX],
  );

  const handleRailPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (open || dragPointerIdRef.current !== e.pointerId) return;
      const dx = e.clientX - dragStartXRef.current;
      dragMovedPxRef.current = Math.max(dragMovedPxRef.current, Math.abs(dx));
      if (Math.abs(dx) >= 6 || dragging) {
        if (!dragging) setDragging(true);
        suppressNextClickRef.current = true;
        const clamped = Math.round(
          Math.max(
            -maxCollapsedRailOffset,
            Math.min(maxCollapsedRailOffset, dragBaseOffsetXRef.current + dx),
          ),
        );
        setManualOffsetX(clamped);
      }
    },
    [open, dragging, maxCollapsedRailOffset],
  );

  const finishRailPointerDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      setPressed(false);
      if (dragPointerIdRef.current !== e.pointerId) return;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragPointerIdRef.current = null;
      const wasDrag = dragMovedPxRef.current >= 6;
      if (wasDrag) {
        const dx = e.clientX - dragStartXRef.current;
        const finalX = Math.round(
          Math.max(
            -maxCollapsedRailOffset,
            Math.min(maxCollapsedRailOffset, dragBaseOffsetXRef.current + dx),
          ),
        );
        setManualOffsetX(finalX);
        saveManualOffsetX(finalX);
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
      }
      setDragging(false);
    },
    [maxCollapsedRailOffset],
  );

  const visualMeta = getNotchVisualMeta(pageKey);
  const activeDest = useMemo(
    () =>
      destinations.find((d) => d.isActive) ??
      destinations.find((d) => d.id === pageKey) ??
      destinations[0],
    [destinations, pageKey],
  );

  const callMeta =
    callPhase === 'speaking' || callPhase === 'thinking' || callPhase === 'connecting' || callPhase === 'listening'
      ? CALL_PHASE_COLORS[callPhase]
      : CALL_PHASE_COLORS.listening;
  const callColor = callMuted && callPhase === 'listening' ? '#ffd60a' : callMeta.color;
  const callStatusLabel =
    callPhase === 'connecting'
      ? 'جاري الاتصال'
      : callPhase === 'thinking'
        ? 'يفكر...'
        : callPhase === 'speaking'
          ? 'يتحدث'
          : callMuted
            ? 'مكتوم'
            : 'يستمع';

  const islandAccent = showLiveCallInIsland ? callColor : visualMeta.accent;
  const islandAccent2 = showLiveCallInIsland ? callMeta.accent2 : visualMeta.g2;

  const visibleDestinations = useMemo(() => {
    const unhidden = destinations.filter(
      (d) => !isPageBlockedByHiddenOrbs(d.id, hiddenSolarOrbs),
    );
    if (cat === 'all') return unhidden;
    return unhidden.filter((d) => getNotchVisualMeta(d.id).cat === cat);
  }, [destinations, cat, hiddenSolarOrbs]);

  const handleHotlineClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      vibrate();
      if (!isCallRunning) {
        close();
        void startCall({ startFloating: true });
      } else {
        close();
      }
    },
    [isCallRunning, startCall, close, vibrate],
  );

  const handleProfileClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      close();
      vibrate();
      if (auth?.user) auth.openProfile();
      else auth?.openAuthModal?.();
    },
    [auth, close, vibrate],
  );

  if (typeof document === 'undefined') return null;

  const cssVars = {
    '--di-accent': islandAccent,
    '--di-accent-2': islandAccent2,
    '--call-color': callColor,
  } as CSSProperties;

  return createPortal(
    <>
      <div
        className={`di-backdrop${open ? ' is-open' : ''}`}
        data-device={isMobile ? 'mobile' : 'desktop'}
        data-nl-agent-ignore="true"
        onClick={close}
        aria-hidden="true"
      />

      <div
        ref={anchorRef}
        className="di-anchor"
        data-device={isMobile ? 'mobile' : 'desktop'}
        data-hidden={hiddenByOverlay ? 'true' : 'false'}
        data-nl-agent-ignore="true"
        style={cssVars}
      >
        <div
          ref={surfaceRef}
          className={`di-cluster${showSplit ? ' is-split' : ''}`}
          style={{
            transform: `translate3d(${activeTranslateX}px, 0px, 0)`,
            transition: dragging
              ? 'none'
              : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div
            ref={shellRef}
            className={`di-shell${dragging ? ' is-dragging' : ''}`}
            data-state={shellState}
            data-device={isMobile ? 'mobile' : 'desktop'}
            role="button"
            tabIndex={0}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="NL Dynamic Island"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && open) {
                e.preventDefault();
                close();
                return;
              }
              if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget && !open) {
                e.preventDefault();
                setHovered(false);
                openPanel();
                vibrate();
              }
            }}
            onMouseEnter={() => {
              if (open) {
                keepIdleAlive();
                return;
              }
              if (!isDesktop || dragging) return;
              setHovered(true);
              if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
              hoverTimerRef.current = window.setTimeout(() => {
                if (dragPointerIdRef.current !== null) return;
                setHovered(false);
                openPanel();
              }, 260);
            }}
            onMouseLeave={() => {
              if (hoverTimerRef.current) {
                window.clearTimeout(hoverTimerRef.current);
                hoverTimerRef.current = null;
              }
              setHovered(false);
              if (open) scheduleIdleCollapse();
            }}
            onPointerDown={handleRailPointerDown}
            onPointerMove={handleRailPointerMove}
            onPointerUp={finishRailPointerDrag}
            onPointerCancel={finishRailPointerDrag}
            onDoubleClick={(e) => {
              if (open || manualOffsetX === null) return;
              if ((e.target as HTMLElement).closest('button')) return;
              resetManualPosition(e);
            }}
            onClick={(e) => {
              if (suppressNextClickRef.current || (e.target as HTMLElement).closest('button')) return;
              if (hoverTimerRef.current) {
                window.clearTimeout(hoverTimerRef.current);
                hoverTimerRef.current = null;
              }
              if (!open) {
                setHovered(false);
                openPanel();
                vibrate();
              }
            }}
          >
            {/* 1. IDLE LAYER */}
            <div className={`di-layer${shellState === 'idle' ? ' is-visible' : ''}`}>
              <div className="di-idle-inner">
                <span className="di-prism-orb di-idle-orb">
                  <span className="di-prism-orb__core">
                    <AnimatedIcon name={visualMeta.animatedIcon} size={14} variant="hud" />
                  </span>
                </span>
              </div>
            </div>

            {/* 2. COMPACT NOW PLAYING LAYER */}
            <div className={`di-layer${shellState === 'compact' || shellState === 'compact-controls' ? ' is-visible' : ''}`}>
              {hasSong && transport && (
                <div className="di-compact-inner">
                  <span className="di-prism-orb di-art-wrap">
                    <span className="di-prism-orb__core">
                      {transport.artworkUrl ? (
                        <img src={transport.artworkUrl} alt="" className="di-art-sm" />
                      ) : (
                        <AnimatedIcon
                          name={transport.source === 'radio' ? 'radio' : 'music'}
                          size={13}
                          variant="hud"
                        />
                      )}
                    </span>
                  </span>
                  <span className="di-compact-meta">
                    <span className="di-compact-title">{transport.title}</span>
                    {transport.subtitle && <span className="di-compact-sub">{transport.subtitle}</span>}
                  </span>
                  {shellState === 'compact-controls' && (
                    <span className="di-compact-controls">
                      <button
                        type="button"
                        className="di-mini-btn"
                        aria-label={transport.isPlaying ? 'Pause' : 'Play'}
                        onClick={(e) => { e.stopPropagation(); transport.onToggle(); }}
                      >
                        {transport.isPlaying ? <Pause size={12} /> : <Play size={12} />}
                      </button>
                      {transport.canNext && (
                        <button
                          type="button"
                          className="di-mini-btn"
                          aria-label="Next"
                          onClick={(e) => { e.stopPropagation(); transport.onNext(); }}
                        >
                          <SkipForward size={12} />
                        </button>
                      )}
                    </span>
                  )}
                  <span className={`di-eq${transport.isPlaying ? '' : ' is-paused'}`} aria-hidden="true">
                    <i /><i /><i /><i /><i /><i />
                  </span>
                </div>
              )}
            </div>

            {/* 2B. COMPACT LIVE AI CALL LAYER (Replaces FloatingCallBubble.tsx) */}
            <div
              className={`di-layer${shellState === 'call-compact' ? ' is-visible' : ''}`}
              data-floating-call-bubble="true"
            >
              {showLiveCallInIsland && (
                <div className="di-call-compact">
                  <button
                    type="button"
                    className="di-call-orb-sm"
                    title="العودة إلى نافذة المكالمة"
                    aria-label="العودة إلى نافذة المكالمة"
                    onClick={(e) => { e.stopPropagation(); restoreFullCall(); }}
                  >
                    <span ref={callRingCompactRef} className="di-call-orb-ring" aria-hidden="true" />
                    <Maximize2 size={12} strokeWidth={2.3} />
                  </button>
                  <span className="di-call-compact-meta">
                    <span className="di-call-compact-top">
                      <span className="di-call-compact-name">مكالمة NL</span>
                      <span className="di-call-compact-timer">{formatDuration(callSeconds)}</span>
                    </span>
                    <span className="di-call-compact-status">{callStatusLabel}</span>
                  </span>
                  <span ref={callBarsCompactRef} className="di-voice-bars" aria-hidden="true">
                    <i /><i /><i /><i /><i />
                  </span>
                  <span className="di-call-mini-actions">
                    <button
                      type="button"
                      className={`di-call-btn${callMuted ? ' is-muted' : ''}`}
                      aria-label={callMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                      aria-pressed={callMuted}
                      onClick={(e) => { e.stopPropagation(); toggleCallMute(); }}
                    >
                      {callMuted ? <MicOff size={12} /> : <Mic size={12} />}
                    </button>
                    <button
                      type="button"
                      className="di-call-btn di-call-btn--end"
                      aria-label="إنهاء المكالمة"
                      onClick={(e) => { e.stopPropagation(); void endCall('user'); }}
                    >
                      <PhoneOff size={12} />
                    </button>
                  </span>
                </div>
              )}
            </div>

            {/* 3. EXPANDED CRYSTAL GLASS WINDOW (Unified Desktop & Mobile) */}
            <div className={`di-layer${shellState === 'expanded' ? ' is-visible' : ''}`}>
              <div className="di-exp-inner">
                <span className="di-mobile-grabber" aria-hidden="true" />

                <div className="di-exp-header">
                  <div className="di-exp-brand">
                    <span className="di-prism-orb di-exp-badge">
                      <span className="di-prism-orb__core">
                        <AnimatedIcon name={visualMeta.animatedIcon} size={18} variant="hud" />
                      </span>
                    </span>
                    <div className="di-exp-meta">
                      <span className="di-exp-title">{activeDest?.label ?? 'Home'}</span>
                      <span className="di-exp-sub">{activeDest?.title ?? 'NL Workspace'}</span>
                    </div>
                  </div>
                  <div className="di-exp-header-right">
                    {manualOffsetX !== null && (
                      <button
                        type="button"
                        className="di-close-btn"
                        style={{ width: 'auto', padding: '0 8px', gap: 4, fontSize: 10, fontWeight: 700 }}
                        onClick={resetManualPosition}
                        title="إعادة للوضع التلقائي"
                        aria-label="إعادة للوضع التلقائي"
                      >
                        <RotateCcw size={11} strokeWidth={2.4} />
                        <span>إعادة للوضع التلقائي</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`di-quick-call-btn${showLiveCallInIsland ? ' is-live' : ''}`}
                      onClick={handleHotlineClick}
                      title="Start Hotline voice call inside Dynamic Island"
                    >
                      <span className="di-quick-call-btn__dot" aria-hidden="true" />
                      <Phone size={13} strokeWidth={2.3} />
                      <span>{showLiveCallInIsland ? callStatusLabel : 'Hotline'}</span>
                    </button>
                    <button
                      type="button"
                      className="di-close-btn"
                      aria-label="Close"
                      onClick={(e) => { e.stopPropagation(); close(); }}
                    >
                      <X size={14} strokeWidth={2.4} />
                    </button>
                  </div>
                </div>

                {/* Live Call Console Card (when active) */}
                {showLiveCallInIsland && (
                  <div className="di-call-card" data-floating-call-bubble="true">
                    <div className="di-call-card-top">
                      <button
                        type="button"
                        className="di-call-orb-lg"
                        title="العودة إلى نافذة المكالمة"
                        aria-label="العودة إلى نافذة المكالمة"
                        onClick={(e) => { e.stopPropagation(); close(); restoreFullCall(); }}
                      >
                        <span ref={callRingExpandedRef} className="di-call-orb-ring" aria-hidden="true" />
                        <Maximize2 size={16} strokeWidth={2.2} />
                      </button>
                      <div className="di-call-card-info">
                        <div className="di-call-card-title">
                          <span>مكالمة NL</span>
                          <span className="di-call-phase-pill">{callStatusLabel}</span>
                        </div>
                        <div className="di-call-card-sub">
                          متصل أثناء التصفح · {formatDuration(callSeconds)}
                        </div>
                      </div>
                      <span ref={callBarsExpandedRef} className="di-voice-bars" aria-hidden="true">
                        <i /><i /><i /><i /><i /><i /><i />
                      </span>
                    </div>
                    <div className="di-call-card-actions">
                      <button
                        type="button"
                        className="di-call-act di-call-act--restore"
                        onClick={(e) => { e.stopPropagation(); close(); restoreFullCall(); }}
                      >
                        <Maximize2 size={13} />
                        <span>فتح المكالمة</span>
                      </button>
                      <button
                        type="button"
                        className={`di-call-act${callMuted ? ' is-muted' : ''}`}
                        aria-pressed={callMuted}
                        onClick={(e) => { e.stopPropagation(); toggleCallMute(); }}
                      >
                        {callMuted ? <MicOff size={13} /> : <Mic size={13} />}
                        <span>{callMuted ? 'مكتوم' : 'كتم'}</span>
                      </button>
                      <button
                        type="button"
                        className="di-call-act di-call-act--end"
                        onClick={(e) => { e.stopPropagation(); void endCall('user'); }}
                      >
                        <PhoneOff size={13} />
                        <span>إنهاء</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Now Playing Card (when active) */}
                {hasSong && transport && (
                  <div className="di-music-card">
                    <div
                      className="di-music-top"
                      onClick={(e) => {
                        if (transport.source === 'radio') {
                          e.stopPropagation();
                          openRadio();
                          close();
                          vibrate();
                        }
                      }}
                      style={transport.source === 'radio' ? { cursor: 'pointer' } : undefined}
                      title={transport.source === 'radio' ? 'فتح راديو العالم الحي (/radio)' : undefined}
                    >
                      <span className="di-prism-orb di-art-lg-wrap">
                        <span className="di-prism-orb__core">
                          {transport.artworkUrl ? (
                            <img src={transport.artworkUrl} alt="" className="di-art-lg" />
                          ) : (
                            <AnimatedIcon
                              name={transport.source === 'radio' ? 'radio' : 'music'}
                              size={18}
                              variant="hud"
                            />
                          )}
                        </span>
                      </span>
                      <div className="di-music-info">
                        <div className="di-music-title">{transport.title}</div>
                        {transport.subtitle && <div className="di-music-artist">{transport.subtitle}</div>}
                      </div>
                      <span className={`di-eq${transport.isPlaying ? '' : ' is-paused'}`} aria-hidden="true">
                        <i /><i /><i /><i /><i /><i />
                      </span>
                    </div>
                    <div className="di-transport">
                      {transport.canPrev && (
                        <button type="button" className="di-tbtn" aria-label="Previous" onClick={(e) => { e.stopPropagation(); transport.onPrev(); }}>
                          <SkipBack size={15} />
                        </button>
                      )}
                      <button type="button" className="di-tbtn di-tbtn--play" aria-label={transport.isPlaying ? 'Pause' : 'Play'} onClick={(e) => { e.stopPropagation(); transport.onToggle(); }}>
                        {transport.isPlaying ? <Pause size={16} /> : <Play size={16} />}
                      </button>
                      {transport.canNext && (
                        <button type="button" className="di-tbtn" aria-label="Next" onClick={(e) => { e.stopPropagation(); transport.onNext(); }}>
                          <SkipForward size={15} />
                        </button>
                      )}
                      <button type="button" className="di-tbtn di-tbtn--stop" aria-label="Stop" onClick={(e) => { e.stopPropagation(); transport.onStop(); }}>
                        <Square size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Category Filter Tabs */}
                <div className="di-cats" role="tablist" aria-label="Categories">
                  {NOTCH_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={cat === c.id}
                      className={`di-cat-pill${cat === c.id ? ' is-active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); setCat(c.id); }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* 30-Destination Pure Soft-Glow Animated Icon Grid */}
                <div className="di-grid-wrap">
                  <div className="di-grid" role="menu">
                    {visibleDestinations.map((dest) => {
                      const vm = getNotchVisualMeta(dest.id);
                      const isActive = dest.isActive || dest.id === pageKey;
                      return (
                        <a
                          key={dest.id}
                          href={dest.href ?? '#'}
                          role="menuitem"
                          aria-label={dest.ariaLabel ?? dest.label}
                          className={`di-tile${isActive ? ' is-active' : ''}`}
                          style={
                            {
                              '--tile-accent': vm.accent,
                              '--tile-g1': vm.g1,
                              '--tile-g2': vm.g2,
                            } as CSSProperties
                          }
                          title={dest.title ?? dest.label}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            e.stopPropagation();
                            dest.onClick();
                          }}
                        >
                          <span className="di-tile__ico">
                            <AnimatedIcon name={vm.animatedIcon} size={22} variant="hud" />
                          </span>
                          <span className="di-tile__lbl">{dest.label}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>

                {/* Pinned Footer Dock */}
                <div className="di-footer">
                  <button
                    type="button"
                    className="di-foot-btn"
                    aria-pressed={isSiteMuted}
                    onClick={(e) => {
                      e.stopPropagation();
                      audioManager.toggleMuted();
                      vibrate();
                    }}
                  >
                    {isSiteMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                    <span>{isSiteMuted ? 'Muted' : 'Sound'}</span>
                  </button>
                  <button
                    type="button"
                    className="di-foot-btn"
                    onClick={handleProfileClick}
                  >
                    <UserRound size={14} />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    className="di-foot-btn di-foot-btn--exit"
                    onClick={(e) => {
                      e.stopPropagation();
                      close();
                      returnToWelcome();
                      vibrate();
                    }}
                  >
                    <LogOut size={14} />
                    <span>Exit</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Detached Split Bubble for Audio Conflict */}
          <button
            type="button"
            className="di-split-bubble"
            title="Stop background audio"
            aria-label="Stop background audio"
            onClick={(e) => {
              e.stopPropagation();
              conflict.keepSong();
            }}
          >
            <Volume2 size={16} />
          </button>
        </div>

        {/* Audio Conflict Resolution Bar */}
        {showSplit && (
          <div className="di-conflict-bar">
            <button type="button" className="di-conflict-pill" onClick={() => conflict.keepBg()}>
              <VolumeX size={12} />
              <span>Silence Song</span>
            </button>
            <button type="button" className="di-conflict-pill di-conflict-pill--bg" onClick={() => conflict.keepSong()}>
              <Square size={11} />
              <span>Stop BG</span>
            </button>
          </div>
        )}

        {/* Pre-Disconnect Silence Warning Whisper (from FloatingCallBubble.tsx) */}
        {showLiveCallInIsland && silenceWarningSecondsLeft !== null && (
          <div className="di-silence-whisper" data-floating-call-bubble="true">
            <span>{`صمت مطوّل — ستُغلق المكالمة خلال ${silenceWarningSecondsLeft} ث`}</span>
            <button
              type="button"
              className="di-silence-keep"
              onClick={(e) => {
                e.stopPropagation();
                keepCallActive();
              }}
            >
              إبقاء المكالمة
            </button>
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}

export function NotchIsland() {
  const [routeResetKey, setRouteResetKey] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : 'init',
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncPath = () => setRouteResetKey(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  return (
    <Boundary resetKey={routeResetKey}>
      <NotchIslandInner />
    </Boundary>
  );
}

export default NotchIsland;
