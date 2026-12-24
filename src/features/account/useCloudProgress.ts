/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Cross-Device Cloud Progress Sync (`public.user_progress`)
 * - Strictly throttled (>= 45s during active playback, immediate on pause / close / tab hidden).
 * - ZERO Realtime channels.
 * - Single per-session read on sign-in, cached in memory and hydrated into local cinema/audiobook progress stores.
 */

import { useEffect } from 'react';
import { useAuthSessionOptional } from '../../context/AuthContext';
import type { CinemaHubId } from '../cinema/progress/progressStore';

export type CloudProgressCategory =
  | 'movies'
  | 'series'
  | 'anime'
  | 'cartoon'
  | 'noir'
  | 'audiobooks'
  | 'books'
  | 'magazines';

export interface CloudProgressPayload {
  category: CloudProgressCategory;
  item_id: string;
  progress_sec: number;
  duration_sec?: number;
  position_label?: string;
  metadata?: Record<string, unknown>;
}

export interface CloudProgressRecord extends CloudProgressPayload {
  updated_at?: string;
}

const THROTTLE_MS = 90_000;
const MIN_PROGRESS_DELTA_SEC = 5;
const CINEMA_PROGRESS_STORAGE_KEY = 'nl_cinema_progress_v1';
const AUDIOBOOK_PROGRESS_STORAGE_KEY = 'nl_liquid_glass_audiobook_progress_v3';

let activeUserId: string | null = null;
let sessionCache: Map<string, CloudProgressRecord> | null = null;
let sessionCacheUserId: string | null = null;
let inFlightFetch: Promise<CloudProgressRecord[]> | null = null;
const lastWrittenAt = new Map<string, number>();
const lastWrittenSig = new Map<string, { sec: number; label: string }>();

function makeProgressKey(category: string, itemId: string): string {
  return `${category}::${itemId}`;
}

export function setCloudProgressActiveUser(userId: string | null): void {
  if (activeUserId !== userId) {
    activeUserId = userId;
    if (!userId || sessionCacheUserId !== userId) {
      sessionCache = null;
      sessionCacheUserId = null;
      inFlightFetch = null;
      lastWrittenAt.clear();
      lastWrittenSig.clear();
    }
  }
}

/**
 * Throttled cloud progress saver.
 * - Active playback updates are capped to once every 45 seconds per item.
 * - Pass `immediate: true` on pause, modal close, chapter change, or visibilitychange(hidden).
 */
export async function saveCloudProgress(
  payload: CloudProgressPayload,
  options?: { immediate?: boolean; userId?: string | null },
): Promise<void> {
  const uid = options?.userId ?? activeUserId;
  if (!uid) return;

  const itemId = String(payload.item_id || '').trim();
  if (!itemId) return;

  const key = makeProgressKey(payload.category, itemId);
  const now = Date.now();
  const prevAt = lastWrittenAt.get(key) ?? 0;
  const nextSec = Math.max(0, Math.floor(Number(payload.progress_sec) || 0));
  const nextLabel = payload.position_label ?? '';

  const prevSig = lastWrittenSig.get(key);
  if (
    prevSig &&
    prevSig.label === nextLabel &&
    Math.abs(nextSec - prevSig.sec) < MIN_PROGRESS_DELTA_SEC
  ) {
    return;
  }

  if (!options?.immediate && now - prevAt < THROTTLE_MS) {
    return;
  }

  lastWrittenAt.set(key, now);
  lastWrittenSig.set(key, { sec: nextSec, label: nextLabel });

  const row = {
    user_id: uid,
    category: payload.category,
    item_id: itemId,
    progress_sec: nextSec,
    duration_sec: Math.max(0, Math.floor(Number(payload.duration_sec) || 0)),
    position_label: payload.position_label ?? null,
    metadata: payload.metadata ?? {},
    updated_at: new Date(now).toISOString(),
  };

  if (sessionCache && sessionCacheUserId === uid) {
    sessionCache.set(key, {
      category: payload.category,
      item_id: itemId,
      progress_sec: row.progress_sec,
      duration_sec: row.duration_sec,
      position_label: payload.position_label,
      metadata: payload.metadata,
      updated_at: row.updated_at,
    });
  }

  try {
    const { supabase } = await import('../../config/supabase');
    await supabase
      .from('user_progress')
      .upsert(row, { onConflict: 'user_id,category,item_id' });
  } catch {
    // Non-blocking: localStorage retains immediate fallback progress
  }
}

/**
 * Fetches cloud progress ONCE per session for the authenticated user (in-memory cached).
 */
export async function fetchCloudProgress(
  category?: CloudProgressCategory,
  explicitUserId?: string | null,
): Promise<CloudProgressRecord[]> {
  const uid = explicitUserId ?? activeUserId;
  if (!uid) return [];

  if (sessionCache && sessionCacheUserId === uid) {
    const list = Array.from(sessionCache.values());
    return category ? list.filter((r) => r.category === category) : list;
  }

  if (!inFlightFetch) {
    inFlightFetch = import('../../config/supabase')
      .then(({ supabase }) =>
        supabase
          .from('user_progress')
          .select('category, item_id, progress_sec, duration_sec, position_label, metadata, updated_at')
          .eq('user_id', uid)
          .order('updated_at', { ascending: false })
          .limit(60),
      )
      .then(({ data, error }) => {
        const map = new Map<string, CloudProgressRecord>();
        if (!error && Array.isArray(data)) {
          for (const raw of data as CloudProgressRecord[]) {
            if (!raw?.category || !raw?.item_id) continue;
            map.set(makeProgressKey(raw.category, String(raw.item_id)), {
              category: raw.category,
              item_id: String(raw.item_id),
              progress_sec: Number(raw.progress_sec) || 0,
              duration_sec: Number(raw.duration_sec) || 0,
              position_label: raw.position_label ?? undefined,
              metadata:
                raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : undefined,
              updated_at: raw.updated_at,
            });
          }
        }
        sessionCache = map;
        sessionCacheUserId = uid;
        return Array.from(map.values());
      })
      .catch(() => [] as CloudProgressRecord[])
      .finally(() => {
        inFlightFetch = null;
      });
  }

  const all = await inFlightFetch;
  return category ? all.filter((r) => r.category === category) : all;
}

function hydrateLocalStoresFromCloud(records: CloudProgressRecord[]): void {
  if (typeof window === 'undefined' || records.length === 0) return;

  // 1. Hydrate Cinema progressStore localStorage if cloud entry is newer
  try {
    const rawCinema = JSON.parse(
      localStorage.getItem(CINEMA_PROGRESS_STORAGE_KEY) || '{}',
    ) as Record<string, Record<string, unknown>>;
    let cinemaChanged = false;

    for (const rec of records) {
      if (
        rec.category !== 'movies' &&
        rec.category !== 'series' &&
        rec.category !== 'anime' &&
        rec.category !== 'cartoon' &&
        rec.category !== 'noir'
      ) {
        continue;
      }
      const meta = rec.metadata ?? {};
      const hub: CinemaHubId =
        rec.category === 'series' ? 'movies' : (rec.category as CinemaHubId);
      const mediaType: 'movie' | 'tv' =
        meta.mediaType === 'tv' || rec.category === 'series' ? 'tv' : 'movie';
      const numericId = Number(meta.id ?? rec.item_id);
      if (!Number.isFinite(numericId) || numericId <= 0) continue;

      const key = `${hub}_${mediaType}_${numericId}`;
      const cloudTs = rec.updated_at ? Date.parse(rec.updated_at) : Date.now();
      const existing = rawCinema[key];
      const existingTs = Number(existing?.updatedAt ?? 0);

      if (!existing || cloudTs > existingTs) {
        rawCinema[key] = {
          key,
          hub,
          id: numericId,
          mediaType,
          title: String(meta.title ?? 'Untitled'),
          posterPath: typeof meta.posterPath === 'string' ? meta.posterPath : '',
          backdropPath: typeof meta.backdropPath === 'string' ? meta.backdropPath : '',
          season: typeof meta.season === 'number' ? meta.season : undefined,
          episode: typeof meta.episode === 'number' ? meta.episode : undefined,
          time: rec.progress_sec,
          duration: rec.duration_sec || 0,
          updatedAt: Number.isFinite(cloudTs) ? cloudTs : Date.now(),
        };
        cinemaChanged = true;
      }
    }

    if (cinemaChanged) {
      localStorage.setItem(CINEMA_PROGRESS_STORAGE_KEY, JSON.stringify(rawCinema));
      window.dispatchEvent(
        new StorageEvent('storage', { key: CINEMA_PROGRESS_STORAGE_KEY }),
      );
    }
  } catch {
    // ignore storage errors
  }

  // 2. Hydrate Audiobooks listening progress localStorage if cloud entry is newer
  try {
    const rawAudio = JSON.parse(
      localStorage.getItem(AUDIOBOOK_PROGRESS_STORAGE_KEY) || '{}',
    ) as Record<string, Record<string, unknown>>;
    let audioChanged = false;

    for (const rec of records) {
      if (rec.category !== 'audiobooks') continue;
      const meta = rec.metadata ?? {};
      const cloudTs = rec.updated_at ? Date.parse(rec.updated_at) : Date.now();
      const existing = rawAudio[rec.item_id];
      const existingTs = Number(existing?.updatedAt ?? 0);

      if (!existing || cloudTs > existingTs) {
        rawAudio[rec.item_id] = {
          audiobookId: rec.item_id,
          title: String(meta.title ?? rec.item_id),
          author: String(meta.author ?? ''),
          coverUrl: typeof meta.coverUrl === 'string' ? meta.coverUrl : undefined,
          iaId: typeof meta.iaId === 'string' ? meta.iaId : undefined,
          chapterIndex: typeof meta.chapterIndex === 'number' ? meta.chapterIndex : 0,
          currentTime: rec.progress_sec,
          duration: rec.duration_sec || 0,
          updatedAt: Number.isFinite(cloudTs) ? cloudTs : Date.now(),
        };
        audioChanged = true;
      }
    }

    if (audioChanged) {
      localStorage.setItem(AUDIOBOOK_PROGRESS_STORAGE_KEY, JSON.stringify(rawAudio));
    }
  } catch {
    // ignore storage errors
  }
}

export function useCloudProgressHydrator(): void {
  const auth = useAuthSessionOptional();
  const userId = auth?.user?.id ?? null;

  useEffect(() => {
    setCloudProgressActiveUser(userId);
    if (!userId) return;

    let cancelled = false;
    void fetchCloudProgress(undefined, userId).then((records) => {
      if (!cancelled && records.length > 0) {
        hydrateLocalStoresFromCloud(records);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userId]);
}
