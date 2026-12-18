// Headless sync component: keeps NL Music favorites synced with Supabase.
// Mounted once inside AuthProvider. Uses initial merge + optimistic push on local toggles
// with ZERO Realtime WebSocket channels to preserve Supabase Free Tier egress & log quotas.
import { useEffect, useRef } from 'react';
import { useAuthSession } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import {
  diffFavorites,
  performInitialMerge,
  pushDeletes,
  pushInserts,
  type FavSyncClient,
} from './songFavoritesSync';

interface MusicStoreState {
  favorites: string[];
}

interface MusicStore {
  getState: () => MusicStoreState;
  setState: (state: Partial<MusicStoreState>) => void;
  subscribe: (listener: (state: MusicStoreState) => void) => () => void;
}

export default function SongFavoritesSync() {
  const { user } = useAuthSession();
  const userId = user?.id ?? null;
  const syncedRef = useRef<Set<string>>(new Set());
  const applyingRemoteRef = useRef(false);
  const lastFavRef = useRef<string[]>([]);

  useEffect(() => {
    if (!userId) {
      syncedRef.current = new Set();
      lastFavRef.current = [];
      return;
    }

    let active = true;
    let unsubscribeStore: (() => void) | null = null;

    const setLocalFavorites = (store: MusicStore, nextFavorites: string[]) => {
      applyingRemoteRef.current = true;
      store.setState({ favorites: nextFavorites });
      lastFavRef.current = nextFavorites;
      applyingRemoteRef.current = false;
    };

    void (async () => {
      const { useMusicStore } = await import('../../features/music/store/musicStore');
      if (!active) return;
      const client = supabase as unknown as FavSyncClient;

      const musicStore = useMusicStore as unknown as MusicStore;
      const localFavorites: string[] = musicStore.getState().favorites;
      lastFavRef.current = localFavorites;

      const { union, toAddLocal } = await performInitialMerge({
        client,
        userId,
        localFavorites,
      });
      if (!active) return;

      if (toAddLocal.length > 0) {
        setLocalFavorites(musicStore, union);
      }
      syncedRef.current = new Set(union);

      // Push local favorite toggles optimistically to Supabase (no Realtime channel).
      unsubscribeStore = musicStore.subscribe((state: MusicStoreState) => {
        const favorites = state.favorites;
        if (applyingRemoteRef.current) {
          lastFavRef.current = favorites;
          return;
        }
        if (favorites === lastFavRef.current) return;
        const { added, removed } = diffFavorites(Array.from(syncedRef.current), favorites);
        lastFavRef.current = favorites;
        if (added.length === 0 && removed.length === 0) return;
        for (const id of added) syncedRef.current.add(id);
        for (const id of removed) syncedRef.current.delete(id);
        void pushInserts(client, userId, added);
        void pushDeletes(client, userId, removed);
      });
    })();

    return () => {
      active = false;
      if (unsubscribeStore) unsubscribeStore();
    };
  }, [userId]);

  return null;
}
