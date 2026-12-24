import { useCallback, useEffect, useRef, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { supabase } from '../../config/supabase';
import { subscribeNlEvents } from '../../utils/nlBroadcastSync';
import type { ProfileCoverPlaylist } from '../account/utils/coverPlaylistTypes';
import { applyProfilePatchToCache } from './profileCache';

export interface DirectoryRow {
  id: string;
  username_slug?: string | null;
  display_name: string | null;
  avatar_url: string | null;
  avatar_thumbhash?: string | null;
  cover_url?: string | null;
  cover_thumbhash?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  bio: string | null;
  frame: string | null;
  role: string | null;
  badge: string | null;
  created_at: string;
  star_count: number;
  starred_by_me: boolean;
}

const DIRECTORY_CACHE_TTL_MS = 60_000;
const DIRECTORY_PAGE_LIMIT = 40;

interface DirectoryCacheEntry {
  rows: DirectoryRow[];
  ts: number;
}

const directoryCache = new Map<string, DirectoryCacheEntry>();
const directoryInFlight = new Map<string, Promise<DirectoryRow[]>>();

function isEdgePublicProxyEnabled(): boolean {
  try {
    return (
      String(
        (import.meta as unknown as { env?: Record<string, unknown> })?.env
          ?.VITE_ENABLE_EDGE_PUBLIC_PROXY ?? '',
      )
        .trim()
        .toLowerCase() === 'true'
    );
  } catch {
    return false;
  }
}

function getWorkerBaseUrl(): string {
  return String(WORKER_STUDIO_BASE || 'https://broad-block-7bd7.nordinegb2018.workers.dev').replace(
    /\/+$/,
    '',
  );
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

/**
 * Decouples a single caller's AbortSignal from a shared singleflight Promise so
 * one unmounting component never aborts the underlying fetch for other callers.
 */
function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

function normalizeEdgeAccountRow(raw: Record<string, unknown>): DirectoryRow {
  return {
    id: String(raw.id ?? ''),
    username_slug: typeof raw.username_slug === 'string' ? raw.username_slug : null,
    display_name: typeof raw.display_name === 'string' ? raw.display_name : null,
    avatar_url: typeof raw.avatar_url === 'string' ? raw.avatar_url : null,
    avatar_thumbhash:
      typeof raw.avatar_thumbhash === 'string' ? raw.avatar_thumbhash : null,
    cover_url: typeof raw.cover_url === 'string' ? raw.cover_url : null,
    cover_thumbhash:
      typeof raw.cover_thumbhash === 'string' ? raw.cover_thumbhash : null,
    cover_playlist: (raw.cover_playlist as ProfileCoverPlaylist | null) ?? null,
    bio: typeof raw.bio === 'string' ? raw.bio : null,
    frame: typeof raw.frame === 'string' ? raw.frame : null,
    role: typeof raw.role === 'string' ? raw.role : null,
    badge: typeof raw.badge === 'string' ? raw.badge : null,
    created_at:
      typeof raw.created_at === 'string' && raw.created_at
        ? raw.created_at
        : new Date().toISOString(),
    star_count: Number(raw.star_count ?? 0) || 0,
    starred_by_me: Boolean(raw.starred_by_me),
  };
}

function filterDirectoryRows(rows: DirectoryRow[], query: string): DirectoryRow[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) => {
    const haystack = [
      row.display_name,
      row.username_slug,
      row.bio,
      row.role,
      row.badge,
    ]
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

async function fetchAccountsFromEdgeProxy(): Promise<DirectoryRow[] | null> {
  if (!isEdgePublicProxyEnabled()) return null;
  try {
    const res = await fetch(`${getWorkerBaseUrl()}/api/public/accounts`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      profiles?: unknown;
      accounts?: unknown;
    } | null;
    const rawList = Array.isArray(payload?.profiles)
      ? payload.profiles
      : Array.isArray(payload?.accounts)
        ? payload.accounts
        : null;
    if (!payload?.ok || !rawList) return null;
    return rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(normalizeEdgeAccountRow)
      .filter((row) => Boolean(row.id));
  } catch {
    return null;
  }
}

async function fetchAccountsFromSupabase(q: string): Promise<DirectoryRow[]> {
  const { data, error } = await supabase.rpc('list_profiles', {
    p_search: q || null,
    p_limit: DIRECTORY_PAGE_LIMIT,
    p_offset: 0,
  });
  if (error) {
    throw new Error(error.message);
  }

  const baseRows = (data ?? []) as DirectoryRow[];
  const missingCoverIds = baseRows
    .filter((r) => r.id && r.cover_url === undefined && r.cover_playlist === undefined)
    .map((r) => r.id);

  if (missingCoverIds.length > 0) {
    try {
      type CoverRow = {
        id: string;
        cover_url: string | null;
        cover_playlist: unknown;
        cover_thumbhash?: string | null;
        avatar_thumbhash?: string | null;
      };
      let coverRows: CoverRow[] | null = null;
      const rpcRes = await supabase.rpc('get_profiles_covers', { p_ids: missingCoverIds });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        coverRows = rpcRes.data as CoverRow[];
      } else {
        const fb = await supabase
          .from('profiles')
          .select('id, cover_url, cover_playlist')
          .in('id', missingCoverIds)
          .limit(DIRECTORY_PAGE_LIMIT);
        if (!fb.error && Array.isArray(fb.data)) {
          coverRows = fb.data as CoverRow[];
        }
      }
      if (coverRows && coverRows.length > 0) {
        const byId = new Map<
          string,
          {
            cover_url: string | null;
            cover_playlist: ProfileCoverPlaylist | null;
            cover_thumbhash?: string | null;
            avatar_thumbhash?: string | null;
          }
        >(
          coverRows.map((c) => [
            String(c.id),
            {
              cover_url: c.cover_url ?? null,
              cover_playlist: (c.cover_playlist as ProfileCoverPlaylist | null) ?? null,
              ...(c.cover_thumbhash !== undefined ? { cover_thumbhash: c.cover_thumbhash } : {}),
              ...(c.avatar_thumbhash !== undefined ? { avatar_thumbhash: c.avatar_thumbhash } : {}),
            },
          ]),
        );
        for (const row of baseRows) {
          const extra = byId.get(row.id);
          if (extra) {
            row.cover_url = extra.cover_url;
            row.cover_playlist = extra.cover_playlist;
            if (extra.cover_thumbhash !== undefined) {
              row.cover_thumbhash = extra.cover_thumbhash;
            }
            if (extra.avatar_thumbhash !== undefined) {
              row.avatar_thumbhash = extra.avatar_thumbhash;
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  return baseRows;
}

async function fetchDirectoryQuery(
  q: string,
  force = false,
  signal?: AbortSignal,
): Promise<DirectoryRow[]> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const key = q.trim().toLowerCase();
  const now = Date.now();
  const cached = directoryCache.get(key);
  if (!force && cached && now - cached.ts < DIRECTORY_CACHE_TTL_MS) {
    return cached.rows;
  }

  // When Edge Proxy is active and full directory ('') is already fresh, filter locally in 0ms
  if (!force && key !== '' && isEdgePublicProxyEnabled()) {
    const fullCached = directoryCache.get('');
    if (fullCached && now - fullCached.ts < DIRECTORY_CACHE_TTL_MS) {
      return filterDirectoryRows(fullCached.rows, key);
    }
  }

  const sharedKey = isEdgePublicProxyEnabled() ? '' : key;

  if (!force) {
    const existing = directoryInFlight.get(sharedKey);
    if (existing) {
      const sharedRows = await raceWithAbort(existing, signal);
      return sharedKey === '' && key !== ''
        ? filterDirectoryRows(sharedRows, key)
        : sharedRows;
    }
  }

  const task = (async (): Promise<DirectoryRow[]> => {
    if (isEdgePublicProxyEnabled()) {
      const edgeRows = await fetchAccountsFromEdgeProxy();
      if (edgeRows !== null) {
        directoryCache.set('', { rows: edgeRows, ts: Date.now() });
        return edgeRows;
      }
    }

    const supabaseRows = await fetchAccountsFromSupabase(sharedKey === '' ? '' : q.trim());
    directoryCache.set(sharedKey, { rows: supabaseRows, ts: Date.now() });
    return supabaseRows;
  })().finally(() => {
    if (directoryInFlight.get(sharedKey) === task) {
      directoryInFlight.delete(sharedKey);
    }
  });

  directoryInFlight.set(sharedKey, task);

  const resolvedRows = await raceWithAbort(task, signal);
  return sharedKey === '' && key !== ''
    ? filterDirectoryRows(resolvedRows, key)
    : resolvedRows;
}

export function useAccountsDirectory() {
  const [rows, setRows] = useState<DirectoryRow[]>(() => directoryCache.get('')?.rows ?? []);
  const [loading, setLoading] = useState(() => !directoryCache.has(''));
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const initialQueryFiredRef = useRef(false);

  const load = useCallback(async (q: string, force = false) => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
    }
    const controller = new AbortController();
    activeAbortRef.current = controller;

    const seq = ++requestSeqRef.current;
    const key = q.trim().toLowerCase();
    const cached = directoryCache.get(key) ?? (isEdgePublicProxyEnabled() ? directoryCache.get('') : undefined);
    const isFresh = Boolean(!force && cached && Date.now() - cached.ts < DIRECTORY_CACHE_TTL_MS);
    if (!isFresh) {
      setLoading(true);
    }
    setError(null);
    try {
      const nextRows = await fetchDirectoryQuery(q, force, controller.signal);
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setRows(nextRows);
      }
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) {
        return;
      }
      if (seq === requestSeqRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load accounts.');
      }
    } finally {
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = search.trim();

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // Immediate single initial fetch (StrictMode-safe via singleflight deduplication)
    if (!initialQueryFiredRef.current && trimmed === '') {
      initialQueryFiredRef.current = true;
      void load('');
      return () => {
        if (activeAbortRef.current) {
          activeAbortRef.current.abort();
          activeAbortRef.current = null;
        }
      };
    }

    // When Edge Proxy has fresh data, filter immediately with zero debounce/network
    if (
      isEdgePublicProxyEnabled() &&
      directoryCache.has('') &&
      Date.now() - (directoryCache.get('')?.ts ?? 0) < DIRECTORY_CACHE_TTL_MS
    ) {
      void load(trimmed);
      return () => {
        if (activeAbortRef.current) {
          activeAbortRef.current.abort();
          activeAbortRef.current = null;
        }
      };
    }

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void load(trimmed);
    }, 300);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
    };
  }, [search, load]);

  useEffect(() => {
    const unsubscribe = subscribeNlEvents((event) => {
      if (event.type !== 'PROFILE_UPDATED') return;
      const { userId, patch } = event;
      applyProfilePatchToCache(userId, patch);

      // Update cached directory snapshots in place so subsequent renders/searches stay instant
      directoryCache.forEach((entry, key) => {
        let changed = false;
        const updatedRows = entry.rows.map((row) => {
          if (row.id !== userId) return row;
          changed = true;
          return { ...row, ...patch };
        });
        if (changed) {
          directoryCache.set(key, { ...entry, rows: updatedRows });
        }
      });

      setRows((prev) => {
        let changed = false;
        const next = prev.map((row) => {
          if (row.id !== userId) return row;
          changed = true;
          return { ...row, ...patch };
        });
        return changed ? next : prev;
      });
    });

    return unsubscribe;
  }, []);

  const reload = useCallback(() => load(search.trim(), true), [load, search]);

  return { rows, loading, error, search, setSearch, reload };
}
