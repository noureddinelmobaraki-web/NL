/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatMemoryModal — Pure Noir Persistent User Memory Manager (`الذاكرة الذكية`).
 * - Global enable/disable toggle ("تفعيل الذاكرة في المحادثات")
 * - Manual "إضافة معلومة للذاكرة" form with category selector
 * - Inline edit and delete per memory item
 * - Zero Unicode emojis (`lucide-react` icons only)
 */

import { useState } from 'react';
import { BookMarked, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  MEMORY_CATEGORY_LABELS,
  type ChatMemoryCategory,
  type ChatMemoryState,
} from '../chatMemory';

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
    MEMORY_CATEGORY_LABELS.find((c) => c.id === cat)?.labelAr ?? 'عام';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed) return;
    onAddMemory(trimmed, newCategory);
    setNewText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="الذاكرة الذكية (Memory)"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0c0c0e] text-zinc-100 shadow-[0_28px_80px_rgba(0,0,0,0.95)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#141418]">
              <BookMarked className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">الذاكرة الذكية (Memory)</h2>
              <p className="text-[11px] text-zinc-400">
                تفضيلات وحقائق شخصية يتذكّرها المساعد تلقائياً في كل محادثة ({memoryState.items.length})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Global Enable Toggle */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#111114] px-5 py-3">
          <div>
            <div className="text-xs font-semibold text-white">تفعيل الذاكرة في المحادثات</div>
            <div className="text-[11px] text-zinc-400">
              عند التفعيل، يتم تزويد النموذج بمعلوماتك المحفوظة بإيجاز في كل رد.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={memoryState.enabled}
            onClick={() => onToggleEnabled(!memoryState.enabled)}
            className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              memoryState.enabled ? 'justify-start bg-white' : 'justify-end bg-white/15'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full ${
                memoryState.enabled ? 'bg-black' : 'bg-zinc-300'
              }`}
            />
          </button>
        </div>

        {/* Add Memory Form */}
        <form onSubmit={handleAdd} className="space-y-2.5 border-b border-white/10 px-5 py-3.5">
          <label className="block text-[11px] font-semibold text-zinc-300">
            إضافة معلومة للذاكرة
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              dir="auto"
              maxLength={320}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="مثال: أفضّل الردود المختصرة بالعربية، وأعمل على TypeScript و React..."
              className="flex-1 rounded-xl border border-white/10 bg-black px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-white/30"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ChatMemoryCategory)}
              className="rounded-xl border border-white/10 bg-black px-2.5 py-2 text-xs text-zinc-200 outline-none focus:border-white/30"
            >
              {MEMORY_CATEGORY_LABELS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.labelAr}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!newText.trim()}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>حفظ</span>
            </button>
          </div>
        </form>

        {/* Saved Memories List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-5">
          {memoryState.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#111114]/60 px-4 py-8 text-center text-xs text-zinc-500">
              الذاكرة فارغة حالياً. يمكنك إضافة معلوماتك يدوياً أو الضغط على «حفظ في الذاكرة» أسفل أي رسالة.
            </div>
          ) : (
            memoryState.items.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-[#111114] px-3.5 py-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        dir="auto"
                        rows={2}
                        maxLength={320}
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="w-full resize-none rounded-xl border border-white/20 bg-black p-2 text-xs text-white outline-none"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as ChatMemoryCategory)}
                          className="rounded-lg border border-white/10 bg-black px-2 py-1 text-[11px] text-zinc-200 outline-none"
                        >
                          {MEMORY_CATEGORY_LABELS.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.labelAr}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white"
                          >
                            إلغاء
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
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>حفظ</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-md border border-white/10 bg-black px-2 py-0.5 text-[10px] text-zinc-400">
                          {getCategoryLabel(item.category)}
                        </span>
                        <p dir="auto" className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                          {item.text}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditText(item.text);
                            setEditCategory(item.category);
                          }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                          aria-label="تعديل"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(item.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
  );
}
