/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared page-frame lifecycle hook for full-screen overlay hubs (Anime, Cartoon, Noir, etc.).
 * Handles body scroll lock and Escape-key dismissal while respecting active inner layers
 * registered with `historyLayerManager` so Escape / Back never bypass inner modals or players.
 *
 * Top-level browser Back for route pages is owned by `AppContext` via `historyLayerManager`'s
 * route fallback once the inner layer stack is empty.
 */

import { useEffect, useRef } from 'react';
import { historyLayerManager } from '../context/historyLayerManager';

export interface UseOverlayPageFrameOptions {
  onClose?: () => void;
  /** Return true when a nested modal, player, or dialog is open so Esc does not close the outer hub. */
  isInnerLayerOpen?: () => boolean;
}

export function useOverlayPageFrame({
  onClose,
  isInnerLayerOpen,
}: UseOverlayPageFrameOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isInnerOpenRef = useRef(isInnerLayerOpen);
  isInnerOpenRef.current = isInnerLayerOpen;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!onCloseRef.current) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.defaultPrevented) return;
      if (document.documentElement.hasAttribute('data-nl-time-freeze')) return;
      if (document.fullscreenElement) return;
      if (historyLayerManager.hasActiveLayerAbove(10)) return;
      if (isInnerOpenRef.current?.()) return;
      onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
