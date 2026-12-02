/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatMessageBubble — Pure Noir User & Assistant message cards with:
 * - User message Copy + Edit & Resend branching
 * - Assistant collapsible reasoning (`تفكير النموذج`)
 * - Pure React Markdown & code rendering
 * - In-chat generated image cards (Lightbox, PNG/WebP Download, Edit Next Turn, BG RE)
 * - Read Aloud (TTS), Copy, Regenerate, and Retry with Another Model
 */

import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  CHAT_MODELS,
  getChatModelLabel,
  type ChatGeneratedImage,
  type ChatMessage,
  type ChatModelId,
} from '../chatTypes';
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
      <div className="group flex flex-col items-end gap-1.5">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {message.attachments.map((att) =>
              att.kind === 'image' && att.dataUrl ? (
                <img
                  key={att.id}
                  src={att.dataUrl}
                  alt={att.name}
                  className="h-28 w-28 rounded-2xl border border-white/15 object-cover shadow-lg"
                />
              ) : (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#111113] px-3 py-1.5 text-xs text-zinc-200"
                >
                  <FileText className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span className="max-w-[180px] truncate font-mono">{att.name}</span>
                </div>
              ),
            )}
          </div>
        )}

        {isEditing ? (
          <div className="w-full max-w-xl rounded-2xl border border-white/20 bg-[#111113] p-3 shadow-xl">
            <textarea
              dir="auto"
              rows={3}
              value={draftEdit}
              onChange={(e) => setDraftEdit(e.target.value)}
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-white outline-none"
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraftEdit(message.content);
                }}
                className="rounded-lg border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:text-white"
              >
                إلغاء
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
                className="rounded-lg bg-white px-3.5 py-1 text-xs font-semibold text-black disabled:opacity-50"
              >
                حفظ وإعادة الإرسال
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-[85%] rounded-3xl border border-white/10 bg-[#18181b] px-4 py-2.5 text-[15px] leading-relaxed text-white shadow-md">
            <p dir="auto" className="whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>
        )}

        {!isEditing && (
          <div className="flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
            <button
              type="button"
              onClick={() => void handleCopyText(message.content)}
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
              aria-label="نسخ الرسالة"
              title="نسخ"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-white" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setDraftEdit(message.content);
                setIsEditing(true);
              }}
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-40"
              aria-label="تعديل وإعادة الإرسال"
              title="تعديل وإعادة الإرسال"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            {onSaveToMemory && message.content.trim().length > 0 && (
              <button
                type="button"
                onClick={() => handleSaveMemoryClick(message.content)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                aria-label="حفظ في الذاكرة"
                title="حفظ في الذاكرة"
              >
                {savedToMemory ? (
                  <Check className="h-3.5 w-3.5 text-white" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#111113] text-white">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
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
                  className={`rounded-xl border transition-colors backdrop-blur-md ${
                    isWinner
                      ? 'border-white/30 bg-white/[0.06]'
                      : 'border-white/10 bg-[#0d0d10]/85'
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
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Brain className="h-3.5 w-3.5 shrink-0 text-zinc-300" aria-hidden="true" />
                      <span className="truncate">{`مسار التفكير ${thought.slotIndex + 1}`}</span>
                      {isWinner && (
                        <span className="rounded-md border border-white/25 bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          المسار المعتمد
                        </span>
                      )}
                      {isAdminUser && thought.provider && (
                        <span className="rounded-md border border-white/15 bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                          {thought.provider}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isExpanded && (
                    <div
                      dir="auto"
                      className="max-h-56 overflow-y-auto border-t border-white/10 px-3.5 py-2 text-xs leading-relaxed text-zinc-400 whitespace-pre-wrap"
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
            <div className="rounded-xl border border-white/10 bg-[#0d0d10]">
              <button
                type="button"
                onClick={() => setShowReasoning((prev) => !prev)}
                className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Brain className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
                  <span>تفكير النموذج</span>
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showReasoning ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {showReasoning && (
                <div
                  dir="auto"
                  className="border-t border-white/10 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-400 whitespace-pre-wrap"
                >
                  {message.reasoning}
                </div>
              )}
            </div>
          )
        )}

        {message.isStreaming && !message.content.trim() && !message.generatedImages?.length && (
          <div className="inline-flex items-center gap-2 py-2 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
            <span>جاري التفكير والكتابة...</span>
          </div>
        )}

        {message.content.trim().length > 0 && <MarkdownRenderer content={message.content} />}

        {message.generatedImages && message.generatedImages.length > 0 && (
          <div className="grid grid-cols-1 gap-3 pt-1">
            {message.generatedImages.map((img) => (
              <div
                key={img.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d10] shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => onOpenLightbox(img)}
                  className="group/img relative block w-full overflow-hidden bg-black text-start"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.prompt}
                    className="max-h-[460px] w-full object-contain transition-transform duration-300 group-hover/img:scale-[1.01]"
                  />
                  <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/80 px-2.5 py-1 text-[11px] text-white opacity-90 backdrop-blur-sm">
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>تكبير</span>
                  </span>
                </button>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#111113] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] text-zinc-400">
                      {img.width}×{img.height} · Seed {img.seed}
                      {img.isEdit ? ' · نسخة معدّلة' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDownloadImage(img, 'image/png')}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2.5 py-1 text-[11px] font-medium text-white hover:border-white/40"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadImage(img, 'image/webp')}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/30 hover:text-white"
                    >
                      <span>WebP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditGeneratedImage(img)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:opacity-90"
                    >
                      <Wand2 className="h-3 w-3" aria-hidden="true" />
                      <span>تعديل هذه الصورة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToBgRe(img)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/30 hover:text-white"
                    >
                      <Scissors className="h-3 w-3" aria-hidden="true" />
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
            className="rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs text-zinc-200"
          >
            {message.error}
          </div>
        )}

        {!message.isStreaming && (
          <div className="relative flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-zinc-500">
            {message.content.trim().length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyText(message.content)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.06] hover:text-zinc-200"
                title="نسخ الرد"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-white" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => onRegenerate(message.id)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-40"
              title="إعادة التوليد"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إعادة التوليد</span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowRetryMenu((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>بنموذج آخر</span>
              </button>
              {showRetryMenu && (
                <div className="absolute bottom-full start-0 z-30 mb-1.5 w-60 rounded-xl border border-white/15 bg-[#111113] p-1.5 shadow-2xl">
                  {CHAT_MODELS.filter((m) => m.id !== 'auto').map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setShowRetryMenu(false);
                        onRegenerate(message.id, m.id);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs text-zinc-200 hover:bg-white/10 hover:text-white"
                    >
                      <span className="truncate">{m.name}</span>
                      <span className="text-[10px] text-zinc-500">{m.badgeText}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {message.content.trim().length > 0 && (
              <button
                type="button"
                disabled={isTtsLoading}
                onClick={() => onToggleReadAloud(message)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-50"
                title="قراءة الرد صوتياً"
              >
                {isTtsLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-white" aria-hidden="true" />
                ) : isSpeaking ? (
                  <Square className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isSpeaking ? 'إيقاف القراءة' : 'قراءة صوتية'}</span>
              </button>
            )}

            {message.content.trim().length > 0 && onSaveToMemory && (
              <button
                type="button"
                onClick={() => handleSaveMemoryClick(message.content)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.06] hover:text-zinc-200"
                title="حفظ في الذاكرة"
              >
                {savedToMemory ? (
                  <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{savedToMemory ? 'تم الحفظ بالذاكرة' : 'حفظ في الذاكرة'}</span>
              </button>
            )}

            {message.modelUsed && (
              <span className="ms-auto inline-flex items-center gap-1.5 px-1 text-[11px] text-zinc-500">
                <span>{getChatModelLabel(message.modelUsed)}</span>
                {isAdminUser && message.winningProvider && (
                  <span className="rounded border border-white/10 bg-black/50 px-1 py-0.5 font-mono text-[10px] text-zinc-400">
                    {message.winningProvider}
                  </span>
                )}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
