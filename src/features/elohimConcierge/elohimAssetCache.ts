/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 4-layer production CDN cache & GPU/RAM budget manager for Elohim HD R2 sheets:
 * 1. Persistent Cache API (`elohim-hd-v1`) + CORS fetch with abort timeout
 * 2. Bounded decoded-texture LRU with active pinning & deferred ObjectURL revoke
 * 3. Network-aware idempotent idle prewarm (capped to LRU budget)
 * 4. In-flight deduplication & strict `img.decode()` gate with corrupt-blob purge
 */

import { ELOHIM_ANIMATIONS, type ElohimAnimId } from './elohimAnimations';

interface NavigatorWithMemory extends Navigator {
  readonly deviceMemory?: number;
}

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
}

export interface ElohimResolvedSheet {
  readonly id: ElohimAnimId;
  readonly resolvedUrl: string;
  readonly img: HTMLImageElement;
  readonly isObjectUrl: boolean;
}

export const ELOHIM_HD_CACHE_NAME = 'elohim-hd-v1';
export const ELOHIM_FETCH_TIMEOUT_MS = 800;
export const ELOHIM_PREWARM_TIMEOUT_MS = 3500;

const PREWARM_ORDER: readonly ElohimAnimId[] = ['waiting_think', 'laugh_natural', 'nod_agree', 'hair_tuck_idle'];
const SLOW_NETWORK_TYPES: ReadonlySet<string> = new Set(['slow-2g', '2g', '3g']);

function isLowMemDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as NavigatorWithMemory;
  const lowRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return lowRam || coarse;
}

export const ELOHIM_LRU_MAX_ENTRIES = isLowMemDevice() ? 2 : 4;

const lru = new Map<ElohimAnimId, ElohimResolvedSheet>();
const inFlight = new Map<ElohimAnimId, Promise<ElohimResolvedSheet | null>>();
let pinnedId: ElohimAnimId | null = null;
let visibilityBound = false;
let prewarmScheduled = false;

function scheduleRevokeObjectUrl(url: string): void {
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => { window.setTimeout(() => URL.revokeObjectURL(url), 0); });
    return;
  }
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function evictLruToLimit(limit: number): void {
  while (lru.size > limit) {
    let victimKey: ElohimAnimId | null = null;
    for (const key of lru.keys()) {
      if (key !== pinnedId) { victimKey = key; break; }
    }
    if (!victimKey) break;
    const victim = lru.get(victimKey);
    lru.delete(victimKey);
    if (victim) {
      victim.img.src = '';
      if (victim.isObjectUrl) scheduleRevokeObjectUrl(victim.resolvedUrl);
    }
  }
}

function ensureVisibilityCleanup(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isLowMemDevice()) evictLruToLimit(pinnedId ? 1 : 0);
  });
}

async function openHdCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try { return await caches.open(ELOHIM_HD_CACHE_NAME); } catch { return null; }
}

function purgeCorruptCacheEntry(url: string): void {
  void openHdCache().then((cache) => cache?.delete(url)).catch(() => {});
}

async function fetchSheetBlob(url: string, timeoutMs: number): Promise<Blob | null> {
  const cache = await openHdCache();
  if (cache) {
    try {
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const cachedBlob = await cached.blob();
        if (cachedBlob.size > 0) return cachedBlob;
        purgeCorruptCacheEntry(url);
      }
    } catch { /* degrade silently in private browsing / quota errors */ }
  }

  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'force-cache', signal: controller.signal });
    if (!res.ok) return null;
    if (cache && res.type === 'cors') void cache.put(url, res.clone()).catch(() => {});
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timerId);
  }
}

function decodeImageStrict(img: HTMLImageElement): Promise<boolean> {
  if (typeof img.decode === 'function') {
    return img.decode().then(() => img.naturalWidth > 0).catch(() => false);
  }
  return new Promise<boolean>((resolve) => {
    img.onload = () => { img.onload = null; img.onerror = null; resolve(img.naturalWidth > 0); };
    img.onerror = () => { img.onload = null; img.onerror = null; resolve(false); };
  });
}

export function pinElohimAnim(id: ElohimAnimId): void {
  pinnedId = id;
}

export function unpinElohimAnim(id?: ElohimAnimId): void {
  if (!id || pinnedId === id) {
    pinnedId = null;
    evictLruToLimit(ELOHIM_LRU_MAX_ENTRIES);
  }
}

export function loadElohimAnim(
  id: ElohimAnimId,
  timeoutMs: number = ELOHIM_FETCH_TIMEOUT_MS,
): Promise<ElohimResolvedSheet | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
  ensureVisibilityCleanup();

  const existing = lru.get(id);
  if (existing) { lru.delete(id); lru.set(id, existing); return Promise.resolve(existing); }

  const activeRequest = inFlight.get(id);
  if (activeRequest) return activeRequest;

  const spec = ELOHIM_ANIMATIONS[id];
  if (!spec) return Promise.resolve(null);

  const task = (async (): Promise<ElohimResolvedSheet | null> => {
    const blob = await fetchSheetBlob(spec.file, timeoutMs);
    if (!blob || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;

    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.src = objectUrl;

    if (!(await decodeImageStrict(img))) {
      img.src = '';
      scheduleRevokeObjectUrl(objectUrl);
      purgeCorruptCacheEntry(spec.file);
      return null;
    }

    const entry: ElohimResolvedSheet = { id, resolvedUrl: objectUrl, img, isObjectUrl: true };
    lru.delete(id);
    lru.set(id, entry);
    evictLruToLimit(ELOHIM_LRU_MAX_ENTRIES);
    return entry;
  })().finally(() => { inFlight.delete(id); });

  inFlight.set(id, task);
  return task;
}

export function preloadElohimAnim(id: ElohimAnimId, timeoutMs: number = ELOHIM_FETCH_TIMEOUT_MS): Promise<boolean> {
  return loadElohimAnim(id, timeoutMs).then((sheet) => sheet !== null);
}

export function scheduleElohimPrewarm(): void {
  if (prewarmScheduled || typeof window === 'undefined') return;
  prewarmScheduled = true;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const conn = navigator.connection;
  if (conn?.saveData === true) return;
  if (conn?.effectiveType && SLOW_NETWORK_TYPES.has(conn.effectiveType)) return;

  const queue = PREWARM_ORDER.slice(0, Math.min(PREWARM_ORDER.length, ELOHIM_LRU_MAX_ENTRIES));
  const win = window as unknown as IdleCallbackWindow;
  let index = 0;

  const scheduleSlice = () => {
    const runNext = () => {
      if (index >= queue.length) return;
      const nextId = queue[index++];
      void loadElohimAnim(nextId, ELOHIM_PREWARM_TIMEOUT_MS).finally(() => { if (index < queue.length) scheduleSlice(); });
    };
    if (typeof win.requestIdleCallback === 'function') win.requestIdleCallback(runNext, { timeout: 1800 });
    else window.setTimeout(runNext, 900);
  };

  scheduleSlice();
}
