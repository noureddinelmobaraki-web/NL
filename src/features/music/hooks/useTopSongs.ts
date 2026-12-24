import { useEffect, useState } from 'react';
import { supabase } from '../../../config/supabase';

const TOP_SONGS_TTL_MS = 10 * 60 * 1000;
const topSongsCache = new Map<number, { ids: string[]; ts: number }>();
const inFlightTopSongs = new Map<number, Promise<string[]>>();

function getFreshTopSongs(limit: number): string[] | null {
  const mem = topSongsCache.get(limit);
  if (mem && Date.now() - mem.ts < TOP_SONGS_TTL_MS) return mem.ids;
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`nl_top_songs_v1_${limit}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ids?: string[]; ts?: number };
    if (Array.isArray(parsed?.ids) && typeof parsed.ts === 'number' && Date.now() - parsed.ts < TOP_SONGS_TTL_MS) {
      topSongsCache.set(limit, { ids: parsed.ids, ts: parsed.ts });
      return parsed.ids;
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
}

function fetchTopSongsOnce(limit: number): Promise<string[]> {
  const fresh = getFreshTopSongs(limit);
  if (fresh) return Promise.resolve(fresh);

  const existing = inFlightTopSongs.get(limit);
  if (existing) return existing;

  const task = Promise.resolve(
    supabase
      .from('top_items')
      .select('item_id, rank')
      .eq('item_type', 'song')
      .order('rank', { ascending: true })
      .limit(limit),
  )
    .then(({ data, error }) => {
      if (error || !data) return topSongsCache.get(limit)?.ids ?? [];
      const ids = data.map((r: { item_id: string }) => r.item_id);
      const ts = Date.now();
      topSongsCache.set(limit, { ids, ts });
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(`nl_top_songs_v1_${limit}`, JSON.stringify({ ids, ts }));
        }
      } catch {
        /* ignore storage quota errors */
      }
      return ids;
    })
    .catch(() => topSongsCache.get(limit)?.ids ?? [])
    .finally(() => {
      inFlightTopSongs.delete(limit);
    });

  inFlightTopSongs.set(limit, task);
  return task;
}

export function useTopSongs(limit = 50): string[] {
  const [ids, setIds] = useState<string[]>(() => getFreshTopSongs(limit) ?? []);
  useEffect(() => {
    const fresh = getFreshTopSongs(limit);
    if (fresh) {
      setIds(fresh);
      return;
    }
    let alive = true;
    void fetchTopSongsOnce(limit).then((nextIds) => {
      if (alive) setIds(nextIds);
    });
    return () => { alive = false; };
  }, [limit]);
  return ids;
}
