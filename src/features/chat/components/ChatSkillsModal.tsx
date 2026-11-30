/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatSkillsModal — Pure Noir Skills Manager Drawer/Modal (`المهارات / Skills`).
 * - 6 built-in skills with 1-click toggle and `@slug` quick mention
 * - Create, edit, toggle, and delete custom user skills
 * - Zero Unicode emojis (`lucide-react` icons only)
 */

import { useState } from 'react';
import {
  AtSign,
  Code2,
  Feather,
  ImagePlus,
  Languages,
  Pencil,
  PenTool,
  Plus,
  ScanText,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatSkill, ChatSkillIconKey } from '../chatSkills';
import { CHAT_MODELS, type ChatModelId } from '../chatTypes';

interface ChatSkillsModalProps {
  open: boolean;
  skills: ChatSkill[];
  onClose: () => void;
  onToggleSkill: (id: string) => void;
  onInsertMention: (slug: string) => void;
  onCreateSkill: (input: {
    name: string;
    description: string;
    instructions: string;
    preferredModel?: ChatModelId;
  }) => void;
  onUpdateSkill: (
    id: string,
    patch: {
      name: string;
      description: string;
      instructions: string;
      preferredModel?: ChatModelId;
    },
  ) => void;
  onDeleteSkill: (id: string) => void;
}

function SkillIcon({ iconKey }: { iconKey?: ChatSkillIconKey }) {
  if (iconKey === 'feather') return <Feather className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'code') return <Code2 className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'pen') return <PenTool className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'languages') return <Languages className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'image') return <ImagePlus className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'scan') return <ScanText className="h-4 w-4 text-white" aria-hidden="true" />;
  return <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />;
}

export function ChatSkillsModal({
  open,
  skills,
  onClose,
  onToggleSkill,
  onInsertMention,
  onCreateSkill,
  onUpdateSkill,
  onDeleteSkill,
}: ChatSkillsModalProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [preferredModel, setPreferredModel] = useState<ChatModelId>('auto');

  if (!open) return null;

  const builtIns = skills.filter((s) => s.builtIn);
  const customSkills = skills.filter((s) => !s.builtIn);
  const activeCount = skills.filter((s) => s.enabled).length;

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setName('');
    setDescription('');
    setInstructions('');
    setPreferredModel('auto');
  };

  const startEdit = (skill: ChatSkill) => {
    setEditingId(skill.id);
    setName(skill.name);
    setDescription(skill.description);
    setInstructions(skill.instructions);
    setPreferredModel(skill.preferredModel || 'auto');
    setShowForm(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !instructions.trim()) return;
    if (editingId) {
      onUpdateSkill(editingId, {
        name: name.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        preferredModel,
      });
    } else {
      onCreateSkill({
        name: name.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        preferredModel,
      });
    }
    resetForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="المهارات (Skills)"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0c0c0e] text-zinc-100 shadow-[0_28px_80px_rgba(0,0,0,0.95)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#141418]">
              <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">المهارات (Skills)</h2>
              <p className="text-[11px] text-zinc-400">
                فعّل مهارة بنقرة أو اكتب <span className="font-mono text-zinc-200">@اسم_المهارة</span> داخل الرسالة · النشط: {activeCount}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (showForm && !editingId) {
                  resetForm();
                } else {
                  setEditingId(null);
                  setName('');
                  setDescription('');
                  setInstructions('');
                  setPreferredModel('auto');
                  setShowForm(true);
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-black transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مهارة جديدة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Create / Edit Custom Skill Form */}
          {showForm && (
            <form
              onSubmit={handleSubmitForm}
              className="space-y-3 rounded-2xl border border-white/15 bg-[#121216] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  {editingId ? 'تعديل مهارة مخصصة' : 'إنشاء مهارة مخصصة جديدة'}
                </span>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] text-zinc-400 hover:text-white"
                >
                  إلغاء
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  dir="auto"
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="اسم المهارة (مثال: مدقق عروضي)"
                  className="rounded-xl border border-white/10 bg-black px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-white/30"
                />
                <select
                  value={preferredModel}
                  onChange={(e) => setPreferredModel(e.target.value as ChatModelId)}
                  className="rounded-xl border border-white/10 bg-black px-3 py-2 text-xs text-zinc-200 outline-none focus:border-white/30"
                >
                  {CHAT_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      النموذج المفضّل: {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                dir="auto"
                maxLength={180}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="وصف مختصر لدور المهارة..."
                className="w-full rounded-xl border border-white/10 bg-black px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-white/30"
              />
              <textarea
                dir="auto"
                required
                rows={4}
                maxLength={2400}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="التعليمات الدقيقة التي سيلتزم بها النموذج عند تفعيل هذه المهارة..."
                className="w-full resize-none rounded-xl border border-white/10 bg-black p-3 text-xs leading-relaxed text-white placeholder-zinc-500 outline-none focus:border-white/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:text-white"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-white px-4 py-1.5 text-xs font-semibold text-black hover:opacity-90"
                >
                  {editingId ? 'حفظ التعديل' : 'إنشاء وتفعيل'}
                </button>
              </div>
            </form>
          )}

          {/* Built-in Ready Skills */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold text-zinc-400">مهارات جاهزة</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {builtIns.map((skill) => (
                <div
                  key={skill.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    skill.enabled
                      ? 'border-white/35 bg-white/[0.06]'
                      : 'border-white/10 bg-[#111114] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black">
                        <SkillIcon iconKey={skill.iconKey} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">{skill.name}</div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                          {skill.description}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={skill.enabled}
                      onClick={() => onToggleSkill(skill.id)}
                      className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        skill.enabled ? 'justify-start bg-white' : 'justify-end bg-white/15'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full transition-colors ${
                          skill.enabled ? 'bg-black' : 'bg-zinc-300'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center justify-between border-t border-white/5 pt-2 text-[10px] text-zinc-500">
                    <button
                      type="button"
                      onClick={() => {
                        onInsertMention(skill.slug);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black px-2 py-0.5 font-mono text-zinc-300 hover:border-white/30 hover:text-white"
                    >
                      <AtSign className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{skill.slug}</span>
                    </button>
                    <span>{skill.enabled ? 'مفعّلة الآن' : 'غير مفعّلة'}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Custom User Skills */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold text-zinc-400">
              مهاراتي المخصصة ({customSkills.length})
            </h3>
            {customSkills.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-[#111114]/60 px-4 py-6 text-center text-xs text-zinc-500">
                لم تُنشئ أي مهارة مخصصة بعد. اضغط «مهارة جديدة» لبناء مساعد مخصّص بتعليماتك الخاصة.
              </div>
            ) : (
              <div className="space-y-2">
                {customSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      skill.enabled
                        ? 'border-white/35 bg-white/[0.06]'
                        : 'border-white/10 bg-[#111114]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">{skill.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              onInsertMention(skill.slug);
                              onClose();
                            }}
                            className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-black px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-white"
                          >
                            @{skill.slug}
                          </button>
                        </div>
                        {skill.description && (
                          <p className="mt-0.5 text-[11px] text-zinc-400">{skill.description}</p>
                        )}
                        <p className="mt-1.5 line-clamp-2 text-[11px] text-zinc-500">
                          {skill.instructions}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(skill)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                          aria-label="تعديل المهارة"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSkill(skill.id)}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                          aria-label="حذف المهارة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={skill.enabled}
                          onClick={() => onToggleSkill(skill.id)}
                          className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                            skill.enabled ? 'justify-start bg-white' : 'justify-end bg-white/15'
                          }`}
                        >
                          <span
                            className={`block h-4 w-4 rounded-full ${
                              skill.enabled ? 'bg-black' : 'bg-zinc-300'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
