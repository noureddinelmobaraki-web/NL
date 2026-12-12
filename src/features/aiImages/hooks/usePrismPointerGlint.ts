/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * usePrismPointerGlint — Zero-re-render pointer optical glint controller.
 * - Single passive `pointermove` listener on the `[data-nl-skin="prism-crystal-light"]` root.
 * - Disabled automatically on touch/coarse-pointer devices and `prefers-reduced-motion: reduce`.
 * - Updates `--prism-mx` and `--prism-my` via `requestAnimationFrame` directly on DOM refs
 *   so interactive crystal surfaces exhibit smooth optical sheen with zero React re-renders.
 */

import { useEffect, type RefObject } from 'react';

export function usePrismPointerGlint(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl || typeof window === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(hover: none)').matches ||
        window.matchMedia('(pointer: coarse)').matches);
    if (isCoarsePointer) return;

    let rafId: number | null = null;
    let pendingTarget: HTMLElement | null = null;
    let pendingClientX = 0;
    let pendingClientY = 0;

    const flush = () => {
      rafId = null;
      const target = pendingTarget;
      if (!target || !target.isConnected) return;
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const localX = pendingClientX - rect.left;
      const localY = pendingClientY - rect.top;
      target.style.setProperty('--prism-mx', `${localX.toFixed(1)}px`);
      target.style.setProperty('--prism-my', `${localY.toFixed(1)}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rawTarget = event.target as HTMLElement | null;
      const card = rawTarget?.closest?.('.nl-prism-interactive') as HTMLElement | null;
      if (!card) return;
      pendingTarget = card;
      pendingClientX = event.clientX;
      pendingClientY = event.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    rootEl.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      rootEl.removeEventListener('pointermove', onPointerMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [rootRef]);
}
