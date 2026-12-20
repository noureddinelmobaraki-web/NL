/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mobile & iOS Safari visualViewport keyboard-tracking hook for Elohim Sanctum.
 * Writes `--elohim-vv-h`, `--elohim-vv-top`, `--elohim-kb-inset`, and `data-kb-open`
 * via requestAnimationFrame directly to the stage element without React re-renders.
 */

import { useEffect, type RefObject } from 'react';

const KB_OPEN_THRESHOLD_PX = 120;
const MIN_VALID_HEIGHT_PX = 120;
const PINCH_ZOOM_EPSILON = 0.05;

export function useElohimVisualViewport(stageRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let rafId = 0;
    let baselineHeight = window.innerHeight;

    const applyViewportMetrics = () => {
      rafId = 0;
      const stage = stageRef.current;
      if (!stage) return;

      const vv = window.visualViewport;
      if (vv && Math.abs((vv.scale || 1) - 1) > PINCH_ZOOM_EPSILON) {
        return;
      }

      const layoutHeight = window.innerHeight;
      if (Number.isFinite(layoutHeight) && layoutHeight > baselineHeight) {
        baselineHeight = layoutHeight;
      }

      const rawHeight = vv ? vv.height : layoutHeight;
      if (
        !Number.isFinite(rawHeight) ||
        rawHeight < MIN_VALID_HEIGHT_PX ||
        rawHeight > layoutHeight + 100
      ) {
        return;
      }

      const vvTop = vv && Number.isFinite(vv.offsetTop) ? Math.max(0, vv.offsetTop) : 0;
      const referenceHeight = Math.max(layoutHeight, baselineHeight);
      const rawKbInset = Math.max(0, referenceHeight - rawHeight - vvTop);
      const kbInset = rawKbInset > KB_OPEN_THRESHOLD_PX ? rawKbInset : 0;
      const isKbOpen = kbInset > 0;

      stage.style.setProperty('--elohim-vv-h', `${Math.round(rawHeight)}px`);
      stage.style.setProperty('--elohim-vv-top', `${Math.round(vvTop)}px`);
      stage.style.setProperty('--elohim-kb-inset', `${Math.round(kbInset)}px`);
      stage.dataset.kbOpen = isKbOpen ? 'true' : 'false';
      document.body.classList.toggle('keyboard-open', isKbOpen);
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(applyViewportMetrics);
    };

    const onOrientationChange = () => {
      baselineHeight = window.innerHeight;
      scheduleSync();
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      const stage = stageRef.current;
      if (
        stage &&
        target instanceof HTMLElement &&
        stage.contains(target) &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        window.requestAnimationFrame(() => {
          window.scrollTo(0, 0);
          scheduleSync();
        });
      }
    };

    const onFocusOut = () => {
      scheduleSync();
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', onOrientationChange);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);

    applyViewportMetrics();

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', onOrientationChange);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.body.classList.remove('keyboard-open');
    };
  }, [stageRef]);
}
