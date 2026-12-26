/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef, type RefObject } from 'react';
import { historyLayerManager } from '../context/historyLayerManager';
import { useBackToClose } from './useBackToClose';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export interface UseDialogA11yOptions {
  active: boolean;
  onClose: () => void;
  containerRef: RefObject<HTMLElement | null>;
  priority?: number;
  layerId?: string;
  lockScroll?: boolean;
  closeOnEscape?: boolean;
  initialFocus?: boolean;
  restoreFocus?: boolean;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      !el.closest('[inert]') &&
      el.getClientRects().length > 0,
  );
}

export function useDialogA11y({
  active,
  onClose,
  containerRef,
  priority = 20,
  layerId,
  lockScroll = false,
  closeOnEscape = true,
  initialFocus = true,
  restoreFocus = true,
}: UseDialogA11yOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useBackToClose(active, onClose, { priority, layerId });

  useEffect(() => {
    if (!active || !lockScroll || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [active, lockScroll]);

  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (initialFocus) {
      const container = containerRef.current;
      if (container && !container.contains(document.activeElement)) {
        const focusables = getFocusableElements(container);
        (focusables[0] ?? container).focus({ preventScroll: true });
      }
    }

    return () => {
      if (restoreFocus && previousFocus?.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef, initialFocus, restoreFocus]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return undefined;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && closeOnEscape) {
        if (e.defaultPrevented) return;
        if (document.documentElement.hasAttribute('data-nl-time-freeze')) return;
        if (document.fullscreenElement) return;
        if (historyLayerManager.hasActiveLayerAbove(priority)) return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !container.contains(current))) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && (current === last || !container.contains(current))) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, closeOnEscape, containerRef, priority]);
}
