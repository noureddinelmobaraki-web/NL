/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatSkillsModal — Tactical Editorial Neo-Brutalism Skills Manager Dialog.
 * - 6 built-in skills with 1-click toggle and `@slug` quick mention
 * - Create, edit, toggle, and delete custom user skills
 * - Viewport-safe (`max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain`)
 */

import { useState } from 'react';
import {
  At,
  Code,
  Feather,
  Image as ImageIcon,
  PenNib,
  PencilSimple,
  Plus,
  Scan,
  Sparkle,
  Translate,
  Trash,
  X,
} from '@phosphor-icons/react';
import type { ChatSkill, ChatSkillIconKey } from '../chatSkills';
import { CHAT_MODELS, type ChatModelId } from '../chatTypes';
import { getModelDisplayMeta, getSkillDisplayMeta } from './chatUiLabels';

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
  if (iconKey === 'feather') return <Feather weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'code') return <Code weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'pen') return <PenNib weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'languages') return <Translate weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'image') return <ImageIcon weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'scan') return <Scan weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
  return <Sparkle weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/60 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Skills"
        onClick={(e) => e.stopPropagation()}
        className="nl-nb-modal flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-2xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111] bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#D8C7FF] shadow-[2px_2px_0_0_#111111]">
              <Sparkle weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="nl-nb-display m-0 text-sm font-bold text-[#111111]">Skills</h2>
              <p className="m-0 text-[11px] font-medium text-[#4A4A46]">
                Toggle a skill or type <span className="nl-nb-mono font-bold text-[#111111]">@skill</span> in chat · Active: {activeCount}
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
              className="nl-nb-btn nl-nb-btn-yellow h-9 px-3 text-xs"
            >
              <Plus weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Skill</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close skills dialog"
              className="nl-nb-btn-sm h-11 w-11 sm:h-9 sm:w-9"
            >
              <X weight="bold" className="h-4 w-4 text-[#111111]" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="nl-nb-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
          {/* Create / Edit Custom Skill Form */}
          {showForm && (
            <form
              onSubmit={handleSubmitForm}
              className="space-y-3 rounded-lg border-2 border-[#111111] bg-white p-4 shadow-[4px_4px_0_0_#111111]"
            >
              <div className="flex items-center justify-between">
                <span className="nl-nb-display text-xs font-bold text-[#111111]">
                  {editingId ? 'Edit Custom Skill' : 'Create Custom Skill'}
                </span>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-bold text-[#4A4A46] underline hover:text-[#111111]"
                >
                  Cancel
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
                  placeholder="Skill name (e.g., SQL Reviewer)"
                  className="nl-nb-input h-10 px-3 text-xs"
                />
                <select
                  value={preferredModel}
                  onChange={(e) => setPreferredModel(e.target.value as ChatModelId)}
                  aria-label="Preferred model"
                  className="nl-nb-input h-10 px-3 text-xs font-bold"
                >
                  {CHAT_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      Model: {getModelDisplayMeta(m).name}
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
                placeholder="Short summary of what this skill does..."
                className="nl-nb-input h-10 w-full px-3 text-xs"
              />
              <textarea
                dir="auto"
                required
                rows={4}
                maxLength={2400}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Exact instructions the model should follow when this skill is active..."
                className="nl-nb-input w-full resize-none p-3 text-xs leading-relaxed"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="nl-nb-btn-sm h-9 px-3.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nl-nb-btn nl-nb-btn-yellow h-9 px-4 text-xs"
                >
                  {editingId ? 'Save Changes' : 'Create & Enable'}
                </button>
              </div>
            </form>
          )}

          {/* Built-in Ready Skills */}
          <section className="space-y-2.5">
            <h3 className="nl-nb-mono m-0 text-[11px] font-bold uppercase tracking-wider text-[#4A4A46]">
              Built-In Skills
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {builtIns.map((skill) => {
                const display = getSkillDisplayMeta(skill);
                return (
                  <div
                    key={skill.id}
                    className={`flex flex-col justify-between gap-3 rounded-lg border-2 border-[#111111] p-3.5 transition-colors ${
                      skill.enabled
                        ? 'bg-[#D8C7FF]/45 shadow-[4px_4px_0_0_#111111]'
                        : 'bg-white shadow-[2px_2px_0_0_#111111]'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#FAF9F5]">
                          <SkillIcon iconKey={skill.iconKey} />
                        </div>
                        <div className="min-w-0">
                          <div className="nl-nb-display text-xs font-bold text-[#111111]">
                            {display.name}
                          </div>
                          <p className="mt-0.5 mb-0 text-[11px] leading-relaxed text-[#4A4A46]">
                            {display.description}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={skill.enabled}
                        aria-label={`Toggle ${display.name}`}
                        onClick={() => onToggleSkill(skill.id)}
                        className={`mt-0.5 flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border-2 border-[#111111] p-0.5 transition-colors ${
                          skill.enabled ? 'justify-end bg-[#B8F2E6]' : 'justify-start bg-[#F2EFE9]'
                        }`}
                      >
                        <span className="block h-3 w-3 rounded-full bg-[#111111]" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between border-t-2 border-[#111111]/12 pt-2 text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          onInsertMention(skill.slug);
                          onClose();
                        }}
                        className="nl-nb-mono inline-flex cursor-pointer items-center gap-1 rounded border border-[#111111] bg-white px-2 py-0.5 font-bold text-[#111111] hover:bg-[#FFE566]"
                      >
                        <At weight="bold" className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>{skill.slug}</span>
                      </button>
                      <span className="nl-nb-mono font-bold uppercase text-[#4A4A46]">
                        {skill.enabled ? 'Active' : 'Off'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Custom User Skills */}
          <section className="space-y-2.5">
            <h3 className="nl-nb-mono m-0 text-[11px] font-bold uppercase tracking-wider text-[#4A4A46]">
              Custom Skills ({customSkills.length})
            </h3>
            {customSkills.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed border-[#111111]/30 bg-white px-4 py-6 text-center text-xs font-medium text-[#4A4A46]">
                No custom skills yet. Click New Skill to build a reusable instruction preset.
              </div>
            ) : (
              <div className="space-y-2.5">
                {customSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className={`rounded-lg border-2 border-[#111111] p-3.5 ${
                      skill.enabled
                        ? 'bg-[#D8C7FF]/45 shadow-[4px_4px_0_0_#111111]'
                        : 'bg-white shadow-[2px_2px_0_0_#111111]'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="nl-nb-display text-xs font-bold text-[#111111]">
                            {skill.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onInsertMention(skill.slug);
                              onClose();
                            }}
                            className="nl-nb-mono inline-flex cursor-pointer items-center gap-0.5 rounded border border-[#111111] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#111111] hover:bg-[#FFE566]"
                          >
                            @{skill.slug}
                          </button>
                        </div>
                        {skill.description && (
                          <p className="mt-0.5 mb-0 text-[11px] font-medium text-[#4A4A46]">
                            {skill.description}
                          </p>
                        )}
                        <p className="mt-1.5 mb-0 line-clamp-2 text-[11px] text-[#4A4A46]">
                          {skill.instructions}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(skill)}
                          className="nl-nb-btn-sm h-8 w-8"
                          aria-label="Edit skill"
                          title="Edit"
                        >
                          <PencilSimple weight="bold" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSkill(skill.id)}
                          className="nl-nb-btn-sm h-8 w-8 hover:bg-[#FF6B6B]"
                          aria-label="Delete skill"
                          title="Delete"
                        >
                          <Trash weight="bold" className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={skill.enabled}
                          aria-label={`Toggle ${skill.name}`}
                          onClick={() => onToggleSkill(skill.id)}
                          className={`flex h-5 w-10 cursor-pointer items-center rounded-full border-2 border-[#111111] p-0.5 transition-colors ${
                            skill.enabled ? 'justify-end bg-[#B8F2E6]' : 'justify-start bg-[#F2EFE9]'
                          }`}
                        >
                          <span className="block h-3 w-3 rounded-full bg-[#111111]" />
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
