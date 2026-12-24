/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Keyboard-navigable Ctrl/Cmd+K quick-jump palette scoped inside AdminCommandCenter.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, PanelRight, RefreshCw, Search, X } from 'lucide-react';
import type { AdminSectionId } from '../types/adminCommandCenter.types';
import { filterAdminNavItems, getAdminNavGroup } from '../utils/adminNavRegistry';

export interface AdminQuickJumpPaletteProps {
  open: boolean;
  adminAuthorized: boolean;
  onClose: () => void;
  onSelectSection: (section: AdminSectionId) => void;
  onRefreshAll: () => void;
  onToggleSidebar: () => void;
  onExit: () => void;
}

interface QuickEntry {
  key: string;
  label: string;
  sub: string;
  groupLabel: string;
  kind: 'section' | 'action';
  run: () => void;
}

export const AdminQuickJumpPalette: React.FC<AdminQuickJumpPaletteProps> = ({
  open,
  adminAuthorized,
  onClose,
  onSelectSection,
  onRefreshAll,
  onToggleSidebar,
  onExit,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIdx(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  const entries = useMemo<QuickEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const tabEntries: QuickEntry[] = filterAdminNavItems(query).map((item) => ({
      key: `tab:${item.id}`,
      label: item.labelAr,
      sub: `${item.labelEn} · ${item.hintAr}`,
      groupLabel: getAdminNavGroup(item.groupId).labelAr,
      kind: 'section',
      run: () => {
        onSelectSection(item.id);
        onClose();
      },
    }));

    const quickActions: Array<{
      key: string;
      label: string;
      sub: string;
      keywords: string[];
      run: () => void;
    }> = [
      {
        key: 'action:refresh',
        label: 'تحديث جميع البيانات',
        sub: 'Refresh users, logs, settings, and reports',
        keywords: ['refresh', 'reload', 'تحديث', 'بيانات'],
        run: () => {
          onRefreshAll();
          onClose();
        },
      },
      {
        key: 'action:sidebar',
        label: 'طي / توسيع القائمة الجانبية',
        sub: 'Toggle sidebar collapse',
        keywords: ['sidebar', 'collapse', 'expand', 'طي', 'توسيع', 'قائمة'],
        run: () => {
          onToggleSidebar();
          onClose();
        },
      },
      {
        key: 'action:exit',
        label: 'العودة إلى المنصة',
        sub: 'Exit Admin Command Center',
        keywords: ['exit', 'close', 'back', 'عودة', 'خروج', 'منصة'],
        run: () => {
          onClose();
          onExit();
        },
      },
    ];

    const filteredActions: QuickEntry[] = quickActions
      .filter(
        (act) =>
          !q ||
          act.label.toLowerCase().includes(q) ||
          act.sub.toLowerCase().includes(q) ||
          act.keywords.some((kw) => kw.toLowerCase().includes(q)),
      )
      .map((act) => ({
        key: act.key,
        label: act.label,
        sub: act.sub,
        groupLabel: 'إجراءات سريعة',
        kind: 'action',
        run: act.run,
      }));

    return [...tabEntries, ...filteredActions];
  }, [query, onSelectSection, onClose, onRefreshAll, onToggleSidebar, onExit]);

  const safeSelectedIdx = entries.length > 0 ? Math.min(selectedIdx, entries.length - 1) : 0;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (entries.length > 0 ? (i + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (entries.length > 0 ? (i - 1 + entries.length) % entries.length : 0));
      } else if (e.key === 'Enter' && entries[safeSelectedIdx]) {
        e.preventDefault();
        entries[safeSelectedIdx].run();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, entries, safeSelectedIdx, onClose]);

  if (!open || !adminAuthorized || typeof document === 'undefined') return null;

  return createPortal(
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="الانتقال السريع في مركز القيادة"
      onClick={onClose}
      className="fixed inset-0 z-[9200] flex items-start justify-center bg-black/75 p-4 pt-16 sm:pt-24"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nl-studio-glass-panel w-full max-w-xl overflow-hidden rounded-3xl border border-sky-400/35 shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-sky-300" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder="ابحث عن قسم أو إجراء (مثال: المستخدمين، Page Backgrounds، صيانة)..."
            className="h-9 flex-1 bg-transparent text-xs text-white placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الانتقال السريع"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[min(60vh,420px)] overflow-y-auto p-2 space-y-1 [scrollbar-width:thin]">
          {entries.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400 m-0">
              لا توجد نتائج مطابقة للبحث.
            </p>
          ) : (
            entries.map((entry, idx) => {
              const active = idx === safeSelectedIdx;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={entry.run}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-right transition cursor-pointer ${
                    active
                      ? 'border-sky-400/50 bg-sky-500/20 text-white'
                      : 'border-transparent bg-white/[0.02] text-zinc-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {entry.key === 'action:refresh' ? (
                      <RefreshCw className="h-4 w-4 shrink-0 text-sky-300" />
                    ) : entry.key === 'action:sidebar' ? (
                      <PanelRight className="h-4 w-4 shrink-0 text-purple-300" />
                    ) : (
                      <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">{entry.label}</div>
                      <div className="truncate text-[10px] text-zinc-400">{entry.sub}</div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                    {entry.groupLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
