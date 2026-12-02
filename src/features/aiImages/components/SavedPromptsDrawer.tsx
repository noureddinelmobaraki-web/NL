/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Saved Prompts Drawer for NL AI Images Studio.
 * Lists user's named prompts from Universal Vault (`category: 'prompts'`)
 * with instant search, 1-click prompt + negativePrompt restore, and soft-delete.
 */

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { UniversalVaultRecord } from '../../universalVault/universalVaultTypes';

export interface SavedPromptRestoreData {
  prompt: string;
  negativePrompt: string;
  title: string;
}

export interface SavedPromptsDrawerProps {
  open: boolean;
  items: UniversalVaultRecord[];
  isLoading: boolean;
  deletingId: string | null;
  onClose: () => void;
  onRefresh: () => void;
  onSelectPrompt: (data: SavedPromptRestoreData) => void;
  onDeletePrompt: (id: string) => void;
}

function extractPromptFields(item: UniversalVaultRecord): SavedPromptRestoreData {
  const payload = (item.payload || {}) as Record<string, unknown>;
  const title =
    (typeof payload.title === 'string' && payload.title.trim()) ||
    item.title ||
    'برومبت محفوظ';
  const prompt =
    (typeof payload.prompt === 'string' && payload.prompt.trim()) ||
    item.summary ||
    item.title ||
    '';
  const negativePrompt =
    typeof payload.negativePrompt === 'string' ? payload.negativePrompt.trim() : '';
  return { title, prompt, negativePrompt };
}

export function SavedPromptsDrawer({
  open,
  items,
  isLoading,
  deletingId,
  onClose,
  onRefresh,
  onSelectPrompt,
  onDeletePrompt,
}: SavedPromptsDrawerProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const fields = extractPromptFields(item);
      const hay = `${fields.title} ${fields.prompt} ${fields.negativePrompt}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  if (!open) return null;

  const drawer = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="البرومبتات المحفوظة"
      onClick={onClose}
      className="fixed inset-0 z-[9400] flex justify-end bg-black/75 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-full max-w-md flex-col border-r border-white/15 bg-[#09090b]/95 text-white shadow-[0_24px_80px_rgba(0,0,0,0.95)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]">
              <Bookmark className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">البرومبتات المحفوظة</h2>
              <p className="text-[11px] text-zinc-400">
                اضغط على أي برومبت لاستعادة النص والوصف السلبي مباشرة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="تحديث القائمة"
              title="تحديث القائمة"
              className="rounded-lg border border-white/15 bg-white/[0.05] p-1.5 text-zinc-300 transition hover:border-white/35 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق البرومبتات المحفوظة"
              className="rounded-lg border border-white/15 bg-white/[0.05] p-1.5 text-zinc-300 transition hover:border-white/35 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="shrink-0 border-b border-white/10 px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم البرومبت أو محتواه..."
              className="w-full rounded-xl border border-white/15 bg-black py-2 pr-9 pl-3 text-xs text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
            />
          </div>
        </div>

        {/* Prompts List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
          {isLoading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-400 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
              <span className="text-xs">جاري تحميل البرومبتات المحفوظة...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/50 p-6 text-center">
              <Bookmark className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
              <p className="text-xs font-semibold text-zinc-200">
                {items.length === 0
                  ? 'لا توجد برومبتات محفوظة بعد'
                  : 'لا توجد نتائج مطابقة للبحث'}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {items.length === 0
                  ? 'اكتب وصفاً مميزاً ثم اضغط على «حفظ البرومبت» لإضافته باسم مخصص.'
                  : 'جرّب كلمة مفتاحية أخرى.'}
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const fields = extractPromptFields(item);
              const isDeleting = deletingId === item.id;
              return (
                <div
                  key={item.id}
                  className="group rounded-xl border border-white/12 bg-black/75 p-3 transition hover:border-white/35"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPrompt(fields);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-right"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-white group-hover:underline">
                          {fields.title}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-zinc-300">
                        {fields.prompt}
                      </p>
                      {fields.negativePrompt && (
                        <p className="mt-1.5 line-clamp-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400">
                          استبعاد: {fields.negativePrompt}
                        </p>
                      )}
                    </button>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectPrompt(fields);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-black transition hover:bg-zinc-200"
                      >
                        <Check className="h-3 w-3" />
                        <span>استخدام</span>
                      </button>

                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => onDeletePrompt(item.id)}
                        aria-label="حذف البرومبت"
                        title="حذف البرومبت"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] text-zinc-400 transition hover:border-red-400/40 hover:bg-red-950/40 hover:text-red-200 disabled:opacity-40"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(drawer, document.body);
  }
  return drawer;
}
