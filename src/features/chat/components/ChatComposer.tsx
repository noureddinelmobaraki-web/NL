/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatComposer — Elevated Tactical Editorial Neo-Brutalism Composer Dock with:
 * - File/Image attachments preview strip
 * - Active Skills chips + `@skill` inline autocomplete menu
 * - Explicit Thinking Mode segmented control (`Off / Light / Deep`)
 * - Active image-edit target banner + inline Image Studio controls
 * - System Prompt popover
 * - Auto-growing textarea (`Enter` sends, `Shift+Enter` newline) + Yellow Send / Coral Stop button
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  At,
  Brain,
  FileText,
  Image as ImageIcon,
  MagicWand,
  PaperPlaneRight,
  Paperclip,
  Plus,
  SlidersHorizontal,
  Sparkle,
  Stop,
  UserCheck,
  X,
} from '@phosphor-icons/react';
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
import { getSkillDisplayMeta, IMAGE_TIER_TOOLTIPS_EN } from './chatUiLabels';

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

const THINKING_OPTIONS: readonly { id: ChatThinkingMode; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'light', label: 'Light' },
  { id: 'deep', label: 'Deep' },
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
  const mobilePopoverRef = useRef<HTMLDivElement | null>(null);
  const [showSystemPopover, setShowSystemPopover] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChangeViewport = () => setIsMobileViewport(mq.matches);
    onChangeViewport();
    mq.addEventListener('change', onChangeViewport);
    return () => mq.removeEventListener('change', onChangeViewport);
  }, []);

  useEffect(() => {
    if (!mobileToolsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (mobilePopoverRef.current && !mobilePopoverRef.current.contains(e.target as Node)) {
        setMobileToolsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileToolsOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileToolsOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, isMobileViewport ? 132 : 180)}px`;
  }, [value, isMobileViewport]);

  const activeSkills = useMemo(() => skills.filter((s) => s.enabled), [skills]);

  // Detect active `@query` token at the end of input for `@skill` autocomplete
  const mentionMatch = useMemo(() => /(?:^|\s)@([^\s@]{0,24})$/u.exec(value), [value]);
  const mentionSuggestions = useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch[1].toLowerCase();
    return skills
      .filter((s) => {
        const display = getSkillDisplayMeta(s);
        return (
          !q ||
          s.slug.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          display.name.toLowerCase().includes(q)
        );
      })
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
  const mobileActiveToolsCount =
    (thinkingMode !== 'off' ? 1 : 0) +
    (activeSkills.length > 0 ? 1 : 0) +
    (imageModeEnabled ? 1 : 0) +
    (systemPrompt.trim() ? 1 : 0);

  return (
    <div className="relative z-10 mx-auto w-full max-w-3xl px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] pt-1.5 sm:px-4 sm:pb-4 sm:pt-2">
      <div ref={mobilePopoverRef} className="nl-nb-dock relative px-2 py-1.5 sm:px-3.5 sm:py-3">
        {/* Inline @skill Autocomplete Popover */}
        {mentionSuggestions.length > 0 && (
          <div className="nl-nb-popover mb-2.5 max-h-[calc(100dvh-14rem)] overflow-y-auto overscroll-contain p-2">
            <div className="nl-nb-mono mb-1 flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4A4A46]">
              <At weight="bold" className="h-3 w-3 text-[#111111]" aria-hidden="true" />
              <span>Invoke Skill</span>
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {mentionSuggestions.map((skill) => {
                const display = getSkillDisplayMeta(skill);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => applyMentionSuggestion(skill)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border-2 border-transparent px-2.5 py-1.5 text-left text-xs font-semibold text-[#111111] hover:border-[#111111] hover:bg-[#D8C7FF]"
                  >
                    <span className="truncate">{display.name}</span>
                    <span className="nl-nb-mono shrink-0 text-[10px] text-[#4A4A46]">
                      @{skill.slug}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Skills Chips */}
        {activeSkills.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {activeSkills.map((skill) => {
              const display = getSkillDisplayMeta(skill);
              return (
                <span
                  key={skill.id}
                  className="inline-flex items-center gap-1.5 rounded-md border-2 border-[#111111] bg-[#D8C7FF] px-2 py-0.5 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111]"
                >
                  <Sparkle weight="duotone" className="h-3 w-3 text-[#111111]" aria-hidden="true" />
                  <span>{display.name}</span>
                  <button
                    type="button"
                    onClick={() => onToggleSkill(skill.id)}
                    className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded border border-transparent hover:border-[#111111] hover:bg-white"
                    aria-label={`Disable skill ${display.name}`}
                  >
                    <X weight="bold" className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        {/* System Prompt Popover */}
        {showSystemPopover && (
          <div className="mb-3 space-y-2.5 rounded-lg border-2 border-[#111111] bg-[#FAF9F5] p-3 shadow-[3px_3px_0_0_#111111]">
            <div className="flex items-center justify-between">
              <span className="nl-nb-display text-xs font-bold text-[#111111]">
                System Instructions
              </span>
              <button
                type="button"
                onClick={() => setShowSystemPopover(false)}
                className="nl-nb-btn-sm h-7 w-7"
                aria-label="Close system prompt"
              >
                <X weight="bold" className="h-3.5 w-3.5" />
              </button>
            </div>
            {isAdminUser && onTogglePersonaMode && (
              <button
                type="button"
                role="switch"
                aria-checked={personaMode}
                onClick={() => onTogglePersonaMode(!personaMode)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg border-2 border-[#111111] bg-white px-3 py-2 text-xs font-bold text-[#111111] hover:bg-[#F2EFE9]"
              >
                <span className="inline-flex items-center gap-2">
                  <UserCheck weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                  <span>NL Assistant Persona</span>
                </span>
                <span
                  className={`flex h-5 w-10 items-center rounded-full border-2 border-[#111111] p-0.5 transition-colors ${
                    personaMode ? 'justify-end bg-[#B8F2E6]' : 'justify-start bg-[#F2EFE9]'
                  }`}
                >
                  <span className="block h-3 w-3 rounded-full bg-[#111111]" />
                </span>
              </button>
            )}
            <textarea
              dir="auto"
              rows={3}
              value={systemPrompt}
              onChange={(e) => onChangeSystemPrompt(e.target.value)}
              placeholder="Example: Respond concisely with clean code snippets and bullet points..."
              className="nl-nb-input w-full resize-none p-2.5 text-xs"
            />
          </div>
        )}

        {/* Active Image-Edit Banner */}
        {editingTargetImage && (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border-2 border-[#111111] bg-[#D8C7FF] px-3 py-1.5 text-xs shadow-[2px_2px_0_0_#111111]">
            <div className="flex min-w-0 items-center gap-2">
              <img
                src={editingTargetImage.dataUrl}
                alt="Edit reference"
                className="h-8 w-8 rounded border-2 border-[#111111] object-cover"
              />
              <MagicWand weight="duotone" className="h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
              <span className="truncate font-bold text-[#111111]">
                Image edit mode active — describe the change to apply.
              </span>
            </div>
            <button
              type="button"
              onClick={onClearEditingTarget}
              className="nl-nb-btn-sm h-7 w-7 shrink-0"
              aria-label="Cancel image edit mode"
            >
              <X weight="bold" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attachments Preview Strip */}
        {attachments.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative inline-flex items-center gap-2 rounded-lg border-2 border-[#111111] bg-[#FAF9F5] p-1.5 pr-2 text-xs text-[#111111] shadow-[2px_2px_0_0_#111111]"
              >
                {att.kind === 'image' && att.dataUrl ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="h-10 w-10 rounded border border-[#111111] object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded border border-[#111111] bg-[#F2EFE9]">
                    <FileText weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                  </div>
                )}
                <span className="nl-nb-mono max-w-[140px] truncate text-[11px] font-bold">
                  {att.name}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#111111] bg-white hover:bg-[#FF6B6B]"
                  aria-label="Remove attachment"
                >
                  <X weight="bold" className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inline Image Studio Controls */}
        {showImageControls && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2 border-b-2 border-[#111111]/15 pb-2.5 text-[11px]">
            <div className="flex items-center gap-1">
              {CHAT_IMAGE_ASPECTS.map((asp) => (
                <button
                  key={asp.id}
                  type="button"
                  onClick={() => onChangeAspect(asp.id)}
                  className={`nl-nb-mono cursor-pointer rounded-md border-2 border-[#111111] px-2 py-1 text-[11px] font-bold transition-colors ${
                    aspectId === asp.id
                      ? 'bg-[#FFE566] text-[#111111] shadow-[2px_2px_0_0_#111111]'
                      : 'bg-white text-[#111111] hover:bg-[#F2EFE9]'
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
                    className={`cursor-pointer rounded-md border-2 border-[#111111] px-2 py-1 text-[11px] font-bold transition-colors ${
                      imageTierId === tier.id
                        ? 'bg-[#B8F2E6] text-[#111111] shadow-[2px_2px_0_0_#111111]'
                        : 'bg-white text-[#4A4A46] hover:bg-[#F2EFE9] hover:text-[#111111]'
                    }`}
                    title={IMAGE_TIER_TOOLTIPS_EN[tier.id]}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Mobile-Only Upward "+" Tools Popover */}
        {mobileToolsOpen && (
          <div
            role="menu"
            aria-label="Composer tools"
            className="nl-nb-popover sm:hidden absolute bottom-full left-0 right-0 mb-2 z-30 max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain p-2.5 space-y-2"
          >
            {/* Thinking Mode Segmented Control */}
            <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#111111] bg-[#F2EFE9] px-2.5 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                <Brain weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span>Thinking</span>
              </span>
              <div className="inline-flex items-center gap-0.5" role="group" aria-label="Thinking mode">
                {THINKING_OPTIONS.map((opt) => {
                  const active = thinkingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeThinkingMode(opt.id)}
                      className={`h-7 cursor-pointer rounded-md px-2 text-[11px] font-bold transition-colors ${
                        active
                          ? 'border border-[#111111] bg-[#B8F2E6] text-[#111111]'
                          : 'border border-transparent text-[#4A4A46]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  fileInputRef.current?.click();
                }}
                className="nl-nb-btn-sm h-9 justify-start px-2.5 text-xs"
              >
                <Paperclip weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span>Attach File</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileToolsOpen(false);
                  onOpenSkillsModal();
                }}
                className={`nl-nb-btn-sm h-9 justify-start px-2.5 text-xs ${
                  activeSkills.length > 0 ? 'is-active-lilac' : ''
                }`}
              >
                <Sparkle weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span>Skills{activeSkills.length > 0 ? ` (${activeSkills.length})` : ''}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleImageMode();
                  setMobileToolsOpen(false);
                }}
                aria-pressed={imageModeEnabled}
                className={`nl-nb-btn-sm h-9 justify-start px-2.5 text-xs ${
                  imageModeEnabled ? 'is-active-mint' : ''
                }`}
              >
                <ImageIcon weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span>Image Gen</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSystemPopover((p) => !p);
                  setMobileToolsOpen(false);
                }}
                className={`nl-nb-btn-sm h-9 justify-start px-2.5 text-xs ${
                  systemPrompt.trim() || showSystemPopover ? 'is-active-mint' : ''
                }`}
              >
                <SlidersHorizontal weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span>System</span>
              </button>
            </div>
          </div>
        )}

        {/* Single-Row Mobile Bar (ChatGPT-style) / Stacked Textarea on Desktop */}
        <div className="flex items-end gap-1.5 sm:block">
          <button
            type="button"
            onClick={() => setMobileToolsOpen((p) => !p)}
            aria-label="Open composer tools"
            aria-expanded={mobileToolsOpen}
            className={`nl-nb-btn-sm sm:hidden relative h-11 w-11 shrink-0 rounded-full ${
              mobileToolsOpen ? 'is-active-mint' : ''
            }`}
          >
            <Plus
              weight="bold"
              className={`h-4 w-4 text-[#111111] transition-transform ${
                mobileToolsOpen ? 'rotate-45' : ''
              }`}
              aria-hidden="true"
            />
            {mobileActiveToolsCount > 0 && !mobileToolsOpen && (
              <span
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#111111] bg-[#FFE566]"
                aria-hidden="true"
              />
            )}
          </button>

          <textarea
            ref={textareaRef}
            data-nl-input="chat-prompt"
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
                ? 'Describe the edit for this image...'
                : imageModeEnabled
                  ? 'Describe the image to generate...'
                  : isMobileViewport
                    ? 'Message AI...'
                    : 'Message AI, type @ for a skill, or attach a file...'
            }
            className="min-w-0 flex-1 max-h-[132px] sm:max-h-[180px] w-full resize-none bg-transparent px-1 py-1.5 text-base sm:text-[15px] leading-snug sm:leading-relaxed text-[#111111] placeholder-[#6B6A64] outline-none"
          />

          {/* Mobile-Only Compact Send / Stop Button */}
          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="nl-nb-btn nl-nb-btn-coral sm:hidden h-11 w-11 shrink-0 p-0"
              aria-label="Stop generation"
              title="Stop"
            >
              <Stop weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSend}
              onClick={onSubmit}
              className="nl-nb-btn nl-nb-btn-yellow sm:hidden h-11 w-11 shrink-0 p-0"
              aria-label="Send message"
              title="Send"
            >
              <PaperPlaneRight
                weight="duotone"
                className="h-4 w-4 text-[#111111]"
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Hidden shared file input */}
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

        {/* Desktop Bottom Controls Bar (preserved 100% intact on sm+) */}
        <div className="hidden sm:flex mt-2 items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="nl-nb-btn-sm h-9 px-2.5 text-xs"
              title="Attach image or text file"
              aria-label="Attach file"
            >
              <Paperclip weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
              <span className="hidden sm:inline">Attach</span>
            </button>

            {/* Explicit Thinking Mode Toggle (Off / Light / Deep) */}
            <div
              role="group"
              aria-label="Thinking mode"
              className="inline-flex h-9 items-center gap-0.5 rounded-lg border-2 border-[#111111] bg-[#F2EFE9] p-0.5 shadow-[2px_2px_0_0_#111111]"
            >
              <span
                className="inline-flex items-center gap-1 px-1.5 text-[11px] font-bold text-[#111111]"
                title="Thinking depth (Off for instant replies, Light or Deep for reasoning)"
              >
                <Brain weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span className="hidden md:inline">Think</span>
              </span>
              {THINKING_OPTIONS.map((opt) => {
                const active = thinkingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeThinkingMode(opt.id)}
                    className={`h-7 cursor-pointer rounded-md px-2 text-[11px] font-bold transition-colors ${
                      active
                        ? 'border border-[#111111] bg-[#B8F2E6] text-[#111111]'
                        : 'border border-transparent text-[#4A4A46] hover:text-[#111111]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenSkillsModal}
              className={`nl-nb-btn-sm h-9 px-2.5 text-xs ${
                activeSkills.length > 0 ? 'is-active-lilac' : ''
              }`}
              title="Skills"
            >
              <Sparkle weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
              <span className="hidden sm:inline">Skills</span>
              {activeSkills.length > 0 && (
                <span className="nl-nb-mono rounded border border-[#111111] bg-white px-1 text-[10px] font-bold text-[#111111]">
                  {activeSkills.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleImageMode}
              className={`nl-nb-btn-sm h-9 px-2.5 text-xs ${
                imageModeEnabled ? 'is-active-mint' : ''
              }`}
              aria-pressed={imageModeEnabled}
              title="Generate image in chat"
            >
              <ImageIcon weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
              <span className="hidden sm:inline">Image</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSystemPopover((p) => !p)}
              className={`nl-nb-btn-sm h-9 px-2.5 text-xs ${
                systemPrompt.trim() || showSystemPopover ? 'is-active-mint' : ''
              }`}
              aria-expanded={showSystemPopover}
              title="System prompt"
            >
              <SlidersHorizontal
                weight="duotone"
                className="h-3.5 w-3.5 text-[#111111]"
                aria-hidden="true"
              />
              <span className="hidden lg:inline">System</span>
            </button>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="nl-nb-btn nl-nb-btn-coral h-10 px-3.5 shrink-0 text-xs"
              aria-label="Stop generation"
              title="Stop"
            >
              <Stop weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSend}
              onClick={onSubmit}
              className="nl-nb-btn nl-nb-btn-yellow h-10 px-3.5 shrink-0 text-xs"
              aria-label="Send message"
              title="Send"
            >
              <PaperPlaneRight
                weight="duotone"
                className="h-4 w-4 text-[#111111]"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </div>
      </div>

      <p className="hidden sm:block nl-nb-mono mt-2 text-center text-[10px] text-[#4A4A46]">
        {isCloudSignedIn
          ? 'Local-first storage · Private cloud vault synced'
          : 'Local browser storage · Sign in to sync across devices'}
      </p>
    </div>
  );
}
