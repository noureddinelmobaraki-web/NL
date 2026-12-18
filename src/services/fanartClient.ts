/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Fanart.tv Transparent HD ClearLogo & Backdrop Client.
 * Routes strictly through Worker `GET /meta/fanart` with session memory caching
 * and graceful null fallback when `FANART_API_KEY` is not set.
 */

import { useEffect, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../config/studioWorker';

export type FanartMediaType = 'movie' | 'tv' | 'music';

export interface FanartMetaResult {
  ok: boolean;
  clearLogoUrl: string | null;
  hdBackdropUrl: string | null;
}

const EMPTY_FANART: FanartMetaResult = {
  ok: true,
  clearLogoUrl: null,
  hdBackdropUrl: null,
};

const MAX_FANART_CACHE_SIZE = 250;
const fanartSessionCache = new Map<string, Promise<FanartMetaResult>>();

function sanitizeFanartUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return null;
}

export async function fetchFanartMeta(params: {
  type: FanartMediaType;
  id?: string | number | null;
  artist?: string | null;
}): Promise<FanartMetaResult> {
  const type: FanartMediaType =
    params.type === 'tv' || params.type === 'music' ? params.type : 'movie';
  const cleanId =
    params.id !== undefined && params.id !== null ? String(params.id).trim() : '';
  const cleanArtist =
    typeof params.artist === 'string' ? params.artist.trim().slice(0, 100) : '';

  if (!cleanId && !(type === 'music' && cleanArtist)) {
    return EMPTY_FANART;
  }

  const cacheKey = `${type}:${cleanId || cleanArtist.toLowerCase()}`;
  const existing = fanartSessionCache.get(cacheKey);
  if (existing) {
    // Refresh LRU position on hit
    fanartSessionCache.delete(cacheKey);
    fanartSessionCache.set(cacheKey, existing);
    return existing;
  }

  const task: Promise<FanartMetaResult> = Promise.resolve().then(async (): Promise<FanartMetaResult> => {
    try {
      const url = new URL(`${WORKER_STUDIO_BASE}/meta/fanart`);
      url.searchParams.set('type', type);
      if (cleanId) url.searchParams.set('id', cleanId);
      if (type === 'music' && !cleanId && cleanArtist) {
        url.searchParams.set('artist', cleanArtist);
      }

      const res = await fetch(url.toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500) {
          if (fanartSessionCache.get(cacheKey) === task) {
            fanartSessionCache.delete(cacheKey);
          }
        }
        return EMPTY_FANART;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        clearLogoUrl?: unknown;
        hdBackdropUrl?: unknown;
      };
      return {
        ok: Boolean(json?.ok ?? true),
        clearLogoUrl: sanitizeFanartUrl(json?.clearLogoUrl),
        hdBackdropUrl: sanitizeFanartUrl(json?.hdBackdropUrl),
      };
    } catch {
      if (fanartSessionCache.get(cacheKey) === task) {
        fanartSessionCache.delete(cacheKey);
      }
      return EMPTY_FANART;
    }
  });

  fanartSessionCache.set(cacheKey, task);
  if (fanartSessionCache.size > MAX_FANART_CACHE_SIZE) {
    const oldestKey = fanartSessionCache.keys().next().value;
    if (oldestKey !== undefined) {
      fanartSessionCache.delete(oldestKey);
    }
  }
  return task;
}

export function useFanartClearLogo(params: {
  type: FanartMediaType;
  id?: string | number | null;
  artist?: string | null;
  enabled?: boolean;
}): { clearLogoUrl: string | null; hdBackdropUrl: string | null } {
  const { type, id, artist, enabled = true } = params;
  const [meta, setMeta] = useState<FanartMetaResult>(EMPTY_FANART);

  useEffect(() => {
    if (!enabled) {
      setMeta(EMPTY_FANART);
      return;
    }
    const cleanId = id !== undefined && id !== null ? String(id).trim() : '';
    const cleanArtist = typeof artist === 'string' ? artist.trim() : '';
    if (!cleanId && !(type === 'music' && cleanArtist)) {
      setMeta(EMPTY_FANART);
      return;
    }

    let cancelled = false;
    setMeta(EMPTY_FANART);
    void fetchFanartMeta({ type, id: cleanId || undefined, artist: cleanArtist || undefined }).then(
      (res) => {
        if (!cancelled) setMeta(res);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [type, id, artist, enabled]);

  return {
    clearLogoUrl: meta.clearLogoUrl,
    hdBackdropUrl: meta.hdBackdropUrl,
  };
}

export function clearFanartCache(): void {
  fanartSessionCache.clear();
}
