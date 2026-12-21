/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatMemoryModal — Tactical Editorial Neo-Brutalism Persistent User Memory Manager.
 * - Global enable/disable switch
 * - Add, edit, and delete memory notes with categories
 * - Viewport-safe (`max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain`)
 */

import { useState } from 'react';
import {
  BookmarkSimple,
  Check,
  PencilSimple,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  MEMORY_CATEGORY_LABELS,
  type ChatMemoryCategory,
  type ChatMemoryState,
} from '../chatMemory';
import { MEMORY_CATEGORY_LABELS_EN } from './chatUiLabels';

interface ChatMemoryModalProps {
  open: boolean;
  memoryState: ChatMemoryState;
  onClose: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onAddMemory: (text: string, category: ChatMemoryCategory) => void;
  onUpdateMemory: (id: string, patch: { text: string; category: ChatMemoryCategory }) => void;
  onDeleteMemory: (id: string) => void;
}

export function ChatMemoryModal({
  open,
  memoryState,
  onClose,
  onToggleEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}: ChatMemoryModalProps) {
  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState<ChatMemoryCategory>('preference');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<ChatMemoryCategory>('general');

  if (!open) return null;

  const getCategoryLabel = (cat: ChatMemoryCategory) =>
    MEMORY_CATEGORY_LABELS_EN[cat] ?? 'General';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) return;
    onAddMemory(trimmed, newCategory);
    setNewText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/60 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Smart Memory"
        onClick={(e) => e.stopPropagation()}
        className="nl-nb-modal flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#111111] bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#B8F2E6] shadow-[2px_2px_0_0_#111111]">
              <BookmarkSimple weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="nl-nb-display m-0 text-sm font-bold text-[#111111]">Smart Memory</h2>
              <p className="m-0 text-[11px] font-medium text-[#4A4A46]">
                Saved preferences and facts recalled automatically ({memoryState.items.length})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory dialog"
            className="nl-nb-btn-sm h-11 w-11 sm:h-9 sm:w-9"
          >
            <X weight="bold" className="h-4 w-4 text-[#111111]" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="nl-nb-scroll flex-1 overflow-y-auto overscroll-contain">
          {/* Global Enable Toggle */}
          <div className="flex items-center justify-between gap-4 border-b-2 border-[#111111] bg-[#F2EFE9] px-5 py-3.5">
            <div>
              <div className="nl-nb-display text-xs font-bold text-[#111111]">
                Enable Memory in Chats
              </div>
              <div className="text-[11px] text-[#4A4A46]">
                Injects your saved context concisely into every assistant reply.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={memoryState.enabled}
              aria-label="Enable memory in chats"
              onClick={() => onToggleEnabled(!memoryState.enabled)}
              className={`flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-[#111111] p-0.5 transition-colors ${
                memoryState.enabled ? 'justify-end bg-[#B8F2E6]' : 'justify-start bg-white'
              }`}
            >
              <span className="block h-4 w-4 rounded-full bg-[#111111]" />
            </button>
          </div>

          {/* Add Memory Form */}
          <form
            onSubmit={handleAdd}
            className="space-y-2.5 border-b-2 border-[#111111] bg-white px-5 py-4"
          >
            <label
              htmlFor="nl-chat-memory-input"
              className="nl-nb-mono block text-[11px] font-bold uppercase tracking-wider text-[#111111]"
            >
              Add Memory Note
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="nl-chat-memory-input"
                type="text"
                dir="auto"
                maxLength={320}
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="Example: Prefer concise TypeScript solutions with React hooks..."
                className="nl-nb-input h-10 flex-1 px-3 text-xs"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ChatMemoryCategory)}
                aria-label="Memory category"
                className="nl-nb-input h-10 px-2.5 text-xs font-bold"
              >
                {MEMORY_CATEGORY_LABELS.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {MEMORY_CATEGORY_LABELS_EN[cat.id]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newText.trim()}
                className="nl-nb-btn nl-nb-btn-yellow h-10 px-4 text-xs"
              >
                <Plus weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>
          </form>

          {/* Saved Memories List */}
          <div className="space-y-2.5 p-5">
            {memoryState.items.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed border-[#111111]/30 bg-white px-4 py-8 text-center text-xs font-medium text-[#4A4A46]">
                No memory notes yet. Add one above or click Save Memory beneath any message.
              </div>
            ) : (
              memoryState.items.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border-2 border-[#111111] bg-white px-3.5 py-3 shadow-[3px_3px_0_0_#111111]"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <textarea
                          dir="auto"
                          rows={2}
                          maxLength={320}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="nl-nb-input w-full resize-none p-2 text-xs"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as ChatMemoryCategory)}
                            aria-label="Edit category"
                            className="nl-nb-input h-8 px-2 text-[11px] font-bold"
                          >
                            {MEMORY_CATEGORY_LABELS.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {MEMORY_CATEGORY_LABELS_EN[cat.id]}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="nl-nb-btn-sm h-8 px-2.5 text-[11px]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={!editText.trim()}
                              onClick={() => {
                                if (!editText.trim()) return;
                                onUpdateMemory(item.id, {
                                  text: editText.trim(),
                                  category: editCategory,
                                });
                                setEditingId(null);
                              }}
                              className="nl-nb-btn-sm is-active-yellow h-8 px-3 text-[11px]"
                            >
                              <Check weight="bold" className="h-3 w-3" aria-hidden="true" />
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="nl-nb-mono inline-block rounded border border-[#111111] bg-[#F2EFE9] px-2 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
                            {getCategoryLabel(item.category)}
                          </span>
                          <p dir="auto" className="mt-1.5 mb-0 text-xs leading-relaxed text-[#111111]">
                            {item.text}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditText(item.text);
                              setEditCategory(item.category);
                            }}
                            className="nl-nb-btn-sm h-8 w-8"
                            aria-label="Edit memory"
                            title="Edit"
                          >
                            <PencilSimple weight="bold" className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(item.id)}
                            className="nl-nb-btn-sm h-8 w-8 hover:bg-[#FF6B6B]"
                            aria-label="Delete memory"
                            title="Delete"
                          >
                            <Trash weight="bold" className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
