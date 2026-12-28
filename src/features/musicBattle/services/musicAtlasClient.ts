import {
  assignInitialNewcomerElo,
  extractPrimaryArtistName,
  isCollabTrack,
  isValidAlbumOrEp,
  matchesStrictBattleGenre,
  normalizeArtistName,
  resolveCityLineBadge,
} from '../selection';
import type {
  BattleBackupSource,
  BattleBracketSize,
  BattleCompetitor,
  BattleCompetitorScope,
  BattleFameTier,
  BattleYearFilter,
} from '../types/battleTypes';
import { BATTLE_WORKER_BASE } from './battleApiClient';
import type {
  BattleCatalogProvider,
  BattleCatalogQuery,
} from './battleCatalogTypes';

export interface AtlasManifestCountryStats {
  artists: number;
  albums: number;
  tracks: number;
  updatedAt?: string;
}

export interface AtlasManifestTotals {
  countries: number;
  artists: number;
  albums: number;
  tracks: number;
}

export interface AtlasRankedPairStats {
  artists: number;
  tracks: number;
  albums: number;
  tierCounts?: Record<string, number>;
}

export interface AtlasManifest {
  v: number;
  dataset?: string;
  generatedAt?: string;
  updatedAt?: string;
  countries: Record<string, AtlasManifestCountryStats>;
  genres: Record<string, { artists: number; albums: number; tracks: number }>;
  global: { artists: number; albums: number; tracks: number };
  totals?: AtlasManifestTotals;
  rankedIndex?: {
    pairsCount?: number;
    pairs?: Record<string, AtlasRankedPairStats>;
  };
}

export function computeAtlasGlobalTotals(manifest: AtlasManifest): AtlasManifestTotals {
  if (manifest.totals && manifest.totals.artists > 0) {
    return manifest.totals;
  }

  const countryEntries = Object.values(manifest.countries ?? {});
  if (countryEntries.length > 0) {
    let artists = 0;
    let albums = 0;
    let tracks = 0;
    for (const stats of countryEntries) {
      artists += Number(stats.artists) || 0;
      albums += Number(stats.albums) || 0;
      tracks += Number(stats.tracks) || 0;
    }
    if (artists > 0 || tracks > 0) {
      return {
        countries: countryEntries.length,
        artists,
        albums,
        tracks,
      };
    }
  }

  return {
    countries: countryEntries.length,
    artists: Number(manifest.global?.artists) || 0,
    albums: Number(manifest.global?.albums) || 0,
    tracks: Number(manifest.global?.tracks) || 0,
  };
}

export function getAvailableContenderCount(
  manifest: AtlasManifest | null | undefined,
  countryCode: string,
  genreId: string,
  scope: BattleCompetitorScope,
): number | null {
  if (!manifest) return null;
  const cc = (countryCode || 'ALL').trim().toUpperCase();
  const genre = (genreId || 'all').trim().toLowerCase();
  const pickScope = (stats?: { artists?: number; tracks?: number; albums?: number }): number => {
    if (!stats) return 0;
    if (scope === 'artist') return Number(stats.artists) || 0;
    if (scope === 'album') return Number(stats.albums) || 0;
    return Number(stats.tracks) || 0;
  };

  if (cc !== 'ALL' && cc.length === 2) {
    if (genre !== 'all') {
      const pairKey = `${cc}__${genre}`;
      const pairStats = manifest.rankedIndex?.pairs?.[pairKey];
      if (pairStats) return pickScope(pairStats);
      // If pair is not in rankedIndex (<4 artists), fall back to conservative estimate
      return 0;
    }
    return pickScope(manifest.countries?.[cc]);
  }

  if (genre !== 'all') {
    return pickScope(manifest.genres?.[genre]);
  }

  const totals = computeAtlasGlobalTotals(manifest);
  return pickScope(totals);
}

export function getAvailableBracketSizes(
  availableCount: number | null,
): BattleBracketSize[] {
  const allSizes: BattleBracketSize[] = [8, 16, 32, 64, 128];
  if (availableCount === null) {
    return [8, 16, 32];
  }
  return allSizes.filter((size) => size <= availableCount);
}

export interface AtlasArtistNode {
  n: string;
  cc: string;
  cf?: number;
  dz?: string | number;
  it?: string | number;
  img?: string;
  g?: string[];
  sub?: string;
  tier?: BattleFameTier;
  fans?: number;
  y0?: number;
  pop?: number;
  sig?: string[];
}

export interface AtlasAlbumNode {
  t: string;
  a: string;
  y?: number;
  tc?: number;
  rt?: string;
  g?: string;
  dz?: string | number;
  it?: string | number;
  img?: string;
  pop?: number;
  lead?: string;
  aud?: string[];
}

export interface AtlasTrackNode {
  t: string;
  a: string;
  al?: string;
  y?: number;
  g?: string;
  dz?: string | number;
  it?: string | number;
  img?: string;
  isrc?: string;
  pop?: number;
  exp?: boolean;
  isCollab?: boolean;
}

export interface AtlasShardPayload {
  v: number;
  scope: 'country' | 'genre' | 'global';
  key: string;
  generatedAt?: string;
  artists: Record<string, AtlasArtistNode>;
  albums: Record<string, AtlasAlbumNode>;
  tracks: Record<string, AtlasTrackNode>;
}

export interface HydratedPreviewEntry {
  previewUrl: string;
  provider: 'itunes' | 'deezer';
  itunesPreviewUrl?: string;
  deezerPreviewUrl?: string;
}

interface HydrateWorkerResponse {
  ok?: boolean;
  resolved?: Record<string, HydratedPreviewEntry | undefined>;
}

export interface ResolvedExactAudioEntry {
  previewUrl: string;
  provider: 'deezer' | 'itunes' | 'audius';
  externalId?: string;
  matchedTitle?: string;
  matchedArtist?: string;
}

interface ResolveExactAudioWorkerResponse {
  ok?: boolean;
  previewUrl?: string;
  provider?: 'deezer' | 'itunes' | 'audius';
  externalId?: string;
  matchedTitle?: string;
  matchedArtist?: string;
}

interface ArtistPortraitsWorkerResponse {
  ok?: boolean;
  portraits?: Record<string, string | undefined>;
}

const DEEZER_PLACEHOLDER_HASH = 'd41d8cd98f00b204e9800998ecf8427e';
const DIRECT_HF_ATLAS_BASE =
  'https://huggingface.co/datasets/Nordinegb/nl-music-atlas/resolve/main';
const ATLAS_MANIFEST_TIMEOUT_MS = 10_000;
const ATLAS_SHARD_TIMEOUT_MS = 12_000;
const MANIFEST_TTL_MS = 2 * 60 * 1000;
const SHARD_TTL_MS = 30 * 60 * 1000;
const ITUNES_PREVIEW_CACHE_TTL_MS = 20 * 60 * 1000;
const DEEZER_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const ARTIST_PORTRAIT_CACHE_TTL_MS = 60 * 60 * 1000;

let cachedManifest: { fetchedAt: number; data: AtlasManifest | null } | null = null;
let manifestInFlight: Promise<AtlasManifest | null> | null = null;

const shardCache = new Map<string, { fetchedAt: number; data: AtlasShardPayload | null }>();
const shardInFlight = new Map<string, Promise<AtlasShardPayload | null>>();
const previewMemoryCache = new Map<string, { expiresAt: number; entry: HydratedPreviewEntry }>();
const directItunesAudioCache = new Map<string, { expiresAt: number; url: string | null }>();
const artistPortraitCache = new Map<string, { expiresAt: number; url: string | null }>();

export function clearMusicAtlasCache(): void {
  cachedManifest = null;
  manifestInFlight = null;
  shardCache.clear();
  shardInFlight.clear();
  previewMemoryCache.clear();
  directItunesAudioCache.clear();
  artistPortraitCache.clear();
}

/**
 * Expands compact Atlas image tokens (`d:`, `w:`, `i:`) into CSP-safe HTTPS image URLs.
 * Rejects Deezer's blank grey placeholder hash and non-HTTPS URLs.
 */
export function expandAtlasImageToken(
  token: string | undefined | null,
  kind: 'artist' | 'cover',
): string | undefined {
  if (!token || typeof token !== 'string') return undefined;
  const trimmed = token.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('d:')) {
    const hash = trimmed.slice(2).trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(hash) || hash === DEEZER_PLACEHOLDER_HASH) {
      return undefined;
    }
    const segment = kind === 'artist' ? 'artist' : 'cover';
    return `https://cdn-images.dzcdn.net/images/${segment}/${hash}/500x500-000000-80-0-0.jpg`;
  }

  if (trimmed.startsWith('w:')) {
    const filename = trimmed.slice(2).trim();
    if (!filename || filename.includes('..') || filename.includes('://')) {
      return undefined;
    }
    return `https://upload.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=640`;
  }

  if (trimmed.startsWith('i:')) {
    const path = trimmed.slice(2).replace(/^\/+/, '').trim();
    if (!path || path.includes('..') || path.includes('://')) {
      return undefined;
    }
    return `https://is1-ssl.mzstatic.com/image/thumb/${path}/600x600bb.jpg`;
  }

  if (trimmed.startsWith('https://')) {
    return trimmed;
  }
  return undefined;
}

function coerceAtlasId(value: string | number | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : undefined;
}

export function buildHydratePairKey(
  itunesId?: string | number | null,
  deezerId?: string | number | null,
): string | null {
  const parts: string[] = [];
  const cleanIt = coerceAtlasId(itunesId);
  if (cleanIt && /^\d+$/.test(cleanIt)) {
    parts.push(`it:${cleanIt}`);
  }
  const cleanDz = coerceAtlasId(deezerId);
  if (cleanDz && /^\d+$/.test(cleanDz)) {
    parts.push(`dz:${cleanDz}`);
  }
  return parts.length > 0 ? parts.join('|') : null;
}

function getBackupSourcePairKey(source: BattleBackupSource): string | null {
  const itId =
    source.itunesId ?? (source.provider === 'itunes' ? source.externalId : undefined);
  const dzId =
    source.deezerId ?? (source.provider === 'deezer' ? source.externalId : undefined);
  return buildHydratePairKey(itId, dzId);
}

export function getCompetitorPairKey(competitor: BattleCompetitor): string | null {
  let itId = competitor.provider === 'itunes' ? competitor.externalId : undefined;
  let dzId = competitor.provider === 'deezer' ? competitor.externalId : undefined;
  for (const b of competitor.backupSources) {
    if (!itId && (b.itunesId || b.provider === 'itunes')) {
      itId = b.itunesId ?? b.externalId;
    }
    if (!dzId && (b.deezerId || b.provider === 'deezer')) {
      dzId = b.deezerId ?? b.externalId;
    }
  }
  return buildHydratePairKey(itId, dzId);
}

export function hasPlayableOrHydratableAudio(competitor: BattleCompetitor): boolean {
  if (competitor.previewUrl && competitor.previewUrl.startsWith('https://')) {
    return true;
  }
  if (competitor.itunesPreviewUrl && competitor.itunesPreviewUrl.startsWith('https://')) {
    return true;
  }
  if (competitor.deezerPreviewUrl && competitor.deezerPreviewUrl.startsWith('https://')) {
    return true;
  }
  return getCompetitorPairKey(competitor) !== null;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<{ status: number; data: T | null }> {
  if (signal?.aborted) {
    return { status: 0, data: null };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();

  if (signal) {
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } catch {
    // Never propagate AbortError or network errors as unhandled rejections on unmount
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function fetchAtlasManifest(
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<AtlasManifest | null> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedManifest &&
    cachedManifest.data !== null &&
    now - cachedManifest.fetchedAt < MANIFEST_TTL_MS
  ) {
    return signal?.aborted ? null : cachedManifest.data;
  }

  let inflight = !forceRefresh ? manifestInFlight : null;
  if (!inflight) {
    const isValidManifest = (
      status: number,
      data: AtlasManifest | null,
    ): AtlasManifest | null =>
      status === 200 && data && typeof data === 'object' && typeof data.countries === 'object'
        ? data
        : null;

    const cacheBust = forceRefresh ? `?_t=${Math.floor(now / 60_000)}` : '';
    const url = `${BATTLE_WORKER_BASE}/battle/manifest${cacheBust}`;
    const pending = (async (): Promise<AtlasManifest | null> => {
      const workerRes = await fetchJsonWithTimeout<AtlasManifest>(
        url,
        ATLAS_MANIFEST_TIMEOUT_MS,
        undefined,
      );
      let valid = isValidManifest(workerRes.status, workerRes.data);
      if (!valid) {
        const hfRes = await fetchJsonWithTimeout<AtlasManifest>(
          `${DIRECT_HF_ATLAS_BASE}/manifest.json`,
          ATLAS_MANIFEST_TIMEOUT_MS,
          undefined,
        );
        valid = isValidManifest(hfRes.status, hfRes.data);
      }
      if (valid) {
        cachedManifest = { fetchedAt: Date.now(), data: valid };
      }
      return valid;
    })().finally(() => {
      if (manifestInFlight === pending) {
        manifestInFlight = null;
      }
    });

    manifestInFlight = pending;
    inflight = pending;
  }

  const resolved = await inflight;
  if (signal?.aborted) {
    return null;
  }
  return resolved;
}

export function getCachedAtlasManifest(): AtlasManifest | null {
  if (!cachedManifest || cachedManifest.data === null) return null;
  if (Date.now() - cachedManifest.fetchedAt >= MANIFEST_TTL_MS) return null;
  return cachedManifest.data;
}

export async function fetchAtlasShard(
  type: 'country' | 'genre' | 'global',
  key: string,
  version?: number,
  signal?: AbortSignal,
): Promise<AtlasShardPayload | null> {
  const cleanKey = type === 'country' ? key.trim().toUpperCase() : key.trim().toLowerCase();
  const cacheKey = `${type}:${cleanKey}:${version ?? 'latest'}`;
  const now = Date.now();
  const hit = shardCache.get(cacheKey);
  if (hit && hit.data !== null && now - hit.fetchedAt < SHARD_TTL_MS) {
    return signal?.aborted ? null : hit.data;
  }

  let inflight = shardInFlight.get(cacheKey);
  if (!inflight) {
    const isValidShard = (
      status: number,
      data: AtlasShardPayload | null,
    ): AtlasShardPayload | null =>
      status === 200 &&
      data &&
      typeof data === 'object' &&
      data.artists &&
      data.tracks
        ? data
        : null;

    const url = new URL(`${BATTLE_WORKER_BASE}/battle/shard`);
    url.searchParams.set('type', type);
    url.searchParams.set('key', cleanKey);
    if (typeof version === 'number' && Number.isFinite(version) && version > 0) {
      url.searchParams.set('v', String(Math.floor(version)));
    }

    const directPath =
      type === 'country'
        ? `shards/countries/${cleanKey}.json`
        : type === 'genre'
          ? `shards/genres/${cleanKey}.json`
          : 'shards/global/all.json';

    const pending = (async (): Promise<AtlasShardPayload | null> => {
      const workerRes = await fetchJsonWithTimeout<AtlasShardPayload>(
        url.toString(),
        ATLAS_SHARD_TIMEOUT_MS,
        undefined,
      );
      let valid = isValidShard(workerRes.status, workerRes.data);

      if (!valid) {
        const hfRes = await fetchJsonWithTimeout<AtlasShardPayload>(
          `${DIRECT_HF_ATLAS_BASE}/${directPath}`,
          ATLAS_SHARD_TIMEOUT_MS,
          undefined,
        );
        valid = isValidShard(hfRes.status, hfRes.data);
      }

      if (valid) {
        shardCache.set(cacheKey, { fetchedAt: Date.now(), data: valid });
      }
      return valid;
    })().finally(() => {
      if (shardInFlight.get(cacheKey) === pending) {
        shardInFlight.delete(cacheKey);
      }
    });

    shardInFlight.set(cacheKey, pending);
    inflight = pending;
  }

  const resolved = await inflight;
  if (signal?.aborted) {
    return null;
  }
  return resolved;
}

interface DirectItunesLookupRow {
  trackId?: number | string;
  previewUrl?: string;
}

interface DirectItunesLookupResponse {
  resultCount?: number;
  results?: DirectItunesLookupRow[];
}

const DIRECT_ITUNES_LOOKUP_BATCH_SIZE = 25;

function extractItunesIdFromPairKey(pairKey: string): string | null {
  const match = /(?:^|\|)it:(\d+)(?:\||$)/.exec(pairKey);
  return match ? match[1] : null;
}

/**
 * Direct browser-side batch iTunes Lookup (`ACAO: *`, ~150ms for up to 25 track IDs).
 * Bypasses Cloudflare Worker datacenter throttling on Apple's `/lookup` endpoint.
 */
async function lookupItunesPreviewsDirectBatch(
  itunesIds: readonly string[],
  primaryCountry: string,
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(itunesIds.filter((id) => /^\d+$/.test(id))));
  if (uniqueIds.length === 0) return {};

  const resolvedById: Record<string, string> = {};
  const primaryStorefront =
    /^[A-Z]{2}$/.test(primaryCountry) && primaryCountry !== 'ALL'
      ? primaryCountry.toLowerCase()
      : 'ma';
  const storefronts: string[] = [primaryStorefront];
  for (const fallbackCc of ['us', 'fr']) {
    if (!storefronts.includes(fallbackCc)) {
      storefronts.push(fallbackCc);
    }
  }

  let remaining = uniqueIds;
  for (const storefront of storefronts) {
    if (remaining.length === 0 || signal?.aborted) break;

    const chunks: string[][] = [];
    for (let i = 0; i < remaining.length; i += DIRECT_ITUNES_LOOKUP_BATCH_SIZE) {
      chunks.push(remaining.slice(i, i + DIRECT_ITUNES_LOOKUP_BATCH_SIZE));
    }

    await Promise.all(
      chunks.map(async (chunk) => {
        const url = `https://itunes.apple.com/lookup?id=${chunk.join(',')}&country=${encodeURIComponent(storefront)}`;
        const { status, data } = await fetchJsonWithTimeout<DirectItunesLookupResponse>(
          url,
          2400,
          signal,
        );
        if (status !== 200 || !Array.isArray(data?.results)) return;
        for (const row of data.results) {
          const id = row.trackId !== undefined && row.trackId !== null ? String(row.trackId).trim() : '';
          const preview = row.previewUrl?.trim() ?? '';
          if (id && /^\d+$/.test(id) && preview.startsWith('https://') && !resolvedById[id]) {
            resolvedById[id] = preview;
          }
        }
      }),
    );

    remaining = remaining.filter((id) => !resolvedById[id]);
  }

  return resolvedById;
}

/**
 * Hydrates track ID pairs (`it:123|dz:456`) by running Direct Browser Batch iTunes Lookup
 * (`itunes.apple.com/lookup`, `ACAO: *`) in parallel with Worker `/battle/hydrate`.
 * Never persists perishable Deezer preview URLs to localStorage.
 */
export async function hydratePairIdsViaWorker(
  pairKeys: readonly string[],
  signal?: AbortSignal,
  countryCode?: string,
): Promise<Record<string, HydratedPreviewEntry>> {
  const now = Date.now();
  const out: Record<string, HydratedPreviewEntry> = {};
  const missing: string[] = [];
  const cleanCountry = (countryCode || '').trim().toUpperCase();
  const validCountry = /^[A-Z]{2}$/.test(cleanCountry) ? cleanCountry : '';

  for (const rawKey of pairKeys) {
    const key = rawKey.trim();
    if (!key) continue;
    const cached = previewMemoryCache.get(key);
    if (cached && cached.expiresAt > now) {
      out[key] = cached.entry;
    } else if (!missing.includes(key)) {
      missing.push(key);
    }
  }

  if (missing.length === 0) {
    return out;
  }

  // Separate direct-lookup-eligible it:<id> keys from dz-only keys
  const itunesIdToPairKeys = new Map<string, string[]>();
  const itunesIds: string[] = [];
  const dzOnlyKeys: string[] = [];

  for (const key of missing) {
    const itunesId = extractItunesIdFromPairKey(key);
    if (itunesId) {
      const list = itunesIdToPairKeys.get(itunesId);
      if (list) {
        list.push(key);
      } else {
        itunesIdToPairKeys.set(itunesId, [key]);
        itunesIds.push(itunesId);
      }
    } else if (/(?:^|\|)dz:\d+(?:$|\|)/.test(key)) {
      dzOnlyKeys.push(key);
    }
  }

  const runWorkerHydrate = async (
    keysToHydrate: readonly string[],
  ): Promise<Record<string, HydratedPreviewEntry>> => {
    const workerOut: Record<string, HydratedPreviewEntry> = {};
    for (let i = 0; i < keysToHydrate.length; i += 16) {
      if (signal?.aborted) break;
      const chunk = keysToHydrate.slice(i, i + 16);
      const countryParam = validCountry ? `&country=${encodeURIComponent(validCountry)}` : '';
      const url = `${BATTLE_WORKER_BASE}/battle/hydrate?ids=${encodeURIComponent(chunk.join(','))}${countryParam}`;
      const { status, data } = await fetchJsonWithTimeout<HydrateWorkerResponse>(
        url,
        4800,
        signal,
      );
      if (status === 200 && data?.ok && data.resolved) {
        for (const [k, entry] of Object.entries(data.resolved)) {
          if (
            entry &&
            typeof entry.previewUrl === 'string' &&
            entry.previewUrl.startsWith('https://') &&
            (entry.provider === 'itunes' || entry.provider === 'deezer')
          ) {
            workerOut[k] = entry;
          }
        }
      }
    }
    return workerOut;
  };

  // Start Worker immediately ONLY for dz-only keys (never block fast ~150ms direct iTunes results)
  const dzWorkerPromise =
    dzOnlyKeys.length > 0
      ? runWorkerHydrate(dzOnlyKeys)
      : Promise.resolve<Record<string, HydratedPreviewEntry>>({});

  // Run fast direct browser iTunes batch lookup (~150ms, 2.4s timeout per storefront)
  const directItunesResolved =
    itunesIds.length > 0
      ? await lookupItunesPreviewsDirectBatch(itunesIds, validCountry || 'MA', signal)
      : {};

  // Apply Direct Browser iTunes results immediately
  for (const [itunesId, previewUrl] of Object.entries(directItunesResolved)) {
    const mappedKeys = itunesIdToPairKeys.get(itunesId);
    if (!mappedKeys) continue;
    for (const pairKey of mappedKeys) {
      const entry: HydratedPreviewEntry = {
        previewUrl,
        provider: 'itunes',
        itunesPreviewUrl: previewUrl,
      };
      out[pairKey] = entry;
      previewMemoryCache.set(pairKey, {
        expiresAt: Date.now() + ITUNES_PREVIEW_CACHE_TTL_MS,
        entry,
      });
    }
  }

  // Only invoke Worker /battle/hydrate for it:<id> keys that direct iTunes lookup did not resolve
  const unresolvedItunesKeys = missing.filter(
    (key) => !out[key] && !dzOnlyKeys.includes(key),
  );

  const [dzWorkerResolved, fallbackWorkerResolved] = await Promise.all([
    dzWorkerPromise,
    unresolvedItunesKeys.length > 0
      ? runWorkerHydrate(unresolvedItunesKeys)
      : Promise.resolve<Record<string, HydratedPreviewEntry>>({}),
  ]);

  for (const resolvedMap of [dzWorkerResolved, fallbackWorkerResolved]) {
    for (const [k, entry] of Object.entries(resolvedMap)) {
      if (out[k]?.previewUrl?.startsWith('https://')) {
        const merged: HydratedPreviewEntry = {
          ...out[k],
          deezerPreviewUrl:
            out[k].deezerPreviewUrl ??
            (entry.provider === 'deezer' ? entry.previewUrl : entry.deezerPreviewUrl),
        };
        out[k] = merged;
        previewMemoryCache.set(k, {
          expiresAt: Date.now() + ITUNES_PREVIEW_CACHE_TTL_MS,
          entry: merged,
        });
      } else {
        out[k] = { ...entry };
        const ttl =
          entry.provider === 'itunes'
            ? ITUNES_PREVIEW_CACHE_TTL_MS
            : DEEZER_PREVIEW_CACHE_TTL_MS;
        previewMemoryCache.set(k, { expiresAt: Date.now() + ttl, entry: out[k] });
      }
    }
  }

  return out;
}

interface DirectItunesSearchRow {
  artistName?: string;
  trackName?: string;
  previewUrl?: string;
  trackId?: number;
}

interface DirectItunesSearchResponse {
  resultCount?: number;
  results?: DirectItunesSearchRow[];
}

const DIRECT_ITUNES_NOISE_RE = /\b(karaoke|tribute|cover\s+version|ringtone|8-bit|lullaby|made\s+famous)\b/i;

function normalizeTitleForAudioMatch(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\((?:feat\.?|ft\.?|official|audio|video|lyrics?|clip|hd|hq)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(?:feat\.?|ft\.?|featuring)\b.*$/gi, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeNormalizedSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length >= 3 && longer.includes(shorter)) {
    return 0.92;
  }
  const tokensA = a.split(' ').filter((t) => t.length >= 2);
  const tokensB = b.split(' ').filter((t) => t.length >= 2);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setB = new Set(tokensB);
  let matched = 0;
  for (const tok of tokensA) {
    if (setB.has(tok)) matched += 1;
  }
  const recall = matched / tokensA.length;
  const precision = matched / tokensB.length;
  return (recall * 0.65) + (precision * 0.35);
}

function scoreDirectItunesMatch(
  targetArtist: string,
  targetTitle: string,
  row: DirectItunesSearchRow,
): number {
  const preview = row.previewUrl?.trim() ?? '';
  if (!preview.startsWith('https://')) return 0;

  const rowArtistRaw = row.artistName?.trim() ?? '';
  const rowTitleRaw = row.trackName?.trim() ?? '';
  if (!rowArtistRaw || !rowTitleRaw) return 0;

  if (
    DIRECT_ITUNES_NOISE_RE.test(rowTitleRaw) &&
    !DIRECT_ITUNES_NOISE_RE.test(targetTitle)
  ) {
    return 0;
  }

  const targetLead = normalizeArtistName(extractPrimaryArtistName(targetArtist));
  const rowLead = normalizeArtistName(extractPrimaryArtistName(rowArtistRaw));
  const rowFull = normalizeArtistName(rowArtistRaw);

  if (!targetLead || !rowLead) return 0;

  const artistExact =
    targetLead === rowLead ||
    targetLead === rowFull ||
    (targetLead.length >= 3 && (rowLead.includes(targetLead) || targetLead.includes(rowLead)));
  const artistSim = artistExact
    ? 1
    : computeNormalizedSimilarity(
        normalizeTitleForAudioMatch(extractPrimaryArtistName(targetArtist)),
        normalizeTitleForAudioMatch(extractPrimaryArtistName(rowArtistRaw)),
      );

  if (artistSim < 0.72) return 0;

  const cleanTargetTitle = normalizeTitleForAudioMatch(targetTitle);
  if (!cleanTargetTitle) {
    return artistSim;
  }

  const cleanRowTitle = normalizeTitleForAudioMatch(rowTitleRaw);
  const titleSim = computeNormalizedSimilarity(cleanTargetTitle, cleanRowTitle);
  if (titleSim < 0.62) return 0;

  return artistSim * 0.45 + titleSim * 0.55;
}

/**
 * Direct browser-side iTunes Search CORS fallback when Worker hydration/resolve-audio
 * is unavailable, timed out, or misses regional storefront previews.
 * Sequentially checks [countryCode || 'MA', 'FR', 'US'] and enforces strict
 * normalized artist + title similarity so a mismatched track is never returned.
 */
export async function resolveAudioDirectFromItunesBrowser(
  artistName: string,
  trackTitle: string,
  countryCode?: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const cleanArtist = artistName.trim();
  if (!cleanArtist) return null;
  const cleanTitle = trackTitle.trim();
  const cleanCountry = (countryCode || '').trim().toUpperCase();
  const primaryStorefront =
    /^[A-Z]{2}$/.test(cleanCountry) && cleanCountry !== 'ALL' ? cleanCountry : 'MA';

  const cacheKey = `${primaryStorefront}|${normalizeArtistName(cleanArtist)}|${normalizeTitleForAudioMatch(cleanTitle)}`;
  const cached = directItunesAudioCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const storefronts: string[] = [];
  for (const cc of [primaryStorefront, 'FR', 'US']) {
    if (!storefronts.includes(cc)) storefronts.push(cc);
  }

  const searchTerm = cleanTitle ? `${cleanArtist} ${cleanTitle}` : cleanArtist;

  for (const cc of storefronts) {
    if (signal?.aborted) return null;
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      searchTerm,
    )}&entity=song&limit=6&country=${cc.toLowerCase()}`;
    const { status, data } = await fetchJsonWithTimeout<DirectItunesSearchResponse>(
      url,
      4200,
      signal,
    );
    if (status !== 200 || !Array.isArray(data?.results) || data.results.length === 0) {
      continue;
    }

    let bestScore = 0;
    let bestPreview: string | null = null;
    for (const row of data.results) {
      const score = scoreDirectItunesMatch(cleanArtist, cleanTitle, row);
      if (score > bestScore && row.previewUrl) {
        bestScore = score;
        bestPreview = row.previewUrl.trim();
      }
    }

    if (bestPreview && bestPreview.startsWith('https://')) {
      directItunesAudioCache.set(cacheKey, {
        expiresAt: Date.now() + ITUNES_PREVIEW_CACHE_TTL_MS,
        url: bestPreview,
      });
      return bestPreview;
    }
  }

  directItunesAudioCache.set(cacheKey, {
    expiresAt: Date.now() + 90_000,
    url: null,
  });
  return null;
}

export async function resolveExactAudioViaWorker(
  artistName: string,
  trackTitle: string,
  countryCode?: string,
  signal?: AbortSignal,
): Promise<ResolvedExactAudioEntry | null> {
  const cleanArtist = artistName.trim();
  if (!cleanArtist) return null;
  const cleanTitle = trackTitle.trim();
  const cleanCountry = (countryCode || '').trim().toUpperCase();
  const params = new URLSearchParams();
  params.set('artist', cleanArtist);
  if (cleanTitle) params.set('title', cleanTitle);
  if (/^[A-Z]{2}$/.test(cleanCountry)) params.set('country', cleanCountry);

  const url = `${BATTLE_WORKER_BASE}/battle/resolve-audio?${params.toString()}`;
  const { status, data } = await fetchJsonWithTimeout<ResolveExactAudioWorkerResponse>(
    url,
    5200,
    signal,
  );
  if (
    status === 200 &&
    data?.ok &&
    typeof data.previewUrl === 'string' &&
    data.previewUrl.startsWith('https://') &&
    (data.provider === 'deezer' || data.provider === 'itunes' || data.provider === 'audius')
  ) {
    return {
      previewUrl: data.previewUrl,
      provider: data.provider,
      externalId: data.externalId,
      matchedTitle: data.matchedTitle,
      matchedArtist: data.matchedArtist,
    };
  }

  // Automatic direct browser-side iTunes CORS fallback
  const directPreview = await resolveAudioDirectFromItunesBrowser(
    cleanArtist,
    cleanTitle,
    cleanCountry,
    signal,
  );
  if (directPreview) {
    return {
      previewUrl: directPreview,
      provider: 'itunes',
      matchedArtist: cleanArtist,
      matchedTitle: cleanTitle || undefined,
    };
  }
  return null;
}

export async function fetchArtistPortraitsBatch(
  names: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const now = Date.now();
  const out: Record<string, string> = {};
  const missing: Array<{ raw: string; normKey: string }> = [];
  const seenMissing = new Set<string>();

  for (const rawName of names) {
    const clean = extractPrimaryArtistName(rawName);
    const normKey = normalizeArtistName(clean);
    if (!clean || !normKey) continue;

    const cached = artistPortraitCache.get(normKey);
    if (cached && cached.expiresAt > now) {
      if (cached.url) out[normKey] = cached.url;
      continue;
    }

    if (!seenMissing.has(normKey)) {
      seenMissing.add(normKey);
      missing.push({ raw: clean, normKey });
    }
  }

  for (let i = 0; i < missing.length; i += 16) {
    const chunk = missing.slice(i, i + 16);
    const url = `${BATTLE_WORKER_BASE}/battle/artist-portraits?names=${encodeURIComponent(
      chunk.map((item) => item.raw).join(','),
    )}`;
    const { status, data } = await fetchJsonWithTimeout<ArtistPortraitsWorkerResponse>(
      url,
      3600,
      signal,
    );
    if (status === 200 && data?.ok && data.portraits) {
      for (const item of chunk) {
        const hit = data.portraits[item.normKey];
        const validUrl =
          typeof hit === 'string' &&
          hit.startsWith('https://') &&
          !hit.includes(DEEZER_PLACEHOLDER_HASH)
            ? hit
            : null;
        artistPortraitCache.set(item.normKey, {
          expiresAt: Date.now() + ARTIST_PORTRAIT_CACHE_TTL_MS,
          url: validUrl,
        });
        if (validUrl) {
          out[item.normKey] = validUrl;
        }
      }
    }
  }

  return out;
}

export async function hydrateCompetitorPreviews(
  competitors: readonly BattleCompetitor[],
  signal?: AbortSignal,
): Promise<BattleCompetitor[]> {
  const keyToTargets = new Map<string, BattleCompetitor[]>();
  const sourceKeyToTargets = new Map<string, BattleBackupSource[]>();
  const pairKeySet = new Set<string>();
  const pairKeys: string[] = [];

  const registerPairKey = (pairKey: string): void => {
    if (!pairKeySet.has(pairKey)) {
      pairKeySet.add(pairKey);
      pairKeys.push(pairKey);
    }
  };

  for (const comp of competitors) {
    const hasBothUrls = Boolean(comp.itunesPreviewUrl && comp.deezerPreviewUrl);
    const hasPreviewOnlyAndSingleId =
      Boolean(comp.previewUrl && comp.previewUrl.startsWith('https://')) &&
      !(
        comp.backupSources.some((b) => Boolean(b.itunesId)) &&
        comp.backupSources.some((b) => Boolean(b.deezerId))
      );

    if (!hasBothUrls && !hasPreviewOnlyAndSingleId) {
      const pairKey = getCompetitorPairKey(comp);
      if (pairKey) {
        const list = keyToTargets.get(pairKey);
        if (list) list.push(comp);
        else keyToTargets.set(pairKey, [comp]);
        registerPairKey(pairKey);
      }
    }

    // Hydrate at least the first 3 audition / signature track pills for Artist & Album modes
    const pillSources: BattleBackupSource[] = [
      ...(comp.auditionTracks?.slice(0, 3) ?? []),
      ...(comp.signatureTracks?.slice(0, 3) ?? []),
    ];
    for (const src of pillSources) {
      if (src.previewUrl?.startsWith('https://') && (!src.itunesId || src.itunesPreviewUrl?.startsWith('https://'))) {
        continue;
      }
      const srcKey = getBackupSourcePairKey(src);
      if (!srcKey) continue;
      const list = sourceKeyToTargets.get(srcKey);
      if (list) {
        if (!list.includes(src)) list.push(src);
      } else {
        sourceKeyToTargets.set(srcKey, [src]);
      }
      registerPairKey(srcKey);
    }
  }

  if (pairKeys.length === 0) return [...competitors];
  const dominantCountry = competitors.find((c) => c.countryCode && c.countryCode.length === 2)?.countryCode;
  const hydrated = await hydratePairIdsViaWorker(pairKeys, signal, dominantCountry);

  for (const [pairKey, targets] of keyToTargets.entries()) {
    const entry = hydrated[pairKey];
    if (!entry) continue;
    for (const comp of targets) {
      comp.previewUrl = comp.previewUrl?.startsWith('https://')
        ? comp.previewUrl
        : entry.previewUrl;
      if (entry.itunesPreviewUrl?.startsWith('https://')) {
        comp.itunesPreviewUrl = entry.itunesPreviewUrl;
      } else if (entry.provider === 'itunes') {
        comp.itunesPreviewUrl = entry.previewUrl;
      }
      if (entry.deezerPreviewUrl?.startsWith('https://')) {
        comp.deezerPreviewUrl = entry.deezerPreviewUrl;
      } else if (entry.provider === 'deezer') {
        comp.deezerPreviewUrl = entry.previewUrl;
      }

      if (comp.backupSources[0]) {
        comp.backupSources[0] = {
          ...comp.backupSources[0],
          previewUrl: comp.previewUrl,
          itunesPreviewUrl: comp.itunesPreviewUrl ?? comp.backupSources[0].itunesPreviewUrl,
          deezerPreviewUrl: comp.deezerPreviewUrl ?? comp.backupSources[0].deezerPreviewUrl,
        };
      }
      if (comp.auditionTracks?.[0] && !comp.auditionTracks[0].previewUrl) {
        comp.auditionTracks[0] = {
          ...comp.auditionTracks[0],
          previewUrl: comp.previewUrl,
          itunesPreviewUrl: comp.itunesPreviewUrl,
          deezerPreviewUrl: comp.deezerPreviewUrl,
        };
      }
      if (comp.signatureTracks?.[0] && !comp.signatureTracks[0].previewUrl) {
        comp.signatureTracks[0] = {
          ...comp.signatureTracks[0],
          previewUrl: comp.previewUrl,
          itunesPreviewUrl: comp.itunesPreviewUrl,
          deezerPreviewUrl: comp.deezerPreviewUrl,
        };
      }
    }
  }

  for (const [pairKey, sources] of sourceKeyToTargets.entries()) {
    const entry = hydrated[pairKey];
    if (!entry) continue;
    for (const src of sources) {
      if (!src.previewUrl?.startsWith('https://')) {
        src.previewUrl = entry.previewUrl;
      }
      if (entry.itunesPreviewUrl?.startsWith('https://')) {
        src.itunesPreviewUrl = entry.itunesPreviewUrl;
      } else if (entry.provider === 'itunes') {
        src.itunesPreviewUrl = entry.previewUrl;
      }
      if (entry.deezerPreviewUrl?.startsWith('https://')) {
        src.deezerPreviewUrl = entry.deezerPreviewUrl;
      } else if (entry.provider === 'deezer') {
        src.deezerPreviewUrl = entry.previewUrl;
      }
    }
  }

  // Promote first hydrated audition/signature track to competitor.previewUrl if primary was missing
  for (const comp of competitors) {
    if (comp.previewUrl?.startsWith('https://')) continue;
    const fallbackSrc =
      comp.auditionTracks?.find((s) => s.previewUrl?.startsWith('https://')) ??
      comp.signatureTracks?.find((s) => s.previewUrl?.startsWith('https://'));
    if (fallbackSrc?.previewUrl) {
      comp.previewUrl = fallbackSrc.previewUrl;
      if (fallbackSrc.itunesPreviewUrl) comp.itunesPreviewUrl = fallbackSrc.itunesPreviewUrl;
      if (fallbackSrc.deezerPreviewUrl) comp.deezerPreviewUrl = fallbackSrc.deezerPreviewUrl;
    }
  }

  return [...competitors];
}

export async function hydrateBackupSourcePreview(
  source: BattleBackupSource,
  signal?: AbortSignal,
  countryCode?: string,
): Promise<string | null> {
  if (source.previewUrl && source.previewUrl.startsWith('https://')) {
    return source.previewUrl;
  }
  const pairKey = getBackupSourcePairKey(source);
  if (!pairKey) return null;
  const resolved = await hydratePairIdsViaWorker([pairKey], signal, countryCode);
  const hit = resolved[pairKey];
  if (!hit) return null;
  source.previewUrl = hit.previewUrl;
  if (hit.itunesPreviewUrl) source.itunesPreviewUrl = hit.itunesPreviewUrl;
  if (hit.deezerPreviewUrl) source.deezerPreviewUrl = hit.deezerPreviewUrl;
  return hit.previewUrl;
}

function buildTrackBackupSource(
  trackId: string,
  track: AtlasTrackNode,
  fallbackCover?: string,
): BattleBackupSource {
  const itunesId = coerceAtlasId(track.it);
  const deezerId = coerceAtlasId(track.dz);
  const provider: 'itunes' | 'deezer' = itunesId ? 'itunes' : 'deezer';
  const externalId = itunesId ?? deezerId ?? String(trackId);
  return {
    provider,
    externalId,
    title: String(track.t ?? '').trim(),
    coverUrl: expandAtlasImageToken(track.img, 'cover') ?? fallbackCover,
    itunesId,
    deezerId,
  };
}

function matchesYearWindow(
  year: number | undefined,
  yearFilter?: BattleYearFilter | null,
): boolean {
  if (!yearFilter) return true;
  if (typeof year !== 'number') return false;
  return year >= yearFilter.from && year <= yearFilter.to;
}

function matchesItemStrictGenre(
  itemPrimaryGenre: string | undefined,
  artistGenres: readonly string[],
  targetGenre: string,
  artistName: string,
  countryCode: string,
): boolean {
  const cleanTarget = targetGenre.trim().toLowerCase();
  if (!cleanTarget || cleanTarget === 'all') return true;

  const cleanItemGenre = (itemPrimaryGenre || '').trim();
  const cleanArtistGenres = artistGenres.map((g) => g.trim()).filter(Boolean);

  // Per-item genre takes precedence, while preserving artist genre tags so strict
  // acoustic/traditional/world exclusions still block misclassified older shards.
  const effectivePrimary = cleanItemGenre || cleanArtistGenres[0] || '';
  const allGenres = cleanItemGenre
    ? Array.from(new Set([cleanItemGenre, ...cleanArtistGenres]))
    : cleanArtistGenres;

  if (
    !matchesStrictBattleGenre(
      {
        primaryGenre: effectivePrimary,
        genres: allGenres,
        genreConfidence: effectivePrimary ? 0.95 : 0.25,
        artistName,
        countryCode,
      },
      cleanTarget,
      countryCode,
    )
  ) {
    return false;
  }

  return true;
}

function normalizeFameTier(raw: unknown): BattleFameTier | undefined {
  if (raw === 'S' || raw === 'A' || raw === 'B' || raw === 'C') return raw;
  return undefined;
}

export interface ExpandShardOptions {
  scope: BattleCompetitorScope;
  genreId?: string;
  countryCode?: string;
  yearFilter?: BattleYearFilter | null;
  searchTerm?: string;
}

const MAX_ROTATION_TRACKS_PER_COMPETITOR = 8;

function getTrackDedupTitleKey(title: string): string {
  return normalizeTitleForAudioMatch(title)
    .replace(/\b(?:remix|acoustic|live|radio\s+edit|extended|version|instrumental|sped\s+up|slowed)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Expands a compact relational NL Music Atlas shard into full `BattleCompetitor[]`
 * for `track`, `artist`, or `album` tournament modes.
 */
export function expandShardToCompetitors(
  shard: AtlasShardPayload,
  options: ExpandShardOptions,
): BattleCompetitor[] {
  const scope = options.scope;
  const targetGenre = (options.genreId ?? 'all').trim().toLowerCase();
  const targetCountry = (options.countryCode ?? 'ALL').trim().toUpperCase();
  const searchNeedle = (options.searchTerm ?? '').trim().toLowerCase();
  const isCountryStrict = targetCountry !== 'ALL' && targetCountry.length === 2;
  const isPurifiedV2 = Number(shard.v) >= 2;

  const artists = shard.artists ?? {};
  const albums = shard.albums ?? {};
  const tracks = shard.tracks ?? {};

  const out: BattleCompetitor[] = [];

  const resolveArtistConfidence = (artist: AtlasArtistNode): number =>
    typeof artist.cf === 'number' && Number.isFinite(artist.cf)
      ? artist.cf
      : isPurifiedV2
        ? 0.9
        : 0;

  const artistPassesCountry = (artist: AtlasArtistNode): boolean => {
    const cc = String(artist.cc ?? '').trim().toUpperCase();
    const cf = resolveArtistConfidence(artist);
    if (!isCountryStrict) return true;
    return cc === targetCountry && cf >= 0.75;
  };

  const getArtistGenres = (artist: AtlasArtistNode): string[] => {
    if (Array.isArray(artist.g)) return artist.g;
    if (typeof artist.g === 'string' && artist.g) return [artist.g];
    return [];
  };

  const itemPassesGenre = (
    itemGenre: string | undefined,
    artistGenres: readonly string[],
    artistName: string,
    ccUpper: string,
  ): boolean => {
    if (targetGenre === 'all') return true;
    const cleanItemGenre = (itemGenre || '').trim().toLowerCase();
    const cleanArtistPrimary = (artistGenres[0] || '').trim().toLowerCase();
    if (
      isPurifiedV2 &&
      (cleanItemGenre === targetGenre || (!cleanItemGenre && cleanArtistPrimary === targetGenre))
    ) {
      return true;
    }
    return matchesItemStrictGenre(itemGenre, artistGenres, targetGenre, artistName, ccUpper);
  };

  if (scope === 'track') {
    for (const [tid, track] of Object.entries(tracks)) {
      const artist = artists[track.a];
      if (!artist || !artistPassesCountry(artist)) continue;
      const trackIt = coerceAtlasId(track.it);
      const trackDz = coerceAtlasId(track.dz);
      if (!trackIt && !trackDz) continue;

      const artistCc = String(artist.cc ?? '').trim().toUpperCase();
      const trackTitle = String(track.t ?? '').trim();
      const artistNameRaw = String(artist.n ?? '').trim();
      if (!artistNameRaw || !trackTitle) continue;

      const artistGenres = getArtistGenres(artist);
      if (!itemPassesGenre(track.g, artistGenres, artistNameRaw, artistCc)) {
        continue;
      }
      if (!matchesYearWindow(track.y, options.yearFilter)) continue;

      if (
        searchNeedle &&
        !trackTitle.toLowerCase().includes(searchNeedle) &&
        !artistNameRaw.toLowerCase().includes(searchNeedle)
      ) {
        continue;
      }

      const album = track.al ? albums[track.al] : undefined;
      const primaryArtistName = extractPrimaryArtistName(artistNameRaw) || artistNameRaw;
      const artistPortraitUrl = expandAtlasImageToken(artist.img, 'artist');
      const coverUrl =
        expandAtlasImageToken(track.img, 'cover') ??
        expandAtlasImageToken(album?.img, 'cover') ??
        artistPortraitUrl;
      const primarySource = buildTrackBackupSource(tid, track, coverUrl);
      const badge = resolveCityLineBadge(artistCc);
      const collab = Boolean(track.isCollab || isCollabTrack(trackTitle, artistNameRaw));

      const candidate = assignInitialNewcomerElo({
        id: `atlas:t:${shard.key}:${tid}`,
        provider: primarySource.provider,
        externalId: primarySource.externalId,
        backupSources: [primarySource],
        competitorType: 'track',
        title: trackTitle,
        artistName: primaryArtistName,
        artistExternalId: coerceAtlasId(artist.dz) ?? coerceAtlasId(artist.it),
        artistPortraitUrl,
        albumTitle: album?.t,
        debutYear: artist.y0,
        releaseYear: track.y ?? album?.y,
        countryCode: artistCc,
        countryConfidence: resolveArtistConfidence(artist),
        coverUrl,
        eloRating: 1500,
        rd: 350,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        votesFor: 0,
        votesAgainst: 0,
        division: 1,
        recentForm: [],
        isActive: true,
        isPinned: false,
        isrc: track.isrc,
        primaryGenre: track.g ?? artistGenres[0] ?? 'pop',
        subgenre: artist.sub,
        fameTier: normalizeFameTier(artist.tier),
        genreConfidence: 0.95,
        popularityIndex: track.pop ?? artist.pop ?? 65,
        isExplicit: track.exp,
        isCollab: collab,
        atlasSource: 'hf_shard',
        lineCode: badge?.lineCode,
        lineColor: badge?.lineColor,
      });

      if (hasPlayableOrHydratableAudio(candidate)) {
        out.push(candidate);
      }
    }
    return out;
  }

  if (scope === 'artist') {
    for (const [aid, artist] of Object.entries(artists)) {
      if (!artistPassesCountry(artist)) continue;
      const artistCc = String(artist.cc ?? '').trim().toUpperCase();
      const artistNameRaw = String(artist.n ?? '').trim();
      if (!artistNameRaw) continue;

      const artistGenres = getArtistGenres(artist);
      if (!itemPassesGenre(artistGenres[0], artistGenres, artistNameRaw, artistCc)) {
        continue;
      }

      const primaryArtistName = extractPrimaryArtistName(artistNameRaw) || artistNameRaw;
      if (searchNeedle && !primaryArtistName.toLowerCase().includes(searchNeedle)) {
        continue;
      }

      // Gather up to 8 distinct signature tracks for round-to-round rotation, prioritizing solo hits over collabs
      const sigIds = Array.isArray(artist.sig) ? artist.sig : [];
      const candidateTrackIds = [
        ...sigIds,
        ...Object.entries(tracks)
          .filter(([tid, tr]) => tr.a === aid && !sigIds.includes(tid))
          .sort((a, b) => {
            const aCollab = a[1].isCollab || isCollabTrack(String(a[1].t ?? '')) ? 1 : 0;
            const bCollab = b[1].isCollab || isCollabTrack(String(b[1].t ?? '')) ? 1 : 0;
            if (aCollab !== bCollab) return aCollab - bCollab;
            return (b[1].pop ?? 0) - (a[1].pop ?? 0);
          })
          .map(([tid]) => tid),
      ];

      const seenTrackKeys = new Set<string>();
      const auditionSources: BattleBackupSource[] = [];
      let leadTrack: AtlasTrackNode | undefined;
      for (const tid of candidateTrackIds) {
        const tr = tracks[tid];
        if (!tr) continue;
        const trIt = coerceAtlasId(tr.it);
        const trDz = coerceAtlasId(tr.dz);
        if (!trIt && !trDz) continue;
        const idKey = trIt ? `it:${trIt}` : trDz ? `dz:${trDz}` : `tid:${tid}`;
        const titleKey = getTrackDedupTitleKey(String(tr.t ?? ''));
        if (
          seenTrackKeys.has(`tid:${tid}`) ||
          seenTrackKeys.has(idKey) ||
          (titleKey && seenTrackKeys.has(`title:${titleKey}`))
        ) {
          continue;
        }
        seenTrackKeys.add(`tid:${tid}`);
        seenTrackKeys.add(idKey);
        if (titleKey) seenTrackKeys.add(`title:${titleKey}`);
        if (!leadTrack) leadTrack = tr;
        auditionSources.push(buildTrackBackupSource(tid, tr));
        if (auditionSources.length >= MAX_ROTATION_TRACKS_PER_COMPETITOR) break;
      }

      if (!leadTrack || auditionSources.length === 0) continue;
      const effectiveYear = artist.y0 ?? leadTrack.y;
      if (!matchesYearWindow(effectiveYear, options.yearFilter)) continue;

      const artistPortraitUrl = expandAtlasImageToken(artist.img, 'artist');
      const fallbackTrackCover = expandAtlasImageToken(leadTrack.img, 'cover');
      const primarySource = auditionSources[0];

      const candidate = assignInitialNewcomerElo({
        id: `atlas:a:${shard.key}:${aid}`,
        provider: primarySource.provider,
        externalId: primarySource.externalId,
        backupSources: auditionSources,
        signatureTracks: auditionSources,
        auditionTracks: auditionSources.slice(0, 3),
        competitorType: 'artist',
        title: primaryArtistName,
        artistName: primaryArtistName,
        artistExternalId: coerceAtlasId(artist.dz) ?? coerceAtlasId(artist.it),
        artistPortraitUrl,
        debutYear: artist.y0,
        releaseYear: effectiveYear,
        countryCode: artistCc,
        countryConfidence: resolveArtistConfidence(artist),
        coverUrl: artistPortraitUrl ?? fallbackTrackCover,
        eloRating: 1500,
        rd: 350,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        votesFor: 0,
        votesAgainst: 0,
        division: 1,
        recentForm: [],
        isActive: true,
        isPinned: false,
        primaryGenre: artistGenres[0] ?? leadTrack.g ?? 'pop',
        subgenre: artist.sub,
        fameTier: normalizeFameTier(artist.tier),
        genreConfidence: 0.95,
        popularityIndex: artist.pop ?? leadTrack.pop ?? 70,
        atlasSource: 'hf_shard',
      });

      if (hasPlayableOrHydratableAudio(candidate)) {
        out.push(candidate);
      }
    }
    return out;
  }

  // scope === 'album'
  const tracksByAlbumId = new Map<string, Array<[string, AtlasTrackNode]>>();
  for (const [tid, tr] of Object.entries(tracks)) {
    if (!tr.al) continue;
    const list = tracksByAlbumId.get(tr.al);
    if (list) list.push([tid, tr]);
    else tracksByAlbumId.set(tr.al, [[tid, tr]]);
  }

  for (const [alid, album] of Object.entries(albums)) {
    const artist = artists[album.a];
    if (!artist || !artistPassesCountry(artist)) continue;

    const artistCc = String(artist.cc ?? '').trim().toUpperCase();
    const artistNameRaw = String(artist.n ?? '').trim();
    const albumTitleRaw = String(album.t ?? '').trim();
    if (!artistNameRaw || !albumTitleRaw) continue;

    // Strictly reject singles and releases under 4 tracks in Albums/EPs mode
    if (!isValidAlbumOrEp(albumTitleRaw, album.tc, album.rt)) continue;

    const artistGenres = getArtistGenres(artist);
    if (!itemPassesGenre(album.g, artistGenres, artistNameRaw, artistCc)) {
      continue;
    }
    if (!matchesYearWindow(album.y, options.yearFilter)) continue;

    if (
      searchNeedle &&
      !albumTitleRaw.toLowerCase().includes(searchNeedle) &&
      !artistNameRaw.toLowerCase().includes(searchNeedle)
    ) {
      continue;
    }

    const linkedAlbumTrackIds = (tracksByAlbumId.get(alid) ?? [])
      .sort((a, b) => (b[1].pop ?? 0) - (a[1].pop ?? 0))
      .map(([tid]) => tid);

    const audIds = [
      ...(album.lead ? [album.lead] : []),
      ...(Array.isArray(album.aud) ? album.aud : []),
      ...linkedAlbumTrackIds,
    ];
    const seenTrackKeys = new Set<string>();
    const auditionSources: BattleBackupSource[] = [];
    for (const tid of audIds) {
      const tr = tracks[tid];
      if (!tr) continue;
      const trIt = coerceAtlasId(tr.it);
      const trDz = coerceAtlasId(tr.dz);
      if (!trIt && !trDz) continue;
      const idKey = trIt ? `it:${trIt}` : trDz ? `dz:${trDz}` : `tid:${tid}`;
      const titleKey = getTrackDedupTitleKey(String(tr.t ?? ''));
      if (
        seenTrackKeys.has(`tid:${tid}`) ||
        seenTrackKeys.has(idKey) ||
        (titleKey && seenTrackKeys.has(`title:${titleKey}`))
      ) {
        continue;
      }
      seenTrackKeys.add(`tid:${tid}`);
      seenTrackKeys.add(idKey);
      if (titleKey) seenTrackKeys.add(`title:${titleKey}`);
      auditionSources.push(buildTrackBackupSource(tid, tr));
      if (auditionSources.length >= MAX_ROTATION_TRACKS_PER_COMPETITOR) break;
    }
    if (auditionSources.length === 0) continue;

    const primaryArtistName = extractPrimaryArtistName(artistNameRaw) || artistNameRaw;
    const artistPortraitUrl = expandAtlasImageToken(artist.img, 'artist');
    const coverUrl =
      expandAtlasImageToken(album.img, 'cover') ??
      auditionSources[0].coverUrl ??
      artistPortraitUrl;
    const primarySource = auditionSources[0];

    const candidate = assignInitialNewcomerElo({
      id: `atlas:al:${shard.key}:${alid}`,
      provider: primarySource.provider,
      externalId: primarySource.externalId,
      backupSources: auditionSources,
      signatureTracks: auditionSources,
      auditionTracks: auditionSources.slice(0, 3),
      competitorType: 'album',
      title: albumTitleRaw,
      artistName: primaryArtistName,
      artistExternalId: coerceAtlasId(artist.dz) ?? coerceAtlasId(artist.it),
      artistPortraitUrl,
      albumTitle: albumTitleRaw,
      albumTrackCount: album.tc,
      recordType: album.rt,
      debutYear: artist.y0,
      releaseYear: album.y,
      countryCode: artistCc,
      countryConfidence: resolveArtistConfidence(artist),
      coverUrl,
      eloRating: 1500,
      rd: 350,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      votesFor: 0,
      votesAgainst: 0,
      division: 1,
      recentForm: [],
      isActive: true,
      isPinned: false,
      primaryGenre: album.g ?? artistGenres[0] ?? 'pop',
      subgenre: artist.sub,
      fameTier: normalizeFameTier(artist.tier),
      genreConfidence: 0.95,
      popularityIndex: album.pop ?? artist.pop ?? 68,
      atlasSource: 'hf_shard',
    });

    if (hasPlayableOrHydratableAudio(candidate)) {
      out.push(candidate);
    }
  }

  return out;
}

export const musicAtlasCatalogProvider: BattleCatalogProvider = {
  id: 'atlas',
  priority: 200,

  async fetchCatalog(query: BattleCatalogQuery): Promise<BattleCompetitor[]> {
    const country = (query.countryCode || 'ALL').trim().toUpperCase();
    const genre = (query.genreId || 'all').trim().toLowerCase();
    const manifest = await fetchAtlasManifest(query.signal);
    const version = manifest?.v;

    let shard: AtlasShardPayload | null = null;
    if (country !== 'ALL' && country.length === 2) {
      if (manifest && !manifest.countries[country]) {
        return [];
      }
      shard = await fetchAtlasShard('country', country, version, query.signal);
    } else if (genre !== 'all') {
      shard = await fetchAtlasShard('genre', genre, version, query.signal);
    } else {
      shard = await fetchAtlasShard('global', 'all', version, query.signal);
    }

    if (!shard) return [];

    return expandShardToCompetitors(shard, {
      scope: query.scope,
      genreId: genre,
      countryCode: country,
      yearFilter: query.yearFilter,
      searchTerm: query.searchTerm,
    });
  },

  async resolveFreshPreview(
    competitor: BattleCompetitor,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const pairKey = getCompetitorPairKey(competitor);
    if (!pairKey) return null;
    const resolved = await hydratePairIdsViaWorker([pairKey], signal, competitor.countryCode);
    return resolved[pairKey]?.previewUrl ?? null;
  },
};
