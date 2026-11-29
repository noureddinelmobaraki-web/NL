/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Poet Portrait Admin Overrides Service
 * - Stores ONLY image URL strings in Supabase (`poet_portrait_overrides`), 0 bytes of blobs.
 * - Fetches all rows ONCE per session (30-minute in-memory TTL, zero Realtime subscriptions).
 * - Fails gracefully to an empty map if the table has not been migrated yet.
 */

import { supabase } from '../../../config/supabase';

const OVERRIDES_TTL_MS = 30 * 60 * 1000;

interface OverrideCacheState {
  map: Map<string, string>;
  expiresAt: number;
  loaded: boolean;
}

const cacheState: OverrideCacheState = {
  map: new Map<string, string>(),
  expiresAt: 0,
  loaded: false,
};

let inFlightLoad: Promise<Map<string, string>> | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribePoetPortraitOverrides(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeOverrideUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Fetches all admin poet portrait overrides once per 30-minute window.
 * Never throws if the table does not exist yet or Supabase is unreachable.
 */
export async function loadPoetPortraitOverrides(force = false): Promise<Map<string, string>> {
  if (!force && cacheState.loaded && Date.now() < cacheState.expiresAt) {
    return cacheState.map;
  }
  if (!force && inFlightLoad) {
    return inFlightLoad;
  }

  inFlightLoad = (async () => {
    try {
      const { data, error } = await supabase
        .from('poet_portrait_overrides')
        .select('poet_id, portrait_url');

      if (!error && Array.isArray(data)) {
        const nextMap = new Map<string, string>();
        for (const row of data) {
          const id = typeof row?.poet_id === 'string' ? row.poet_id.trim() : '';
          const url =
            typeof row?.portrait_url === 'string' ? normalizeOverrideUrl(row.portrait_url) : null;
          if (id && url) {
            nextMap.set(id, url);
          }
        }
        cacheState.map = nextMap;
      }
    } catch {
      // Graceful empty-map fallback if table is not migrated or offline
    } finally {
      cacheState.loaded = true;
      cacheState.expiresAt = Date.now() + OVERRIDES_TTL_MS;
      inFlightLoad = null;
      notifyListeners();
    }
    return cacheState.map;
  })();

  return inFlightLoad;
}

/**
 * Synchronous read of a poet's admin portrait override from the session cache.
 */
export function getPoetPortraitOverride(poetId: string | undefined | null): string | null {
  if (!poetId) return null;
  const key = poetId.trim();
  if (!key) return null;
  return cacheState.map.get(key) ?? null;
}

/**
 * Admin-only: saves or updates a custom portrait URL override for a poet.
 */
export async function upsertPoetPortraitOverride(
  poetId: string,
  poetName: string,
  portraitUrl: string,
  updatedBy?: string | null,
): Promise<string> {
  const cleanId = poetId.trim();
  const cleanName = poetName.trim() || cleanId;
  const cleanUrl = normalizeOverrideUrl(portraitUrl);
  if (!cleanId) throw new Error('معرّف الشاعر غير صالح.');
  if (!cleanUrl) throw new Error('يرجى إدخال رابط صورة صالح يبدأ بـ https://');

  const { error } = await supabase.from('poet_portrait_overrides').upsert(
    {
      poet_id: cleanId,
      poet_name: cleanName,
      portrait_url: cleanUrl,
      updated_by: updatedBy ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'poet_id' },
  );

  if (error) {
    throw new Error(error.message || 'تعذر حفظ رابط الصورة.');
  }

  cacheState.map.set(cleanId, cleanUrl);
  cacheState.loaded = true;
  cacheState.expiresAt = Date.now() + OVERRIDES_TTL_MS;
  notifyListeners();
  return cleanUrl;
}

/**
 * Admin-only: deletes a poet's custom portrait override so automatic resolution resumes.
 */
export async function deletePoetPortraitOverride(poetId: string): Promise<void> {
  const cleanId = poetId.trim();
  if (!cleanId) return;

  const { error } = await supabase
    .from('poet_portrait_overrides')
    .delete()
    .eq('poet_id', cleanId);

  if (error) {
    throw new Error(error.message || 'تعذر إزالة التخصيص.');
  }

  cacheState.map.delete(cleanId);
  notifyListeners();
}
