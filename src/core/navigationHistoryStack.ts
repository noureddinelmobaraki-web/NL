/**
 * Layer L1 passive navigation history stack with sessionStorage persistence.
 * Never attaches popstate listeners or mutates window.history directly;
 * historyLayerManager owns browser popstate orchestration.
 */

import type { CinemaTab, PageId } from '../context/navigationController';

export const NAV_HISTORY_STORAGE_KEY = 'nl_nav_history_v1';
export const MAX_NAV_HISTORY_ENTRIES = 20;

export interface NavHistoryEntry {
  readonly page: PageId;
  readonly url: string;
  readonly cinemaTab?: CinemaTab;
  readonly scrollY: number;
  readonly timestamp: number;
}

export interface PushNavInput {
  readonly page: PageId;
  readonly url: string;
  readonly cinemaTab?: CinemaTab;
  readonly scrollY?: number;
  readonly timestamp?: number;
}

export type NavHistoryListener = (stack: readonly NavHistoryEntry[]) => void;

let stack: NavHistoryEntry[] = [];
let hydrated = false;
const listeners = new Set<NavHistoryListener>();

function isValidEntry(raw: unknown): raw is NavHistoryEntry {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.page !== 'string' || obj.page.length === 0) {
    return false;
  }
  if (typeof obj.url !== 'string') {
    return false;
  }
  if (typeof obj.scrollY !== 'number' || !Number.isFinite(obj.scrollY)) {
    return false;
  }
  if (typeof obj.timestamp !== 'number' || !Number.isFinite(obj.timestamp)) {
    return false;
  }
  if (
    obj.cinemaTab !== undefined &&
    obj.cinemaTab !== 'movies' &&
    obj.cinemaTab !== 'series'
  ) {
    return false;
  }
  return true;
}

function ensureHydrated(): void {
  if (hydrated) {
    return;
  }
  hydrated = true;
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const raw = window.sessionStorage.getItem(NAV_HISTORY_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return;
    }
    const valid = parsed.filter(isValidEntry);
    stack = valid.slice(-MAX_NAV_HISTORY_ENTRIES);
  } catch {
    stack = [];
  }
}

function persistStack(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (stack.length === 0) {
      window.sessionStorage.removeItem(NAV_HISTORY_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(NAV_HISTORY_STORAGE_KEY, JSON.stringify(stack));
    }
  } catch {
    // Ignore sessionStorage quota or private-mode errors; keep in-memory stack intact.
  }
}

function notifyListeners(): void {
  if (listeners.size === 0) {
    return;
  }
  const snapshot = stack.slice();
  listeners.forEach((listener) => {
    listener(snapshot);
  });
}

export function getCurrentScrollY(): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  const raw =
    typeof window.scrollY === 'number'
      ? window.scrollY
      : typeof window.pageYOffset === 'number'
        ? window.pageYOffset
        : 0;
  return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
}

export function updateCurrentScrollY(scrollY?: number): void {
  ensureHydrated();
  if (stack.length === 0) {
    return;
  }
  const nextY =
    typeof scrollY === 'number' && Number.isFinite(scrollY)
      ? Math.max(0, Math.round(scrollY))
      : getCurrentScrollY();
  const topIndex = stack.length - 1;
  const top = stack[topIndex];
  if (!top || top.scrollY === nextY) {
    return;
  }
  stack[topIndex] = { ...top, scrollY: nextY };
  persistStack();
}

export function restoreScrollY(entry?: NavHistoryEntry | null): void {
  if (!entry || typeof window === 'undefined' || typeof window.scrollTo !== 'function') {
    return;
  }
  try {
    window.scrollTo(0, Math.max(0, Math.round(entry.scrollY)));
  } catch {
    // Ignore scroll restoration failures in restricted environments.
  }
}

export function push(input: PushNavInput): NavHistoryEntry {
  ensureHydrated();
  const entry: NavHistoryEntry = {
    page: input.page,
    url: input.url,
    cinemaTab: input.cinemaTab,
    scrollY:
      typeof input.scrollY === 'number' && Number.isFinite(input.scrollY)
        ? Math.max(0, Math.round(input.scrollY))
        : 0,
    timestamp:
      typeof input.timestamp === 'number' && Number.isFinite(input.timestamp)
        ? input.timestamp
        : Date.now(),
  };

  const topIndex = stack.length - 1;
  const top = topIndex >= 0 ? stack[topIndex] : null;
  if (
    top &&
    top.page === entry.page &&
    top.url === entry.url &&
    top.cinemaTab === entry.cinemaTab
  ) {
    stack[topIndex] = entry;
  } else {
    stack.push(entry);
    if (stack.length > MAX_NAV_HISTORY_ENTRIES) {
      stack = stack.slice(-MAX_NAV_HISTORY_ENTRIES);
    }
  }

  persistStack();
  notifyListeners();
  return entry;
}

export function pop(): NavHistoryEntry | null {
  ensureHydrated();
  if (stack.length === 0) {
    return null;
  }
  const removed = stack.pop() ?? null;
  persistStack();
  notifyListeners();
  return removed;
}

export function peek(): NavHistoryEntry | null {
  ensureHydrated();
  return stack.length > 0 ? stack[stack.length - 1] ?? null : null;
}

export function getPreviousPage(): NavHistoryEntry | null {
  ensureHydrated();
  return stack.length > 1 ? stack[stack.length - 2] ?? null : null;
}

export function canGoBack(): boolean {
  ensureHydrated();
  return stack.length > 1;
}

export function getRecents(limit = 8): NavHistoryEntry[] {
  ensureHydrated();
  const cap = Math.max(0, Math.floor(limit));
  if (cap === 0) {
    return [];
  }
  const seen = new Set<PageId>();
  const result: NavHistoryEntry[] = [];
  for (let i = stack.length - 1; i >= 0 && result.length < cap; i -= 1) {
    const entry = stack[i];
    if (!entry || seen.has(entry.page)) {
      continue;
    }
    seen.add(entry.page);
    result.push(entry);
  }
  return result;
}

export function getStack(): readonly NavHistoryEntry[] {
  ensureHydrated();
  return stack.slice();
}

export function clear(): void {
  hydrated = true;
  stack = [];
  persistStack();
  notifyListeners();
}

export function subscribe(listener: NavHistoryListener): () => void {
  ensureHydrated();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const recordNavEntry = push;
export const getRecentPages = getRecents;
export const subscribeNavHistory = subscribe;
