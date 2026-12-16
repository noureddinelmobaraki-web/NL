import {
  Component,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Compass, Home, RefreshCw, X } from 'lucide-react';
import { useDeviceType } from '../../hooks/useDeviceType';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { ActiveCallPill } from '../../features/call/ActiveCallPill';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { beginTimeFreeze, endTimeFreeze } from '../../utils/timeFreezeController';
import '../../styles/components/notch-aero.css';
import './gtaWheelSwitcher.css';

type OverlayState = 'closed' | 'opening' | 'open' | 'closing';

const OPEN_SETTLE_MS = 180;
const CLOSE_SETTLE_MS = 150;
const LONG_PRESS_MS = 420;

const loadWheelModule = () =>
  import('../../features/mobileWheelHome/MobileWheelHomeScreen').then((m) => ({
    default: m.MobileWheelHomeScreen,
  }));

let prefetchedWheelPromise: Promise<unknown> | null = null;

function prefetchWheelModule(): void {
  if (prefetchedWheelPromise) return;
  prefetchedWheelPromise = loadWheelModule().catch(() => {
    prefetchedWheelPromise = null;
  });
}

const LazyWheelOverlay = lazyWithRetry(loadWheelModule, 'nl_wheel_overlay');

interface WheelErrorBoundaryProps {
  children: ReactNode;
  resetKey: number;
  onReload: () => void;
  onClose: () => void;
}

interface WheelErrorBoundaryState {
  hasError: boolean;
}

class WheelOverlayErrorBoundary extends Component<
  WheelErrorBoundaryProps,
  WheelErrorBoundaryState
> {
  state: WheelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): WheelErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('[WheelOverlayErrorBoundary]', error, info);
  }

  componentDidUpdate(prevProps: WheelErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="nl-wheel-fallback-card" role="alert">
          <p className="nl-wheel-fallback-title">World Wheel paused</p>
          <p className="nl-wheel-fallback-sub">
            The overlay hit a temporary module load issue. You can reload it or return to your page.
          </p>
          <div className="nl-wheel-fallback-actions">
            <button
              type="button"
              className="nl-wheel-fallback-btn nl-wheel-fallback-btn--primary"
              onClick={this.props.onReload}
            >
              <RefreshCw size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Reload Wheel</span>
            </button>
            <button
              type="button"
              className="nl-wheel-fallback-btn"
              onClick={this.props.onClose}
            >
              <X size={14} strokeWidth={2.2} aria-hidden="true" />
              <span>Close (Esc)</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WheelLoadingPulse() {
  return (
    <div className="nl-wheel-loading-pulse" role="status" aria-label="Loading World Wheel">
      <span className="nl-wheel-loading-ring" aria-hidden="true" />
      <span className="nl-wheel-loading-label">NL</span>
    </div>
  );
}

export const NotchIsland = memo(function NotchIsland() {
  const { isMobile } = useDeviceType();
  const { activePage } = useAppNavigation();
  const { openMainHome } = useAppActions();

  const [overlayState, setOverlayState] = useState<OverlayState>('closed');
  const [hasMountedWheel, setHasMountedWheel] = useState(false);
  const [wheelResetKey, setWheelResetKey] = useState(0);
  const [dockExpanded, setDockExpanded] = useState(false);

  const stateRef = useRef<OverlayState>('closed');
  stateRef.current = overlayState;

  const transitionTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const overlayShellRef = useRef<HTMLDivElement | null>(null);
  const prevActivePageRef = useRef(activePage);
  const navigatedCloseRef = useRef(false);

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
  }, []);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const openOverlay = useCallback(() => {
    clearTransitionTimer();
    navigatedCloseRef.current = false;
    prefetchWheelModule();
    setHasMountedWheel(true);
    setDockExpanded(false);

    if (stateRef.current === 'open' || stateRef.current === 'opening') {
      return;
    }

    stateRef.current = 'opening';
    setOverlayState('opening');
    beginTimeFreeze({ playAudio: true });

    transitionTimerRef.current = window.setTimeout(() => {
      transitionTimerRef.current = null;
      if (stateRef.current === 'opening') {
        stateRef.current = 'open';
        setOverlayState('open');
      }
    }, OPEN_SETTLE_MS);
  }, [clearTransitionTimer]);

  const closeOverlay = useCallback(
    (options?: { navigated?: boolean; immediate?: boolean }) => {
      clearTransitionTimer();
      const navigated = Boolean(options?.navigated);
      navigatedCloseRef.current = navigated;

      // Always release freeze immediately so underlying stage can never get stuck
      endTimeFreeze({ navigated, playAudio: !navigated });

      if (stateRef.current === 'closed') {
        return;
      }

      if (options?.immediate || navigated) {
        stateRef.current = 'closed';
        setOverlayState('closed');
        return;
      }

      stateRef.current = 'closing';
      setOverlayState('closing');

      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        if (stateRef.current === 'closing') {
          stateRef.current = 'closed';
          setOverlayState('closed');
        }
      }, CLOSE_SETTLE_MS);
    },
    [clearTransitionTimer],
  );

  const handleWheelCloseCallback = useCallback(
    (options?: { navigated?: boolean }) => {
      closeOverlay({ navigated: Boolean(options?.navigated) });
    },
    [closeOverlay],
  );

  const toggleOverlay = useCallback(() => {
    const current = stateRef.current;
    if (current === 'open' || current === 'opening') {
      closeOverlay();
    } else {
      openOverlay();
    }
  }, [closeOverlay, openOverlay]);

  const handleQuickHome = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setDockExpanded(false);
      closeOverlay({ navigated: true, immediate: true });
      openMainHome();
    },
    [closeOverlay, openMainHome],
  );

  const handleReloadWheel = useCallback(() => {
    prefetchedWheelPromise = null;
    prefetchWheelModule();
    setWheelResetKey((k) => k + 1);
  }, []);

  // Background idle prefetch so first open is instant
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => prefetchWheelModule(), { timeout: 2000 });
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(() => prefetchWheelModule(), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  // Guaranteed cleanup whenever activePage changes so stage can never remain frozen
  useEffect(() => {
    if (prevActivePageRef.current !== activePage) {
      prevActivePageRef.current = activePage;
      closeOverlay({ navigated: true, immediate: true });
    }
  }, [activePage, closeOverlay]);

  // Guaranteed unmount cleanup
  useEffect(() => {
    return () => {
      clearTransitionTimer();
      clearLongPressTimer();
      endTimeFreeze({ navigated: true, playAudio: false });
    };
  }, [clearLongPressTimer, clearTransitionTimer]);

  // Keep inert synced on the kept-warm overlay shell when closed
  const isOverlayActive = overlayState === 'opening' || overlayState === 'open';
  const isOverlayVisible = overlayState !== 'closed';

  useEffect(() => {
    const shell = overlayShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!shell) return;
    shell.inert = !isOverlayActive;
  }, [isOverlayActive, hasMountedWheel]);

  // Global Shift+M toggle and outer-shell Escape close (always works even if inner wheel fails)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (stateRef.current === 'opening' || stateRef.current === 'open')) {
        // Let open inner sub-sheets (search / all-worlds) consume Escape first if marked
        const activeModal = document.querySelector(
          '.nl-gta-wheel-overlay .mwh-search-backdrop, .nl-gta-wheel-overlay .mwh-allworlds-backdrop',
        );
        if (activeModal) {
          return;
        }
        e.preventDefault();
        closeOverlay();
        return;
      }

      if (e.shiftKey && (e.key === 'M' || e.key === 'm')) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        toggleOverlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeOverlay, toggleOverlay]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        className={`nl-wheel-dock-bar${dockExpanded ? ' is-expanded' : ''}${isOverlayVisible ? ' is-overlay-open' : ''}`}
        data-nl-agent-ignore="true"
        onMouseEnter={() => {
          prefetchWheelModule();
          if (!isMobile) setDockExpanded(true);
        }}
        onMouseLeave={() => {
          if (!isMobile) setDockExpanded(false);
        }}
        onFocus={() => prefetchWheelModule()}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDockExpanded(false);
          }
        }}
      >
        <div className="nl-wheel-pill-cluster">
          <button
            type="button"
            className="nl-wheel-trigger-pill"
            data-compact-touch="true"
            aria-expanded={isOverlayActive}
            aria-label="Open NL World Wheel"
            onPointerEnter={prefetchWheelModule}
            onFocus={prefetchWheelModule}
            onPointerDown={() => {
              prefetchWheelModule();
              if (isMobile) {
                clearLongPressTimer();
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressTimerRef.current = null;
                  setDockExpanded(true);
                }, LONG_PRESS_MS);
              }
            }}
            onPointerUp={clearLongPressTimer}
            onPointerCancel={clearLongPressTimer}
            onClick={toggleOverlay}
          >
            <Compass size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>NL</span>
          </button>

          <button
            type="button"
            className="nl-wheel-quick-home-btn"
            data-compact-touch="true"
            aria-label="Go to Classic Home"
            title="Classic Home (/home)"
            onClick={handleQuickHome}
          >
            <Home size={13} strokeWidth={2.3} aria-hidden="true" />
          </button>
        </div>

        <ActiveCallPill />
      </div>

      {hasMountedWheel && (
        <div
          ref={overlayShellRef}
          className={`nl-gta-wheel-overlay nl-gta-wheel-overlay--${overlayState}`}
          role="dialog"
          aria-modal={isOverlayActive ? 'true' : undefined}
          aria-hidden={!isOverlayActive}
          aria-label="NL World Switcher"
          data-nl-agent-ignore="true"
          data-overlay-state={overlayState}
          onClick={(e) => {
            if (e.target === e.currentTarget && isOverlayActive) {
              closeOverlay();
            }
          }}
        >
          <button
            type="button"
            className="nl-wheel-emergency-close"
            aria-label="Close World Switcher"
            title="Close (Esc)"
            onClick={() => closeOverlay()}
          >
            <X size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>

          <WheelOverlayErrorBoundary
            resetKey={wheelResetKey}
            onReload={handleReloadWheel}
            onClose={() => closeOverlay()}
          >
            <Suspense fallback={<WheelLoadingPulse />}>
              <LazyWheelOverlay
                key={wheelResetKey}
                variant={isMobile ? 'mobile' : 'desktop'}
                mode="overlay"
                isOverlayOpen={isOverlayActive}
                onCloseOverlay={handleWheelCloseCallback}
              />
            </Suspense>
          </WheelOverlayErrorBoundary>
        </div>
      )}
    </>,
    document.body,
  );
});

export default NotchIsland;
