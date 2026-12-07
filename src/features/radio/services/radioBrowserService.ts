/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Resilient Multi-Mirror Radio Browser API Service (`de1`, `fr1`, `at1`)
 * - Strictly filters HTTPS streams (`url_resolved.startsWith('https://')`) so zero Mixed-Content blocks occur
 * - 5-minute in-memory TTL cache + automatic failover + curated HTTPS fallbacks
 * - Includes LRCLIB quick lyrics lookup for currently heard radio tracks
 */

import type {
  RadioCategoryId,
  RadioCategoryMeta,
  RadioLyricsMatch,
  RadioStation,
} from '../types/radio.types';

const RADIO_MIRRORS = [
  'https://de1.api.radio-browser.info/json',
  'https://fr1.api.radio-browser.info/json',
  'https://at1.api.radio-browser.info/json',
] as const;

const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7500;

interface CacheEntry {
  data: RadioStation[];
  fetchedAt: number;
}

const categoryCache = new Map<string, CacheEntry>();
const stationByIdCache = new Map<string, RadioStation>();

export const RADIO_CATEGORIES: readonly RadioCategoryMeta[] = [
  { id: 'morocco', labelAr: 'المغرب', labelEn: 'Morocco' },
  { id: 'arabic', labelAr: 'عربي كلاسيك', labelEn: 'Arabic' },
  { id: 'lofi', labelAr: 'Lo-Fi & دراسة', labelEn: 'Lo-Fi' },
  { id: 'anime', labelAr: 'أنمي & OST', labelEn: 'Anime' },
  { id: 'jazz', labelAr: 'جاز', labelEn: 'Jazz' },
  { id: 'quran', labelAr: 'القرآن', labelEn: 'Quran' },
  { id: 'retro80s', labelAr: 'ريترو 80s', labelEn: 'Retro 80s' },
  { id: 'news', labelAr: 'أخبار', labelEn: 'News' },
  { id: 'world', labelAr: 'العالم', labelEn: 'World' },
  { id: 'favorites', labelAr: 'المفضلة', labelEn: 'Favorites' },
] as const;

export const RADIO_QUICK_COUNTRIES: ReadonlyArray<{
  code: string;
  labelAr: string;
}> = [
  { code: '', labelAr: 'كل الدول' },
  { code: 'MA', labelAr: 'المغرب' },
  { code: 'EG', labelAr: 'مصر' },
  { code: 'SA', labelAr: 'السعودية' },
  { code: 'LB', labelAr: 'لبنان' },
  { code: 'FR', labelAr: 'فرنسا' },
  { code: 'GB', labelAr: 'بريطانيا' },
  { code: 'US', labelAr: 'أمريكا' },
  { code: 'JP', labelAr: 'اليابان' },
] as const;

const CURATED_FALLBACK_STATIONS: RadioStation[] = [
  {
    stationuuid: 'ma-medi1-radio',
    name: 'Medi 1 Radio Maghreb',
    urlResolved: 'https://live.medi1.com/medi1',
    homepage: 'https://www.medi1.com',
    favicon: 'https://flagcdn.com/w160/ma.png',
    country: 'Morocco',
    countryCode: 'MA',
    language: 'arabic',
    tags: ['maghreb', 'news', 'arabic', 'music'],
    codec: 'MP3',
    bitrate: 128,
    votes: 3250,
    clickcount: 14200,
    hls: false,
  },
  {
    stationuuid: 'ma-hitradio-fallback',
    name: 'Hit Radio Maroc',
    urlResolved: 'https://hitradio-maroc.ice.infomaniak.ch/hitradio-maroc-128.mp3',
    homepage: 'https://www.hitradio.ma',
    favicon: 'https://flagcdn.com/w160/ma.png',
    country: 'Morocco',
    countryCode: 'MA',
    language: 'arabic, french',
    tags: ['hits', 'pop', 'morocco'],
    codec: 'MP3',
    bitrate: 128,
    votes: 4120,
    clickcount: 21000,
    hls: false,
  },
  {
    stationuuid: 'ma-radiomars-fallback',
    name: 'Radio Mars Morocco',
    urlResolved: 'https://radiomars.ice.infomaniak.ch/radiomars-128.mp3',
    homepage: 'https://www.radiomars.ma',
    favicon: 'https://flagcdn.com/w160/ma.png',
    country: 'Morocco',
    countryCode: 'MA',
    language: 'arabic',
    tags: ['sports', 'talk', 'morocco'],
    codec: 'MP3',
    bitrate: 128,
    votes: 2890,
    clickcount: 11800,
    hls: false,
  },
  {
    stationuuid: 'qa-quran-radiojar',
    name: 'إذاعة القرآن الكريم',
    urlResolved: 'https://stream.radiojar.com/8s5u5tpdtwzuv',
    homepage: 'https://www.mp3quran.net',
    favicon: 'https://flagcdn.com/w160/sa.png',
    country: 'Saudi Arabia',
    countryCode: 'SA',
    language: 'arabic',
    tags: ['quran', 'islamic', 'arabic'],
    codec: 'AAC',
    bitrate: 128,
    votes: 6400,
    clickcount: 34000,
    hls: false,
  },
  {
    stationuuid: 'featured-nightride-fm',
    name: 'Nightride FM — Synthwave & Cyberpunk',
    urlResolved: 'https://stream.nightride.fm/nightride.m4a',
    homepage: 'https://nightride.fm',
    favicon: '',
    country: 'United States',
    countryCode: 'US',
    language: 'english',
    tags: ['synthwave', '80s', 'retro80s', 'electronic'],
    codec: 'AAC',
    bitrate: 192,
    votes: 9850,
    clickcount: 42000,
    hls: false,
  },
  {
    stationuuid: 'featured-nightwave-plaza',
    name: 'Nightwave Plaza — Vaporwave & Chill',
    urlResolved: 'https://radio.plaza.one/mp3',
    homepage: 'https://plaza.one',
    favicon: '',
    country: 'Japan',
    countryCode: 'JP',
    language: 'english',
    tags: ['vaporwave', 'lofi', 'chill', 'anime'],
    codec: 'MP3',
    bitrate: 128,
    votes: 8920,
    clickcount: 39000,
    hls: false,
  },
  {
    stationuuid: 'us-soma-groovesalad',
    name: 'SomaFM Groove Salad',
    urlResolved: 'https://ice2.somafm.com/groovesalad-128-mp3',
    homepage: 'https://somafm.com',
    favicon: '',
    country: 'United States',
    countryCode: 'US',
    language: 'english',
    tags: ['lofi', 'ambient', 'chillout', 'study'],
    codec: 'MP3',
    bitrate: 128,
    votes: 5200,
    clickcount: 25400,
    hls: false,
  },
  {
    stationuuid: 'fr-fip-radio',
    name: 'FIP Radio Paris',
    urlResolved: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    homepage: 'https://www.radiofrance.fr/fip',
    favicon: 'https://flagcdn.com/w160/fr.png',
    country: 'France',
    countryCode: 'FR',
    language: 'french',
    tags: ['jazz', 'eclectic', 'world', 'chill'],
    codec: 'MP3',
    bitrate: 128,
    votes: 4800,
    clickcount: 19800,
    hls: false,
  },
  {
    stationuuid: 'fr-tsf-jazz',
    name: 'TSF Jazz Paris',
    urlResolved: 'https://tsfjazz.ice.infomaniak.ch/tsfjazz-high.mp3',
    homepage: 'https://www.tsfjazz.com',
    favicon: 'https://flagcdn.com/w160/fr.png',
    country: 'France',
    countryCode: 'FR',
    language: 'french',
    tags: ['jazz', 'smooth jazz', 'blues'],
    codec: 'MP3',
    bitrate: 128,
    votes: 4100,
    clickcount: 16200,
    hls: false,
  },
  {
    stationuuid: 'us-lofi-chillhop',
    name: 'SomaFM Lush — Chill & Lo-Fi Beats',
    urlResolved: 'https://ice2.somafm.com/lush-128-mp3',
    homepage: 'https://somafm.com/lush',
    favicon: '',
    country: 'United States',
    countryCode: 'US',
    language: 'english',
    tags: ['lofi', 'chill', 'study', 'downtempo'],
    codec: 'MP3',
    bitrate: 128,
    votes: 3750,
    clickcount: 14100,
    hls: false,
  },
  {
    stationuuid: 'uk-bbc-world-service',
    name: 'BBC World Service News',
    urlResolved: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service',
    homepage: 'https://www.bbc.co.uk/worldserviceradio',
    favicon: 'https://flagcdn.com/w160/gb.png',
    country: 'United Kingdom',
    countryCode: 'GB',
    language: 'english',
    tags: ['news', 'world', 'talk'],
    codec: 'MP3',
    bitrate: 96,
    votes: 7600,
    clickcount: 51000,
    hls: false,
  },
  {
    stationuuid: 'fr-franceinfo-news',
    name: 'Franceinfo Direct',
    urlResolved: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3',
    homepage: 'https://www.francetvinfo.fr',
    favicon: 'https://flagcdn.com/w160/fr.png',
    country: 'France',
    countryCode: 'FR',
    language: 'french',
    tags: ['news', 'info', 'talk'],
    codec: 'MP3',
    bitrate: 128,
    votes: 3900,
    clickcount: 22100,
    hls: false,
  },
];

for (const fallback of CURATED_FALLBACK_STATIONS) {
  stationByIdCache.set(fallback.stationuuid, fallback);
}

function isPlayableHttpsStream(rawUrl: unknown, rawBitrate: unknown, rawCodec: unknown): boolean {
  const url = String(rawUrl || '').trim();
  if (!url.startsWith('https://')) return false;
  if (/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(url)) return false;
  // Filter clearly broken zero-bitrate streams unless HLS playlist
  const bitrate = Number(rawBitrate) || 0;
  const isPlaylist = /\.m3u8(\?|$)/i.test(url);
  const codec = String(rawCodec || '').trim().toUpperCase();
  if (!isPlaylist && bitrate > 0 && bitrate < 24) return false;
  if (codec === 'UNKNOWN' && bitrate === 0 && !isPlaylist) return false;
  return true;
}

function normalizeStation(raw: Record<string, unknown>): RadioStation | null {
  const stationuuid = String(raw.stationuuid || '').trim();
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
  const urlResolved = String(raw.url_resolved || raw.url || '').trim();
  if (!stationuuid || !name) return null;
  if (!isPlayableHttpsStream(urlResolved, raw.bitrate, raw.codec)) return null;

  const rawFavicon = String(raw.favicon || '').trim();
  const favicon = rawFavicon.startsWith('https://') ? rawFavicon : '';
  const countryCode = String(raw.countrycode || '').trim().toUpperCase().slice(0, 2);
  const tags = String(raw.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 6);

  const station: RadioStation = {
    stationuuid,
    name,
    urlResolved,
    homepage: String(raw.homepage || '').trim() || undefined,
    favicon,
    country: String(raw.country || '').trim() || (countryCode || 'Global'),
    countryCode,
    language: String(raw.language || '').trim(),
    tags,
    codec: String(raw.codec || 'MP3').trim().toUpperCase() || 'MP3',
    bitrate: Number(raw.bitrate) > 0 ? Number(raw.bitrate) : 128,
    votes: Number(raw.votes) || 0,
    clickcount: Number(raw.clickcount) || 0,
    hls: Number(raw.hls) === 1 || /\.m3u8(\?|$)/i.test(urlResolved),
  };

  stationByIdCache.set(station.stationuuid, station);
  return station;
}

async function fetchFromRadioMirrors(pathAndQuery: string): Promise<RadioStation[]> {
  for (const base of RADIO_MIRRORS) {
    try {
      const res = await fetch(`${base}${pathAndQuery}`, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const json: unknown = await res.json();
      if (!Array.isArray(json)) continue;

      const dedup = new Map<string, RadioStation>();
      for (const item of json) {
        if (!item || typeof item !== 'object') continue;
        const normalized = normalizeStation(item as Record<string, unknown>);
        if (!normalized) continue;
        if (!dedup.has(normalized.stationuuid)) {
          dedup.set(normalized.stationuuid, normalized);
        }
      }

      if (dedup.size > 0) {
        return Array.from(dedup.values());
      }
    } catch {
      // failover to next mirror
    }
  }
  return [];
}

function getFallbackForCategory(category: RadioCategoryId): RadioStation[] {
  if (category === 'morocco') {
    return CURATED_FALLBACK_STATIONS.filter((s) => s.countryCode === 'MA');
  }
  if (category === 'arabic') {
    return CURATED_FALLBACK_STATIONS.filter((s) =>
      s.language.toLowerCase().includes('arabic'),
    );
  }
  if (category === 'quran') {
    return CURATED_FALLBACK_STATIONS.filter((s) => s.tags.includes('quran'));
  }
  if (category === 'lofi') {
    return CURATED_FALLBACK_STATIONS.filter((s) =>
      s.tags.some((t) => ['lofi', 'chill', 'chillout', 'ambient'].includes(t)),
    );
  }
  if (category === 'anime') {
    return CURATED_FALLBACK_STATIONS.filter(
      (s) => s.countryCode === 'JP' || s.tags.includes('anime'),
    );
  }
  if (category === 'jazz') {
    return CURATED_FALLBACK_STATIONS.filter((s) => s.tags.includes('jazz'));
  }
  if (category === 'retro80s') {
    return CURATED_FALLBACK_STATIONS.filter((s) =>
      s.tags.some((t) => ['80s', 'retro80s', 'synthwave', 'vaporwave'].includes(t)),
    );
  }
  if (category === 'news') {
    return CURATED_FALLBACK_STATIONS.filter((s) => s.tags.includes('news'));
  }
  return CURATED_FALLBACK_STATIONS;
}

function mergeUniqueStations(lists: RadioStation[][], limit: number): RadioStation[] {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const out: RadioStation[] = [];
  for (const list of lists) {
    for (const s of list) {
      const cleanUrl = s.urlResolved.toLowerCase();
      if (seenIds.has(s.stationuuid) || seenUrls.has(cleanUrl)) continue;
      seenIds.add(s.stationuuid);
      seenUrls.add(cleanUrl);
      out.push(s);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export async function fetchRadioStationsByCategory(
  category: RadioCategoryId,
  limit = 40,
): Promise<RadioStation[]> {
  if (category === 'favorites') {
    return [];
  }

  const cacheKey = `cat:${category}:${limit}`;
  const cached = categoryCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const queryParams = 'order=votes&reverse=true&hidebroken=true';
  let result: RadioStation[] = [];

  switch (category) {
    case 'morocco': {
      const ma = await fetchFromRadioMirrors(
        `/stations/bycountrycodeexact/MA?limit=${limit}&${queryParams}`,
      );
      result = mergeUniqueStations([ma, getFallbackForCategory('morocco')], limit);
      break;
    }
    case 'arabic': {
      const ar = await fetchFromRadioMirrors(
        `/stations/bylanguage/arabic?limit=${limit}&${queryParams}`,
      );
      result = mergeUniqueStations([ar, getFallbackForCategory('arabic')], limit);
      break;
    }
    case 'lofi': {
      const [lofi, chillhop] = await Promise.all([
        fetchFromRadioMirrors(`/stations/bytag/lofi?limit=${limit}&${queryParams}`),
        fetchFromRadioMirrors(`/stations/bytag/chillhop?limit=20&${queryParams}`),
      ]);
      result = mergeUniqueStations(
        [lofi, chillhop, getFallbackForCategory('lofi')],
        limit,
      );
      break;
    }
    case 'anime': {
      const [anime, jpop, ost] = await Promise.all([
        fetchFromRadioMirrors(`/stations/bytag/anime?limit=${limit}&${queryParams}`),
        fetchFromRadioMirrors(`/stations/bytag/jpop?limit=20&${queryParams}`),
        fetchFromRadioMirrors(`/stations/bytag/soundtrack?limit=15&${queryParams}`),
      ]);
      result = mergeUniqueStations(
        [anime, jpop, ost, getFallbackForCategory('anime')],
        limit,
      );
      break;
    }
    case 'jazz': {
      const jazz = await fetchFromRadioMirrors(
        `/stations/bytag/jazz?limit=${limit}&${queryParams}`,
      );
      result = mergeUniqueStations([jazz, getFallbackForCategory('jazz')], limit);
      break;
    }
    case 'quran': {
      const quran = await fetchFromRadioMirrors(
        `/stations/bytag/quran?limit=${limit}&${queryParams}`,
      );
      result = mergeUniqueStations([quran, getFallbackForCategory('quran')], limit);
      break;
    }
    case 'retro80s': {
      const [tag80s, synth] = await Promise.all([
        fetchFromRadioMirrors(`/stations/bytag/80s?limit=${limit}&${queryParams}`),
        fetchFromRadioMirrors(`/stations/bytag/synthwave?limit=24&${queryParams}`),
      ]);
      result = mergeUniqueStations(
        [synth, tag80s, getFallbackForCategory('retro80s')],
        limit,
      );
      break;
    }
    case 'news': {
      const news = await fetchFromRadioMirrors(
        `/stations/bytag/news?limit=${limit}&${queryParams}`,
      );
      result = mergeUniqueStations([news, getFallbackForCategory('news')], limit);
      break;
    }
    case 'world':
    default: {
      const top = await fetchFromRadioMirrors(
        `/stations/topvote/${limit}?hidebroken=true`,
      );
      result = mergeUniqueStations([top, CURATED_FALLBACK_STATIONS], limit);
      break;
    }
  }

  if (result.length > 0) {
    categoryCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
  }
  return result;
}

export async function searchRadioStations(
  query: string,
  countryCode?: string,
  limit = 40,
): Promise<RadioStation[]> {
  const cleanQuery = query.trim();
  const cleanCountry = (countryCode || '').trim().toUpperCase();
  if (!cleanQuery && !cleanCountry) {
    return fetchRadioStationsByCategory('world', limit);
  }

  const cacheKey = `search:${cleanQuery.toLowerCase()}:${cleanCountry}:${limit}`;
  const cached = categoryCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const params = new URLSearchParams({
    limit: String(limit),
    order: 'votes',
    reverse: 'true',
    hidebroken: 'true',
  });
  if (cleanQuery) params.set('name', cleanQuery);
  if (cleanCountry) params.set('countrycode', cleanCountry);

  const primary = await fetchFromRadioMirrors(`/stations/search?${params.toString()}`);

  // Also check tag match when query is present without country lock
  let byTag: RadioStation[] = [];
  if (cleanQuery && primary.length < 10 && !cleanQuery.includes(' ')) {
    byTag = await fetchFromRadioMirrors(
      `/stations/bytag/${encodeURIComponent(cleanQuery.toLowerCase())}?limit=20&order=votes&reverse=true&hidebroken=true`,
    );
  }

  const localFallback = CURATED_FALLBACK_STATIONS.filter((s) => {
    if (cleanCountry && s.countryCode !== cleanCountry) return false;
    if (!cleanQuery) return true;
    const q = cleanQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.country.toLowerCase().includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const merged = mergeUniqueStations([primary, byTag, localFallback], limit);
  categoryCache.set(cacheKey, { data: merged, fetchedAt: Date.now() });
  return merged;
}

export async function fetchRadioStationByUuid(
  stationUuid: string,
): Promise<RadioStation | null> {
  const cleanId = stationUuid.trim();
  if (!cleanId) return null;

  const cached = stationByIdCache.get(cleanId);
  if (cached) return cached;

  const matches = await fetchFromRadioMirrors(
    `/stations/byuuid/${encodeURIComponent(cleanId)}`,
  );
  if (matches[0]) return matches[0];

  const fallback = CURATED_FALLBACK_STATIONS.find((s) => s.stationuuid === cleanId);
  return fallback ?? null;
}

export async function fetchRandomWorkingStation(
  category?: RadioCategoryId,
  excludeUuid?: string,
): Promise<RadioStation | null> {
  const targetCat: RadioCategoryId =
    category && category !== 'favorites' ? category : 'world';
  const pool = await fetchRadioStationsByCategory(targetCat, 48);
  const candidates = pool.filter((s) => s.stationuuid !== excludeUuid);
  const list = candidates.length > 0 ? candidates : pool;
  if (list.length === 0) return CURATED_FALLBACK_STATIONS[0] ?? null;
  const idx = Math.floor(Math.random() * list.length);
  return list[idx] ?? null;
}

export async function searchRadioLyrics(query: string): Promise<RadioLyricsMatch[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const url = new URL('https://lrclib.net/api/search');
    url.searchParams.set('q', clean);
    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    if (!Array.isArray(json)) return [];

    return json
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .filter((item) => Boolean(item.plainLyrics || item.syncedLyrics))
      .slice(0, 8)
      .map((item) => ({
        id: Number(item.id) || Math.floor(Math.random() * 100000),
        trackName: String(item.trackName || 'Unknown Track'),
        artistName: String(item.artistName || 'Unknown Artist'),
        albumName: item.albumName ? String(item.albumName) : undefined,
        plainLyrics: item.plainLyrics ? String(item.plainLyrics) : undefined,
        syncedLyrics: item.syncedLyrics ? String(item.syncedLyrics) : undefined,
      }));
  } catch {
    return [];
  }
}

export function getCountryFlagUrl(countryCode?: string): string {
  const code = String(countryCode || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(code)) return '';
  return `https://flagcdn.com/w80/${code}.png`;
}
