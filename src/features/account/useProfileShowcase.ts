/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Profile Showcase Hook
 * - Single batched RPC (`get_user_profile_showcase`) with 5-minute in-memory TTL cache.
 * - ZERO Realtime WebSocket channels and ZERO `select('*')` queries.
 * - Supports `showcase_config` (maxPerCategory, hiddenCategories, useCuratedOnly),
 *   `library_counts`, Pinned Top 4, owner star-featuring, and item removal.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';
import type { ProfileDeepLinkCategory } from '../../context/profileDeepLinkBus';
import {
  fetchCategoryFromHfArchive,
  getUserLibrarySnapshot,
  removeUserLibraryItemDirect,
  subscribeUserLibraryMutation,
  toggleFeaturedOnProfileDirect,
  type LibraryCategory,
  type UserLibraryItem,
} from './useUserLibrary';

export type ShowcaseMaxPerCategory = 4 | 5 | 8 | 10;

export interface ShowcaseConfig {
  maxPerCategory: ShowcaseMaxPerCategory;
  hiddenCategories: string[];
  hiddenItemKeys: string[];
  useCuratedOnly: boolean;
}

export const DEFAULT_SHOWCASE_CONFIG: ShowcaseConfig = {
  maxPerCategory: 5,
  hiddenCategories: [],
  hiddenItemKeys: [],
  useCuratedOnly: false,
};

export function buildShowcaseItemKey(
  category: ProfileDeepLinkCategory | string,
  itemId: string,
  mediaType?: 'movie' | 'tv',
): string {
  const cleanCat = String(category || '').trim();
  const cleanId = String(itemId || '').trim();
  if (cleanCat === 'movies' || cleanCat === 'series' || cleanCat === 'noir') {
    const resolvedType = mediaType || (cleanCat === 'series' ? 'tv' : 'movie');
    return `movie:${resolvedType}:${cleanId}`;
  }
  if (cleanCat === 'songs') return `song:${cleanId}`;
  if (cleanCat === 'poetry') return `poem:${cleanId}`;
  return `${cleanCat}:${cleanId}`;
}

export interface PinnedFavoriteEntry {
  category: ProfileDeepLinkCategory;
  item_id: string;
  title: string;
  subtitle?: string;
  cover_url?: string;
  metadata?: Record<string, unknown>;
}

export interface ShowcaseMovieItem {
  tmdb_id: number;
  media_type: 'movie' | 'tv';
  hub: 'movies' | 'anime' | 'cartoon' | 'noir';
  list_type: 'favorite' | 'watchlist' | 'watched';
  title: string;
  poster_path?: string;
  created_at?: string;
}

export interface ShowcaseSongItem {
  song_id: string;
  created_at?: string;
}

export interface ShowcaseReviewItem {
  id: string;
  hub: string;
  media_type: string;
  media_id: string;
  media_title?: string;
  media_poster?: string;
  rating: number;
  body: string;
  is_spoiler: boolean;
  likes_count: number;
  created_at?: string;
}

export interface ProfileShowcaseBundle {
  showcase_config: ShowcaseConfig;
  library_counts: Record<string, number>;
  pinned_favorites: PinnedFavoriteEntry[];
  library_items: UserLibraryItem[];
  movie_items: ShowcaseMovieItem[];
  song_favorites: ShowcaseSongItem[];
  reviews: ShowcaseReviewItem[];
}

const SHOWCASE_TTL_MS = 5 * 60 * 1000;
const showcaseCache = new Map<
  string,
  { data: ProfileShowcaseBundle; fetchedAt: number }
>();
const inFlightRequests = new Map<string, Promise<ProfileShowcaseBundle>>();
const cacheListeners = new Set<(userId: string) => void>();

const VALID_LIBRARY_CATS = new Set<string>([
  'art',
  'books',
  'manga',
  'audiobooks',
  'magazines',
  'poetry',
  'albums',
  'sharat',
  'games',
  'tv',
  'noir',
  'commercials',
  'radio',
  'music_battle',
]);

const VALID_DEEP_LINK_CATS = new Set<string>([
  'movies',
  'series',
  'anime',
  'cartoon',
  'art',
  'books',
  'manga',
  'audiobooks',
  'magazines',
  'poetry',
  'albums',
  'sharat',
  'songs',
  'games',
  'tv',
  'noir',
  'commercials',
  'radio',
  'music_battle',
]);

function emitCacheChange(userId: string): void {
  cacheListeners.forEach((cb) => {
    try {
      cb(userId);
    } catch {
      // ignore listener errors
    }
  });
}

export function invalidateProfileShowcase(userId: string): void {
  showcaseCache.delete(userId);
  emitCacheChange(userId);
}

subscribeUserLibraryMutation((userId) => {
  invalidateProfileShowcase(userId);
});

export function normalizeShowcaseConfig(raw: unknown): ShowcaseConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SHOWCASE_CONFIG };
  }
  const r = raw as Record<string, unknown>;
  const rawMax = Number(r.maxPerCategory ?? r.max_per_category ?? 5);
  const maxPerCategory: ShowcaseMaxPerCategory =
    rawMax === 4 || rawMax === 5 || rawMax === 8 || rawMax === 10 ? rawMax : 5;

  const rawHidden = r.hiddenCategories ?? r.hidden_categories;
  const hiddenCategories = Array.isArray(rawHidden)
    ? Array.from(
        new Set(
          rawHidden
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim()),
        ),
      )
    : [];

  const rawHiddenItems = r.hiddenItemKeys ?? r.hidden_item_keys;
  const hiddenItemKeys = Array.isArray(rawHiddenItems)
    ? Array.from(
        new Set(
          rawHiddenItems
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim()),
        ),
      )
    : [];

  const useCuratedOnly = Boolean(r.useCuratedOnly ?? r.use_curated_only ?? false);
  return { maxPerCategory, hiddenCategories, hiddenItemKeys, useCuratedOnly };
}

function normalizeLibraryCounts(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(val);
    if (Number.isFinite(n) && n >= 0) {
      out[key] = n;
    }
  }
  return out;
}

function normalizePinned(raw: unknown): PinnedFavoriteEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: PinnedFavoriteEntry[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const cat = String(r.category ?? '').trim();
    const itemId = String(r.item_id ?? r.itemId ?? '').trim();
    if (!VALID_DEEP_LINK_CATS.has(cat) || !itemId) continue;
    out.push({
      category: cat as ProfileDeepLinkCategory,
      item_id: itemId,
      title: String(r.title ?? itemId),
      subtitle: typeof r.subtitle === 'string' && r.subtitle ? r.subtitle : undefined,
      cover_url:
        typeof r.cover_url === 'string' && r.cover_url
          ? r.cover_url
          : typeof r.coverUrl === 'string' && r.coverUrl
            ? r.coverUrl
            : undefined,
      metadata:
        r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
          ? (r.metadata as Record<string, unknown>)
          : undefined,
    });
    if (out.length >= 4) break;
  }
  return out;
}

function normalizeLibraryList(raw: unknown): UserLibraryItem[] {
  const out: UserLibraryItem[] = [];
  const pushRow = (row: unknown, fallbackCat?: string) => {
    if (!row || typeof row !== 'object') return;
    const r = row as Record<string, unknown>;
    const cat = String(r.category ?? fallbackCat ?? '').trim().toLowerCase();
    const itemId = String(r.item_id ?? r.itemId ?? '').trim();
    if (!/^[a-z0-9_-]{1,32}$/i.test(cat) || !itemId) return;
    out.push({
      category: cat as LibraryCategory,
      item_id: itemId,
      title: String(r.title ?? itemId),
      subtitle: typeof r.subtitle === 'string' && r.subtitle ? r.subtitle : undefined,
      cover_url:
        typeof r.cover_url === 'string' && r.cover_url
          ? r.cover_url
          : typeof r.coverUrl === 'string' && r.coverUrl
            ? r.coverUrl
            : undefined,
      route_url:
        typeof r.route_url === 'string' && r.route_url
          ? r.route_url
          : typeof r.routeUrl === 'string' && r.routeUrl
            ? r.routeUrl
            : undefined,
      metadata:
        r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
          ? (r.metadata as Record<string, unknown>)
          : undefined,
      is_featured_on_profile: Boolean(
        r.is_featured_on_profile ?? r.isFeaturedOnProfile ?? false,
      ),
      created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    });
  };

  if (Array.isArray(raw)) {
    raw.forEach((row) => pushRow(row));
  } else if (raw && typeof raw === 'object') {
    for (const [cat, val] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        val.forEach((row) => pushRow(row, cat));
      }
    }
  }
  return out;
}

function normalizeMovies(raw: unknown): ShowcaseMovieItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ShowcaseMovieItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const tmdbId = Number(r.tmdb_id);
    if (!Number.isFinite(tmdbId) || tmdbId <= 0) continue;
    const rawHub = String(r.hub ?? 'movies').trim();
    const hub: ShowcaseMovieItem['hub'] =
      rawHub === 'anime' || rawHub === 'cartoon' || rawHub === 'noir'
        ? rawHub
        : 'movies';
    const rawStatus = String(r.status ?? r.list_type ?? 'favorite')
      .trim()
      .toLowerCase();
    const listType: ShowcaseMovieItem['list_type'] =
      rawStatus === 'watchlist'
        ? 'watchlist'
        : rawStatus === 'watched'
          ? 'watched'
          : 'favorite';
    out.push({
      tmdb_id: tmdbId,
      media_type: r.media_type === 'tv' ? 'tv' : 'movie',
      hub,
      list_type: listType,
      title: String(r.title ?? `#${tmdbId}`),
      poster_path:
        typeof r.poster_path === 'string' && r.poster_path ? r.poster_path : undefined,
      created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    });
  }
  return out;
}

function normalizeSongs(raw: unknown): ShowcaseSongItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ShowcaseSongItem[] = [];
  for (const row of raw) {
    if (typeof row === 'string' && row.trim()) {
      out.push({ song_id: row.trim() });
      continue;
    }
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const songId = String(r.song_id ?? r.id ?? '').trim();
    if (!songId) continue;
    out.push({
      song_id: songId,
      created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    });
  }
  return out;
}

function normalizeReviews(raw: unknown): ShowcaseReviewItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ShowcaseReviewItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const mediaId = String(r.media_id ?? r.item_id ?? r.tmdb_id ?? '').trim();
    if (!mediaId) continue;
    out.push({
      id: String(r.id ?? `${r.hub ?? 'movies'}-${mediaId}`),
      hub: String(r.hub ?? 'movies'),
      media_type: String(r.media_type ?? 'movie'),
      media_id: mediaId,
      media_title:
        typeof r.media_title === 'string' && r.media_title
          ? r.media_title
          : typeof r.title === 'string' && r.title
            ? r.title
            : undefined,
      media_poster:
        typeof r.media_poster === 'string' && r.media_poster
          ? r.media_poster
          : typeof r.poster_path === 'string' && r.poster_path
            ? r.poster_path
            : undefined,
      rating: Number(r.rating) || 0,
      body: String(r.body ?? r.review_text ?? ''),
      is_spoiler: Boolean(r.is_spoiler ?? r.contains_spoiler),
      likes_count: Number(r.likes_count) || 0,
      created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    });
  }
  return out;
}

function emptyBundle(): ProfileShowcaseBundle {
  return {
    showcase_config: { ...DEFAULT_SHOWCASE_CONFIG },
    library_counts: {},
    pinned_favorites: [],
    library_items: [],
    movie_items: [],
    song_favorites: [],
    reviews: [],
  };
}

function normalizeShowcasePayload(payload: unknown): ProfileShowcaseBundle {
  if (!payload || typeof payload !== 'object') return emptyBundle();
  const obj = payload as Record<string, unknown>;
  return {
    showcase_config: normalizeShowcaseConfig(obj.showcase_config ?? obj.showcaseConfig),
    library_counts: normalizeLibraryCounts(obj.library_counts ?? obj.libraryCounts),
    pinned_favorites: normalizePinned(obj.pinned_favorites ?? obj.pinned),
    library_items: normalizeLibraryList(obj.library ?? obj.library_items ?? obj.items),
    movie_items: normalizeMovies(obj.cinema ?? obj.movie_items ?? obj.movies),
    song_favorites: normalizeSongs(obj.songs ?? obj.song_favorites),
    reviews: normalizeReviews(obj.reviews ?? obj.media_reviews),
  };
}

async function fetchShowcaseFallback(userId: string): Promise<ProfileShowcaseBundle> {
  const [profRes, libRes, movRes, songRes, revRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('pinned_favorites, showcase_config')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('user_library_items')
      .select(
        'category, item_id, title, subtitle, cover_url, route_url, metadata, is_featured_on_profile, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(120),
    supabase
      .from('movie_items')
      .select('tmdb_id, media_type, hub, status, title, poster_path, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(60),
    supabase
      .from('song_favorites')
      .select('song_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('media_reviews')
      .select(
        'id, hub, media_type, item_id, rating, body, contains_spoiler, likes_count, created_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const profRow = (profRes.data ?? {}) as Record<string, unknown>;
  const libraryItems = normalizeLibraryList(libRes.data);
  const counts: Record<string, number> = {};
  for (const item of libraryItems) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
  }

  return {
    showcase_config: normalizeShowcaseConfig(profRow.showcase_config),
    library_counts: counts,
    pinned_favorites: normalizePinned(profRow.pinned_favorites),
    library_items: libraryItems,
    movie_items: normalizeMovies(movRes.data),
    song_favorites: normalizeSongs(songRes.data),
    reviews: normalizeReviews(revRes.data),
  };
}

async function loadShowcaseForUser(
  userId: string,
  force = false,
): Promise<ProfileShowcaseBundle> {
  const cached = showcaseCache.get(userId);
  if (!force && cached && Date.now() - cached.fetchedAt < SHOWCASE_TTL_MS) {
    return cached.data;
  }

  const existing = inFlightRequests.get(userId);
  if (existing && !force) return existing;

  const task = (async (): Promise<ProfileShowcaseBundle> => {
    try {
      let bundle: ProfileShowcaseBundle;
      if (typeof supabase.rpc === 'function') {
        const { data, error } = await supabase.rpc('get_user_profile_showcase', {
          p_user_id: userId,
          p_limit_per_cat: 12,
        });
        if (!error && data != null) {
          bundle = normalizeShowcasePayload(data);
        } else {
          bundle = await fetchShowcaseFallback(userId);
        }
      } else {
        bundle = await fetchShowcaseFallback(userId);
      }

      // Merge HF Archive mirror only for backup categories absent from Supabase bundle
      const hasManga = bundle.library_items.some((it) => it.category === 'manga');
      const hasRadio = bundle.library_items.some((it) => it.category === 'radio');
      const [hfManga, hfRadio] = await Promise.all([
        hasManga ? Promise.resolve([]) : fetchCategoryFromHfArchive(userId, 'manga'),
        hasRadio ? Promise.resolve([]) : fetchCategoryFromHfArchive(userId, 'radio'),
      ]);
      const extraItems: UserLibraryItem[] = [...hfManga, ...hfRadio];
      const liveSnap = getUserLibrarySnapshot();
      if (liveSnap.userId === userId && liveSnap.allItems.length > 0) {
        extraItems.push(...liveSnap.allItems);
      }

      if (extraItems.length > 0) {
        const mergedByKey = new Map<string, UserLibraryItem>();
        for (const item of bundle.library_items) {
          mergedByKey.set(`${item.category}::${item.item_id}`, item);
        }
        for (const item of extraItems) {
          const key = `${item.category}::${item.item_id}`;
          if (!mergedByKey.has(key)) {
            mergedByKey.set(key, item);
          }
        }
        const mergedList = Array.from(mergedByKey.values());
        const nextCounts = { ...bundle.library_counts };
        for (const item of mergedList) {
          const catCount = mergedList.filter((x) => x.category === item.category).length;
          nextCounts[item.category] = Math.max(nextCounts[item.category] ?? 0, catCount);
        }
        bundle = {
          ...bundle,
          library_items: mergedList,
          library_counts: nextCounts,
        };
      }

      showcaseCache.set(userId, { data: bundle, fetchedAt: Date.now() });
      return bundle;
    } catch {
      return cached?.data ?? emptyBundle();
    } finally {
      inFlightRequests.delete(userId);
    }
  })();

  inFlightRequests.set(userId, task);
  return task;
}

export async function saveShowcaseConfig(
  userId: string,
  nextConfig: ShowcaseConfig,
): Promise<void> {
  const normalized = normalizeShowcaseConfig(nextConfig);
  const cached = showcaseCache.get(userId);
  if (cached) {
    showcaseCache.set(userId, {
      data: { ...cached.data, showcase_config: normalized },
      fetchedAt: Date.now(),
    });
    emitCacheChange(userId);
  }

  const { error } = await supabase
    .from('profiles')
    .update({ showcase_config: normalized })
    .eq('id', userId);

  if (error) {
    invalidateProfileShowcase(userId);
    throw new Error(error.message || 'Failed to save showcase settings');
  }
  if (!cached) {
    invalidateProfileShowcase(userId);
  }
}

export function useProfileShowcase(userId: string | null | undefined) {
  const [data, setData] = useState<ProfileShowcaseBundle | null>(() => {
    if (!userId) return null;
    return showcaseCache.get(userId)?.data ?? null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (!userId) return false;
    return !showcaseCache.has(userId);
  });

  const refresh = useCallback(
    async (force = false) => {
      if (!userId) {
        setData(null);
        setLoading(false);
        return;
      }
      if (!showcaseCache.has(userId)) {
        setLoading(true);
      }
      const next = await loadShowcaseForUser(userId, force);
      setData(next);
      setLoading(false);
    },
    [userId],
  );

  useEffect(() => {
    let active = true;
    if (!userId) {
      setData(null);
      setLoading(false);
      return undefined;
    }
    const cached = showcaseCache.get(userId);
    if (cached && Date.now() - cached.fetchedAt < SHOWCASE_TTL_MS) {
      setData(cached.data);
      setLoading(false);
    } else {
      setLoading(!cached);
      void loadShowcaseForUser(userId, false).then((bundle) => {
        if (active) {
          setData(bundle);
          setLoading(false);
        }
      });
    }

    const onCacheEvent = (changedUserId: string) => {
      if (changedUserId !== userId || !active) return;
      const latest = showcaseCache.get(userId);
      if (latest) {
        setData(latest.data);
      } else {
        void loadShowcaseForUser(userId, false).then((bundle) => {
          if (active) setData(bundle);
        });
      }
    };
    cacheListeners.add(onCacheEvent);
    return () => {
      active = false;
      cacheListeners.delete(onCacheEvent);
    };
  }, [userId]);

  const updatePinnedFavorites = useCallback(
    async (nextPinned: PinnedFavoriteEntry[]) => {
      if (!userId) return;
      const capped = nextPinned.slice(0, 4);
      setData((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, pinned_favorites: capped };
        showcaseCache.set(userId, { data: updated, fetchedAt: Date.now() });
        return updated;
      });
      try {
        await supabase
          .from('profiles')
          .update({ pinned_favorites: capped })
          .eq('id', userId);
      } catch {
        // Keep optimistic state on transient error
      }
    },
    [userId],
  );

  const toggleFeaturedShowcaseItem = useCallback(
    async (category: LibraryCategory, itemId: string, featured: boolean) => {
      if (!userId) return;
      setData((prev) => {
        if (!prev) return prev;
        const updated: ProfileShowcaseBundle = {
          ...prev,
          library_items: prev.library_items.map((item) =>
            item.category === category && item.item_id === itemId
              ? { ...item, is_featured_on_profile: featured }
              : item,
          ),
        };
        showcaseCache.set(userId, { data: updated, fetchedAt: Date.now() });
        return updated;
      });
      await toggleFeaturedOnProfileDirect(userId, category, itemId, featured);
    },
    [userId],
  );

  const removeShowcaseItem = useCallback(
    async (
      category: ProfileDeepLinkCategory,
      itemId: string,
      extra?: { mediaType?: 'movie' | 'tv'; hub?: string; listType?: string },
    ) => {
      if (!userId) return;

      setData((prev) => {
        if (!prev) return prev;
        const updated: ProfileShowcaseBundle = {
          ...prev,
          pinned_favorites: prev.pinned_favorites.filter(
            (p) => !(p.category === category && p.item_id === itemId),
          ),
          library_items: VALID_LIBRARY_CATS.has(category)
            ? prev.library_items.filter(
                (i) => !(i.category === category && i.item_id === itemId),
              )
            : prev.library_items,
          movie_items:
            category === 'movies' ||
            category === 'series' ||
            category === 'anime' ||
            category === 'cartoon' ||
            category === 'noir'
              ? prev.movie_items.filter(
                  (m) =>
                    !(
                      String(m.tmdb_id) === itemId &&
                      (!extra?.mediaType || m.media_type === extra.mediaType)
                    ),
                )
              : prev.movie_items,
          song_favorites:
            category === 'songs'
              ? prev.song_favorites.filter((s) => s.song_id !== itemId)
              : prev.song_favorites,
        };
        showcaseCache.set(userId, { data: updated, fetchedAt: Date.now() });
        return updated;
      });

      try {
        if (VALID_LIBRARY_CATS.has(category)) {
          await removeUserLibraryItemDirect(userId, category as LibraryCategory, itemId);
        } else if (category === 'songs') {
          await supabase
            .from('song_favorites')
            .delete()
            .eq('user_id', userId)
            .eq('song_id', itemId);
        } else if (
          category === 'movies' ||
          category === 'series' ||
          category === 'anime' ||
          category === 'cartoon' ||
          category === 'noir'
        ) {
          const tmdbId = Number(itemId);
          if (Number.isFinite(tmdbId)) {
            let query = supabase
              .from('movie_items')
              .delete()
              .eq('user_id', userId)
              .eq('tmdb_id', tmdbId);
            if (extra?.mediaType) {
              query = query.eq('media_type', extra.mediaType);
            }
            await query;
          }
        }
      } catch {
        // ignore transient delete errors
      }
    },
    [userId],
  );

  const toggleItemPublicVisibility = useCallback(
    async (itemKey: string) => {
      if (!userId || !itemKey) return;
      const baseConfig =
        data?.showcase_config ??
        showcaseCache.get(userId)?.data.showcase_config ??
        DEFAULT_SHOWCASE_CONFIG;
      const exists = baseConfig.hiddenItemKeys.includes(itemKey);
      const nextHiddenKeys = exists
        ? baseConfig.hiddenItemKeys.filter((k) => k !== itemKey)
        : [...baseConfig.hiddenItemKeys, itemKey];
      const nextConfig: ShowcaseConfig = {
        ...baseConfig,
        hiddenItemKeys: nextHiddenKeys,
      };

      setData((prev) => {
        if (!prev) return prev;
        const updated: ProfileShowcaseBundle = {
          ...prev,
          showcase_config: nextConfig,
        };
        showcaseCache.set(userId, { data: updated, fetchedAt: Date.now() });
        return updated;
      });
      emitCacheChange(userId);

      try {
        const { error } = await supabase
          .from('profiles')
          .update({ showcase_config: nextConfig })
          .eq('id', userId);
        if (error) {
          invalidateProfileShowcase(userId);
        }
      } catch {
        invalidateProfileShowcase(userId);
      }
    },
    [userId, data?.showcase_config],
  );

  return {
    data,
    loading,
    refresh,
    updatePinnedFavorites,
    toggleFeaturedShowcaseItem,
    toggleItemPublicVisibility,
    removeShowcaseItem,
  };
}
