/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Photography & High-Resolution Stock Client:
 * - NL Lens Original Photography Archive
 * - Unified Worker Stock Photo Proxy (Unsplash + Pexels + Pixabay via `/api/stock/search`)
 * - Lorem Picsum Curated Photography automatic fallback when stock keys are not configured
 */

import { ASSETS } from '../../../constants/assets';
import {
  searchStockMedia,
  type StockMediaItem,
  type StockOrientation,
} from '../../../services/stockMediaClient';
import type { ArtMuseumPiece } from '../types/art.types';

export function getNlLensPhotography(): ArtMuseumPiece[] {
  return ASSETS.profile.lens.map((url, idx) => ({
    id: `nl-lens:${idx + 1}`,
    source: 'nl-lens',
    sourceLabel: 'NL Lens · Original Photography',
    title: `NL Lens Capture #0${idx + 1}`,
    artist: 'Nordine GB (NL)',
    dateDisplay: '2025–2026',
    mediumDisplay: 'Digital Photography · Raw Lens',
    imageUrl: url,
    highResUrl: url,
    dominantHex: '#12b6a4',
  }));
}

export function stockItemToArtPiece(item: StockMediaItem): ArtMuseumPiece {
  const providerLabel =
    item.provider === 'unsplash'
      ? 'Unsplash HD Stock'
      : item.provider === 'pexels'
        ? 'Pexels HD Stock'
        : 'Pixabay HD Stock';

  return {
    id: item.id,
    source: 'picsum',
    sourceLabel: providerLabel,
    title: item.title || `Photo by ${item.authorName}`,
    artist: item.authorName,
    dateDisplay: `${item.width} × ${item.height} px`,
    mediumDisplay: item.attributionText || providerLabel,
    thumbnailUrl: item.thumbUrl,
    imageUrl: item.thumbUrl,
    highResUrl: item.fullUrl,
    dominantHex: '#0ea5e9',
    dimensions: `${item.width} × ${item.height}`,
    externalUrl: item.authorUrl || undefined,
  };
}

export async function fetchStockPhotography(params: {
  query?: string;
  color?: string;
  orientation?: StockOrientation;
  page?: number;
  signal?: AbortSignal;
}): Promise<{ items: StockMediaItem[]; usedFallback: boolean; configuredProviders: string[] }> {
  const res = await searchStockMedia({
    type: 'photo',
    q: params.query?.trim() || 'cinematic architecture nature',
    color: params.color,
    orientation: params.orientation,
    page: params.page ?? 1,
    signal: params.signal,
  });

  if (res.items.length > 0) {
    return {
      items: res.items,
      usedFallback: false,
      configuredProviders: res.configuredProviders,
    };
  }

  // Graceful zero-key fallback to Lorem Picsum photography
  const picsumPieces = await fetchPicsumPhotographyRaw(params.page ?? 1, params.signal);
  return {
    items: picsumPieces.map((p) => ({
      id: p.id,
      provider: 'unsplash' as const,
      type: 'photo' as const,
      title: p.title,
      thumbUrl: p.imageUrl,
      fullUrl: p.highResUrl,
      width: 1600,
      height: 1200,
      authorName: p.artist,
      authorUrl: p.externalUrl || 'https://picsum.photos',
      attributionText: `Curated Photography · ${p.artist}`,
    })),
    usedFallback: true,
    configuredProviders: res.configuredProviders,
  };
}

async function fetchPicsumPhotographyRaw(
  page = 1,
  signal?: AbortSignal,
): Promise<ArtMuseumPiece[]> {
  try {
    const res = await fetch(
      `https://picsum.photos/v2/list?page=${Math.max(1, page)}&limit=18`,
      { signal: signal ?? AbortSignal.timeout(6500) },
    );
    if (!res.ok) return [];
    const list: Array<{
      id: string;
      author: string;
      width: number;
      height: number;
      url: string;
      download_url: string;
    }> = await res.json();

    if (!Array.isArray(list)) return [];

    return list.map((item): ArtMuseumPiece => ({
      id: `picsum:${item.id}`,
      source: 'picsum',
      sourceLabel: 'Picsum Fine Photography',
      title: `Fine Art Frame #${item.id} by ${item.author}`,
      artist: item.author,
      dateDisplay: `${item.width} × ${item.height} px`,
      mediumDisplay: 'High-Resolution Photography',
      imageUrl: `https://picsum.photos/id/${item.id}/800/600`,
      highResUrl: item.download_url,
      dominantHex: '#0ea5e9',
      dimensions: `${item.width} × ${item.height}`,
      externalUrl: item.url,
    }));
  } catch {
    return [];
  }
}

export async function fetchPicsumPhotography(
  page = 1,
  signal?: AbortSignal,
  query?: string,
): Promise<ArtMuseumPiece[]> {
  const stockRes = await searchStockMedia({
    type: 'photo',
    q: query?.trim() || 'fine art photography',
    page,
    signal,
  });
  if (stockRes.items.length > 0) {
    return stockRes.items.map(stockItemToArtPiece);
  }
  return fetchPicsumPhotographyRaw(page, signal);
}

export function buildCustomPicsumUrl(params: {
  picsumId: string;
  width?: number;
  height?: number;
  blur?: number;
  grayscale?: boolean;
}): string {
  const cleanId = params.picsumId.replace(/^picsum:/, '');
  const w = Math.max(200, Math.min(2400, params.width || 1200));
  const h = Math.max(200, Math.min(2400, params.height || 800));
  const query = new URLSearchParams();
  if (params.grayscale) {
    query.set('grayscale', '1');
  }
  if (params.blur && params.blur > 0) {
    query.set('blur', String(Math.min(10, Math.max(1, Math.round(params.blur)))));
  }
  const qs = query.toString();
  return `https://picsum.photos/id/${encodeURIComponent(cleanId)}/${w}/${h}${qs ? `?${qs}` : ''}`;
}
