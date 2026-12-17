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
import { CRAFT_SUITE_APPS } from '../craftSuite/craftSuiteRegistry';

export type PageBackgroundMediaType = 'image' | 'video';

export interface PageBackgroundEntry {
  url: string;
  mediaType: PageBackgroundMediaType;
  veilOpacity: number;
  updatedAt: string;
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

let memoryRegistry: PageBackgroundsRegistry | null = null;
let inFlightFetch: Promise<PageBackgroundsRegistry> | null = null;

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
    };
  }
  return out;
}

export function loadCachedSiteBackgrounds(): PageBackgroundsRegistry {
  if (memoryRegistry) return memoryRegistry;
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SITE_BACKGROUNDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = sanitizePageBackgroundsRegistry(JSON.parse(raw));
    memoryRegistry = parsed;
    return parsed;
  } catch {
    return {};
  }
}

function persistSiteBackgroundsCache(registry: PageBackgroundsRegistry): void {
  const sanitized = sanitizePageBackgroundsRegistry(registry);
  memoryRegistry = sanitized;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SITE_BACKGROUNDS_STORAGE_KEY, JSON.stringify(sanitized));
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

export async function fetchSiteBackgrounds(
  options: { fresh?: boolean; signal?: AbortSignal } = {},
): Promise<PageBackgroundsRegistry> {
  const fresh = Boolean(options.fresh);
  if (!fresh && inFlightFetch) {
    return inFlightFetch;
  }

  const run = async (): Promise<PageBackgroundsRegistry> => {
    try {
      const qs = fresh ? '?fresh=1' : '';
      const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds${qs}`, {
        method: 'GET',
        cache: fresh ? 'no-store' : 'default',
        headers: { Accept: 'application/json' },
        signal: options.signal,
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
    } finally {
      if (!fresh) {
        inFlightFetch = null;
      }
    }
  };

  if (fresh) {
    return run();
  }
  inFlightFetch = run();
  return inFlightFetch;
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

export async function saveSiteBackground(input: {
  pageId: string;
  url: string;
  mediaType: PageBackgroundMediaType;
  veilOpacity: number;
  adminEmail: string;
}): Promise<{ pages: PageBackgroundsRegistry; entry: PageBackgroundEntry | null }> {
  const pageId = input.pageId.trim().toLowerCase();
  if (!SAFE_PAGE_ID_RE.test(pageId)) {
    throw new Error('Invalid page identifier.');
  }
  const cleanUrl = sanitizePageBackgroundUrl(input.url);
  if (!cleanUrl) {
    throw new Error('Please enter a valid https:// background media URL.');
  }

  const headers = await buildAdminAuthHeaders(input.adminEmail);
  headers['Content-Type'] = 'application/json';

  const res = await fetch(`${WORKER_STUDIO_BASE}/api/site-backgrounds`, {
    method: 'PUT',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      pageId,
      url: cleanUrl,
      mediaType: input.mediaType,
      veilOpacity: clampVeilOpacity(input.veilOpacity),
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
  persistSiteBackgroundsCache(next);
  return { pages: next, entry: next[pageId] ?? null };
}

export async function clearSiteBackground(
  pageId: string,
  adminEmail: string,
): Promise<PageBackgroundsRegistry> {
  const cleanPageId = pageId.trim().toLowerCase();
  if (!SAFE_PAGE_ID_RE.test(cleanPageId)) {
    throw new Error('Invalid page identifier.');
  }

  const headers = await buildAdminAuthHeaders(adminEmail);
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
  return next;
}

export async function uploadSiteBackgroundMedia(input: {
  pageId: string;
  file: File;
  adminEmail: string;
}): Promise<{ url: string; mediaType: PageBackgroundMediaType; filename: string; size: number }> {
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

    return () => {
      active = false;
      controller.abort();
      window.removeEventListener(SITE_BACKGROUNDS_UPDATED_EVENT, onUpdated);
    };
  }, [cleanId]);

  return { background, loading };
}
