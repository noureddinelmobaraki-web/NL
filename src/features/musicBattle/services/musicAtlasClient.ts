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
  BattleCompetitor,
  BattleCompetitorScope,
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

export interface AtlasManifest {
  v: number;
  dataset?: string;
  generatedAt: string;
  countries: Record<string, AtlasManifestCountryStats>;
  genres: Record<string, { artists: number; albums: number; tracks: number }>;
  global: { artists: number; albums: number; tracks: number };
}

export interface AtlasArtistNode {
  n: string;
  cc: string;
  cf: number;
  dz?: string;
  it?: string;
  img?: string;
  g?: string[];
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
  dz?: string;
  it?: string;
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
  dz?: string;
  it?: string;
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
const MANIFEST_TTL_MS = 10 * 60 * 1000;
const SHARD_TTL_MS = 30 * 60 * 1000;
const ITUNES_PREVIEW_CACHE_TTL_MS = 20 * 60 * 1000;
const DEEZER_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const ARTIST_PORTRAIT_CACHE_TTL_MS = 60 * 60 * 1000;

let cachedManifest: { fetchedAt: number; data: AtlasManifest | null } | null = null;
let manifestInFlight: Promise<AtlasManifest | null> | null = null;

const shardCache = new Map<string, { fetchedAt: number; data: AtlasShardPayload | null }>();
const previewMemoryCache = new Map<string, { expiresAt: number; entry: HydratedPreviewEntry }>();
const directItunesAudioCache = new Map<string, { expiresAt: number; url: string | null }>();
const artistPortraitCache = new Map<string, { expiresAt: number; url: string | null }>();

export function clearMusicAtlasCache(): void {
  cachedManifest = null;
  manifestInFlight = null;
  shardCache.clear();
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

export function buildHydratePairKey(
  itunesId?: string,
  deezerId?: string,
): string | null {
  const parts: string[] = [];
  if (itunesId && /^\d+$/.test(itunesId.trim())) {
    parts.push(`it:${itunesId.trim()}`);
  }
  if (deezerId && /^\d+$/.test(deezerId.trim())) {
    parts.push(`dz:${deezerId.trim()}`);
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
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) {
      return { status: res.status, data: null };
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  } catch (err) {
    if (signal?.aborted) throw err;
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
  if (!forceRefresh && cachedManifest && now - cachedManifest.fetchedAt < MANIFEST_TTL_MS) {
    return cachedManifest.data;
  }
  if (!forceRefresh && manifestInFlight) {
    return manifestInFlight;
  }

  const url = `${BATTLE_WORKER_BASE}/battle/manifest`;
  manifestInFlight = fetchJsonWithTimeout<AtlasManifest>(url, 4500, signal)
    .then(({ status, data }) => {
      const valid =
        status === 200 && data && typeof data === 'object' && typeof data.countries === 'object'
          ? data
          : null;
      cachedManifest = { fetchedAt: Date.now(), data: valid };
      return valid;
    })
    .finally(() => {
      manifestInFlight = null;
    });

  return manifestInFlight;
}

export function getCachedAtlasManifest(): AtlasManifest | null {
  if (!cachedManifest) return null;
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
  if (hit && now - hit.fetchedAt < SHARD_TTL_MS) {
    return hit.data;
  }

  const url = new URL(`${BATTLE_WORKER_BASE}/battle/shard`);
  url.searchParams.set('type', type);
  url.searchParams.set('key', cleanKey);
  if (typeof version === 'number' && Number.isFinite(version) && version > 0) {
    url.searchParams.set('v', String(Math.floor(version)));
  }

  const { status, data } = await fetchJsonWithTimeout<AtlasShardPayload>(
    url.toString(),
    5500,
    signal,
  );
  const valid =
    status === 200 &&
    data &&
    typeof data === 'object' &&
    data.artists &&
    data.tracks
      ? data
      : null;
  shardCache.set(cacheKey, { fetchedAt: Date.now(), data: valid });
  return valid;
}

/**
 * Hydrates up to 16 track ID pairs (`it:123|dz:456`) via Worker `/battle/hydrate`.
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

  for (let i = 0; i < missing.length; i += 16) {
    const chunk = missing.slice(i, i + 16);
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
          out[k] = entry;
          const ttl =
            entry.provider === 'itunes'
              ? ITUNES_PREVIEW_CACHE_TTL_MS
              : DEEZER_PREVIEW_CACHE_TTL_MS;
          previewMemoryCache.set(k, { expiresAt: Date.now() + ttl, entry });
        }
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
  const pairKeys: string[] = [];

  for (const comp of competitors) {
    const hasBothUrls = Boolean(comp.itunesPreviewUrl && comp.deezerPreviewUrl);
    if (hasBothUrls) continue;
    const hasPreviewOnlyAndSingleId =
      Boolean(comp.previewUrl && comp.previewUrl.startsWith('https://')) &&
      !(
        comp.backupSources.some((b) => Boolean(b.itunesId)) &&
        comp.backupSources.some((b) => Boolean(b.deezerId))
      );
    if (hasPreviewOnlyAndSingleId) continue;

    const pairKey = getCompetitorPairKey(comp);
    if (!pairKey) continue;
    if (!keyToTargets.has(pairKey)) {
      keyToTargets.set(pairKey, [comp]);
      pairKeys.push(pairKey);
    } else {
      keyToTargets.get(pairKey)!.push(comp);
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
  const provider: 'itunes' | 'deezer' = track.it ? 'itunes' : 'deezer';
  const externalId = track.it ?? track.dz ?? trackId;
  return {
    provider,
    externalId,
    title: track.t,
    coverUrl: expandAtlasImageToken(track.img, 'cover') ?? fallbackCover,
    itunesId: track.it,
    deezerId: track.dz,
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

export interface ExpandShardOptions {
  scope: BattleCompetitorScope;
  genreId?: string;
  countryCode?: string;
  yearFilter?: BattleYearFilter | null;
  searchTerm?: string;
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

  const artists = shard.artists ?? {};
  const albums = shard.albums ?? {};
  const tracks = shard.tracks ?? {};

  const out: BattleCompetitor[] = [];

  const artistPassesCountry = (artist: AtlasArtistNode): boolean => {
    const cc = (artist.cc || '').trim().toUpperCase();
    const cf = typeof artist.cf === 'number' ? artist.cf : 0;
    if (!isCountryStrict) return true;
    return cc === targetCountry && cf >= 0.75;
  };

  if (scope === 'track') {
    for (const [tid, track] of Object.entries(tracks)) {
      const artist = artists[track.a];
      if (!artist || !artistPassesCountry(artist)) continue;
      if (!track.it && !track.dz) continue;

      const artistGenres = Array.isArray(artist.g) ? artist.g : [];
      if (
        !matchesItemStrictGenre(
          track.g,
          artistGenres,
          targetGenre,
          artist.n,
          artist.cc.toUpperCase(),
        )
      ) {
        continue;
      }
      if (!matchesYearWindow(track.y, options.yearFilter)) continue;

      if (
        searchNeedle &&
        !track.t.toLowerCase().includes(searchNeedle) &&
        !artist.n.toLowerCase().includes(searchNeedle)
      ) {
        continue;
      }

      const album = track.al ? albums[track.al] : undefined;
      const primaryArtistName = extractPrimaryArtistName(artist.n) || artist.n;
      const artistPortraitUrl = expandAtlasImageToken(artist.img, 'artist');
      const coverUrl =
        expandAtlasImageToken(track.img, 'cover') ??
        expandAtlasImageToken(album?.img, 'cover') ??
        artistPortraitUrl;
      const primarySource = buildTrackBackupSource(tid, track, coverUrl);
      const badge = resolveCityLineBadge(artist.cc);
      const collab = Boolean(track.isCollab || isCollabTrack(track.t, artist.n));

      const candidate = assignInitialNewcomerElo({
        id: `atlas:t:${shard.key}:${tid}`,
        provider: primarySource.provider,
        externalId: primarySource.externalId,
        backupSources: [primarySource],
        competitorType: 'track',
        title: track.t,
        artistName: primaryArtistName,
        artistExternalId: artist.dz ?? artist.it,
        artistPortraitUrl,
        albumTitle: album?.t,
        debutYear: artist.y0,
        releaseYear: track.y ?? album?.y,
        countryCode: artist.cc.toUpperCase(),
        countryConfidence: artist.cf,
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
        primaryGenre: track.g ?? artist.g?.[0] ?? 'pop',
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
      const artistGenres = Array.isArray(artist.g) ? artist.g : [];
      if (
        !matchesItemStrictGenre(
          artistGenres[0],
          artistGenres,
          targetGenre,
          artist.n,
          artist.cc.toUpperCase(),
        )
      ) {
        continue;
      }

      const primaryArtistName = extractPrimaryArtistName(artist.n) || artist.n;
      if (searchNeedle && !primaryArtistName.toLowerCase().includes(searchNeedle)) {
        continue;
      }

      // Gather up to 5 signature tracks for round-to-round rotation, prioritizing solo hits over collabs
      const sigIds = Array.isArray(artist.sig) ? artist.sig : [];
      const candidateTrackIds = [
        ...sigIds,
        ...Object.entries(tracks)
          .filter(([tid, tr]) => tr.a === aid && !sigIds.includes(tid))
          .sort((a, b) => {
            const aCollab = a[1].isCollab || isCollabTrack(a[1].t) ? 1 : 0;
            const bCollab = b[1].isCollab || isCollabTrack(b[1].t) ? 1 : 0;
            if (aCollab !== bCollab) return aCollab - bCollab;
            return (b[1].pop ?? 0) - (a[1].pop ?? 0);
          })
          .map(([tid]) => tid),
      ];

      const auditionSources: BattleBackupSource[] = [];
      let leadTrack: AtlasTrackNode | undefined;
      for (const tid of candidateTrackIds) {
        const tr = tracks[tid];
        if (!tr || (!tr.it && !tr.dz)) continue;
        if (!leadTrack) leadTrack = tr;
        auditionSources.push(buildTrackBackupSource(tid, tr));
        if (auditionSources.length >= 5) break;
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
        artistExternalId: artist.dz ?? artist.it,
        artistPortraitUrl,
        debutYear: artist.y0,
        releaseYear: effectiveYear,
        countryCode: artist.cc.toUpperCase(),
        countryConfidence: artist.cf,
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
  for (const [alid, album] of Object.entries(albums)) {
    const artist = artists[album.a];
    if (!artist || !artistPassesCountry(artist)) continue;

    // Strictly reject singles and releases under 4 tracks in Albums/EPs mode
    if (!isValidAlbumOrEp(album.t, album.tc, album.rt)) continue;

    const artistGenres = Array.isArray(artist.g) ? artist.g : [];
    if (
      !matchesItemStrictGenre(
        album.g,
        artistGenres,
        targetGenre,
        artist.n,
        artist.cc.toUpperCase(),
      )
    ) {
      continue;
    }
    if (!matchesYearWindow(album.y, options.yearFilter)) continue;

    if (
      searchNeedle &&
      !album.t.toLowerCase().includes(searchNeedle) &&
      !artist.n.toLowerCase().includes(searchNeedle)
    ) {
      continue;
    }

    const audIds = [
      ...(album.lead ? [album.lead] : []),
      ...(Array.isArray(album.aud) ? album.aud : []),
    ];
    const seenTids = new Set<string>();
    const auditionSources: BattleBackupSource[] = [];
    for (const tid of audIds) {
      if (seenTids.has(tid)) continue;
      seenTids.add(tid);
      const tr = tracks[tid];
      if (!tr || (!tr.it && !tr.dz)) continue;
      auditionSources.push(buildTrackBackupSource(tid, tr));
      if (auditionSources.length >= 5) break;
    }
    if (auditionSources.length === 0) continue;

    const primaryArtistName = extractPrimaryArtistName(artist.n) || artist.n;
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
      title: album.t,
      artistName: primaryArtistName,
      artistExternalId: artist.dz ?? artist.it,
      artistPortraitUrl,
      albumTitle: album.t,
      albumTrackCount: album.tc,
      recordType: album.rt,
      debutYear: artist.y0,
      releaseYear: album.y,
      countryCode: artist.cc.toUpperCase(),
      countryConfidence: artist.cf,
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
      primaryGenre: album.g ?? artist.g?.[0] ?? 'pop',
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
