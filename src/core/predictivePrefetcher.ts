/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Layer L2 intent-driven predictive prefetcher.
 * Supports 50ms debounced pointerenter, immediate touchstart, and idle prefetch
 * of relatedPages, strictly gated by networkPolicy.canPrefetch() and concurrency caps.
 */

import type { PageId } from '../context/navigationController';
import type { OpenHandler } from '../components/launcher/graph.config';
import { canPrefetch, maxPrefetchConcurrency } from '../utils/networkPolicy';
import { preloadOpenHandler, preloadPageId } from './pageChunkLoaders';
import { getRelatedTools } from './routeCapabilityGraph';

export type PrefetchTrigger = 'pointerenter' | 'touchstart' | 'idle' | 'immediate';

export interface PrefetchPageOptions {
  readonly trigger?: PrefetchTrigger;
  readonly debounceMs?: number;
}

export interface PrefetchStats {
  readonly queued: number;
  readonly inFlight: number;
  readonly completed: number;
  readonly skippedByPolicy: number;
}

interface QueueJob {
  readonly key: string;
  readonly run: () => Promise<unknown>;
}

const DEFAULT_POINTER_DEBOUNCE_MS = 50;

const queue: QueueJob[] = [];
const queuedKeys = new Set<string>();
const inFlightKeys = new Set<string>();
const completedKeys = new Set<string>();
const debounceTimers = new Map<string, number>();
const idleHandles = new Set<() => void>();

let skippedByPolicy = 0;

function drainQueue(): void {
  if (!canPrefetch()) {
    queue.length = 0;
    queuedKeys.clear();
    return;
  }
  const limit = Math.max(0, maxPrefetchConcurrency());
  if (limit === 0) return;

  while (inFlightKeys.size < limit && queue.length > 0) {
    const job = queue.shift();
    if (!job) break;
    queuedKeys.delete(job.key);
    if (completedKeys.has(job.key) || inFlightKeys.has(job.key)) {
      continue;
    }
    inFlightKeys.add(job.key);
    void Promise.resolve()
      .then(() => job.run())
      .then(() => {
        completedKeys.add(job.key);
      })
      .catch(() => {
        // Evict failed loads so future attempts can retry
      })
      .finally(() => {
        inFlightKeys.delete(job.key);
        drainQueue();
      });
  }
}

function enqueueJob(
  key: string,
  run: () => Promise<unknown>,
  trigger: PrefetchTrigger,
  debounceMs?: number,
): void {
  if (!canPrefetch()) {
    skippedByPolicy += 1;
    return;
  }
  if (completedKeys.has(key) || inFlightKeys.has(key) || queuedKeys.has(key)) {
    return;
  }

  const pushNow = () => {
    debounceTimers.delete(key);
    if (!canPrefetch()) {
      skippedByPolicy += 1;
      return;
    }
    if (completedKeys.has(key) || inFlightKeys.has(key) || queuedKeys.has(key)) {
      return;
    }
    queuedKeys.add(key);
    if (trigger === 'touchstart' || trigger === 'immediate') {
      queue.unshift({ key, run });
    } else {
      queue.push({ key, run });
    }
    drainQueue();
  };

  if (trigger === 'pointerenter' && typeof window !== 'undefined') {
    const prev = debounceTimers.get(key);
    if (prev !== undefined) {
      window.clearTimeout(prev);
    }
    const timer = window.setTimeout(pushNow, debounceMs ?? DEFAULT_POINTER_DEBOUNCE_MS);
    debounceTimers.set(key, timer);
    return;
  }

  pushNow();
}

export function prefetchPage(
  pageId: PageId,
  options?: PrefetchPageOptions,
): void {
  if (pageId === 'home') return;
  const trigger = options?.trigger ?? 'immediate';
  enqueueJob(`page:${pageId}`, () => preloadPageId(pageId), trigger, options?.debounceMs);
}

export function prefetchOpenHandler(
  handler: OpenHandler,
  options?: PrefetchPageOptions,
): void {
  const trigger = options?.trigger ?? 'immediate';
  enqueueJob(
    `handler:${handler}`,
    () => preloadOpenHandler(handler),
    trigger,
    options?.debounceMs,
  );
}

export function prefetchRelatedTools(
  pageIdOrCanonicalId: string,
  hiddenOrbs?: readonly string[],
): void {
  if (!canPrefetch()) {
    skippedByPolicy += 1;
    return;
  }
  const related = getRelatedTools(pageIdOrCanonicalId, hiddenOrbs);
  for (const node of related) {
    if (node.isVirtual || node.page === 'home' || node.page === 'virtual') continue;
    prefetchPage(node.page, { trigger: 'idle' });
  }
}

export function scheduleIdlePrefetch(
  pageIds: readonly PageId[],
  timeoutMs: number = 2500,
): () => void {
  if (typeof window === 'undefined' || pageIds.length === 0) {
    return () => undefined;
  }

  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    if (!canPrefetch()) {
      skippedByPolicy += 1;
      return;
    }
    for (const pageId of pageIds) {
      if (cancelled) break;
      prefetchPage(pageId, { trigger: 'idle' });
    }
  };

  let cancelTimer: () => void;
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    const idleId = win.requestIdleCallback(run, { timeout: timeoutMs });
    cancelTimer = () => {
      cancelled = true;
      win.cancelIdleCallback?.(idleId);
      idleHandles.delete(cancelTimer);
    };
  } else {
    const timerId = window.setTimeout(run, Math.min(timeoutMs, 1500));
    cancelTimer = () => {
      cancelled = true;
      window.clearTimeout(timerId);
      idleHandles.delete(cancelTimer);
    };
  }

  idleHandles.add(cancelTimer);
  return cancelTimer;
}

export function cancelPrefetchQueue(): void {
  queue.length = 0;
  queuedKeys.clear();
  if (typeof window !== 'undefined') {
    for (const timerId of debounceTimers.values()) {
      window.clearTimeout(timerId);
    }
  }
  debounceTimers.clear();
  for (const cancel of Array.from(idleHandles)) {
    cancel();
  }
  idleHandles.clear();
}

export function getPrefetchStats(): PrefetchStats {
  return {
    queued: queue.length,
    inFlight: inFlightKeys.size,
    completed: completedKeys.size,
    skippedByPolicy,
  };
}
