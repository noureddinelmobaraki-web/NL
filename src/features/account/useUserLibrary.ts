/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal Cloud Library Store (`public.user_library_items`)
 * - Paginates unlimited libraries via `get_my_library_page` (200 per page, instant page 1 + background continuation)
 *   with on-demand `loadMoreCategory(category)` and explicit-column fallback.
 * - ZERO Realtime WebSocket channels and ZERO `select('*')`.
 * - O(1) lookup Map keyed by `${category}::${item_id}` with optimistic toggle/remove/feature mutations.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../../config/supabase';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../context/AuthContext';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';

export type LibraryCategory =
  | 'art'
  | 'books'
  | 'manga'
  | 'audiobooks'
  | 'magazines'
  | 'poetry'
  | 'albums'
  | 'sharat'
  | 'games'
  | 'tv'
  | 'noir'
  | 'commercials'
  | 'radio'
  | 'music_battle';

export interface UserLibraryItem {
  category: LibraryCategory;
  item_id: string;
  title: string;
  subtitle?: string;
  cover_url?: string;
  route_url?: string;
  metadata?: Record<string, unknown>;
  is_featured_on_profile?: boolean;
  created_at?: string;
}

interface LibrarySnapshot {
  userId: string | null;
  loading: boolean;
  loaded: boolean;
  hasMore: boolean;
  itemsByKey: Map<string, UserLibraryItem>;
  itemsByCategory: Record<LibraryCategory, UserLibraryItem[]>;
  allItems: UserLibraryItem[];
}

export const ALL_CATEGORIES: LibraryCategory[] = [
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
];

const VALID_CATEGORY_RE = /^[a-z0-9_-]{1,32}$/i;
const EMPTY_LIBRARY_ITEMS: UserLibraryItem[] = [];
const HF_BACKUP_CATEGORIES: LibraryCategory[] = ['manga', 'radio'];
const PAGE_SIZE = 120;
const HF_ARCHIVE_TTL_MS = 5 * 60 * 1000;
const HF_SYNC_DEBOUNCE_MS = 2000;
const hfArchiveCache = new Map<string, { items: UserLibraryItem[]; fetchedAt: number }>();
const hfSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();

function isValidCategoryKey(cat: string): boolean {
  return VALID_CATEGORY_RE.test(cat);
}

function makeKey(category: LibraryCategory | string, itemId: string): string {
  return `${category}::${itemId}`;
}

function localBackupKey(userId: string): string {
  return `nl_user_library_backup_${userId}`;
}

function readLocalBackupItems(userId: string): UserLibraryItem[] {
  try {
    const raw = localStorage.getItem(localBackupKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return extractItemsFromPayload(parsed).items;
  } catch {
    return [];
  }
}

function writeLocalBackupItems(userId: string, items: UserLibraryItem[]): void {
  try {
    localStorage.setItem(localBackupKey(userId), JSON.stringify(items.slice(0, 600)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCategoryFromHfArchive(
  userId: string,
  category: string,
): Promise<UserLibraryItem[]> {
  if (!userId || !isValidCategoryKey(category)) return [];
  const cacheKey = `${userId}::${category}`;
  const cached = hfArchiveCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < HF_ARCHIVE_TTL_MS) {
    return cached.items;
  }
  try {
    const res = await fetch(
      `${WORKER_STUDIO_BASE}/api/profile-library/read?userId=${encodeURIComponent(userId)}&category=${encodeURIComponent(category)}`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { ok?: boolean; items?: unknown[] };
    if (!data?.ok || !Array.isArray(data.items)) return [];
    const items = extractItemsFromPayload({ items: data.items }).items;
    hfArchiveCache.set(cacheKey, { items, fetchedAt: Date.now() });
    return items;
  } catch {
    return [];
  }
}

function syncCategoryToHfArchive(category: string, items: UserLibraryItem[]): void {
  if (!isValidCategoryKey(category)) return;
  const existingTimer = hfSyncTimers.get(category);
  if (existingTimer) clearTimeout(existingTimer);
  const snapshotItems = items.slice();
  const timer = setTimeout(() => {
    hfSyncTimers.delete(category);
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (!accessToken) return;
        await fetch(`${WORKER_STUDIO_BASE}/api/profile-library/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
            'X-NL-Supabase-Url': import.meta.env.VITE_SUPABASE_URL || '',
            'X-NL-Supabase-Anon-Key': import.meta.env.VITE_SUPABASE_ANON_KEY || '',
          },
          body: JSON.stringify({ category, items: snapshotItems }),
        });
      } catch {
        // Non-blocking background sync
      }
    })();
  }, HF_SYNC_DEBOUNCE_MS);
  hfSyncTimers.set(category, timer);
}

function emptyByCategory(): Record<LibraryCategory, UserLibraryItem[]> {
  return {
    art: [],
    books: [],
    manga: [],
    audiobooks: [],
    magazines: [],
    poetry: [],
    albums: [],
    sharat: [],
    games: [],
    tv: [],
    noir: [],
    commercials: [],
    radio: [],
    music_battle: [],
  };
}

function buildSnapshot(
  userId: string | null,
  itemsMap: Map<string, UserLibraryItem>,
  loading: boolean,
  loaded: boolean,
  hasMore = false,
): LibrarySnapshot {
  const byCat = emptyByCategory() as Record<string, UserLibraryItem[]>;
  const all: UserLibraryItem[] = [];

  itemsMap.forEach((item) => {
    all.push(item);
    if (!byCat[item.category]) {
      byCat[item.category] = [];
    }
    byCat[item.category].push(item);
  });

  for (const cat of Object.keys(byCat)) {
    byCat[cat].sort((a, b) => {
      const ta = a.created_at ? Date.parse(a.created_at) : 0;
      const tb = b.created_at ? Date.parse(b.created_at) : 0;
      return tb - ta;
    });
  }

  return {
    userId,
    loading,
    loaded,
    hasMore,
    itemsByKey: itemsMap,
    itemsByCategory: byCat as Record<LibraryCategory, UserLibraryItem[]>,
    allItems: all,
  };
}

let storeSnapshot: LibrarySnapshot = buildSnapshot(null, new Map(), false, false, false);
let inFlightUserId: string | null = null;
const storeListeners = new Set<() => void>();
const mutationListeners = new Set<(userId: string, category: LibraryCategory) => void>();

function emitStore(): void {
  storeListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
}

function emitMutation(userId: string, category: LibraryCategory): void {
  mutationListeners.forEach((cb) => {
    try {
      cb(userId, category);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeUserLibraryMutation(
  cb: (userId: string, category: LibraryCategory) => void,
): () => void {
  mutationListeners.add(cb);
  return () => {
    mutationListeners.delete(cb);
  };
}

function normalizeRawItem(raw: unknown, fallbackCategory?: string): UserLibraryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rawCat = String(r.category ?? fallbackCategory ?? '').trim().toLowerCase();
  if (!isValidCategoryKey(rawCat)) return null;
  const itemId = String(r.item_id ?? r.itemId ?? '').trim();
  if (!itemId) return null;

  return {
    category: rawCat as LibraryCategory,
    item_id: itemId,
    title: String(r.title ?? '').trim() || itemId,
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
  };
}

function extractItemsFromPayload(payload: unknown): {
  items: UserLibraryItem[];
  hasMore: boolean;
} {
  const out: UserLibraryItem[] = [];
  let hasMore = false;
  if (!payload) return { items: out, hasMore };

  const pushArray = (arr: unknown[], fallbackCat?: string) => {
    for (const row of arr) {
      const normalized = normalizeRawItem(row, fallbackCat);
      if (normalized) out.push(normalized);
    }
  };

  if (Array.isArray(payload)) {
    pushArray(payload);
    return { items: out, hasMore: false };
  }

  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    hasMore = Boolean(obj.has_more ?? obj.hasMore ?? false);

    if (Array.isArray(obj.items)) {
      pushArray(obj.items);
      return { items: out, hasMore };
    }
    if (Array.isArray(obj.library_items)) {
      pushArray(obj.library_items);
      return { items: out, hasMore };
    }
    if (Array.isArray(obj.library)) {
      pushArray(obj.library);
      return { items: out, hasMore };
    }
    if (obj.library && typeof obj.library === 'object' && !Array.isArray(obj.library)) {
      for (const [cat, list] of Object.entries(obj.library as Record<string, unknown>)) {
        if (Array.isArray(list)) pushArray(list, cat);
      }
      return { items: out, hasMore };
    }
    for (const [key, value] of Object.entries(obj)) {
      if (isValidCategoryKey(key) && Array.isArray(value)) {
        pushArray(value, key);
      }
    }
  }

  return { items: out, hasMore };
}

async function fetchLibraryPageRpc(
  category: LibraryCategory | null,
  limit: number,
  offset: number,
): Promise<{ ok: boolean; items: UserLibraryItem[]; hasMore: boolean }> {
  if (typeof supabase.rpc !== 'function') {
    return { ok: false, items: [], hasMore: false };
  }
  const { data, error } = await supabase.rpc('get_my_library_page', {
    p_category: category,
    p_limit: limit,
    p_offset: offset,
  });
  if (error || data == null) {
    return { ok: false, items: [], hasMore: false };
  }
  const parsed = extractItemsFromPayload(data);
  return { ok: true, items: parsed.items, hasMore: parsed.hasMore };
}

async function fetchLibraryFallback(userId: string): Promise<UserLibraryItem[]> {
  if (typeof supabase.rpc === 'function') {
    const bundleRes = await supabase.rpc('get_my_library_bundle');
    if (!bundleRes.error && bundleRes.data != null) {
      return extractItemsFromPayload(bundleRes.data).items;
    }
  }
  const fb = await supabase
    .from('user_library_items')
    .select(
      'category, item_id, title, subtitle, cover_url, route_url, metadata, is_featured_on_profile, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(500);
  if (!fb.error && Array.isArray(fb.data)) {
    return extractItemsFromPayload(fb.data).items;
  }
  // Fallback if is_featured_on_profile column is not deployed yet
  const fbLegacy = await supabase
    .from('user_library_items')
    .select('category, item_id, title, subtitle, cover_url, route_url, metadata, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(500);
  return !fbLegacy.error && Array.isArray(fbLegacy.data)
    ? extractItemsFromPayload(fbLegacy.data).items
    : [];
}

async function ensureLibraryLoadedForUser(userId: string | null): Promise<void> {
  if (!userId) {
    if (storeSnapshot.userId !== null || storeSnapshot.allItems.length > 0) {
      inFlightUserId = null;
      storeSnapshot = buildSnapshot(null, new Map(), false, false, false);
      emitStore();
    }
    return;
  }

  if (storeSnapshot.userId === userId && (storeSnapshot.loaded || inFlightUserId === userId)) {
    return;
  }

  inFlightUserId = userId;
  storeSnapshot = buildSnapshot(
    userId,
    storeSnapshot.userId === userId ? storeSnapshot.itemsByKey : new Map(),
    true,
    false,
    false,
  );
  emitStore();

  try {
    let rows: UserLibraryItem[] = [];
    let hasMore = false;

    const firstPage = await fetchLibraryPageRpc(null, PAGE_SIZE, 0);
    if (firstPage.ok) {
      rows = firstPage.items;
      hasMore = firstPage.hasMore;
    } else {
      rows = await fetchLibraryFallback(userId);
    }

    if (inFlightUserId !== userId) return;

    const mergedMap = new Map<string, UserLibraryItem>();
    const presentCategories = new Set<string>();
    for (const row of rows) {
      mergedMap.set(makeKey(row.category, row.item_id), row);
      presentCategories.add(row.category);
    }

    // Only consult HF Archive mirror for backup categories missing from Supabase rows
    const missingHfCats = HF_BACKUP_CATEGORIES.filter((cat) => !presentCategories.has(cat));
    if (missingHfCats.length > 0) {
      const hfLists = await Promise.all(
        missingHfCats.map((cat) => fetchCategoryFromHfArchive(userId, cat)),
      );
      for (const list of hfLists) {
        for (const row of list) {
          const k = makeKey(row.category, row.item_id);
          if (!mergedMap.has(k)) mergedMap.set(k, row);
        }
      }
    }

    // Merge localStorage resilient backup so recently toggled items never vanish
    for (const row of readLocalBackupItems(userId)) {
      const k = makeKey(row.category, row.item_id);
      if (!mergedMap.has(k)) mergedMap.set(k, row);
    }

    if (storeSnapshot.userId === userId && storeSnapshot.itemsByKey.size > 0) {
      storeSnapshot.itemsByKey.forEach((v, k) => {
        if (!mergedMap.has(k)) mergedMap.set(k, v);
      });
    }

    storeSnapshot = buildSnapshot(userId, mergedMap, false, true, hasMore);
    writeLocalBackupItems(userId, storeSnapshot.allItems);
    emitStore();
  } catch {
    if (inFlightUserId === userId) {
      const fallbackMap = new Map(storeSnapshot.itemsByKey);
      for (const row of readLocalBackupItems(userId)) {
        const k = makeKey(row.category, row.item_id);
        if (!fallbackMap.has(k)) fallbackMap.set(k, row);
      }
      storeSnapshot = buildSnapshot(userId, fallbackMap, false, true, false);
      emitStore();
    }
  } finally {
    if (inFlightUserId === userId) {
      inFlightUserId = null;
    }
  }
}

export async function loadMoreCategoryDirect(
  userId: string,
  category: LibraryCategory,
  pageSize = 100,
): Promise<{ added: number; hasMore: boolean }> {
  const currentOffset = storeSnapshot.itemsByCategory[category]?.length ?? 0;
  const res = await fetchLibraryPageRpc(category, pageSize, currentOffset);
  if (!res.ok || res.items.length === 0) {
    return { added: 0, hasMore: false };
  }

  let added = 0;
  const nextMap = new Map(storeSnapshot.itemsByKey);
  for (const row of res.items) {
    const k = makeKey(row.category, row.item_id);
    if (!nextMap.has(k)) {
      nextMap.set(k, row);
      added += 1;
    }
  }

  if (added > 0 && storeSnapshot.userId === userId) {
    storeSnapshot = buildSnapshot(userId, nextMap, false, true, storeSnapshot.hasMore);
    emitStore();
  }
  return { added, hasMore: res.hasMore };
}

export function getUserLibrarySnapshot(): LibrarySnapshot {
  return storeSnapshot;
}

export async function toggleUserLibraryItemDirect(
  userId: string,
  item: UserLibraryItem,
): Promise<boolean> {
  const key = makeKey(item.category, item.item_id);
  const prevSnapshot = storeSnapshot;
  const exists = prevSnapshot.itemsByKey.has(key);
  const nextMap = new Map(prevSnapshot.itemsByKey);

  if (exists) {
    nextMap.delete(key);
  } else {
    nextMap.set(key, {
      ...item,
      is_featured_on_profile: item.is_featured_on_profile ?? false,
      created_at: item.created_at ?? new Date().toISOString(),
    });
  }

  storeSnapshot = buildSnapshot(userId, nextMap, false, true, prevSnapshot.hasMore);
  writeLocalBackupItems(userId, storeSnapshot.allItems);
  emitStore();
  emitMutation(userId, item.category);

  // Fire non-blocking Hugging Face Archive mirror sync for this category
  const nextCategoryItems = storeSnapshot.itemsByCategory[item.category] ?? [];
  syncCategoryToHfArchive(item.category, nextCategoryItems);

  try {
    if (exists) {
      const { error } = await supabase
        .from('user_library_items')
        .delete()
        .eq('user_id', userId)
        .eq('category', item.category)
        .eq('item_id', item.item_id);
      if (error) {
        console.warn('[useUserLibrary] Supabase delete failed; preserved via HF Archive & local backup:', error.message);
      }
    } else {
      const baseRow = {
        user_id: userId,
        category: item.category,
        item_id: item.item_id,
        title: item.title,
        subtitle: item.subtitle ?? '',
        cover_url: item.cover_url ?? '',
        route_url: item.route_url ?? '',
        metadata: item.metadata ?? {},
      };
      const rowWithFeatured =
        typeof item.is_featured_on_profile === 'boolean'
          ? { ...baseRow, is_featured_on_profile: item.is_featured_on_profile }
          : baseRow;
      let { error } = await supabase
        .from('user_library_items')
        .upsert(rowWithFeatured, { onConflict: 'user_id,category,item_id' });
      if (error && typeof item.is_featured_on_profile === 'boolean') {
        const retry = await supabase
          .from('user_library_items')
          .upsert(baseRow, { onConflict: 'user_id,category,item_id' });
        error = retry.error;
      }
      if (error) {
        console.warn('[useUserLibrary] Supabase upsert failed; preserved via HF Archive & local backup:', error.message);
      }
    }
  } catch (err) {
    console.warn('[useUserLibrary] Supabase write threw; preserved via HF Archive & local backup:', err);
  }

  return !exists;
}

export async function toggleFeaturedOnProfileDirect(
  userId: string,
  category: LibraryCategory,
  itemId: string,
  featured: boolean,
): Promise<void> {
  const key = makeKey(category, itemId);
  const prevSnapshot = storeSnapshot;
  const existing = prevSnapshot.itemsByKey.get(key);
  if (existing) {
    const nextMap = new Map(prevSnapshot.itemsByKey);
    nextMap.set(key, { ...existing, is_featured_on_profile: featured });
    storeSnapshot = buildSnapshot(userId, nextMap, false, true, prevSnapshot.hasMore);
    writeLocalBackupItems(userId, storeSnapshot.allItems);
    emitStore();
    syncCategoryToHfArchive(category, storeSnapshot.itemsByCategory[category] ?? []);
  }
  emitMutation(userId, category);

  try {
    const { error } = await supabase
      .from('user_library_items')
      .update({ is_featured_on_profile: featured })
      .eq('user_id', userId)
      .eq('category', category)
      .eq('item_id', itemId);
    if (error) {
      console.warn('[useUserLibrary] Supabase feature update failed; preserved via HF Archive & local backup:', error.message);
    }
  } catch (err) {
    console.warn('[useUserLibrary] Supabase feature update threw; preserved via HF Archive & local backup:', err);
  }
}

export async function removeUserLibraryItemDirect(
  userId: string,
  category: LibraryCategory,
  itemId: string,
): Promise<void> {
  const key = makeKey(category, itemId);
  const prevSnapshot = storeSnapshot;
  if (prevSnapshot.itemsByKey.has(key)) {
    const nextMap = new Map(prevSnapshot.itemsByKey);
    nextMap.delete(key);
    storeSnapshot = buildSnapshot(userId, nextMap, false, true, prevSnapshot.hasMore);
    writeLocalBackupItems(userId, storeSnapshot.allItems);
    emitStore();
    emitMutation(userId, category);
    syncCategoryToHfArchive(category, storeSnapshot.itemsByCategory[category] ?? []);
  }

  try {
    const { error } = await supabase
      .from('user_library_items')
      .delete()
      .eq('user_id', userId)
      .eq('category', category)
      .eq('item_id', itemId);
    if (error) {
      console.warn('[useUserLibrary] Supabase remove failed; preserved via HF Archive & local backup:', error.message);
    }
  } catch (err) {
    console.warn('[useUserLibrary] Supabase remove threw; preserved via HF Archive & local backup:', err);
  }
}

function subscribeStore(cb: () => void): () => void {
  storeListeners.add(cb);
  return () => {
    storeListeners.delete(cb);
  };
}

export function useUserLibrary() {
  const authSession = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const userId = authSession?.user?.id ?? null;
  const openAuthModal = authActions?.openAuthModal;

  const snap = useSyncExternalStore(
    subscribeStore,
    getUserLibrarySnapshot,
    getUserLibrarySnapshot,
  );

  useEffect(() => {
    void ensureLibraryLoadedForUser(userId);
  }, [userId]);

  const has = useCallback(
    (category: LibraryCategory, itemId: string): boolean => {
      if (!userId || snap.userId !== userId) return false;
      return snap.itemsByKey.has(makeKey(category, itemId));
    },
    [userId, snap.userId, snap.itemsByKey],
  );

  const getByCategory = useCallback(
    (category: LibraryCategory): UserLibraryItem[] => {
      if (!userId || snap.userId !== userId) return EMPTY_LIBRARY_ITEMS;
      return snap.itemsByCategory[category] ?? EMPTY_LIBRARY_ITEMS;
    },
    [userId, snap.userId, snap.itemsByCategory],
  );

  const getCount = useCallback(
    (category: LibraryCategory): number => {
      if (!userId || snap.userId !== userId) return 0;
      return snap.itemsByCategory[category]?.length ?? 0;
    },
    [userId, snap.userId, snap.itemsByCategory],
  );

  const toggle = useCallback(
    async (
      item: UserLibraryItem,
      options?: { silentGuest?: boolean },
    ): Promise<boolean> => {
      if (!userId) {
        if (!options?.silentGuest && openAuthModal) {
          openAuthModal();
        }
        return false;
      }
      return toggleUserLibraryItemDirect(userId, item);
    },
    [userId, openAuthModal],
  );

  const remove = useCallback(
    async (category: LibraryCategory, itemId: string): Promise<void> => {
      if (!userId) return;
      await removeUserLibraryItemDirect(userId, category, itemId);
    },
    [userId],
  );

  const loadMoreCategory = useCallback(
    async (category: LibraryCategory, pageSize = 100) => {
      if (!userId) return { added: 0, hasMore: false };
      return loadMoreCategoryDirect(userId, category, pageSize);
    },
    [userId],
  );

  const toggleFeaturedOnProfile = useCallback(
    async (category: LibraryCategory, itemId: string, featured: boolean): Promise<void> => {
      if (!userId) return;
      await toggleFeaturedOnProfileDirect(userId, category, itemId, featured);
    },
    [userId],
  );

  return {
    userId,
    isAuthenticated: Boolean(userId),
    loading: snap.loading,
    loaded: snap.loaded,
    hasMore: snap.hasMore,
    items: userId && snap.userId === userId ? snap.allItems : [],
    has,
    getByCategory,
    getCount,
    toggle,
    remove,
    loadMoreCategory,
    toggleFeaturedOnProfile,
  };
}
