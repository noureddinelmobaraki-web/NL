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
    'Saved Prompt';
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
      data-nl-skin="prism-crystal-light"
      dir="ltr"
      role="dialog"
      aria-modal="true"
      aria-label="Saved Prompts"
      onClick={onClose}
      className="fixed inset-0 z-[9400] flex items-center justify-end bg-slate-900/50 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:p-4 sm:backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nl-prism-surface flex h-full max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl text-slate-900"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-900/10 bg-white/55 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
              <Bookmark className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Saved Prompts</h2>
              <p className="text-[11px] text-slate-600">
                Click any saved prompt to load it into the Studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Refresh saved prompts"
              title="Refresh"
              className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close saved prompts"
              className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="shrink-0 border-b border-slate-900/10 px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompts..."
              className="nl-prism-input w-full rounded-xl py-2.5 pr-3 pl-9 text-xs"
            />
          </div>
        </div>

        {/* Prompts List */}
        <div className="nl-prism-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5">
          {isLoading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-600 gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
              <span className="text-xs">Loading saved prompts...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="nl-prism-well rounded-2xl border-dashed p-6 text-center">
              <Bookmark className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs font-semibold text-slate-900">
                {items.length === 0 ? 'No saved prompts yet' : 'No matching prompts'}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                {items.length === 0
                  ? 'Click Save above the prompt box to store reusable prompts.'
                  : 'Try another keyword.'}
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const fields = extractPromptFields(item);
              const isDeleting = deletingId === item.id;
              return (
                <div
                  key={item.id}
                  className="nl-prism-card group rounded-xl p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPrompt(fields);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span dir="auto" className="truncate text-xs font-bold text-slate-900 group-hover:underline">
                          {fields.title}
                        </span>
                      </div>
                      <p dir="auto" className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-slate-700">
                        {fields.prompt}
                      </p>
                      {fields.negativePrompt && (
                        <p dir="auto" className="mt-1.5 line-clamp-1 rounded-md border border-slate-900/10 bg-slate-100/85 px-2 py-0.5 text-[10px] text-slate-600">
                          Negative: {fields.negativePrompt}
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
                        className="nl-prism-cta inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                        <span>Use</span>
                      </button>

                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => onDeletePrompt(item.id)}
                        aria-label="Delete prompt"
                        title="Delete"
                        className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 cursor-pointer"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        <span>Delete</span>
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
