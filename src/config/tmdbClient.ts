import { WORKER_ENDPOINT } from '../services/videoExtractor';
import { PUBLIC_TMDB_KEY } from './publicKeys';

export const TMDB_DIRECT_BASE = 'https://api.themoviedb.org/3';
export const USE_WORKER_TMDB =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_USE_WORKER_TMDB === '1') ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_USE_WORKER_META === '1');

export function getClientTmdbKey(): string {
  if (USE_WORKER_TMDB) return '';
  return (
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TMDB_API_KEY) ||
    PUBLIC_TMDB_KEY
  );
}

/**
 * Builds a TMDB v3 URL preferring the Cloudflare Worker `/tmdb/3/*` proxy when enabled.
 * Returns "" if neither Worker proxy nor client key is configured.
 */
export function buildTmdbUrl(
  path: string,
  params: Record<string, string | number> = {},
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (USE_WORKER_TMDB) {
    const u = new URL(`tmdb/3${cleanPath}`, WORKER_ENDPOINT);
    for (const [k, v] of Object.entries(params)) {
      if (k !== 'api_key') u.searchParams.set(k, String(v));
    }
    return u.toString();
  }
  const key = getClientTmdbKey();
  if (!key) return '';
  const u = new URL(`${TMDB_DIRECT_BASE}${cleanPath}`);
  u.searchParams.set('api_key', key);
  for (const [k, v] of Object.entries(params)) {
    if (k !== 'api_key') u.searchParams.set(k, String(v));
  }
  return u.toString();
}
