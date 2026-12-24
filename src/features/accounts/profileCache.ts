import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { supabase } from '../../config/supabase';
import type { ProfileBroadcastPatch } from '../../utils/nlBroadcastSync';

type Entry = { data: NormalizedPublicProfile; ts: number };
const TTL = 5 * 60_000;
const mem = new Map<string, Entry>();
const inFlight = new Map<string, Promise<NormalizedPublicProfile>>();
const resolveInFlight = new Map<string, Promise<string | null>>();
const KEY = (id: string) => `nl_pp_${id}`;

export interface NormalizedPublicProfile {
  profile: any | null;
  songs: Array<{ song_id: string }>;
  movies: Array<{ tmdb_id: number; media_type: string; title: string; poster_path: string }>;
}

function isEdgePublicProxyEnabled(): boolean {
  try {
    return (
      String(
        (import.meta as unknown as { env?: Record<string, unknown> })?.env
          ?.VITE_ENABLE_EDGE_PUBLIC_PROXY ?? '',
      )
        .trim()
        .toLowerCase() === 'true'
    );
  } catch {
    return false;
  }
}

function getWorkerBaseUrl(): string {
  return String(WORKER_STUDIO_BASE || 'https://broad-block-7bd7.nordinegb2018.workers.dev').replace(
    /\/+$/,
    '',
  );
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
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
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedProfile(id: string): any | null {
  const e = mem.get(id) ?? readSession(id);
  if (e) {
    mem.set(id, e);
    return e.data;
  }
  return null;
}

async function fetchProfileFromEdgeProxy(
  identifier: string,
): Promise<{ status: 'ok'; data: NormalizedPublicProfile } | { status: 'not_found' } | { status: 'fallback' }> {
  if (!isEdgePublicProxyEnabled()) {
    return { status: 'fallback' };
  }
  try {
    const res = await fetch(
      `${getWorkerBaseUrl()}/api/public/profile/${encodeURIComponent(identifier.trim())}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
    );
    if (res.status === 404) {
      return { status: 'not_found' };
    }
    if (!res.ok) {
      return { status: 'fallback' };
    }
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      profile?: Record<string, unknown> | null;
      songs?: unknown[];
      movies?: unknown[];
    } | null;
    if (!json?.ok || !json.profile) {
      return { status: 'fallback' };
    }
    return {
      status: 'ok',
      data: normalizePublicProfile(json),
    };
  } catch {
    return { status: 'fallback' };
  }
}

async function fetchProfileFromSupabase(id: string): Promise<NormalizedPublicProfile> {
  const { data, error } = await supabase.rpc('get_public_profile', { target: id });
  if (error) throw error;
  const normalized = normalizePublicProfile(data);
  const needsProfileHydration =
    Boolean(normalized.profile) &&
    (normalized.profile.cover_url === undefined ||
      normalized.profile.cover_playlist === undefined ||
      normalized.profile.avatar_thumbhash === undefined ||
      normalized.profile.cover_thumbhash === undefined ||
      normalized.profile.theme_song_meta === undefined ||
      normalized.profile.theme_song_id === undefined);

  if (needsProfileHydration) {
    try {
      let extraRow: Record<string, unknown> | null = null;
      const primaryRes = await supabase
        .from('profiles')
        .select(
          'avatar_thumbhash, cover_url, cover_thumbhash, cover_playlist, theme_song_id, theme_song_meta, theme_song_autoplay, theme_song_start, theme_song_end',
        )
        .eq('id', id)
        .maybeSingle();
      if (!primaryRes.error && primaryRes.data) {
        extraRow = primaryRes.data as Record<string, unknown>;
      } else if (primaryRes.error) {
        const fallbackRes = await supabase
          .from('profiles')
          .select(
            'cover_url, cover_playlist, theme_song_id, theme_song_meta, theme_song_autoplay, theme_song_start, theme_song_end',
          )
          .eq('id', id)
          .maybeSingle();
        if (!fallbackRes.error && fallbackRes.data) {
          extraRow = fallbackRes.data as Record<string, unknown>;
        }
      }
      if (extraRow) {
        normalized.profile = {
          ...normalized.profile,
          ...(normalized.profile.avatar_thumbhash !== undefined ||
          extraRow.avatar_thumbhash === undefined
            ? {}
            : { avatar_thumbhash: extraRow.avatar_thumbhash ?? null }),
          ...(normalized.profile.cover_url !== undefined ? {} : { cover_url: extraRow.cover_url ?? null }),
          ...(normalized.profile.cover_thumbhash !== undefined ||
          extraRow.cover_thumbhash === undefined
            ? {}
            : { cover_thumbhash: extraRow.cover_thumbhash ?? null }),
          ...(normalized.profile.cover_playlist !== undefined
            ? {}
            : { cover_playlist: extraRow.cover_playlist ?? null }),
          ...(normalized.profile.theme_song_id !== undefined
            ? {}
            : { theme_song_id: extraRow.theme_song_id ?? null }),
          ...(normalized.profile.theme_song_meta !== undefined
            ? {}
            : { theme_song_meta: extraRow.theme_song_meta ?? null }),
          ...(normalized.profile.theme_song_autoplay !== undefined
            ? {}
            : { theme_song_autoplay: extraRow.theme_song_autoplay ?? true }),
          ...(normalized.profile.theme_song_start !== undefined
            ? {}
            : { theme_song_start: extraRow.theme_song_start ?? null }),
          ...(normalized.profile.theme_song_end !== undefined
            ? {}
            : { theme_song_end: extraRow.theme_song_end ?? null }),
        };
      }
    } catch {
      // Non-fatal fallback
    }
  }
  return normalized;
}

export async function fetchPublicProfile(
  id: string,
  opts?: { force?: boolean; signal?: AbortSignal },
): Promise<any> {
  if (opts?.signal?.aborted) {
    throw createAbortError();
  }

  const cacheKey = id.trim();
  const cached = mem.get(cacheKey) ?? readSession(cacheKey);
  const fresh = cached && Date.now() - cached.ts < TTL;
  if (cached && fresh && !opts?.force) {
    return cached.data;
  }

  const existingInFlight = !opts?.force ? inFlight.get(cacheKey) : undefined;
  if (existingInFlight) {
    if (cached) return cached.data;
    return raceWithAbort(existingInFlight, opts?.signal);
  }

  // SWR: لو عندنا قديم، أرجعه فوراً وحدّث بالخلفية
  const revalidate = (async (): Promise<NormalizedPublicProfile> => {
    let normalized: NormalizedPublicProfile | null = null;

    if (!opts?.force && isEdgePublicProxyEnabled()) {
      const edgeRes = await fetchProfileFromEdgeProxy(cacheKey);
      if (edgeRes.status === 'ok') {
        normalized = edgeRes.data;
      } else if (edgeRes.status === 'not_found') {
        normalized = { profile: null, songs: [], movies: [] };
      }
    }

    if (!normalized) {
      normalized = await fetchProfileFromSupabase(cacheKey);
    }

    const e: Entry = { data: normalized, ts: Date.now() };
    mem.set(cacheKey, e);
    writeSession(cacheKey, e);
    if (normalized.profile?.id && String(normalized.profile.id) !== cacheKey) {
      const canonicalId = String(normalized.profile.id);
      mem.set(canonicalId, e);
      writeSession(canonicalId, e);
    }
    return normalized;
  })().finally(() => {
    if (inFlight.get(cacheKey) === revalidate) {
      inFlight.delete(cacheKey);
    }
  });

  inFlight.set(cacheKey, revalidate);

  if (cached && !opts?.force) {
    revalidate.catch(() => {});
    return cached.data;
  }
  return raceWithAbort(revalidate, opts?.signal);
}

export function invalidateProfile(id: string) {
  mem.delete(id);
  try {
    sessionStorage.removeItem(KEY(id));
  } catch {
    // ignore storage error
  }
}

export function applyProfilePatchToCache(id: string, patch: ProfileBroadcastPatch): void {
  const cleanId = id.trim();
  if (!cleanId || !patch || typeof patch !== 'object') return;
  const existing = mem.get(cleanId) ?? readSession(cleanId);
  if (!existing || !existing.data || !existing.data.profile) return;
  const updated: Entry = {
    data: {
      ...existing.data,
      profile: {
        ...existing.data.profile,
        ...patch,
      },
    },
    ts: Date.now(),
  };
  mem.set(cleanId, updated);
  writeSession(cleanId, updated);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slugToIdCache = new Map<string, string>();
const missingSlugCache = new Map<string, number>();
const MISSING_SLUG_TTL_MS = 60_000;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export async function resolveProfileIdentifier(
  identifier: string,
  opts?: { signal?: AbortSignal },
): Promise<string | null> {
  if (opts?.signal?.aborted) {
    throw createAbortError();
  }

  const clean = identifier.trim();
  if (!clean) return null;
  if (isUuid(clean)) return clean;

  const cacheKey = clean.toLowerCase();
  const cached = slugToIdCache.get(cacheKey);
  if (cached) return cached;

  const missingTs = missingSlugCache.get(cacheKey);
  if (missingTs && Date.now() - missingTs < MISSING_SLUG_TTL_MS) {
    return null;
  }

  const existing = resolveInFlight.get(cacheKey);
  if (existing) {
    return raceWithAbort(existing, opts?.signal);
  }

  const task = (async (): Promise<string | null> => {
    if (isEdgePublicProxyEnabled()) {
      const edgeRes = await fetchProfileFromEdgeProxy(clean);
      if (edgeRes.status === 'ok' && edgeRes.data.profile?.id && isUuid(String(edgeRes.data.profile.id))) {
        const resolved = String(edgeRes.data.profile.id);
        slugToIdCache.set(cacheKey, resolved);
        const entry: Entry = { data: edgeRes.data, ts: Date.now() };
        mem.set(resolved, entry);
        writeSession(resolved, entry);
        return resolved;
      }
      if (edgeRes.status === 'not_found') {
        missingSlugCache.set(cacheKey, Date.now());
        return null;
      }
    }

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

    missingSlugCache.set(cacheKey, Date.now());
    return null;
  })().finally(() => {
    if (resolveInFlight.get(cacheKey) === task) {
      resolveInFlight.delete(cacheKey);
    }
  });

  resolveInFlight.set(cacheKey, task);
  return raceWithAbort(task, opts?.signal);
}
