/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Curated PC WebAssembly & WebGL Games Catalog + Custom User PC Games Storage
 * - All curated hosts are explicitly allowlisted in index.html & public/404.html CSP frame-src.
 * - Custom user-added URLs are validated strictly (http:/https: only); allowlisted origins
 *   embed directly while unlisted external hosts launch cleanly in a new tab without weakening CSP.
 */

import type { UnifiedGameItem } from '../types/games.types';

const CUSTOM_PC_GAMES_KEY = 'nl_custom_pc_games_v1';
const FALLBACK_GAME_POSTER =
  'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/ico/Games.png';

/**
 * Origins explicitly allowlisted in `frame-src` (index.html & public/404.html)
 * that can safely embed directly inside PcWasmEngineView.
 */
export const PC_WASM_ALLOWLISTED_ORIGINS = new Set<string>([
  'https://www.classicube.net',
  'https://d07riv.github.io',
  'https://alula.github.io',
  'https://xproger.info',
  'https://thelongestyard.link',
  'https://qwasm.m-h.org.uk',
  'https://dos.zone',
  'https://slowroads.io',
  'https://hexgl.bkcore.com',
  'https://princejs.com',
  'https://ellisonleao.github.io',
  'https://sausi-7.github.io',
  'https://lichess.org',
  'https://archive.org',
]);

export const CURATED_PC_WASM_GAMES: UnifiedGameItem[] = [
  {
    id: 'pc-classicube',
    title: 'ClassiCube',
    posterUrl: 'https://www.classicube.net/static/img/favicon.png',
    bundleUrl: 'https://www.classicube.net/server/play/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Sandbox',
    controlProfile: 'flash-pc',
    subtitle: 'Minecraft Classic Engine · Multiplayer Sandbox',
    controlsHint: 'WASD Move · Mouse Look · Left/Right Click Mine/Build · B Blocks',
    priorityRank: 450,
  },
  {
    id: 'pc-diablo-web',
    title: 'Diablo I Web (DevilutionX)',
    posterUrl:
      'https://thumbnails.libretro.com/Sony%20-%20PlayStation/Named_Boxarts/Diablo%20(USA).png',
    bundleUrl: 'https://d07riv.github.io/diabloweb/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'RPG',
    controlProfile: 'flash-pc',
    subtitle: 'Blizzard 1996 · Playable Shareware WASM Port',
    controlsHint: 'Mouse Move & Attack · 1–8 Potions · I Inventory · C Character',
    priorityRank: 448,
  },
  {
    id: 'pc-space-cadet-pinball',
    title: '3D Pinball — Space Cadet',
    posterUrl: 'https://archive.org/services/img/SpaceCadetPinball',
    bundleUrl: 'https://alula.github.io/SpaceCadetPinball/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Arcade',
    controlProfile: 'flash-pc',
    subtitle: 'Windows XP Classic · Native C++ WASM Port',
    controlsHint: 'Z / Slash Flippers · Space Plunger · X / Period Nudge',
    priorityRank: 446,
  },
  {
    id: 'pc-openlara',
    title: 'OpenLara (Tomb Raider 1996)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/224960/library_600x900_2x.jpg',
    bundleUrl: 'https://xproger.info/projects/OpenLara/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Action',
    controlProfile: 'flash-pc',
    subtitle: 'Core Design 1996 · 60fps WebGL Engine',
    controlsHint: 'Arrows / WASD Move · Alt Jump · Ctrl Action · Space Draw Weapons',
    priorityRank: 444,
  },
  {
    id: 'pc-quake3-arena',
    title: 'Quake III Arena Demo (WebGL)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2200/library_600x900_2x.jpg',
    bundleUrl: 'https://thelongestyard.link/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Shooter',
    controlProfile: 'flash-pc',
    subtitle: 'id Tech 3 · Fast Arena FPS in Browser',
    controlsHint: 'WASD Move · Mouse Aim & Fire · Space Jump · 1–9 Weapons',
    priorityRank: 442,
  },
  {
    id: 'pc-quake-qwasm',
    title: 'Quake (Qwasm 1996)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2310/library_600x900_2x.jpg',
    bundleUrl: 'https://qwasm.m-h.org.uk/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Shooter',
    controlProfile: 'flash-pc',
    subtitle: 'id Software 1996 · Native WebAssembly Port',
    controlsHint: 'WASD Move · Mouse Aim & Shoot · Space Jump · Esc Menu',
    priorityRank: 440,
  },
  {
    id: 'pc-halflife-dm',
    title: 'Half-Life Deathmatch (Xash3D)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/70/library_600x900_2x.jpg',
    bundleUrl: 'https://dos.zone/half-life-deathmatch/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Shooter',
    controlProfile: 'flash-pc',
    subtitle: 'Valve GoldSrc · Browser Multiplayer Arena',
    controlsHint: 'WASD Move · Mouse Look & Fire · Space Jump · Ctrl Crouch · E Use',
    priorityRank: 438,
  },
  {
    id: 'pc-unreal-tournament',
    title: 'Unreal Tournament (Web Lobby)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/13240/library_600x900_2x.jpg',
    bundleUrl: 'https://dos.zone/unreal-tournament/',
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Shooter',
    controlProfile: 'flash-pc',
    subtitle: 'Epic Games 1999 · Classic Arena Shooter',
    controlsHint: 'WASD Move · Mouse Aim & Primary/Alt Fire · Space Jump',
    priorityRank: 436,
  },
  {
    id: 'dos-doom-shareware',
    title: 'DOOM (1993 Shareware)',
    posterUrl:
      'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2280/library_600x900_2x.jpg',
    bundleUrl: 'https://cdn.dos.zone/custom/dos/doom.jsdos',
    engine: 'js-dos',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Shooter',
    controlProfile: 'flash-pc',
    subtitle: 'id Software · 1993 FPS Classic',
    controlsHint: 'Arrows Move · Ctrl Fire · Space Open Doors · 1–7 Weapons',
    priorityRank: 434,
  },
];

export function normalizeSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isOriginCspEmbeddable(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return PC_WASM_ALLOWLISTED_ORIGINS.has(parsed.origin);
  } catch {
    return false;
  }
}

export function loadCustomPcGames(): UnifiedGameItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PC_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: UnifiedGameItem[] = [];
    for (const row of parsed) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const safeUrl = normalizeSafeHttpUrl(String(r.bundleUrl ?? r.url ?? ''));
      const title = String(r.title ?? '').trim();
      const id = String(r.id ?? '').trim();
      if (!safeUrl || !title || !id) continue;
      const safeCover =
        normalizeSafeHttpUrl(String(r.posterUrl ?? r.coverUrl ?? '')) ||
        FALLBACK_GAME_POSTER;
      const controlsHint =
        typeof r.controlsHint === 'string' && r.controlsHint.trim()
          ? r.controlsHint.trim().slice(0, 140)
          : undefined;
      out.push({
        id,
        title: title.slice(0, 80),
        posterUrl: safeCover,
        bundleUrl: safeUrl,
        engine: 'pc-wasm',
        category: 'pc',
        platformBadge: 'PC',
        subGenre: 'Custom',
        controlProfile: 'flash-pc',
        subtitle: 'Custom PC Web Game',
        controlsHint,
        isCustom: true,
        priorityRank: 460,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomPcGames(games: UnifiedGameItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = games
      .filter((g) => g.isCustom && g.bundleUrl)
      .slice(0, 40)
      .map((g) => ({
        id: g.id,
        title: g.title,
        bundleUrl: g.bundleUrl,
        posterUrl: g.posterUrl,
        controlsHint: g.controlsHint,
      }));
    window.localStorage.setItem(CUSTOM_PC_GAMES_KEY, JSON.stringify(compact));
  } catch {
    // ignore storage quota errors
  }
}

export function createCustomPcGameItem(input: {
  title: string;
  url: string;
  coverUrl?: string;
  controlsHint?: string;
}): UnifiedGameItem | null {
  const safeUrl = normalizeSafeHttpUrl(input.url);
  const title = input.title.trim().slice(0, 80);
  if (!safeUrl || !title) return null;

  const safeCover =
    (input.coverUrl ? normalizeSafeHttpUrl(input.coverUrl) : null) ||
    FALLBACK_GAME_POSTER;
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  const id = `pc-custom-${slug || 'game'}-${Date.now().toString(36)}`;

  return {
    id,
    title,
    posterUrl: safeCover,
    bundleUrl: safeUrl,
    engine: 'pc-wasm',
    category: 'pc',
    platformBadge: 'PC',
    subGenre: 'Custom',
    controlProfile: 'flash-pc',
    subtitle: 'Custom PC Web Game',
    controlsHint: input.controlsHint?.trim().slice(0, 140) || undefined,
    isCustom: true,
    priorityRank: 460,
  };
}
