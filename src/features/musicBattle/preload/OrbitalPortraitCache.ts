const CACHE_STORAGE_KEY = 'nl_mb_orbital_portrait_cache_v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_RETAINED_BITMAPS = 96;
const MAX_PERSISTED_ENTRIES = 160;

interface CachedPortraitRecord {
  url: string;
  verifiedAt: number;
}

const verifiedEntries = new Map<string, CachedPortraitRecord>();
const decodedUrls = new Set<string>();
const retainedBitmaps = new Map<string, HTMLImageElement>();
const inFlightVerifications = new Map<string, Promise<boolean>>();

let storageHydrated = false;

function normalizeArtistCacheKey(artistKey: string): string {
  return artistKey.trim().toLowerCase();
}

function isSafePortraitUrl(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('https://') && trimmed.length <= 1024;
}

function retainDecodedBitmap(url: string, img: HTMLImageElement): void {
  if (retainedBitmaps.has(url)) {
    retainedBitmaps.delete(url);
  } else if (retainedBitmaps.size >= MAX_RETAINED_BITMAPS) {
    const oldestKey = retainedBitmaps.keys().next().value;
    if (typeof oldestKey === 'string') {
      retainedBitmaps.delete(oldestKey);
    }
  }
  retainedBitmaps.set(url, img);
  decodedUrls.add(url);
}

function hydrateFromStorage(): void {
  if (storageHydrated) return;
  storageHydrated = true;
  if (typeof window === 'undefined') return;

  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return;

    const now = Date.now();
    for (const [rawKey, rawVal] of Object.entries(parsed)) {
      const key = normalizeArtistCacheKey(rawKey);
      if (!key || !rawVal || typeof rawVal !== 'object') continue;
      const rec = rawVal as Partial<CachedPortraitRecord>;
      if (
        typeof rec.url === 'string' &&
        isSafePortraitUrl(rec.url) &&
        typeof rec.verifiedAt === 'number' &&
        Number.isFinite(rec.verifiedAt) &&
        now - rec.verifiedAt < CACHE_TTL_MS
      ) {
        verifiedEntries.set(key, {
          url: rec.url.trim(),
          verifiedAt: rec.verifiedAt,
        });
      }
    }
  } catch {
    // Ignore storage access errors in private browsing or restricted sandboxes
  }
}

function persistToStorage(): void {
  if (typeof window === 'undefined') return;

  try {
    const now = Date.now();
    const freshEntries = Array.from(verifiedEntries.entries())
      .filter(([, rec]) => now - rec.verifiedAt < CACHE_TTL_MS)
      .sort((a, b) => b[1].verifiedAt - a[1].verifiedAt)
      .slice(0, MAX_PERSISTED_ENTRIES);

    const payload: Record<string, CachedPortraitRecord> = {};
    for (const [key, rec] of freshEntries) {
      payload[key] = rec;
    }
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function readCachedPortraits(): Record<string, string> {
  hydrateFromStorage();
  const now = Date.now();
  const out: Record<string, string> = {};

  for (const [key, rec] of verifiedEntries.entries()) {
    if (now - rec.verifiedAt >= CACHE_TTL_MS) {
      verifiedEntries.delete(key);
      continue;
    }
    out[key] = rec.url;
  }

  return out;
}

export function saveCachedPortrait(artistKey: string, url: string): void {
  hydrateFromStorage();
  const key = normalizeArtistCacheKey(artistKey);
  const trimmedUrl = url.trim();
  if (!key || !isSafePortraitUrl(trimmedUrl)) return;

  verifiedEntries.set(key, {
    url: trimmedUrl,
    verifiedAt: Date.now(),
  });
  persistToStorage();
}

export function preloadAndVerifyPortraitCached(
  artistKey: string,
  url: string,
): Promise<boolean> {
  const key = normalizeArtistCacheKey(artistKey);
  const trimmedUrl = url.trim();
  if (!key || !isSafePortraitUrl(trimmedUrl)) {
    return Promise.resolve(false);
  }

  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }

  if (decodedUrls.has(trimmedUrl)) {
    saveCachedPortrait(key, trimmedUrl);
    return Promise.resolve(true);
  }

  const existingPromise = inFlightVerifications.get(trimmedUrl);
  if (existingPromise) {
    return existingPromise.then((ok) => {
      if (ok) {
        saveCachedPortrait(key, trimmedUrl);
      }
      return ok;
    });
  }

  const verifyPromise = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      inFlightVerifications.delete(trimmedUrl);
      if (ok) {
        retainDecodedBitmap(trimmedUrl, img);
        saveCachedPortrait(key, trimmedUrl);
      }
      resolve(ok);
    };

    img.onload = () => {
      if (img.naturalWidth === 0) {
        finish(false);
        return;
      }
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(img.naturalWidth > 0));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = trimmedUrl;
  });

  inFlightVerifications.set(trimmedUrl, verifyPromise);
  return verifyPromise;
}

export function resetOrbitalPortraitCacheForTests(): void {
  verifiedEntries.clear();
  decodedUrls.clear();
  retainedBitmaps.clear();
  inFlightVerifications.clear();
  storageHydrated = false;
}
