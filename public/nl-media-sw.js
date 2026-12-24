/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated immutable R2 CDN Media Service Worker (`nl-hot-media-v1`).
 *
 * STRICT ISOLATION GUARANTEES:
 * - Intercepts ONLY `GET` requests to `https://cdn.nlmedia.dpdns.org/blobs/*`.
 * - NEVER caches API calls, Supabase auth requests, Worker mutations, or HTML documents.
 * - Passes through Range requests (e.g. MP4/WebM byte-range streaming) untouched.
 * - Enforces a strict FIFO cap of 250 cached media entries.
 * - Supports explicit cache eviction via `postMessage({ type: 'EVICT_MEDIA_URL', url })`.
 * - Does NOT interfere with `public/torrent-stream-sw.js`.
 */

const CACHE_NAME = 'nl-hot-media-v1';
const CACHE_PREFIX = 'nl-hot-media-';
const MAX_CACHE_ENTRIES = 250;
const HOT_MEDIA_PREFIX = 'https://cdn.nlmedia.dpdns.org/blobs/';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        );
      } catch {
        // Ignore Cache Storage cleanup errors
      }
      await self.clients.claim();
    })(),
  );
});

async function enforceCacheCap(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_CACHE_ENTRIES) return;
    const overflow = keys.length - MAX_CACHE_ENTRIES;
    for (let i = 0; i < overflow; i += 1) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Ignore quota/cap enforcement errors
  }
}

async function handleHotMediaFetch(request) {
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) {
      return cached;
    }
  } catch {
    cache = null;
  }

  const networkResponse = await fetch(request, {
    mode: 'cors',
    credentials: 'omit',
  });

  if (cache && networkResponse && networkResponse.ok && networkResponse.status === 200) {
    try {
      await cache.put(request, networkResponse.clone());
      await enforceCacheCap(cache);
    } catch {
      // Ignore storage quota errors without breaking the media response
    }
  }

  return networkResponse;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!request || request.method !== 'GET') return;
  if (!request.url || !request.url.startsWith(HOT_MEDIA_PREFIX)) return;
  // Pass byte-range video requests straight through to Cloudflare R2 CDN
  if (request.headers && request.headers.has('range')) return;

  event.respondWith(handleHotMediaFetch(request));
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type !== 'EVICT_MEDIA_URL') return;

  const targetUrl = typeof data.url === 'string' ? data.url.trim() : '';
  if (!targetUrl || !targetUrl.startsWith(HOT_MEDIA_PREFIX)) return;

  const work = caches
    .open(CACHE_NAME)
    .then((cache) => cache.delete(targetUrl, { ignoreVary: true }))
    .catch(() => {});

  if (typeof event.waitUntil === 'function') {
    event.waitUntil(work);
  }
});
