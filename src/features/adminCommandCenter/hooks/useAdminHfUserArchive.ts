/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hook connecting the `/admin` Command Center to `universalVaultClient` so Admin
 * can inspect, group, search, restore, and hard-delete ALL Hugging Face Archive
 * records per user OR per studio/category.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchAdminUniversalArchive,
  fetchAdminUniversalUsers,
  purgeAdminUniversalItem,
  restoreAdminUniversalItem,
} from '../../universalVault/universalVaultClient';
import type {
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultTool,
  UniversalVaultUserProfile,
} from '../../universalVault/universalVaultTypes';
import type {
  AdminHfArchiveFiltersState,
  AdminHfArchiveGroupByUser,
} from '../types/adminCommandCenter.types';

const INITIAL_FILTERS: AdminHfArchiveFiltersState = {
  mode: 'byUser',
  selectedUserKey: 'all',
  category: 'all',
  tool: 'all',
  status: 'all',
  searchQuery: '',
};

export function useAdminHfUserArchive(adminEmail: string | null | undefined, enabled: boolean) {
  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [users, setUsers] = useState<UniversalVaultUserProfile[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [filters, setFilters] = useState<AdminHfArchiveFiltersState>(INITIAL_FILTERS);

  const loadArchive = useCallback(async () => {
    if (!enabled || !adminEmail) return;
    setLoading(true);
    setError(null);
    try {
      const [archiveRes, usersRes] = await Promise.all([
        fetchAdminUniversalArchive(adminEmail, {
          category: filters.category,
          tool: filters.tool,
          status: filters.status,
          userKey:
            filters.selectedUserKey !== 'all' ? filters.selectedUserKey : undefined,
          q: filters.searchQuery.trim() || undefined,
          limit: 200,
        }),
        fetchAdminUniversalUsers(adminEmail),
      ]);
      setItems(archiveRes.items);
      setTotal(archiveRes.total);
      setUsers(usersRes);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر تحميل بيانات أرشيف Hugging Face.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    adminEmail,
    enabled,
    filters.category,
    filters.searchQuery,
    filters.selectedUserKey,
    filters.status,
    filters.tool,
  ]);

  useEffect(() => {
    if (!enabled) return;
    void loadArchive();
  }, [enabled, loadArchive]);

  const userGroups = useMemo<AdminHfArchiveGroupByUser[]>(() => {
    const profileMap = new Map<string, UniversalVaultUserProfile>();
    for (const u of users) {
      profileMap.set(u.userKey, u);
    }

    const map = new Map<string, AdminHfArchiveGroupByUser>();
    for (const item of items) {
      const existing = map.get(item.userKey);
      if (existing) {
        existing.items.push(item);
        if (item.createdAt > existing.lastActivityAt) {
          existing.lastActivityAt = item.createdAt;
        }
      } else {
        const prof = profileMap.get(item.userKey);
        map.set(item.userKey, {
          userKey: item.userKey,
          displayName: prof?.displayName || item.authorName || item.userKey,
          email: prof?.email || item.authorEmail || '',
          isGuest: item.isGuest,
          items: [item],
          lastActivityAt: item.createdAt,
          profile: prof,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [items, users]);

  const handleRestoreItem = useCallback(
    async (item: UniversalVaultRecord): Promise<boolean> => {
      if (!adminEmail) return false;
      setBusyItemId(item.id);
      try {
        const ok = await restoreAdminUniversalItem({
          adminEmail,
          userKey: item.userKey,
          category: item.category,
          id: item.id,
        });
        if (ok) {
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id ? { ...row, deletedByUser: false, deletedAt: null } : row,
            ),
          );
        }
        return ok;
      } finally {
        setBusyItemId(null);
      }
    },
    [adminEmail],
  );

  const handlePurgeItem = useCallback(
    async (item: UniversalVaultRecord): Promise<boolean> => {
      if (!adminEmail) return false;
      setBusyItemId(item.id);
      try {
        const ok = await purgeAdminUniversalItem({
          adminEmail,
          userKey: item.userKey,
          category: item.category,
          id: item.id,
          filePath: item.filePath,
          audioFilePath: item.audioFilePath,
        });
        if (ok) {
          setItems((prev) => prev.filter((row) => row.id !== item.id));
          setTotal((t) => Math.max(0, t - 1));
        }
        return ok;
      } finally {
        setBusyItemId(null);
      }
    },
    [adminEmail],
  );

  const setFilterField = useCallback(
    <K extends keyof AdminHfArchiveFiltersState>(
      key: K,
      value: AdminHfArchiveFiltersState[K],
    ) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const focusUserArchive = useCallback((userKey: string) => {
    setFilters((prev) => ({
      ...prev,
      mode: 'byUser',
      selectedUserKey: userKey,
    }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<UniversalVaultCategory, number>> = {};
    for (const item of items) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const toolCounts = useMemo(() => {
    const counts: Partial<Record<UniversalVaultTool, number>> = {};
    for (const item of items) {
      counts[item.tool] = (counts[item.tool] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  return {
    items,
    users,
    userGroups,
    total,
    loading,
    error,
    busyItemId,
    filters,
    categoryCounts,
    toolCounts,
    setFilterField,
    focusUserArchive,
    resetFilters,
    refresh: loadArchive,
    restoreItem: handleRestoreItem,
    purgeItem: handlePurgeItem,
  };
}
