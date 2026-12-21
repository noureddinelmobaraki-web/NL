/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Google-style Recent Search Dropdown (`عمليات البحث الأخيرة`).
 * Zero backend/archive jargon; clicking `×` performs Soft-Delete ONLY.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import { useUniversalHistory } from '../useUniversalHistory';
import { recordUniversalVaultItem } from '../universalVaultClient';
import type { UniversalVaultTool } from '../universalVaultTypes';

export interface RecentSearchDropdownProps {
  open: boolean;
  tool?: UniversalVaultTool;
  currentQuery?: string;
  onSelectQuery: (query: string) => void;
  refreshKey?: number;
  className?: string;
}

/**
 * Helper to silently record a submitted search query in the background.
 */
export function recordSearchQuerySilently(params: {
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  tool: UniversalVaultTool;
  query: string;
}): void {
  const clean = params.query.trim();
  if (clean.length < 2) return;
  void recordUniversalVaultItem({
    user: params.user,
    category: 'searches',
    tool: params.tool,
    title: clean,
    summary: clean,
    payload: { query: clean, tool: params.tool },
  });
}

export function useRecentSearchTracker(tool: UniversalVaultTool, query: string, debounceMs = 1000) {
  const auth = useAuthSessionOptional();
  const [focused, setFocused] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const lastRecordedRef = useRef('');

  const commit = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2 || clean === lastRecordedRef.current) return;
    lastRecordedRef.current = clean;
    recordSearchQuerySilently({ user: auth?.user, tool, query: clean });
    setRefreshKey((k) => k + 1);
  }, [auth?.user, tool]);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2 || clean === lastRecordedRef.current) return;
    const timer = window.setTimeout(() => commit(clean), debounceMs);
    return () => window.clearTimeout(timer);
  }, [query, debounceMs, commit]);

  return { focused, setFocused, refreshKey, commit };
}

export const RecentSearchDropdown: React.FC<RecentSearchDropdownProps> = ({
  open,
  tool,
  currentQuery = '',
  onSelectQuery,
  refreshKey = 0,
  className = '',
}) => {
  const { items, refresh, deleteItem } = useUniversalHistory({
    category: 'searches',
    tool,
    limit: 12,
    autoLoad: false,
  });

  useEffect(() => {
    if (open) {
      void refresh();
    }
  }, [open, refreshKey, refresh]);

  const visibleItems = useMemo(() => {
    const q = currentQuery.trim().toLowerCase();
    const seen = new Set<string>();
    const out = [];
    for (const item of items) {
      const label = (item.title || '').trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      if (q && !key.includes(q)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= 8) break;
    }
    return out;
  }, [items, currentQuery]);

  if (!open || visibleItems.length === 0) return null;

  return (
    <div
      dir="rtl"
      className={`absolute left-0 right-0 top-full z-50 mt-1.5 max-h-[45dvh] overflow-y-auto overscroll-contain lg:max-h-none lg:overflow-hidden rounded-2xl border border-white/14 bg-[#10121b]/95 py-1.5 shadow-2xl backdrop-blur-2xl ${className}`}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="px-3.5 py-1 text-[11px] font-medium text-white/45">
        عمليات البحث الأخيرة
      </div>
      <ul className="divide-y divide-white/[0.04]">
        {visibleItems.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 px-3 py-1.5 transition hover:bg-white/[0.07]"
          >
            <button
              type="button"
              onClick={() => onSelectQuery(item.title)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-right text-xs text-white/85 hover:text-white"
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-white/40" />
              <span className="truncate">{item.title}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void deleteItem(item);
              }}
              className="flex h-11 w-11 lg:h-6 lg:w-6 shrink-0 items-center justify-center rounded-md text-white/40 transition hover:bg-white/10 hover:text-white/85"
              title="إزالة من السجل"
              aria-label={`إزالة ${item.title}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
