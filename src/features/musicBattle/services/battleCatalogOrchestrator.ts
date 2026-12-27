import { FALLBACK_BATTLE_COUNTRIES, getCachedBattleCountries } from '../data/countryRegistry';
import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import {
  extractPrimaryArtistName,
  getFameTierRank,
  isCollabTrack,
  isNonMusicExcludedEntry,
  matchesStrictBattleGenre,
  normalizeArtistName,
} from '../selection';
import type { BattleBracketSize, BattleCompetitor, BattleCompetitorScope } from '../types/battleTypes';
import {
  resolveBatchPreviewsViaWorker,
  workerHybridCatalogProvider,
} from './battleApiClient';
import type {
  BattleCatalogProvider,
  BattleCatalogQuery,
  BattleCatalogResult,
} from './battleCatalogTypes';
import {
  fetchItunesCatalogWithMeta,
  itunesGlobalCatalogProvider,
} from './itunesGlobalCatalogProvider';
import {
  fetchArtistPortraitsBatch,
  hydrateCompetitorPreviews,
  musicAtlasCatalogProvider,
} from './musicAtlasClient';
import {
  loadSharatAnimeOstCompetitors,
  openverseArchiveFallbackProvider,
} from './openverseArchiveFallbackProvider';

const MIN_PLAYABLE_ROSTER_THRESHOLD = 8;
const MIN_VERIFIED_COUNTRY_CONFIDENCE = 0.75;
const ORCHESTRATOR_CACHE_TTL_MS = 15 * 60 * 1000;

const providers: BattleCatalogProvider[] = [
  musicAtlasCatalogProvider,
  workerHybridCatalogProvider,
  itunesGlobalCatalogProvider,
  openverseArchiveFallbackProvider,
];
const inFlightRequests = new Map<string, Promise<BattleCatalogResult>>();
const recentResultsCache = new Map<string, BattleCatalogResult>();

function sortProviders(): BattleCatalogProvider[] {
  return [...providers].sort((a, b) => b.priority - a.priority);
}

export function registerBattleCatalogProvider(provider: BattleCatalogProvider): void {
  const existingIdx = providers.findIndex((p) => p.id === provider.id);
  if (existingIdx >= 0) {
    providers[existingIdx] = provider;
  } else {
    providers.push(provider);
  }
}

export function clearBattleCatalogOrchestratorCache(): void {
  recentResultsCache.clear();
  inFlightRequests.clear();
}

function buildQueryKey(query: BattleCatalogQuery): string {
  const yf = query.yearFilter ? `${query.yearFilter.from}-${query.yearFilter.to}` : 'any';
  return [
    query.countryCode.trim().toUpperCase() || 'ALL',
    query.genreId.trim().toLowerCase() || 'all',
    (query.searchTerm ?? '').trim().toLowerCase(),
    query.scope,
    query.limit,
    yf,
  ].join('::');
}

async function runProviderQuery(
  provider: BattleCatalogProvider,
  query: BattleCatalogQuery,
): Promise<{ items: BattleCompetitor[]; fromCache: boolean }> {
  if (provider.id === 'itunes') {
    return fetchItunesCatalogWithMeta(query);
  }
  const items = await provider.fetchCatalog(query);
  return { items, fromCache: false };
}

function balanceRosterByArtistAndCollabCap(
  items: readonly BattleCompetitor[],
  scope: BattleCompetitorScope,
  limit: number,
): BattleCompetitor[] {
  const safeLimit = Math.max(1, limit);
  const maxCollabs = Math.max(1, Math.floor(safeLimit * 0.15));

  // Prioritize solo (non-collab) entries first, then fameTier (S -> A -> B -> C), then popularityIndex descending
  const soloFirst = [...items].sort((a, b) => {
    const aCollab = a.isCollab || isCollabTrack(a.title, a.artistName) ? 1 : 0;
    const bCollab = b.isCollab || isCollabTrack(b.title, b.artistName) ? 1 : 0;
    if (aCollab !== bCollab) return aCollab - bCollab;
    const tierDiff = getFameTierRank(a.fameTier) - getFameTierRank(b.fameTier);
    if (tierDiff !== 0) return tierDiff;
    return (b.popularityIndex ?? 0) - (a.popularityIndex ?? 0);
  });

  const primaryPass: BattleCompetitor[] = [];
  const overflowPass: BattleCompetitor[] = [];
  const seenArtists = new Set<string>();
  let collabCount = 0;

  for (const item of soloFirst) {
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const key = normalizeArtistName(cleanArtist) || item.id;
    const collab = scope === 'track' && Boolean(item.isCollab || isCollabTrack(item.title, item.artistName));

    if (!seenArtists.has(key) && (!collab || collabCount < maxCollabs)) {
      seenArtists.add(key);
      if (collab) collabCount += 1;
      primaryPass.push(item);
    } else {
      overflowPass.push(item);
    }
  }

  if (primaryPass.length >= safeLimit) {
    return primaryPass.slice(0, safeLimit);
  }

  // Only pull from overflow up to maxPerArtist entries per unique artist
  const maxPerArtist = scope === 'artist' ? 1 : 2;
  const artistCounts = new Map<string, number>();
  for (const item of primaryPass) {
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const key = normalizeArtistName(cleanArtist) || item.id;
    artistCounts.set(key, (artistCounts.get(key) ?? 0) + 1);
  }
  const combined = [...primaryPass];
  for (const item of overflowPass) {
    if (combined.length >= safeLimit) break;
    const cleanArtist = extractPrimaryArtistName(item.artistName) || item.artistName;
    const key = normalizeArtistName(cleanArtist) || item.id;
    const count = artistCounts.get(key) ?? 0;
    if (count >= maxPerArtist) continue;
    artistCounts.set(key, count + 1);
    combined.push(item);
  }
  return combined;
}

async function hydrateMissingArtistPortraits(
  competitors: readonly BattleCompetitor[],
  signal?: AbortSignal,
): Promise<void> {
  const missingTargets = competitors.filter((c) => !c.artistPortraitUrl);
  if (missingTargets.length === 0) return;

  try {
    const portraits = await fetchArtistPortraitsBatch(
      missingTargets.slice(0, 32).map((c) => c.artistName),
      signal,
    );
    for (const comp of missingTargets) {
      const key = normalizeArtistName(comp.artistName);
      const url = key ? portraits[key] : undefined;
      if (url && url.startsWith('https://')) {
        comp.artistPortraitUrl = url;
        if (comp.competitorType === 'artist' && !comp.coverUrl) {
          comp.coverUrl = url;
        }
      }
    }
  } catch {
    // Graceful no-op when portrait hydration endpoint is unavailable
  }
}

/**
 * Zero-Leakage Country Gate:
 * When a specific ISO-2 country is selected, admits ONLY competitors whose
 * verified origin matches `countryCode` with `countryConfidence >= 0.75`.
 */
export function filterStrictZeroLeakageCountry(
  items: readonly BattleCompetitor[],
  countryCode: string,
): BattleCompetitor[] {
  const target = countryCode.trim().toUpperCase();
  if (!target || target === 'ALL' || target.length !== 2) {
    return [...items];
  }
  return items.filter((item) => {
    const primary = item.countryCode.trim().toUpperCase();
    const confidence = typeof item.countryConfidence === 'number' ? item.countryConfidence : 0;
    return primary === target && confidence >= MIN_VERIFIED_COUNTRY_CONFIDENCE;
  });
}

function filterToStrictGenre(
  items: readonly BattleCompetitor[],
  genreId: string,
  countryCode: string,
): BattleCompetitor[] {
  const targetGenre = genreId.trim().toLowerCase();
  if (!targetGenre || targetGenre === 'all') {
    return [...items];
  }
  return items.filter((item) =>
    matchesStrictBattleGenre(item, targetGenre, countryCode),
  );
}

function mergeCompetitorRosters(
  primary: readonly BattleCompetitor[],
  fallback: readonly BattleCompetitor[],
  query: BattleCatalogQuery,
): BattleCompetitor[] {
  const combined = [...primary, ...fallback];
  const scoped = buildTrackVsArtistRoster(combined, query.scope);
  return balanceRosterByArtistAndCollabCap(scoped, query.scope, query.limit);
}

function resolveCountryDisplayName(countryCode: string): string {
  const upper = countryCode.trim().toUpperCase();
  const cachedEntry = getCachedBattleCountries().find((c) => c.code === upper);
  if (cachedEntry?.nameEn) return cachedEntry.nameEn;
  const fallbackEntry = FALLBACK_BATTLE_COUNTRIES.find((c) => c.code === upper);
  return fallbackEntry?.nameEn ?? upper;
}

function computeAutoDownsize(
  requestedLimit: number,
  availableCount: number,
  countryCode: string,
): { downsizedBracketSize?: BattleBracketSize; autoDownsizeNotice?: string } {
  if (availableCount < MIN_PLAYABLE_ROSTER_THRESHOLD) {
    return {};
  }
  const desiredBracket: BattleBracketSize =
    requestedLimit >= 128
      ? 128
      : requestedLimit >= 64
        ? 64
        : requestedLimit >= 32
          ? 32
          : requestedLimit >= 16
            ? 16
            : 8;
  if (availableCount >= desiredBracket) {
    return {};
  }
  const downsized: BattleBracketSize =
    availableCount >= 64
      ? 64
      : availableCount >= 32
        ? 32
        : availableCount >= 16
          ? 16
          : 8;
  const label = countryCode !== 'ALL' ? resolveCountryDisplayName(countryCode) : 'this filter';
  return {
    downsizedBracketSize: downsized,
    autoDownsizeNotice: `Adjusted bracket to ${downsized} (${availableCount} verified ${label} contenders available).`,
  };
}

async function executeRosterFetch(query: BattleCatalogQuery): Promise<BattleCatalogResult> {
  const ordered = sortProviders();
  let lastError: unknown = null;
  let partialFallback: BattleCatalogResult | null = null;
  const normalizedGenre = query.genreId.trim().toLowerCase() || 'all';
  const isAnimeOst = normalizedGenre === 'anime_ost';
  const normalizedCountry = query.countryCode.trim().toUpperCase() || 'ALL';
  const isCountrySpecific = normalizedCountry !== 'ALL' && normalizedCountry.length === 2;

  for (const provider of ordered) {
    const applyStrictFilters = (items: readonly BattleCompetitor[]): BattleCompetitor[] => {
      const musicOnly = items.filter(
        (item) => !isNonMusicExcludedEntry(item.title, item.artistName),
      );
      if (provider.id === 'openverse') {
        return musicOnly;
      }
      const countryFiltered = query.searchTerm?.trim()
        ? musicOnly
        : filterStrictZeroLeakageCountry(musicOnly, normalizedCountry);
      return filterToStrictGenre(countryFiltered, normalizedGenre, normalizedCountry);
    };

    try {
      const primaryResult = await runProviderQuery(provider, query);
      let competitors = applyStrictFilters(primaryResult.items);
      let fromCache = primaryResult.fromCache;
      let eraExpandedNotice: string | undefined;

      // Never fall back to foreign countries or genres: relax ONLY the era window.
      if (query.yearFilter && competitors.length < MIN_PLAYABLE_ROSTER_THRESHOLD) {
        const eraRelaxedQuery: BattleCatalogQuery = {
          ...query,
          yearFilter: null,
        };
        try {
          const relaxedResult = await runProviderQuery(provider, eraRelaxedQuery);
          const strictRelaxed = applyStrictFilters(relaxedResult.items);
          if (strictRelaxed.length > 0) {
            const beforeCount = competitors.length;
            competitors = mergeCompetitorRosters(competitors, strictRelaxed, query);
            fromCache = fromCache && relaxedResult.fromCache;
            if (competitors.length > beforeCount) {
              const countryLabel = resolveCountryDisplayName(normalizedCountry);
              eraExpandedNotice = isCountrySpecific
                ? `Expanded era window to keep 100% verified ${countryLabel} artists.`
                : 'Expanded era window to fill this tournament bracket.';
            }
          }
        } catch {
          // Keep strict primary items if era-relaxed lookup fails
        }
      }

      if (
        isAnimeOst &&
        provider.id !== 'openverse' &&
        (!isCountrySpecific || normalizedCountry === 'JP') &&
        competitors.length > 0
      ) {
        const sharatBoost = await loadSharatAnimeOstCompetitors(Math.max(4, query.limit));
        if (sharatBoost.length > 0) {
          const taggedBoost = sharatBoost.map((item) => ({
            ...item,
            countryConfidence: 0.9,
          }));
          competitors = mergeCompetitorRosters(competitors, taggedBoost, query);
        }
      }

      if (
        competitors.length >= MIN_PLAYABLE_ROSTER_THRESHOLD ||
        (provider.priority <= 10 && competitors.length > 0)
      ) {
        // Canonicalize solo artists, enforce 1-per-artist diversity, and cap collabs <= 15%
        competitors = balanceRosterByArtistAndCollabCap(
          buildTrackVsArtistRoster(competitors, query.scope),
          query.scope,
          Math.max(query.limit, competitors.length),
        );

        // Eagerly hydrate first 4 contenders (Duel 1 + Duel 2) & batch-hydrate missing Deezer artist portraits
        await Promise.all([
          provider.id === 'atlas'
            ? hydrateCompetitorPreviews(competitors.slice(0, 4), query.signal)
            : Promise.resolve(),
          provider.id !== 'openverse'
            ? hydrateMissingArtistPortraits(competitors.slice(0, 32), query.signal)
            : Promise.resolve(),
        ]);

        const downsize = computeAutoDownsize(query.limit, competitors.length, normalizedCountry);
        return {
          competitors,
          provider: provider.id,
          fromCache,
          fetchedAt: Date.now(),
          eraExpandedNotice,
          ...downsize,
        };
      }

      if (
        competitors.length > 0 &&
        (!partialFallback || competitors.length > partialFallback.competitors.length)
      ) {
        partialFallback = {
          competitors,
          provider: provider.id,
          fromCache,
          fetchedAt: Date.now(),
          eraExpandedNotice,
          insufficientVerifiedPool: {
            foundCount: competitors.length,
            requiredCount: MIN_PLAYABLE_ROSTER_THRESHOLD,
            countryCode: normalizedCountry,
            genreId: normalizedGenre,
            scope: query.scope,
            hasYearFilter: Boolean(query.yearFilter),
          },
        };
      }
    } catch (error) {
      if (query.signal?.aborted) {
        throw error;
      }
      lastError = error;
    }
  }

  if (partialFallback) {
    return partialFallback;
  }

  return {
    competitors: [],
    provider: ordered[0]?.id ?? 'atlas',
    fromCache: false,
    fetchedAt: Date.now(),
    insufficientVerifiedPool: {
      foundCount: 0,
      requiredCount: MIN_PLAYABLE_ROSTER_THRESHOLD,
      countryCode: normalizedCountry,
      genreId: normalizedGenre,
      scope: query.scope,
      hasYearFilter: Boolean(query.yearFilter),
    },
    ...(lastError && !query.signal?.aborted ? {} : {}),
  };
}

export async function fetchBattleRoster(
  query: BattleCatalogQuery,
): Promise<BattleCatalogResult> {
  const key = buildQueryKey(query);
  const now = Date.now();
  const cached = recentResultsCache.get(key);
  if (cached && now - cached.fetchedAt < ORCHESTRATOR_CACHE_TTL_MS) {
    return {
      ...cached,
      fromCache: true,
    };
  }

  const inFlight = inFlightRequests.get(key);
  if (inFlight) {
    return inFlight;
  }

  const promise = executeRosterFetch(query)
    .then((result) => {
      if (result.competitors.length > 0) {
        recentResultsCache.set(key, result);
      }
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export async function resolveBackupPreviewUrl(
  competitor: BattleCompetitor,
  failedUrl?: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const normalizedFailed = failedUrl?.trim();

  // 1. Check verified dual-source URLs (iTunes & Deezer) on the exact same track first
  const directVerifiedCandidates = [
    competitor.itunesPreviewUrl?.trim(),
    competitor.deezerPreviewUrl?.trim(),
  ];
  for (const candidate of directVerifiedCandidates) {
    if (
      candidate &&
      candidate.startsWith('https://') &&
      candidate !== normalizedFailed
    ) {
      return candidate;
    }
  }

  // 2. Check verified backupSources belonging to this exact competitor
  for (const backup of competitor.backupSources) {
    const candidates = [
      backup.itunesPreviewUrl?.trim(),
      backup.deezerPreviewUrl?.trim(),
      backup.previewUrl?.trim(),
    ];
    for (const candidate of candidates) {
      if (
        candidate &&
        candidate.startsWith('https://') &&
        candidate !== normalizedFailed &&
        candidate !== competitor.previewUrl
      ) {
        return candidate;
      }
    }
  }

  for (const backup of competitor.backupSources) {
    const candidate = backup.previewUrl?.trim();
    if (candidate && candidate.startsWith('https://') && candidate !== normalizedFailed) {
      return candidate;
    }
  }

  // 3. Try Worker /battle/hydrate using exact itunesId / deezerId for this track
  if (musicAtlasCatalogProvider.resolveFreshPreview) {
    const hydrated = await musicAtlasCatalogProvider.resolveFreshPreview(competitor, signal);
    if (hydrated && hydrated !== normalizedFailed) {
      competitor.previewUrl = hydrated;
      return hydrated;
    }
  }

  // 4. Only ask the competitor's own provider (never fall back to Openverse or unrelated generic searches)
  const ordered = sortProviders();
  const matchingProvider = ordered.find((p) => p.id === competitor.provider);
  if (matchingProvider?.resolveFreshPreview) {
    const fresh = await matchingProvider.resolveFreshPreview(competitor, signal);
    if (fresh && fresh !== normalizedFailed) {
      return fresh;
    }
  }

  return null;
}

export async function prewarmBatchPreviewRefresh(
  competitors: readonly BattleCompetitor[],
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const needsHydration = competitors.filter(
    (c) =>
      (!c.previewUrl || !c.previewUrl.startsWith('https://')) &&
      (c.atlasSource === 'hf_shard' ||
        c.backupSources.some((b) => Boolean(b.itunesId || b.deezerId))),
  );
  if (needsHydration.length > 0) {
    await hydrateCompetitorPreviews(needsHydration, signal);
  }

  const targets = competitors.filter(
    (c) => (c.provider === 'deezer' || c.provider === 'itunes') && Boolean(c.externalId),
  );
  if (targets.length === 0) return {};

  const resolvedMap = await resolveBatchPreviewsViaWorker(targets, signal);
  for (const comp of targets) {
    const token = `${comp.provider}:${comp.externalId}`;
    const freshUrl = resolvedMap[token] ?? resolvedMap[comp.id];
    if (freshUrl && freshUrl.startsWith('https://')) {
      comp.previewUrl = freshUrl;
    }
  }
  return resolvedMap;
}
