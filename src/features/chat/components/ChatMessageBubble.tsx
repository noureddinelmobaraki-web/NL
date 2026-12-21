/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatMessageBubble — Tactical Editorial Neo-Brutalism User & Assistant message cards:
 * - User Bubble: Electric Yellow `#FFE566` with `2px solid #111111` & `4px 4px 0 #111111`
 * - Assistant Bubble: Pure White `#FFFFFF` with top model badge bar (`Share Tech Mono`) & calm editorial prose
 * - Collapsible reasoning & race-thought tracks
 * - In-chat generated image cards (Lightbox, PNG/WebP Download, Edit Next Turn, Remove BG)
 * - Read Aloud (TTS), Copy, Regenerate, Switch Model, and Save to Memory
 */

import { useEffect, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowsOut,
  BookmarkSimple,
  Brain,
  CaretDown,
  Check,
  CircleNotch,
  Copy,
  DownloadSimple,
  FileText,
  MagicWand,
  PencilSimple,
  Scissors,
  Sparkle,
  SpeakerHigh,
  Stop,
} from '@phosphor-icons/react';
import {
  CHAT_MODELS,
  getChatModelLabel,
  type ChatGeneratedImage,
  type ChatMessage,
  type ChatModelId,
} from '../chatTypes';
import { getModelDisplayMeta } from './chatUiLabels';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isBusy: boolean;
  isSpeaking: boolean;
  isTtsLoading: boolean;
  isAdminUser?: boolean;
  onEditUserMessage: (messageId: string, nextContent: string) => void;
  onRegenerate: (assistantMessageId: string, overrideModelId?: ChatModelId) => void;
  onToggleReadAloud: (message: ChatMessage) => void;
  onOpenLightbox: (image: ChatGeneratedImage) => void;
  onDownloadImage: (image: ChatGeneratedImage, format: 'image/png' | 'image/webp') => void;
  onEditGeneratedImage: (image: ChatGeneratedImage) => void;
  onSendToBgRe: (image: ChatGeneratedImage) => void;
  onSaveToMemory?: (text: string) => void;
}

export function ChatMessageBubble({
  message,
  isBusy,
  isSpeaking,
  isTtsLoading,
  isAdminUser = false,
  onEditUserMessage,
  onRegenerate,
  onToggleReadAloud,
  onOpenLightbox,
  onDownloadImage,
  onEditGeneratedImage,
  onSendToBgRe,
  onSaveToMemory,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [savedToMemory, setSavedToMemory] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftEdit, setDraftEdit] = useState(message.content);
  const [showReasoning, setShowReasoning] = useState(Boolean(message.isStreaming));
  const [expandedRaceSlots, setExpandedRaceSlots] = useState<Record<number, boolean>>({});
  const [showRetryMenu, setShowRetryMenu] = useState(false);

  // Auto-collapse losing thought panels cleanly the moment a race winner is locked
  useEffect(() => {
    if (message.winningSlotIndex === undefined || !message.raceThoughts?.length) return;
    setExpandedRaceSlots((prev) => {
      const next: Record<number, boolean> = {};
      for (const t of message.raceThoughts!) {
        next[t.slotIndex] =
          t.slotIndex === message.winningSlotIndex ? (prev[t.slotIndex] ?? false) : false;
      }
      return next;
    });
  }, [message.winningSlotIndex, message.raceThoughts?.length]);

  const handleSaveMemoryClick = (text: string) => {
    if (!onSaveToMemory || !text.trim()) return;
    onSaveToMemory(text);
    setSavedToMemory(true);
    window.setTimeout(() => setSavedToMemory(false), 1800);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  if (message.role === 'user') {
    return (
      <div className="group flex flex-col items-end gap-2">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {message.attachments.map((att) =>
              att.kind === 'image' && att.dataUrl ? (
                <img
                  key={att.id}
                  src={att.dataUrl}
                  alt={att.name}
                  className="h-28 w-28 rounded-lg border-2 border-[#111111] object-cover shadow-[3px_3px_0_0_#111111]"
                />
              ) : (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-lg border-2 border-[#111111] bg-white px-3 py-1.5 text-xs font-bold text-[#111111] shadow-[2px_2px_0_0_#111111]"
                >
                  <FileText weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                  <span className="nl-nb-mono max-w-[180px] truncate">{att.name}</span>
                </div>
              ),
            )}
          </div>
        )}

        {isEditing ? (
          <div className="nl-nb-card w-full max-w-xl p-3">
            <textarea
              dir="auto"
              rows={3}
              value={draftEdit}
              onChange={(e) => setDraftEdit(e.target.value)}
              className="nl-nb-input w-full resize-none p-2.5 text-sm leading-relaxed"
            />
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraftEdit(message.content);
                }}
                className="nl-nb-btn-sm h-8 px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy || !draftEdit.trim()}
                onClick={() => {
                  const trimmed = draftEdit.trim();
                  if (!trimmed) return;
                  setIsEditing(false);
                  onEditUserMessage(message.id, trimmed);
                }}
                className="nl-nb-btn nl-nb-btn-yellow h-8 px-3.5 text-xs"
              >
                Save & Resend
              </button>
            </div>
          </div>
        ) : (
          <div className="nl-nb-user-bubble max-w-[85%] px-4 py-3 text-[15px] font-medium leading-[1.65] text-[#111111]">
            <p dir="auto" className="m-0 whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>
        )}

        {!isEditing && (
          <div className="flex items-center gap-1.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
            <button
              type="button"
              onClick={() => void handleCopyText(message.content)}
              className="nl-nb-btn-sm h-7 w-7"
              aria-label="Copy message"
              title="Copy"
            >
              {copied ? (
                <Check weight="bold" className="h-3.5 w-3.5 text-[#111111]" />
              ) : (
                <Copy weight="bold" className="h-3.5 w-3.5 text-[#111111]" />
              )}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setDraftEdit(message.content);
                setIsEditing(true);
              }}
              className="nl-nb-btn-sm h-7 w-7"
              aria-label="Edit and resend"
              title="Edit & Resend"
            >
              <PencilSimple weight="bold" className="h-3.5 w-3.5 text-[#111111]" />
            </button>
            {onSaveToMemory && message.content.trim().length > 0 && (
              <button
                type="button"
                onClick={() => handleSaveMemoryClick(message.content)}
                className={`nl-nb-btn-sm h-7 w-7 ${savedToMemory ? 'is-active-mint' : ''}`}
                aria-label="Save to memory"
                title="Save to Memory"
              >
                {savedToMemory ? (
                  <Check weight="bold" className="h-3.5 w-3.5 text-[#111111]" />
                ) : (
                  <BookmarkSimple weight="duotone" className="h-3.5 w-3.5 text-[#111111]" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const resolvedModelLabel = message.modelUsed ? getChatModelLabel(message.modelUsed) : 'AI Assistant';

  return (
    <div className="group flex items-start gap-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#B8F2E6] text-[#111111] shadow-[2px_2px_0_0_#111111]">
        <Sparkle weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="nl-nb-ai-bubble overflow-hidden">
          {/* Assistant Top Micro-Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111111]/12 bg-[#FAF9F5] px-4 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="nl-nb-mono rounded border-[1.5px] border-[#111111] bg-[#B8F2E6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                {resolvedModelLabel}
              </span>
              {isAdminUser && message.winningProvider && (
                <span className="nl-nb-mono rounded border border-[#111111] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#4A4A46]">
                  {message.winningProvider}
                </span>
              )}
            </div>
            {message.isStreaming && (
              <span className="nl-nb-mono inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                <CircleNotch weight="bold" className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span>Streaming</span>
              </span>
            )}
          </div>

          <div className="space-y-3 px-4 py-3.5">
            {/* Multi-Track Race Thoughts or Single Collapsible Reasoning */}
            {message.raceThoughts && message.raceThoughts.length > 0 ? (
              <div className="space-y-1.5">
                {message.raceThoughts.map((thought) => {
                  const hasWinner = message.winningSlotIndex !== undefined;
                  const isWinner = hasWinner && thought.slotIndex === message.winningSlotIndex;
                  const isExpanded =
                    expandedRaceSlots[thought.slotIndex] ?? (!hasWinner && Boolean(message.isStreaming));
                  return (
                    <div
                      key={thought.slotIndex}
                      className={`rounded-lg border-2 border-[#111111] transition-colors ${
                        isWinner ? 'bg-[#FAF9F5]' : 'bg-[#F2EFE9]/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRaceSlots((prev) => ({
                            ...prev,
                            [thought.slotIndex]: !isExpanded,
                          }))
                        }
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-xs font-bold text-[#111111]"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Brain weight="duotone" className="h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
                          <span className="truncate">{`Reasoning Track ${thought.slotIndex + 1}`}</span>
                          {isWinner && (
                            <span className="nl-nb-mono rounded border border-[#111111] bg-[#B8F2E6] px-1.5 py-0.5 text-[10px] font-bold text-[#111111]">
                              Selected
                            </span>
                          )}
                          {isAdminUser && thought.provider && (
                            <span className="nl-nb-mono rounded border border-[#111111] bg-white px-1.5 py-0.5 text-[10px] text-[#4A4A46]">
                              {thought.provider}
                            </span>
                          )}
                        </span>
                        <CaretDown
                          weight="bold"
                          className={`h-3.5 w-3.5 shrink-0 text-[#111111] transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isExpanded && (
                        <div
                          dir="auto"
                          className="nl-nb-scroll max-h-56 overflow-y-auto border-t-2 border-[#111111]/15 px-3.5 py-2.5 text-xs leading-relaxed text-[#4A4A46] whitespace-pre-wrap"
                        >
                          {thought.text}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              message.reasoning &&
              message.reasoning.trim().length > 0 && (
                <div className="rounded-lg border-2 border-[#111111] bg-[#FAF9F5]">
                  <button
                    type="button"
                    onClick={() => setShowReasoning((prev) => !prev)}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-xs font-bold text-[#111111]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Brain weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                      <span>Model Reasoning</span>
                    </span>
                    <CaretDown
                      weight="bold"
                      className={`h-3.5 w-3.5 text-[#111111] transition-transform ${
                        showReasoning ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {showReasoning && (
                    <div
                      dir="auto"
                      className="border-t-2 border-[#111111]/15 px-3.5 py-2.5 text-xs leading-relaxed text-[#4A4A46] whitespace-pre-wrap"
                    >
                      {message.reasoning}
                    </div>
                  )}
                </div>
              )
            )}

            {message.isStreaming && !message.content.trim() && !message.generatedImages?.length && (
              <div className="inline-flex items-center gap-2 py-1 text-xs font-bold text-[#4A4A46]">
                <CircleNotch weight="bold" className="h-4 w-4 animate-spin text-[#111111]" aria-hidden="true" />
                <span>Thinking and writing...</span>
              </div>
            )}

            {message.content.trim().length > 0 && <MarkdownRenderer content={message.content} />}

            {/* Generated Images */}
            {message.generatedImages && message.generatedImages.length > 0 && (
              <div className="grid grid-cols-1 gap-3 pt-1">
                {message.generatedImages.map((img) => (
                  <div
                    key={img.id}
                    className="overflow-hidden rounded-lg border-2 border-[#111111] bg-[#FAF9F5] shadow-[4px_4px_0_0_#111111]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(img)}
                      className="group/img relative block w-full cursor-pointer overflow-hidden bg-[#111111] text-left"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.prompt}
                        className="max-h-[460px] w-full object-contain transition-transform duration-300 group-hover/img:scale-[1.01]"
                      />
                      <span className="nl-nb-mono absolute right-3 top-3 inline-flex items-center gap-1 rounded-md border-2 border-[#111111] bg-[#FFE566] px-2.5 py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111]">
                        <ArrowsOut weight="bold" className="h-3 w-3" aria-hidden="true" />
                        <span>Inspect</span>
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#111111] bg-white px-3.5 py-2.5">
                      <p className="nl-nb-mono m-0 text-[11px] font-bold text-[#4A4A46]">
                        {img.width}x{img.height} · Seed {img.seed}
                        {img.isEdit ? ' · Edited' : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDownloadImage(img, 'image/png')}
                          className="nl-nb-btn-sm h-8 px-2.5 text-[11px]"
                        >
                          <DownloadSimple weight="bold" className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>PNG</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadImage(img, 'image/webp')}
                          className="nl-nb-btn-sm h-8 px-2.5 text-[11px]"
                        >
                          <span>WebP</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditGeneratedImage(img)}
                          className="nl-nb-btn-sm is-active-yellow h-8 px-2.5 text-[11px]"
                        >
                          <MagicWand weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit Image</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToBgRe(img)}
                          className="nl-nb-btn-sm is-active-lilac h-8 px-2.5 text-[11px]"
                        >
                          <Scissors weight="duotone" className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>BG RE</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {message.error && (
              <div
                dir="auto"
                className="rounded-lg border-2 border-[#111111] bg-[#FF6B6B] px-3.5 py-2.5 text-xs font-bold text-[#111111]"
              >
                {message.error}
              </div>
            )}
          </div>
        </div>

        {/* Assistant Mechanical Action Row */}
        {!message.isStreaming && (
          <div className="relative flex flex-wrap items-center gap-1.5 text-[11px]">
            {message.content.trim().length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyText(message.content)}
                className={`nl-nb-btn-sm h-8 px-2.5 text-[11px] ${copied ? 'is-active-yellow' : ''}`}
                title="Copy response"
              >
                {copied ? (
                  <Check weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                ) : (
                  <Copy weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRegenerate(message.id)}
              className="nl-nb-btn-sm h-8 px-2.5 text-[11px]"
              title="Regenerate response"
            >
              <ArrowCounterClockwise weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
              <span>Regenerate</span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowRetryMenu((p) => !p)}
                className={`nl-nb-btn-sm h-8 px-2.5 text-[11px] ${showRetryMenu ? 'is-active-mint' : ''}`}
                aria-expanded={showRetryMenu}
              >
                <ArrowsClockwise weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                <span>Switch Model</span>
              </button>
              {showRetryMenu && (
                <div className="nl-nb-popover nl-nb-scroll fixed inset-x-3 bottom-20 z-50 max-h-[calc(100dvh-max(60px,calc(env(safe-area-inset-top,0px)+52px))-6rem-env(safe-area-inset-bottom,0px))] sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:z-30 sm:mb-2 sm:max-h-[calc(100dvh-5.5rem)] sm:w-64 overflow-y-auto overscroll-contain p-1.5">
                  {CHAT_MODELS.filter((m) => m.id !== 'auto').map((m) => {
                    const meta = getModelDisplayMeta(m);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setShowRetryMenu(false);
                          onRegenerate(message.id, m.id);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border-2 border-transparent px-2.5 py-1.5 text-left text-xs font-semibold text-[#111111] hover:border-[#111111] hover:bg-[#FFE566]"
                      >
                        <span className="truncate">{meta.name}</span>
                        <span className="nl-nb-mono shrink-0 text-[10px] text-[#4A4A46]">
                          {meta.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {message.content.trim().length > 0 && (
              <button
                type="button"
                disabled={isTtsLoading}
                onClick={() => onToggleReadAloud(message)}
                className={`nl-nb-btn-sm h-8 px-2.5 text-[11px] ${isSpeaking ? 'is-active-coral' : ''}`}
                title="Read response aloud"
              >
                {isTtsLoading ? (
                  <CircleNotch weight="bold" className="h-3.5 w-3.5 animate-spin text-[#111111]" aria-hidden="true" />
                ) : isSpeaking ? (
                  <Stop weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                ) : (
                  <SpeakerHigh weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                )}
                <span>{isSpeaking ? 'Stop Audio' : 'Speak'}</span>
              </button>
            )}

            {message.content.trim().length > 0 && onSaveToMemory && (
              <button
                type="button"
                onClick={() => handleSaveMemoryClick(message.content)}
                className={`nl-nb-btn-sm h-8 px-2.5 text-[11px] ${savedToMemory ? 'is-active-mint' : ''}`}
                title="Save to memory"
              >
                {savedToMemory ? (
                  <Check weight="bold" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                ) : (
                  <BookmarkSimple weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                )}
                <span>{savedToMemory ? 'Saved' : 'Save Memory'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
