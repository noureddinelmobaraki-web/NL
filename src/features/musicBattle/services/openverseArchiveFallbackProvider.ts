import { extractValidYoutubeId } from '../audio/YouTubeAudioFallback';
import { buildTrackVsArtistRoster } from '../engine/matchmakingEngine';
import type {
  BattleBackupSource,
  BattleCompetitor,
} from '../types/battleTypes';
import type {
  BattleCatalogProvider,
  BattleCatalogQuery,
} from './battleCatalogTypes';

interface OpenverseAltFileRaw {
  url?: string;
}

interface OpenverseAudioRowRaw {
  id?: string;
  title?: string;
  creator?: string;
  url?: string;
  thumbnail?: string;
  foreign_landing_url?: string;
  alt_files?: OpenverseAltFileRaw[];
}

interface OpenverseAudioResponseRaw {
  results?: OpenverseAudioRowRaw[];
}

const OPENVERSE_TIMEOUT_MS = 5000;

const OPENVERSE_GENRE_TERMS: Record<string, string> = {
  all: 'popular music instrumental beats',
  hiphop_rap: 'hip hop rap beat trap',
  pop: 'pop synth dance vocal',
  rock_alt: 'indie rock guitar alternative',
  rnb_soul: 'rnb soul groove',
  electronic: 'electronic house techno synth',
  arab_oriental: 'arabic oud oriental darbouka',
  afrobeats: 'afrobeat percussion groove',
  latin: 'latin reggaeton acoustic guitar',
  anime_ost: 'anime soundtrack orchestral theme',
};

function selectHttpsUrl(...candidates: (string | undefined | null)[]): string | undefined {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().startsWith('https://')) {
      return c.trim();
    }
  }
  return undefined;
}

function normalizeOpenverseRow(
  row: OpenverseAudioRowRaw,
  countryCode: string,
): BattleCompetitor | null {
  const externalId = row.id?.trim();
  const title = row.title?.trim();
  if (!externalId || !title) return null;

  const altUrl = Array.isArray(row.alt_files)
    ? row.alt_files.find((f) => typeof f?.url === 'string' && f.url.trim().startsWith('https://'))
        ?.url
    : undefined;

  const previewUrl = selectHttpsUrl(row.url, altUrl);
  if (!previewUrl) return null;

  const artistName = row.creator?.trim() || 'Openverse Studio';
  const coverUrl = selectHttpsUrl(row.thumbnail);
  const storeUrl = selectHttpsUrl(row.foreign_landing_url);

  return {
    id: `openverse:${externalId}`,
    provider: 'openverse',
    externalId,
    backupSources: [
      {
        provider: 'openverse',
        externalId,
        title,
        previewUrl,
        coverUrl,
      },
    ],
    competitorType: 'track',
    title,
    artistName,
    countryCode: (countryCode.trim() || 'ALL').toUpperCase(),
    coverUrl,
    storeUrl,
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
 * Lazily loads verified anime/cartoon opening themes from SHARAT_VERIFIED_CATALOG
 * ONLY when genreId === 'anime_ost', adding 0 bytes to the initial bundle.
 */
export async function loadSharatAnimeOstCompetitors(
  limit: number,
): Promise<BattleCompetitor[]> {
  try {
    const mod = await import('../../sharat/catalog/sharatVerifiedCatalog');
    const catalog = Array.isArray(mod.SHARAT_VERIFIED_CATALOG)
      ? mod.SHARAT_VERIFIED_CATALOG
      : [];

    const out: BattleCompetitor[] = [];
    const maxItems = Math.max(1, Math.min(64, limit));

    for (const track of catalog) {
      const directAudio = selectHttpsUrl(
        track.rawAudioOggUrl,
        track.archiveUrl,
        track.animeThemesUrl,
      );
      const ytId = extractValidYoutubeId(track.youtubeId);
      if (!directAudio && !ytId) continue;

      const coverUrl = selectHttpsUrl(
        track.posterUrl,
        track.backdropUrl,
        track.backdropFallbackUrl,
      );
      const title =
        track.titleAr?.trim() || track.seriesAr?.trim() || track.originalTitle?.trim();
      const artistName =
        track.artistAr?.trim() || track.originalTitle?.trim() || 'Spacetoon Classics';
      if (!title) continue;

      const backupSources: BattleBackupSource[] = [];
      if (directAudio) {
        backupSources.push({
          provider: 'openverse',
          externalId: track.id,
          title,
          previewUrl: directAudio,
          coverUrl,
        });
      }
      if (ytId) {
        backupSources.push({
          provider: 'youtube',
          externalId: ytId,
          title,
          previewUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
          coverUrl,
        });
      }

      const primaryPreview =
        directAudio ?? `https://www.youtube-nocookie.com/embed/${ytId}`;
      const primaryProvider = directAudio ? 'openverse' : 'youtube';
      const primaryExtId = directAudio ? track.id : (ytId ?? track.id);

      out.push({
        id: `${primaryProvider}:${primaryExtId}`,
        provider: primaryProvider,
        externalId: primaryExtId,
        backupSources,
        competitorType: 'track',
        title,
        artistName,
        albumTitle: track.seriesAr?.trim() || undefined,
        countryCode: 'JP',
        coverUrl,
        previewUrl: primaryPreview,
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
      });

      if (out.length >= maxItems) break;
    }

    return out;
  } catch {
    return [];
  }
}

export const openverseArchiveFallbackProvider: BattleCatalogProvider = {
  id: 'openverse',
  priority: 10,

  async fetchCatalog(query: BattleCatalogQuery): Promise<BattleCompetitor[]> {
    const genreKey = query.genreId.trim().toLowerCase() || 'all';
    const baseTerm =
      query.searchTerm?.trim() ||
      OPENVERSE_GENRE_TERMS[genreKey] ||
      OPENVERSE_GENRE_TERMS.all;

    const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(baseTerm)}&page_size=24`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), OPENVERSE_TIMEOUT_MS);
    const onParentAbort = () => ctrl.abort();

    if (query.signal) {
      if (query.signal.aborted) {
        clearTimeout(timer);
        throw new DOMException('Aborted', 'AbortError');
      }
      query.signal.addEventListener('abort', onParentAbort, { once: true });
    }

    const collected: BattleCompetitor[] = [];

    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) {
        const payload = (await res.json()) as OpenverseAudioResponseRaw;
        const rows = Array.isArray(payload?.results) ? payload.results : [];
        for (const row of rows) {
          const item = normalizeOpenverseRow(row, query.countryCode);
          if (item) collected.push(item);
        }
      }
    } catch {
      // Allow anime_ost Sharat booster even if Openverse HTTP fails
    } finally {
      clearTimeout(timer);
      query.signal?.removeEventListener('abort', onParentAbort);
    }

    if (genreKey === 'anime_ost') {
      const sharatItems = await loadSharatAnimeOstCompetitors(query.limit);
      collected.push(...sharatItems);
    }

    return buildTrackVsArtistRoster(collected, query.scope).slice(
      0,
      Math.max(1, query.limit),
    );
  },
};
