import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import type {
  BattleBackupSource,
  BattleCompetitor,
  BattleProvider,
  BattleYearFilter,
} from '../types/battleTypes';
import type {
  BattleCatalogProvider,
  BattleCatalogQuery,
} from './battleCatalogTypes';

export {
  clearBattleArtistProfileCache,
  fetchBattleArtistProfile,
  getCachedBattleArtistProfile,
  type BattleArtistProfile,
} from './battleArtistProfileService';

const DEFAULT_BATTLE_WORKER_BASE = 'https://broad-block-7bd7.nordinegb2018.workers.dev';

export const BATTLE_WORKER_BASE = String(
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_WORKER_URL) ||
    DEFAULT_BATTLE_WORKER_BASE,
).replace(/\/+$/, '');

interface WorkerBackupSourceRaw {
  provider?: string;
  externalId?: string;
  title?: string;
  previewUrl?: string;
  coverUrl?: string;
}

interface WorkerCatalogItemRaw {
  id?: string;
  provider?: string;
  externalId?: string;
  title?: string;
  artistName?: string;
  artistExternalId?: string;
  albumTitle?: string;
  releaseYear?: number;
  countryCode?: string;
  coverUrl?: string;
  previewUrl?: string;
  storeUrl?: string;
  backupSources?: WorkerBackupSourceRaw[];
}

interface WorkerBattleCatalogResponse {
  ok?: boolean;
  items?: WorkerCatalogItemRaw[];
}

interface WorkerResolvePreviewResponse {
  ok?: boolean;
  resolved?: Record<string, string | null>;
}

function normalizeProvider(raw?: string): BattleProvider {
  if (raw === 'deezer' || raw === 'itunes') {
    return raw;
  }
  return 'deezer';
}

function matchesYearFilter(
  year: number | undefined,
  yearFilter?: BattleYearFilter | null,
): boolean {
  if (!yearFilter) return true;
  if (typeof year !== 'number') return false;
  return year >= yearFilter.from && year <= yearFilter.to;
}

function normalizeBackupSources(
  rawBackups: readonly WorkerBackupSourceRaw[] | undefined,
  fallbackProvider: BattleProvider,
  fallbackExternalId: string,
  fallbackTitle: string,
  fallbackPreviewUrl: string,
  fallbackCoverUrl?: string,
): BattleBackupSource[] {
  const valid: BattleBackupSource[] = [];
  if (Array.isArray(rawBackups)) {
    for (const item of rawBackups) {
      const preview = item?.previewUrl?.trim();
      if (!preview || !preview.startsWith('https://')) continue;
      const extId = item?.externalId?.trim() || fallbackExternalId;
      valid.push({
        provider: normalizeProvider(item?.provider),
        externalId: extId,
        title: item?.title?.trim() || fallbackTitle,
        previewUrl: preview,
        coverUrl:
          item?.coverUrl?.trim().startsWith('https://')
            ? item.coverUrl.trim()
            : fallbackCoverUrl,
      });
    }
  }
  if (valid.length === 0) {
    valid.push({
      provider: fallbackProvider,
      externalId: fallbackExternalId,
      title: fallbackTitle,
      previewUrl: fallbackPreviewUrl,
      coverUrl: fallbackCoverUrl,
    });
  }
  return valid;
}

function normalizeWorkerCatalogItem(
  raw: WorkerCatalogItemRaw,
  fallbackCountryCode: string,
): BattleCompetitor | null {
  const title = raw.title?.trim();
  const artistName = raw.artistName?.trim();
  const previewUrl = raw.previewUrl?.trim();
  const externalId = raw.externalId?.trim();

  if (!title || !artistName || !externalId || !previewUrl || !previewUrl.startsWith('https://')) {
    return null;
  }

  const provider = normalizeProvider(raw.provider);
  const coverUrl =
    raw.coverUrl?.trim().startsWith('https://') ? raw.coverUrl.trim() : undefined;
  const releaseYear =
    typeof raw.releaseYear === 'number' &&
    Number.isFinite(raw.releaseYear) &&
    raw.releaseYear >= 1900 &&
    raw.releaseYear <= 2100
      ? raw.releaseYear
      : undefined;

  const countryCode = (raw.countryCode?.trim() || fallbackCountryCode || 'ALL').toUpperCase();
  const backupSources = normalizeBackupSources(
    raw.backupSources,
    provider,
    externalId,
    title,
    previewUrl,
    coverUrl,
  );

  return {
    id: raw.id?.trim() || `${provider}:${externalId}`,
    provider,
    externalId,
    backupSources,
    competitorType: 'track',
    title,
    artistName,
    artistExternalId: raw.artistExternalId?.trim() || undefined,
    albumTitle: raw.albumTitle?.trim() || undefined,
    releaseYear,
    countryCode,
    coverUrl,
    storeUrl: raw.storeUrl?.trim().startsWith('https://') ? raw.storeUrl.trim() : undefined,
    previewUrl,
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
  };
}

/**
 * Resolves fresh preview URLs in a single batched Worker call (up to 16 items).
 * Never stores temporary Deezer hdnea tokens permanently.
 */
export async function resolveBatchPreviewsViaWorker(
  competitors: readonly BattleCompetitor[],
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const comp of competitors) {
    if ((comp.provider !== 'deezer' && comp.provider !== 'itunes') || !comp.externalId) {
      continue;
    }
    const token = `${comp.provider}:${comp.externalId}`;
    if (!seen.has(token)) {
      seen.add(token);
      tokens.push(token);
      if (tokens.length >= 16) break;
    }
  }

  if (tokens.length === 0) return {};

  const url = `${BATTLE_WORKER_BASE}/battle/resolve-preview?batch=${encodeURIComponent(tokens.join(','))}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  const onParentAbort = () => ctrl.abort();

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      return {};
    }
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return {};
    const payload = (await res.json()) as WorkerResolvePreviewResponse;
    if (!payload?.ok || !payload.resolved) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(payload.resolved)) {
      if (typeof v === 'string' && v.startsWith('https://')) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export const workerHybridCatalogProvider: BattleCatalogProvider = {
  id: 'deezer',
  priority: 100,

  async fetchCatalog(query: BattleCatalogQuery): Promise<BattleCompetitor[]> {
    const url = new URL(`${BATTLE_WORKER_BASE}/battle/catalog`);
    url.searchParams.set('country', query.countryCode || 'ALL');
    url.searchParams.set('genre', query.genreId || 'all');
    if (query.searchTerm?.trim()) {
      url.searchParams.set('q', query.searchTerm.trim());
    }
    url.searchParams.set('scope', query.scope);
    url.searchParams.set('limit', String(Math.min(60, Math.max(query.limit, 24))));

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const onParentAbort = () => ctrl.abort();

    if (query.signal) {
      if (query.signal.aborted) {
        clearTimeout(timer);
        throw new DOMException('Aborted', 'AbortError');
      }
      query.signal.addEventListener('abort', onParentAbort, { once: true });
    }

    try {
      const res = await fetch(url.toString(), { signal: ctrl.signal });
      if (!res.ok) {
        throw new Error(`Worker battle catalog HTTP ${res.status}`);
      }
      const payload = (await res.json()) as WorkerBattleCatalogResponse;
      if (!payload?.ok || !Array.isArray(payload.items)) {
        throw new Error('Invalid battle catalog payload');
      }

      const normalized: BattleCompetitor[] = [];
      for (const raw of payload.items) {
        const comp = normalizeWorkerCatalogItem(raw, query.countryCode);
        if (!comp) continue;
        if (!matchesYearFilter(comp.releaseYear, query.yearFilter)) continue;
        normalized.push(comp);
      }

      return buildTrackVsArtistRoster(normalized, query.scope).slice(0, Math.max(1, query.limit));
    } finally {
      clearTimeout(timer);
      query.signal?.removeEventListener('abort', onParentAbort);
    }
  },

  async resolveFreshPreview(
    competitor: BattleCompetitor,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const resolved = await resolveBatchPreviewsViaWorker([competitor], signal);
    return (
      resolved[`${competitor.provider}:${competitor.externalId}`] ??
      resolved[competitor.id] ??
      null
    );
  },
};
