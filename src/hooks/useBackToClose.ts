/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Back-to-Close hook backed by `historyLayerManager`.
 * Guarantees step-by-step Back navigation across desktop browser Back,
 * Android hardware Back, and iOS swipe-back without colliding with sibling hooks
 * or unexpectedly jumping to Home.
 */

import { useEffect, useId, useRef } from 'react';
import { historyLayerManager } from '../context/historyLayerManager';

export interface UseBackToCloseOptions {
  /**
   * Layer priority tier:
   * - 10: Overlay page
   * - 20: Detail modal / Reader / Lightbox / Profile panel (default)
   * - 30: Active video/audio player
   * - 40: Bottom sheet / Popover / Drawer / Subtitle menu
   */
  priority?: number;
  /** Optional stable layer identifier (defaults to React `useId()`). */
  layerId?: string;
}

export function useBackToClose(
  active: boolean,
  onClose: () => void,
  options?: UseBackToCloseOptions,
): void {
  const autoId = useId();
  const layerId = options?.layerId ?? `nl-layer-${autoId}`;
  const priority = options?.priority ?? 20;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    historyLayerManager.updateLayerHandler(layerId, () => onCloseRef.current());
    return undefined;
  }, [active, layerId, onClose]);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return undefined;
    return historyLayerManager.registerLayer(
      layerId,
      priority,
      () => onCloseRef.current(),
      true,
    );
  }, [active, layerId, priority]);
}
