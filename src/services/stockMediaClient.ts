/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Stock Photo, Vector & B-Roll Video Client.
 * Routes strictly through the Cloudflare Worker proxy (`GET /api/stock/search`)
 * so Unsplash, Pexels, and Pixabay keys remain 100% server-side.
 */

import { WORKER_STUDIO_BASE } from '../features/sub/audioChunker';

export type StockMediaType = 'photo' | 'video' | 'vector';
export type StockProviderId = 'unsplash' | 'pexels' | 'pixabay';
export type StockOrientation = 'all' | 'landscape' | 'portrait' | 'square';

export interface StockMediaItem {
  id: string;
  provider: StockProviderId;
  type: StockMediaType;
  title: string;
  thumbUrl: string;
  fullUrl: string;
  videoPreviewUrl?: string;
  width: number;
  height: number;
  authorName: string;
  authorUrl: string;
  attributionText: string;
}

export interface StockMediaSearchParams {
  type: StockMediaType;
  q: string;
  color?: string;
  orientation?: StockOrientation;
  page?: number;
  signal?: AbortSignal;
}

export interface StockMediaSearchResponse {
  ok: boolean;
  type: StockMediaType;
  query: string;
  page: number;
  configuredProviders: StockProviderId[];
  items: StockMediaItem[];
}

export const STOCK_COLOR_OPTIONS: ReadonlyArray<{ id: string; label: string; swatch?: string }> = [
  { id: '', label: 'كل الألوان' },
  { id: 'black', label: 'أسود', swatch: '#111113' },
  { id: 'white', label: 'أبيض', swatch: '#f4f4f5' },
  { id: 'blue', label: 'أزرق', swatch: '#2563eb' },
  { id: 'teal', label: 'فيروزي', swatch: '#0d9488' },
  { id: 'green', label: 'أخضر', swatch: '#16a34a' },
  { id: 'yellow', label: 'ذهبي', swatch: '#eab308' },
  { id: 'orange', label: 'برتقالي', swatch: '#ea580c' },
  { id: 'red', label: 'أحمر', swatch: '#dc2626' },
  { id: 'purple', label: 'بنفسجي', swatch: '#9333ea' },
];

export const STOCK_ORIENTATION_OPTIONS: ReadonlyArray<{ id: StockOrientation; label: string }> = [
  { id: 'all', label: 'كل الأبعاد' },
  { id: 'landscape', label: 'أفقي (16:9)' },
  { id: 'portrait', label: 'عمودي (9:16)' },
  { id: 'square', label: 'مربع (1:1)' },
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const stockSearchCache = new Map<
  string,
  { expiresAt: number; payload: StockMediaSearchResponse }
>();

export function sanitizeExternalMediaUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

function normalizeStockItem(raw: unknown, fallbackType: StockMediaType): StockMediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const provider =
    item.provider === 'unsplash' || item.provider === 'pexels' || item.provider === 'pixabay'
      ? item.provider
      : null;
  const thumbUrl = sanitizeExternalMediaUrl(item.thumbUrl);
  const fullUrl = sanitizeExternalMediaUrl(item.fullUrl);
  if (!provider || !thumbUrl || !fullUrl) return null;

  const videoPreviewUrl = sanitizeExternalMediaUrl(item.videoPreviewUrl) || undefined;
  const authorUrl = sanitizeExternalMediaUrl(item.authorUrl) || '';
  const type: StockMediaType =
    item.type === 'video' || item.type === 'vector' || item.type === 'photo'
      ? item.type
      : fallbackType;

  return {
    id: String(item.id || `${provider}:${Math.random().toString(36).slice(2, 10)}`),
    provider,
    type,
    title: String(item.title || 'Stock Asset').slice(0, 140),
    thumbUrl,
    fullUrl,
    videoPreviewUrl,
    width: Math.max(1, Number(item.width) || 1280),
    height: Math.max(1, Number(item.height) || 720),
    authorName: String(item.authorName || provider).slice(0, 80),
    authorUrl,
    attributionText: String(item.attributionText || `By ${item.authorName || provider}`).slice(
      0,
      160,
    ),
  };
}

export async function searchStockMedia(
  params: StockMediaSearchParams,
): Promise<StockMediaSearchResponse> {
  const type: StockMediaType =
    params.type === 'video' || params.type === 'vector' ? params.type : 'photo';
  const query = String(params.q || '').trim().slice(0, 120) || 'cinematic nature';
  const color = String(params.color || '').trim().toLowerCase();
  const orientation: StockOrientation = params.orientation || 'all';
  const page = Math.max(1, Math.min(30, Math.floor(params.page || 1)));

  const cacheKey = `${type}|${query.toLowerCase()}|${color}|${orientation}|${page}`;
  const cached = stockSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const url = new URL(`${WORKER_STUDIO_BASE}/api/stock/search`);
  url.searchParams.set('type', type);
  url.searchParams.set('q', query);
  if (color) url.searchParams.set('color', color);
  if (orientation !== 'all') url.searchParams.set('orientation', orientation);
  url.searchParams.set('page', String(page));

  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      signal: params.signal ?? AbortSignal.timeout(9500),
    });

    if (!res.ok) {
      return {
        ok: false,
        type,
        query,
        page,
        configuredProviders: [],
        items: [],
      };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      configuredProviders?: unknown;
      items?: unknown;
    };

    const configuredProviders: StockProviderId[] = Array.isArray(data?.configuredProviders)
      ? data.configuredProviders.filter(
          (p): p is StockProviderId =>
            p === 'unsplash' || p === 'pexels' || p === 'pixabay',
        )
      : [];

    const items: StockMediaItem[] = Array.isArray(data?.items)
      ? data.items
          .map((entry) => normalizeStockItem(entry, type))
          .filter((entry): entry is StockMediaItem => entry !== null)
      : [];

    const payload: StockMediaSearchResponse = {
      ok: Boolean(data?.ok ?? true),
      type,
      query,
      page,
      configuredProviders,
      items,
    };

    if (items.length > 0) {
      stockSearchCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        payload,
      });
    }

    return payload;
  } catch {
    return {
      ok: false,
      type,
      query,
      page,
      configuredProviders: [],
      items: [],
    };
  }
}

export function clearStockSearchCache(): void {
  stockSearchCache.clear();
}
