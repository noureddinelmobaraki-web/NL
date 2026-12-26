/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Letterboxd-grade Profile Hook & Service (Diary, Custom Lists, Taste Stats)
 * - Powered by aggregated RPC `get_user_letterboxd_extras` with 5-minute TTL cache.
 * - ZERO Realtime WebSocket channels; safe fallbacks for every query & mutation.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';
import type { ProfileDeepLinkCategory } from '../../context/profileDeepLinkBus';

export interface DiaryEntry {
  id: string;
  user_id: string;
  category: ProfileDeepLinkCategory;
  item_id: string;
  title: string;
  subtitle?: string;
  cover_url?: string;
  rating: number | null;
  watched_date: string; // YYYY-MM-DD
  is_rewatch: boolean;
  note?: string | null;
  is_spoiler: boolean;
  metadata?: Record<string, unknown>;
  created_at?: string;
}

export interface UserListItem {
  id: string;
  list_id: string;
  category: ProfileDeepLinkCategory;
  item_id: string;
  title: string;
  subtitle?: string;
  cover_url?: string;
  position: number;
  note?: string | null;
  metadata?: Record<string, unknown>;
  added_at?: string;
}

export interface UserList {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  description?: string | null;
  is_ranked: boolean;
  is_public: boolean;
  items_count: number;
  cover_posters: string[];
  items?: UserListItem[];
  created_at?: string;
  updated_at?: string;
}

export interface TasteStats {
  total_diary: number;
  total_lists: number;
  total_reviews: number;
  avg_rating: number;
  histogram: Record<string, number>;
}

export interface LetterboxdExtrasBundle {
  diary: DiaryEntry[];
  lists: UserList[];
  stats: TasteStats;
}

export interface LogDiaryInput {
  category: ProfileDeepLinkCategory;
  itemId: string;
  title: string;
  subtitle?: string;
  coverUrl?: string;
  rating?: number | null;
  watchedDate: string;
  isRewatch?: boolean;
  note?: string;
  isSpoiler?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CreateUserListInput {
  title: string;
  description?: string;
  isRanked?: boolean;
  isPublic?: boolean;
}

export interface AddListItemInput {
  category: ProfileDeepLinkCategory;
  itemId: string;
  title: string;
  subtitle?: string;
  coverUrl?: string;
  note?: string;
  metadata?: Record<string, unknown>;
}

const TTL_MS = 5 * 60 * 1000;
const extrasCache = new Map<string, { data: LetterboxdExtrasBundle; fetchedAt: number }>();
const inFlightExtras = new Map<string, Promise<LetterboxdExtrasBundle>>();
const listItemsCache = new Map<string, { data: UserListItem[]; fetchedAt: number }>();
const inFlightListItems = new Map<string, Promise<UserListItem[]>>();
const listeners = new Set<(userId: string) => void>();

const VALID_CATS = new Set<string>([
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
]);

function normalizeCat(raw: unknown): ProfileDeepLinkCategory {
  const s = String(raw ?? 'movies').trim().toLowerCase();
  if (VALID_CATS.has(s)) return s as ProfileDeepLinkCategory;
  if (s === 'movie') return 'movies';
  if (s === 'book') return 'books';
  if (s === 'manhwa') return 'manga';
  if (s === 'game') return 'games';
  return 'movies';
}

function normalizeHistogram(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const ratingNum = Number(k);
    const countNum = Number(v);
    if (Number.isFinite(ratingNum) && ratingNum >= 0.5 && ratingNum <= 5 && Number.isFinite(countNum) && countNum > 0) {
      out[ratingNum.toFixed(1)] = Math.round(countNum);
    }
  }
  return out;
}

function normalizeDiaryRow(row: unknown): DiaryEntry | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = String(r.id ?? '').trim();
  const itemId = String(r.item_id ?? r.media_id ?? '').trim();
  if (!id || !itemId) return null;
  const rawRating = r.rating == null ? null : Number(r.rating);
  const rating =
    rawRating !== null && Number.isFinite(rawRating) && rawRating > 0
      ? Math.min(5, Math.max(0.5, Math.round(rawRating * 2) / 2))
      : null;

  const rawDate = String(r.watched_date ?? r.logged_date ?? r.created_at ?? '').trim();
  const watchedDate = rawDate ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

  return {
    id,
    user_id: String(r.user_id ?? ''),
    category: normalizeCat(r.category ?? r.hub),
    item_id: itemId,
    title: String(r.title ?? r.media_title ?? itemId),
    subtitle: typeof r.subtitle === 'string' && r.subtitle ? r.subtitle : undefined,
    cover_url:
      typeof r.cover_url === 'string' && r.cover_url
        ? r.cover_url
        : typeof r.poster_path === 'string' && r.poster_path
          ? r.poster_path
          : undefined,
    rating,
    watched_date: watchedDate,
    is_rewatch: Boolean(r.is_rewatch ?? r.rewatch),
    note: typeof r.note === 'string' ? r.note : typeof r.body === 'string' ? r.body : null,
    is_spoiler: Boolean(r.is_spoiler ?? r.contains_spoiler),
    metadata:
      r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : undefined,
    created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
  };
}

function normalizeListItemRow(row: unknown, fallbackListId = ''): UserListItem | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const itemId = String(r.item_id ?? '').trim();
  if (!itemId) return null;
  return {
    id: String(r.id ?? `${fallbackListId}-${r.category ?? 'movies'}-${itemId}`),
    list_id: String(r.list_id ?? fallbackListId),
    category: normalizeCat(r.category),
    item_id: itemId,
    title: String(r.title ?? itemId),
    subtitle: typeof r.subtitle === 'string' && r.subtitle ? r.subtitle : undefined,
    cover_url: typeof r.cover_url === 'string' && r.cover_url ? r.cover_url : undefined,
    position: Number.isFinite(Number(r.position)) ? Number(r.position) : 0,
    note: typeof r.note === 'string' ? r.note : null,
    metadata:
      r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : undefined,
    added_at: typeof r.added_at === 'string' ? r.added_at : typeof r.created_at === 'string' ? r.created_at : undefined,
  };
}

function normalizeListRow(row: unknown): UserList | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = String(r.id ?? '').trim();
  const title = String(r.title ?? '').trim();
  if (!id || !title) return null;

  const rawItems = Array.isArray(r.items) ? r.items : undefined;
  const items = rawItems
    ? rawItems
        .map((it) => normalizeListItemRow(it, id))
        .filter((x): x is UserListItem => x !== null)
        .sort((a, b) => a.position - b.position)
    : undefined;

  const rawPosters = Array.isArray(r.cover_posters)
    ? r.cover_posters
    : Array.isArray(r.posters)
      ? r.posters
      : items
        ? items.map((i) => i.cover_url).filter(Boolean)
        : [];

  const coverPosters = rawPosters
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .slice(0, 4);

  return {
    id,
    user_id: String(r.user_id ?? ''),
    slug: String(r.slug ?? id),
    title,
    description: typeof r.description === 'string' ? r.description : null,
    is_ranked: Boolean(r.is_ranked),
    is_public: r.is_public !== false,
    items_count: Number.isFinite(Number(r.items_count ?? r.item_count))
      ? Number(r.items_count ?? r.item_count)
      : items?.length ?? 0,
    cover_posters: coverPosters,
    items,
    created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : undefined,
  };
}

function emptyBundle(): LetterboxdExtrasBundle {
  return {
    diary: [],
    lists: [],
    stats: {
      total_diary: 0,
      total_lists: 0,
      total_reviews: 0,
      avg_rating: 0,
      histogram: {},
    },
  };
}

function computeStatsFromData(
  diary: DiaryEntry[],
  lists: UserList[],
  rawStats?: Record<string, unknown> | null,
): TasteStats {
  const existingHist = normalizeHistogram(rawStats?.histogram ?? rawStats?.rating_histogram);
  const histogram: Record<string, number> = { ...existingHist };

  if (Object.keys(histogram).length === 0) {
    for (const d of diary) {
      if (d.rating && d.rating > 0) {
        const key = d.rating.toFixed(1);
        histogram[key] = (histogram[key] ?? 0) + 1;
      }
    }
  }

  let totalRated = 0;
  let weightedSum = 0;
  for (const [k, count] of Object.entries(histogram)) {
    const val = Number(k);
    if (Number.isFinite(val) && count > 0) {
      totalRated += count;
      weightedSum += val * count;
    }
  }

  const rawAvg = Number(rawStats?.avg_rating ?? 0);
  const avgRating =
    Number.isFinite(rawAvg) && rawAvg > 0
      ? rawAvg
      : totalRated > 0
        ? Math.round((weightedSum / totalRated) * 100) / 100
        : 0;

  return {
    total_diary: Number.isFinite(Number(rawStats?.total_diary ?? rawStats?.diary_count))
      ? Math.max(diary.length, Number(rawStats?.total_diary ?? rawStats?.diary_count))
      : diary.length,
    total_lists: Number.isFinite(Number(rawStats?.total_lists ?? rawStats?.lists_count))
      ? Math.max(lists.length, Number(rawStats?.total_lists ?? rawStats?.lists_count))
      : lists.length,
    total_reviews: Number.isFinite(Number(rawStats?.total_reviews ?? rawStats?.reviews_count))
      ? Number(rawStats?.total_reviews ?? rawStats?.reviews_count)
      : 0,
    avg_rating: avgRating,
    histogram,
  };
}

function normalizeExtrasPayload(payload: unknown): LetterboxdExtrasBundle {
  if (!payload || typeof payload !== 'object') return emptyBundle();
  const obj = payload as Record<string, unknown>;
  const rawDiary = Array.isArray(obj.diary)
    ? obj.diary
    : Array.isArray(obj.diary_entries)
      ? obj.diary_entries
      : [];
  const rawLists = Array.isArray(obj.lists)
    ? obj.lists
    : Array.isArray(obj.user_lists)
      ? obj.user_lists
      : [];

  const diary = rawDiary
    .map(normalizeDiaryRow)
    .filter((x): x is DiaryEntry => x !== null);
  const lists = rawLists
    .map(normalizeListRow)
    .filter((x): x is UserList => x !== null);

  const rawStats =
    obj.stats && typeof obj.stats === 'object' && !Array.isArray(obj.stats)
      ? (obj.stats as Record<string, unknown>)
      : null;

  return {
    diary,
    lists,
    stats: computeStatsFromData(diary, lists, rawStats),
  };
}

async function fetchExtrasFallback(userId: string): Promise<LetterboxdExtrasBundle> {
  const [diaryRes, listsRes, reviewsRes] = await Promise.all([
    supabase
      .from('media_diary')
      .select(
        'id, user_id, category, item_id, title, subtitle, cover_url, rating, watched_date, is_rewatch, note, is_spoiler, metadata, created_at',
      )
      .eq('user_id', userId)
      .order('watched_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('user_lists')
      .select(
        'id, user_id, slug, title, description, is_ranked, is_public, created_at, updated_at, user_list_items(id, category, item_id, title, subtitle, cover_url, position, note, metadata)',
      )
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(30),
    supabase
      .from('media_reviews')
      .select('rating')
      .eq('user_id', userId)
      .limit(200),
  ]);

  const diary = (Array.isArray(diaryRes.data) ? diaryRes.data : [])
    .map(normalizeDiaryRow)
    .filter((x): x is DiaryEntry => x !== null);

  const lists: UserList[] = (Array.isArray(listsRes.data) ? listsRes.data : [])
    .map((row: Record<string, unknown>) => {
      const nested = Array.isArray(row.user_list_items) ? row.user_list_items : [];
      return normalizeListRow({
        ...row,
        items: nested,
        items_count: nested.length,
      });
    })
    .filter((x): x is UserList => x !== null);

  const histogram: Record<string, number> = {};
  const reviewRows = Array.isArray(reviewsRes.data) ? reviewsRes.data : [];
  for (const r of reviewRows) {
    const rating = Number((r as Record<string, unknown>)?.rating ?? 0);
    if (Number.isFinite(rating) && rating >= 0.5 && rating <= 5) {
      const k = (Math.round(rating * 2) / 2).toFixed(1);
      histogram[k] = (histogram[k] ?? 0) + 1;
    }
  }
  for (const d of diary) {
    if (d.rating && d.rating >= 0.5 && d.rating <= 5) {
      const k = d.rating.toFixed(1);
      histogram[k] = (histogram[k] ?? 0) + 1;
    }
  }

  return {
    diary,
    lists,
    stats: computeStatsFromData(diary, lists, {
      total_diary: diary.length,
      total_lists: lists.length,
      total_reviews: reviewRows.length,
      histogram,
    }),
  };
}

function emitLetterboxdChange(userId: string): void {
  listeners.forEach((fn) => {
    try {
      fn(userId);
    } catch {
      /* noop */
    }
  });
}

export function invalidateLetterboxdProfile(userId: string): void {
  extrasCache.delete(userId);
  emitLetterboxdChange(userId);
}

export function slugifyListTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${rand}` : `list-${rand}`;
}

export async function loadLetterboxdExtras(
  userId: string,
  force = false,
): Promise<LetterboxdExtrasBundle> {
  const cached = extrasCache.get(userId);
  if (!force && cached && Date.now() - cached.fetchedAt < TTL_MS) {
    return cached.data;
  }

  const existing = inFlightExtras.get(userId);
  if (existing && !force) return existing;

  const task = (async () => {
    try {
      let bundle: LetterboxdExtrasBundle;
      if (typeof supabase.rpc === 'function') {
        const { data, error } = await supabase.rpc('get_user_letterboxd_extras', {
          p_user_id: userId,
          p_diary_limit: 30,
        });
        if (!error && data != null) {
          bundle = normalizeExtrasPayload(data);
        } else {
          bundle = await fetchExtrasFallback(userId);
        }
      } else {
        bundle = await fetchExtrasFallback(userId);
      }
      extrasCache.set(userId, { data: bundle, fetchedAt: Date.now() });
      return bundle;
    } catch {
      return cached?.data ?? emptyBundle();
    } finally {
      inFlightExtras.delete(userId);
    }
  })();

  inFlightExtras.set(userId, task);
  return task;
}

export async function fetchUserListItems(
  listId: string,
  force = false,
): Promise<UserListItem[]> {
  const cached = listItemsCache.get(listId);
  if (!force && cached && Date.now() - cached.fetchedAt < TTL_MS) {
    return cached.data;
  }
  const existing = inFlightListItems.get(listId);
  if (!force && existing) return existing;

  const task = (async () => {
    try {
      const { data, error } = await supabase
        .from('user_list_items')
        .select('id, list_id, category, item_id, title, subtitle, cover_url, position, note, metadata, added_at')
        .eq('list_id', listId)
        .order('position', { ascending: true })
        .order('added_at', { ascending: true })
        .limit(200);

      if (error) {
        throw new Error(error.message || 'Failed to load list items');
      }
      const normalized = (Array.isArray(data) ? data : [])
        .map((row) => normalizeListItemRow(row, listId))
        .filter((x): x is UserListItem => x !== null);
      listItemsCache.set(listId, { data: normalized, fetchedAt: Date.now() });
      return normalized;
    } finally {
      inFlightListItems.delete(listId);
    }
  })();

  inFlightListItems.set(listId, task);
  return task;
}

export async function logToDiary(
  userId: string,
  input: LogDiaryInput,
): Promise<DiaryEntry> {
  const clampedRating =
    input.rating != null && input.rating > 0
      ? Math.min(5, Math.max(0.5, Math.round(input.rating * 2) / 2))
      : null;

  const payload = {
    user_id: userId,
    category: input.category,
    item_id: String(input.itemId),
    title: input.title.trim().slice(0, 180),
    subtitle: input.subtitle?.trim().slice(0, 140) || null,
    cover_url: input.coverUrl || null,
    rating: clampedRating,
    watched_date: input.watchedDate || new Date().toISOString().slice(0, 10),
    is_rewatch: Boolean(input.isRewatch),
    note: input.note?.trim().slice(0, 500) || null,
    is_spoiler: Boolean(input.isSpoiler),
    metadata: input.metadata ?? {},
  };

  const { data, error } = await supabase
    .from('media_diary')
    .insert(payload)
    .select(
      'id, user_id, category, item_id, title, subtitle, cover_url, rating, watched_date, is_rewatch, note, is_spoiler, metadata, created_at',
    )
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to save diary entry');
  }
  invalidateLetterboxdProfile(userId);
  return normalizeDiaryRow(data) ?? {
    ...payload,
    id: String((data as Record<string, unknown>)?.id ?? Date.now()),
    subtitle: payload.subtitle ?? undefined,
    cover_url: payload.cover_url ?? undefined,
  };
}

export async function deleteDiaryEntry(userId: string, entryId: string): Promise<void> {
  const { error } = await supabase.from('media_diary').delete().eq('id', entryId).eq('user_id', userId);
  if (error) {
    throw new Error(error.message || 'Failed to delete diary entry');
  }
  invalidateLetterboxdProfile(userId);
}

export async function createUserList(
  userId: string,
  input: CreateUserListInput,
): Promise<UserList> {
  const title = input.title.trim().slice(0, 90);
  if (!title) throw new Error('List title is required');
  const slug = slugifyListTitle(title);

  const { data, error } = await supabase
    .from('user_lists')
    .insert({
      user_id: userId,
      slug,
      title,
      description: input.description?.trim().slice(0, 400) || null,
      is_ranked: Boolean(input.isRanked),
      is_public: input.isPublic !== false,
    })
    .select('id, user_id, slug, title, description, is_ranked, is_public, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to create list');
  }
  invalidateLetterboxdProfile(userId);
  return (
    normalizeListRow(data) ?? {
      id: String((data as Record<string, unknown>)?.id ?? ''),
      user_id: userId,
      slug,
      title,
      description: input.description?.trim() || null,
      is_ranked: Boolean(input.isRanked),
      is_public: input.isPublic !== false,
      items_count: 0,
      cover_posters: [],
    }
  );
}

export async function deleteUserList(userId: string, listId: string): Promise<void> {
  const { error } = await supabase.from('user_lists').delete().eq('id', listId).eq('user_id', userId);
  if (error) {
    throw new Error(error.message || 'Failed to delete list');
  }
  listItemsCache.delete(listId);
  invalidateLetterboxdProfile(userId);
}

export async function addItemToList(
  userId: string,
  listId: string,
  item: AddListItemInput,
): Promise<void> {
  const existing = await fetchUserListItems(listId).catch(() => []);
  const already = existing.some(
    (it) => it.category === item.category && it.item_id === String(item.itemId),
  );
  if (already) return;

  const nextPos = existing.length + 1;
  const { error } = await supabase.from('user_list_items').insert({
    list_id: listId,
    category: item.category,
    item_id: String(item.itemId),
    title: item.title.trim().slice(0, 180),
    subtitle: item.subtitle?.trim().slice(0, 140) || null,
    cover_url: item.coverUrl || null,
    position: nextPos,
    note: item.note?.trim().slice(0, 300) || null,
    metadata: item.metadata ?? {},
  });

  if (error) {
    throw new Error(error.message || 'Failed to add item to list');
  }
  listItemsCache.delete(listId);
  invalidateLetterboxdProfile(userId);
}

export async function removeItemFromList(
  userId: string,
  listId: string,
  category: ProfileDeepLinkCategory,
  itemId: string,
): Promise<void> {
  const { error } = await supabase
    .from('user_list_items')
    .delete()
    .eq('list_id', listId)
    .eq('category', category)
    .eq('item_id', String(itemId));

  if (error) {
    throw new Error(error.message || 'Failed to remove item from list');
  }
  listItemsCache.delete(listId);
  invalidateLetterboxdProfile(userId);
}

export function useLetterboxdProfile(userId: string | null | undefined) {
  const [data, setData] = useState<LetterboxdExtrasBundle | null>(() => {
    if (!userId) return null;
    return extrasCache.get(userId)?.data ?? null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (!userId) return false;
    return !extrasCache.has(userId);
  });

  const refresh = useCallback(
    async (force = false) => {
      if (!userId) {
        setData(null);
        setLoading(false);
        return;
      }
      if (!extrasCache.has(userId)) setLoading(true);
      const bundle = await loadLetterboxdExtras(userId, force);
      setData(bundle);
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
    const cached = extrasCache.get(userId);
    if (cached && Date.now() - cached.fetchedAt < TTL_MS) {
      setData(cached.data);
      setLoading(false);
    } else {
      setLoading(!cached);
      void loadLetterboxdExtras(userId, false).then((bundle) => {
        if (active) {
          setData(bundle);
          setLoading(false);
        }
      });
    }

    const onUpdate = (changedUserId: string) => {
      if (changedUserId !== userId || !active) return;
      void loadLetterboxdExtras(userId, false).then((bundle) => {
        if (active) setData(bundle);
      });
    };
    listeners.add(onUpdate);
    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, [userId]);

  return {
    data,
    loading,
    refresh,
  };
}
