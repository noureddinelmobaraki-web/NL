/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Universal Search (`/admin/archive/search`).
 * - Chronological search queries table per user/guest + top-query frequency analytics.
 */

import React, { useMemo } from 'react';
import { BarChart3, Loader2, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  AdminArchiveWindowShell,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface SearchArchiveWindowProps {
  onClose: () => void;
}

export const SearchArchiveWindow: React.FC<SearchArchiveWindowProps> = ({ onClose }) => {
  return (
    <AdminArchiveWindowShell slug="search" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        const topQueries = useMemo(() => {
          const freq = new Map<string, number>();
          for (const item of items) {
            const payload = (item.payload || {}) as Record<string, unknown>;
            const q = String(payload.query || item.title || '').trim().toLowerCase();
            if (!q) continue;
            freq.set(q, (freq.get(q) || 0) + 1);
          }
          return Array.from(freq.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);
        }, [items]);

        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل سجل عمليات البحث...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد عمليات بحث مسجلة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="space-y-4">
            {/* Frequency Analytics Strip */}
            {topQueries.length > 0 && (
              <section className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-white/80">
                  <BarChart3 className="h-4 w-4 text-amber-300" />
                  <span>الأكثر بحثاً (تحليل التكرار)</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {topQueries.map(([term, count]) => (
                    <div
                      key={term}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/35 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-white/85">{term}</span>
                      <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums shrink-0">
                        {count}×
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Chronological Queries Table */}
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.02]">
              <table className="w-full min-w-[700px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.03] text-[11px] font-semibold text-white/60">
                    <th className="px-3.5 py-2.5">عبارة البحث</th>
                    <th className="px-3.5 py-2.5">النتائج / السياق</th>
                    <th className="px-3.5 py-2.5">المستخدم</th>
                    <th className="px-3.5 py-2.5">التوقيت</th>
                    <th className="px-3.5 py-2.5">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {items.map((item) => {
                    const payload = (item.payload || {}) as Record<string, unknown>;
                    const queryText = String(payload.query || item.title || '');
                    const resultsCount = payload.resultsCount != null ? `${payload.resultsCount} نتيجة` : item.summary;
                    const isBusy = busyId === `restore:${item.id}` || busyId === `purge:${item.id}`;

                    return (
                      <tr
                        key={`${item.userKey}:${item.id}`}
                        className={
                          item.deletedByUser
                            ? 'bg-red-950/15 hover:bg-red-950/25'
                            : 'hover:bg-white/[0.03]'
                        }
                      >
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <Search className="h-3.5 w-3.5 shrink-0 text-white/40" />
                            <span className="font-medium text-white">{queryText}</span>
                            {item.deletedByUser && (
                              <span className="rounded border border-red-500/40 bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-200 whitespace-nowrap">
                                تم حذفه من قبل المستخدم
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-white/55 tabular-nums">
                          {resultsCount || '—'}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="text-white/85">
                            {item.isGuest ? 'زائر بدون حساب' : item.authorName}
                          </div>
                          {item.authorEmail && (
                            <div className="text-[10px] text-white/45" dir="ltr">
                              {item.authorEmail}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums text-white/60 whitespace-nowrap">
                          {formatArchiveDateTime(item.createdAt)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            {item.deletedByUser && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void onRestore(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>استعادة</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onRequestPurge(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-600/20 px-2 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-600/35 whitespace-nowrap disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>حذف نهائي</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      }}
    </AdminArchiveWindowShell>
  );
};
