/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseNlLocation, syncCleanUrl } from '../../../utils/nlRouter';
import type { UnifiedGameItem } from '../types/games.types';

export function useGameSelection(
  allCatalog: UnifiedGameItem[],
  markGamePlayed: (id: string) => void
) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pendingDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    const parsed = parseNlLocation();
    if (parsed.page === 'games' && parsed.itemId) {
      pendingDeepLinkRef.current = parsed.itemId;
    }
  }, []);

  useEffect(() => {
    const targetId = pendingDeepLinkRef.current;
    if (!targetId || allCatalog.length === 0) return;
    const matched = allCatalog.find((g) => g.id === targetId);
    if (matched) {
      pendingDeepLinkRef.current = null;
      setSelectedId(matched.id);
      markGamePlayed(matched.id);
    }
  }, [allCatalog, markGamePlayed]);

  useEffect(() => {
    if (pendingDeepLinkRef.current) return;
    syncCleanUrl({ page: 'games', itemId: selectedId ?? undefined }, 'replace');
  }, [selectedId]);

  const selectedGame = useMemo(
    () => allCatalog.find((g) => g.id === selectedId) ?? null,
    [allCatalog, selectedId]
  );

  const handleSelectGame = useCallback(
    (id: string) => {
      pendingDeepLinkRef.current = null;
      setSelectedId(id);
      markGamePlayed(id);
    },
    [markGamePlayed]
  );

  return {
    selectedId,
    setSelectedId,
    selectedGame,
    handleSelectGame,
  };
}

export type UseGameSelectionResult = ReturnType<typeof useGameSelection>;
