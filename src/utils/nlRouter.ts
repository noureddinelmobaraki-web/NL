/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal Clean URL Router for the NL Platform (GitHub Pages `/NL/` SPA).
 * Owns all canonical URL parsing, building, legacy query backward-compatibility,
 * and synchronous GitHub Pages 404 redirect restoration.
 */

import type React from 'react';
import type { CinemaTab, PageId } from '../context/navigationController';
import type { ArtTabId } from '../features/art/types/art.types';
import { CRAFT_SUITE_APPS, type CraftSuitePageId } from '../features/craftSuite/craftSuiteRegistry';
import type { LiquidGlassMode } from '../features/liquid-glass/stages/orbs/useQuadLensWebGL';

export const VALID_ROUTE_ROOTS = [
  'home',
  'movies',
  'series',
  'anime',
  'cartoon',
  'sharat',
  'noir',
  'commercials',
  'art',
  'magazines',
  'manga',
  'poetry',
  'quran',
  'tv',
  'games',
  'music',
  'music-battle',
  'musicbattle',
  'radio',
  'earth',
  'globe',
  'gods-eye',
  'room',
  'song',
  'portal',
  'liquid-glass',
  'books',
  'audiobooks',
  'albums',
  'videos',
  'retro',
  'xp',
  'about',
  'accounts',
  'profile',
  'portrait',
  'sub',
  'subtitles',
  'txt-to-audio',
  'txttoaudio',
  'tts',
  'bg-re',
  'bgre',
  'bg-remover',
  'ai-images',
  'aiimages',
  'photo-lab',
  'photolab',
  'photocraft',
  'chat',
  'ai-chat',
  'vid-edit',
  'videdit',
  'video-editor',
  'audio-edit',
  'audioedit',
  'audio-editor',
  'audio-studio',
  'design',
  'video-lab',
  'videolab',
  'audio-lab',
  'audiolab',
  'design-lab',
  'designlab',
  'motion-lab',
  'motionlab',
  'vector-lab',
  'vectorlab',
  'pdf-lab',
  'pdflab',
  'deck-lab',
  'decklab',
  'sheet-lab',
  'sheetlab',
  'word-lab',
  'wordlab',
  'cad-lab',
  'cadlab',
  '3d-lab',
  '3dlab',
  'three-d-lab',
  'filmcraft',
  'soundcraft',
  'figcraft',
  'effectcraft',
  'vectorcraft',
  'pdfcraft',
  'deckcraft',
  'gridcraft',
  'wordcraft',
  'cadcraft',
  'texturecraft',
  'converter',
  'convert',
  'call',
  'voice-call',
  'ai-video',
  'aivideo',
  'video-ai',
  'voice-cloning',
  'voicecloning',
  'voice-clone',
  'vocal-remover',
  'vocalremover',
  'stem-lab',
  'audio-enhance',
  'ai-music',
  'aimusic',
  'music-ai',
  'ai-style-lab',
  'aistylelab',
  'style-lab',
  'admin',
] as const;

export type ValidRouteRoot = (typeof VALID_ROUTE_ROOTS)[number];

export interface ParsedNlRoute {
  page: PageId;
  /** True when the route explicitly targets Classic MainHomeScreen (`/home`) rather than the bare World Wheel (`/`). */
  explicitHome?: boolean;
  cinemaTab?: CinemaTab;
  liquidGlassMode?: LiquidGlassMode;
  artTab?: ArtTabId;
  poetryKind?: 'poet' | 'poem';
  itemId?: string;
  listSlug?: string;
  leagueSlug?: string;
  season?: number;
  episode?: number;
  watching?: boolean;
  /** True when the clean route is `/NL/about` (canonical artist profile alias). */
  isAboutAlias?: boolean;
  /** Preserves `/NL/song/<slug>/` canonical slug when booted from a hybrid song page. */
  songSlug?: string;
  /** True when the clean route targets the authenticated user's own `/NL/profile` overlay. */
  profileOpen?: boolean;
  /** True when the URL used legacy `?view=...` or `?id=...` query parameters and should be canonicalized. */
  isLegacyQuery?: boolean;
  /** Clean admin archive scope slug when route matches `/admin/archive/:scope`. */
  adminArchiveScope?: string;
  /** True when the clean route targets the full-screen `/admin` Command Center. */
  adminCommandCenter?: boolean;
}

export type NlRouteInput = Partial<Omit<ParsedNlRoute, 'page'>> & {
  page?: PageId | 'profile';
};

/** Returns base path without trailing slash (e.g. `""` at root or `"/NL"`). */
export function getBasePath(): string {
  const raw =
    (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  return raw.replace(/\/+$/, '');
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parsePositiveInt(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function stripBaseFromPathname(pathname: string): string {
  const base = getBasePath();
  const prefixes = base ? [base] : ['/NL'];
  for (const prefix of prefixes) {
    if (pathname === prefix || pathname === `${prefix}/`) {
      return '/';
    }
    if (pathname.startsWith(`${prefix}/`)) {
      return pathname.slice(prefix.length);
    }
    if (pathname.toLowerCase().startsWith(`${prefix.toLowerCase()}/`)) {
      return pathname.slice(prefix.length);
    }
    if (pathname.toLowerCase() === prefix.toLowerCase()) {
      return '/';
    }
  }
  return pathname || '/';
}

const LEGACY_VIEW_MAP: Record<
  string,
  Pick<ParsedNlRoute, 'page' | 'cinemaTab' | 'liquidGlassMode' | 'artTab'>
> = {
  home: { page: 'home' },
  games: { page: 'games' },
  movies: { page: 'cinema', cinemaTab: 'movies' },
  cinema: { page: 'cinema', cinemaTab: 'movies' },
  series: { page: 'cinema', cinemaTab: 'series' },
  anime: { page: 'anime' },
  cartoon: { page: 'cartoon' },
  sharat: { page: 'sharat' },
  noir: { page: 'noir' },
  commercials: { page: 'commercials' },
  art: { page: 'art', artTab: 'photos' },
  magazines: { page: 'magazines' },
  manga: { page: 'manga' },
  manhwa: { page: 'manga' },
  webtoon: { page: 'manga' },
  poetry: { page: 'poetry' },
  quran: { page: 'quran' },
  mushaf: { page: 'quran' },
  tv: { page: 'tv' },
  nltv: { page: 'tv' },
  retro: { page: 'retro' },
  xp: { page: 'xp' },
  music: { page: 'music' },
  'music-battle': { page: 'musicBattle' },
  musicbattle: { page: 'musicBattle' },
  radio: { page: 'radio' },
  earth: { page: 'earth' },
  globe: { page: 'earth' },
  'gods-eye': { page: 'earth' },
  room: { page: 'room' },
  about: { page: 'portrait' },
  accounts: { page: 'accounts' },
  portrait: { page: 'portrait' },
  portal: { page: 'liquidGlass', liquidGlassMode: 'orbs' },
  'liquid-glass': { page: 'liquidGlass', liquidGlassMode: 'orbs' },
  liquidglass: { page: 'liquidGlass', liquidGlassMode: 'orbs' },
  books: { page: 'liquidGlass', liquidGlassMode: 'books' },
  audiobooks: { page: 'liquidGlass', liquidGlassMode: 'audiobooks' },
  albums: { page: 'liquidGlass', liquidGlassMode: 'sun' },
  videos: { page: 'liquidGlass', liquidGlassMode: 'video' },
  sub: { page: 'sub' },
  subtitles: { page: 'sub' },
  'txt-to-audio': { page: 'txtToAudio' },
  txttoaudio: { page: 'txtToAudio' },
  tts: { page: 'txtToAudio' },
  'bg-re': { page: 'bgRe' },
  bgre: { page: 'bgRe' },
  'bg-remover': { page: 'bgRe' },
  'ai-images': { page: 'aiImages' },
  aiimages: { page: 'aiImages' },
  images: { page: 'aiImages' },
  'photo-lab': { page: 'photoLab' },
  photolab: { page: 'photoLab' },
  photocraft: { page: 'photoLab' },
  chat: { page: 'chat' },
  'ai-chat': { page: 'chat' },
  'vid-edit': { page: 'videoLab' },
  videdit: { page: 'videoLab' },
  'video-editor': { page: 'videoLab' },
  'video-lab': { page: 'videoLab' },
  videolab: { page: 'videoLab' },
  filmcraft: { page: 'videoLab' },
  'audio-edit': { page: 'audioLab' },
  audioedit: { page: 'audioLab' },
  'audio-editor': { page: 'audioLab' },
  'audio-studio': { page: 'audioLab' },
  'audio-lab': { page: 'audioLab' },
  audiolab: { page: 'audioLab' },
  soundcraft: { page: 'audioLab' },
  design: { page: 'designLab' },
  canva: { page: 'designLab' },
  'studio-design': { page: 'designLab' },
  'design-lab': { page: 'designLab' },
  designlab: { page: 'designLab' },
  figcraft: { page: 'designLab' },
  'motion-lab': { page: 'motionLab' },
  motionlab: { page: 'motionLab' },
  effectcraft: { page: 'motionLab' },
  'vector-lab': { page: 'vectorLab' },
  vectorlab: { page: 'vectorLab' },
  vectorcraft: { page: 'vectorLab' },
  'pdf-lab': { page: 'pdfLab' },
  pdflab: { page: 'pdfLab' },
  pdfcraft: { page: 'pdfLab' },
  'deck-lab': { page: 'deckLab' },
  decklab: { page: 'deckLab' },
  deckcraft: { page: 'deckLab' },
  'sheet-lab': { page: 'sheetLab' },
  sheetlab: { page: 'sheetLab' },
  gridcraft: { page: 'sheetLab' },
  'word-lab': { page: 'wordLab' },
  wordlab: { page: 'wordLab' },
  wordcraft: { page: 'wordLab' },
  'cad-lab': { page: 'cadLab' },
  cadlab: { page: 'cadLab' },
  cadcraft: { page: 'cadLab' },
  '3d-lab': { page: 'threeDLab' },
  '3dlab': { page: 'threeDLab' },
  'three-d-lab': { page: 'threeDLab' },
  texturecraft: { page: 'threeDLab' },
  converter: { page: 'converter' },
  convert: { page: 'converter' },
  call: { page: 'call' },
  live: { page: 'call' },
  'voice-call': { page: 'call' },
  'ai-video': { page: 'aiVideo' },
  aivideo: { page: 'aiVideo' },
  'video-ai': { page: 'aiVideo' },
  'voice-cloning': { page: 'voiceCloning' },
  voicecloning: { page: 'voiceCloning' },
  'voice-clone': { page: 'voiceCloning' },
  'vocal-remover': { page: 'vocalRemover' },
  vocalremover: { page: 'vocalRemover' },
  'stem-lab': { page: 'vocalRemover' },
  'audio-enhance': { page: 'vocalRemover' },
  'ai-music': { page: 'aiMusic' },
  aimusic: { page: 'aiMusic' },
  'music-ai': { page: 'aiMusic' },
  'ai-style-lab': { page: 'aiStyleLab' },
  aistylelab: { page: 'aiStyleLab' },
  'style-lab': { page: 'aiStyleLab' },
};

function parseArtTab(raw?: string | null): ArtTabId {
  if (raw === 'drawings' || raw === 'avatars' || raw === 'photos') return raw;
  return 'photos';
}

function parseLiquidStage(raw?: string | null): LiquidGlassMode | undefined {
  if (
    raw === 'orbs' ||
    raw === 'video' ||
    raw === 'sun' ||
    raw === 'books' ||
    raw === 'audiobooks'
  ) {
    return raw;
  }
  if (raw === 'albums') return 'sun';
  if (raw === 'videos') return 'video';
  return undefined;
}

/**
 * Parse any clean `/NL/...` pathname or legacy `?view=...` query URL into a strongly typed `ParsedNlRoute`.
 */
export function parseNlLocation(
  loc?: Pick<Location, 'pathname' | 'search' | 'hash'>,
): ParsedNlRoute {
  if (typeof window === 'undefined' && !loc) {
    return { page: 'home' };
  }
  const target = loc ?? window.location;
  const relativePath = stripBaseFromPathname(target.pathname || '/');
  const segs = relativePath
    .split('/')
    .filter(Boolean)
    .map((s) => safeDecode(s));
  const params = new URLSearchParams(target.search || '');

  // 1. Clean path parsing
  if (segs.length > 0) {
    const root = segs[0].toLowerCase();

    if (root === 'home') {
      return { page: 'home', explicitHome: true };
    }

    if (root === 'movies') {
      const itemId = segs[1] || params.get('id') || params.get('movie') || undefined;
      const watching = segs[2]?.toLowerCase() === 'watch';
      const isLegacyQuery = Boolean(!segs[1] && (params.has('id') || params.has('movie')));
      return {
        page: 'cinema',
        cinemaTab: 'movies',
        itemId,
        watching,
        isLegacyQuery,
      };
    }

    if (root === 'series') {
      const itemId = segs[1] || params.get('id') || params.get('series') || undefined;
      let season: number | undefined;
      let episode: number | undefined;
      let watching = false;
      if (segs[2]?.toLowerCase() === 's' && segs[3]) {
        season = parsePositiveInt(segs[3]);
        if (segs[4]?.toLowerCase() === 'e' && segs[5]) {
          episode = parsePositiveInt(segs[5]);
          watching = segs[6]?.toLowerCase() === 'watch';
        } else if (segs[4]?.toLowerCase() === 'watch') {
          watching = true;
        }
      } else if (segs[2]?.toLowerCase() === 'watch') {
        watching = true;
      }
      if (!season) season = parsePositiveInt(params.get('s'));
      if (!episode) episode = parsePositiveInt(params.get('e'));
      return {
        page: 'cinema',
        cinemaTab: 'series',
        itemId,
        season,
        episode,
        watching,
        isLegacyQuery: Boolean(params.has('id') || params.has('s') || params.has('e')),
      };
    }

    if (root === 'anime') {
      const itemId = segs[1] || params.get('animeId') || undefined;
      let episode: number | undefined;
      let watching = false;
      if (segs[2]?.toLowerCase() === 'e' && segs[3]) {
        episode = parsePositiveInt(segs[3]);
        watching = segs[4]?.toLowerCase() === 'watch';
      } else if (segs[2]?.toLowerCase() === 'watch') {
        watching = true;
      }
      if (!episode) episode = parsePositiveInt(params.get('ep'));
      return {
        page: 'anime',
        itemId,
        episode,
        watching,
        isLegacyQuery: Boolean(params.has('animeId') || params.has('ep')),
      };
    }

    if (root === 'cartoon') {
      const itemId = segs[1] || params.get('id') || undefined;
      let episode: number | undefined;
      let watching = false;
      if (segs[2]?.toLowerCase() === 'e' && segs[3]) {
        episode = parsePositiveInt(segs[3]);
        watching = segs[4]?.toLowerCase() === 'watch';
      } else if (segs[2]?.toLowerCase() === 'watch') {
        watching = true;
      }
      if (!episode) episode = parsePositiveInt(params.get('ep'));
      return {
        page: 'cartoon',
        itemId,
        episode,
        watching,
        isLegacyQuery: Boolean(params.has('id') || params.has('ep')),
      };
    }

    if (root === 'sharat') {
      return { page: 'sharat', itemId: segs[1] || undefined };
    }

    if (root === 'noir') {
      return {
        page: 'noir',
        itemId: segs[1] || undefined,
        watching: segs[2]?.toLowerCase() === 'watch',
      };
    }

    if (root === 'commercials') {
      return { page: 'commercials', itemId: segs[1] || undefined };
    }

    if (root === 'art') {
      const sub = segs[1]?.toLowerCase();
      if (sub === 'piece' && segs[2]) {
        return {
          page: 'art',
          artTab: 'photos',
          itemId: segs[2],
        };
      }
      return {
        page: 'art',
        artTab: parseArtTab(sub || params.get('tab')),
        isLegacyQuery: Boolean(!sub && params.has('tab')),
      };
    }

    if (root === 'magazines') {
      return { page: 'magazines', itemId: segs[1] || undefined };
    }

    if (root === 'manga') {
      const itemId = segs[1] || params.get('manga') || params.get('id') || undefined;
      return {
        page: 'manga',
        itemId,
        isLegacyQuery: Boolean(!segs[1] && (params.has('manga') || params.has('id'))),
      };
    }

    if (root === 'poetry') {
      const sub = segs[1]?.toLowerCase();
      if (sub === 'poet' && segs[2]) {
        return { page: 'poetry', poetryKind: 'poet', itemId: segs[2] };
      }
      if (sub === 'poem' && segs[2]) {
        return { page: 'poetry', poetryKind: 'poem', itemId: segs[2] };
      }
      if (segs[1]) {
        return { page: 'poetry', poetryKind: 'poem', itemId: segs[1] };
      }
      return { page: 'poetry' };
    }

    if (root === 'quran') {
      return { page: 'quran', itemId: segs[1] || undefined };
    }

    if (root === 'tv') {
      return { page: 'tv', itemId: segs[1] || undefined };
    }

    if (root === 'games') {
      return { page: 'games', itemId: segs[1] || undefined };
    }

    if (root === 'music') {
      return {
        page: 'music',
        itemId: segs[1] || params.get('song') || undefined,
        isLegacyQuery: Boolean(!segs[1] && params.has('song')),
      };
    }

    if (root === 'music-battle' || root === 'musicbattle') {
      return {
        page: 'musicBattle',
        leagueSlug: segs[1] || undefined,
      };
    }

    if (root === 'radio') {
      const itemId = segs[1] || params.get('station') || params.get('id') || undefined;
      return {
        page: 'radio',
        itemId,
        isLegacyQuery: Boolean(!segs[1] && (params.has('station') || params.has('id'))),
      };
    }

    if (root === 'earth' || root === 'globe' || root === 'gods-eye') {
      return {
        page: 'earth',
        itemId: segs[1] || undefined,
      };
    }

    if (root === 'room') {
      return {
        page: 'room',
        itemId: segs[1] || undefined,
      };
    }

    if (root === 'song') {
      const domSongId =
        !loc && typeof document !== 'undefined'
          ? document.getElementById('root')?.dataset.nlSongId || undefined
          : undefined;
      return {
        page: 'music',
        itemId: domSongId || params.get('song') || segs[1] || undefined,
        songSlug: segs[1] || undefined,
      };
    }

    if (root === 'portal' || root === 'liquid-glass') {
      const legacyStage = parseLiquidStage(params.get('stage'));
      return {
        page: 'liquidGlass',
        liquidGlassMode: legacyStage || 'orbs',
        isLegacyQuery: root === 'liquid-glass' || Boolean(legacyStage),
      };
    }

    if (root === 'books') {
      return {
        page: 'liquidGlass',
        liquidGlassMode: 'books',
        itemId: segs[1] || undefined,
      };
    }

    if (root === 'audiobooks') {
      return {
        page: 'liquidGlass',
        liquidGlassMode: 'audiobooks',
        itemId: segs[1] || undefined,
      };
    }

    if (root === 'albums') {
      return {
        page: 'liquidGlass',
        liquidGlassMode: 'sun',
        itemId: segs[1] || undefined,
      };
    }

    if (root === 'videos') {
      return {
        page: 'liquidGlass',
        liquidGlassMode: 'video',
      };
    }

    if (root === 'retro') return { page: 'retro' };
    if (root === 'xp') return { page: 'xp' };
    if (root === 'about') return { page: 'portrait', isAboutAlias: true };
    if (root === 'accounts') {
      const listSlug =
        segs[2]?.toLowerCase() === 'lists' && segs[3] ? segs[3] : undefined;
      return { page: 'accounts', itemId: segs[1] || undefined, listSlug };
    }
    if (root === 'profile') {
      return { page: 'home', profileOpen: true };
    }
    if (root === 'portrait') return { page: 'portrait' };
    if (root === 'sub' || root === 'subtitles') return { page: 'sub' };
    if (root === 'txt-to-audio' || root === 'txttoaudio' || root === 'tts') return { page: 'txtToAudio' };
    if (root === 'bg-re' || root === 'bgre' || root === 'bg-remover') return { page: 'bgRe' };
    if (root === 'ai-images' || root === 'aiimages') return { page: 'aiImages' };
    if (root === 'photo-lab' || root === 'photolab' || root === 'photocraft') {
      return { page: 'photoLab' };
    }
    if (root === 'chat' || root === 'ai-chat') return { page: 'chat' };
    // NL Craft Suite (11 full-screen WASM labs + legacy redirects /vid-edit, /audio-edit, /design)
    const craftDirectMatch = CRAFT_SUITE_APPS.find(
      (app) =>
        root === app.slug ||
        root === app.craftSlug ||
        root === app.slug.replace(/-/g, '') ||
        app.legacyRoutes.some((legacy) => legacy.replace(/^\//, '').toLowerCase() === root),
    );
    if (craftDirectMatch) {
      return { page: craftDirectMatch.pageId };
    }
    if (root === 'videdit' || root === 'video-editor') {
      return { page: 'videoLab' };
    }
    if (root === 'audioedit' || root === 'audio-editor' || root === 'audio-studio') {
      return { page: 'audioLab' };
    }
    if (root === 'three-d-lab' || root === '3dlab') {
      return { page: 'threeDLab' };
    }
    if (root === 'converter' || root === 'convert') return { page: 'converter' };
    if (root === 'call' || root === 'voice-call') return { page: 'call' };
    if (root === 'ai-video' || root === 'aivideo' || root === 'video-ai') {
      return { page: 'aiVideo' };
    }
    if (
      root === 'voice-cloning' ||
      root === 'voicecloning' ||
      root === 'voice-clone'
    ) {
      return { page: 'voiceCloning' };
    }
    if (
      root === 'vocal-remover' ||
      root === 'vocalremover' ||
      root === 'stem-lab' ||
      root === 'audio-enhance'
    ) {
      return { page: 'vocalRemover' };
    }
    if (
      root === 'ai-music' ||
      root === 'aimusic' ||
      root === 'music-ai'
    ) {
      return { page: 'aiMusic' };
    }
    if (
      root === 'ai-style-lab' ||
      root === 'aistylelab' ||
      root === 'style-lab'
    ) {
      return { page: 'aiStyleLab' };
    }
    if (root === 'admin' && segs[1]?.toLowerCase() === 'archive') {
      return {
        page: 'home',
        adminArchiveScope: segs[2] ? segs[2].toLowerCase() : 'ai-images',
      };
    }
    if (root === 'admin') {
      return {
        page: 'admin',
        adminCommandCenter: true,
      };
    }
  }

  // 2. Legacy query-parameter resolution (100% backward compatible)
  const rawView = (params.get('view') || '').toLowerCase();
  if (rawView && LEGACY_VIEW_MAP[rawView]) {
    const mapped = { ...LEGACY_VIEW_MAP[rawView] };
    const result: ParsedNlRoute = { ...mapped, isLegacyQuery: true };

    if (result.page === 'art') {
      result.artTab = parseArtTab(params.get('tab'));
      const piece = params.get('piece');
      if (piece) result.itemId = piece;
    } else if (result.page === 'liquidGlass') {
      const stage = parseLiquidStage(params.get('stage'));
      if (stage) result.liquidGlassMode = stage;
      const itemId =
        params.get('book') || params.get('audiobook') || params.get('album') || params.get('id');
      if (itemId) result.itemId = itemId;
    } else if (result.page === 'cinema') {
      const legacyType = params.get('type');
      if (legacyType === 'tv' || legacyType === 'series') {
        result.cinemaTab = 'series';
      } else if (legacyType === 'movie') {
        result.cinemaTab = 'movies';
      }
      const id = params.get('id') || params.get('movie') || params.get('series');
      if (id) result.itemId = id;
      result.season = parsePositiveInt(params.get('s'));
      result.episode = parsePositiveInt(params.get('e'));
    } else if (result.page === 'anime') {
      const animeId = params.get('animeId') || params.get('id');
      if (animeId) result.itemId = animeId;
      result.episode = parsePositiveInt(params.get('ep'));
    } else if (result.page === 'music') {
      const song = params.get('song');
      if (song) result.itemId = song;
    } else {
      const id = params.get('id') || params.get('game') || params.get('account');
      if (id) result.itemId = id;
    }
    return result;
  }

  // Direct legacy item params without `?view=`
  const songParam = params.get('song');
  if (songParam) {
    return { page: 'music', itemId: songParam, isLegacyQuery: true };
  }

  const animeIdParam = params.get('animeId');
  if (animeIdParam) {
    return {
      page: 'anime',
      itemId: animeIdParam,
      episode: parsePositiveInt(params.get('ep')),
      isLegacyQuery: true,
    };
  }

  const movieParam = params.get('movie');
  if (movieParam) {
    return {
      page: 'cinema',
      cinemaTab: 'movies',
      itemId: movieParam,
      isLegacyQuery: true,
    };
  }

  const idParam = params.get('id');
  const typeParam = params.get('type');
  if (idParam && (typeParam === 'movie' || typeParam === 'tv')) {
    return {
      page: 'cinema',
      cinemaTab: typeParam === 'tv' ? 'series' : 'movies',
      itemId: idParam,
      season: parsePositiveInt(params.get('s')),
      episode: parsePositiveInt(params.get('e')),
      isLegacyQuery: true,
    };
  }

  // Legacy boolean flag params (`?movies=1`, `?music=1`, etc.)
  const booleanChecks: Array<[string, ParsedNlRoute]> = [
    ['movies', { page: 'cinema', cinemaTab: 'movies', isLegacyQuery: true }],
    ['series', { page: 'cinema', cinemaTab: 'series', isLegacyQuery: true }],
    ['music', { page: 'music', isLegacyQuery: true }],
    ['music-battle', { page: 'musicBattle', isLegacyQuery: true }],
    ['radio', { page: 'radio', isLegacyQuery: true }],
    ['earth', { page: 'earth', isLegacyQuery: true }],
    ['globe', { page: 'earth', isLegacyQuery: true }],
    ['room', { page: 'room', isLegacyQuery: true }],
    ['games', { page: 'games', isLegacyQuery: true }],
    ['anime', { page: 'anime', isLegacyQuery: true }],
    ['cartoon', { page: 'cartoon', isLegacyQuery: true }],
    ['sharat', { page: 'sharat', isLegacyQuery: true }],
    ['noir', { page: 'noir', isLegacyQuery: true }],
    ['commercials', { page: 'commercials', isLegacyQuery: true }],
    ['art', { page: 'art', artTab: parseArtTab(params.get('tab')), isLegacyQuery: true }],
    ['magazines', { page: 'magazines', isLegacyQuery: true }],
    ['manga', { page: 'manga', isLegacyQuery: true }],
    ['poetry', { page: 'poetry', isLegacyQuery: true }],
    ['quran', { page: 'quran', isLegacyQuery: true }],
    ['tv', { page: 'tv', isLegacyQuery: true }],
    ['books', { page: 'liquidGlass', liquidGlassMode: 'books', isLegacyQuery: true }],
    ['audiobooks', { page: 'liquidGlass', liquidGlassMode: 'audiobooks', isLegacyQuery: true }],
    ['albums', { page: 'liquidGlass', liquidGlassMode: 'sun', isLegacyQuery: true }],
    ['retro', { page: 'retro', isLegacyQuery: true }],
    ['xp', { page: 'xp', isLegacyQuery: true }],
    ['about', { page: 'portrait', isAboutAlias: true, isLegacyQuery: true }],
    ['drawings', { page: 'art', artTab: 'drawings', isLegacyQuery: true }],
    ['videos', { page: 'liquidGlass', liquidGlassMode: 'video', isLegacyQuery: true }],
    ['accounts', { page: 'accounts', isLegacyQuery: true }],
    ['profile', { page: 'home', profileOpen: true, isLegacyQuery: true }],
    ['portrait', { page: 'portrait', isLegacyQuery: true }],
    ['sub', { page: 'sub', isLegacyQuery: true }],
    ['txt-to-audio', { page: 'txtToAudio', isLegacyQuery: true }],
    ['bg-re', { page: 'bgRe', isLegacyQuery: true }],
    ['ai-images', { page: 'aiImages', isLegacyQuery: true }],
    ['photo-lab', { page: 'photoLab', isLegacyQuery: true }],
    ['photolab', { page: 'photoLab', isLegacyQuery: true }],
    ['photocraft', { page: 'photoLab', isLegacyQuery: true }],
    ['chat', { page: 'chat', isLegacyQuery: true }],
    ['vid-edit', { page: 'videoLab', isLegacyQuery: true }],
    ['audio-edit', { page: 'audioLab', isLegacyQuery: true }],
    ['design', { page: 'designLab', isLegacyQuery: true }],
    ...CRAFT_SUITE_APPS.map(
      (app): [string, ParsedNlRoute] => [app.slug, { page: app.pageId, isLegacyQuery: true }],
    ),
    ['converter', { page: 'converter', isLegacyQuery: true }],
    ['call', { page: 'call', isLegacyQuery: true }],
    ['ai-video', { page: 'aiVideo', isLegacyQuery: true }],
    ['voice-cloning', { page: 'voiceCloning', isLegacyQuery: true }],
    ['vocal-remover', { page: 'vocalRemover', isLegacyQuery: true }],
    ['stem-lab', { page: 'vocalRemover', isLegacyQuery: true }],
    ['audio-enhance', { page: 'vocalRemover', isLegacyQuery: true }],
    ['ai-music', { page: 'aiMusic', isLegacyQuery: true }],
    ['ai-style-lab', { page: 'aiStyleLab', isLegacyQuery: true }],
    ['style-lab', { page: 'aiStyleLab', isLegacyQuery: true }],
  ];
  for (const [key, route] of booleanChecks) {
    if (params.has(key)) {
      return route;
    }
  }

  return { page: 'home' };
}

/**
 * Build a clean canonical URL under `${BASE}/...` for any NL route or deep link.
 */
export function buildNlUrl(route: NlRouteInput): string {
  const base = getBasePath();
  const rootPrefix = base ? `${base}/` : '/';
  if (route.adminArchiveScope) {
    return `${rootPrefix}admin/archive/${encodeURIComponent(String(route.adminArchiveScope))}`;
  }
  if (route.adminCommandCenter) {
    return `${rootPrefix}admin`;
  }
  if (route.page === 'profile' || route.profileOpen) {
    return `${rootPrefix}profile`;
  }
  const page = route.page || 'home';

  if (page === 'home') {
    return route.explicitHome ? `${rootPrefix}home` : rootPrefix;
  }

  if (page === 'cinema') {
    const isSeries = route.cinemaTab === 'series';
    const section = isSeries ? 'series' : 'movies';
    let path = `${rootPrefix}${section}`;
    if (route.itemId) {
      path += `/${encodeURIComponent(String(route.itemId))}`;
      if (isSeries && route.season && route.episode) {
        path += `/s/${route.season}/e/${route.episode}`;
      }
      if (route.watching) {
        path += '/watch';
      }
    }
    return path;
  }

  if (page === 'anime' || page === 'cartoon') {
    let path = `${rootPrefix}${page}`;
    if (route.itemId) {
      path += `/${encodeURIComponent(String(route.itemId))}`;
      if (route.episode && route.episode > 0) {
        path += `/e/${route.episode}`;
      }
      if (route.watching) {
        path += '/watch';
      }
    }
    return path;
  }

  if (page === 'noir') {
    let path = `${rootPrefix}noir`;
    if (route.itemId) {
      path += `/${encodeURIComponent(String(route.itemId))}`;
      if (route.watching) {
        path += '/watch';
      }
    }
    return path;
  }

  if (page === 'art') {
    if (route.itemId) {
      return `${rootPrefix}art/piece/${encodeURIComponent(String(route.itemId))}`;
    }
    const tab = route.artTab || 'photos';
    return `${rootPrefix}art/${tab}`;
  }

  if (page === 'liquidGlass') {
    const mode = route.liquidGlassMode || 'orbs';
    if (mode === 'books') {
      return route.itemId
        ? `${rootPrefix}books/${encodeURIComponent(String(route.itemId))}`
        : `${rootPrefix}books`;
    }
    if (mode === 'audiobooks') {
      return route.itemId
        ? `${rootPrefix}audiobooks/${encodeURIComponent(String(route.itemId))}`
        : `${rootPrefix}audiobooks`;
    }
    if (mode === 'sun') {
      return route.itemId
        ? `${rootPrefix}albums/${encodeURIComponent(String(route.itemId))}`
        : `${rootPrefix}albums`;
    }
    if (mode === 'video') {
      return `${rootPrefix}videos`;
    }
    return `${rootPrefix}portal`;
  }

  if (page === 'poetry') {
    if (route.itemId) {
      const kind = route.poetryKind === 'poet' ? 'poet' : 'poem';
      return `${rootPrefix}poetry/${kind}/${encodeURIComponent(String(route.itemId))}`;
    }
    return `${rootPrefix}poetry`;
  }

  if (page === 'music' && route.songSlug) {
    return `${rootPrefix}song/${encodeURIComponent(String(route.songSlug))}/`;
  }

  if (page === 'portrait' && route.isAboutAlias) {
    return `${rootPrefix}about`;
  }

  if (page === 'musicBattle') {
    return route.leagueSlug
      ? `${rootPrefix}music-battle/${encodeURIComponent(String(route.leagueSlug))}`
      : `${rootPrefix}music-battle`;
  }

  // Standard sections with optional itemId: sharat, commercials, magazines, tv, games, music, accounts
  const directSections: Partial<Record<PageId, string>> = {
    sharat: 'sharat',
    commercials: 'commercials',
    magazines: 'magazines',
    manga: 'manga',
    poetry: 'poetry',
    quran: 'quran',
    tv: 'tv',
    games: 'games',
    music: 'music',
    musicBattle: 'music-battle',
    radio: 'radio',
    earth: 'earth',
    room: 'room',
    retro: 'retro',
    xp: 'xp',
    accounts: 'accounts',
    portrait: 'portrait',
    sub: 'sub',
    txtToAudio: 'txt-to-audio',
    bgRe: 'bg-re',
    aiImages: 'ai-images',
    photoLab: 'photo-lab',
    chat: 'chat',
    ...(CRAFT_SUITE_APPS.reduce(
      (acc, app) => {
        acc[app.pageId] = app.slug;
        return acc;
      },
      {} as Record<CraftSuitePageId, string>,
    )),
    converter: 'converter',
    call: 'call',
    aiVideo: 'ai-video',
    voiceCloning: 'voice-cloning',
    vocalRemover: 'vocal-remover',
    aiMusic: 'ai-music',
    aiStyleLab: 'ai-style-lab',
    admin: 'admin',
  };

  const slug = directSections[page];
  if (!slug) return rootPrefix;

  if (route.itemId) {
    if (page === 'accounts' && route.listSlug) {
      return `${rootPrefix}${slug}/${encodeURIComponent(String(route.itemId))}/lists/${encodeURIComponent(String(route.listSlug))}`;
    }
    return `${rootPrefix}${slug}/${encodeURIComponent(String(route.itemId))}`;
  }
  return `${rootPrefix}${slug}`;
}

/**
 * Returns true if the mouse event is a modified click intended to open in a new tab/window
 * (middle-click, Ctrl+Click, Cmd+Click, Shift+Click, Alt+Click).
 */
export function isModifiedClick(
  e: Pick<React.MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'button'>,
): boolean {
  return Boolean(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
}

/**
 * Synchronously restores clean SPA paths redirected by `public/404.html` (`?__p=...`)
 * before React mounts. Validates same-origin safety to prevent open redirects.
 */
export function restoreSpaRedirectFromQuery(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const redirected = params.get('__p');
    if (!redirected) return;

    const trimmed = redirected.trim();
    // Reject protocol-relative or external URLs
    if (
      !trimmed ||
      trimmed.startsWith('//') ||
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ) {
      return;
    }

    const base = getBasePath();
    const normalizedSub = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    const targetUrl = `${base}${normalizedSub}`;

    // Verify same-origin via URL constructor before calling replaceState
    const resolved = new URL(targetUrl, window.location.origin);
    if (resolved.origin !== window.location.origin) return;

    window.history.replaceState(
      window.history.state,
      '',
      `${resolved.pathname}${resolved.search}${resolved.hash}`,
    );
  } catch {
    // Ignore malformed query restoration
  }
}

function normalizeRouteUrlForCompare(url: string): string {
  const queryIdx = url.indexOf('?');
  const pathPart = queryIdx >= 0 ? url.slice(0, queryIdx) : url;
  const searchPart = queryIdx >= 0 ? url.slice(queryIdx) : '';
  const normalizedPath = pathPart.length > 1 ? pathPart.replace(/\/+$/, '') || '/' : pathPart;
  return `${normalizedPath}${searchPart}`;
}

/**
 * Updates browser address bar to the canonical URL while preserving `window.history.state`
 * (crucial so active layer sentinel IDs in `historyLayerManager` are never clobbered).
 */
export function syncCleanUrl(
  route: NlRouteInput,
  mode: 'push' | 'replace' = 'replace',
): string {
  const target = buildNlUrl(route);
  if (typeof window === 'undefined') return target;
  const current = `${window.location.pathname}${window.location.search}`;
  if (normalizeRouteUrlForCompare(current) === normalizeRouteUrlForCompare(target)) return target;
  try {
    if (mode === 'push') {
      window.history.pushState(null, '', target);
    } else {
      window.history.replaceState(window.history.state, '', target);
    }
  } catch {
    // Ignore restricted history API contexts
  }
  return target;
}
