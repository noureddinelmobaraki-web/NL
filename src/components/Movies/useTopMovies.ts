import { useEffect, useState } from 'react';
import { supabase } from '../../config/supabase';

export interface TopMovieRow { tmdb_id: number; media_type: string; title: string | null; }

const TOP_MOVIES_TTL_MS = 10 * 60 * 1000;
const topMoviesCache = new Map<string, { rows: TopMovieRow[]; ts: number }>();
const inFlightTopMovies = new Map<string, Promise<TopMovieRow[]>>();

function readStoredTopMovies(key: string): TopMovieRow[] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`nl_top_movies_v1_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { rows?: TopMovieRow[]; ts?: number };
    if (Array.isArray(parsed?.rows) && typeof parsed.ts === 'number' && Date.now() - parsed.ts < TOP_MOVIES_TTL_MS) {
      topMoviesCache.set(key, { rows: parsed.rows, ts: parsed.ts });
      return parsed.rows;
    }
  } catch {
    /* ignore storage errors */
  }
  return null;
}

function getFreshTopMovies(key: string): TopMovieRow[] | null {
  const mem = topMoviesCache.get(key);
  if (mem && Date.now() - mem.ts < TOP_MOVIES_TTL_MS) return mem.rows;
  return readStoredTopMovies(key);
}

function fetchTopMoviesOnce(kind: 'movie' | 'series', limit: number): Promise<TopMovieRow[]> {
  const key = `${kind}_${limit}`;
  const fresh = getFreshTopMovies(key);
  if (fresh) return Promise.resolve(fresh);

  const existing = inFlightTopMovies.get(key);
  if (existing) return existing;

  const task = Promise.resolve(
    supabase
      .from('top_items')
      .select('item_id, media_type, title, rank')
      .eq('item_type', kind)
      .order('rank', { ascending: true })
      .limit(limit),
  )
    .then(({ data, error }) => {
      if (error || !data) return topMoviesCache.get(key)?.rows ?? [];
      const mapped = data.map((r: { item_id: string; media_type: string | null; title: string | null }) => ({
        tmdb_id: Number(r.item_id),
        media_type: r.media_type ?? (kind === 'series' ? 'tv' : 'movie'),
        title: r.title,
      }));
      const ts = Date.now();
      topMoviesCache.set(key, { rows: mapped, ts });
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(`nl_top_movies_v1_${key}`, JSON.stringify({ rows: mapped, ts }));
        }
      } catch {
        /* ignore storage quota errors */
      }
      return mapped;
    })
    .catch(() => topMoviesCache.get(key)?.rows ?? [])
    .finally(() => {
      inFlightTopMovies.delete(key);
    });

  inFlightTopMovies.set(key, task);
  return task;
}

/** kind: 'movie' أو 'series' */
export function useTopMovies(kind: 'movie' | 'series', limit = 20): TopMovieRow[] {
  const key = `${kind}_${limit}`;
  const [rows, setRows] = useState<TopMovieRow[]>(() => getFreshTopMovies(key) ?? []);
  useEffect(() => {
    const fresh = getFreshTopMovies(key);
    if (fresh) {
      setRows(fresh);
      return;
    }
    let alive = true;
    void fetchTopMoviesOnce(kind, limit).then((data) => {
      if (alive) setRows(data);
    });
    return () => { alive = false; };
  }, [key, kind, limit]);
  return rows;
}
