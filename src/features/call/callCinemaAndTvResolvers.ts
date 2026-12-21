/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Cinema (Server 7 streamimdb.ru), Vintage TV Commercials (Internet Archive),
 * and Live IPTV (.m3u8) media resolvers shared by `/` Elohim Sanctum and `/call`.
 */

import { FALLBACK_MOVIES, type CuratedMovie } from '../../components/Movies/CuratedFallback';
import type { CinemaItem } from '../../components/Movies/moviesDataClient';
import { fetchCountryChannels, type TvChannel } from '../../components/NlTv/iptvHelper';
import { PUBLIC_TMDB_KEY } from '../../config/publicKeys';
import {
  buildCommercialsShelfDefinitions,
  resolveCommercialClip,
  searchCommercialsArchive,
} from '../commercials/services/commercialsArchiveService';
import type { ResolvedCallMediaResult } from './callMediaCatalog';
import type { CallOrbVideoPayload } from './callTypes';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const lastPickedByKind = new Map<string, string>();
const CURATED_IPTV_COUNTRIES = ['MA', 'AE', 'QA', 'EG', 'SA', 'FR', 'US', 'GB', 'JP'] as const;

const COUNTRY_QUERY_HINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:morocco|maroc|ma|2m|arriadia|al\s*aoula)\b|المغرب|مغربي|الأولى|الرياضية/i, 'MA'],
  [/\b(?:uae|dubai|abu\s*dhabi)\b|الإمارات|دبي|أبوظبي/i, 'AE'],
  [/\b(?:qatar|aljazeera|al\s*jazeera|bein)\b|قطر|الجزيرة/i, 'QA'],
  [/\b(?:egypt|masr|cbc|dmc|on\s*e)\b|مصر|مصري/i, 'EG'],
  [/\b(?:saudi|ksa|mbc|alarabiya|rotana)\b|السعودية|العربية|روتانا/i, 'SA'],
  [/\b(?:france|french|tf1|france\s*24|arte)\b|فرنسا|فرنسي/i, 'FR'],
  [/\b(?:usa|us|america|cnn|abc|nbc|fox)\b|أمريكا|أمريكي/i, 'US'],
  [/\b(?:uk|britain|bbc|sky\s*news)\b|بريطانيا|لندن/i, 'GB'],
  [/\b(?:japan|nhk|tokyo)\b|اليابان/i, 'JP'],
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickAvoidingRepeat<T>(items: readonly T[], bucket: string, getKey: (item: T) => string): T {
  if (items.length <= 1) {
    if (items[0]) lastPickedByKind.set(bucket, getKey(items[0]));
    return items[0];
  }
  const prev = lastPickedByKind.get(bucket);
  const filtered = prev ? items.filter((item) => getKey(item) !== prev) : items;
  const pool = filtered.length > 0 ? filtered : items;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastPickedByKind.set(bucket, getKey(chosen));
  return chosen;
}

function scoreMovieMatch(queryNorm: string, movie: CuratedMovie): number {
  let best = 0;
  for (const field of [movie.title.en, movie.title.ar, movie.title.fr, ...movie.genres]) {
    const f = normalizeText(field);
    if (!f) continue;
    if (f === queryNorm) return 100;
    if (f.includes(queryNorm)) best = Math.max(best, 85);
    else if (queryNorm.includes(f) && f.length >= 3) best = Math.max(best, 72);
  }
  return best;
}

function buildMovieResult(info: { tmdbId: number; imdbId?: string; title: string; year?: string }): ResolvedCallMediaResult {
  const preferredId = info.imdbId || String(info.tmdbId);
  const payload: CallOrbVideoPayload = {
    kind: 'video',
    url: `https://streamimdb.ru/embed/movie/${encodeURIComponent(preferredId)}`,
    streamType: 'iframe',
    title: info.title,
    tmdbId: info.tmdbId,
    imdbId: info.imdbId,
    year: info.year,
    aspectRatio: 16 / 9,
  };
  return { ok: true, mediaType: 'movie', payload, title: payload.title };
}

interface TmdbSearchResult {
  id?: number;
  title?: string;
  original_title?: string;
  release_date?: string;
}

async function searchTmdbMovie(query: string) {
  const tmdbKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TMDB_API_KEY) || PUBLIC_TMDB_KEY;
  if (!tmdbKey) return null;
  try {
    const url = `${TMDB_BASE_URL}/search/movie?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(query)}&include_adult=false`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: TmdbSearchResult[] };
    const top = data.results?.find((r) => typeof r.id === 'number' && (r.title || r.original_title));
    if (!top || typeof top.id !== 'number') return null;

    let imdbId: string | undefined;
    try {
      const extRes = await fetch(`${TMDB_BASE_URL}/movie/${top.id}/external_ids?api_key=${encodeURIComponent(tmdbKey)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (extRes.ok) {
        const ext = (await extRes.json()) as { imdb_id?: string | null };
        if (typeof ext.imdb_id === 'string' && ext.imdb_id.trim()) imdbId = ext.imdb_id.trim();
      }
    } catch {
      // Optional IMDb lookup; TMDB ID works on streamimdb.ru
    }
    return {
      tmdbId: top.id,
      imdbId,
      title: (top.title || top.original_title || query).trim(),
      year: top.release_date ? top.release_date.slice(0, 4) : undefined,
    };
  } catch {
    return null;
  }
}

export async function resolveCinemaMovie(query?: string, random?: boolean): Promise<ResolvedCallMediaResult> {
  const trimmed = query && !random ? query.trim() : '';
  const queryNorm = trimmed ? normalizeText(trimmed) : '';

  let matchedLocal: CuratedMovie | null = null;
  if (queryNorm) {
    let bestScore = 0;
    for (const movie of FALLBACK_MOVIES) {
      const score = scoreMovieMatch(queryNorm, movie);
      if (score > bestScore) {
        bestScore = score;
        matchedLocal = movie;
      }
    }
  }
  if (matchedLocal) {
    return buildMovieResult({
      tmdbId: matchedLocal.id,
      imdbId: matchedLocal.imdb_id || undefined,
      title: matchedLocal.title.en,
      year: matchedLocal.release_date ? matchedLocal.release_date.slice(0, 4) : undefined,
    });
  }
  if (trimmed) {
    const tmdbHit = await searchTmdbMovie(trimmed);
    if (tmdbHit) return buildMovieResult(tmdbHit);
  }
  if (FALLBACK_MOVIES.length === 0) {
    return { ok: false, mediaType: 'movie', payload: null, message: 'تعذّر العثور على فيلم متاح حالياً.' };
  }
  const picked = pickAvoidingRepeat(FALLBACK_MOVIES, 'movie', (m) => m.imdb_id || String(m.id));
  return buildMovieResult({
    tmdbId: picked.id,
    imdbId: picked.imdb_id || undefined,
    title: picked.title.en,
    year: picked.release_date ? picked.release_date.slice(0, 4) : undefined,
  });
}

export async function resolveVintageCommercial(query?: string, random?: boolean): Promise<ResolvedCallMediaResult> {
  try {
    const trimmed = query && !random ? query.trim() : '';
    let items: CinemaItem[] = trimmed ? await searchCommercialsArchive(trimmed) : [];
    if (items.length === 0) {
      const shelves = buildCommercialsShelfDefinitions('all').filter((s) => typeof s.fetcher === 'function');
      if (shelves.length > 0) {
        const shelf = shelves[Math.floor(Math.random() * shelves.length)];
        const fetched = await shelf.fetcher!(1);
        items = Array.isArray(fetched) ? fetched : fetched.items;
      }
    }
    if (items.length === 0) {
      return { ok: false, mediaType: 'commercial', payload: null, message: 'تعذّر تحميل الإعلانات القديمة حالياً.' };
    }
    const picked = pickAvoidingRepeat(items, 'commercial', (it) => String(it.archiveIds?.[0] || it.id));
    const clip = await resolveCommercialClip(picked);
    const directUrl = clip.directMp4Url || clip.fallbackCdnUrl;
    const payload: CallOrbVideoPayload = directUrl
      ? { kind: 'video', url: directUrl, streamType: 'mp4', title: clip.title, year: clip.year }
      : { kind: 'video', url: clip.embedUrl, streamType: 'iframe', title: clip.title, year: clip.year, aspectRatio: 4 / 3 };
    return { ok: true, mediaType: 'commercial', payload, title: payload.title };
  } catch {
    return { ok: false, mediaType: 'commercial', payload: null, message: 'تعذّر تحميل الإعلان القديم حالياً.' };
  }
}

export async function resolveLiveTvChannel(query?: string, random?: boolean): Promise<ResolvedCallMediaResult> {
  const trimmed = query && !random ? query.trim() : '';
  const queryNorm = trimmed ? normalizeText(trimmed) : '';
  const hint = trimmed ? COUNTRY_QUERY_HINTS.find(([pattern]) => pattern.test(trimmed)) : undefined;
  const targetCountries = hint ? [hint[1]] : [...CURATED_IPTV_COUNTRIES].sort(() => Math.random() - 0.5).slice(0, 3);

  let matchedChannel: TvChannel | null = null;
  let allPlayable: TvChannel[] = [];
  for (const code of targetCountries) {
    try {
      const channels = await fetchCountryChannels(code);
      const playable = channels.filter((ch) => /^https:\/\//i.test(ch.url) && /\.m3u8(?:$|\?)/i.test(ch.url));
      if (playable.length === 0) continue;
      allPlayable = allPlayable.concat(playable);
      if (queryNorm) {
        const hit = playable.find((ch) => {
          const n = normalizeText(ch.name);
          const g = normalizeText(ch.group || '');
          return n.includes(queryNorm) || queryNorm.includes(n) || g.includes(queryNorm);
        });
        if (hit) {
          matchedChannel = hit;
          break;
        }
      } else {
        break;
      }
    } catch {
      // Try next country playlist
    }
  }
  const chosen = matchedChannel || (allPlayable.length > 0 ? pickAvoidingRepeat(allPlayable, 'tv', (ch) => ch.url) : null);
  if (!chosen) {
    return { ok: false, mediaType: 'tv', payload: null, message: 'تعذّر تشغيل قناة تلفزية مباشرة حالياً.' };
  }
  const payload: CallOrbVideoPayload = { kind: 'video', url: chosen.url, streamType: 'hls', title: chosen.name };
  return { ok: true, mediaType: 'tv', payload, title: payload.title };
}
