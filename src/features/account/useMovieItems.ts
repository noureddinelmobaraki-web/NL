import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../../config/supabase';
import { useAuthSession } from '../../context/AuthContext';
import type { CinemaHubId } from '../cinema/progress/progressStore';
import { invalidateProfileShowcase } from './useProfileShowcase';

export type MovieStatus = 'favorite' | 'watched' | 'watchlist';

export interface MovieItemRecord {
  tmdb_id: number;
  media_type: 'movie' | 'tv';
  status: MovieStatus;
  title: string;
  poster_path: string;
  hub?: CinemaHubId;
}

type ItemKey = string; // ${tmdb_id}::${media_type}::${status}

type HubListener = (records: MovieItemRecord[]) => void;

const MOVIE_ITEMS_TTL_MS = 5 * 60 * 1000;
const hubItemsCache = new Map<string, { records: MovieItemRecord[]; fetchedAt: number }>();
const inFlightRequests = new Map<string, Promise<MovieItemRecord[]>>();
const hubListeners = new Map<string, Set<HubListener>>();

function makeKey(tmdbId: number, mediaType: 'movie' | 'tv', status: MovieStatus): ItemKey {
  return `${tmdbId}::${mediaType}::${status}`;
}

function makeHubChannelKey(userId: string, hub: CinemaHubId): string {
  return `${userId}::${hub}`;
}

function subscribeHubUpdates(channelKey: string, cb: HubListener): () => void {
  let set = hubListeners.get(channelKey);
  if (!set) {
    set = new Set();
    hubListeners.set(channelKey, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
    if (set && set.size === 0) {
      hubListeners.delete(channelKey);
    }
  };
}

function broadcastHubUpdates(
  channelKey: string,
  records: MovieItemRecord[],
  sender?: HubListener,
): void {
  const listeners = hubListeners.get(channelKey);
  if (!listeners) return;
  listeners.forEach((cb) => {
    if (cb === sender) return;
    try {
      cb(records);
    } catch {
      // ignore subscriber error
    }
  });
}

function normalizeRows(rows: unknown, hub: CinemaHubId): MovieItemRecord[] {
  if (!Array.isArray(rows)) return [];
  return (rows as MovieItemRecord[])
    .filter((r) => (hub === 'movies' ? r.tmdb_id < 10_000_000 : true))
    .map((r) => ({
      tmdb_id: r.tmdb_id,
      media_type: r.media_type,
      status: r.status,
      title: r.title ?? '',
      poster_path: r.poster_path ?? '',
      hub: r.hub ?? hub,
    }));
}

function fetchHubItemsOnce(userId: string, hub: CinemaHubId): Promise<MovieItemRecord[]> {
  const key = makeHubChannelKey(userId, hub);
  const cached = hubItemsCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < MOVIE_ITEMS_TTL_MS) {
    return Promise.resolve(cached.records);
  }
  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const req = Promise.resolve(
    supabase
      .from('movie_items')
      .select('tmdb_id, media_type, status, title, poster_path, hub')
      .eq('user_id', userId)
      .eq('hub', hub)
      .limit(500),
  )
    .then(({ data, error }) => {
      const normalized = normalizeRows(data, hub);
      if (!error) {
        hubItemsCache.set(key, { records: normalized, fetchedAt: Date.now() });
      }
      return normalized;
    })
    .catch(() => cached?.records ?? ([] as MovieItemRecord[]))
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, req);
  return req;
}

export function useMovieItems(hub: CinemaHubId = 'movies') {
  const { user } = useAuthSession();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<MovieItemRecord[]>(() => {
    if (!userId) return [];
    const cached = hubItemsCache.get(makeHubChannelKey(userId, hub));
    return cached && Date.now() - cached.fetchedAt < MOVIE_ITEMS_TTL_MS ? cached.records : [];
  });
  const [loading, setLoading] = useState(false);

  const itemsRef = useRef<MovieItemRecord[]>(items);
  itemsRef.current = items;

  const hasMutatedRef = useRef(false);
  const listenerRef = useRef<HubListener | null>(null);

  // O(1) lookup map, recalculated only when items changes
  const keySet = useMemo<Set<ItemKey>>(() => {
    const s = new Set<ItemKey>();
    items.forEach((i) => s.add(makeKey(i.tmdb_id, i.media_type, i.status)));
    return s;
  }, [items]);

  const has = useCallback(
    (tmdbId: number, mediaType: 'movie' | 'tv', status: MovieStatus): boolean =>
      Boolean(userId) && keySet.has(makeKey(tmdbId, mediaType, status)),
    [userId, keySet],
  );

  const toggle = useCallback(
    async (
      tmdbId: number,
      mediaType: 'movie' | 'tv',
      status: MovieStatus,
      title?: string,
      posterPath?: string,
    ) => {
      if (!userId) return;
      hasMutatedRef.current = true;

      const prev = itemsRef.current;
      const exists = prev.some(
        (i) => i.tmdb_id === tmdbId && i.media_type === mediaType && i.status === status,
      );
      const nextSnapshot: MovieItemRecord[] = exists
        ? prev.filter(
            (i) =>
              !(
                i.tmdb_id === tmdbId &&
                i.media_type === mediaType &&
                i.status === status
              ),
          )
        : [
            ...prev,
            {
              tmdb_id: tmdbId,
              media_type: mediaType,
              status,
              title: title ?? '',
              poster_path: posterPath ?? '',
              hub,
            },
          ];

      const channelKey = makeHubChannelKey(userId, hub);
      itemsRef.current = nextSnapshot;
      setItems(nextSnapshot);
      hubItemsCache.set(channelKey, { records: nextSnapshot, fetchedAt: Date.now() });
      broadcastHubUpdates(
        channelKey,
        nextSnapshot,
        listenerRef.current ?? undefined,
      );

      const rollback = () => {
        itemsRef.current = prev;
        setItems(prev);
        hubItemsCache.set(channelKey, { records: prev, fetchedAt: Date.now() });
        broadcastHubUpdates(channelKey, prev, listenerRef.current ?? undefined);
      };

      try {
        if (exists) {
          const { error } = await supabase
            .from('movie_items')
            .delete()
            .eq('user_id', userId)
            .eq('hub', hub)
            .eq('tmdb_id', tmdbId)
            .eq('media_type', mediaType)
            .eq('status', status);
          if (error) {
            console.error('[useMovieItems]', error);
            rollback();
            return;
          }
        } else {
          const { error } = await supabase.from('movie_items').upsert(
            {
              user_id: userId,
              tmdb_id: tmdbId,
              media_type: mediaType,
              status,
              title: title ?? '',
              poster_path: posterPath ?? '',
              hub,
            },
            { onConflict: 'user_id,hub,tmdb_id,media_type,status' },
          );
          if (error) {
            console.error('[useMovieItems]', error);
            rollback();
            return;
          }
        }
        invalidateProfileShowcase(userId);
      } catch (err) {
        console.error('[useMovieItems]', err);
        rollback();
      }
    },
    [hub, userId],
  );

  // Single initial fetch per session — zero Realtime channels to save Supabase egress/logs
  useEffect(() => {
    hasMutatedRef.current = false;

    if (!userId) {
      itemsRef.current = [];
      setItems([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    const channelKey = makeHubChannelKey(userId, hub);
    const onHubUpdate: HubListener = (nextRecords) => {
      if (!cancelled) {
        hasMutatedRef.current = true;
        itemsRef.current = nextRecords;
        setItems(nextRecords);
      }
    };
    listenerRef.current = onHubUpdate;
    const unsubscribe = subscribeHubUpdates(channelKey, onHubUpdate);

    const cached = hubItemsCache.get(channelKey);
    if (cached && Date.now() - cached.fetchedAt < MOVIE_ITEMS_TTL_MS) {
      itemsRef.current = cached.records;
      setItems(cached.records);
      setLoading(false);
    } else {
      setLoading(true);
      void fetchHubItemsOnce(userId, hub).then((records) => {
        if (!cancelled) {
          if (!hasMutatedRef.current) {
            itemsRef.current = records;
            setItems(records);
          }
          setLoading(false);
        }
      });
    }

    return () => {
      cancelled = true;
      listenerRef.current = null;
      unsubscribe();
    };
  }, [hub, userId]);

  return {
    items,
    loading,
    has,
    toggle,
    favoriteCount: items.filter((i) => i.status === 'favorite').length,
    watchedCount: items.filter((i) => i.status === 'watched').length,
    watchlistCount: items.filter((i) => i.status === 'watchlist').length,
  };
}
