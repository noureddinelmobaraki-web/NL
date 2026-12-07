/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Games Radar Service — 100% Free, Zero-Key APIs
 * Sources: GamerPower Giveaways, FreeToGame Catalog, CheapShark Deals
 * via Cloudflare Worker Edge Cache (/api/games-radar) with direct CheapShark fallback.
 */

import { WORKER_ENDPOINT } from '../../../services/videoExtractor';

export type RadarPlatformFilter = 'all' | 'pc' | 'browser';

export interface FreeGiveawayItem {
  id: number;
  title: string;
  worth: string;
  thumbnail: string;
  image: string;
  description: string;
  platforms: string;
  endDate: string;
  type: string;
  openGiveawayUrl: string;
  gamerpowerUrl: string;
  users: number;
}

export interface FreeToPlayGameItem {
  id: number;
  title: string;
  thumbnail: string;
  shortDescription: string;
  gameUrl: string;
  genre: string;
  platform: string;
  publisher: string;
  developer: string;
  releaseDate: string;
}

export interface GameDealItem {
  dealID: string;
  gameID: string;
  title: string;
  storeID: string;
  storeName: string;
  salePrice: number;
  normalPrice: number;
  savingsPercent: number;
  metacriticScore: number;
  steamRatingPercent: number;
  thumb: string;
  dealUrl: string;
}

const WORKER_BASE = WORKER_ENDPOINT.replace(/\/+$/, '');
const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, {
    expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
    data,
  });
}

export function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function mapStoreName(storeId: string): string {
  switch (storeId) {
    case '1':
      return 'Steam';
    case '7':
      return 'GOG';
    case '25':
      return 'Epic Games';
    default:
      return storeId ? `Store #${storeId}` : 'PC Store';
  }
}

function extractItemsArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  }
  if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.items)) {
      return rec.items.filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
      );
    }
  }
  return [];
}

async function fetchRadarEndpoint(
  params: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<Record<string, unknown>[]> {
  const url = new URL(`${WORKER_BASE}/api/games-radar`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`games_radar_http_${res.status}`);
  }
  const json: unknown = await res.json();
  return extractItemsArray(json);
}

export async function fetchFreeGiveaways(
  platform: RadarPlatformFilter = 'all',
  signal?: AbortSignal,
): Promise<FreeGiveawayItem[]> {
  const cacheKey = `giveaways:${platform}`;
  const cached = getCached<FreeGiveawayItem[]>(cacheKey);
  if (cached) return cached;

  const rawItems = await fetchRadarEndpoint({ feed: 'giveaways', platform }, signal);
  const parsed: FreeGiveawayItem[] = rawItems
    .map((item) => {
      const openUrl = sanitizeHttpUrl(item.open_giveaway_url || item.open_giveaway);
      const gpUrl = sanitizeHttpUrl(item.gamerpower_url);
      return {
        id: Number(item.id) || 0,
        title: String(item.title || '').trim(),
        worth: String(item.worth || 'N/A').trim(),
        thumbnail: sanitizeHttpUrl(item.thumbnail),
        image: sanitizeHttpUrl(item.image || item.thumbnail),
        description: String(item.description || '').trim(),
        platforms: String(item.platforms || 'PC').trim(),
        endDate: String(item.end_date || 'N/A').trim(),
        type: String(item.type || 'Game').trim(),
        openGiveawayUrl: openUrl || gpUrl,
        gamerpowerUrl: gpUrl || openUrl,
        users: Number(item.users) || 0,
      };
    })
    .filter((item) => Boolean(item.title && item.openGiveawayUrl));

  setCached(cacheKey, parsed);
  return parsed;
}

export async function fetchFreeToPlayGames(
  platform: RadarPlatformFilter = 'all',
  signal?: AbortSignal,
): Promise<FreeToPlayGameItem[]> {
  const cacheKey = `freetogame:${platform}`;
  const cached = getCached<FreeToPlayGameItem[]>(cacheKey);
  if (cached) return cached;

  const rawItems = await fetchRadarEndpoint({ feed: 'freetogame', platform }, signal);
  const parsed: FreeToPlayGameItem[] = rawItems
    .map((item) => ({
      id: Number(item.id) || 0,
      title: String(item.title || '').trim(),
      thumbnail: sanitizeHttpUrl(item.thumbnail),
      shortDescription: String(item.short_description || '').trim(),
      gameUrl: sanitizeHttpUrl(item.game_url || item.freetogame_profile_url),
      genre: String(item.genre || 'Action').trim(),
      platform: String(item.platform || 'PC').trim(),
      publisher: String(item.publisher || '').trim(),
      developer: String(item.developer || '').trim(),
      releaseDate: String(item.release_date || '').trim(),
    }))
    .filter((item) => Boolean(item.title && item.gameUrl));

  setCached(cacheKey, parsed);
  return parsed;
}

function normalizeDeals(rawItems: Record<string, unknown>[]): GameDealItem[] {
  return rawItems
    .map((item) => {
      const dealID = String(item.dealID || '').trim();
      const storeID = String(item.storeID || '').trim();
      const salePrice = Number(item.salePrice);
      const normalPrice = Number(item.normalPrice);
      const savings = Number(item.savings);
      const redirectUrl = dealID
        ? `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(dealID)}`
        : '';
      return {
        dealID,
        gameID: String(item.gameID || '').trim(),
        title: String(item.title || '').trim(),
        storeID,
        storeName: mapStoreName(storeID),
        salePrice: Number.isFinite(salePrice) ? salePrice : 0,
        normalPrice: Number.isFinite(normalPrice) ? normalPrice : 0,
        savingsPercent: Number.isFinite(savings) ? Math.round(savings) : 0,
        metacriticScore: Number(item.metacriticScore) || 0,
        steamRatingPercent: Number(item.steamRatingPercent) || 0,
        thumb: sanitizeHttpUrl(item.thumb),
        dealUrl: sanitizeHttpUrl(redirectUrl),
      };
    })
    .filter((item) => Boolean(item.title && item.dealID && item.dealUrl));
}

export async function fetchGameDeals(
  maxPrice = 15,
  signal?: AbortSignal,
): Promise<GameDealItem[]> {
  const clampedMax = Math.max(1, Math.min(100, Math.round(maxPrice)));
  const cacheKey = `deals:${clampedMax}`;
  const cached = getCached<GameDealItem[]>(cacheKey);
  if (cached) return cached;

  let rawItems: Record<string, unknown>[] = [];
  try {
    rawItems = await fetchRadarEndpoint({ feed: 'deals', maxPrice: clampedMax }, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    // Direct CORS fallback via CheapShark public API
    const directRes = await fetch(
      `https://www.cheapshark.com/api/1.0/deals?storeID=1,7,25&upperPrice=${encodeURIComponent(
        String(clampedMax),
      )}&pageSize=40&sortBy=Savings`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      },
    );
    if (!directRes.ok) {
      throw new Error(`cheapshark_http_${directRes.status}`);
    }
    const directJson: unknown = await directRes.json();
    rawItems = extractItemsArray(directJson);
  }

  const parsed = normalizeDeals(rawItems);
  setCached(cacheKey, parsed);
  return parsed;
}

export function formatGiveawayExpiryAr(endDateStr: string): string {
  if (!endDateStr || endDateStr.toUpperCase() === 'N/A') {
    return 'متاح لفترة محدودة';
  }
  const normalized = endDateStr.includes('T')
    ? endDateStr
    : endDateStr.replace(' ', 'T') + 'Z';
  const targetMs = Date.parse(normalized);
  if (!Number.isFinite(targetMs)) {
    return 'متاح لفترة محدودة';
  }
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return 'ينتهي قريباً';
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return `ينتهي خلال ${days} يوم${hours > 0 ? ` و${hours} س` : ''}`;
  }
  if (totalHours >= 1) {
    return `ينتهي خلال ${totalHours} ساعة`;
  }
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return `ينتهي خلال ${mins} دقيقة`;
}
