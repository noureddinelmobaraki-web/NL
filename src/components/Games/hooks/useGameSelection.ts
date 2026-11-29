/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from '../../../context/profileDeepLinkBus';
import { parseNlLocation, syncCleanUrl } from '../../../utils/nlRouter';
import { normalizeSafeHttpUrl } from '../services/pcGamesCatalog';
import type { UnifiedGameItem } from '../types/games.types';

function hydrateDeepLinkedCustomGame(
  target: PendingDeepLinkTarget,
): UnifiedGameItem | null {
  const meta = target.metadata;
  if (!meta) return null;
  const safeUrl = normalizeSafeHttpUrl(String(meta.url ?? ''));
  if (!safeUrl) return null;
  return {
    id: target.itemId,
    title:
      (typeof meta.title === 'string' && meta.title) ||
      target.title ||
      target.itemId,
    posterUrl:
      (typeof meta.coverUrl === 'string' && meta.coverUrl) ||
      target.coverUrl ||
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
  };
}

export function useGameSelection(
  allCatalog: UnifiedGameItem[],
  markGamePlayed: (id: string) => void,
) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ephemeralGame, setEphemeralGame] = useState<UnifiedGameItem | null>(
    null,
  );
  const pendingDeepLinkRef = useRef<string | null>(null);
  const pendingTargetRef = useRef<PendingDeepLinkTarget | null>(null);

  useEffect(() => {
    const busTarget = consumePendingDeepLink('games');
    if (busTarget?.itemId) {
      pendingDeepLinkRef.current = busTarget.itemId;
      pendingTargetRef.current = busTarget;
      return;
    }
    const parsed = parseNlLocation();
    if (parsed.page === 'games' && parsed.itemId) {
      pendingDeepLinkRef.current = parsed.itemId;
    }
  }, []);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'games') return;
      consumePendingDeepLink('games');
      const matched = allCatalog.find((g) => g.id === target.itemId);
      if (matched) {
        pendingDeepLinkRef.current = null;
        pendingTargetRef.current = null;
        setEphemeralGame(null);
        setSelectedId(matched.id);
        markGamePlayed(matched.id);
      } else {
        const hydrated = hydrateDeepLinkedCustomGame(target);
        if (hydrated) {
          pendingDeepLinkRef.current = null;
          pendingTargetRef.current = null;
          setEphemeralGame(hydrated);
          setSelectedId(hydrated.id);
          markGamePlayed(hydrated.id);
        } else {
          pendingDeepLinkRef.current = target.itemId;
          pendingTargetRef.current = target;
        }
      }
    });
  }, [allCatalog, markGamePlayed]);

  useEffect(() => {
    const targetId = pendingDeepLinkRef.current;
    if (!targetId || allCatalog.length === 0) return;
    const matched = allCatalog.find((g) => g.id === targetId);
    if (matched) {
      pendingDeepLinkRef.current = null;
      pendingTargetRef.current = null;
      setEphemeralGame(null);
      setSelectedId(matched.id);
      markGamePlayed(matched.id);
      return;
    }
    if (pendingTargetRef.current) {
      const hydrated = hydrateDeepLinkedCustomGame(pendingTargetRef.current);
      if (hydrated) {
        pendingDeepLinkRef.current = null;
        pendingTargetRef.current = null;
        setEphemeralGame(hydrated);
        setSelectedId(hydrated.id);
        markGamePlayed(hydrated.id);
      }
    }
  }, [allCatalog, markGamePlayed]);

  useEffect(() => {
    if (pendingDeepLinkRef.current) return;
    syncCleanUrl({ page: 'games', itemId: selectedId ?? undefined }, 'replace');
  }, [selectedId]);

  const selectedGame = useMemo(() => {
    if (!selectedId) return null;
    const found = allCatalog.find((g) => g.id === selectedId);
    if (found) return found;
    if (ephemeralGame && ephemeralGame.id === selectedId) return ephemeralGame;
    return null;
  }, [allCatalog, selectedId, ephemeralGame]);

  const handleSelectGame = useCallback(
    (id: string) => {
      pendingDeepLinkRef.current = null;
      pendingTargetRef.current = null;
      setEphemeralGame(null);
      setSelectedId(id);
      markGamePlayed(id);
    },
    [markGamePlayed],
  );

  return {
    selectedId,
    setSelectedId,
    selectedGame,
    handleSelectGame,
  };
}

export type UseGameSelectionResult = ReturnType<typeof useGameSelection>;
