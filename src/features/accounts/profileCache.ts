import { supabase } from '../../config/supabase';

type Entry = { data: any; ts: number };
const TTL = 60_000;
const mem = new Map<string, Entry>();
const KEY = (id: string) => `nl_pp_${id}`;

export interface NormalizedPublicProfile {
  profile: any | null;
  songs: Array<{ song_id: string }>;
  movies: Array<{ tmdb_id: number; media_type: string; title: string; poster_path: string }>;
}

/** يحصّن الواجهة ضد اختلاف أسماء الحقول في رد get_public_profile. */
function normalizePublicProfile(raw: any): NormalizedPublicProfile {
  if (!raw || typeof raw !== 'object') return { profile: null, songs: [], movies: [] };
  const profile = raw.profile ?? raw.user ?? raw;
  const rawSongs =
    raw.songs ?? raw.featured_songs ?? raw.featuredSongs ?? raw.featured ?? raw.top_songs ?? [];
  const songs = (Array.isArray(rawSongs) ? rawSongs : [])
    .map((s: any) =>
      typeof s === 'string'
        ? { song_id: s }
        : { song_id: String(s?.song_id ?? s?.id ?? s?.songId ?? '') },
    )
    .filter((s) => s.song_id);
  const rawMovies = raw.movies ?? raw.favorite_movies ?? raw.featured_movies ?? [];
  const movies = (Array.isArray(rawMovies) ? rawMovies : []).map((m: any) => ({
    tmdb_id: Number(m?.tmdb_id ?? m?.id ?? 0),
    media_type: String(m?.media_type ?? 'movie'),
    title: String(m?.title ?? ''),
    poster_path: String(m?.poster_path ?? ''),
  }));
  return { profile, songs, movies };
}

function readSession(id: string): Entry | null {
  try {
    const r = sessionStorage.getItem(KEY(id));
    return r ? (JSON.parse(r) as Entry) : null;
  } catch {
    return null;
  }
}

function writeSession(id: string, e: Entry) {
  try {
    sessionStorage.setItem(KEY(id), JSON.stringify(e));
  } catch {}
}

export function getCachedProfile(id: string): any | null {
  const e = mem.get(id) ?? readSession(id);
  if (e) {
    mem.set(id, e);
    return e.data;
  }
  return null;
}

export async function fetchPublicProfile(id: string, opts?: { force?: boolean }): Promise<any> {
  const cached = mem.get(id) ?? readSession(id);
  const fresh = cached && Date.now() - cached.ts < TTL;
  if (cached && fresh && !opts?.force) {
    return cached.data;
  }

  // SWR: لو عندنا قديم، أرجعه فوراً وحدّث بالخلفية
  const revalidate = (async () => {
    const { data, error } = await supabase.rpc('get_public_profile', { target: id });
    if (error) throw error;
    const normalized = normalizePublicProfile(data);
    const needsProfileHydration =
      normalized.profile &&
      (!normalized.profile.cover_url ||
        !normalized.profile.cover_playlist ||
        normalized.profile.theme_song_meta === undefined ||
        normalized.profile.theme_song_id === undefined ||
        (!normalized.profile.theme_song_meta && Boolean(normalized.profile.theme_song_id)));

    if (needsProfileHydration) {
      try {
        const { data: extraRow } = await supabase
          .from('profiles')
          .select(
            'cover_url, cover_playlist, theme_song_id, theme_song_meta, theme_song_autoplay, theme_song_start, theme_song_end',
          )
          .eq('id', id)
          .maybeSingle();
        if (extraRow) {
          normalized.profile = {
            ...normalized.profile,
            ...(normalized.profile.cover_url ? {} : { cover_url: extraRow.cover_url ?? null }),
            ...(normalized.profile.cover_playlist
              ? {}
              : { cover_playlist: extraRow.cover_playlist ?? null }),
            ...(normalized.profile.theme_song_id !== undefined && normalized.profile.theme_song_id !== null
              ? {}
              : { theme_song_id: extraRow.theme_song_id ?? null }),
            ...(normalized.profile.theme_song_meta
              ? {}
              : { theme_song_meta: extraRow.theme_song_meta ?? null }),
            ...(normalized.profile.theme_song_autoplay !== undefined
              ? {}
              : { theme_song_autoplay: extraRow.theme_song_autoplay ?? true }),
            ...(normalized.profile.theme_song_start !== undefined &&
            normalized.profile.theme_song_start !== null
              ? {}
              : { theme_song_start: extraRow.theme_song_start ?? null }),
            ...(normalized.profile.theme_song_end !== undefined &&
            normalized.profile.theme_song_end !== null
              ? {}
              : { theme_song_end: extraRow.theme_song_end ?? null }),
          };
        }
      } catch {
        // Non-fatal fallback
      }
    }
    const e: Entry = { data: normalized, ts: Date.now() };
    mem.set(id, e);
    writeSession(id, e);
    return normalized;
  })();

  if (cached && !opts?.force) {
    revalidate.catch(() => {});
    return cached.data;
  }
  return revalidate;
}

export function invalidateProfile(id: string) {
  mem.delete(id);
  try {
    sessionStorage.removeItem(KEY(id));
  } catch {}
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugToIdCache = new Map<string, string>();

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export async function resolveProfileIdentifier(identifier: string): Promise<string | null> {
  const clean = identifier.trim();
  if (!clean) return null;
  if (isUuid(clean)) return clean;

  const cacheKey = clean.toLowerCase();
  const cached = slugToIdCache.get(cacheKey);
  if (cached) return cached;

  try {
    const { data, error } = await supabase.rpc('resolve_profile_identifier', {
      p_identifier: clean,
    });
    if (!error && data) {
      let resolved: string | null = null;
      if (typeof data === 'string' && isUuid(data)) {
        resolved = data;
      } else if (Array.isArray(data) && data.length > 0) {
        const first = data[0];
        const candidate = typeof first === 'string' ? first : first?.id ?? first?.user_id;
        if (typeof candidate === 'string' && isUuid(candidate)) resolved = candidate;
      } else if (typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        const candidate = obj.id ?? obj.user_id ?? obj.profile_id;
        if (typeof candidate === 'string' && isUuid(candidate)) resolved = candidate;
      }
      if (resolved) {
        slugToIdCache.set(cacheKey, resolved);
        return resolved;
      }
    }
  } catch {
    // Fall through to direct slug lookup
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id')
      .eq('username_slug', clean)
      .maybeSingle();
    if (!error && data?.id && isUuid(String(data.id))) {
      const resolved = String(data.id);
      slugToIdCache.set(cacheKey, resolved);
      return resolved;
    }
  } catch {
    // ignore lookup error
  }

  return null;
}
