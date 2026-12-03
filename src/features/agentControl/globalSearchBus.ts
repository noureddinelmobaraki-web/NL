/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight event bus allowing Global Search Overlay to open with an optional query
 * from ANY page in the app (not only MainHomeScreen).
 */

export interface GlobalSearchState {
  open: boolean;
  query: string;
}

type SearchListener = (state: GlobalSearchState) => void;

let currentState: GlobalSearchState = { open: false, query: '' };
const listeners = new Set<SearchListener>();

function emit(): void {
  const snapshot = { ...currentState };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      /* ignore listener failure */
    }
  });
}

export function openGlobalSearch(query?: string): void {
  currentState = {
    open: true,
    query: typeof query === 'string' ? query : '',
  };
  emit();
}

export function closeGlobalSearch(): void {
  if (!currentState.open && !currentState.query) return;
  currentState = { open: false, query: '' };
  emit();
}

export function getGlobalSearchState(): GlobalSearchState {
  return { ...currentState };
}

export function subscribeGlobalSearch(listener: SearchListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
