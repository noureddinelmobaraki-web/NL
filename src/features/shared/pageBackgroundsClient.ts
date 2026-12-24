/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal Client & Hook for Admin-Configured Per-Page Skin Backgrounds.
 * - Hydrates instantaneously from in-memory + localStorage cache (zero-flicker paint).
 * - Syncs with Cloudflare Worker `/api/site-backgrounds` backed by Hugging Face Dataset.
 * - Admin upload & save helpers support `.webp`, `.png`, `.jpg`, `.avif`, `.webm`, `.mp4` (max 15 MB).
 */

import { useEffect, useState } from 'react';
import { isAdmin } from '../../config/admin';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { fetchPublicBootstrap } from '../../core/bootstrapClient';
import {
  canUploadFileDirectToR2,
  isR2DirectUploadEnabled,
  isR2MediaUrl,
  purgeEdgeCacheTags,
  releaseR2Media,
  uploadMediaDirectToR2,
} from '../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  evictMediaUrlFromSw,
  evictMediaUrlsFromSw,
  subscribeNlEvents,
} from '../../utils/nlBroadcastSync';
import { CRAFT_SUITE_APPS } from '../craftSuite/craftSuiteRegistry';

export type PageBackgroundMediaType = 'image' | 'video';

export interface PageBackgroundEntry {
  url: string;
  mediaType: PageBackgroundMediaType;
  veilOpacity: number;
  updatedAt: string;
  thumbhash?: string;
}

export type PageBackgroundsRegistry = Record<string, PageBackgroundEntry>;

export interface SiteBackgroundPageOption {
  id: string;
  label: string;
  route: string;
  skinLabel: string;
}

export const SITE_BACKGROUND_PAGES: readonly SiteBackgroundPageOption[] = [
  {
    id: 'welcome-wheel',
    label: 'Welcome World Wheel',
    route: '/',
    skinLabel: 'Obsidian Stage — Welcome Wheel',
  },
  {
    id: 'ai-images',
    label: 'AI Images Studio',
    route: '/ai-images/',
    skinLabel: 'Crystal Light — Prism Glass',
  },
  {
    id: 'photo-lab',
    label: 'PhotoLab Studio',
    route: '/photo-lab/',
    skinLabel: 'Minimalism & Swiss Style',
  },
  {
    id: 'chat',
    label: 'AI Chat Studio',
    route: '/chat/',
    skinLabel: 'Tactical Editorial Neo-Brutalism',
  },
  {
    id: 'art',
    label: 'NL Art Hub',
    route: '/art/',
    skinLabel: 'Gallery Zine Neo-Brutalism',
  },
  {
    id: 'magazines',
    label: 'Magazines Archive',
    route: '/magazines/',
    skinLabel: 'Minimal-Retro Hybrid',
  },
  {
    id: 'ai-music',
    label: 'AI Music Studio',
    route: '/ai-music/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'ai-video',
    label: 'AI Video Studio',
    route: '/ai-video/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'voice-cloning',
    label: 'Voice Cloning Studio',
    route: '/voice-cloning/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'vocal-remover',
    label: 'AI Vocal Remover & Stem Lab',
    route: '/vocal-remover/',
    skinLabel: 'Retro Windows 95 — Audio Studio',
  },
  {
    id: 'ai-style-lab',
    label: 'AI Style Lab',
    route: '/ai-style-lab/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'converter',
    label: 'Universal Converter',
    route: '/converter/',
    skinLabel: 'Cassette Futurism (Retro)',
  },
  {
    id: 'sub',
    label: 'Subtitles & Alignment Studio',
    route: '/sub/',
    skinLabel: 'Synthwave 80s — Neon Horizon',
  },
  {
    id: 'poetry',
    label: 'Poetry Archive',
    route: '/poetry/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'music-battle',
    label: 'NL Music Battle',
    route: '/music-battle/',
    skinLabel: 'Y2K Chrome — Signal Mesh',
  },
  {
    id: 'anime',
    label: 'Anime Studio',
    route: '/anime/',
    skinLabel: 'Bossa Nova Lounge — Copacabana Editorial',
  },
  {
    id: 'movies',
    label: 'Cinema Hub',
    route: '/movies/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'music',
    label: 'NL Music',
    route: '/music/',
    skinLabel: 'Future Page Skin',
  },
  {
    id: 'room',
    label: 'NL Room',
    route: '/room/',
    skinLabel: 'Future Page Skin',
  },
  ...CRAFT_SUITE_APPS.map((app) => ({
    id: app.slug,
    label: `${app.label} (${app.craftSlug})`,
    route: `${app.route}/`,
    skinLabel: 'Obsidian Studio — Craft WASM',
  })),
] as const;

export const SITE_BACKGROUNDS_STORAGE_KEY = 'nl_site_backgrounds_registry_v1';
export const SITE_BACKGROUNDS_UPDATED_EVENT = 'nl:site-backgrounds-updated';
export const SITE_BACKGROUND_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const SITE_BACKGROUND_ALLOWED_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/avif',
  'video/webm',
  'video/mp4',
]);

const SAFE_PAGE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,40}$/;
const SITE_BG_FRESH_TTL_MS = 10 * 60 * 1000; // 10-minute fresh TTL
const SITE_BG_STALE_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour stale-while-revalidate window

interface CachedBackgroundsEnvelope {
  data: PageBackgroundsRegistry;
  cachedAt: number;
}

interface SharedInFlightState {
  promise: Promise<PageBackgroundsRegistry>;
  controller: AbortController;
  activeCallers: number;
}

let memoryRegistry: PageBackgroundsRegistry | null = null;
let memoryCachedAt = 0;
let sharedInFlight: SharedInFlightState | null = null;

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError');
}

export function clampVeilOpacity(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0.42;
  return Math.round(Math.min(0.85, Math.max(0.15, num)) * 100) / 100;
}

export function detectMediaTypeFromUrl(url: string): PageBackgroundMediaType {
  if (/\.(webm|mp4|mov|m4v|ogv)(?:[?#]|$)/i.test(url.trim())) {
    return 'video';
  }
  return 'image';
}

const SAFE_MEDIA_FILENAME_RE = /^[a-z0-9][a-z0-9_-]{1,72}\.(webp|png|jpg|jpeg|avif|webm|mp4)$/;

export function sanitizePageBackgroundUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1500) return '';
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return '';

  if (trimmed.startsWith('/api/site-backgrounds/media/')) {
    const filename = trimmed.slice('/api/site-backgrounds/media/'.length);
    return SAFE_MEDIA_FILENAME_RE.test(filename) ? `${WORKER_STUDIO_BASE}${trimmed}` : '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizePageBackgroundsRegistry(raw: unknown): PageBackgroundsRegistry {
  const out: PageBackgroundsRegistry = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    const pageId = key.trim().toLowerCase();
    if (!SAFE_PAGE_ID_RE.test(pageId)) continue;
    const item = source[key];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const url = sanitizePageBackgroundUrl(rec.url);
    if (!url) continue;
    const mediaType: PageBackgroundMediaType =
      rec.mediaType === 'video' || rec.mediaType === 'image'
        ? rec.mediaType
        : detectMediaTypeFromUrl(url);
    out[pageId] = {
      url,
      mediaType,
      veilOpacity: clampVeilOpacity(rec.veilOpacity),
      updatedAt:
        typeof rec.updatedAt === 'string' && rec.updatedAt.trim()
          ? rec.updatedAt.trim()
          : new Date().toISOString(),
      ...(typeof rec.thumbhash === 'string' && rec.thumbhash.trim()
        ? { thumbhash: rec.thumbhash.trim() }
        : {}),
    };
  }
  return out;
}

function readStoredEnvelope(): CachedBackgroundsEnvelope | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SITE_BACKGROUNDS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const record = parsed as Record<string, unknown>;
    if (
      'data' in record &&
      typeof record.cachedAt === 'number' &&
      Number.isFinite(record.cachedAt)
    ) {
      const age = Date.now() - record.cachedAt;
      if (age > SITE_BG_STALE_TTL_MS) {
        return null;
      }
      return {
        data: sanitizePageBackgroundsRegistry(record.data),
        cachedAt: record.cachedAt,
      };
    }

    // Legacy raw registry format without TTL envelope: hydrate immediately & treat as stale
    return {
      data: sanitizePageBackgroundsRegistry(record),
      cachedAt: 0,
    };
  } catch {
    return null;
  }
}

export function loadCachedSiteBackgrounds(): PageBackgroundsRegistry {
  if (memoryRegistry) {
    if (memoryCachedAt === 0 || Date.now() - memoryCachedAt <= SITE_BG_STALE_TTL_MS) {
      return memoryRegistry;
    }
  }
  const stored = readStoredEnvelope();
  if (stored) {
    memoryRegistry = stored.data;
    memoryCachedAt = stored.cachedAt;
    return stored.data;
  }
  return {};
}

export function clearSiteBackgroundsCache(): void {
  memoryRegistry = null;
  memoryCachedAt = 0;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SITE_BACKGROUNDS_STORAGE_KEY);
    }
  } catch {
    /* ignore storage errors */
  }
}

function persistSiteBackgroundsCache(registry: PageBackgroundsRegistry): void {
  const sanitized = sanitizePageBackgroundsRegistry(registry);
  const now = Date.now();
  memoryRegistry = sanitized;
  memoryCachedAt = now;
  try {
    if (typeof localStorage !== 'undefined') {
      const envelope: CachedBackgroundsEnvelope = {
        data: sanitized,
        cachedAt: now,
      };
      localStorage.setItem(SITE_BACKGROUNDS_STORAGE_KEY, JSON.stringify(envelope));
    }
  } catch {
    /* ignore storage quota errors */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PageBackgroundsRegistry>(SITE_BACKGROUNDS_UPDATED_EVENT, {
        detail: sanitized,
      }),
    );
  }
}

async function fetchSiteBackgroundsNetwork(
  fresh: boolean,
  signal: AbortSignal,
): Promise<PageBackgroundsRegistry> {
  if (!fresh) {
    const bootstrap = await fetchPublicBootstrap({ signal });
    if (signal.aborted) {
      throw createAbortError();
    }
    if (bootstrap?.backgrounds && typeof bootstrap.backgrounds === 'object') {
      const next = sanitizePageBackgroundsRegistry(bootstrap.backgrounds);
      persistSiteBackgroundsCache(next);
      return next;
    }
  }

  try {
    const qs = fresh ? '?fresh=1' : '';
    const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds${qs}`, {
      method: 'GET',
      cache: fresh ? 'no-store' : 'default',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) {
      return loadCachedSiteBackgrounds();
    }
    const data = (await res.json()) as { ok?: boolean; pages?: unknown };
    const next = sanitizePageBackgroundsRegistry(data?.pages ?? {});
    persistSiteBackgroundsCache(next);
    return next;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return loadCachedSiteBackgrounds();
  }
}

function startOrJoinSharedBackgroundsFetch(signal?: AbortSignal): Promise<PageBackgroundsRegistry> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  if (!sharedInFlight) {
    const controller = new AbortController();
    const state: SharedInFlightState = {
      controller,
      activeCallers: 0,
      promise: Promise.resolve({}),
    };
    state.promise = fetchSiteBackgroundsNetwork(false, controller.signal).finally(() => {
      if (sharedInFlight === state) {
        sharedInFlight = null;
      }
    });
    sharedInFlight = state;
  }

  const flight = sharedInFlight;
  flight.activeCallers += 1;

  let released = false;
  const releaseCaller = (fromAbort: boolean) => {
    if (released) return;
    released = true;
    flight.activeCallers = Math.max(0, flight.activeCallers - 1);
    if (fromAbort && flight.activeCallers === 0) {
      // Only abort underlying network request if ZERO active callers remain
      flight.controller.abort();
      if (sharedInFlight === flight) {
        sharedInFlight = null;
      }
    }
  };

  if (!signal) {
    return flight.promise.finally(() => releaseCaller(false));
  }

  return new Promise<PageBackgroundsRegistry>((resolve, reject) => {
    const onAbort = () => {
      releaseCaller(true);
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    flight.promise.then(
      (res) => {
        signal.removeEventListener('abort', onAbort);
        releaseCaller(false);
        resolve(res);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        releaseCaller(false);
        reject(err);
      },
    );
  });
}

export async function fetchSiteBackgrounds(
  options: { fresh?: boolean; signal?: AbortSignal } = {},
): Promise<PageBackgroundsRegistry> {
  const fresh = Boolean(options.fresh);
  if (options.signal?.aborted) {
    throw createAbortError();
  }

  if (fresh) {
    const controller = new AbortController();
    const onCallerAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onCallerAbort, { once: true });
    try {
      return await fetchSiteBackgroundsNetwork(true, controller.signal);
    } finally {
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  }

  // Hydrate from memory / localStorage envelope if not yet loaded
  if (!memoryRegistry) {
    const stored = readStoredEnvelope();
    if (stored) {
      memoryRegistry = stored.data;
      memoryCachedAt = stored.cachedAt;
    }
  }

  if (memoryRegistry) {
    const age = Date.now() - memoryCachedAt;
    if (memoryCachedAt > 0 && age < SITE_BG_FRESH_TTL_MS) {
      return memoryRegistry;
    }
    if (memoryCachedAt === 0 || age <= SITE_BG_STALE_TTL_MS) {
      // Stale-while-revalidate: return cached registry instantaneously and refresh in background
      void startOrJoinSharedBackgroundsFetch().catch(() => {});
      return memoryRegistry;
    }
  }

  return startOrJoinSharedBackgroundsFetch(options.signal);
}

async function buildAdminAuthHeaders(adminEmail: string): Promise<Record<string, string>> {
  const cleanEmail = adminEmail.trim().toLowerCase();
  if (!isAdmin(cleanEmail)) {
    throw new Error('Admin authorization is required to modify page backgrounds.');
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-NL-Admin-Email': cleanEmail,
  };

  const { isSupabaseConfigured, supabase } = await import('../../config/supabase');

  if (isSupabaseConfigured) {
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }
    } catch {
      /* continue with admin email header */
    }
    const sbUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
    const sbAnon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
    if (sbUrl) headers['X-NL-Supabase-Url'] = sbUrl;
    if (sbAnon) headers['X-NL-Supabase-Anon-Key'] = sbAnon;
  }

  return headers;
}

function extractBearerFromHeaders(headers: Record<string, string>): string | null {
  const auth = headers.Authorization || '';
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim() || null;
  }
  return null;
}

export async function saveSiteBackground(input: {
  pageId: string;
  url: string;
  mediaType: PageBackgroundMediaType;
  veilOpacity: number;
  adminEmail: string;
  previousUrl?: string | null;
  thumbhash?: string | null;
}): Promise<{ pages: PageBackgroundsRegistry; entry: PageBackgroundEntry | null }> {
  const pageId = input.pageId.trim().toLowerCase();
  if (!SAFE_PAGE_ID_RE.test(pageId)) {
    throw new Error('Invalid page identifier.');
  }
  const cleanUrl = sanitizePageBackgroundUrl(input.url);
  if (!cleanUrl) {
    throw new Error('Please enter a valid https:// background media URL.');
  }

  const prevUrl =
    input.previousUrl !== undefined
      ? input.previousUrl
      : loadCachedSiteBackgrounds()[pageId]?.url ?? null;

  const headers = await buildAdminAuthHeaders(input.adminEmail);
  const authToken = extractBearerFromHeaders(headers);
  headers['Content-Type'] = 'application/json';
  const cleanThumbhash =
    typeof input.thumbhash === 'string' && input.thumbhash.trim()
      ? input.thumbhash.trim()
      : undefined;

  const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds`, {
    method: 'PUT',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      pageId,
      url: cleanUrl,
      mediaType: input.mediaType,
      veilOpacity: clampVeilOpacity(input.veilOpacity),
      ...(cleanThumbhash ? { thumbhash: cleanThumbhash } : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    pages?: unknown;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Failed to save background (HTTP ${res.status})`);
  }

  const next = sanitizePageBackgroundsRegistry(data.pages ?? {});
  if (cleanThumbhash && next[pageId] && !next[pageId].thumbhash) {
    next[pageId] = { ...next[pageId], thumbhash: cleanThumbhash };
  }
  persistSiteBackgroundsCache(next);

  if (prevUrl && prevUrl !== cleanUrl && isR2MediaUrl(prevUrl)) {
    void releaseR2Media({ url: prevUrl, authToken, isAdminPurge: true });
    evictMediaUrlFromSw(prevUrl);
  }
  void purgeEdgeCacheTags(['site-control'], authToken);
  broadcastNlEvent({
    type: 'SITE_BACKGROUNDS_UPDATED',
    ...(prevUrl && prevUrl !== cleanUrl ? { evictedUrls: [prevUrl] } : {}),
  });

  return { pages: next, entry: next[pageId] ?? null };
}

export async function clearSiteBackground(
  pageId: string,
  adminEmail: string,
  previousUrl?: string | null,
): Promise<PageBackgroundsRegistry> {
  const cleanPageId = pageId.trim().toLowerCase();
  if (!SAFE_PAGE_ID_RE.test(cleanPageId)) {
    throw new Error('Invalid page identifier.');
  }

  const prevUrl =
    previousUrl !== undefined
      ? previousUrl
      : loadCachedSiteBackgrounds()[cleanPageId]?.url ?? null;

  const headers = await buildAdminAuthHeaders(adminEmail);
  const authToken = extractBearerFromHeaders(headers);
  headers['Content-Type'] = 'application/json';

  const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds`, {
    method: 'PUT',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      pageId: cleanPageId,
      clear: true,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    pages?: unknown;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Failed to reset background (HTTP ${res.status})`);
  }

  const next = sanitizePageBackgroundsRegistry(data.pages ?? {});
  persistSiteBackgroundsCache(next);

  if (prevUrl && isR2MediaUrl(prevUrl)) {
    void releaseR2Media({ url: prevUrl, authToken, isAdminPurge: true });
    evictMediaUrlFromSw(prevUrl);
  }
  void purgeEdgeCacheTags(['site-control'], authToken);
  broadcastNlEvent({
    type: 'SITE_BACKGROUNDS_UPDATED',
    ...(prevUrl ? { evictedUrls: [prevUrl] } : {}),
  });

  return next;
}

export async function uploadSiteBackgroundMedia(input: {
  pageId: string;
  file: File;
  adminEmail: string;
}): Promise<{
  url: string;
  mediaType: PageBackgroundMediaType;
  filename: string;
  size: number;
  thumbhash?: string | null;
}> {
  const pageId = input.pageId.trim().toLowerCase();
  if (!SAFE_PAGE_ID_RE.test(pageId)) {
    throw new Error('Invalid page identifier.');
  }
  const { file } = input;
  if (!file || file.size === 0) {
    throw new Error('Please choose a non-empty media file.');
  }
  if (file.size > SITE_BACKGROUND_MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 15 MB upload limit.');
  }
  if (file.type && !SITE_BACKGROUND_ALLOWED_MIMES.has(file.type.toLowerCase())) {
    throw new Error('Unsupported format. Allowed: WebP, PNG, JPG, AVIF, WebM, MP4.');
  }

  const headers = await buildAdminAuthHeaders(input.adminEmail);
  const authToken = extractBearerFromHeaders(headers);

  if (isR2DirectUploadEnabled() && authToken && canUploadFileDirectToR2(file, 'background')) {
    const uploaded = await uploadMediaDirectToR2({
      file,
      category: 'background',
      authToken,
    });
    return {
      url: sanitizePageBackgroundUrl(uploaded.publicUrl),
      mediaType: uploaded.contentType.startsWith('video/') ? 'video' : 'image',
      filename: file.name,
      size: uploaded.sizeBytes,
      thumbhash: uploaded.thumbhash,
    };
  }

  const form = new FormData();
  form.append('pageId', pageId);
  form.append('file', file, file.name);

  const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds/upload`, {
    method: 'POST',
    cache: 'no-store',
    headers,
    body: form,
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    url?: string;
    mediaType?: PageBackgroundMediaType;
    filename?: string;
    size?: number;
  };
  if (!res.ok || !data.ok || !data.url) {
    throw new Error(data.error || `Upload failed (HTTP ${res.status})`);
  }

  return {
    url: sanitizePageBackgroundUrl(data.url),
    mediaType: data.mediaType === 'video' ? 'video' : 'image',
    filename: data.filename || file.name,
    size: typeof data.size === 'number' ? data.size : file.size,
    thumbhash: null,
  };
}

export function usePageSkinBackground(pageId: string): {
  background: PageBackgroundEntry | null;
  loading: boolean;
} {
  const cleanId = pageId.trim().toLowerCase();
  const [background, setBackground] = useState<PageBackgroundEntry | null>(() => {
    const cached = loadCachedSiteBackgrounds();
    return cached[cleanId] ?? null;
  });
  const [loading, setLoading] = useState<boolean>(!memoryRegistry);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const cached = loadCachedSiteBackgrounds();
    setBackground(cached[cleanId] ?? null);

    void fetchSiteBackgrounds({ signal: controller.signal })
      .then((registry) => {
        if (!active) return;
        setBackground(registry[cleanId] ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });

    const onUpdated = (event: Event) => {
      const detail = (event as CustomEvent<PageBackgroundsRegistry>).detail;
      if (detail && typeof detail === 'object') {
        setBackground(detail[cleanId] ?? null);
      }
    };
    window.addEventListener(SITE_BACKGROUNDS_UPDATED_EVENT, onUpdated);

    const unsubscribeSync = subscribeNlEvents((syncEvent) => {
      if (syncEvent.type !== 'SITE_BACKGROUNDS_UPDATED') return;
      if (syncEvent.evictedUrls && syncEvent.evictedUrls.length > 0) {
        evictMediaUrlsFromSw(syncEvent.evictedUrls);
      }
      clearSiteBackgroundsCache();
      void fetchSiteBackgrounds({ fresh: true, signal: controller.signal })
        .then((registry) => {
          if (!active) return;
          setBackground(registry[cleanId] ?? null);
        })
        .catch(() => {
          // Ignore abort or transient network errors during background re-sync
        });
    });

    return () => {
      active = false;
      controller.abort();
      window.removeEventListener(SITE_BACKGROUNDS_UPDATED_EVENT, onUpdated);
      unsubscribeSync();
    };
  }, [cleanId]);

  return { background, loading };
}
