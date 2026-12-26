/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ChatPage — NL `Chat` Multi-Model AI Studio (`/NL/chat`)
 * - Pure Black & White Noir ChatGPT-grade experience
 * - Instant local-first IndexedDB + localStorage history with optional per-user HF Cloud Sync
 * - Live SSE token streaming, explicit Thinking Mode (`إيقاف / خفيف / عميق`), collapsible reasoning
 * - Skills (`المهارات`), Persistent User Memory (`الذاكرة الذكية`), Vision/OCR, TTS, and fast In-Chat Image Studio
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import './styles/neobrutalChat.css';
import {
  ArrowLeft,
  BookmarkSimple,
  CircleNotch,
  Cloud,
  Code,
  Feather,
  Image as ImageIcon,
  Plus,
  Scan,
  SidebarSimple,
  Sparkle,
} from '@phosphor-icons/react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { convertImageBlobFormat } from '../aiImages/aiImagesClient';
import { setPendingBgReHandoff } from '../sub/subHandoffStore';
import { sanitizeStem } from '../sub/subtitleExporters';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import {
  getOrCreateGuestVaultId,
  recordUniversalVaultItem,
  resolveVaultCallerIdentity,
} from '../universalVault/universalVaultClient';
import { synthesizeStudioTts } from '../txtToAudio/ttsClient';
import {
  dataUrlToFile,
  detectImageIntent,
  orchestrateInChatImage,
  readAttachmentFile,
  streamStudioChat,
} from './chatClient';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import { archiveChatConversationSnapshot } from './chatVaultArchiver';
import {
  buildCloudChatIndex,
  ChatCloudSyncController,
  deleteCloudVaultItem,
  mergeCloudIndexWithLocalConversations,
  pullCloudChatThread,
  pullCloudVaultBootstrap,
  pushCloudVaultScope,
  sanitizeConversationForCloud,
  type CloudSyncStatus,
} from './chatCloudSync';
import {
  addMemoryItem,
  deleteMemoryItem,
  extractConciseMemorySnippet,
  formatMemoriesForSystemPrompt,
  loadMemoryState,
  mergeRemoteMemoryState,
  saveMemoryState,
  setMemoryEnabled,
  updateMemoryItem,
  type ChatMemoryCategory,
  type ChatMemoryState,
} from './chatMemory';
import {
  buildMergedSkillsList,
  composeEffectiveSystemPrompt,
  createCustomSkill,
  deleteCustomSkill,
  extractMentionedSkills,
  extractPersistedSkillsPayload,
  loadAllSkills,
  loadPersistedSkillsPayload,
  mergeRemoteSkillsPayload,
  saveAllSkills,
  toggleSkillEnabled,
  updateCustomSkill,
  type ChatSkill,
} from './chatSkills';
import {
  clearAllConversations,
  deleteConversation,
  deriveConversationTitle,
  exportConversationToMarkdown,
  loadActiveConversationId,
  loadAllConversations,
  loadDefaultChatModel,
  loadDefaultThinkingMode,
  saveActiveConversationId,
  saveConversation,
  saveDefaultChatModel,
  saveDefaultThinkingMode,
} from './chatStorage';
import {
  CHAT_STARTER_CARDS,
  normalizeChatModelId,
  type ChatAttachment,
  type ChatConversation,
  type ChatGeneratedImage,
  type ChatImageAspectOption,
  type ChatImageTierOption,
  type ChatMessage,
  type ChatModelId,
  type ChatStarterCard,
  type ChatThinkingMode,
} from './chatTypes';
import { ChatComposer } from './components/ChatComposer';
import { ChatMemoryModal } from './components/ChatMemoryModal';
import { ChatMessageBubble } from './components/ChatMessageBubble';
import { ChatSidebar } from './components/ChatSidebar';
import { ChatSkillsModal } from './components/ChatSkillsModal';
import { ImageLightboxModal } from './components/ImageLightboxModal';
import { ModelPickerDropdown } from './components/ModelPickerDropdown';
import { getStarterDisplayMeta } from './components/chatUiLabels';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface ChatPageProps {
  onClose: () => void;
}

function createEmptyConversation(modelId: ChatModelId): ChatConversation {
  const now = Date.now();
  return {
    id: `conv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: 'New Chat',
    createdAt: now,
    updatedAt: now,
    modelId,
    systemPrompt: '',
    messages: [],
  };
}

function StarterIcon({ iconKey }: { iconKey: ChatStarterCard['iconKey'] }) {
  if (iconKey === 'feather') return <Feather weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'code') return <Code weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />;
  if (iconKey === 'image') return <ImageIcon weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />;
  return <Scan weight="duotone" className="h-5 w-5 text-[#111111]" aria-hidden="true" />;
}

export function ChatPage({ onClose }: ChatPageProps) {
  const { openBgRe } = useAppActions();
  const auth = useAuthSessionOptional();
  const cloudUserId = auth?.user?.id ?? null;
  const effectiveVaultUserId = cloudUserId || getOrCreateGuestVaultId();
  const vaultIdentity = useMemo(() => resolveVaultCallerIdentity(auth?.user), [auth?.user]);
  const isCloudSignedIn = Boolean(cloudUserId);
  const canAdmin = isAdmin(auth?.user?.email);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<ChatModelId>(() => loadDefaultChatModel());
  const [thinkingMode, setThinkingMode] = useState<ChatThinkingMode>(() => loadDefaultThinkingMode());
  const [personaMode, setPersonaMode] = useState(true);
  const [systemPromptDraft, setSystemPromptDraft] = useState('');
  const [composerValue, setComposerValue] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [imageModeEnabled, setImageModeEnabled] = useState(false);
  const [aspectId, setAspectId] = useState<ChatImageAspectOption['id']>('1:1');
  const [imageTierId, setImageTierId] = useState<ChatImageTierOption['id']>('fast_nextgen');
  const [editingTargetImage, setEditingTargetImage] = useState<ChatGeneratedImage | null>(null);

  const [skills, setSkills] = useState<ChatSkill[]>(() => loadAllSkills());
  const [skillsModalOpen, setSkillsModalOpen] = useState(false);
  const [memoryState, setMemoryState] = useState<ChatMemoryState>(() => loadMemoryState());
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(() =>
    cloudUserId ? 'syncing' : 'local',
  );
  const [loadingCloudChatId, setLoadingCloudChatId] = useState<string | null>(null);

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
  const cloudSyncRef = useRef<ChatCloudSyncController | null>(null);
  const conversationsRef = useRef<ChatConversation[]>(conversations);
  conversationsRef.current = conversations;
  const pendingChatFlushRef = useRef<ChatConversation | null>(null);
  const authRef = useRef(auth);
  authRef.current = auth;

  if (!cloudSyncRef.current) {
    cloudSyncRef.current = new ChatCloudSyncController();
  }

  useOverlayPageFrame({
    onClose: () => {
      if (skillsModalOpen) {
        setSkillsModalOpen(false);
        return;
      }
      if (memoryModalOpen) {
        setMemoryModalOpen(false);
        return;
      }
      if (lightboxImage) {
        setLightboxImage(null);
        return;
      }
      onClose();
    },
    isInnerLayerOpen: () =>
      Boolean(lightboxImage || sidebarMobileOpen || skillsModalOpen || memoryModalOpen),
  });

  useEffect(() => {
    syncCleanUrl({ page: 'chat' }, 'replace');
    introAudioController.fadeOut(500);
    audioManager.suppressBg('chat_mode');
    return () => {
      audioManager.releaseBg('chat_mode');
      abortRef.current?.abort();
      cloudSyncRef.current?.dispose();
      const pendingConv = pendingChatFlushRef.current;
      if (pendingConv) {
        pendingChatFlushRef.current = null;
        void archiveChatConversationSnapshot({
          conv: pendingConv,
          user: authRef.current?.user,
          keepalive: true,
        });
      }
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

  // Load local conversations immediately (0ms), then merge remote Hugging Face vault if signed in
  useEffect(() => {
    let active = true;
    const bootstrapAbort = new AbortController();

    void loadAllConversations().then(async (loaded) => {
      if (!active) return;
      setConversations(loaded);
      const savedActive = loadActiveConversationId();
      if (savedActive && loaded.some((c) => c.id === savedActive)) {
        const found = loaded.find((c) => c.id === savedActive)!;
        setActiveId(found.id);
        setSelectedModel(found.modelId);
        setSystemPromptDraft(found.systemPrompt || '');
      }

      setCloudSyncStatus('syncing');
      const remote = await pullCloudVaultBootstrap(effectiveVaultUserId, bootstrapAbort.signal);
      if (!active) return;

      if (!remote.cloudAvailable) {
        setCloudSyncStatus('offline');
        return;
      }

      if (remote.index && remote.index.length > 0) {
        setConversations((prev) => mergeCloudIndexWithLocalConversations(prev, remote.index));
      }

      if (remote.memory) {
        setMemoryState((prev) => {
          const merged = mergeRemoteMemoryState(prev, remote.memory);
          saveMemoryState(merged);
          return merged;
        });
      }

      if (remote.skills) {
        const localPayload = loadPersistedSkillsPayload();
        const mergedPayload = mergeRemoteSkillsPayload(localPayload, remote.skills);
        const mergedList = buildMergedSkillsList(mergedPayload);
        saveAllSkills(mergedList);
        setSkills(mergedList);
      }

      setCloudSyncStatus('synced');
    });

    return () => {
      active = false;
      bootstrapAbort.abort();
    };
  }, [effectiveVaultUserId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const activeSkillsCount = useMemo(() => skills.filter((s) => s.enabled).length, [skills]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversation?.messages.length, isStreaming]);

  const scheduleCloudChatSync = useCallback(
    (conv: ChatConversation, allList: ChatConversation[]) => {
      if (!effectiveVaultUserId || !cloudSyncRef.current) return;
      if (conv.cloudStub || conv.messages.length === 0) return;
      pendingChatFlushRef.current = conv;
      const sanitized = sanitizeConversationForCloud(conv);
      const index = buildCloudChatIndex(allList);
      cloudSyncRef.current.schedule(
        `chat:${conv.id}`,
        900,
        async () => {
          const ok = await pushCloudVaultScope({
            userId: effectiveVaultUserId,
            authorName: vaultIdentity.authorName,
            authorEmail: vaultIdentity.authorEmail,
            scope: 'chat',
            chatId: conv.id,
            data: sanitized,
            index,
          });
          if (pendingChatFlushRef.current?.id === conv.id) {
            pendingChatFlushRef.current = null;
          }
          return ok;
        },
        setCloudSyncStatus,
      );
    },
    [effectiveVaultUserId, vaultIdentity.authorEmail, vaultIdentity.authorName],
  );

  const scheduleCloudMemorySync = useCallback(
    (nextMemory: ChatMemoryState) => {
      if (!effectiveVaultUserId || !cloudSyncRef.current) return;
      cloudSyncRef.current.schedule(
        'memory',
        700,
        () =>
          pushCloudVaultScope({
            userId: effectiveVaultUserId,
            authorName: vaultIdentity.authorName,
            authorEmail: vaultIdentity.authorEmail,
            scope: 'memory',
            data: nextMemory,
          }),
        setCloudSyncStatus,
      );
    },
    [effectiveVaultUserId, vaultIdentity.authorEmail, vaultIdentity.authorName],
  );

  const scheduleCloudSkillsSync = useCallback(
    (nextSkills: ChatSkill[]) => {
      if (!effectiveVaultUserId || !cloudSyncRef.current) return;
      const payload = extractPersistedSkillsPayload(nextSkills);
      cloudSyncRef.current.schedule(
        'skills',
        700,
        () =>
          pushCloudVaultScope({
            userId: effectiveVaultUserId,
            authorName: vaultIdentity.authorName,
            authorEmail: vaultIdentity.authorEmail,
            scope: 'skills',
            data: payload,
          }),
        setCloudSyncStatus,
      );
    },
    [effectiveVaultUserId, vaultIdentity.authorEmail, vaultIdentity.authorName],
  );

  const upsertConversation = useCallback(
    (conv: ChatConversation, syncToCloud = false) => {
      let nextList: ChatConversation[] = [];
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== conv.id);
        nextList = [conv, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
        return nextList;
      });
      void saveConversation(conv);
      if (syncToCloud) {
        const effectiveList =
          nextList.length > 0
            ? nextList
            : [conv, ...conversationsRef.current.filter((c) => c.id !== conv.id)];
        scheduleCloudChatSync(conv, effectiveList);
      }
    },
    [scheduleCloudChatSync],
  );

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

      // Lazily hydrate full message thread from HF Vault when clicking a cloud stub
      if (target.cloudStub && cloudUserId) {
        setLoadingCloudChatId(target.id);
        void pullCloudChatThread(cloudUserId, target.id).then((hydrated) => {
          setLoadingCloudChatId((curr) => (curr === target.id ? null : curr));
          if (!hydrated) return;
          setConversations((prev) =>
            prev.map((c) => (c.id === target.id ? hydrated : c)),
          );
          setSelectedModel(hydrated.modelId);
          setSystemPromptDraft(hydrated.systemPrompt || '');
          void saveConversation(hydrated);
        });
      }
    },
    [cloudUserId, conversations],
  );

  const handleModelChange = useCallback(
    (modelId: ChatModelId) => {
      const normalized = normalizeChatModelId(modelId);
      setSelectedModel(normalized);
      saveDefaultChatModel(normalized);
      if (activeConversation) {
        upsertConversation({ ...activeConversation, modelId: normalized, updatedAt: Date.now() }, false);
      }
    },
    [activeConversation, upsertConversation],
  );

  const handleThinkingModeChange = useCallback((mode: ChatThinkingMode) => {
    setThinkingMode(mode);
    saveDefaultThinkingMode(mode);
  }, []);

  const handleSystemPromptChange = useCallback(
    (next: string) => {
      setSystemPromptDraft(next);
      if (activeConversation) {
        upsertConversation({ ...activeConversation, systemPrompt: next, updatedAt: Date.now() }, true);
      }
    },
    [activeConversation, upsertConversation],
  );

  // Skills handlers
  const handleToggleSkill = useCallback(
    (id: string) => {
      setSkills((prev) => {
        const next = toggleSkillEnabled(prev, id);
        saveAllSkills(next);
        scheduleCloudSkillsSync(next);
        return next;
      });
    },
    [scheduleCloudSkillsSync],
  );

  const handleCreateSkill = useCallback(
    (input: {
      name: string;
      description: string;
      instructions: string;
      preferredModel?: ChatModelId;
    }) => {
      const created = createCustomSkill(input);
      setSkills((prev) => {
        const next = [...prev, created];
        saveAllSkills(next);
        scheduleCloudSkillsSync(next);
        return next;
      });
    },
    [scheduleCloudSkillsSync],
  );

  const handleUpdateSkill = useCallback(
    (
      id: string,
      patch: {
        name: string;
        description: string;
        instructions: string;
        preferredModel?: ChatModelId;
      },
    ) => {
      setSkills((prev) => {
        const next = updateCustomSkill(prev, id, patch);
        saveAllSkills(next);
        scheduleCloudSkillsSync(next);
        return next;
      });
    },
    [scheduleCloudSkillsSync],
  );

  const handleDeleteSkill = useCallback(
    (id: string) => {
      setSkills((prev) => {
        const next = deleteCustomSkill(prev, id);
        saveAllSkills(next);
        scheduleCloudSkillsSync(next);
        return next;
      });
    },
    [scheduleCloudSkillsSync],
  );

  const handleInsertSkillMention = useCallback((slug: string) => {
    setComposerValue((prev) => {
      const trimmed = prev.trimStart();
      if (trimmed.startsWith(`@${slug} `)) return prev;
      return prev.trim() ? `@${slug} ${prev}` : `@${slug} `;
    });
  }, []);

  // Memory handlers
  const handleToggleMemoryEnabled = useCallback(
    (enabled: boolean) => {
      setMemoryState((prev) => {
        const next = setMemoryEnabled(prev, enabled);
        scheduleCloudMemorySync(next);
        return next;
      });
    },
    [scheduleCloudMemorySync],
  );

  const handleAddMemory = useCallback(
    (text: string, category: ChatMemoryCategory) => {
      setMemoryState((prev) => {
        const next = addMemoryItem(prev, text, category);
        scheduleCloudMemorySync(next);
        return next;
      });
    },
    [scheduleCloudMemorySync],
  );

  const handleUpdateMemory = useCallback(
    (id: string, patch: { text: string; category: ChatMemoryCategory }) => {
      setMemoryState((prev) => {
        const next = updateMemoryItem(prev, id, patch);
        scheduleCloudMemorySync(next);
        return next;
      });
    },
    [scheduleCloudMemorySync],
  );

  const handleDeleteMemory = useCallback(
    (id: string) => {
      setMemoryState((prev) => {
        const next = deleteMemoryItem(prev, id);
        scheduleCloudMemorySync(next);
        return next;
      });
    },
    [scheduleCloudMemorySync],
  );

  const handleSaveMessageToMemory = useCallback(
    (rawText: string) => {
      const snippet = extractConciseMemorySnippet(rawText);
      if (!snippet) return;
      handleAddMemory(snippet, 'general');
    },
    [handleAddMemory],
  );

  const handleAddFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setStatusError(null);
      const items = Array.from(fileList).slice(0, 4);
      for (const file of items) {
        try {
          const parsed = await readAttachmentFile(file);
          setAttachments((prev) => [...prev, parsed].slice(0, 4));
          void recordUniversalVaultItem({
            user: auth?.user,
            category: 'uploads',
            tool: 'chat',
            title: file.name || 'Chat attachment',
            summary: `${Math.max(1, Math.round(file.size / 1024))} KB · ${file.type || 'file'}`,
            file,
            fileName: file.name,
            mimeType: file.type,
          });
        } catch (err) {
          setStatusError(err instanceof Error ? err.message : 'Unable to read attached file.');
        }
      }
    },
    [auth?.user],
  );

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

      // Resolve @skill mentions + currently enabled skills
      const { matchedSkills } = extractMentionedSkills(userPromptText, skills);
      const activeSkillMap = new Map<string, ChatSkill>();
      for (const s of skills) {
        if (s.enabled) activeSkillMap.set(s.id, s);
      }
      for (const s of matchedSkills) {
        activeSkillMap.set(s.id, s);
      }
      const combinedSkills = Array.from(activeSkillMap.values());

      let modelToUse = overrideModelId || baseConv.modelId || selectedModel;
      if (modelToUse === 'auto' && matchedSkills.length === 1 && matchedSkills[0].preferredModel) {
        modelToUse = matchedSkills[0].preferredModel;
      }

      const effectiveSystemPrompt = composeEffectiveSystemPrompt({
        baseSystemPrompt: baseConv.systemPrompt,
        activeSkills: combinedSkills,
        memoryBlock: formatMemoriesForSystemPrompt(memoryState),
      });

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
        cloudStub: false,
        updatedAt: Date.now(),
        messages: [...historyMessages, placeholderAssistant],
      };
      upsertConversation(workingConv, false);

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
        const isFinalizing = patch.isStreaming === false;
        let finalizedConv: ChatConversation | null = null;
        let nextAllList: ChatConversation[] = [];
        setConversations((prev) => {
          nextAllList = prev.map((c) => {
            if (c.id !== workingConv.id) return c;
            const nextMsgs = c.messages.map((m) => (m.id === assistantId ? { ...m, ...patch } : m));
            const nextConv: ChatConversation = {
              ...c,
              cloudStub: false,
              updatedAt: Date.now(),
              messages: nextMsgs,
            };
            if (isFinalizing) {
              finalizedConv = nextConv;
              void saveConversation(nextConv);
            }
            return nextConv;
          });
          return nextAllList;
        });
        if (isFinalizing) {
          // Ensure latest conversation snapshot is queued even under React 18 deferred batching
          const targetList =
            nextAllList.length > 0 ? nextAllList : conversationsRef.current;
          const targetConv =
            finalizedConv ??
            (() => {
              const base =
                targetList.find((c) => c.id === workingConv.id) ?? workingConv;
              const nextMsgs = base.messages.map((m) =>
                m.id === assistantId ? { ...m, ...patch } : m,
              );
              return { ...base, cloudStub: false, updatedAt: Date.now(), messages: nextMsgs };
            })();
          scheduleCloudChatSync(targetConv, targetList);
          trackVaultActivity({
            user: authRef.current?.user,
            domain: 'studios',
            tool: 'chat',
            action: 'chat_turn',
            title: targetConv.title || 'محادثة ذكية',
            itemId: targetConv.id,
          });
        }
      };

      try {
        if (intent.shouldGenerateImage) {
          const refTarget =
            forceEditTarget ?? editingTargetImage ?? (intent.isEdit ? latestGeneratedImage : undefined);
          const sourceDataUrl = refTarget?.dataUrl || (intent.isEdit ? attachedImage?.dataUrl : undefined);

          patchAssistant({
            content: sourceDataUrl ? 'Editing image in studio resolution...' : 'Generating studio image...',
            isStreaming: true,
          });

          const generated = await orchestrateInChatImage({
            prompt: userPromptText || 'Detailed studio illustration',
            aspectId,
            tierId: imageTierId,
            sourceImageDataUrl: sourceDataUrl,
            previousPrompt: refTarget?.enhancedPrompt || refTarget?.prompt,
            signal: controller.signal,
          });

          setEditingTargetImage(null);
          patchAssistant({
            content: generated.isEdit
              ? 'Image updated. Request another refinement anytime in this thread.'
              : 'Image generated. Click to inspect, download, or iterate in the next turn.',
            generatedImages: [generated],
            modelUsed: generated.tierId,
            isStreaming: false,
          });
        } else {
          const result = await streamStudioChat({
            messages: historyMessages,
            model: normalizeChatModelId(modelToUse),
            thinkingMode,
            systemPrompt: effectiveSystemPrompt,
            personaMode: canAdmin ? personaMode : true,
            adminEmail: canAdmin ? (auth?.user?.email ?? undefined) : undefined,
            signal: controller.signal,
            callbacks: {
              onModelResolved: (resolved) => patchAssistant({ modelUsed: resolved }),
              onToken: (content, reasoning) => patchAssistant({ content, reasoning }),
              onRaceThoughtsUpdate: (raceThoughts, winningSlotIndex, winningProvider) =>
                patchAssistant({ raceThoughts, winningSlotIndex, winningProvider }),
              onModelFailover: (modelFailover) =>
                patchAssistant({ modelFailover, modelUsed: modelFailover.toModel }),
            },
          });

          patchAssistant({
            content: result.content || 'Please try again.',
            reasoning: result.reasoning,
            raceThoughts: result.raceThoughts,
            winningSlotIndex: result.winningSlotIndex,
            winningProvider: result.winningProvider,
            modelFailover: result.modelFailover,
            modelUsed: result.modelUsed,
            isStreaming: false,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) {
          patchAssistant({ isStreaming: false });
        } else {
          const errMsg = err instanceof Error ? err.message : 'Request failed. Please try again.';
          patchAssistant({ error: errMsg, isStreaming: false });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      aspectId,
      auth?.user?.email,
      canAdmin,
      editingTargetImage,
      imageModeEnabled,
      imageTierId,
      memoryState,
      personaMode,
      scheduleCloudChatSync,
      selectedModel,
      skills,
      thinkingMode,
      upsertConversation,
    ],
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
        baseConv.title = deriveConversationTitle(text || attachments[0]?.name || 'New Chat');
      } else if (baseConv.messages.length === 0) {
        baseConv.title = deriveConversationTitle(text || attachments[0]?.name || 'New Chat');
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
      if (audioManager.hasActiveSuppressor('call_session_active')) {
        setStatusError('Read-aloud audio is paused during an active voice call.');
        return;
      }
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
        setStatusError(err instanceof Error ? err.message : 'Unable to start voice playback.');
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

  const chatRef = useRef({
    conversations,
    activeId,
    selectedModel,
    thinkingMode,
    imageModeEnabled,
    aspectId,
    imageTierId,
    isStreaming,
    composerValue,
    skills,
    skillsModalOpen,
    memoryState,
    memoryModalOpen,
    sidebarDesktopOpen,
    sidebarMobileOpen,
    handleNewChat,
    handleSelectConversation,
    handleModelChange,
    handleExportConversation,
    sendMessage,
  });
  chatRef.current = {
    conversations,
    activeId,
    selectedModel,
    thinkingMode,
    imageModeEnabled,
    aspectId,
    imageTierId,
    isStreaming,
    composerValue,
    skills,
    skillsModalOpen,
    memoryState,
    memoryModalOpen,
    sidebarDesktopOpen,
    sidebarMobileOpen,
    handleNewChat,
    handleSelectConversation,
    handleModelChange,
    handleExportConversation,
    sendMessage,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('chat', () => {
      const s = chatRef.current;
      const activeConv = s.conversations.find((c) => c.id === s.activeId) ?? null;
      return {
        conversationsCount: s.conversations.length,
        activeId: s.activeId,
        activeTitle: activeConv?.title ?? null,
        messagesCount: activeConv?.messages.length ?? 0,
        selectedModel: s.selectedModel,
        thinkingMode: s.thinkingMode,
        imageModeEnabled: s.imageModeEnabled,
        isStreaming: s.isStreaming,
        composerLength: s.composerValue.length,
        skillsModalOpen: s.skillsModalOpen,
        memoryModalOpen: s.memoryModalOpen,
      };
    });

    const unregisterHandler = registerPageCommandHandler('chat', (command, params = {}) => {
      const s = chatRef.current;
      switch (command) {
        case 'read_state': {
          const activeConv = s.conversations.find((c) => c.id === s.activeId) ?? null;
          return {
            ok: true,
            message: 'Chat state read.',
            data: {
              activeId: s.activeId,
              activeTitle: activeConv?.title ?? null,
              messagesCount: activeConv?.messages.length ?? 0,
              selectedModel: s.selectedModel,
              thinkingMode: s.thinkingMode,
              imageModeEnabled: s.imageModeEnabled,
              isStreaming: s.isStreaming,
            },
          };
        }
        case 'delete_conversation':
        case 'clear_all':
          return {
            ok: false,
            message: 'Deleting chat conversations is blocked during voice control.',
            data: { forbidden: true },
          };
        case 'new_chat':
          s.handleNewChat();
          return { ok: true, message: 'Started a new chat conversation.' };
        case 'select_conversation': {
          const id = typeof params.id === 'string' ? params.id : '';
          const q = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
          const found = s.conversations.find(
            (c) => (id && c.id === id) || (q && c.title.toLowerCase().includes(q)),
          );
          if (!found) return { ok: false, message: 'Conversation not found.' };
          s.handleSelectConversation(found.id);
          return { ok: true, message: `Opened conversation: ${found.title}.` };
        }
        case 'search_conversations': {
          const q = String(params.query || '').trim();
          const input = document.querySelector<HTMLInputElement>('[data-nl-input="chat-search"]');
          if (input) {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
            setter?.call(input, q);
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }
          setSidebarDesktopOpen(true);
          return { ok: true, message: `Filtered conversations for "${q}".` };
        }
        case 'set_model': {
          const modelId = normalizeChatModelId(String(params.modelId || ''));
          s.handleModelChange(modelId);
          return { ok: true, message: `Chat model set to ${modelId}.` };
        }
        case 'set_thinking': {
          const m = params.mode;
          if (m !== 'off' && m !== 'light' && m !== 'deep') {
            return { ok: false, message: 'mode must be off, light, or deep.' };
          }
          setThinkingMode(m);
          saveDefaultThinkingMode(m);
          return { ok: true, message: `Thinking mode set to ${m}.` };
        }
        case 'set_image_mode': {
          if (typeof params.enabled === 'boolean') setImageModeEnabled(params.enabled);
          if (params.aspect === '1:1' || params.aspect === '16:9' || params.aspect === '9:16') {
            setAspectId(params.aspect);
          }
          return { ok: true, message: 'Updated chat image mode.' };
        }
        case 'send_message': {
          const text = String(params.text || '').trim();
          if (!text) return { ok: false, message: 'Message text is required.' };
          void s.sendMessage(text, typeof params.modelId === 'string' ? normalizeChatModelId(params.modelId) : s.selectedModel);
          return { ok: true, message: 'Sent chat message.' };
        }
        case 'stop_streaming':
          abortRef.current?.abort();
          return { ok: true, message: 'Stopped chat streaming.' };
        case 'export_markdown': {
          const targetId = typeof params.id === 'string' && params.id ? params.id : s.activeId;
          const target = s.conversations.find((c) => c.id === targetId);
          if (!target) return { ok: false, message: 'No active conversation to export.' };
          s.handleExportConversation(target);
          return { ok: true, message: 'Exported conversation to Markdown.' };
        }
        case 'modal': {
          const target = String(params.target || '');
          const open = Boolean(params.open);
          if (target === 'skills') setSkillsModalOpen(open);
          else if (target === 'memory') setMemoryModalOpen(open);
          else if (target === 'sidebar') setSidebarDesktopOpen(open);
          else return { ok: false, message: `Unsupported modal target: ${target}` };
          return { ok: true, message: `Set ${target} open=${open}.` };
        }
        default:
          return { ok: false, message: `Unknown chat command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  return (
    <StudioGlassShell
      dimmerOpacity={0}
      layoutMode="app"
      studioTone="chat"
      className="w-full overflow-hidden text-[#111111]"
      contentClassName="relative flex h-full w-full min-h-0 overflow-hidden"
    >
      <div
        data-nl-skin="neobrutal-chat"
        dir="ltr"
        className="relative flex h-full w-full min-h-0 overflow-hidden bg-transparent text-[#111111]"
      >
        <PageSkinBackdrop pageId="chat" variant="neobrutal-paper" />

        <ChatSidebar
          conversations={conversations}
          activeId={activeId}
          isOpenDesktop={sidebarDesktopOpen}
          isOpenMobile={sidebarMobileOpen}
          isCloudSignedIn={isCloudSignedIn}
          cloudSyncStatus={cloudSyncStatus}
          onCloseMobile={() => setSidebarMobileOpen(false)}
          onNewChat={handleNewChat}
          onSelectConversation={handleSelectConversation}
          onRenameConversation={(id, title) => {
            const target = conversations.find((c) => c.id === id);
            if (target) upsertConversation({ ...target, title, updatedAt: Date.now() }, true);
          }}
          onDeleteConversation={(id) => {
            void deleteConversation(id);
            const remaining = conversations.filter((c) => c.id !== id);
            setConversations(remaining);
            if (activeId === id) handleNewChat();
            setCloudSyncStatus('syncing');
            void deleteCloudVaultItem({
              userId: effectiveVaultUserId,
              scope: 'chat',
              chatId: id,
              index: buildCloudChatIndex(remaining),
            }).then((ok) => setCloudSyncStatus(ok ? 'synced' : 'offline'));
          }}
          onExportConversation={handleExportConversation}
          onClearAllConversations={() => {
            void clearAllConversations();
            setConversations([]);
            handleNewChat();
            setCloudSyncStatus('syncing');
            void pushCloudVaultScope({
              userId: effectiveVaultUserId,
              authorName: vaultIdentity.authorName,
              authorEmail: vaultIdentity.authorEmail,
              scope: 'index',
              data: [],
            }).then((ok) => setCloudSyncStatus(ok ? 'synced' : 'offline'));
          }}
        />

        {/* Main Chat Column */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col bg-transparent">
          {/* Tactical Editorial Top Bar (md:pr-32 preserves global Login pill clearance on desktop) */}
          <header className="nl-nb-topbar flex min-h-12 h-auto flex-wrap sm:flex-nowrap lg:h-16 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-1.5 sm:pt-[max(48px,calc(env(safe-area-inset-top,0px)+46px))] sm:pb-1.5 lg:pt-0 lg:pb-0 shrink-0 items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:pl-4 md:pr-32">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth < 768) setSidebarMobileOpen((p) => !p);
                  else setSidebarDesktopOpen((p) => !p);
                }}
                className="nl-nb-btn h-11 w-11 sm:h-10 sm:w-10 shrink-0"
                aria-label="Toggle conversations sidebar"
                title="Sidebar"
              >
                <SidebarSimple weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              </button>
              <span className="nl-nb-display hidden text-base font-bold tracking-tight text-[#111111] lg:inline">
                AI Chat
              </span>
              <ModelPickerDropdown
                value={selectedModel}
                onChange={handleModelChange}
                disabled={isStreaming}
              />
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {canAdmin && isCloudSignedIn && (
                <span
                  className="nl-nb-badge nl-nb-mono hidden h-9 items-center gap-1.5 px-2.5 text-[11px] xl:inline-flex"
                  title="Admin cloud sync status"
                >
                  {cloudSyncStatus === 'syncing' ? (
                    <CircleNotch
                      weight="bold"
                      className="h-3.5 w-3.5 animate-spin text-[#111111]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Cloud weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
                  )}
                  <span>
                    {cloudSyncStatus === 'syncing'
                      ? 'Syncing'
                      : cloudSyncStatus === 'offline'
                        ? 'Local'
                        : 'Synced'}
                  </span>
                </span>
              )}
              <div className="nl-nb-header-admin-slot">
                <AdminArchiveDrawerButton toolScope="chat" />
              </div>
              <button
                type="button"
                onClick={() => setSkillsModalOpen(true)}
                className={`nl-nb-btn hidden sm:inline-flex h-10 px-2.5 text-xs sm:px-3 ${
                  activeSkillsCount > 0 ? 'nl-nb-btn-lilac' : ''
                }`}
                title="Skills"
              >
                <Sparkle weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span className="hidden sm:inline">Skills</span>
                {activeSkillsCount > 0 && (
                  <span className="nl-nb-mono rounded border border-[#111111] bg-white px-1 text-[10px] font-bold text-[#111111]">
                    {activeSkillsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMemoryModalOpen(true)}
                className={`nl-nb-btn h-11 min-w-[44px] px-2.5 sm:h-10 sm:min-w-0 sm:px-3 text-xs ${
                  memoryState.enabled && memoryState.items.length > 0 ? 'nl-nb-btn-mint' : ''
                }`}
                title="Memory"
              >
                <BookmarkSimple weight="duotone" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span className="hidden sm:inline">Memory</span>
                {memoryState.items.length > 0 && (
                  <span className="nl-nb-mono rounded border border-[#111111] bg-white px-1 text-[10px] font-bold text-[#111111]">
                    {memoryState.items.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                className="nl-nb-btn nl-nb-btn-yellow h-11 min-w-[44px] px-2.5 sm:h-10 sm:min-w-0 sm:px-3 text-xs"
                title="New chat"
              >
                <Plus weight="bold" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span className="hidden md:inline">New</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="nl-nb-btn h-11 min-w-[44px] px-2.5 sm:h-10 sm:min-w-0 sm:px-3 text-xs"
                aria-label="Back"
                title="Back"
              >
                <ArrowLeft weight="bold" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span className="hidden md:inline">Back</span>
              </button>
            </div>
          </header>

          {/* Scrollable Message Feed or Empty Welcome State */}
          <main className="nl-nb-scroll flex-1 overflow-y-auto px-3 py-3 sm:py-6 sm:px-6">
            {loadingCloudChatId && activeId === loadingCloudChatId ? (
              <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center gap-3 text-xs font-bold text-[#111111]">
                <div className="nl-nb-card flex items-center gap-2.5 px-4 py-3">
                  <CircleNotch weight="bold" className="h-4 w-4 animate-spin text-[#111111]" aria-hidden="true" />
                  <span>Loading conversation from cloud vault...</span>
                </div>
              </div>
            ) : !activeConversation || activeConversation.messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center py-3 sm:py-6">
                <div className="mb-2.5 sm:mb-4 inline-flex h-10 w-10 sm:h-14 sm:w-14 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#FFE566] shadow-[3px_3px_0_0_#111111] sm:shadow-[4px_4px_0_0_#111111]">
                  <Sparkle weight="duotone" className="h-5 w-5 sm:h-7 sm:w-7 text-[#111111]" aria-hidden="true" />
                </div>
                <h1 className="nl-nb-display text-center text-xl font-bold tracking-tight text-[#111111] sm:text-4xl">
                  What are we building?
                </h1>
                <p className="hidden sm:block mt-2 max-w-lg text-center text-sm font-medium text-[#4A4A46]">
                  Multi-model reasoning, custom skills, persistent memory, vision OCR, and in-chat image studio.
                </p>

                <div className="mt-4 sm:mt-8 grid w-full grid-cols-2 gap-2 sm:gap-3.5">
                  {CHAT_STARTER_CARDS.map((card) => {
                    const meta = getStarterDisplayMeta(card);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handleStarterClick(card)}
                        className="nl-nb-starter group flex flex-col items-start gap-1.5 sm:gap-2.5 p-2.5 sm:p-4 text-left"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-lg border-2 border-[#111111] bg-[#FAF9F5]">
                            <StarterIcon iconKey={card.iconKey} />
                          </div>
                          <span
                            className={`nl-nb-mono hidden sm:inline-block rounded border-2 border-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#111111] ${meta.tagBg}`}
                          >
                            {meta.tag}
                          </span>
                        </div>
                        <div className="nl-nb-display text-xs sm:text-sm font-bold text-[#111111] leading-snug">
                          {meta.title}
                        </div>
                        <p className="hidden sm:block text-xs leading-relaxed text-[#4A4A46]">{meta.description}</p>
                      </button>
                    );
                  })}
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
                    isAdminUser={canAdmin}
                    onEditUserMessage={(id, txt) => void handleEditUserMessage(id, txt)}
                    onRegenerate={(id, modelOverride) => void handleRegenerate(id, modelOverride)}
                    onToggleReadAloud={(m) => void handleToggleReadAloud(m)}
                    onSaveToMemory={handleSaveMessageToMemory}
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
            <div className="mx-auto mb-1.5 w-full max-w-3xl px-4">
              <div className="flex items-center justify-between gap-3 rounded-lg border-2 border-[#111111] bg-[#FF6B6B] px-3.5 py-2 text-xs font-bold text-[#111111] shadow-[3px_3px_0_0_#111111]">
                <span className="min-w-0 break-words">{statusError}</span>
                <button
                  type="button"
                  onClick={() => setStatusError(null)}
                  className="nl-nb-btn-sm min-h-[44px] min-w-[44px] px-3 sm:min-h-0 sm:min-w-0 sm:px-2 sm:py-0.5 text-[11px]"
                >
                  Dismiss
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
            thinkingMode={thinkingMode}
            onChangeThinkingMode={handleThinkingModeChange}
            skills={skills}
            onToggleSkill={handleToggleSkill}
            onOpenSkillsModal={() => setSkillsModalOpen(true)}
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
            isAdminUser={canAdmin}
            personaMode={canAdmin ? personaMode : true}
            onTogglePersonaMode={setPersonaMode}
            isCloudSignedIn={isCloudSignedIn}
            isStreaming={isStreaming}
            onSubmit={() => void sendMessage()}
            onStop={() => abortRef.current?.abort()}
          />
        </div>

        <ChatSkillsModal
          open={skillsModalOpen}
          skills={skills}
          onClose={() => setSkillsModalOpen(false)}
          onToggleSkill={handleToggleSkill}
          onInsertMention={handleInsertSkillMention}
          onCreateSkill={handleCreateSkill}
          onUpdateSkill={handleUpdateSkill}
          onDeleteSkill={handleDeleteSkill}
        />

        <ChatMemoryModal
          open={memoryModalOpen}
          memoryState={memoryState}
          onClose={() => setMemoryModalOpen(false)}
          onToggleEnabled={handleToggleMemoryEnabled}
          onAddMemory={handleAddMemory}
          onUpdateMemory={handleUpdateMemory}
          onDeleteMemory={handleDeleteMemory}
        />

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
    </StudioGlassShell>
  );
}

export default ChatPage;
