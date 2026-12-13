import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Compass } from 'lucide-react';
import { useDeviceType } from '../../hooks/useDeviceType';
import { ActiveCallPill } from '../../features/call/ActiveCallPill';
import './gtaWheelSwitcher.css';

const LazyWheelOverlay = lazy(() =>
  import('../../features/mobileWheelHome/MobileWheelHomeScreen').then((m) => ({
    default: m.MobileWheelHomeScreen,
  })),
);

export function NotchIsland() {
  const { isMobile } = useDeviceType();
  const [open, setOpen] = useState(false);

  const closeOverlay = useCallback(() => setOpen(false), []);
  const toggleOverlay = useCallback(() => setOpen((prev) => !prev), []);

  // Freeze/unfreeze underlying app cleanly when overlay opens
  useEffect(() => {
    const root = document.documentElement;
    if (open) {
      root.setAttribute('data-nl-time-freeze', 'true');
      root.setAttribute('data-island-open', 'true');
    } else {
      root.removeAttribute('data-nl-time-freeze');
      root.removeAttribute('data-island-open');
    }
    window.dispatchEvent(new CustomEvent('nl:time-freeze', { detail: { frozen: open } }));
    return () => {
      root.removeAttribute('data-nl-time-freeze');
      root.removeAttribute('data-island-open');
      window.dispatchEvent(new CustomEvent('nl:time-freeze', { detail: { frozen: false } }));
    };
  }, [open]);

  // Global Shift+M hotkey toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [toggleOverlay]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div className="nl-wheel-dock-bar" data-nl-agent-ignore="true">
        <button
          type="button"
          className="nl-wheel-trigger-pill"
          data-compact-touch="true"
          aria-expanded={open}
          aria-label="Open NL World Wheel"
          onClick={toggleOverlay}
        >
          <Compass size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>NL</span>
        </button>

        <ActiveCallPill />
      </div>

      {open && (
        <div
          className="nl-gta-wheel-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="NL World Switcher"
          data-nl-agent-ignore="true"
        >
          <Suspense fallback={null}>
            <LazyWheelOverlay
              variant={isMobile ? 'mobile' : 'desktop'}
              mode="overlay"
              onCloseOverlay={closeOverlay}
            />
          </Suspense>
        </div>
      )}
    </>,
    document.body,
  );
}

export default NotchIsland;
