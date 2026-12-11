const DEFAULT_BATTLE_WORKER_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev';

const ARTIST_WORKER_BASE = String(
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_WORKER_URL) ||
    DEFAULT_BATTLE_WORKER_BASE,
).replace(/\/+$/, '');

export interface BattleArtistProfile {
  artist: string;
  mbid?: string | null;
  bio?: string | null;
  country?: string | null;
  originArea?: string | null;
  activeYears?: string | null;
  tags?: string[];
  backdropUrl?: string | null;
  clearLogoUrl?: string | null;
  thumbUrl?: string | null;
  wikipediaUrl?: string | null;
  formedYear?: number | null;
  generationId?: string | null;
  generationLabel?: string | null;
  style?: string | null;
  mood?: string | null;
  sourceProviders?: string[];
}

interface WorkerArtistProfileResponse extends Partial<BattleArtistProfile> {
  ok?: boolean;
}

interface ArtistProfileCacheEnvelope {
  fetchedAt: number;
  profile: BattleArtistProfile;
}

const ARTIST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ARTIST_L1_ENTRIES = 40;
const ARTIST_SESSION_PREFIX = 'nl_mb_artist_v1:';
const ARTIST_FETCH_TIMEOUT_MS = 4500;

const artistL1Cache = new Map<string, ArtistProfileCacheEnvelope>();
const inFlightArtistRequests = new Map<string, Promise<BattleArtistProfile | null>>();

function makeArtistCacheKey(artistName: string, lang: 'ar' | 'en'): string {
  return `${lang}:${artistName.trim().toLowerCase()}`;
}

function writeArtistL1(key: string, envelope: ArtistProfileCacheEnvelope): void {
  if (artistL1Cache.has(key)) {
    artistL1Cache.delete(key);
  } else if (artistL1Cache.size >= MAX_ARTIST_L1_ENTRIES) {
    const oldest = artistL1Cache.keys().next().value;
    if (oldest !== undefined) {
      artistL1Cache.delete(oldest);
    }
  }
  artistL1Cache.set(key, envelope);
}

function readArtistCacheByKey(key: string): BattleArtistProfile | null {
  const now = Date.now();
  const l1 = artistL1Cache.get(key);
  if (l1 && now - l1.fetchedAt < ARTIST_CACHE_TTL_MS) {
    artistL1Cache.delete(key);
    artistL1Cache.set(key, l1);
    return l1.profile;
  }
  if (l1) {
    artistL1Cache.delete(key);
  }

  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(`${ARTIST_SESSION_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ArtistProfileCacheEnvelope;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !parsed.profile?.artist) {
      return null;
    }
    if (now - parsed.fetchedAt >= ARTIST_CACHE_TTL_MS) {
      sessionStorage.removeItem(`${ARTIST_SESSION_PREFIX}${key}`);
      return null;
    }
    writeArtistL1(key, parsed);
    return parsed.profile;
  } catch {
    return null;
  }
}

function writeArtistCache(key: string, profile: BattleArtistProfile): void {
  const envelope: ArtistProfileCacheEnvelope = {
    fetchedAt: Date.now(),
    profile,
  };
  writeArtistL1(key, envelope);
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${ARTIST_SESSION_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearBattleArtistProfileCache(): void {
  artistL1Cache.clear();
  inFlightArtistRequests.clear();
  if (typeof sessionStorage === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(ARTIST_SESSION_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export function getCachedBattleArtistProfile(
  artistName: string,
  lang: 'ar' | 'en' = 'en',
): BattleArtistProfile | null {
  const clean = artistName.trim();
  if (!clean) return null;
  const primary = readArtistCacheByKey(makeArtistCacheKey(clean, lang));
  if (primary) return primary;
  const alternateLang = lang === 'en' ? 'ar' : 'en';
  return readArtistCacheByKey(makeArtistCacheKey(clean, alternateLang));
}

function sanitizeHttpsUrl(val?: string | null): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.startsWith('https://') ? trimmed : null;
}

function normalizeArtistProfilePayload(
  raw: WorkerArtistProfileResponse,
  fallbackArtist: string,
): BattleArtistProfile {
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 4)
        .map((t) => t.trim())
    : [];

  const formedYear =
    typeof raw.formedYear === 'number' &&
    Number.isFinite(raw.formedYear) &&
    raw.formedYear >= 1900 &&
    raw.formedYear <= 2026
      ? Math.round(raw.formedYear)
      : null;

  const sourceProviders = Array.isArray(raw.sourceProviders)
    ? raw.sourceProviders
        .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        .map((p) => p.trim())
    : [];

  return {
    artist: typeof raw.artist === 'string' && raw.artist.trim() ? raw.artist.trim() : fallbackArtist,
    mbid: typeof raw.mbid === 'string' && raw.mbid.trim() ? raw.mbid.trim() : null,
    bio: typeof raw.bio === 'string' && raw.bio.trim() ? raw.bio.trim() : null,
    country: typeof raw.country === 'string' && raw.country.trim() ? raw.country.trim() : null,
    originArea:
      typeof raw.originArea === 'string' && raw.originArea.trim() ? raw.originArea.trim() : null,
    activeYears:
      typeof raw.activeYears === 'string' && raw.activeYears.trim()
        ? raw.activeYears.trim()
        : null,
    tags,
    backdropUrl: sanitizeHttpsUrl(raw.backdropUrl),
    clearLogoUrl: sanitizeHttpsUrl(raw.clearLogoUrl),
    thumbUrl: sanitizeHttpsUrl(raw.thumbUrl),
    wikipediaUrl: sanitizeHttpsUrl(raw.wikipediaUrl),
    formedYear,
    generationId:
      typeof raw.generationId === 'string' && raw.generationId.trim()
        ? raw.generationId.trim()
        : null,
    generationLabel:
      typeof raw.generationLabel === 'string' && raw.generationLabel.trim()
        ? raw.generationLabel.trim()
        : null,
    style: typeof raw.style === 'string' && raw.style.trim() ? raw.style.trim() : null,
    mood: typeof raw.mood === 'string' && raw.mood.trim() ? raw.mood.trim() : null,
    sourceProviders,
  };
}

export async function fetchBattleArtistProfile(
  artistName: string,
  lang: 'ar' | 'en' = 'en',
  signal?: AbortSignal,
): Promise<BattleArtistProfile | null> {
  const cleanArtist = artistName.trim().slice(0, 100);
  if (!cleanArtist) return null;

  const key = makeArtistCacheKey(cleanArtist, lang);
  const cached = readArtistCacheByKey(key);
  if (cached) return cached;

  const existingInFlight = inFlightArtistRequests.get(key);
  if (existingInFlight) return existingInFlight;

  const requestPromise = (async (): Promise<BattleArtistProfile | null> => {
    const url = `${ARTIST_WORKER_BASE}/battle/artist-profile?artist=${encodeURIComponent(cleanArtist)}&lang=${lang}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ARTIST_FETCH_TIMEOUT_MS);
    const onParentAbort = () => ctrl.abort();

    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        return null;
      }
      signal.addEventListener('abort', onParentAbort, { once: true });
    }

    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) return null;
      const payload = (await res.json()) as WorkerArtistProfileResponse;
      if (!payload || payload.ok !== true) return null;

      const normalized = normalizeArtistProfilePayload(payload, cleanArtist);
      writeArtistCache(key, normalized);
      return normalized;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onParentAbort);
    }
  })().finally(() => {
    inFlightArtistRequests.delete(key);
  });

  inFlightArtistRequests.set(key, requestPromise);
  return requestPromise;
}
