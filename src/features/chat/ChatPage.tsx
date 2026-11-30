/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatPage — NL `Chat` Multi-Model AI Studio (`/NL/chat`)
 * - Pure Black & White Noir ChatGPT-grade experience
 * - 100% browser-local IndexedDB + localStorage history (zero server persistence)
 * - Live SSE token streaming, collapsible reasoning, Markdown + copyable code
 * - Multimodal Vision/OCR, Read Aloud (`POST /studio/tts`), and in-chat Image Generation + Multi-Turn Editing
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Code2,
  Feather,
  ImagePlus,
  MessageSquarePlus,
  PanelLeft,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useAppContext } from '../../context/AppContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { convertImageBlobFormat } from '../aiImages/aiImagesClient';
import { setPendingBgReHandoff } from '../sub/subHandoffStore';
import { sanitizeStem } from '../sub/subtitleExporters';
import { synthesizeStudioTts } from '../txtToAudio/ttsClient';
import {
  dataUrlToFile,
  detectImageIntent,
  orchestrateInChatImage,
  readAttachmentFile,
  streamStudioChat,
} from './chatClient';
import {
  clearAllConversations,
  deleteConversation,
  deriveConversationTitle,
  exportConversationToMarkdown,
  loadActiveConversationId,
  loadAllConversations,
  loadDefaultChatModel,
  saveActiveConversationId,
  saveConversation,
  saveDefaultChatModel,
} from './chatStorage';
import {
  CHAT_STARTER_CARDS,
  type ChatAttachment,
  type ChatConversation,
  type ChatGeneratedImage,
  type ChatImageAspectOption,
  type ChatImageTierOption,
  type ChatMessage,
  type ChatModelId,
  type ChatStarterCard,
} from './chatTypes';
import { ChatComposer } from './components/ChatComposer';
import { ChatMessageBubble } from './components/ChatMessageBubble';
import { ChatSidebar } from './components/ChatSidebar';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { ModelPickerDropdown } from './components/ModelPickerDropdown';

export interface ChatPageProps {
  onClose: () => void;
}

function createEmptyConversation(modelId: ChatModelId): ChatConversation {
  const now = Date.now();
  return {
    id: `conv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: 'محادثة جديدة',
    createdAt: now,
    updatedAt: now,
    modelId,
    systemPrompt: '',
    messages: [],
  };
}

function StarterIcon({ iconKey }: { iconKey: ChatStarterCard['iconKey'] }) {
  if (iconKey === 'feather') return <Feather className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'code') return <Code2 className="h-4 w-4 text-white" aria-hidden="true" />;
  if (iconKey === 'image') return <ImagePlus className="h-4 w-4 text-white" aria-hidden="true" />;
  return <ScanText className="h-4 w-4 text-white" aria-hidden="true" />;
}

export function ChatPage({ onClose }: ChatPageProps) {
  const { openBgRe } = useAppContext();

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<ChatModelId>(() => loadDefaultChatModel());
  const [systemPromptDraft, setSystemPromptDraft] = useState('');
  const [composerValue, setComposerValue] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [imageModeEnabled, setImageModeEnabled] = useState(false);
  const [aspectId, setAspectId] = useState<ChatImageAspectOption['id']>('1:1');
  const [imageTierId, setImageTierId] = useState<ChatImageTierOption['id']>('nextgen_ultra');
  const [editingTargetImage, setEditingTargetImage] = useState<ChatGeneratedImage | null>(null);

  const [sidebarDesktopOpen, setSidebarDesktopOpen] = useState(true);
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<ChatGeneratedImage | null>(null);

  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [ttsLoadingMsgId, setTtsLoadingMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => Boolean(lightboxImage || sidebarMobileOpen),
  });

  useEffect(() => {
    syncCleanUrl({ page: 'chat' }, 'replace');
    introAudioController.fadeOut(500);
    audioManager.suppressBg('chat_mode');
    return () => {
      audioManager.releaseBg('chat_mode');
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    void loadAllConversations().then((loaded) => {
      if (!active) return;
      setConversations(loaded);
      const savedActive = loadActiveConversationId();
      if (savedActive && loaded.some((c) => c.id === savedActive)) {
        const found = loaded.find((c) => c.id === savedActive)!;
        setActiveId(found.id);
        setSelectedModel(found.modelId);
        setSystemPromptDraft(found.systemPrompt || '');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversation?.messages.length, isStreaming]);

  const upsertConversation = useCallback((conv: ChatConversation) => {
    setConversations((prev) => {
      const rest = prev.filter((c) => c.id !== conv.id);
      return [conv, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
    });
    void saveConversation(conv);
  }, []);

  const handleNewChat = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveId(null);
    saveActiveConversationId(null);
    setSystemPromptDraft('');
    setAttachments([]);
    setEditingTargetImage(null);
    setStatusError(null);
  }, []);

  const handleSelectConversation = useCallback(
    (id: string) => {
      const target = conversations.find((c) => c.id === id);
      if (!target) return;
      abortRef.current?.abort();
      setIsStreaming(false);
      setActiveId(target.id);
      saveActiveConversationId(target.id);
      setSelectedModel(target.modelId);
      setSystemPromptDraft(target.systemPrompt || '');
      setEditingTargetImage(null);
      setStatusError(null);
    },
    [conversations],
  );

  const handleModelChange = useCallback(
    (modelId: ChatModelId) => {
      setSelectedModel(modelId);
      saveDefaultChatModel(modelId);
      if (activeConversation) {
        upsertConversation({ ...activeConversation, modelId, updatedAt: Date.now() });
      }
    },
    [activeConversation, upsertConversation],
  );

  const handleSystemPromptChange = useCallback(
    (next: string) => {
      setSystemPromptDraft(next);
      if (activeConversation) {
        upsertConversation({ ...activeConversation, systemPrompt: next, updatedAt: Date.now() });
      }
    },
    [activeConversation, upsertConversation],
  );

  const handleAddFiles = useCallback(async (fileList: FileList | File[]) => {
    setStatusError(null);
    const items = Array.from(fileList).slice(0, 4);
    for (const file of items) {
      try {
        const parsed = await readAttachmentFile(file);
        setAttachments((prev) => [...prev, parsed].slice(0, 4));
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'تعذر قراءة الملف المرفق.');
      }
    }
  }, []);

  const runAssistantTurn = useCallback(
    async (
      baseConv: ChatConversation,
      historyMessages: ChatMessage[],
      userPromptText: string,
      userAttachments: ChatAttachment[],
      overrideModelId?: ChatModelId,
      forceEditTarget?: ChatGeneratedImage | null,
    ) => {
      const assistantId = `msg_asst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const modelToUse = overrideModelId || baseConv.modelId || selectedModel;

      const placeholderAssistant: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        reasoning: '',
        modelUsed: modelToUse === 'auto' ? undefined : modelToUse,
        createdAt: Date.now(),
        isStreaming: true,
      };

      const workingConv: ChatConversation = {
        ...baseConv,
        updatedAt: Date.now(),
        messages: [...historyMessages, placeholderAssistant],
      };
      upsertConversation(workingConv);

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setStatusError(null);

      // Find latest generated or attached image in thread for conversational edits
      let latestGeneratedImage: ChatGeneratedImage | undefined;
      for (let i = historyMessages.length - 1; i >= 0; i--) {
        const imgs = historyMessages[i].generatedImages;
        if (imgs && imgs.length > 0) {
          latestGeneratedImage = imgs[imgs.length - 1];
          break;
        }
      }
      const attachedImage = userAttachments.find((a) => a.kind === 'image' && a.dataUrl);

      const intent = detectImageIntent(userPromptText, {
        imageModeEnabled,
        editingTargetImage: forceEditTarget ?? editingTargetImage,
        hasPriorGeneratedImage: Boolean(latestGeneratedImage),
        hasAttachedImage: Boolean(attachedImage),
      });

      const patchAssistant = (patch: Partial<ChatMessage>) => {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== workingConv.id) return c;
            const nextMsgs = c.messages.map((m) => (m.id === assistantId ? { ...m, ...patch } : m));
            const nextConv = { ...c, updatedAt: Date.now(), messages: nextMsgs };
            if (!patch.isStreaming) void saveConversation(nextConv);
            return nextConv;
          }),
        );
      };

      try {
        if (intent.shouldGenerateImage) {
          const refTarget = forceEditTarget ?? editingTargetImage ?? (intent.isEdit ? latestGeneratedImage : undefined);
          const sourceDataUrl = refTarget?.dataUrl || (intent.isEdit ? attachedImage?.dataUrl : undefined);

          patchAssistant({
            content: sourceDataUrl ? 'جاري تعديل الصورة بدقة استوديو...' : 'جاري تصميم وتوليد الصورة...',
            isStreaming: true,
          });

          const generated = await orchestrateInChatImage({
            prompt: userPromptText || 'صورة فنية متقنة',
            aspectId,
            tierId: imageTierId,
            sourceImageDataUrl: sourceDataUrl,
            previousPrompt: refTarget?.enhancedPrompt || refTarget?.prompt,
            signal: controller.signal,
          });

          setEditingTargetImage(null);
          patchAssistant({
            content: generated.isEdit
              ? 'تم تطبيق التعديلات على الصورة بنجاح. يمكنك طلب تعديل إضافي مباشرة.'
              : 'تم إنشاء الصورة بنجاح. يمكنك النقر عليها للتكبير أو طلب تعديلها في الرسالة التالية.',
            generatedImages: [generated],
            modelUsed: generated.tierId,
            isStreaming: false,
          });
        } else {
          const result = await streamStudioChat({
            messages: historyMessages,
            model: modelToUse,
            systemPrompt: workingConv.systemPrompt,
            signal: controller.signal,
            callbacks: {
              onModelResolved: (resolved) => patchAssistant({ modelUsed: resolved }),
              onToken: (content, reasoning) => patchAssistant({ content, reasoning }),
            },
          });

          patchAssistant({
            content: result.content || 'لم يصل رد نصي من النموذج، يرجى إعادة المحاولة.',
            reasoning: result.reasoning,
            modelUsed: result.modelUsed,
            isStreaming: false,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) {
          patchAssistant({ isStreaming: false });
        } else {
          const errMsg = err instanceof Error ? err.message : 'تعذر إكمال الطلب حالياً.';
          patchAssistant({ error: errMsg, isStreaming: false });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [aspectId, editingTargetImage, imageModeEnabled, imageTierId, selectedModel, upsertConversation],
  );

  const sendMessage = useCallback(
    async (overrideText?: string, overrideModel?: ChatModelId) => {
      if (isStreaming) return;
      const text = (overrideText ?? composerValue).trim();
      if (!text && attachments.length === 0) return;

      const modelToUse = overrideModel ?? selectedModel;
      const baseConv: ChatConversation = activeConversation
        ? { ...activeConversation, modelId: modelToUse, systemPrompt: systemPromptDraft }
        : createEmptyConversation(modelToUse);

      if (!activeConversation) {
        baseConv.systemPrompt = systemPromptDraft;
        baseConv.title = deriveConversationTitle(text || attachments[0]?.name || 'محادثة جديدة');
      } else if (baseConv.messages.length === 0) {
        baseConv.title = deriveConversationTitle(text || attachments[0]?.name || 'محادثة جديدة');
      }

      const currentAttachments = [...attachments];
      const userMessage: ChatMessage = {
        id: `msg_usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: text,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        createdAt: Date.now(),
      };

      const nextMessages = [...baseConv.messages, userMessage];
      setActiveId(baseConv.id);
      saveActiveConversationId(baseConv.id);
      if (overrideText === undefined) setComposerValue('');
      setAttachments([]);

      await runAssistantTurn(baseConv, nextMessages, text, currentAttachments, modelToUse);
    },
    [
      activeConversation,
      attachments,
      composerValue,
      isStreaming,
      runAssistantTurn,
      selectedModel,
      systemPromptDraft,
    ],
  );

  const handleEditUserMessage = useCallback(
    async (messageId: string, nextContent: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const targetMsg = activeConversation.messages[idx];
      const updatedUser: ChatMessage = { ...targetMsg, content: nextContent };
      const truncatedHistory = [...activeConversation.messages.slice(0, idx), updatedUser];
      await runAssistantTurn(
        activeConversation,
        truncatedHistory,
        nextContent,
        targetMsg.attachments ?? [],
      );
    },
    [activeConversation, isStreaming, runAssistantTurn],
  );

  const handleRegenerate = useCallback(
    async (assistantMessageId: string, overrideModelId?: ChatModelId) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx <= 0) return;
      const historyUpToUser = activeConversation.messages.slice(0, idx);
      const lastUser = [...historyUpToUser].reverse().find((m) => m.role === 'user');
      if (!lastUser) return;
      await runAssistantTurn(
        activeConversation,
        historyUpToUser,
        lastUser.content,
        lastUser.attachments ?? [],
        overrideModelId,
      );
    },
    [activeConversation, isStreaming, runAssistantTurn],
  );

  const handleToggleReadAloud = useCallback(
    async (message: ChatMessage) => {
      if (speakingMsgId === message.id && audioRef.current) {
        audioRef.current.pause();
        setSpeakingMsgId(null);
        return;
      }

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }

      const plainScript = message.content
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[#*_`>|]/g, ' ')
        .trim()
        .slice(0, 1800);

      if (!plainScript) return;
      setTtsLoadingMsgId(message.id);
      try {
        const res = await synthesizeStudioTts({
          mode: 'single',
          model: 'gemini-3.8-flash-tts',
          voice: 'Charon',
          stylePrompt: 'Clear, natural, calm studio narrator reading aloud cleanly.',
          script: plainScript,
          autoInsertTags: false,
          speakers: [],
          turns: [],
        });
        const url = URL.createObjectURL(res.wavBlob);
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setSpeakingMsgId(null);
        audio.onerror = () => setSpeakingMsgId(null);
        setSpeakingMsgId(message.id);
        await audio.play();
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'تعذر تشغيل القراءة الصوتية.');
        setSpeakingMsgId(null);
      } finally {
        setTtsLoadingMsgId(null);
      }
    },
    [speakingMsgId],
  );

  const handleDownloadImage = useCallback(
    async (img: ChatGeneratedImage, format: 'image/png' | 'image/webp') => {
      const rawFile = dataUrlToFile(img.dataUrl, 'nl-chat-image.png');
      const converted = await convertImageBlobFormat(rawFile, format);
      const ext = format === 'image/webp' ? 'webp' : 'png';
      const stem = sanitizeStem(img.prompt.slice(0, 32)) || 'nl-chat-image';
      const url = URL.createObjectURL(converted);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stem}-${img.seed}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [],
  );

  const handleSendToBgRe = useCallback(
    (img: ChatGeneratedImage) => {
      const file = dataUrlToFile(img.dataUrl, `nl-chat-${img.seed}.png`);
      setPendingBgReHandoff({ file });
      openBgRe();
    },
    [openBgRe],
  );

  const handleStarterClick = useCallback(
    (card: ChatStarterCard) => {
      if (card.enableImageMode) setImageModeEnabled(true);
      if (card.suggestedModel) handleModelChange(card.suggestedModel);
      if (card.id === 'vision-ocr') {
        setComposerValue(card.prompt);
        return;
      }
      void sendMessage(card.prompt, card.suggestedModel ?? selectedModel);
    },
    [handleModelChange, selectedModel, sendMessage],
  );

  const handleExportConversation = useCallback((conv: ChatConversation) => {
    const md = exportConversationToMarkdown(conv);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeStem(conv.title) || 'nl-chat'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  return (
    <div className="fixed inset-0 flex h-full w-full overflow-hidden bg-[#000000] text-zinc-100">
      <ChatSidebar
        conversations={conversations}
        activeId={activeId}
        isOpenDesktop={sidebarDesktopOpen}
        isOpenMobile={sidebarMobileOpen}
        onCloseMobile={() => setSidebarMobileOpen(false)}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={(id, title) => {
          const target = conversations.find((c) => c.id === id);
          if (target) upsertConversation({ ...target, title });
        }}
        onDeleteConversation={(id) => {
          void deleteConversation(id);
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeId === id) handleNewChat();
        }}
        onExportConversation={handleExportConversation}
        onClearAllConversations={() => {
          void clearAllConversations();
          setConversations([]);
          handleNewChat();
        }}
      />

      {/* Main Chat Column */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#0a0a0c]">
        {/* Minimal ChatGPT-style Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#000000]/80 px-3 backdrop-blur-md sm:px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) setSidebarMobileOpen((p) => !p);
                else setSidebarDesktopOpen((p) => !p);
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#111113] text-zinc-300 hover:border-white/25 hover:text-white"
              aria-label="تبديل قائمة المحادثات"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <ModelPickerDropdown
              value={selectedModel}
              onChange={handleModelChange}
              disabled={isStreaming}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#111113] px-3 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white"
            >
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">جديد</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#111113] px-3 text-xs font-medium text-zinc-200 hover:border-white/25 hover:text-white"
              aria-label="رجوع"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </header>

        {/* Scrollable Message Feed or Empty Welcome State */}
        <main className="flex-1 overflow-y-auto px-3 py-6 sm:px-6">
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center py-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#111113] shadow-xl">
                <Sparkles className="h-6 w-6 text-white" aria-hidden="true" />
              </div>
              <h1 className="text-center text-2xl font-bold tracking-tight text-white sm:text-3xl">
                NL Chat
              </h1>
              <p className="mt-2 max-w-md text-center text-sm text-zinc-400">
                محادثة ذكية فورية بنماذج متعددة، تحليل الصور واستخراج النصوص، وإنشاء وتعديل الصور داخل السياق.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {CHAT_STARTER_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleStarterClick(card)}
                    className="group flex flex-col items-start gap-2 rounded-2xl border border-white/10 bg-[#111113] p-4 text-start transition-all hover:border-white/30 hover:bg-[#16161a]"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-black">
                      <StarterIcon iconKey={card.iconKey} />
                    </div>
                    <div className="text-sm font-semibold text-white">{card.titleAr}</div>
                    <p className="text-xs leading-relaxed text-zinc-400">{card.descriptionAr}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 pb-4">
              {activeConversation.messages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  isBusy={isStreaming}
                  isSpeaking={speakingMsgId === msg.id}
                  isTtsLoading={ttsLoadingMsgId === msg.id}
                  onEditUserMessage={(id, txt) => void handleEditUserMessage(id, txt)}
                  onRegenerate={(id, modelOverride) => void handleRegenerate(id, modelOverride)}
                  onToggleReadAloud={(m) => void handleToggleReadAloud(m)}
                  onOpenLightbox={(img) => setLightboxImage(img)}
                  onDownloadImage={(img, fmt) => void handleDownloadImage(img, fmt)}
                  onEditGeneratedImage={(img) => {
                    setEditingTargetImage(img);
                    setImageModeEnabled(true);
                  }}
                  onSendToBgRe={handleSendToBgRe}
                />
              ))}
              <div ref={feedEndRef} />
            </div>
          )}
        </main>

        {statusError && (
          <div className="mx-auto mb-1 max-w-3xl px-4">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#111113] px-3.5 py-2 text-xs text-zinc-200">
              <span>{statusError}</span>
              <button
                type="button"
                onClick={() => setStatusError(null)}
                className="text-zinc-400 hover:text-white"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}

        <ChatComposer
          value={composerValue}
          onChange={setComposerValue}
          attachments={attachments}
          onAddFiles={(files) => void handleAddFiles(files)}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          imageModeEnabled={imageModeEnabled}
          onToggleImageMode={() => setImageModeEnabled((p) => !p)}
          aspectId={aspectId}
          onChangeAspect={setAspectId}
          imageTierId={imageTierId}
          onChangeImageTier={setImageTierId}
          editingTargetImage={editingTargetImage}
          onClearEditingTarget={() => setEditingTargetImage(null)}
          systemPrompt={systemPromptDraft}
          onChangeSystemPrompt={handleSystemPromptChange}
          isStreaming={isStreaming}
          onSubmit={() => void sendMessage()}
          onStop={() => abortRef.current?.abort()}
        />
      </div>

      <ImageLightboxModal
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
        onDownload={(img, fmt) => void handleDownloadImage(img, fmt)}
        onEditInNextTurn={(img) => {
          setEditingTargetImage(img);
          setImageModeEnabled(true);
        }}
        onSendToBgRe={handleSendToBgRe}
      />
    </div>
  );
}

export default ChatPage;
