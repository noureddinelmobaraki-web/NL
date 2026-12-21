/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Live Error & Admin Audit Log Viewer Tab with type filter, search, and clear controls.
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { LiveErrorLog } from '../../types/adminCommandCenter.types';

export interface AdminErrorAuditLogTabProps {
  logs: LiveErrorLog[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onClear: (filterType?: LiveErrorLog['log_type'] | 'all') => Promise<void>;
}

type LogTypeFilter = 'all' | LiveErrorLog['log_type'];

export const AdminErrorAuditLogTab: React.FC<AdminErrorAuditLogTabProps> = ({
  logs,
  loading,
  error,
  onRefresh,
  onClear,
}) => {
  const [typeFilter, setTypeFilter] = useState<LogTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (typeFilter !== 'all' && log.log_type !== typeFilter) return false;
      if (!q) return true;
      return (
        log.message.toLowerCase().includes(q) ||
        log.source.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.actor_email || '').toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, typeFilter]);

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClear(typeFilter);
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-5 w-5 text-sky-300" />
            <div>
              <h2 className="text-base font-extrabold text-white m-0">
                سجل الأخطاء والتدقيق الإداري ({filteredLogs.length})
              </h2>
              <p className="text-[11px] text-zinc-400 m-0">
                متابعة حية للأحداث الإدارية، الأخطاء التقنية، والتنبيهات الأمنية.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>

            {!confirmClear ? (
              <button
                type="button"
                disabled={filteredLogs.length === 0}
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-45 cursor-pointer transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>تنظيف السجل</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClear()}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-500 cursor-pointer"
                >
                  {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>تأكيد المسح</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-white/20 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'الكل'],
                ['error', 'أخطاء'],
                ['audit', 'تدقيق إداري'],
                ['warning', 'تحذيرات'],
                ['security', 'أمني'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTypeFilter(id)}
                className={`rounded-xl border px-3 py-1 text-[11px] font-bold cursor-pointer transition ${
                  typeFilter === id
                    ? 'border-sky-400/55 bg-sky-500/25 text-white'
                    : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="h-4 w-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في الرسائل أو المصدر..."
              className="h-11 lg:h-9 w-64 max-w-full rounded-xl border border-white/15 bg-black/50 pr-9 pl-3 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      {/* Logs Feed */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 space-y-2">
        {loading && logs.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-300">
            <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
            <span>جاري تحميل السجلات...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <p className="py-12 text-center text-xs text-zinc-400 m-0">
            السجل فارغ حالياً أو لا توجد نتائج مطابقة للبحث.
          </p>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              className="nl-studio-glass-surface rounded-2xl p-3.5 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      log.log_type === 'error'
                        ? 'border-rose-400/45 bg-rose-500/20 text-rose-200'
                        : log.log_type === 'warning'
                          ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                          : log.log_type === 'security'
                            ? 'border-purple-400/45 bg-purple-500/20 text-purple-200'
                            : 'border-sky-400/40 bg-sky-500/20 text-sky-200'
                    }`}
                  >
                    {log.log_type === 'error' ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <Shield className="h-3 w-3" />
                    )}
                    <span>{log.log_type}</span>
                  </span>
                  <span className="rounded bg-black/45 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    {log.source}
                  </span>
                  <span className="font-mono text-[11px] text-sky-300">{log.action}</span>
                  {log.actor_email && (
                    <span className="font-mono text-[10px] text-zinc-400">
                      ({log.actor_email})
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-zinc-400">
                  {new Date(log.created_at).toLocaleString('ar-MA')}
                </span>
              </div>
              <p className="text-zinc-100 m-0 leading-relaxed break-words">{log.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
