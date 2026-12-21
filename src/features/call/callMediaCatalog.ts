/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Fast 5-Library Live Media Catalog Resolver for the Morphing Liquid Glass Orb.
 * Sources:
 *  1. `my_song`    — 61 Personal R2 HLS Songs (`/data/songs.json`)
 *  2. `music_song` — 1,893 NL Music Tracks (`/data/nl-music-fv.json`)
 *  3. `x_video`    — Fast R2 HLS X Videos + 43 Drawing MP4 Videos (`/data/videos.json`)
 *  4. `poem`       — Arabic Poetry Verses (`broad-block-7bd7` clean-verses-pool + quote-of-day + curated fallback)
 *  5. `art`        — Museum Paintings (`broad-block-7bd7` museum-pool + `artMuseumService` fallback)
 *
 * Movies are intentionally excluded from `/call` orb presentation.
 */

import { LIQUID_GLASS_ALL_HLS_VIDEOS } from '../liquid-glass/albumsData';
import { fetchUnifiedArtGallery } from '../art/services/artMuseumService';
import { CURATED_CLASSICAL_VERSES, POETRY_API_BASE } from '../poetry/services/poetryApiClient';
import {
  resolveCinemaMovie,
  resolveLiveTvChannel,
  resolveVintageCommercial,
} from './callCinemaAndTvResolvers';
import { resolveItunesSong } from './callItunesResolver';
import type {
  CallOrbArtPayload,
  CallOrbAudioPayload,
  CallOrbMediaPayload,
  CallOrbPoetryPayload,
  CallOrbVideoPayload,
} from './callTypes';

export type PresentNlMediaType =
  | 'my_song'
  | 'music_song'
  | 'itunes_song'
  | 'poem'
  | 'art'
  | 'x_video'
  | 'movie'
  | 'commercial'
  | 'tv'
  | 'close';

export interface PresentNlContentArgs {
  mediaType?: string;
  query?: string;
  random?: boolean;
  index?: number;
  fullListenAndEndCall?: boolean;
}

export interface ResolvedCallMediaResult {
  ok: boolean;
  mediaType: PresentNlMediaType | 'unknown';
  payload: CallOrbMediaPayload | null;
  title?: string;
  artist?: string;
  poet?: string;
  verses?: string;
  recitationText?: string;
  description?: string;
  fullListenAndEndCall?: boolean;
  message?: string;
}

interface RawPersonalSong {
  id?: number | string;
  title?: string;
  url?: string;
}

interface RawMusicTrack {
  id?: number | string;
  title?: string;
  artist?: string;
  url?: string;
}

interface RawDrawingVideo {
  id?: string;
  src?: string;
  hls?: string;
  title?: string;
}

interface NormalizedPoemEntry {
  verses: string;
  poet: string;
  title?: string;
}

interface NormalizedArtEntry {
  url: string;
  title: string;
  artist?: string;
  description?: string;
}

interface NormalizedVideoEntry {
  url: string;
  streamType: 'hls' | 'mp4';
  title: string;
}

const CLEAN_VERSES_POOL_URL = `${POETRY_API_BASE}/clean-verses-pool`;
const QUOTE_OF_DAY_URL = `${POETRY_API_BASE}/quote-of-day`;
const MUSEUM_POOL_URL = `${POETRY_API_BASE}/museum-pool`;

// In-memory catalog caches (fetched once per session)
let personalSongsCache: RawPersonalSong[] | null = null;
let musicTracksCache: RawMusicTrack[] | null = null;
let drawingVideosCache: RawDrawingVideo[] | null = null;
let poemsPoolCache: NormalizedPoemEntry[] | null = null;
let museumPoolCache: NormalizedArtEntry[] | null = null;

// Anti-repeat history per media bucket
const lastPickedUrlByBucket = new Map<string, string>();

function getPublicDataUrl(relativePath: string): string {
  const rawBase =
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}${relativePath.replace(/^\/+/, '')}`;
}

/**
 * Normalizes Arabic & Latin text for resilient fuzzy search (strips tashkeel,
 * unifies Alef/Taa Marbuta/Alef Maksura, strips punctuation, lowercases).
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // Latin accents
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // Arabic diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreFuzzyMatch(queryNorm: string, ...fields: Array<string | undefined>): number {
  if (!queryNorm) return 0;
  const tokens = queryNorm.split(' ').filter((t) => t.length > 0);
  if (tokens.length === 0) return 0;

  let bestScore = 0;
  const combinedNorm = normalizeSearchText(fields.filter(Boolean).join(' '));
  if (!combinedNorm) return 0;

  for (const field of fields) {
    if (!field) continue;
    const norm = normalizeSearchText(field);
    if (!norm) continue;
    if (norm === queryNorm) bestScore = Math.max(bestScore, 120);
    else if (norm.startsWith(queryNorm)) bestScore = Math.max(bestScore, 95);
    else if (norm.includes(queryNorm)) bestScore = Math.max(bestScore, 75);
  }

  if (combinedNorm.includes(queryNorm)) {
    bestScore = Math.max(bestScore, 70);
  }

  let matchedTokens = 0;
  for (const tok of tokens) {
    if (combinedNorm.includes(tok)) {
      matchedTokens += 1;
    }
  }
  if (matchedTokens > 0) {
    const tokenRatio = matchedTokens / tokens.length;
    bestScore = Math.max(bestScore, Math.round(tokenRatio * 60) + matchedTokens * 4);
  }

  return bestScore;
}

function pickRandomAvoidingRepeat<T>(
  items: readonly T[],
  bucketKey: string,
  getKey: (item: T) => string,
): T {
  if (items.length === 1) {
    const only = items[0];
    lastPickedUrlByBucket.set(bucketKey, getKey(only));
    return only;
  }

  const prevKey = lastPickedUrlByBucket.get(bucketKey);
  const candidates = prevKey ? items.filter((item) => getKey(item) !== prevKey) : items;
  const pool = candidates.length > 0 ? candidates : items;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastPickedUrlByBucket.set(bucketKey, getKey(chosen));
  return chosen;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}

async function loadPersonalSongs(): Promise<RawPersonalSong[]> {
  if (personalSongsCache) return personalSongsCache;
  const data = await fetchJsonSafe<unknown>(getPublicDataUrl('data/songs.json'));
  const list = Array.isArray(data)
    ? data.filter(
        (item): item is RawPersonalSong =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as RawPersonalSong).url === 'string' &&
          typeof (item as RawPersonalSong).title === 'string',
      )
    : [];
  if (list.length > 0) {
    personalSongsCache = list;
  }
  return list;
}

async function loadMusicTracks(): Promise<RawMusicTrack[]> {
  if (musicTracksCache) return musicTracksCache;
  const data = await fetchJsonSafe<unknown>(getPublicDataUrl('data/nl-music-fv.json'));
  const list = Array.isArray(data)
    ? data.filter(
        (item): item is RawMusicTrack =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as RawMusicTrack).url === 'string' &&
          typeof (item as RawMusicTrack).title === 'string',
      )
    : [];
  if (list.length > 0) {
    musicTracksCache = list;
  }
  return list;
}

async function loadDrawingVideos(): Promise<RawDrawingVideo[]> {
  if (drawingVideosCache) return drawingVideosCache;
  const data = await fetchJsonSafe<unknown>(getPublicDataUrl('data/videos.json'));
  const list = Array.isArray(data)
    ? data.filter(
        (item): item is RawDrawingVideo =>
          Boolean(item) &&
          typeof item === 'object' &&
          (typeof (item as RawDrawingVideo).src === 'string' ||
            typeof (item as RawDrawingVideo).hls === 'string'),
      )
    : [];
  if (list.length > 0) {
    drawingVideosCache = list;
  }
  return list;
}

function normalizePoemItem(raw: unknown): NormalizedPoemEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const versesRaw =
    (typeof rec.verses === 'string' && rec.verses) ||
    (typeof rec.text === 'string' && rec.text) ||
    (typeof rec.quote === 'string' && rec.quote) ||
    (typeof rec.verse === 'string' && rec.verse) ||
    '';
  const verses = versesRaw.trim();
  if (!verses) return null;

  const poetRaw =
    (typeof rec.poet === 'string' && rec.poet) ||
    (typeof rec.poetName === 'string' && rec.poetName) ||
    (typeof rec.author === 'string' && rec.author) ||
    (rec.poet && typeof rec.poet === 'object' && typeof (rec.poet as Record<string, unknown>).name === 'string'
      ? String((rec.poet as Record<string, unknown>).name)
      : '') ||
    'شاعر عربي';

  const titleRaw =
    (typeof rec.title === 'string' && rec.title.trim()) ||
    (typeof rec.poemTitle === 'string' && rec.poemTitle.trim()) ||
    undefined;

  return {
    verses,
    poet: poetRaw.trim() || 'شاعر عربي',
    title: titleRaw,
  };
}

function extractCandidateArray(raw: unknown, keys: readonly string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(rec[k])) return rec[k] as unknown[];
    }
  }
  return [];
}

async function loadPoemsPool(): Promise<NormalizedPoemEntry[]> {
  if (poemsPoolCache && poemsPoolCache.length > 0) return poemsPoolCache;

  const collected: NormalizedPoemEntry[] = [];

  const poolRaw = await fetchJsonSafe<unknown>(CLEAN_VERSES_POOL_URL);
  for (const item of extractCandidateArray(poolRaw, ['data', 'items', 'verses', 'quotes'])) {
    const normalized = normalizePoemItem(item);
    if (normalized) collected.push(normalized);
  }

  if (collected.length === 0) {
    const qodRaw = await fetchJsonSafe<unknown>(QUOTE_OF_DAY_URL);
    if (qodRaw && typeof qodRaw === 'object') {
      const rec = qodRaw as Record<string, unknown>;
      const direct = normalizePoemItem(rec.data ?? rec);
      if (direct) collected.push(direct);
    }
  }

  // Always merge curated classical fallback verses so poetry resolution never fails
  for (const curated of CURATED_CLASSICAL_VERSES) {
    collected.push({
      verses: curated.text,
      poet: curated.poetName,
      title: curated.poemTitle,
    });
  }

  // Deduplicate by normalized verse text
  const seen = new Set<string>();
  const deduped = collected.filter((p) => {
    const key = normalizeSearchText(p.verses);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (deduped.length > 0) {
    poemsPoolCache = deduped;
  }
  return deduped;
}

function normalizeArtItem(raw: unknown, fallbackIndex: number): NormalizedArtEntry | null {
  if (typeof raw === 'string') {
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url)) return null;
    return {
      url,
      title: `لوحة متحفية #${fallbackIndex + 1}`,
      artist: 'مجموعة متحف NL',
      description: 'لوحة فنية مختارة من المجموعة المتحفية المفتوحة في NL.',
    };
  }
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const url =
    (typeof rec.url === 'string' && rec.url.trim()) ||
    (typeof rec.imageUrl === 'string' && rec.imageUrl.trim()) ||
    (typeof rec.image === 'string' && rec.image.trim()) ||
    '';
  if (!/^https?:\/\//i.test(url)) return null;

  const title =
    (typeof rec.title === 'string' && rec.title.trim()) || `لوحة متحفية #${fallbackIndex + 1}`;
  const artist =
    (typeof rec.artist === 'string' && rec.artist.trim()) ||
    (typeof rec.author === 'string' && rec.author.trim()) ||
    undefined;
  const description =
    (typeof rec.description === 'string' && rec.description.trim()) ||
    (artist ? `عمل فني بعنوان "${title}" للفنان ${artist}.` : `عمل فني بعنوان "${title}".`);

  return { url, title, artist, description };
}

async function loadMuseumPool(): Promise<NormalizedArtEntry[]> {
  if (museumPoolCache && museumPoolCache.length > 0) return museumPoolCache;

  const raw = await fetchJsonSafe<unknown>(MUSEUM_POOL_URL);
  const candidates = extractCandidateArray(raw, ['items', 'data', 'artworks']);
  const normalized = candidates
    .map((item, idx) => normalizeArtItem(item, idx))
    .filter((item): item is NormalizedArtEntry => item !== null);

  if (normalized.length > 0) {
    museumPoolCache = normalized;
  }
  return normalized;
}

async function resolvePersonalSong(
  query?: string,
  random?: boolean,
  fullListenAndEndCall?: boolean,
): Promise<ResolvedCallMediaResult> {
  const songs = await loadPersonalSongs();
  if (songs.length === 0) {
    return {
      ok: false,
      mediaType: 'my_song',
      payload: null,
      message: 'تعذّر تحميل قائمة الأغاني الشخصية حالياً.',
    };
  }

  let picked: RawPersonalSong | null = null;
  const queryNorm = query && !random ? normalizeSearchText(query) : '';

  if (queryNorm) {
    let bestScore = 0;
    for (const song of songs) {
      const score = scoreFuzzyMatch(queryNorm, song.title);
      if (score > bestScore) {
        bestScore = score;
        picked = song;
      }
    }
  }

  if (!picked) {
    picked = pickRandomAvoidingRepeat(songs, 'my_song', (s) => s.url || String(s.title));
  } else {
    lastPickedUrlByBucket.set('my_song', picked.url || String(picked.title));
  }

  const payload: CallOrbAudioPayload = {
    kind: 'audio',
    url: picked.url!,
    title: picked.title!,
    artist: 'Nordine GB',
    autoplay: true,
  };

  return {
    ok: true,
    mediaType: 'my_song',
    payload,
    title: payload.title,
    artist: payload.artist,
    fullListenAndEndCall: Boolean(fullListenAndEndCall),
  };
}

async function resolveMusicSong(
  query?: string,
  random?: boolean,
  fullListenAndEndCall?: boolean,
): Promise<ResolvedCallMediaResult> {
  const tracks = await loadMusicTracks();
  if (tracks.length === 0) {
    return {
      ok: false,
      mediaType: 'music_song',
      payload: null,
      message: 'تعذّر تحميل مكتبة الموسيقى حالياً.',
    };
  }

  let picked: RawMusicTrack | null = null;
  const queryNorm = query && !random ? normalizeSearchText(query) : '';

  if (queryNorm) {
    let bestScore = 0;
    for (const track of tracks) {
      const score = scoreFuzzyMatch(queryNorm, track.title, track.artist);
      if (score > bestScore) {
        bestScore = score;
        picked = track;
      }
    }
  }

  if (!picked && queryNorm) {
    const itunesFallback = await resolveItunesSong(query, false, fullListenAndEndCall);
    if (itunesFallback.ok && itunesFallback.payload) {
      return itunesFallback;
    }
  }

  if (!picked) {
    picked = pickRandomAvoidingRepeat(tracks, 'music_song', (t) => t.url || String(t.title));
  } else {
    lastPickedUrlByBucket.set('music_song', picked.url || String(picked.title));
  }

  const payload: CallOrbAudioPayload = {
    kind: 'audio',
    url: picked.url!,
    title: picked.title!,
    artist: picked.artist || 'NL Music',
    autoplay: true,
  };

  return {
    ok: true,
    mediaType: 'music_song',
    payload,
    title: payload.title,
    artist: payload.artist,
    fullListenAndEndCall: Boolean(fullListenAndEndCall),
  };
}

async function resolveXVideo(index?: number): Promise<ResolvedCallMediaResult> {
  if (index === undefined) {
    const roll = Math.random();
    if (roll < 0.28) {
      const comm = await resolveVintageCommercial(undefined, true);
      if (comm.ok && comm.payload) return comm;
    } else if (roll < 0.44) {
      const liveTv = await resolveLiveTvChannel(undefined, true);
      if (liveTv.ok && liveTv.payload) return liveTv;
    } else if (roll < 0.56) {
      const cinema = await resolveCinemaMovie(undefined, true);
      if (cinema.ok && cinema.payload) return cinema;
    }
  }

  const drawings = await loadDrawingVideos();

  const pool: NormalizedVideoEntry[] = [
    ...LIQUID_GLASS_ALL_HLS_VIDEOS.map((url, idx) => ({
      url,
      streamType: (/\.m3u8(\?|$)/i.test(url) ? 'hls' : 'mp4') as 'hls' | 'mp4',
      title: `فيديو X #${idx + 1}`,
    })),
    ...drawings
      .map((d, idx) => {
        const rawUrl = (d.hls && d.hls.trim()) || (d.src && d.src.trim()) || '';
        if (!rawUrl) return null;
        return {
          url: rawUrl,
          streamType: (/\.m3u8(\?|$)/i.test(rawUrl) ? 'hls' : 'mp4') as 'hls' | 'mp4',
          title: d.title?.trim() || `فيديو رسومات #${idx + 1}`,
        };
      })
      .filter((v): v is NormalizedVideoEntry => v !== null),
  ];

  if (pool.length === 0) {
    return {
      ok: false,
      mediaType: 'x_video',
      payload: null,
      message: 'لا توجد فيديوهات متاحة حالياً.',
    };
  }

  let picked: NormalizedVideoEntry;
  if (typeof index === 'number' && Number.isFinite(index)) {
    const safeIdx = Math.max(0, Math.min(pool.length - 1, Math.floor(index)));
    picked = pool[safeIdx];
    lastPickedUrlByBucket.set('x_video', picked.url);
  } else {
    picked = pickRandomAvoidingRepeat(pool, 'x_video', (v) => v.url);
  }

  const payload: CallOrbVideoPayload = {
    kind: 'video',
    url: picked.url,
    streamType: picked.streamType,
    title: picked.title,
  };

  return {
    ok: true,
    mediaType: 'x_video',
    payload,
    title: payload.title,
  };
}

async function resolvePoem(query?: string, random?: boolean): Promise<ResolvedCallMediaResult> {
  const poems = await loadPoemsPool();
  if (poems.length === 0) {
    return {
      ok: false,
      mediaType: 'poem',
      payload: null,
      message: 'تعذّر تحميل الأبيات الشعرية حالياً.',
    };
  }

  let picked: NormalizedPoemEntry | null = null;
  const queryNorm = query && !random ? normalizeSearchText(query) : '';

  if (queryNorm) {
    let bestScore = 0;
    for (const entry of poems) {
      const score = scoreFuzzyMatch(queryNorm, entry.poet, entry.title, entry.verses);
      if (score > bestScore) {
        bestScore = score;
        picked = entry;
      }
    }
  }

  if (!picked) {
    picked = pickRandomAvoidingRepeat(poems, 'poem', (p) => `${p.poet}:${p.verses}`);
  } else {
    lastPickedUrlByBucket.set('poem', `${picked.poet}:${picked.verses}`);
  }

  const payload: CallOrbPoetryPayload = {
    kind: 'poetry',
    verses: picked.verses,
    poet: picked.poet,
    title: picked.title,
  };

  return {
    ok: true,
    mediaType: 'poem',
    payload,
    poet: payload.poet,
    title: payload.title,
    verses: payload.verses,
    recitationText: payload.verses,
  };
}

async function resolveArt(query?: string, random?: boolean): Promise<ResolvedCallMediaResult> {
  const queryTrimmed = query && !random ? query.trim() : '';
  const queryNorm = queryTrimmed ? normalizeSearchText(queryTrimmed) : '';

  const pool = await loadMuseumPool();

  // If the user explicitly asked for an artist/topic, first check rich museum pool entries,
  // then query `artMuseumService` for real titled paintings matching the query.
  let picked: NormalizedArtEntry | null = null;

  if (queryNorm && pool.length > 0) {
    let bestScore = 0;
    for (const item of pool) {
      const score = scoreFuzzyMatch(queryNorm, item.title, item.artist, item.description);
      if (score > bestScore) {
        bestScore = score;
        picked = item;
      }
    }
  }

  if (!picked && (queryTrimmed || pool.length === 0)) {
    try {
      const pieces = await fetchUnifiedArtGallery('paintings', queryTrimmed, 1);
      if (pieces.length > 0) {
        const piece = pickRandomAvoidingRepeat(pieces, 'art_museum', (p) => p.imageUrl || p.id);
        picked = {
          url: piece.imageUrl,
          title: piece.title || 'لوحة فنية',
          artist: piece.artist || undefined,
          description: [
            piece.title,
            piece.artist ? `للفنان ${piece.artist}` : '',
            piece.dateDisplay ? `(${piece.dateDisplay})` : '',
            piece.mediumDisplay || '',
            piece.sourceLabel || '',
          ]
            .filter(Boolean)
            .join(' — '),
        };
      }
    } catch {
      // Fall through to museum-pool fallback
    }
  }

  if (!picked && pool.length > 0) {
    picked = pickRandomAvoidingRepeat(pool, 'art_pool', (item) => item.url);
  }

  if (!picked) {
    return {
      ok: false,
      mediaType: 'art',
      payload: null,
      message: 'تعذّر العثور على لوحة فنية متاحة حالياً.',
    };
  }

  const payload: CallOrbArtPayload = {
    kind: 'art',
    url: picked.url,
    title: picked.title,
    artist: picked.artist,
  };

  return {
    ok: true,
    mediaType: 'art',
    payload,
    title: payload.title,
    artist: payload.artist,
    description:
      picked.description ||
      (payload.artist ? `${payload.title} — ${payload.artist}` : payload.title),
  };
}

/**
 * Main resolver invoked when Gemini Live calls `present_nl_content`.
 */
export async function resolveCallMediaContent(
  args: PresentNlContentArgs,
): Promise<ResolvedCallMediaResult> {
  const mediaType = typeof args.mediaType === 'string' ? args.mediaType.trim() : '';

  switch (mediaType) {
    case 'close':
      return {
        ok: true,
        mediaType: 'close',
        payload: null,
        message: 'تم إغلاق العرض والعودة إلى واجهة المكالمة.',
      };
    case 'my_song':
      return resolvePersonalSong(args.query, args.random, args.fullListenAndEndCall);
    case 'music_song':
      return resolveMusicSong(args.query, args.random, args.fullListenAndEndCall);
    case 'itunes_song':
      return resolveItunesSong(args.query, args.random, args.fullListenAndEndCall);
    case 'x_video':
      return resolveXVideo(args.index);
    case 'movie':
      return resolveCinemaMovie(args.query, args.random);
    case 'commercial':
      return resolveVintageCommercial(args.query, args.random);
    case 'tv':
      return resolveLiveTvChannel(args.query, args.random);
    case 'poem':
      return resolvePoem(args.query, args.random);
    case 'art':
      return resolveArt(args.query, args.random);
    default:
      return {
        ok: false,
        mediaType: 'unknown',
        payload: null,
        message: `نوع محتوى غير مدعوم: ${mediaType || 'empty'}`,
      };
  }
}

/**
 * Clears cached catalogs and anti-repeat history (useful for unit tests).
 */
export function resetCallMediaCatalogCaches(): void {
  personalSongsCache = null;
  musicTracksCache = null;
  drawingVideosCache = null;
  poemsPoolCache = null;
  museumPoolCache = null;
  lastPickedUrlByBucket.clear();
}
