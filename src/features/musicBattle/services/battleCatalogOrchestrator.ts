import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import type { BattleCompetitor } from '../types/battleTypes';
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
  loadSharatAnimeOstCompetitors,
  openverseArchiveFallbackProvider,
} from './openverseArchiveFallbackProvider';

const MIN_PLAYABLE_ROSTER_THRESHOLD = 8;
const ORCHESTRATOR_CACHE_TTL_MS = 15 * 60 * 1000;

const providers: BattleCatalogProvider[] = [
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

function mergeCompetitorRosters(
  primary: readonly BattleCompetitor[],
  fallback: readonly BattleCompetitor[],
  query: BattleCatalogQuery,
): BattleCompetitor[] {
  const combined = [...primary, ...fallback];
  return buildTrackVsArtistRoster(combined, query.scope).slice(0, Math.max(1, query.limit));
}

async function executeRosterFetch(query: BattleCatalogQuery): Promise<BattleCatalogResult> {
  const ordered = sortProviders();
  let lastError: unknown = null;
  let partialFallback: BattleCatalogResult | null = null;
  const isAnimeOst = query.genreId.trim().toLowerCase() === 'anime_ost';

  for (const provider of ordered) {
    try {
      const primaryResult = await runProviderQuery(provider, query);
      let competitors = primaryResult.items;
      let fromCache = primaryResult.fromCache;

      const isCountrySpecific =
        query.countryCode.trim().toUpperCase() !== 'ALL' &&
        query.countryCode.trim().length === 2;

      if (isCountrySpecific && competitors.length < MIN_PLAYABLE_ROSTER_THRESHOLD) {
        const globalQuery: BattleCatalogQuery = {
          ...query,
          countryCode: 'ALL',
        };
        try {
          const globalResult = await runProviderQuery(provider, globalQuery);
          if (globalResult.items.length > 0) {
            competitors = mergeCompetitorRosters(competitors, globalResult.items, query);
            fromCache = fromCache && globalResult.fromCache;
          }
        } catch {
          // Keep whatever primary items succeeded
        }
      }

      if (isAnimeOst && provider.id !== 'openverse' && competitors.length > 0) {
        const sharatBoost = await loadSharatAnimeOstCompetitors(Math.max(4, query.limit));
        if (sharatBoost.length > 0) {
          competitors = mergeCompetitorRosters(competitors, sharatBoost, query);
        }
      }

      if (competitors.length >= MIN_PLAYABLE_ROSTER_THRESHOLD || (provider.priority <= 10 && competitors.length > 0)) {
        return {
          competitors,
          provider: provider.id,
          fromCache,
          fetchedAt: Date.now(),
        };
      }

      if (competitors.length > 0 && !partialFallback) {
        partialFallback = {
          competitors,
          provider: provider.id,
          fromCache,
          fetchedAt: Date.now(),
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

  if (lastError && !query.signal?.aborted) {
    return {
      competitors: [],
      provider: ordered[0]?.id ?? 'itunes',
      fromCache: false,
      fetchedAt: Date.now(),
    };
  }

  return {
    competitors: [],
    provider: ordered[0]?.id ?? 'itunes',
    fromCache: false,
    fetchedAt: Date.now(),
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

  for (const backup of competitor.backupSources) {
    const candidate = backup.previewUrl?.trim();
    if (
      candidate &&
      candidate.startsWith('https://') &&
      candidate !== normalizedFailed &&
      candidate !== competitor.previewUrl
    ) {
      return candidate;
    }
  }

  for (const backup of competitor.backupSources) {
    const candidate = backup.previewUrl?.trim();
    if (candidate && candidate.startsWith('https://') && candidate !== normalizedFailed) {
      return candidate;
    }
  }

  const ordered = sortProviders();
  const matchingProvider = ordered.find((p) => p.id === competitor.provider);
  if (matchingProvider?.resolveFreshPreview) {
    const fresh = await matchingProvider.resolveFreshPreview(competitor, signal);
    if (fresh && fresh !== normalizedFailed) {
      return fresh;
    }
  }

  for (const provider of ordered) {
    if (provider.id === competitor.provider || !provider.resolveFreshPreview) continue;
    const fresh = await provider.resolveFreshPreview(competitor, signal);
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

