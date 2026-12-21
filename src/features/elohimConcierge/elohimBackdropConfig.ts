/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-configurable backdrop media (image or video) for Elohim's Sanctum (`/`).
 * Reuses `/api/site-backgrounds` + Hugging Face Dataset via `pageBackgroundsClient.ts`
 * with instant `localStorage` fallback. Zero changes to `cloudflare/worker.js` required.
 */

import { useEffect, useState } from 'react';
import {
  clearSiteBackground,
  detectMediaTypeFromUrl,
  fetchSiteBackgrounds,
  loadCachedSiteBackgrounds,
  sanitizePageBackgroundUrl,
  saveSiteBackground,
  SITE_BACKGROUNDS_UPDATED_EVENT,
  uploadSiteBackgroundMedia,
  type PageBackgroundEntry,
  type PageBackgroundMediaType,
  type PageBackgroundsRegistry,
} from '../shared/pageBackgroundsClient';

export const ELOHIM_BACKDROP_PAGE_ID = 'elohim-sanctum';
export const ELOHIM_BACKDROP_DEFAULT_VEIL = 0.42;

const LOCAL_FALLBACK_KEY = 'nl_elohim_backdrop_fallback_v1';
const LOCAL_UPDATED_EVENT = 'nl:elohim-backdrop-updated';

export interface ElohimBackdropConfig {
  url: string;
  mediaType: PageBackgroundMediaType;
  updatedAt: string;
}

function readLocalFallback(): ElohimBackdropConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ElohimBackdropConfig>;
    const cleanUrl = sanitizePageBackgroundUrl(parsed.url);
    if (!cleanUrl) return null;
    return {
      url: cleanUrl,
      mediaType:
        parsed.mediaType === 'video' || parsed.mediaType === 'image'
          ? parsed.mediaType
          : detectMediaTypeFromUrl(cleanUrl),
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.trim()
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeLocalFallback(config: ElohimBackdropConfig | null): void {
  try {
    if (typeof localStorage !== 'undefined') {
      if (config) localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(config));
      else localStorage.removeItem(LOCAL_FALLBACK_KEY);
    }
  } catch {
    /* ignore storage quota errors */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ElohimBackdropConfig | null>(LOCAL_UPDATED_EVENT, { detail: config }));
  }
}

function entryToConfig(entry: PageBackgroundEntry | undefined): ElohimBackdropConfig | null {
  if (!entry) return null;
  const cleanUrl = sanitizePageBackgroundUrl(entry.url);
  if (!cleanUrl) return null;
  return { url: cleanUrl, mediaType: entry.mediaType, updatedAt: entry.updatedAt };
}

export function loadCachedElohimBackdrop(): ElohimBackdropConfig | null {
  return entryToConfig(loadCachedSiteBackgrounds()[ELOHIM_BACKDROP_PAGE_ID]) ?? readLocalFallback();
}

export function detectElohimBackdropType(url: string): PageBackgroundMediaType {
  return detectMediaTypeFromUrl(url);
}

export function sanitizeElohimBackdropUrl(rawUrl: string): string {
  return sanitizePageBackgroundUrl(rawUrl);
}

export async function uploadElohimBackdropFile(
  file: File,
  adminEmail: string,
): Promise<{ url: string; mediaType: PageBackgroundMediaType; filename: string; size: number }> {
  return uploadSiteBackgroundMedia({ pageId: ELOHIM_BACKDROP_PAGE_ID, file, adminEmail });
}

export async function saveElohimBackdrop(
  rawUrl: string,
  adminEmail: string,
  explicitType?: PageBackgroundMediaType,
): Promise<{ config: ElohimBackdropConfig; persistedRemote: boolean }> {
  const cleanUrl = sanitizePageBackgroundUrl(rawUrl);
  if (!cleanUrl) throw new Error('Enter a valid https:// image or video URL (or upload a file first).');
  const mediaType = explicitType ?? detectMediaTypeFromUrl(cleanUrl);
  const nextConfig: ElohimBackdropConfig = { url: cleanUrl, mediaType, updatedAt: new Date().toISOString() };
  try {
    const res = await saveSiteBackground({
      pageId: ELOHIM_BACKDROP_PAGE_ID,
      url: cleanUrl,
      mediaType,
      veilOpacity: ELOHIM_BACKDROP_DEFAULT_VEIL,
      adminEmail,
    });
    const saved = entryToConfig(res.entry ?? undefined) ?? nextConfig;
    writeLocalFallback(saved);
    return { config: saved, persistedRemote: true };
  } catch {
    writeLocalFallback(nextConfig);
    return { config: nextConfig, persistedRemote: false };
  }
}

export async function clearElohimBackdrop(adminEmail: string): Promise<{ persistedRemote: boolean }> {
  try {
    await clearSiteBackground(ELOHIM_BACKDROP_PAGE_ID, adminEmail);
    writeLocalFallback(null);
    return { persistedRemote: true };
  } catch {
    writeLocalFallback(null);
    return { persistedRemote: false };
  }
}

export function useElohimBackdropConfig(): { backdrop: ElohimBackdropConfig | null; loading: boolean } {
  const [backdrop, setBackdrop] = useState<ElohimBackdropConfig | null>(() => loadCachedElohimBackdrop());
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void fetchSiteBackgrounds({ signal: controller.signal })
      .then((registry) => {
        if (!active) return;
        setBackdrop(entryToConfig(registry[ELOHIM_BACKDROP_PAGE_ID]) ?? readLocalFallback());
      })
      .catch(() => {
        if (active) setBackdrop(loadCachedElohimBackdrop());
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const onRegistryUpdate = (event: Event) => {
      const detail = (event as CustomEvent<PageBackgroundsRegistry>).detail;
      if (detail && typeof detail === 'object') {
        setBackdrop(entryToConfig(detail[ELOHIM_BACKDROP_PAGE_ID]) ?? readLocalFallback());
      }
    };
    const onLocalUpdate = (event: Event) => {
      setBackdrop((event as CustomEvent<ElohimBackdropConfig | null>).detail ?? null);
    };

    window.addEventListener(SITE_BACKGROUNDS_UPDATED_EVENT, onRegistryUpdate);
    window.addEventListener(LOCAL_UPDATED_EVENT, onLocalUpdate);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener(SITE_BACKGROUNDS_UPDATED_EVENT, onRegistryUpdate);
      window.removeEventListener(LOCAL_UPDATED_EVENT, onLocalUpdate);
    };
  }, []);

  return { backdrop, loading };
}
