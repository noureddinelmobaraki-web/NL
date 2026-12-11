/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Profile-to-Item Direct Deep-Link Bus
 * Enables one-click navigation from Own Profile or Public Profile directly into
 * any specific movie, series, anime, cartoon, painting, book, audiobook, magazine,
 * OG album, shara, NL song, game, live TV channel, classic noir film, or commercial.
 */

import { buildNlUrl, syncCleanUrl, type ParsedNlRoute } from '../utils/nlRouter';

export type ProfileDeepLinkCategory =
  | 'movies'
  | 'series'
  | 'anime'
  | 'cartoon'
  | 'art'
  | 'books'
  | 'manga'
  | 'audiobooks'
  | 'magazines'
  | 'poetry'
  | 'albums'
  | 'sharat'
  | 'songs'
  | 'games'
  | 'tv'
  | 'noir'
  | 'commercials'
  | 'radio'
  | 'music_battle';

export interface PendingDeepLinkTarget {
  category: ProfileDeepLinkCategory;
  itemId: string;
  title?: string;
  coverUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface ProfileAppNavActions {
  openArt: (tab?: 'photos' | 'drawings' | 'avatars') => void;
  openLiquidGlass: (mode?: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks' | unknown) => void;
  openMagazines: () => void;
  openPoetry: () => void;
  openManga: () => void;
  openMovies: () => void;
  openSeries: () => void;
  openAnime: () => void;
  openCartoon: () => void;
  openSharat: () => void;
  openMusic: () => void;
  openGames: () => void;
  openTv: () => void;
  openNoir: () => void;
  openCommercials: () => void;
  openRadio: () => void;
  openMusicBattle?: () => void;
}

type DeepLinkListener = (target: PendingDeepLinkTarget) => void;

const pendingByCategory = new Map<ProfileDeepLinkCategory, PendingDeepLinkTarget>();
const listeners = new Set<DeepLinkListener>();

export function setPendingDeepLink(target: PendingDeepLinkTarget): void {
  pendingByCategory.set(target.category, target);
  listeners.forEach((cb) => {
    try {
      cb(target);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function peekPendingDeepLink(
  category: ProfileDeepLinkCategory,
): PendingDeepLinkTarget | null {
  return pendingByCategory.get(category) ?? null;
}

export function consumePendingDeepLink(
  category: ProfileDeepLinkCategory,
): PendingDeepLinkTarget | null {
  const existing = pendingByCategory.get(category) ?? null;
  if (existing) {
    pendingByCategory.delete(category);
  }
  return existing;
}

export function subscribeDeepLink(cb: DeepLinkListener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function buildProfileItemRoute(
  target: Pick<PendingDeepLinkTarget, 'category' | 'itemId'>,
): Partial<ParsedNlRoute> {
  switch (target.category) {
    case 'movies':
      return { page: 'cinema', cinemaTab: 'movies', itemId: target.itemId };
    case 'series':
      return { page: 'cinema', cinemaTab: 'series', itemId: target.itemId };
    case 'anime':
      return { page: 'anime', itemId: target.itemId };
    case 'cartoon':
      return { page: 'cartoon', itemId: target.itemId };
    case 'art':
      return { page: 'art', artTab: 'photos', itemId: target.itemId };
    case 'books':
      return { page: 'liquidGlass', liquidGlassMode: 'books', itemId: target.itemId };
    case 'manga':
      return { page: 'manga', itemId: target.itemId };
    case 'audiobooks':
      return { page: 'liquidGlass', liquidGlassMode: 'audiobooks', itemId: target.itemId };
    case 'magazines':
      return { page: 'magazines', itemId: target.itemId };
    case 'poetry':
      return { page: 'poetry', poetryKind: 'poem', itemId: target.itemId };
    case 'albums':
      return { page: 'liquidGlass', liquidGlassMode: 'sun', itemId: target.itemId };
    case 'sharat':
      return { page: 'sharat', itemId: target.itemId };
    case 'songs':
      return { page: 'music', itemId: target.itemId };
    case 'games':
      return { page: 'games', itemId: target.itemId };
    case 'tv':
      return { page: 'tv', itemId: target.itemId };
    case 'noir':
      return { page: 'noir', itemId: target.itemId };
    case 'commercials':
      return { page: 'commercials', itemId: target.itemId };
    case 'radio':
      return { page: 'radio', itemId: target.itemId };
    case 'music_battle':
      return { page: 'musicBattle' };
    default:
      return { page: 'home' };
  }
}

export function buildProfileItemUrl(
  target: Pick<PendingDeepLinkTarget, 'category' | 'itemId'>,
): string {
  return buildNlUrl(buildProfileItemRoute(target));
}

let registeredNavActions: ProfileAppNavActions | null = null;

export function registerAppNavActions(nav: ProfileAppNavActions | null): void {
  registeredNavActions = nav;
}

export function getAppNavActions(): ProfileAppNavActions | null {
  return registeredNavActions;
}

export function openProfileItem(
  target: PendingDeepLinkTarget,
  nav?: ProfileAppNavActions | null,
): void {
  setPendingDeepLink(target);
  const actions = nav ?? registeredNavActions;

  if (actions) {
    switch (target.category) {
      case 'movies':
        actions.openMovies();
        break;
      case 'series':
        actions.openSeries();
        break;
      case 'anime':
        actions.openAnime();
        break;
      case 'cartoon':
        actions.openCartoon();
        break;
      case 'art':
        actions.openArt('photos');
        break;
      case 'books':
        actions.openLiquidGlass('books');
        break;
      case 'manga':
        actions.openManga();
        break;
      case 'audiobooks':
        actions.openLiquidGlass('audiobooks');
        break;
      case 'magazines':
        actions.openMagazines();
        break;
      case 'poetry':
        actions.openPoetry();
        break;
      case 'albums':
        actions.openLiquidGlass('sun');
        break;
      case 'sharat':
        actions.openSharat();
        break;
      case 'songs':
        try {
          sessionStorage.setItem('nl:pending-song', target.itemId);
        } catch {
          // ignore storage errors
        }
        actions.openMusic();
        break;
      case 'games':
        actions.openGames();
        break;
      case 'tv':
        actions.openTv();
        break;
      case 'noir':
        actions.openNoir();
        break;
      case 'commercials':
        actions.openCommercials();
        break;
      case 'radio':
        actions.openRadio();
        break;
      case 'music_battle':
        actions.openMusicBattle?.();
        break;
    }
  }

  // Ensure the canonical clean URL reflects the exact target item immediately
  syncCleanUrl(buildProfileItemRoute(target), 'replace');
}
