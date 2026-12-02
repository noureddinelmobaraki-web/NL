/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatComposer — Floating Pure Noir ChatGPT-style Composer Pill with:
 * - File/Image attachments preview strip
 * - Active Skills chips + `@skill` inline autocomplete menu
 * - Explicit Thinking Mode segmented control (`إيقاف / خفيف / عميق`)
 * - Active image-edit target chip + inline Image Mode controls
 * - System Prompt popover
 * - Auto-growing textarea (`Enter` sends, `Shift+Enter` newline) + Send / Stop button
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AtSign,
  Brain,
  FileText,
  ImagePlus,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  Square,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import type { ChatSkill } from '../chatSkills';
import {
  CHAT_IMAGE_ASPECTS,
  CHAT_IMAGE_TIERS,
  type ChatAttachment,
  type ChatGeneratedImage,
  type ChatImageAspectOption,
  type ChatImageTierOption,
  type ChatThinkingMode,
} from '../chatTypes';

interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  attachments: ChatAttachment[];
  onAddFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  thinkingMode: ChatThinkingMode;
  onChangeThinkingMode: (mode: ChatThinkingMode) => void;
  skills: ChatSkill[];
  onToggleSkill: (id: string) => void;
  onOpenSkillsModal: () => void;
  imageModeEnabled: boolean;
  onToggleImageMode: () => void;
  aspectId: ChatImageAspectOption['id'];
  onChangeAspect: (id: ChatImageAspectOption['id']) => void;
  imageTierId: ChatImageTierOption['id'];
  onChangeImageTier: (id: ChatImageTierOption['id']) => void;
  editingTargetImage: ChatGeneratedImage | null;
  onClearEditingTarget: () => void;
  systemPrompt: string;
  onChangeSystemPrompt: (next: string) => void;
  isAdminUser?: boolean;
  personaMode?: boolean;
  onTogglePersonaMode?: (enabled: boolean) => void;
  isCloudSignedIn?: boolean;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
}

const THINKING_OPTIONS: readonly { id: ChatThinkingMode; labelAr: string }[] = [
  { id: 'off', labelAr: 'إيقاف' },
  { id: 'light', labelAr: 'خفيف' },
  { id: 'deep', labelAr: 'عميق' },
] as const;

export function ChatComposer({
  value,
  onChange,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  thinkingMode,
  onChangeThinkingMode,
  skills,
  onToggleSkill,
  onOpenSkillsModal,
  imageModeEnabled,
  onToggleImageMode,
  aspectId,
  onChangeAspect,
  imageTierId,
  onChangeImageTier,
  editingTargetImage,
  onClearEditingTarget,
  systemPrompt,
  onChangeSystemPrompt,
  isAdminUser = false,
  personaMode = true,
  onTogglePersonaMode,
  isCloudSignedIn = false,
  isStreaming,
  onSubmit,
  onStop,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showSystemPopover, setShowSystemPopover] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const activeSkills = useMemo(() => skills.filter((s) => s.enabled), [skills]);

  // Detect active `@query` token at the end of input for `@skill` autocomplete
  const mentionMatch = useMemo(() => /(?:^|\s)@([^\s@]{0,24})$/u.exec(value), [value]);
  const mentionSuggestions = useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch[1].toLowerCase();
    return skills
      .filter(
        (s) =>
          !q ||
          s.slug.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [mentionMatch, skills]);

  const applyMentionSuggestion = (skill: ChatSkill) => {
    if (!mentionMatch) return;
    const prefix = value.slice(0, value.length - mentionMatch[1].length);
    onChange(`${prefix}${skill.slug} `);
    textareaRef.current?.focus();
  };

  const canSend = Boolean(value.trim() || attachments.length > 0);
  const showImageControls = imageModeEnabled || Boolean(editingTargetImage);

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-4 pt-2 sm:px-4">
      <div className="relative rounded-[26px] border border-white/10 bg-[#111113] px-3.5 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
        {/* Inline @skill Autocomplete Popover */}
        {mentionSuggestions.length > 0 && (
          <div className="mb-2.5 rounded-2xl border border-white/15 bg-[#09090b] p-1.5 shadow-xl">
            <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold text-zinc-400">
              <AtSign className="h-3 w-3" aria-hidden="true" />
              <span>استدعاء مهارة داخل الرسالة</span>
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {mentionSuggestions.map((skill) => (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => applyMentionSuggestion(skill)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-start text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
                >
                  <span className="truncate font-medium">{skill.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-zinc-500">@{skill.slug}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Skills Chips */}
        {activeSkills.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {activeSkills.map((skill) => (
              <span
                key={skill.id}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/[0.08] px-2 py-0.5 text-[11px] text-white"
              >
                <Sparkles className="h-3 w-3 text-zinc-200" aria-hidden="true" />
                <span>{skill.name}</span>
                <button
                  type="button"
                  onClick={() => onToggleSkill(skill.id)}
                  className="rounded p-0.5 text-zinc-400 hover:text-white"
                  aria-label={`تعطيل مهارة ${skill.name}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* System Prompt Popover */}
        {showSystemPopover && (
          <div className="mb-3 space-y-2.5 rounded-2xl border border-white/15 bg-[#09090b] p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">تعليمات النظام (System Prompt)</span>
              <button
                type="button"
                onClick={() => setShowSystemPopover(false)}
                className="rounded p-1 text-zinc-400 hover:text-white"
                aria-label="إغلاق"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {isAdminUser && onTogglePersonaMode && (
              <button
                type="button"
                role="switch"
                aria-checked={personaMode}
                onClick={() => onTogglePersonaMode(!personaMode)}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-xs text-zinc-200 transition-colors hover:border-white/25"
              >
                <span className="inline-flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
                  <span>شخصية مساعد NL</span>
                </span>
                <span
                  className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    personaMode ? 'justify-start bg-white' : 'justify-end bg-white/15'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full ${
                      personaMode ? 'bg-black' : 'bg-zinc-300'
                    }`}
                  />
                </span>
              </button>
            )}
            <textarea
              dir="auto"
              rows={3}
              value={systemPrompt}
              onChange={(e) => onChangeSystemPrompt(e.target.value)}
              placeholder="مثال: أجب دائماً بالعربية الفصحى المبسطة مع أمثلة كود مختصرة..."
              className="w-full resize-none rounded-xl border border-white/10 bg-black p-2.5 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-white/30"
            />
          </div>
        )}

        {/* Active Image-Edit Banner */}
        {editingTargetImage && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/70 px-3 py-1.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <img
                src={editingTargetImage.dataUrl}
                alt="المرجع للتعديل"
                className="h-8 w-8 rounded-lg object-cover border border-white/15"
              />
              <Wand2 className="h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
              <span className="truncate text-zinc-200">
                وضع تعديل الصورة المختارة — اكتب التعديل المطلوب وسيتم تطبيقه مباشرة
              </span>
            </div>
            <button
              type="button"
              onClick={onClearEditingTarget}
              className="shrink-0 rounded p-1 text-zinc-400 hover:text-white"
              aria-label="إلغاء وضع التعديل"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attachments Preview Strip */}
        {attachments.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#09090b] p-1.5 pe-2.5 text-xs text-zinc-200"
              >
                {att.kind === 'image' && att.dataUrl ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="h-10 w-10 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/5">
                    <FileText className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                  </div>
                )}
                <span className="max-w-[140px] truncate text-[11px] font-mono">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="rounded-full bg-white/10 p-1 text-zinc-300 hover:bg-white/25 hover:text-white"
                  aria-label="حذف المرفق"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inline Image Studio Controls */}
        {showImageControls && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2 border-b border-white/10 pb-2.5 text-[11px]">
            <div className="flex items-center gap-1">
              {CHAT_IMAGE_ASPECTS.map((asp) => (
                <button
                  key={asp.id}
                  type="button"
                  onClick={() => onChangeAspect(asp.id)}
                  className={`rounded-lg px-2 py-1 font-mono transition-colors ${
                    aspectId === asp.id
                      ? 'bg-white text-black font-semibold'
                      : 'border border-white/10 bg-black text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {asp.label}
                </button>
              ))}
            </div>
            {!editingTargetImage && (
              <div className="flex flex-wrap items-center gap-1">
                {CHAT_IMAGE_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onChangeImageTier(tier.id)}
                    className={`rounded-lg px-2 py-1 transition-colors ${
                      imageTierId === tier.id
                        ? 'bg-white/20 text-white font-semibold border border-white/30'
                        : 'border border-white/10 bg-black text-zinc-400 hover:text-white'
                    }`}
                    title={tier.subtitleAr}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          dir="auto"
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!isStreaming && canSend) onSubmit();
            }
          }}
          placeholder={
            editingTargetImage
              ? 'صف التعديل الذي تريده على هذه الصورة...'
              : imageModeEnabled
                ? 'صف الصورة التي تريد إنشاءها (بالعربية أو الإنجليزية)...'
                : 'اسأل أي شيء، اكتب @ لاستدعاء مهارة، أو أرفق صورة...'
          }
          className="max-h-[180px] w-full resize-none bg-transparent px-1 py-1 text-[15px] leading-relaxed text-white placeholder-zinc-500 outline-none"
        />

        {/* Bottom Controls Bar */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.txt,.md,.json,.js,.ts,.tsx,.jsx,.py,.srt,.ass,.vtt,.lrc,.sbv,.csv,.html,.css"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/10 bg-[#09090b] px-2.5 text-xs text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
              title="إرفاق صورة أو ملف نصي"
            >
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">إرفاق</span>
            </button>

            {/* Explicit Thinking Mode Toggle (إيقاف / خفيف / عميق) */}
            <div
              role="group"
              aria-label="وضع التفكير"
              className="inline-flex h-8 items-center gap-0.5 rounded-xl border border-white/10 bg-[#09090b] p-0.5"
            >
              <span
                className="inline-flex items-center gap-1 px-1.5 text-[11px] text-zinc-400"
                title="وضع التفكير (إيقاف للرد الفوري، خفيف أو عميق للتحليل)"
              >
                <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">التفكير</span>
              </span>
              {THINKING_OPTIONS.map((opt) => {
                const active = thinkingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeThinkingMode(opt.id)}
                    className={`h-6.5 rounded-lg px-2 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-white text-black font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.labelAr}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenSkillsModal}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs transition-colors ${
                activeSkills.length > 0
                  ? 'border-white/35 bg-white/10 text-white'
                  : 'border-white/10 bg-[#09090b] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
              title="المهارات (Skills)"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">المهارات</span>
              {activeSkills.length > 0 && (
                <span className="rounded-md bg-white px-1 text-[10px] font-bold text-black">
                  {activeSkills.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleImageMode}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs transition-colors ${
                imageModeEnabled
                  ? 'border-white bg-white font-semibold text-black'
                  : 'border-white/10 bg-[#09090b] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
              title="إنشاء صورة داخل المحادثة"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">صورة</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSystemPopover((p) => !p)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs transition-colors ${
                systemPrompt.trim() || showSystemPopover
                  ? 'border-white/35 bg-white/10 text-white'
                  : 'border-white/10 bg-[#09090b] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
              title="تعليمات النظام (System Prompt)"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">النظام</span>
            </button>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-90"
              aria-label="إيقاف التوليد"
              title="إيقاف"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSend}
              onClick={onSubmit}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-zinc-500"
              aria-label="إرسال"
              title="إرسال"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-zinc-500">
        {isCloudSignedIn
          ? 'حفظ محلي فوري مع مزامنة سحابية خاصة بحسابك لمحادثاتك ومهاراتك وذاكرتك'
          : 'جميع المحادثات والمهارات محفوظة محلياً داخل متصفحك · سجّل الدخول لتفعيل المزامنة السحابية'}
      </p>
    </div>
  );
}
