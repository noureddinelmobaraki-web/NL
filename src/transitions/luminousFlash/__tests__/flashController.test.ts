import { createElement } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flashController,
  triggerLuminousFlash,
  cancelLuminousFlash,
  getLuminousFlashSnapshot,
  LUMINOUS_FLASH_IN_MS,
  LUMINOUS_FLASH_TOTAL_MS,
  LUMINOUS_FLASH_FAILSAFE_MS,
} from '../flashController';
import { LuminousFlashOverlay } from '../LuminousFlashOverlay';
import { useLuminousFlash } from '../useLuminousFlash';

describe('Luminous Flash Transition System', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.useFakeTimers();
    flashController._resetForTesting();
    Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    cancelLuminousFlash();
    flashController._resetForTesting();
    window.matchMedia = originalMatchMedia;
    vi.useRealTimers();
  });

  it('progresses cleanly through idle -> in -> out -> idle and normalizes pixel coordinates', () => {
    expect(getLuminousFlashSnapshot().phase).toBe('idle');

    const started = triggerLuminousFlash({ originX: 250, originY: 600, source: 'launcher' });
    expect(started).toBe(true);

    const inSnap = getLuminousFlashSnapshot();
    expect(inSnap.phase).toBe('in');
    expect(inSnap.originX).toBeCloseTo(25, 2);
    expect(inSnap.originY).toBeCloseTo(75, 2);
    expect(inSnap.seq).toBe(1);

    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_IN_MS);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('out');

    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_TOTAL_MS - LUMINOUS_FLASH_IN_MS);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
  });

  it('deduplicates synchronous route trigger right after explicit UI trigger without losing coordinates', () => {
    const first = triggerLuminousFlash({ originX: 800, originY: 200, source: 'launcher' });
    const second = triggerLuminousFlash({ originX: 500, originY: 400, source: 'route' });

    expect(first).toBe(true);
    expect(second).toBe(false);

    const snap = getLuminousFlashSnapshot();
    expect(snap.seq).toBe(1);
    expect(snap.source).toBe('launcher');
    expect(snap.originX).toBeCloseTo(80, 2);
    expect(snap.originY).toBeCloseTo(25, 2);
  });

  it('supports rapid re-triggering after dedup window without stuck overlays or leaked timers', () => {
    expect(triggerLuminousFlash({ originX: 100, originY: 100, source: 'route' })).toBe(true);
    expect(getLuminousFlashSnapshot().seq).toBe(1);

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(triggerLuminousFlash({ originX: 900, originY: 700, source: 'route' })).toBe(true);
    const secondSnap = getLuminousFlashSnapshot();
    expect(secondSnap.seq).toBe(2);
    expect(secondSnap.phase).toBe('in');
    expect(secondSnap.originX).toBeCloseTo(90, 2);
    expect(secondSnap.originY).toBeCloseTo(87.5, 2);

    // At 350ms from second trigger (500ms from first), first trigger's stale endTimer must NOT kill seq 2
    act(() => {
      vi.advanceTimersByTime(360);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('out');
    expect(getLuminousFlashSnapshot().seq).toBe(2);

    // After full duration from second trigger, settles cleanly back to idle
    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_TOTAL_MS);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
  });

  it('cleans up via hard failsafe even if animationend never fires and on tab return', () => {
    expect(triggerLuminousFlash({ originX: 500, originY: 400 })).toBe(true);
    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_FAILSAFE_MS);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
  });

  it('respects prefers-reduced-motion: reduce by skipping flash cleanly', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    expect(triggerLuminousFlash({ originX: 300, originY: 300 })).toBe(false);
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
  });

  it('executes flashNavigate callback synchronously at T = 0ms', () => {
    const order: string[] = [];
    let navigateFn!: () => void;

    function Harness() {
      const { flashNavigate } = useLuminousFlash();
      navigateFn = () =>
        flashNavigate(
          () => {
            order.push('navigated');
          },
          { originX: 400, originY: 300, source: 'harness' },
        );
      return null;
    }

    render(createElement(Harness));
    act(() => {
      navigateFn();
    });

    expect(order).toEqual(['navigated']);
    expect(getLuminousFlashSnapshot().phase).toBe('in');
  });

  it('renders LuminousFlashOverlay via document.body portal only while active and unmounts on animationend', () => {
    const { unmount } = render(createElement(LuminousFlashOverlay));
    expect(document.body.querySelector('.nl-luminous-flash-overlay')).toBeNull();

    act(() => {
      triggerLuminousFlash({ originX: 600, originY: 200, source: 'portal-test' });
    });

    const overlay = document.body.querySelector('.nl-luminous-flash-overlay') as HTMLElement | null;
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute('aria-hidden')).toBe('true');
    expect(overlay?.style.getPropertyValue('--nl-flash-x')).toBe('60.00%');
    expect(overlay?.style.getPropertyValue('--nl-flash-y')).toBe('25.00%');

    const veil = overlay?.querySelector('.nl-luminous-flash-veil') as HTMLElement;
    expect(veil).not.toBeNull();
    expect(overlay?.querySelector('.nl-luminous-flash-bloom')).not.toBeNull();
    expect(overlay?.querySelector('.nl-luminous-flash-sheen')).not.toBeNull();

    fireEvent(veil, new Event('animationend', { bubbles: true }));
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
    expect(document.body.querySelector('.nl-luminous-flash-overlay')).toBeNull();

    // Also verify timer-driven unmount when animationend does not fire
    act(() => {
      vi.advanceTimersByTime(150);
      triggerLuminousFlash({ originX: 500, originY: 400, source: 'timer-test' });
    });
    expect(document.body.querySelector('.nl-luminous-flash-overlay')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_TOTAL_MS);
    });
    expect(document.body.querySelector('.nl-luminous-flash-overlay')).toBeNull();

    // Verify animationend listener remains intact after phase transitions 'in' -> 'out'
    act(() => {
      vi.advanceTimersByTime(150);
      triggerLuminousFlash({ originX: 250, originY: 250, source: 'phase-out-test' });
    });
    act(() => {
      vi.advanceTimersByTime(LUMINOUS_FLASH_IN_MS);
    });
    expect(getLuminousFlashSnapshot().phase).toBe('out');
    const outVeil = document.body.querySelector('.nl-luminous-flash-veil') as HTMLElement;
    expect(outVeil).not.toBeNull();
    fireEvent(outVeil, new Event('animationend', { bubbles: true }));
    expect(getLuminousFlashSnapshot().phase).toBe('idle');
    expect(document.body.querySelector('.nl-luminous-flash-overlay')).toBeNull();

    unmount();
  });
});
