/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Games Catalog Hook
 * - Merges all sources (45 Local NL Flash games, Homebrew Hub ROMs, Archive.org, MS-DOS, Brain/API)
 * - Defaults to 'all' category with NL Flash games prioritized first (confirmed by user)
 * - Manages instant search, sub-genre filtering, favorites, and recent play history
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import type {
  FlashSubGenre,
  GameCategory,
  GamesUserPrefs,
  UnifiedGameItem,
} from '../types/games.types';
import { fetchLocalFlashCatalog } from '../services/localFlashCatalog';
import { fetchHomebrewHubGames } from '../services/homebrewHubClient';
import {
  fetchArchiveOrgPopularFlashGames,
  fetchArchiveOrgRetroCollection,
} from '../services/archiveOrgGamesClient';
import { fetchDosClassicsCatalog } from '../services/dosZoneCatalogClient';
import { getInstantAndWebCatalog } from '../services/freeBrowserGamesClient';
import {
  CURATED_PC_WASM_GAMES,
  loadCustomPcGames,
  normalizeSafeHttpUrl,
  saveCustomPcGames,
} from '../services/pcGamesCatalog';
import { useUserLibrary } from '../../../features/account/useUserLibrary';
import { buildNlUrl } from '../../../utils/nlRouter';

const PREFS_STORAGE_KEY = 'nl_games_prefs_v1';

function loadUserPrefs(): GamesUserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { favorites: [], recentIds: [], triviaHighScore: 0, blackjackChips: 500 };
    }
    const parsed = JSON.parse(raw);
    return {
      favorites: Array.isArray(parsed?.favorites) ? parsed.favorites : [],
      recentIds: Array.isArray(parsed?.recentIds) ? parsed.recentIds : [],
      triviaHighScore: Number(parsed?.triviaHighScore) || 0,
      blackjackChips: Number(parsed?.blackjackChips) || 500,
    };
  } catch {
    return { favorites: [], recentIds: [], triviaHighScore: 0, blackjackChips: 500 };
  }
}

function saveUserPrefs(prefs: GamesUserPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function useUnifiedGamesCatalog() {
  const [flashGames, setFlashGames] = useState<UnifiedGameItem[]>([]);
  const [retroGames, setRetroGames] = useState<UnifiedGameItem[]>([]);
  const [dosGames, setDosGames] = useState<UnifiedGameItem[]>([]);
  const [customPcGames, setCustomPcGames] = useState<UnifiedGameItem[]>(() =>
    loadCustomPcGames(),
  );
  const [instantAndWebGames] = useState<UnifiedGameItem[]>(() =>
    getInstantAndWebCatalog(),
  );

  // Confirmed Decision 1: Default category is 'all' with NL Flash prioritized at the top
  const [activeCategory, setActiveCategory] = useState<GameCategory>('all');
  const [activeFlashSubGenre, setActiveFlashSubGenre] =
    useState<FlashSubGenre>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [prefs, setPrefs] = useState<GamesUserPrefs>(() => loadUserPrefs());
  const {
    isAuthenticated,
    getByCategory,
    toggle: toggleLibraryItem,
  } = useUserLibrary();

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchLocalFlashCatalog(controller.signal),
      fetchArchiveOrgPopularFlashGames(controller.signal),
    ]).then(([localFlash, archiveFlash]) => {
      if (controller.signal.aborted) return;
      const seen = new Set<string>();
      const merged: UnifiedGameItem[] = [];
      for (const g of [...localFlash, ...archiveFlash]) {
        if (seen.has(g.id)) continue;
        seen.add(g.id);
        merged.push(g);
      }
      setFlashGames(merged);
    });

    fetchDosClassicsCatalog().then((items) => {
      if (!controller.signal.aborted) setDosGames(items);
    });

    Promise.all([
      fetchHomebrewHubGames(controller.signal),
      fetchArchiveOrgRetroCollection(controller.signal),
    ]).then(([hh3, archiveRetro]) => {
      if (controller.signal.aborted) return;
      const seen = new Set<string>();
      const merged: UnifiedGameItem[] = [];
      for (const g of [...hh3, ...archiveRetro]) {
        if (seen.has(g.id)) continue;
        seen.add(g.id);
        merged.push(g);
      }
      setRetroGames(merged);
    });

    return () => controller.abort();
  }, []);

  const pcGames = useMemo(
    () => [...customPcGames, ...CURATED_PC_WASM_GAMES],
    [customPcGames],
  );

  const cloudGameItems = getByCategory('games');

  const cloudCustomFallbackGames = useMemo<UnifiedGameItem[]>(() => {
    const out: UnifiedGameItem[] = [];
    for (const row of cloudGameItems) {
      const meta = row.metadata;
      if (!meta || meta.isCustom !== true) continue;
      const safeUrl = normalizeSafeHttpUrl(String(meta.url ?? ''));
      if (!safeUrl) continue;
      out.push({
        id: row.item_id,
        title: row.title || row.item_id,
        posterUrl:
          row.cover_url ||
          'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/ico/Games.png',
        bundleUrl: safeUrl,
        engine: 'pc-wasm',
        category: 'pc',
        platformBadge: 'PC',
        subGenre: 'Custom',
        controlProfile: 'flash-pc',
        subtitle:
          typeof meta.subtitle === 'string' && meta.subtitle
            ? meta.subtitle
            : 'Custom PC Web Game',
        controlsHint:
          typeof meta.controlsHint === 'string' ? meta.controlsHint : undefined,
        isCustom: true,
        priorityRank: 455,
      });
    }
    return out;
  }, [cloudGameItems]);

  const allCatalog = useMemo(() => {
    // NL Flash games always come first in 'all', followed by PC WebAssembly, Brain/Web, Retro, and DOS
    const seen = new Set<string>();
    const merged: UnifiedGameItem[] = [];
    for (const g of [
      ...flashGames,
      ...pcGames,
      ...cloudCustomFallbackGames,
      ...instantAndWebGames,
      ...retroGames,
      ...dosGames,
    ]) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      merged.push(g);
    }
    return merged;
  }, [
    flashGames,
    pcGames,
    cloudCustomFallbackGames,
    instantAndWebGames,
    retroGames,
    dosGames,
  ]);

  const favorites = useMemo(() => {
    if (!isAuthenticated) return prefs.favorites;
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const item of cloudGameItems) {
      if (!seen.has(item.item_id)) {
        seen.add(item.item_id);
        merged.push(item.item_id);
      }
    }
    return merged;
  }, [isAuthenticated, cloudGameItems, prefs.favorites]);

  const addCustomPcGame = useCallback((game: UnifiedGameItem) => {
    setCustomPcGames((prev) => {
      const next = [game, ...prev.filter((g) => g.id !== game.id)];
      saveCustomPcGames(next);
      return next;
    });
  }, []);

  const removeCustomPcGame = useCallback((gameId: string) => {
    setCustomPcGames((prev) => {
      const next = prev.filter((g) => g.id !== gameId);
      saveCustomPcGames(next);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback(
    (gameId: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (isAuthenticated) {
        const game = allCatalog.find((g) => g.id === gameId);
        void toggleLibraryItem({
          category: 'games',
          item_id: gameId,
          title: game?.title || gameId,
          subtitle: game?.platformBadge || game?.subtitle,
          cover_url: game?.posterUrl,
          route_url: buildNlUrl({ page: 'games', itemId: gameId }),
          metadata: {
            id: gameId,
            title: game?.title || gameId,
            subtitle: game?.subtitle || '',
            engine: game?.engine || '',
            platformBadge: game?.platformBadge || '',
            url: game?.bundleUrl || '',
            coverUrl: game?.posterUrl || '',
            controlsHint: game?.controlsHint || '',
            isCustom: Boolean(game?.isCustom),
          },
        });
      }
      setPrefs((prev) => {
        const exists = prev.favorites.includes(gameId);
        const nextFavs = exists
          ? prev.favorites.filter((id) => id !== gameId)
          : [gameId, ...prev.favorites];
        const next = { ...prev, favorites: nextFavs };
        saveUserPrefs(next);
        return next;
      });
    },
    [isAuthenticated, allCatalog, toggleLibraryItem],
  );

  const markGamePlayed = useCallback((gameId: string) => {
    setPrefs((prev) => {
      const nextRecent = [
        gameId,
        ...prev.recentIds.filter((id) => id !== gameId),
      ].slice(0, 18);
      const next = { ...prev, recentIds: nextRecent };
      saveUserPrefs(next);
      return next;
    });
  }, []);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let list = allCatalog;
    if (activeCategory === 'pc') {
      list = pcGames;
    } else if (activeCategory === 'flash') {
      list = flashGames;
      if (activeFlashSubGenre !== 'All') {
        list = list.filter((g) => g.subGenre === activeFlashSubGenre);
      }
    } else if (activeCategory === 'retro') {
      list = retroGames;
    } else if (activeCategory === 'dos') {
      list = dosGames;
    } else if (activeCategory === 'web') {
      list = instantAndWebGames.filter((g) => g.category === 'web');
    } else if (activeCategory === 'brain') {
      list = instantAndWebGames.filter((g) => g.category === 'brain');
    } else if (activeCategory === 'favorites') {
      const favSet = new Set(favorites);
      list = allCatalog.filter((g) => favSet.has(g.id));
    }

    if (q) {
      list = list.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.platformBadge.toLowerCase().includes(q) ||
          (g.subtitle && g.subtitle.toLowerCase().includes(q)),
      );
    }

    return list;
  }, [
    allCatalog,
    pcGames,
    flashGames,
    retroGames,
    dosGames,
    instantAndWebGames,
    activeCategory,
    activeFlashSubGenre,
    searchQuery,
    favorites,
  ]);

  return {
    allCatalog,
    filteredGames,
    activeCategory,
    setActiveCategory,
    activeFlashSubGenre,
    setActiveFlashSubGenre,
    searchQuery,
    setSearchQuery,
    favorites,
    recentIds: prefs.recentIds,
    isAuthenticated,
    addCustomPcGame,
    removeCustomPcGame,
    toggleFavorite,
    markGamePlayed,
  };
}
