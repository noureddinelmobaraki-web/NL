/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * React hook for loading, silently saving, and soft-deleting tool history items.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  fetchUniversalHistory,
  recordUniversalVaultItem,
  softDeleteUniversalItem,
  type RecordVaultItemParams,
} from './universalVaultClient';
import type {
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultTool,
} from './universalVaultTypes';

export interface UseUniversalHistoryOptions {
  category: UniversalVaultCategory | 'all';
  tool?: UniversalVaultTool;
  limit?: number;
  autoLoad?: boolean;
}

export function useUniversalHistory(options: UseUniversalHistoryOptions) {
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;
  const { category, tool, limit = 60, autoLoad = false } = options;

  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchUniversalHistory({
        user,
        category,
        tool,
        limit,
      });
      setItems(list);
      setLoadedOnce(true);
    } finally {
      setLoading(false);
    }
  }, [user, category, tool, limit]);

  useEffect(() => {
    if (autoLoad) {
      void refresh();
    }
  }, [autoLoad, refresh]);

  const recordItem = useCallback(
    async (
      params: Omit<RecordVaultItemParams, 'user' | 'category' | 'tool'> & {
        category?: UniversalVaultCategory;
        tool?: UniversalVaultTool;
      },
    ): Promise<UniversalVaultRecord | null> => {
      const targetCategory =
        params.category ?? (category === 'all' ? 'tools' : category);
      const targetTool = params.tool ?? tool ?? 'search';
      const saved = await recordUniversalVaultItem({
        ...params,
        user,
        category: targetCategory,
        tool: targetTool,
      });
      if (saved) {
        setItems((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)].slice(0, limit));
      }
      return saved;
    },
    [user, category, tool, limit],
  );

  const deleteItem = useCallback(
    async (item: Pick<UniversalVaultRecord, 'id' | 'category'>): Promise<void> => {
      // Optimistically hide immediately from user UI; server performs Soft-Delete ONLY
      setItems((prev) => prev.filter((i) => !(i.id === item.id && i.category === item.category)));
      await softDeleteUniversalItem({
        user,
        category: item.category,
        id: item.id,
      });
    },
    [user],
  );

  return {
    items,
    loading,
    loadedOnce,
    refresh,
    recordItem,
    deleteItem,
  };
}
