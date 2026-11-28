/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Centralized History & Layer Stack Coordinator.
 *
 * Owns the SINGLE global `window.addEventListener('popstate')` handler across the
 * entire application so nested modals, players, sheets, readers, lightboxes, and
 * top-level pages ALWAYS step back exactly ONE level on browser/hardware Back
 * and NEVER collide or accidentally dump the user back to Home.
 *
 * Priority tiers:
 *   10 — Top-level overlay page
 *   20 — Detail modal / Reader / Lightbox / Profile panel
 *   30 — Active full-stage video/audio player inside a modal or page
 *   40 — In-player bottom sheet / popover / drawer / subtitle menu
 */

export interface RegisteredLayer {
  id: string;
  priority: number;
  order: number;
  onClose: () => void;
  historyPushed: boolean;
  closedByPop: boolean;
}

type RoutePopHandler = () => void;

class HistoryLayerManager {
  private layers: RegisteredLayer[] = [];
  private seq = 0;
  private routePopHandler: RoutePopHandler | null = null;
  private initialized = false;
  private suppressNextPop = false;
  private suppressResetTimer: number | null = null;
  private orphanedLayerIds = new Set<string>();
  private flushScheduled = false;
  private pendingUnregisterTimers = new Map<string, number>();

  private ensureInitialized(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    window.addEventListener('popstate', this.handlePopState);
  }

  public setRoutePopHandler(handler: RoutePopHandler | null): () => void {
    this.ensureInitialized();
    this.routePopHandler = handler;
    return () => {
      if (this.routePopHandler === handler) {
        this.routePopHandler = null;
      }
    };
  }

  /**
   * Returns true if any layer with `priority > minPriority` is currently active.
   * Useful for Escape-key handlers in outer containers to defer to inner modals/sheets.
   */
  public hasActiveLayerAbove(minPriority = 0): boolean {
    return this.layers.some((layer) => layer.priority > minPriority);
  }

  public hasAnyLayer(): boolean {
    return this.layers.length > 0;
  }

  private getTopLayer(): RegisteredLayer | null {
    if (this.layers.length === 0) return null;
    let best = this.layers[0];
    for (let i = 1; i < this.layers.length; i++) {
      const candidate = this.layers[i];
      if (
        candidate.priority > best.priority ||
        (candidate.priority === best.priority && candidate.order > best.order)
      ) {
        best = candidate;
      }
    }
    return best;
  }

  /**
   * Register a dismissible UI layer on the global Back stack.
   * Pushes a single sentinel history state so pressing Back pops ONLY this layer.
   */
  public registerLayer(
    layerId: string,
    priority: number,
    onClose: () => void,
    pushHistory = true,
  ): () => void {
    this.ensureInitialized();

    // Cancel pending micro-cleanup if React StrictMode immediately remounts the same layer
    const pendingTimer = this.pendingUnregisterTimers.get(layerId);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      this.pendingUnregisterTimers.delete(layerId);
    }

    const existing = this.layers.find((l) => l.id === layerId);
    if (existing) {
      existing.priority = priority;
      existing.onClose = onClose;
      existing.closedByPop = false;
      this.orphanedLayerIds.delete(layerId);
      return () => this.unregisterLayer(layerId);
    }

    const wasOrphanedAndStillTop =
      this.orphanedLayerIds.has(layerId) &&
      typeof window !== 'undefined' &&
      (window.history.state as { __nlLayerId?: string } | null)?.__nlLayerId === layerId;

    this.orphanedLayerIds.delete(layerId);

    const entry: RegisteredLayer = {
      id: layerId,
      priority,
      order: ++this.seq,
      onClose,
      historyPushed: false,
      closedByPop: false,
    };

    if (pushHistory && typeof window !== 'undefined') {
      if (wasOrphanedAndStillTop) {
        entry.historyPushed = true;
      } else {
        try {
          const nextState = {
            ...(typeof window.history.state === 'object' && window.history.state !== null
              ? window.history.state
              : {}),
            __nlLayerId: layerId,
            __nlLayerPriority: priority,
          };
          window.history.pushState(nextState, '', window.location.href);
          entry.historyPushed = true;
        } catch {
          entry.historyPushed = false;
        }
      }
    }

    this.layers.push(entry);

    return () => this.unregisterLayer(layerId);
  }

  /**
   * Update the `onClose` callback for an already-registered layer without touching browser history.
   */
  public updateLayerHandler(layerId: string, onClose: () => void): void {
    const entry = this.layers.find((l) => l.id === layerId);
    if (entry) {
      entry.onClose = onClose;
    }
  }

  public unregisterLayer(layerId: string): void {
    const idx = this.layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;

    const [entry] = this.layers.splice(idx, 1);

    // If closed via browser Back (popstate), browser history already stepped back — do nothing.
    if (entry.closedByPop || !entry.historyPushed || typeof window === 'undefined') {
      return;
    }

    // Closed via UI button / Escape / backdrop click: schedule sentinel cleanup after microtask
    // so React StrictMode double-effects cancel cleanly without touching window.history.
    this.orphanedLayerIds.add(layerId);
    const timerId = window.setTimeout(() => {
      this.pendingUnregisterTimers.delete(layerId);
      if (this.layers.some((l) => l.id === layerId)) {
        this.orphanedLayerIds.delete(layerId);
        return;
      }
      this.scheduleOrphanFlush();
    }, 0);
    this.pendingUnregisterTimers.set(layerId, timerId);
  }

  /**
   * Clear all modal layers (e.g. when switching top-level route via Notch switcher).
   * Does NOT call `history.back()` because a fresh route `pushState` is about to occur.
   */
  public clearAllLayersForRouteChange(): void {
    this.layers = [];
    this.orphanedLayerIds.clear();
    for (const timer of this.pendingUnregisterTimers.values()) {
      window.clearTimeout(timer);
    }
    this.pendingUnregisterTimers.clear();
  }

  private scheduleOrphanFlush(): void {
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      this.flushScheduled = false;
      this.flushOrphanedHistory();
    });
  }

  private flushOrphanedHistory(): void {
    if (typeof window === 'undefined' || this.suppressNextPop) return;
    const currentStateId = (window.history.state as { __nlLayerId?: string } | null)?.__nlLayerId;
    if (!currentStateId || !this.orphanedLayerIds.has(currentStateId)) {
      return;
    }

    this.orphanedLayerIds.delete(currentStateId);
    this.suppressNextPop = true;
    if (this.suppressResetTimer !== null) {
      window.clearTimeout(this.suppressResetTimer);
    }
    this.suppressResetTimer = window.setTimeout(() => {
      this.suppressNextPop = false;
      this.suppressResetTimer = null;
    }, 300);

    try {
      window.history.back();
    } catch {
      this.suppressNextPop = false;
    }
  }

  private handlePopState = (): void => {
    if (this.suppressNextPop) {
      this.suppressNextPop = false;
      if (this.suppressResetTimer !== null) {
        window.clearTimeout(this.suppressResetTimer);
        this.suppressResetTimer = null;
      }
      // If multiple nested layers were closed at once via UI, clean any remaining orphaned sentinel beneath
      this.scheduleOrphanFlush();
      return;
    }

    // Step back EXACTLY ONE layer: pop only the single highest-priority active layer
    const top = this.getTopLayer();
    if (top) {
      top.closedByPop = true;
      const idx = this.layers.indexOf(top);
      if (idx !== -1) {
        this.layers.splice(idx, 1);
      }
      try {
        top.onClose();
      } catch {
        // Isolate layer close errors
      }
      return;
    }

    // Stack is empty: delegate cleanly to AppContext's route popstate sync
    if (this.routePopHandler) {
      this.routePopHandler();
    }
  };
}

export const historyLayerManager = new HistoryLayerManager();
