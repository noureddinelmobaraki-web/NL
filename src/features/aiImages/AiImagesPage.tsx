/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AiImagesPage — NL `AI Images` Super-Studio (`/NL/ai-images`)
 * - Pure Black & White Noir Studio Theme (`#000000` background, `#09090b` cards, crisp white text & buttons, zero Unicode emojis)
 * - 4 Studio Tabs:
 *   1. `إنشاء صورة` (Text-to-Image): 9 real verified image models with automatic failover, Arabic->English auto prompt enhancer, Negative Prompt, Style Chips, 5 Aspect Ratio Presets (16px snapped <= 1,062,400 px), Steps (1-50), CFG Scale (1.5-15), Seed Lock/Randomize (`X-Image-Seed`), Download (`PNG`/`WebP`/`JPG`), Send to Tab 2 / `BG RE` / `Sub`.
 *   2. `تعديل ودمج الصور` (Image-to-Image / Multi-Reference): Upload 1-3 reference images, 3-tier editing engine, Before/After interactive split comparison slider.
 *   3. `تحليل صورة إلى وصف` (Image-to-Prompt): Reverse-engineers any photo/artwork into English prompt, Negative prompt, Arabic summary, style tags, and suggested aspect ratio with 1-click "توليد صورة مشابهة".
 *   4. `مجسمات 3D` (Text-to-3D `.glb`): Generates binary `.glb` 3D models with interactive in-browser `<GlbOrbitViewer />` and 1-click `.glb` download.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  Box,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Compass,
  Copy,
  Download,
  Eye,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  ScanSearch,
  Scissors,
  Settings2,
  Shield,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppContext } from '../../context/AppContext';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { removeImageBackground } from '../bgRe/aiBgEngine';
import { runStudioTextAssist } from '../studioAssist/textAssistClient';
import {
  setPendingBgReHandoff,
  setPendingEditorialCoverHandoff,
} from '../sub/subHandoffStore';
import {
  AGENT_PAGE_COMMAND_EVENT,
  ackPageCommand,
  consumePendingPageCommands,
  emitAgentTaskCompleted,
  type AgentPageCommandDetail,
} from '../agentControl';
import {
  isCallPhaseActive,
  useCallSessionStore,
} from '../call/callSessionStore';
import { sanitizeStem } from '../sub/subtitleExporters';
import {
  analyzeImageToPrompt,
  convertImageBlobFormat,
  fileToNormalizedBase64,
  formatStudioImageErrorForRole,
  generateStudio3dModel,
  generateStudioImage,
  type Studio3dProgressStage,
} from './aiImagesClient';
import {
  ADMIN_ZEROGPU_MODEL_IDS,
  AI_IMAGE_ASPECT_PRESETS,
  AI_IMAGE_EDIT_TIERS,
  AI_IMAGE_MODELS,
  AI_IMAGE_STYLE_CHIPS,
  resolveUnifiedModelSpec,
  type AdminTempApiKeysMap,
  type AdminTempProviderKind,
  type AiImageAspectId,
  type AiImageEditTierId,
  type AiImageModelId,
  type AiImageStudioTab,
  type AiImageTierId,
  type Generated3dModelItem,
  type GeneratedSessionImage,
  type ImageExportFormat,
  type ImageGenerationJob,
  type ImageGenerationJobRetryPayload,
  type ReferenceImageSlot,
  type VaultUploadRecord,
  type VisionDetailLevel,
  type VisionPromptAnalysisResult,
} from './aiImagesTypes';
import {
  createDefaultStudioImagesAdminConfig,
  fetchStudioImagesAdminConfig,
  loadCachedStudioImagesAdminConfig,
  resolveOrderedVisibleModels,
  saveCachedStudioImagesAdminConfig,
  saveStudioImagesAdminConfig,
  type ResolvedStudioModel,
  type StudioImagesAdminConfig,
} from './aiImagesAdminConfig';
import {
  studioModelQueueScheduler,
  type ModelQueueSchedulerSnapshot,
} from './modelQueueScheduler';
import {
  createZeroGpuBatchQueue,
  DEFAULT_ZEROGPU_MAX_CONCURRENT,
  formatZeroGpuStageAr,
  type ZeroGpuHeartbeatInfo,
} from '../shared/zeroGpuBatchQueue';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import {
  fetchVaultImageAsReference,
  getOrCreateGuestVaultUserId,
  saveGeneratedImageToVault,
  saveUploadedRefToVault,
  updateVaultImageItem,
} from './aiImagesVaultClient';
import { AdminModerationTab } from './components/AdminModerationTab';
import { CreativeLabsTab } from './components/CreativeLabsTab';
import { ExploreGalleryTab } from './components/ExploreGalleryTab';
import { GenerationProgressCard } from './components/GenerationProgressCard';
import { GlbOrbitViewer } from './components/GlbOrbitViewer';
import { ImageJobQueueTray } from './components/ImageJobQueueTray';
import { ModelTrashBinModal } from './components/ModelTrashBinModal';
import { MyVaultTab } from './components/MyVaultTab';
import { StudioModelRailCard } from './components/StudioModelRailCard';
import { UploadedVaultPickerModal } from './components/UploadedVaultPickerModal';
import {
  SavedPromptsDrawer,
  type SavedPromptRestoreData,
} from './components/SavedPromptsDrawer';
import { ImageEnhanceModal } from './components/ImageEnhanceModal';
import { AdminTempApiKeysModal } from './components/AdminTempApiKeysModal';
import { setPendingAiVideoHandoff } from '../aiVideo/services/aiVideoHandoffStore';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import {
  fetchUniversalHistory,
  recordUniversalVaultItem,
  softDeleteUniversalItem,
} from '../universalVault/universalVaultClient';
import type { UniversalVaultRecord } from '../universalVault/universalVaultTypes';
import {
  AGENT_SWITCH_TAB_EVENT,
  type DispatchAgentEventDetail,
} from '../agentControl/types';

const ADMIN_TEMP_KEYS_SESSION_KEY = 'nl_admin_temp_img_keys_v1';
const ADMIN_TEMP_MULTI_OUTPUT_SESSION_KEY = 'nl_admin_temp_multi_output_v1';

const ADMIN_TEMP_PROVIDER_IDS: readonly AdminTempProviderKind[] = [
  'pollinations',
  'wavespeed',
  'hf_space',
  'siliconflow',
  'nvidia',
  'zhipu',
  'deapi',
  'ai_horde',
];

const PROVIDER_DISPLAY_LABELS: Record<AdminTempProviderKind | 'workers_ai', string> = {
  pollinations: 'Pollinations.ai',
  wavespeed: 'WaveSpeedAI',
  hf_space: 'HF ZeroGPU',
  siliconflow: 'SiliconFlow',
  nvidia: 'NVIDIA NIM',
  zhipu: 'Zhipu BigModel',
  deapi: 'DeAPI',
  ai_horde: 'AI Horde',
  workers_ai: 'Cloudflare Workers AI',
};

const MODEL_TEMP_PROVIDERS_MAP: Record<AiImageModelId, readonly AdminTempProviderKind[]> = {
  flux_1_schnell: ['pollinations', 'deapi', 'siliconflow', 'wavespeed', 'ai_horde'],
  flux_2_klein: ['pollinations'],
  flux_2_dev: ['pollinations'],
  flux_1_dev: ['nvidia', 'pollinations', 'deapi', 'wavespeed'],
  sd35_large: ['nvidia', 'siliconflow', 'pollinations'],
  leonardo_lucid: ['pollinations'],
  leonardo_phoenix: ['pollinations'],
  sdxl_horde: ['ai_horde'],
  flux_2_klein_9b: [],
  flux_3_klein: ['pollinations'],
  z_image_turbo: ['pollinations', 'deapi', 'siliconflow'],
  qwen_image_2_1: ['hf_space', 'pollinations', 'siliconflow'],
  flux_kontext_edit: ['pollinations', 'wavespeed', 'siliconflow'],
  flux_1_krea_dev: ['hf_space'],
  minimax_h3_image: ['hf_space', 'wavespeed', 'pollinations'],
  ideogram_4_6_dev: ['hf_space'],
  seedream_5_5: ['pollinations', 'wavespeed'],
  recraft_v4_vector: ['pollinations'],
  gpt_image_2_5: ['pollinations'],
  grok_imagine: ['pollinations'],
  ernie_image_turbo: ['hf_space'],
  hidream_o1: ['hf_space'],
  juggernaut_xl_horde: ['ai_horde'],
  prefect_pony_horde: ['ai_horde'],
  cogview_3_flash: ['zhipu'],
};

function loadSessionAdminTempKeys(): AdminTempApiKeysMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(ADMIN_TEMP_KEYS_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: AdminTempApiKeysMap = {};
    for (const id of ADMIN_TEMP_PROVIDER_IDS) {
      const val = parsed[id];
      if (typeof val === 'string' && val.trim().length > 0) {
        out[id] = val.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveSessionAdminTempKeys(keys: AdminTempApiKeysMap): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned: AdminTempApiKeysMap = {};
    let hasAny = false;
    for (const id of ADMIN_TEMP_PROVIDER_IDS) {
      const val = keys[id]?.trim();
      if (val) {
        cleaned[id] = val;
        hasAny = true;
      }
    }
    if (!hasAny) {
      window.sessionStorage.removeItem(ADMIN_TEMP_KEYS_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(ADMIN_TEMP_KEYS_SESSION_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // Ignore storage quota/security errors
  }
}

function loadSessionMultiOutputFlag(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.sessionStorage.getItem(ADMIN_TEMP_MULTI_OUTPUT_SESSION_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function saveSessionMultiOutputFlag(value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      ADMIN_TEMP_MULTI_OUTPUT_SESSION_KEY,
      value ? 'true' : 'false',
    );
  } catch {
    // Ignore storage quota/security errors
  }
}

export interface AiImagesPageProps {
  onClose: () => void;
}

export function AiImagesPage({ onClose }: AiImagesPageProps) {
  const appCtx = useAppContext() as ReturnType<typeof useAppContext> & {
    openAiVideo?: () => void;
  };
  const { openBgRe, openSub } = appCtx;
  const auth = useAuthOptional();
  const signedInUserId = auth?.user?.id ?? null;
  const signedInEmail = auth?.user?.email ?? null;
  const isAdminUser = isAdmin(signedInEmail);
  const authorDisplayName = useMemo(() => {
    const meta = auth?.user?.user_metadata as Record<string, unknown> | undefined;
    const rawName =
      (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta?.name === 'string' && meta.name.trim()) ||
      (signedInEmail ? signedInEmail.split('@')[0] : '');
    return (rawName || 'مبدع NL').slice(0, 60);
  }, [auth?.user?.user_metadata, signedInEmail]);

  // Active 7-tab switcher
  const [activeTab, setActiveTab] = useState<AiImageStudioTab>('create');

  // Global Admin Model Config (instant localStorage hydration + Worker KV sync)
  const [adminConfig, setAdminConfig] = useState<StudioImagesAdminConfig>(() =>
    loadCachedStudioImagesAdminConfig(),
  );
  const [isAdminEditMode, setIsAdminEditMode] = useState<boolean>(false);
  const [showTrashBinModal, setShowTrashBinModal] = useState<boolean>(false);
  const [editingModelId, setEditingModelId] = useState<AiImageModelId | null>(null);
  const [adminSaveStatus, setAdminSaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [enhanceTargetImage, setEnhanceTargetImage] =
    useState<GeneratedSessionImage | null>(null);
  // Ephemeral Admin-only Multi-Provider API Keys Vault (sessionStorage + React state ONLY; never Supabase)
  const [adminTempKeys, setAdminTempKeys] = useState<AdminTempApiKeysMap>(() =>
    loadSessionAdminTempKeys(),
  );
  const [multiOutputWithDefault, setMultiOutputWithDefault] = useState<boolean>(() =>
    loadSessionMultiOutputFlag(),
  );
  const [isTempKeysModalOpen, setIsTempKeysModalOpen] = useState<boolean>(false);
  const [adminZeroGpuMode, setAdminZeroGpuMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('nl_ai_images_admin_zero_mode') === '1';
    } catch {
      return false;
    }
  });
  const effectiveAdminZeroGpuMode = Boolean(isAdminUser && adminZeroGpuMode);

  const activeTempKeyCount = useMemo(
    () =>
      ADMIN_TEMP_PROVIDER_IDS.filter(
        (id) => typeof adminTempKeys[id] === 'string' && adminTempKeys[id]!.trim().length > 0,
      ).length,
    [adminTempKeys],
  );

  const clearAllAdminTempKeys = useCallback(() => {
    setAdminTempKeys({});
    saveSessionAdminTempKeys({});
  }, []);

  // Multi-Model Selection & Collapsible Settings Drawer & Mobile Model Tab
  const [isMultiModelMode, setIsMultiModelMode] = useState<boolean>(false);
  const [selectedMultiModelIds, setSelectedMultiModelIds] = useState<AiImageModelId[]>([
    'flux_1_schnell',
  ]);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState<boolean>(false);
  const [mobileModelTab, setMobileModelTab] = useState<'primary' | 'extended'>('primary');

  // Reactive Per-Model Queue Scheduler Snapshot (30s cooldown countdowns & parallel slots)
  const [queueSnapshot, setQueueSnapshot] = useState<ModelQueueSchedulerSnapshot>(() =>
    studioModelQueueScheduler.getSnapshot(),
  );
  const zeroGpuBatchQueueRef = useRef(
    createZeroGpuBatchQueue({ maxConcurrent: DEFAULT_ZEROGPU_MAX_CONCURRENT }),
  );
  useEffect(() => {
    const queue = zeroGpuBatchQueueRef.current;
    return () => {
      queue.cancelAll();
    };
  }, []);

  // Tab 1 (Text-to-Image) & Tab 2 (Image-to-Image) unified state
  const [selectedTextTier, setSelectedTextTier] =
    useState<AiImageModelId>('flux_1_schnell');
  const [selectedEditTier, setSelectedEditTier] =
    useState<AiImageEditTierId>('flux_2_dev');
  const [prompt, setPrompt] = useState<string>('');
  const [autoEnhancePrompt, setAutoEnhancePrompt] = useState<boolean>(true);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [showNegativeAccordion, setShowNegativeAccordion] = useState<boolean>(false);
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [selectedStyleChipIds, setSelectedStyleChipIds] = useState<string[]>([]);
  const [aspectId, setAspectId] = useState<AiImageAspectId>('1:1');

  // Dynamic Studio Sliders: Steps (per-model min..max), CFG Scale / Guidance (1.0–12.0), Seed Lock / Randomize
  const [showAdvancedAccordion, setShowAdvancedAccordion] = useState<boolean>(false);
  const [steps, setSteps] = useState<number>(4);
  const [guidance, setGuidance] = useState<number>(3.5);
  const [seedInput, setSeedInput] = useState<string>('');
  const [isSeedLocked, setIsSeedLocked] = useState<boolean>(false);
  const agentTriggeredGenerationRef = useRef<boolean>(false);
  const handleGenerateImageRef = useRef<() => void>(() => {});

  // Saved Prompts persisted in Cloud Vault (`category: 'prompts'`)
  const [savedPrompts, setSavedPrompts] = useState<UniversalVaultRecord[]>([]);
  const [isLoadingPrompts, setIsLoadingPrompts] = useState<boolean>(false);
  const [isSavingPrompt, setIsSavingPrompt] = useState<boolean>(false);
  const [deletingPromptId, setDeletingPromptId] = useState<string | null>(null);
  const [showSavePromptPopover, setShowSavePromptPopover] = useState<boolean>(false);
  const [savePromptTitle, setSavePromptTitle] = useState<string>('');
  const [showSavedPromptsDrawer, setShowSavedPromptsDrawer] = useState<boolean>(false);

  // Multi-Reference Images (up to activeModel.maxReferenceImages, max 4) + Before/After split slider
  const [references, setReferences] = useState<ReferenceImageSlot[]>([]);
  const [isDraggingRef, setIsDraggingRef] = useState<boolean>(false);
  const [splitComparePercent, setSplitComparePercent] = useState<number>(50);
  const [showBeforeAfterCompare, setShowBeforeAfterCompare] = useState<boolean>(true);
  const [showUploadPicker, setShowUploadPicker] = useState<boolean>(false);

  // Tab 3: Image-to-Prompt (`POST /studio/vision`)
  const [visionFile, setVisionFile] = useState<File | null>(null);
  const [visionPreviewUrl, setVisionPreviewUrl] = useState<string | null>(null);
  const [visionDetailLevel, setVisionDetailLevel] =
    useState<VisionDetailLevel>('cinema_pro');
  const [isAnalyzingVision, setIsAnalyzingVision] = useState<boolean>(false);
  const [visionResult, setVisionResult] = useState<VisionPromptAnalysisResult | null>(
    null,
  );

  // Tab 4: Text-to-3D & Image-to-3D `.glb` (`POST /studio/3d/start` -> `GET /studio/3d/poll`)
  const [prompt3d, setPrompt3d] = useState<string>('');
  const [autoEnhance3d, setAutoEnhance3d] = useState<boolean>(true);
  const [seed3dInput, setSeed3dInput] = useState<string>('');
  const [ssCfgScale, setSsCfgScale] = useState<number>(7.5);
  const [slCfgScale, setSlCfgScale] = useState<number>(3.0);
  const [ref3dFile, setRef3dFile] = useState<File | null>(null);
  const [ref3dPreviewUrl, setRef3dPreviewUrl] = useState<string | null>(null);
  const [ref3dBase64, setRef3dBase64] = useState<string | null>(null);
  const [stage3d, setStage3d] = useState<Studio3dProgressStage | null>(null);
  const [stage3dPreviewDataUrl, setStage3dPreviewDataUrl] = useState<string | null>(null);
  const [isGenerating3d, setIsGenerating3d] = useState<boolean>(false);
  const [models3d, setModels3d] = useState<Generated3dModelItem[]>([]);
  const [active3dId, setActive3dId] = useState<string | null>(null);

  // Non-blocking Concurrent Job Queue & Shared Notices
  const [jobs, setJobs] = useState<ImageGenerationJob[]>([]);
  const [isEnhancingText, setIsEnhancingText] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  // Session-only generated images gallery + Cloud Vault / Explore coordination
  const [gallery, setGallery] = useState<GeneratedSessionImage[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<GeneratedSessionImage | null>(null);
  const [remoteLightbox, setRemoteLightbox] = useState<{
    url: string;
    prompt: string;
  } | null>(null);
  const [downloadFormat, setDownloadFormat] = useState<ImageExportFormat>('image/png');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [publishingImageId, setPublishingImageId] = useState<string | null>(null);
  const [vaultRefreshSignal, setVaultRefreshSignal] = useState<number>(0);

  const refUploadInputRef = useRef<HTMLInputElement | null>(null);
  const visionUploadInputRef = useRef<HTMLInputElement | null>(null);
  const ref3dUploadInputRef = useRef<HTMLInputElement | null>(null);
  const model3dAbortRef = useRef<AbortController | null>(null);
  const jobControllersRef = useRef<Map<string, AbortController>>(new Map());
  const cancelledJobIdsRef = useRef<Set<string>>(new Set());
  const errorBoxRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (errorMessage && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  useOverlayPageFrame({ onClose });

  // Fetch global Admin Model Config from Worker KV on mount
  useEffect(() => {
    const controller = new AbortController();
    void fetchStudioImagesAdminConfig(controller.signal)
      .then((remoteConfig) => {
        if (!controller.signal.aborted) {
          setAdminConfig(remoteConfig);
        }
      })
      .catch(() => {
        /* graceful offline/cache fallback */
      });
    return () => controller.abort();
  }, []);

  // Subscribe to per-model queue scheduler snapshots (active jobs, waiting jobs, 30s cooldowns)
  useEffect(() => {
    setQueueSnapshot(studioModelQueueScheduler.getSnapshot());
    return studioModelQueueScheduler.subscribe((snap) => {
      setQueueSnapshot(snap);
    });
  }, []);

  // Keep waiting/cooldown job badges in sync with live 1-second cooldown ticks
  useEffect(() => {
    if (queueSnapshot.waitingJobs.length === 0) return;
    const waitingMap = new Map(queueSnapshot.waitingJobs.map((w) => [w.id, w]));
    setJobs((prev) => {
      let changed = false;
      const next = prev.map((job) => {
        const scheduled = waitingMap.get(job.id);
        if (!scheduled) return job;
        if (
          job.status !== scheduled.status ||
          job.cooldownRemainingSec !== scheduled.cooldownRemainingSec
        ) {
          changed = true;
          return {
            ...job,
            status: scheduled.status,
            cooldownRemainingSec: scheduled.cooldownRemainingSec,
          };
        }
        return job;
      });
      return changed ? next : prev;
    });
  }, [queueSnapshot]);

  // Auto-expand settings drawer when entering `edit` tab for reference upload; collapse on `create`
  useEffect(() => {
    if (activeTab === 'edit') {
      setIsSettingsDrawerOpen(true);
    } else if (activeTab === 'create') {
      setIsSettingsDrawerOpen(false);
    }
  }, [activeTab]);

  // Force Admin-only edit UI off and wipe ephemeral keys if user is confirmed non-admin
  useEffect(() => {
    if (!isAdminUser) {
      setIsAdminEditMode(false);
      setShowTrashBinModal(false);
      setEditingModelId(null);
      setIsTempKeysModalOpen(false);
      setAdminZeroGpuMode(false);
      if (!auth?.loading) {
        setAdminTempKeys({});
        saveSessionAdminTempKeys({});
      }
    }
  }, [auth?.loading, isAdminUser]);

  // When Admin ZeroGPU mode is active, keep selected models within ADMIN_ZEROGPU_MODEL_IDS
  useEffect(() => {
    if (!effectiveAdminZeroGpuMode) return;
    if (!ADMIN_ZEROGPU_MODEL_IDS.includes(selectedTextTier)) {
      setSelectedTextTier('qwen_image_2_1');
    }
    if (!ADMIN_ZEROGPU_MODEL_IDS.includes(selectedEditTier)) {
      setSelectedEditTier('qwen_image_2_1');
    }
    setSelectedMultiModelIds((ids) => {
      const filtered = ids.filter((id) => ADMIN_ZEROGPU_MODEL_IDS.includes(id));
      return filtered.length > 0 ? filtered : ['qwen_image_2_1'];
    });
  }, [effectiveAdminZeroGpuMode, selectedEditTier, selectedTextTier]);

  useEffect(() => {
    const onAgentTab = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page !== 'aiImages') return;
      if (
        detail.tab === 'create' ||
        detail.tab === 'edit' ||
        detail.tab === 'creative_labs' ||
        detail.tab === 'vision' ||
        detail.tab === 'model3d' ||
        detail.tab === 'vault' ||
        detail.tab === 'explore'
      ) {
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'AI Images — استوديو الصور والمجسمات الذكي | NL';
    syncCleanUrl({ page: 'aiImages' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Quiet studio mode
  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('ai_images_mode');
    } catch {
      /* ignore */
    }
    return () => {
      try {
        audioManager.releaseBg('ai_images_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Cleanup session ObjectURLs & abort in-flight job requests on unmount
  useEffect(() => {
    const controllers = jobControllersRef.current;
    return () => {
      controllers.forEach((ctrl) => ctrl.abort());
      controllers.clear();
      if (model3dAbortRef.current) {
        try {
          model3dAbortRef.current.abort();
        } catch {
          /* ignore */
        }
        model3dAbortRef.current = null;
      }
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const hasActiveJobs = useMemo(
    () => jobs.some((j) => j.status === 'running' || j.status === 'cutting_bg'),
    [jobs],
  );

  // Shared 100ms live timer interval while any job is active
  useEffect(() => {
    if (!hasActiveJobs) return;
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      setJobs((prev) =>
        prev.map((j) =>
          j.status === 'running' || j.status === 'cutting_bg'
            ? { ...j, elapsedMs: Math.max(0, now - j.startedAt) }
            : j,
        ),
      );
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [hasActiveJobs]);

  // Resolved catalog applying Admin display overrides, ordering, and hidden filtering
  const resolvedCatalog = useMemo(
    () => resolveOrderedVisibleModels(AI_IMAGE_MODELS, adminConfig),
    [adminConfig],
  );

  const visiblePrimaryModels: readonly ResolvedStudioModel[] = useMemo(() => {
    if (effectiveAdminZeroGpuMode) {
      return ADMIN_ZEROGPU_MODEL_IDS.map((id, idx) => {
        const base =
          resolvedCatalog.byId[id] ??
          ({
            ...resolveUnifiedModelSpec(id),
            displayName: resolveUnifiedModelSpec(id).name,
            displayDescAr: resolveUnifiedModelSpec(id).descAr,
            isHidden: false,
            hasCustomOverride: false,
            displayRank: idx + 1,
          } as ResolvedStudioModel);
        return {
          ...base,
          badge:
            activeTab === 'edit' && base.maxReferenceImages > 0
              ? 'Zero 14-HF · تعديل'
              : 'Zero 14-HF',
          displayRank: idx + 1,
        };
      });
    }
    if (activeTab === 'edit') {
      return resolvedCatalog.primaryModels.filter((m) => m.maxReferenceImages > 0);
    }
    return resolvedCatalog.primaryModels;
  }, [
    activeTab,
    effectiveAdminZeroGpuMode,
    resolvedCatalog.byId,
    resolvedCatalog.primaryModels,
  ]);

  const visibleExtendedModels: readonly ResolvedStudioModel[] = useMemo(() => {
    if (effectiveAdminZeroGpuMode) {
      return [];
    }
    if (activeTab === 'edit') {
      return resolvedCatalog.extendedModels.filter((m) => m.maxReferenceImages > 0);
    }
    return resolvedCatalog.extendedModels;
  }, [activeTab, effectiveAdminZeroGpuMode, resolvedCatalog.extendedModels]);

  const visibleModelsForCurrentTab: readonly ResolvedStudioModel[] = useMemo(
    () => [...visiblePrimaryModels, ...visibleExtendedModels],
    [visiblePrimaryModels, visibleExtendedModels],
  );

  const canUseMultiModel = isAdminUser || adminConfig.allowPublicMultiModel;
  const effectiveMultiModelMode = canUseMultiModel && isMultiModelMode;

  const effectiveSelectedMultiIds: AiImageModelId[] = useMemo(() => {
    const visibleSet = new Set<AiImageModelId>(
      visibleModelsForCurrentTab.map((m) => m.id),
    );
    const filtered = selectedMultiModelIds.filter((id) => visibleSet.has(id));
    if (filtered.length > 0) return filtered;
    const fallback =
      activeTab === 'edit'
        ? visibleSet.has(selectedEditTier)
          ? selectedEditTier
          : visibleModelsForCurrentTab[0]?.id ?? selectedEditTier
        : visibleSet.has(selectedTextTier)
          ? selectedTextTier
          : visibleModelsForCurrentTab[0]?.id ?? selectedTextTier;
    return [fallback];
  }, [
    activeTab,
    selectedEditTier,
    selectedMultiModelIds,
    selectedTextTier,
    visibleModelsForCurrentTab,
  ]);

  // Ensure active single selection never points to a hidden model
  useEffect(() => {
    const hiddenSet = new Set(adminConfig.hiddenModelIds);
    if (hiddenSet.has(selectedTextTier)) {
      const firstVisible = resolvedCatalog.visibleModels[0];
      if (firstVisible) {
        setSelectedTextTier(firstVisible.id);
      }
    }
    if (hiddenSet.has(selectedEditTier)) {
      const firstVisibleEdit = resolvedCatalog.visibleModels.find(
        (m) => m.maxReferenceImages > 0,
      );
      if (firstVisibleEdit) {
        setSelectedEditTier(firstVisibleEdit.id as AiImageEditTierId);
      }
    }
  }, [
    adminConfig.hiddenModelIds,
    resolvedCatalog.visibleModels,
    selectedEditTier,
    selectedTextTier,
  ]);

  const currentTierSpec = useMemo(() => {
    if (activeTab === 'edit') {
      return (
        resolvedCatalog.byId[selectedEditTier] ??
        AI_IMAGE_EDIT_TIERS.find((t) => t.id === selectedEditTier) ??
        AI_IMAGE_EDIT_TIERS[0]
      );
    }
    return (
      resolvedCatalog.byId[selectedTextTier] ??
      AI_IMAGE_MODELS.find((t) => t.id === selectedTextTier) ??
      AI_IMAGE_MODELS[0]
    );
  }, [activeTab, resolvedCatalog.byId, selectedEditTier, selectedTextTier]);

  const selectedModelSpecsForCapabilities = useMemo(() => {
    if (!effectiveMultiModelMode) {
      return [currentTierSpec];
    }
    return effectiveSelectedMultiIds.map((id) => resolveUnifiedModelSpec(id));
  }, [currentTierSpec, effectiveMultiModelMode, effectiveSelectedMultiIds]);

  const activeModelSupportedProviders = useMemo<Set<AdminTempProviderKind>>(() => {
    const supported = MODEL_TEMP_PROVIDERS_MAP[currentTierSpec.id] || [];
    return new Set(supported);
  }, [currentTierSpec.id]);

  const anySelectedSupportsNegativePrompt = useMemo(
    () => selectedModelSpecsForCapabilities.some((m) => m.supportsNegativePrompt),
    [selectedModelSpecsForCapabilities],
  );

  const maxSelectedReferenceImages = useMemo(() => {
    if (activeTab === 'edit') {
      return Math.max(
        1,
        ...selectedModelSpecsForCapabilities.map((m) => m.maxReferenceImages),
      );
    }
    return Math.max(
      0,
      ...selectedModelSpecsForCapabilities.map((m) => m.maxReferenceImages),
    );
  }, [activeTab, selectedModelSpecsForCapabilities]);

  const activeJobsCount = useMemo(
    () =>
      jobs.filter((j) => j.status === 'running' || j.status === 'cutting_bg').length,
    [jobs],
  );

  const waitingJobsCount = useMemo(
    () => jobs.filter((j) => j.status === 'queued' || j.status === 'cooldown').length,
    [jobs],
  );

  const latestActiveJob = useMemo(
    () =>
      jobs.find((j) => j.status === 'running' || j.status === 'cutting_bg') ?? null,
    [jobs],
  );

  const currentAspectSpec = useMemo(
    () =>
      AI_IMAGE_ASPECT_PRESETS.find((a) => a.id === aspectId) ??
      AI_IMAGE_ASPECT_PRESETS[0],
    [aspectId],
  );

  const activeImage = useMemo(() => {
    if (!gallery.length) return null;
    return gallery.find((item) => item.id === activeImageId) ?? gallery[0];
  }, [gallery, activeImageId]);

  const active3dModel = useMemo(() => {
    if (!models3d.length) return null;
    return models3d.find((m) => m.id === active3dId) ?? models3d[0];
  }, [models3d, active3dId]);

  const showTransientNotice = useCallback((msg: string) => {
    setNoticeMessage(msg);
    window.setTimeout(() => setNoticeMessage(null), 3200);
  }, []);

  const loadSavedPrompts = useCallback(async () => {
    setIsLoadingPrompts(true);
    try {
      const items = await fetchUniversalHistory({
        user: auth?.user,
        category: 'prompts',
        tool: 'aiImages',
        limit: 100,
      });
      setSavedPrompts(items);
    } catch {
      /* non-fatal initial load */
    } finally {
      setIsLoadingPrompts(false);
    }
  }, [auth?.user]);

  useEffect(() => {
    void loadSavedPrompts();
  }, [loadSavedPrompts]);

  const handleOpenSavePromptPopover = () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMessage('يرجى كتابة وصف الصورة أولاً قبل حفظ البرومبت.');
      return;
    }
    setErrorMessage(null);
    setSavePromptTitle((prev) =>
      prev.trim() ? prev : cleanPrompt.slice(0, 48).trim(),
    );
    setShowSavePromptPopover(true);
  };

  const handleConfirmSavePrompt = async () => {
    const cleanPrompt = prompt.trim();
    const cleanTitle = savePromptTitle.trim() || cleanPrompt.slice(0, 48).trim();
    if (!cleanPrompt || !cleanTitle || isSavingPrompt) return;

    setIsSavingPrompt(true);
    setErrorMessage(null);
    try {
      const saved = await recordUniversalVaultItem({
        user: auth?.user,
        category: 'prompts',
        tool: 'aiImages',
        title: cleanTitle,
        summary: cleanPrompt.slice(0, 220),
        payload: {
          title: cleanTitle,
          prompt: cleanPrompt,
          negativePrompt: negativePrompt.trim(),
          modelId: currentTierSpec.id,
          steps,
          guidance,
        },
      });
      if (saved) {
        setSavedPrompts((prev) => [
          saved,
          ...prev.filter((item) => item.id !== saved.id),
        ]);
      } else {
        void loadSavedPrompts();
      }
      setSavePromptTitle('');
      setShowSavePromptPopover(false);
      showTransientNotice(`تم حفظ البرومبت «${cleanTitle}» بنجاح.`);
    } catch {
      setErrorMessage('تعذر حفظ البرومبت حالياً، يرجى المحاولة مرة أخرى.');
    } finally {
      setIsSavingPrompt(false);
    }
  };

  const handleRestoreSavedPrompt = useCallback(
    (data: SavedPromptRestoreData) => {
      // Restore ONLY prompt text and negative prompt, preserving active model & advanced settings
      setPrompt(data.prompt);
      setNegativePrompt(data.negativePrompt);
      if (data.negativePrompt) {
        setShowNegativeAccordion(true);
      }
      showTransientNotice(`تم تحميل البرومبت «${data.title}».`);
    },
    [showTransientNotice],
  );

  const handleDeleteSavedPrompt = useCallback(
    async (id: string) => {
      setDeletingPromptId(id);
      try {
        await softDeleteUniversalItem({
          user: auth?.user,
          category: 'prompts',
          id,
        });
        setSavedPrompts((prev) => prev.filter((item) => item.id !== id));
        showTransientNotice('تم حذف البرومبت من قائمتك المحفوظة.');
      } catch {
        setErrorMessage('تعذر حذف البرومبت حالياً.');
      } finally {
        setDeletingPromptId(null);
      }
    },
    [auth?.user, showTransientNotice],
  );

  const syncSlidersToModelSpec = useCallback((modelId: AiImageModelId) => {
    const spec = resolveUnifiedModelSpec(modelId);
    setSteps((prev) => {
      if (prev < spec.steps.min || prev > spec.steps.max) {
        return spec.steps.default;
      }
      return spec.steps.default;
    });
    setGuidance(spec.defaultGuidance);
    if (spec.maxReferenceImages > 0) {
      setReferences((prev) => prev.slice(0, spec.maxReferenceImages));
    }
  }, []);

  const handleSelectTextTier = (tierId: AiImageModelId) => {
    setSelectedTextTier(tierId);
    syncSlidersToModelSpec(tierId);
  };

  const handleSelectEditTier = (tierId: AiImageEditTierId) => {
    setSelectedEditTier(tierId);
    syncSlidersToModelSpec(tierId);
  };

  const handleToggleStyleChip = (chipId: string) => {
    setSelectedStyleChipIds((prev) =>
      prev.includes(chipId) ? prev.filter((id) => id !== chipId) : [...prev, chipId],
    );
  };

  const handleRandomizeSeed = () => {
    const nextSeed = Math.floor(Math.random() * 2147483647);
    setSeedInput(String(nextSeed));
    setIsSeedLocked(true);
  };

  const addReferenceFiles = useCallback(
    async (files: FileList | File[], forceEditTab = false) => {
      const incoming = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (incoming.length === 0) return;

      setErrorMessage(null);
      const maxSlots =
        currentTierSpec.maxReferenceImages > 0
          ? currentTierSpec.maxReferenceImages
          : 4;
      const createdSlots: ReferenceImageSlot[] = [];

      for (const file of incoming) {
        try {
          const base64 = await fileToNormalizedBase64(file, 1024);
          const previewUrl = URL.createObjectURL(file);
          objectUrlsRef.current.push(previewUrl);
          createdSlots.push({
            id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            file,
            previewUrl,
            base64,
          });
        } catch {
          setErrorMessage('تعذر قراءة إحدى الصور المرجعية، يرجى اختيار ملف صورة صالح.');
        }
      }

      if (createdSlots.length > 0) {
        setReferences((prev) => [...prev, ...createdSlots].slice(0, maxSlots));
        if (forceEditTab || currentTierSpec.maxReferenceImages === 0) {
          setActiveTab('edit');
        }

        // Silently archive uploaded references to the user's cloud upload vault when signed in
        if (signedInUserId) {
          for (const slot of createdSlots) {
            void saveUploadedRefToVault({ userId: signedInUserId, file: slot.file })
              .then(() => setVaultRefreshSignal((n) => n + 1))
              .catch(() => {
                /* non-fatal background upload */
              });
          }
        }
      }
    },
    [currentTierSpec.maxReferenceImages, signedInUserId],
  );

  const handleSelectVaultUploadAsReference = useCallback(
    async (upload: VaultUploadRecord) => {
      const refData = await fetchVaultImageAsReference({
        imageUrl: upload.imageUrl,
        name: upload.name,
      });
      objectUrlsRef.current.push(refData.previewUrl);
      const slot: ReferenceImageSlot = {
        id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file: refData.file,
        previewUrl: refData.previewUrl,
        base64: refData.base64,
      };
      const maxSlots =
        currentTierSpec.maxReferenceImages > 0
          ? currentTierSpec.maxReferenceImages
          : 4;
      setReferences((prev) => [...prev, slot].slice(0, maxSlots));
      if (currentTierSpec.maxReferenceImages === 0) {
        setActiveTab('edit');
      }
      showTransientNotice('تم استدعاء الصورة وإضافتها كمرجع للتعديل.');
    },
    [currentTierSpec.maxReferenceImages, showTransientNotice],
  );

  const handleReusePromptFromGallery = useCallback(
    (savedPrompt: string) => {
      setPrompt(savedPrompt);
      setActiveTab('create');
      showTransientNotice('تم نسخ الوصف إلى محرر الإنشاء — جاهز للتوليد.');
    },
    [showTransientNotice],
  );

  const handleRemoveReference = (slotId: string) => {
    setReferences((prev) => {
      const target = prev.find((r) => r.id === slotId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((r) => r.id !== slotId);
    });
  };

  const handleEnhancePromptPreview = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || isEnhancingText) return;
    setErrorMessage(null);
    setIsEnhancingText(true);
    try {
      const res = await runStudioTextAssist({
        action: 'enhance_image_prompt',
        text: cleanPrompt,
      });
      if (res.text) {
        setPrompt(res.text);
        showTransientNotice('تم تحسين وتوسيع الوصف البصري بنجاح.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر تحسين الوصف حالياً.');
    } finally {
      setIsEnhancingText(false);
    }
  };

  const handleCancelJob = useCallback(
    (jobId: string) => {
      cancelledJobIdsRef.current.add(jobId);
      studioModelQueueScheduler.cancelJob(jobId);
      zeroGpuBatchQueueRef.current.cancel(jobId);
      const ctrl = jobControllersRef.current.get(jobId);
      if (ctrl) {
        ctrl.abort();
        jobControllersRef.current.delete(jobId);
      }
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId &&
          (j.status === 'running' ||
            j.status === 'cutting_bg' ||
            j.status === 'queued' ||
            j.status === 'cooldown')
            ? {
                ...j,
                status: 'cancelled',
                cooldownRemainingSec: 0,
                finishedAt: Date.now(),
                elapsedMs:
                  j.status === 'queued' || j.status === 'cooldown'
                    ? 0
                    : Math.max(0, Date.now() - j.startedAt),
              }
            : j,
        ),
      );
      showTransientNotice('تم إلغاء المهمة البصرية بنجاح.');
    },
    [showTransientNotice],
  );

  const handleDismissJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  }, []);

  const handleClearFinishedJobs = useCallback(() => {
    setJobs((prev) =>
      prev.filter(
        (j) =>
          j.status === 'running' ||
          j.status === 'cutting_bg' ||
          j.status === 'queued' ||
          j.status === 'cooldown',
      ),
    );
  }, []);

  const handleTogglePublishActiveImage = async (item: GeneratedSessionImage) => {
    if (!signedInUserId) {
      setErrorMessage('يرجى تسجيل الدخول أولاً لنشر أعمالك في المعرض العام (Explore).');
      return;
    }
    setPublishingImageId(item.id);
    setErrorMessage(null);
    try {
      const nextPublic = !item.isPublic;
      if (item.vaultRecordId) {
        const updated = await updateVaultImageItem({
          id: item.vaultRecordId,
          userId: signedInUserId,
          isPublic: nextPublic,
        });
        setGallery((prev) =>
          prev.map((img) =>
            img.id === item.id
              ? { ...img, isPublic: updated.isPublic, vaultSyncState: 'saved' }
              : img,
          ),
        );
      } else {
        const saved = await saveGeneratedImageToVault({
          userId: signedInUserId,
          authorName: authorDisplayName,
          blob: item.blob,
          prompt: item.prompt,
          enhancedPrompt: item.enhancedPrompt,
          tier: item.usedTierId,
          width: item.width,
          height: item.height,
          seed: item.seed,
          isPublic: nextPublic,
        });
        setGallery((prev) =>
          prev.map((img) =>
            img.id === item.id
              ? {
                  ...img,
                  vaultRecordId: saved.id,
                  isPublic: saved.isPublic,
                  vaultSyncState: 'saved',
                }
              : img,
          ),
        );
      }
      setVaultRefreshSignal((n) => n + 1);
      showTransientNotice(
        nextPublic
          ? 'تم نشر صورتك في المعرض العام (Explore) بنجاح.'
          : 'تمت إعادة الصورة إلى الوضع الخاص.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر تحديث حالة النشر.');
    } finally {
      setPublishingImageId(null);
    }
  };

  // ---- Admin Model Config Persistence Handlers ----
  const persistAdminConfig = useCallback(
    async (nextConfig: StudioImagesAdminConfig, successMsg?: string) => {
      setAdminConfig(nextConfig);
      saveCachedStudioImagesAdminConfig(nextConfig);
      if (!isAdminUser || !signedInEmail) return;
      setAdminSaveStatus('saving');
      try {
        const saved = await saveStudioImagesAdminConfig(nextConfig, signedInEmail);
        setAdminConfig(saved);
        setAdminSaveStatus('saved');
        showTransientNotice(
          successMsg || 'تم حفظ ترتيب وتخصيص الموديلات في قاعدة البيانات عالمياً.',
        );
      } catch (err) {
        setAdminSaveStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'تعذر حفظ تعديلات الموديلات في الخادم.',
        );
      }
    },
    [isAdminUser, showTransientNotice, signedInEmail],
  );

  const handleToggleAllowPublicMultiModel = useCallback(() => {
    const nextConfig: StudioImagesAdminConfig = {
      ...adminConfig,
      allowPublicMultiModel: !adminConfig.allowPublicMultiModel,
      updatedAt: Date.now(),
    };
    void persistAdminConfig(
      nextConfig,
      nextConfig.allowPublicMultiModel
        ? 'تم تفعيل التوليد المتعدد لجميع الزوار.'
        : 'تم قصر التوليد المتعدد على المسؤول فقط.',
    );
  }, [adminConfig, persistAdminConfig]);

  const handleMoveModel = useCallback(
    (modelId: AiImageModelId, tierGroup: 'primary' | 'extended', direction: 'up' | 'down') => {
      const visibleGroup =
        tierGroup === 'primary'
          ? resolvedCatalog.primaryModels
          : resolvedCatalog.extendedModels;
      const currentIdx = visibleGroup.findIndex((m) => m.id === modelId);
      if (currentIdx < 0) return;
      const targetIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
      if (targetIdx < 0 || targetIdx >= visibleGroup.length) return;

      const visibleOrderIds = visibleGroup.map((m) => m.id);
      const swapTemp = visibleOrderIds[currentIdx];
      visibleOrderIds[currentIdx] = visibleOrderIds[targetIdx];
      visibleOrderIds[targetIdx] = swapTemp;

      const hiddenInGroup = resolvedCatalog.hiddenModels
        .filter((m) => m.tierGroup === tierGroup)
        .map((m) => m.id);
      const mergedOrder = [...visibleOrderIds, ...hiddenInGroup];

      const nextConfig: StudioImagesAdminConfig = {
        ...adminConfig,
        ...(tierGroup === 'primary'
          ? { primaryOrder: mergedOrder }
          : { extendedOrder: mergedOrder }),
        updatedAt: Date.now(),
      };
      void persistAdminConfig(nextConfig);
    },
    [
      adminConfig,
      persistAdminConfig,
      resolvedCatalog.extendedModels,
      resolvedCatalog.hiddenModels,
      resolvedCatalog.primaryModels,
    ],
  );

  const handleSaveModelOverride = useCallback(
    (modelId: AiImageModelId, customName: string, customDescAr: string) => {
      const nextOverrides = { ...adminConfig.overrides };
      const cleanName = customName.trim().slice(0, 80);
      const cleanDesc = customDescAr.trim().slice(0, 220);
      if (!cleanName && !cleanDesc) {
        delete nextOverrides[modelId];
      } else {
        nextOverrides[modelId] = {
          ...(cleanName ? { customName: cleanName } : {}),
          ...(cleanDesc ? { customDescAr: cleanDesc } : {}),
        };
      }
      setEditingModelId(null);
      void persistAdminConfig(
        {
          ...adminConfig,
          overrides: nextOverrides,
          updatedAt: Date.now(),
        },
        'تم حفظ تخصيص الموديل لجميع الزوار.',
      );
    },
    [adminConfig, persistAdminConfig],
  );

  const handleResetModelOverride = useCallback(
    (modelId: AiImageModelId) => {
      const nextOverrides = { ...adminConfig.overrides };
      delete nextOverrides[modelId];
      void persistAdminConfig(
        {
          ...adminConfig,
          overrides: nextOverrides,
          updatedAt: Date.now(),
        },
        'تمت استعادة الاسم والوصف الأصلي للموديل.',
      );
    },
    [adminConfig, persistAdminConfig],
  );

  const handleHideModel = useCallback(
    (modelId: AiImageModelId) => {
      if (resolvedCatalog.visibleModels.length <= 1) {
        setErrorMessage('يجب الإبقاء على موديل واحد ظاهر على الأقل في الاستوديو.');
        return;
      }
      if (adminConfig.hiddenModelIds.includes(modelId)) return;
      if (editingModelId === modelId) {
        setEditingModelId(null);
      }
      const nextHidden = [...adminConfig.hiddenModelIds, modelId];
      const nextConfig: StudioImagesAdminConfig = {
        ...adminConfig,
        hiddenModelIds: nextHidden,
        updatedAt: Date.now(),
      };
      void persistAdminConfig(nextConfig, 'تم نقل الموديل إلى سلة الموديلات.');
    },
    [
      adminConfig,
      editingModelId,
      persistAdminConfig,
      resolvedCatalog.visibleModels.length,
    ],
  );

  const handleRestoreModel = useCallback(
    (modelId: AiImageModelId) => {
      const nextHidden = adminConfig.hiddenModelIds.filter((id) => id !== modelId);
      void persistAdminConfig(
        {
          ...adminConfig,
          hiddenModelIds: nextHidden,
          updatedAt: Date.now(),
        },
        'تم استرجاع الموديل وإعادته إلى قائمته.',
      );
    },
    [adminConfig, persistAdminConfig],
  );

  const handleRestoreAllHiddenModels = useCallback(() => {
    void persistAdminConfig(
      {
        ...adminConfig,
        hiddenModelIds: [],
        updatedAt: Date.now(),
      },
      'تم استرجاع جميع الموديلات المخفية بنجاح.',
    );
  }, [adminConfig, persistAdminConfig]);

  const handleResetAllAdminConfig = useCallback(() => {
    const freshDefault = createDefaultStudioImagesAdminConfig();
    setEditingModelId(null);
    void persistAdminConfig(
      { ...freshDefault, updatedAt: Date.now() },
      'تمت إعادة ضبط كل الأسماء والأوصاف والترتيب للافتراضي.',
    );
  }, [persistAdminConfig]);

  const handleSelectModelCard = useCallback(
    (model: ResolvedStudioModel) => {
      if (effectiveMultiModelMode) {
        setSelectedMultiModelIds((prev) => {
          const exists = prev.includes(model.id);
          if (exists) {
            if (prev.length <= 1) return prev;
            return prev.filter((id) => id !== model.id);
          }
          return [...prev, model.id];
        });
        if (activeTab === 'edit' && model.maxReferenceImages > 0) {
          setSelectedEditTier(model.id as AiImageEditTierId);
        } else if (activeTab !== 'edit') {
          setSelectedTextTier(model.id);
        }
        return;
      }

      if (activeTab === 'edit') {
        handleSelectEditTier(model.id as AiImageEditTierId);
      } else {
        handleSelectTextTier(model.id);
      }
      setSelectedMultiModelIds([model.id]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeTab, effectiveMultiModelMode],
  );

  const handleToggleMultiModelMode = useCallback(() => {
    if (!canUseMultiModel) return;
    setIsMultiModelMode((prev) => {
      const next = !prev;
      if (next) {
        const currentId = activeTab === 'edit' ? selectedEditTier : selectedTextTier;
        setSelectedMultiModelIds((ids) => (ids.length > 0 ? ids : [currentId]));
      }
      return next;
    });
  }, [activeTab, canUseMultiModel, selectedEditTier, selectedTextTier]);

  const executeImageJob = useCallback(
    (payload: ImageGenerationJobRetryPayload, transientAdminTempKey?: string) => {
      const modelSpec = resolveUnifiedModelSpec(payload.modelId);
      const baseDisplayName =
        resolvedCatalog.byId[modelSpec.id]?.displayName || modelSpec.name;
      const displayModelName = payload.displayLabelOverride || baseDisplayName;
      const schedulerLaneId = (
        payload.zeroGpuMode
          ? `${modelSpec.id}:zerogpu`
          : payload.forceProvider
            ? payload.adminTempProvider
              ? `${modelSpec.id}:${payload.forceProvider}:temp`
              : `${modelSpec.id}:${payload.forceProvider}`
            : modelSpec.id
      ) as AiImageModelId;
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const enqueuedAt = Date.now();
      cancelledJobIdsRef.current.delete(jobId);

      const isZeroGpuBatchJob = Boolean(isAdminUser && payload.zeroGpuMode);
      const initialCooldownSec = isZeroGpuBatchJob
        ? 0
        : studioModelQueueScheduler.getCooldownRemainingSec(schedulerLaneId);
      const initialJob: ImageGenerationJob = {
        id: jobId,
        prompt: payload.prompt,
        negativePrompt: payload.negativePrompt || undefined,
        modelId: modelSpec.id,
        modelName: displayModelName,
        aspectId: payload.aspectId,
        width: payload.width,
        height: payload.height,
        transparentBg: payload.transparentBg,
        status: initialCooldownSec > 0 ? 'cooldown' : 'queued',
        startedAt: enqueuedAt,
        elapsedMs: 0,
        cooldownRemainingSec: initialCooldownSec,
        retryPayload: payload,
      };

      setJobs((prev) => [initialJob, ...prev]);

      const markJobStarted = () => {
        const startedAt = Date.now();
        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  status: 'running',
                  startedAt,
                  elapsedMs: 0,
                  cooldownRemainingSec: 0,
                  queuePosition: undefined,
                  liveStageAr: isZeroGpuBatchJob
                    ? formatZeroGpuStageAr('connecting', 0)
                    : undefined,
                }
              : j,
          ),
        );
      };

      const markJobCancelled = () => {
        cancelledJobIdsRef.current.add(jobId);
        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId &&
            (j.status === 'running' ||
              j.status === 'cutting_bg' ||
              j.status === 'queued' ||
              j.status === 'cooldown')
              ? {
                  ...j,
                  status: 'cancelled',
                  cooldownRemainingSec: 0,
                  queuePosition: undefined,
                  liveStageAr: undefined,
                  finishedAt: Date.now(),
                }
              : j,
          ),
        );
      };

      const runImageJobCore = async (
        signal: AbortSignal,
        emitHeartbeat?: (info: ZeroGpuHeartbeatInfo) => void,
      ) => {
          const runStartedAt = Date.now();
          const controller = new AbortController();
          const onExternalAbort = () => controller.abort();
          if (signal.aborted) {
            controller.abort();
          } else {
            signal.addEventListener('abort', onExternalAbort, { once: true });
          }
          jobControllersRef.current.set(jobId, controller);

          try {
            const styleSuffixes = AI_IMAGE_STYLE_CHIPS.filter((c) =>
              payload.styleChipIds.includes(c.id),
            ).map((c) => c.promptSuffix);

            let composedPrompt =
              styleSuffixes.length > 0
                ? `${payload.prompt}, ${styleSuffixes.join(', ')}`
                : payload.prompt;

            if (payload.transparentBg) {
              composedPrompt = `${composedPrompt}, isolated subject on pure solid white studio background, clean crisp edges, no shadows`;
            }

            const effectiveRefs =
              modelSpec.maxReferenceImages > 0 && Array.isArray(payload.referenceImages)
                ? payload.referenceImages.slice(0, modelSpec.maxReferenceImages)
                : undefined;

            const clampedSteps = Math.max(
              modelSpec.steps.min,
              Math.min(modelSpec.steps.max, Math.round(payload.steps)),
            );

            // CRITICAL: Always send exact canonical `modelSpec.id` to backend `/studio/image`
            const result = await generateStudioImage({
              prompt: composedPrompt,
              negativePrompt: modelSpec.supportsNegativePrompt
                ? payload.negativePrompt
                : '',
              tier: modelSpec.id,
              width: payload.width,
              height: payload.height,
              steps: clampedSteps,
              guidance: modelSpec.supportsGuidance ? payload.guidance : undefined,
              seed: payload.seed,
              enhancePrompt: payload.enhancePrompt,
              referenceImages: effectiveRefs,
              adminEmail: isAdminUser ? signedInEmail : null,
              forceProvider: isAdminUser ? payload.forceProvider : undefined,
              adminTempKey: isAdminUser ? transientAdminTempKey : undefined,
              zeroGpuMode: isZeroGpuBatchJob,
              onHeartbeat: emitHeartbeat,
              signal: controller.signal,
            });

            if (cancelledJobIdsRef.current.has(jobId) || controller.signal.aborted) {
              return;
            }

            let finalBlob = result.blob;
            let cutoutSucceeded = false;

            if (payload.transparentBg) {
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId ? { ...j, status: 'cutting_bg' } : j,
                ),
              );
              try {
                const cutout = await removeImageBackground(result.blob, 'cloud_ultra');
                if (cancelledJobIdsRef.current.has(jobId) || controller.signal.aborted) {
                  return;
                }
                if (cutout?.cutoutBlob && cutout.cutoutBlob.size > 64) {
                  finalBlob = cutout.cutoutBlob;
                  cutoutSucceeded = true;
                }
              } catch {
                cutoutSucceeded = false;
              }
            }

            if (cancelledJobIdsRef.current.has(jobId) || controller.signal.aborted) {
              return;
            }

            const finishedAt = Date.now();
            const totalElapsedMs = Math.max(1, finishedAt - runStartedAt);
            const objectUrl = URL.createObjectURL(finalBlob);
            objectUrlsRef.current.push(objectUrl);

            if (isSeedLocked && result.seed > 0) {
              setSeedInput(String(result.seed));
            }

            const localId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const newItem: GeneratedSessionImage = {
              id: localId,
              blob: finalBlob,
              objectUrl,
              prompt: payload.prompt,
              enhancedPrompt: result.enhancedPrompt,
              negativePrompt: modelSpec.supportsNegativePrompt
                ? payload.negativePrompt
                : '',
              tierId: modelSpec.id,
              usedTierId: result.usedTier,
              usedModelName: displayModelName,
              usedProvider: result.usedProvider,
              authMode: result.authMode,
              isTransparentCutout: cutoutSucceeded,
              aspectId: payload.aspectId,
              width: payload.width,
              height: payload.height,
              seed: result.seed,
              steps: clampedSteps,
              guidance: payload.guidance,
              elapsedMs: totalElapsedMs,
              createdAt: finishedAt,
              mode:
                effectiveRefs && effectiveRefs.length > 0
                  ? 'image_edit'
                  : payload.mode,
              beforePreviewUrl:
                effectiveRefs && effectiveRefs.length > 0
                  ? payload.beforePreviewUrl
                  : undefined,
              isPublic: false,
              vaultSyncState: signedInUserId ? 'saving' : 'idle',
            };

            setGallery((prev) => [newItem, ...prev]);
            setActiveImageId(newItem.id);

            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: 'done',
                      finishedAt,
                      elapsedMs: totalElapsedMs,
                      usedProvider: result.usedProvider,
                      usedModelName: displayModelName,
                      authMode: result.authMode,
                      seed: result.seed,
                      enhancedPrompt: result.enhancedPrompt,
                      outputItemId: localId,
                      previewUrl: objectUrl,
                      cutoutSucceeded,
                    }
                  : j,
              ),
            );

            const effectiveVaultUserId = signedInUserId || getOrCreateGuestVaultUserId();
            const isGuestSave = !signedInUserId;
            void saveGeneratedImageToVault({
              userId: effectiveVaultUserId,
              isGuest: isGuestSave,
              authorName: isGuestSave ? 'زائر (بدون حساب)' : authorDisplayName,
              blob: finalBlob,
              prompt: payload.prompt,
              enhancedPrompt: result.enhancedPrompt,
              tier: result.usedTier,
              width: payload.width,
              height: payload.height,
              seed: result.seed,
              isPublic: false,
            })
              .then((saved) => {
                if (!isGuestSave) {
                  setGallery((prev) =>
                    prev.map((img) =>
                      img.id === localId
                        ? {
                            ...img,
                            vaultRecordId: saved.id,
                            isPublic: saved.isPublic,
                            vaultSyncState: 'saved',
                          }
                        : img,
                    ),
                  );
                  setVaultRefreshSignal((n) => n + 1);
                }
              })
              .catch(() => {
                if (!isGuestSave) {
                  setGallery((prev) =>
                    prev.map((img) =>
                      img.id === localId ? { ...img, vaultSyncState: 'error' } : img,
                    ),
                  );
                }
              });

            const secStr = (totalElapsedMs / 1000).toFixed(1);
            const cutoutSuffix = payload.transparentBg
              ? cutoutSucceeded
                ? ' (PNG شفاف)'
                : ' (تم حفظ الأصل لتعذر التفريغ)'
              : '';
            showTransientNotice(
              `تم توليد الصورة عبر ${displayModelName} خلال ${secStr} ثانية${cutoutSuffix}.`,
            );
            if (
              agentTriggeredGenerationRef.current ||
              isCallPhaseActive(useCallSessionStore.getState().phase)
            ) {
              agentTriggeredGenerationRef.current = false;
              emitAgentTaskCompleted({
                page: 'ai_images',
                status: 'success',
                summary: `Image generation finished successfully in ${secStr}s on AI Images Studio for prompt "${payload.prompt.slice(0, 140)}". The image is now visible on screen — inform the caller naturally!`,
              });
            }
          } catch (err) {
            const wasCancelled =
              cancelledJobIdsRef.current.has(jobId) ||
              ((err as Error)?.name === 'AbortError' && controller.signal.aborted);
            if (wasCancelled) {
              cancelledJobIdsRef.current.delete(jobId);
              return;
            }

            const formatted = formatStudioImageErrorForRole(err, isAdminUser);
            const finishedAt = Date.now();
            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: 'error',
                      finishedAt,
                      elapsedMs: Math.max(0, finishedAt - runStartedAt),
                      userError: formatted.message,
                      adminDetail: formatted.adminDetail,
                      adminAttempts: formatted.attempts,
                    }
                  : j,
              ),
            );
            setErrorMessage(formatted.message);
            if (
              agentTriggeredGenerationRef.current ||
              isCallPhaseActive(useCallSessionStore.getState().phase)
            ) {
              agentTriggeredGenerationRef.current = false;
              emitAgentTaskCompleted({
                page: 'ai_images',
                status: 'error',
                summary: `Image generation failed on AI Images Studio (${formatted.message.slice(0, 140)}). Tell the caller candidly and offer to retry or adjust.`,
              });
            }
          } finally {
            signal.removeEventListener('abort', onExternalAbort);
            jobControllersRef.current.delete(jobId);
          }
      };

      if (isZeroGpuBatchJob) {
        const { promise } = zeroGpuBatchQueueRef.current.enqueue({
          id: jobId,
          modelId: modelSpec.id,
          params: payload,
          onQueued: (position) => {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId && j.status === 'queued'
                  ? { ...j, queuePosition: position }
                  : j,
              ),
            );
          },
          onStart: markJobStarted,
          onHeartbeat: (elapsedMs, stage, tokenSlot) => {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === jobId && j.status === 'running'
                  ? {
                      ...j,
                      liveStageAr: formatZeroGpuStageAr(stage, elapsedMs, tokenSlot),
                    }
                  : j,
              ),
            );
          },
          onCancel: markJobCancelled,
          run: async ({ signal, emitHeartbeat }) => {
            await runImageJobCore(signal, emitHeartbeat);
          },
        });
        void promise.catch(() => undefined);
      } else {
        studioModelQueueScheduler.enqueue({
          id: jobId,
          modelId: schedulerLaneId,
          onStart: markJobStarted,
          onCancel: markJobCancelled,
          run: (signal) => runImageJobCore(signal),
        });
      }
    },
    [
      authorDisplayName,
      isAdminUser,
      isSeedLocked,
      resolvedCatalog.byId,
      showTransientNotice,
      signedInEmail,
      signedInUserId,
    ],
  );

  const handleGenerateImage = () => {
    const isEditMode = activeTab === 'edit';
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setErrorMessage('يرجى كتابة وصف الصورة أو التعديل المطلوب أولاً.');
      return;
    }
    if (isEditMode && references.length === 0) {
      setErrorMessage('يرجى رفع صورة مرجعية واحدة على الأقل في تبويب تعديل الصور.');
      return;
    }

    setErrorMessage(null);
    setNoticeMessage(null);

    const parsedSeed =
      seedInput.trim() !== '' && Number.isFinite(Number(seedInput.trim()))
        ? Math.max(0, Math.floor(Number(seedInput.trim())))
        : null;

    const targetModelIds: AiImageModelId[] =
      effectiveMultiModelMode && effectiveSelectedMultiIds.length > 0
        ? effectiveSelectedMultiIds
        : [isEditMode ? selectedEditTier : selectedTextTier];

    let totalJobsEnqueued = 0;
    let totalTempJobsEnqueued = 0;

    for (const targetModelId of targetModelIds) {
      const modelSpec = resolveUnifiedModelSpec(targetModelId);
      const activeRefs =
        modelSpec.maxReferenceImages > 0 && references.length > 0
          ? references.slice(0, modelSpec.maxReferenceImages)
          : [];

      const modelSteps =
        targetModelIds.length > 1
          ? modelSpec.steps.default
          : Math.max(modelSpec.steps.min, Math.min(modelSpec.steps.max, steps));
      const modelGuidance =
        targetModelIds.length > 1 ? modelSpec.defaultGuidance : guidance;

      const baseDisplayName =
        resolvedCatalog.byId[modelSpec.id]?.displayName || modelSpec.name;

      const basePayload: ImageGenerationJobRetryPayload = {
        prompt: cleanPrompt,
        negativePrompt: modelSpec.supportsNegativePrompt ? negativePrompt.trim() : '',
        modelId: modelSpec.id,
        aspectId,
        width: currentAspectSpec.width,
        height: currentAspectSpec.height,
        steps: modelSteps,
        guidance: modelGuidance,
        seed: parsedSeed,
        enhancePrompt: autoEnhancePrompt,
        transparentBg,
        styleChipIds: [...selectedStyleChipIds],
        referenceImages: activeRefs.length > 0 ? activeRefs.map((r) => r.base64) : undefined,
        beforePreviewUrl: activeRefs[0]?.previewUrl,
        mode: activeRefs.length > 0 ? 'image_edit' : 'text_to_image',
        zeroGpuMode: Boolean(isAdminUser && adminZeroGpuMode),
      };

      const supportedTempProviders = MODEL_TEMP_PROVIDERS_MAP[modelSpec.id] || [];
      const matchingTempEntries =
        isAdminUser && !effectiveAdminZeroGpuMode
          ? supportedTempProviders
              .map((prov) => ({
                provider: prov,
                key: (adminTempKeys[prov] || '').trim(),
              }))
              .filter((entry) => entry.key.length > 0)
          : [];

      if (matchingTempEntries.length > 0) {
        if (multiOutputWithDefault) {
          executeImageJob({
            ...basePayload,
            displayLabelOverride: `${baseDisplayName} · المسار المجاني`,
          });
          totalJobsEnqueued += 1;
        }
        for (const entry of matchingTempEntries) {
          executeImageJob(
            {
              ...basePayload,
              forceProvider: entry.provider,
              adminTempProvider: entry.provider,
              displayLabelOverride: `${baseDisplayName} · ${PROVIDER_DISPLAY_LABELS[entry.provider]}`,
            },
            entry.key,
          );
          totalJobsEnqueued += 1;
          totalTempJobsEnqueued += 1;
        }
      } else {
        executeImageJob(basePayload);
        totalJobsEnqueued += 1;
      }
    }

    if (totalJobsEnqueued > 1) {
      showTransientNotice(
        totalTempJobsEnqueued > 0
          ? `تمت جدولة ${totalJobsEnqueued} مخرجات متوازية (بما فيها ${totalTempJobsEnqueued} بمفاتيح التجربة المؤقتة).`
          : `تمت جدولة التوليد المتوازي عبر ${targetModelIds.length} موديلات.`,
      );
    }
  };
  handleGenerateImageRef.current = handleGenerateImage;

  useEffect(() => {
    const validAspects = new Set<AiImageAspectId>(['1:1', '16:9', '9:16', '4:3', '3:4']);

    const handleAiImagesPageCommand = (detail: AgentPageCommandDetail) => {
      if (!detail || detail.page !== 'ai_images') return;
      const cmd = (detail.command || '').trim().toLowerCase();
      const params = detail.params || {};
      const rawPrompt =
        typeof params.prompt === 'string'
          ? params.prompt
          : typeof params.query === 'string'
            ? params.query
            : typeof params.text === 'string'
              ? params.text
              : '';
      const cleanPrompt = rawPrompt.trim().slice(0, 1500);
      const rawAspect =
        typeof params.aspectRatio === 'string'
          ? params.aspectRatio.trim()
          : typeof params.aspectId === 'string'
            ? params.aspectId.trim()
            : '';
      const chosenAspect: AiImageAspectId | null = validAspects.has(rawAspect as AiImageAspectId)
        ? (rawAspect as AiImageAspectId)
        : null;

      if (cmd === 'set_prompt' || cmd === 'fill_and_generate') {
        if (!cleanPrompt) {
          ackPageCommand(detail.id, {
            ok: false,
            message: 'Missing prompt text for AI Images Studio.',
          });
          return;
        }

        setActiveTab('create');
        setPrompt(cleanPrompt);
        if (chosenAspect) {
          setAspectId(chosenAspect);
        }

        const shouldAutoGenerate =
          cmd === 'fill_and_generate' &&
          params.autoGenerate !== false &&
          params.autoSubmit !== false;

        if (shouldAutoGenerate) {
          agentTriggeredGenerationRef.current = true;
          window.setTimeout(() => {
            handleGenerateImageRef.current();
          }, 60);
          ackPageCommand(detail.id, {
            ok: true,
            message:
              'Prompt inserted into AI Images Studio and image generation started in background. Wait for [LIVE_SITE_EVENT] before telling the caller the image is ready.',
            data: {
              prompt: cleanPrompt,
              ...(chosenAspect ? { aspectRatio: chosenAspect } : {}),
              generating: true,
            },
          });
        } else {
          ackPageCommand(detail.id, {
            ok: true,
            message: 'Prompt inserted into AI Images Studio.',
            data: {
              prompt: cleanPrompt,
              ...(chosenAspect ? { aspectRatio: chosenAspect } : {}),
              generating: false,
            },
          });
        }
        return;
      }

      ackPageCommand(detail.id, {
        ok: false,
        message: `Unsupported ai_images command "${cmd}".`,
      });
    };

    const pending = consumePendingPageCommands('ai_images');
    for (const item of pending) {
      handleAiImagesPageCommand(item);
    }

    const onPageCommand = (ev: Event) => {
      const detail = (ev as CustomEvent<AgentPageCommandDetail>).detail;
      if (!detail || detail.page !== 'ai_images') return;
      handleAiImagesPageCommand(detail);
    };
    window.addEventListener(AGENT_PAGE_COMMAND_EVENT, onPageCommand);
    return () => window.removeEventListener(AGENT_PAGE_COMMAND_EVENT, onPageCommand);
  }, []);

  const handleRetryJob = useCallback(
    (job: ImageGenerationJob) => {
      if (job.retryPayload) {
        const tempProv = job.retryPayload.adminTempProvider;
        const transientKey =
          isAdminUser && tempProv ? adminTempKeys[tempProv]?.trim() || undefined : undefined;
        executeImageJob(job.retryPayload, transientKey);
        return;
      }
      const spec = resolveUnifiedModelSpec(job.modelId);
      executeImageJob({
        prompt: job.prompt,
        negativePrompt: job.negativePrompt || '',
        modelId: spec.id,
        aspectId: job.aspectId,
        width: job.width,
        height: job.height,
        steps: spec.steps.default,
        guidance: spec.defaultGuidance,
        seed: null,
        enhancePrompt: autoEnhancePrompt,
        transparentBg: job.transparentBg,
        styleChipIds: [],
        mode: 'text_to_image',
        zeroGpuMode: Boolean(isAdminUser && adminZeroGpuMode),
      });
    },
    [adminTempKeys, adminZeroGpuMode, autoEnhancePrompt, executeImageJob, isAdminUser],
  );

  const handleOpenJobInViewer = useCallback(
    (job: ImageGenerationJob) => {
      if (job.outputItemId) {
        setActiveImageId(job.outputItemId);
        if (activeTab !== 'create' && activeTab !== 'edit') {
          setActiveTab('create');
        }
      }
    },
    [activeTab],
  );

  // Tab 3: Image-to-Prompt handler
  const handleSelectVisionFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('يرجى اختيار ملف صورة صالح للتحليل.');
      return;
    }
    setErrorMessage(null);
    if (visionPreviewUrl) {
      URL.revokeObjectURL(visionPreviewUrl);
    }
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    setVisionFile(file);
    setVisionPreviewUrl(url);
    setVisionResult(null);
  };

  const handleAnalyzeVisionImage = async () => {
    if (!visionFile || isAnalyzingVision) return;
    setErrorMessage(null);
    setIsAnalyzingVision(true);
    try {
      const base64 = await fileToNormalizedBase64(visionFile, 1280);
      const analysis = await analyzeImageToPrompt({
        imageBase64: base64,
        mimeType: 'image/jpeg',
        detailLevel: visionDetailLevel,
      });
      setVisionResult(analysis);
      showTransientNotice('تم تحليل الصورة واستخراج الوصف الهندسي بنجاح.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر تحليل الصورة حالياً.',
      );
    } finally {
      setIsAnalyzingVision(false);
    }
  };

  const handleApplyVisionToCreate = () => {
    if (!visionResult) return;
    setPrompt(visionResult.englishPrompt);
    if (visionResult.negativePrompt) {
      setNegativePrompt(visionResult.negativePrompt);
      setShowNegativeAccordion(true);
    }
    if (visionResult.suggestedAspect) {
      setAspectId(visionResult.suggestedAspect);
    }
    setActiveTab('create');
    showTransientNotice('تم نقل الوصف المستخرج والأبعاد إلى تبويب إنشاء الصورة.');
  };

  // Tab 4: Text-to-3D & Image-to-3D `.glb` handlers
  const handleSelect3dReferenceFile = async (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) {
      return;
    }
    setErrorMessage(null);
    try {
      const base64 = await fileToNormalizedBase64(file, 1024);
      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.push(previewUrl);
      if (ref3dPreviewUrl) {
        URL.revokeObjectURL(ref3dPreviewUrl);
      }
      setRef3dFile(file);
      setRef3dPreviewUrl(previewUrl);
      setRef3dBase64(base64);
    } catch {
      setErrorMessage('تعذر قراءة الصورة المرجعية للمجسم ثلاثي الأبعاد.');
    }
  };

  const handleClear3dReferenceFile = () => {
    if (ref3dPreviewUrl) {
      URL.revokeObjectURL(ref3dPreviewUrl);
    }
    setRef3dFile(null);
    setRef3dPreviewUrl(null);
    setRef3dBase64(null);
  };

  const get3dStageLabelAr = (stage: Studio3dProgressStage | null): string => {
    if (stage === 'preparing_image') return 'جاري تجهيز الصورة المرجعية...';
    if (stage === 'generating_3d') return 'جاري بناء المجسم ثلاثي الأبعاد وخامات PBR...';
    if (stage === 'downloading') return 'جاري تجهيز العارض...';
    return 'جاري تجهيز الصورة المرجعية...';
  };

  const handleGenerate3dModel = async () => {
    const cleanPrompt = prompt3d.trim();
    if (!cleanPrompt && !ref3dBase64) {
      setErrorMessage('يرجى كتابة وصف المجسم أو رفع صورة مرجعية أولاً.');
      return;
    }
    setErrorMessage(null);
    setIsGenerating3d(true);
    setStage3d('preparing_image');
    setStage3dPreviewDataUrl(ref3dPreviewUrl);

    if (model3dAbortRef.current) {
      try {
        model3dAbortRef.current.abort();
      } catch {
        /* ignore */
      }
    }
    const controller = new AbortController();
    model3dAbortRef.current = controller;

    try {
      const parsedSeed =
        seed3dInput.trim() !== '' && Number.isFinite(Number(seed3dInput.trim()))
          ? Math.max(0, Math.floor(Number(seed3dInput.trim())))
          : null;

      const res = await generateStudio3dModel({
        prompt: cleanPrompt || undefined,
        imageBase64: ref3dBase64 || undefined,
        seed: parsedSeed,
        ssCfgScale,
        slCfgScale,
        enhancePrompt: autoEnhance3d,
        signal: controller.signal,
        onStageChange: (nextStage, previewDataUrl) => {
          setStage3d(nextStage);
          if (previewDataUrl) {
            setStage3dPreviewDataUrl(previewDataUrl);
          }
        },
      });

      const objectUrl = URL.createObjectURL(res.glbBlob);
      objectUrlsRef.current.push(objectUrl);

      const newModel: Generated3dModelItem = {
        id: `glb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        blob: res.glbBlob,
        objectUrl,
        prompt: cleanPrompt || ref3dFile?.name || 'مجسم ثلاثي الأبعاد من صورة',
        seed: res.seed,
        ssCfgScale,
        slCfgScale,
        createdAt: Date.now(),
      };

      setModels3d((prev) => [newModel, ...prev]);
      setActive3dId(newModel.id);
      showTransientNotice('تم توليد المجسم ثلاثي الأبعاد (.glb) بنجاح.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذر توليد المجسم ثلاثي الأبعاد حالياً.',
      );
    } finally {
      if (model3dAbortRef.current === controller) {
        model3dAbortRef.current = null;
      }
      setIsGenerating3d(false);
      setStage3d(null);
      setStage3dPreviewDataUrl(null);
    }
  };

  const handleDownload3dGlb = (model: Generated3dModelItem) => {
    const stem = sanitizeStem(model.prompt.slice(0, 32) || 'nl_3d_model');
    const a = document.createElement('a');
    a.href = model.objectUrl;
    a.download = `${stem}.glb`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadImage = async (
    item: GeneratedSessionImage,
    format: ImageExportFormat = downloadFormat,
  ) => {
    setIsExporting(true);
    try {
      const convertedBlob = await convertImageBlobFormat(item.blob, format, 0.94);
      const ext =
        format === 'image/webp' ? 'webp' : format === 'image/jpeg' ? 'jpg' : 'png';
      const stem = sanitizeStem(item.prompt.slice(0, 32) || 'nl_ai_image');
      const url = URL.createObjectURL(convertedBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stem}_${item.width}x${item.height}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setErrorMessage('تعذر تصدير الصورة بالصيغة المطلوبة.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleUseAsReference = async (item: GeneratedSessionImage) => {
    try {
      const file = new File([item.blob], `reference_${item.id}.png`, {
        type: item.blob.type || 'image/png',
      });
      await addReferenceFiles([file], true);
      showTransientNotice('تمت إضافة الصورة كمرجع في تبويب تعديل ودمج الصور.');
    } catch {
      setErrorMessage('تعذر تحويل الصورة إلى مرجع.');
    }
  };

  const handleSendToBgRe = (item: GeneratedSessionImage) => {
    const file = new File([item.blob], `nl_ai_${item.id}.png`, {
      type: item.blob.type || 'image/png',
    });
    setPendingBgReHandoff({ file });
    openBgRe();
  };

  const handleSendToSubEditorialCover = (item: GeneratedSessionImage) => {
    const file = new File([item.blob], `nl_cover_${item.id}.png`, {
      type: item.blob.type || 'image/png',
    });
    setPendingEditorialCoverHandoff({ file });
    openSub();
  };

  const handleSendToAiVideo = (item: GeneratedSessionImage) => {
    const file = new File([item.blob], `nl_video_src_${item.id}.png`, {
      type: item.blob.type || 'image/png',
    });
    setPendingAiVideoHandoff({
      file,
      imageUrl: item.objectUrl,
      prompt: item.prompt,
      sourceStudio: 'aiImages',
      targetMode: 'i2v',
    });
    if (typeof appCtx.openAiVideo === 'function') {
      appCtx.openAiVideo();
    } else {
      syncCleanUrl({ page: 'aiVideo' });
    }
  };

  const handleSaveEnhancedToHistory = async (
    enhancedImageUrl: string,
    modelLabel: string,
  ) => {
    try {
      const res = await fetch(enhancedImageUrl);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(objUrl);
      const baseItem = enhanceTargetImage || activeImage;
      const newId = `enh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newItem: GeneratedSessionImage = {
        id: newId,
        objectUrl: objUrl,
        blob,
        prompt: baseItem?.prompt || 'صورة محسّنة بدقة 4K',
        negativePrompt: baseItem?.negativePrompt || '',
        aspectId: baseItem?.aspectId || aspectId,
        width: (baseItem?.width || currentAspectSpec.width) * 2,
        height: (baseItem?.height || currentAspectSpec.height) * 2,
        tierId: baseItem?.tierId || selectedTextTier,
        usedTierId: baseItem?.usedTierId || selectedTextTier,
        usedModelName: modelLabel,
        steps: baseItem?.steps ?? 20,
        guidance: baseItem?.guidance ?? 3.5,
        seed: baseItem?.seed ?? 0,
        elapsedMs: 0,
        createdAt: Date.now(),
        mode: 'image_edit',
        beforePreviewUrl: baseItem?.objectUrl,
      };
      setGallery((prev) => [newItem, ...prev]);
      setActiveImageId(newId);
      showTransientNotice(`تم حفظ النسخة المحسّنة (${modelLabel}) في سجل الجلسة.`);
    } catch {
      showTransientNotice('تم تحسين الصورة بنجاح، يمكنك تحميلها مباشرة.');
    }
  };

  const handleDeleteGalleryItem = (id: string) => {
    setGallery((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.objectUrl);
      }
      const next = prev.filter((i) => i.id !== id);
      if (activeImageId === id) {
        setActiveImageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleDownloadJobOutput = useCallback(
    (job: ImageGenerationJob) => {
      const target = gallery.find((item) => item.id === job.outputItemId);
      if (target) {
        void handleDownloadImage(
          target,
          target.isTransparentCutout ? 'image/png' : downloadFormat,
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [downloadFormat, gallery],
  );

  const tierLabelById = useCallback(
    (tierId: AiImageTierId) => {
      const spec = resolveUnifiedModelSpec(tierId);
      return resolvedCatalog.byId[spec.id]?.displayName || spec.name;
    },
    [resolvedCatalog.byId],
  );

  const clampedCurrentSteps = Math.max(
    currentTierSpec.steps.min,
    Math.min(currentTierSpec.steps.max, steps),
  );

  const renderModelRailCard = (
    model: ResolvedStudioModel,
    index: number,
    listLength: number,
    isDimmed: boolean,
  ) => {
    const isSelected = effectiveMultiModelMode
      ? effectiveSelectedMultiIds.includes(model.id)
      : activeTab === 'edit'
        ? selectedEditTier === model.id
        : selectedTextTier === model.id;
    const cooldownSec = queueSnapshot.cooldownRemainingByModel[model.id] ?? 0;

    return (
      <StudioModelRailCard
        key={model.id}
        model={model}
        isSelected={isSelected}
        isDimmed={isDimmed}
        isMultiModelMode={effectiveMultiModelMode}
        cooldownRemainingSec={cooldownSec}
        isAdminEditMode={isAdminUser && isAdminEditMode}
        canMoveUp={index > 0}
        canMoveDown={index < listLength - 1}
        isEditingThis={editingModelId === model.id}
        onSelect={() => handleSelectModelCard(model)}
        onMoveUp={() => handleMoveModel(model.id, model.tierGroup, 'up')}
        onMoveDown={() => handleMoveModel(model.id, model.tierGroup, 'down')}
        onStartEdit={() => setEditingModelId(model.id)}
        onSaveEdit={(customName, customDescAr) =>
          handleSaveModelOverride(model.id, customName, customDescAr)
        }
        onResetOverride={() => handleResetModelOverride(model.id)}
        onCancelEdit={() => setEditingModelId(null)}
        onHide={() => handleHideModel(model.id)}
      />
    );
  };

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="scroll"
      studioTone="aiImages"
      className="fixed inset-0 z-50 overflow-y-auto text-white selection:bg-white selection:text-black"
    >
      {/* Top Studio Header Bar */}
      <header className="nl-studio-glass-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="nl-studio-glass-surface flex h-10 w-10 items-center justify-center rounded-xl">
              <ImagePlus className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  AI Images — استوديو الصور والمجسمات الذكي
                </h1>
                <span className="rounded-md border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-zinc-100">
                  استوديو متكامل
                </span>
              </div>
              <p className="text-xs text-zinc-300">
                إنشاء صور سينمائية، تعديل ودمج المراجع، تحليل الصور إلى وصف، وتوليد مجسمات 3D بخصوصية تامة
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdminUser && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminEditMode((v) => !v);
                    setEditingModelId(null);
                  }}
                  aria-pressed={isAdminEditMode}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    isAdminEditMode
                      ? 'border-white bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                      : 'border-white/20 bg-white/[0.06] text-white hover:border-white/40 hover:bg-white/10'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>تخصيص الموديلات</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTrashBinModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-2 text-xs font-bold text-white transition hover:border-white/40 hover:bg-white/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    سلة الموديلات
                    {resolvedCatalog.hiddenModels.length > 0
                      ? ` (${resolvedCatalog.hiddenModels.length})`
                      : ''}
                  </span>
                </button>

                <div className="nl-studio-glass-surface hidden items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-zinc-200 xl:flex">
                  <ShieldCheck className="h-3.5 w-3.5 text-white" />
                  <span>أرشفة تلقائية مفعّلة للمسؤول</span>
                </div>

                <AdminHfTokenPoolPill />

                <button
                  type="button"
                  onClick={() => {
                    setAdminZeroGpuMode((prev) => {
                      const next = !prev;
                      try {
                        window.localStorage.setItem(
                          'nl_ai_images_admin_zero_mode',
                          next ? '1' : '0',
                        );
                      } catch {
                        /* ignore storage errors */
                      }
                      if (next) {
                        if (!ADMIN_ZEROGPU_MODEL_IDS.includes(selectedTextTier)) {
                          setSelectedTextTier('qwen_image_2_1');
                        }
                        if (!ADMIN_ZEROGPU_MODEL_IDS.includes(selectedEditTier)) {
                          setSelectedEditTier('qwen_image_2_1');
                        }
                        setSelectedMultiModelIds((ids) => {
                          const filtered = ids.filter((id) =>
                            ADMIN_ZEROGPU_MODEL_IDS.includes(id),
                          );
                          return filtered.length > 0 ? filtered : ['qwen_image_2_1'];
                        });
                      }
                      return next;
                    });
                  }}
                  aria-pressed={adminZeroGpuMode}
                  title="توجيه مهام Qwen 2.1 و MiniMax H3 و Ming 0.2 و Ideogram 4.6 عبر مجمع 14 رمز HF ZeroGPU"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    adminZeroGpuMode
                      ? 'border-amber-400 bg-amber-400 text-black shadow-[0_0_24px_rgba(251,191,36,0.45)]'
                      : 'border-white/20 bg-white/[0.06] text-white hover:border-amber-400/50 hover:bg-white/10'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Zero</span>
                  {adminZeroGpuMode && (
                    <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-extrabold">
                      14-HF
                    </span>
                  )}
                </button>
              </>
            )}

            <AdminArchiveDrawerButton toolScope="aiImages" />

            <button
              type="button"
              onClick={onClose}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white"
            >
              <span>العودة</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 7-Tab Navigation Bar */}
        <div className="mx-auto max-w-[1560px] px-4 pb-3 sm:px-6">
          <div
            role="tablist"
            aria-label="أقسام استوديو الصور الذكي"
            className="nl-studio-glass-panel flex flex-wrap items-center gap-1.5 rounded-2xl p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              onClick={() => setActiveTab('create')}
              className={`flex flex-1 min-w-[115px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'create'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>إنشاء صورة</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'edit'}
              onClick={() => setActiveTab('edit')}
              className={`flex flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'edit'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>تعديل ودمج الصور</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'creative_labs'}
              onClick={() => setActiveTab('creative_labs')}
              className={`flex flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'creative_labs'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>مختبرات إبداعية</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'vision'}
              onClick={() => setActiveTab('vision')}
              className={`flex flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'vision'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>تحليل صورة إلى وصف</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'model3d'}
              onClick={() => setActiveTab('model3d')}
              className={`flex flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'model3d'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>مجسمات 3D</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'vault'}
              onClick={() => setActiveTab('vault')}
              className={`flex flex-1 min-w-[100px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'vault'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>صوري</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'explore'}
              onClick={() => setActiveTab('explore')}
              className={`flex flex-1 min-w-[125px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'explore'
                  ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Explore / المعرض</span>
            </button>

            {isAdminUser && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'admin'}
                onClick={() => setActiveTab('admin')}
                className={`flex flex-1 min-w-[95px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  activeTab === 'admin'
                    ? 'bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
                    : 'border border-white/15 text-zinc-200 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>إدارة</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main
        className={`mx-auto px-4 py-5 pb-24 sm:px-6 ${
          activeTab === 'create' || activeTab === 'edit'
            ? 'max-w-[1560px]'
            : 'max-w-7xl'
        }`}
      >
        {/* Status / Error Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-red-500/60 bg-red-950/90 px-4 py-3 text-xs text-red-100 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
          >
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span className="leading-relaxed break-words">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="rounded-lg p-1 text-red-200 hover:bg-red-500/20 hover:text-white"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {noticeMessage && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-white/20 bg-[#09090b] px-4 py-2.5 text-xs text-zinc-200 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {/* =====================================================================
            TABS 1 & 2: 3-COLUMN WORKSTATION LAYOUT (Zero Endless Scrolling!)
            Right Rail (3 cols): Golden Primary Models
            Center Stage (6 cols): Preview + Thumbnail Strip + Prompt + Generate + Collapsible Settings
            Left Rail (3 cols): Extended / Experimental Dimmed Models
           ===================================================================== */}
        {(activeTab === 'create' || activeTab === 'edit') && (
          <div className="space-y-4">
            {/* Admin-Only Customization Control Bar */}
            {isAdminUser && isAdminEditMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/25 bg-[#09090b] px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-white">
                    <Shield className="h-3.5 w-3.5" />
                    <span>وضع تخصيص الموديلات للمسؤول</span>
                  </span>

                  <div className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-black/70 px-3 py-1.5">
                    <span className="text-xs font-semibold text-zinc-100">
                      السماح للزوار بالتوليد المتعدد (Multi-Model)
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={adminConfig.allowPublicMultiModel}
                      aria-label="السماح للزوار بالتوليد المتعدد"
                      onClick={handleToggleAllowPublicMultiModel}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition ${
                        adminConfig.allowPublicMultiModel
                          ? 'border-white bg-white'
                          : 'border-white/20 bg-zinc-900'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                          adminConfig.allowPublicMultiModel
                            ? '-translate-x-0.5 bg-black'
                            : '-translate-x-5 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {adminSaveStatus === 'saving' && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>جاري الحفظ للجميع...</span>
                    </span>
                  )}
                  {adminSaveStatus === 'saved' && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-zinc-100">
                      <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                      <span>تم الحفظ لجميع الزوار</span>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={adminSaveStatus === 'saving'}
                    onClick={() =>
                      void persistAdminConfig(
                        { ...adminConfig, updatedAt: Date.now() },
                        'تم حفظ التعديلات وتطبيقها لجميع الزوار.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                  >
                    <span>حفظ التعديلات</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* =================================================================
                  RIGHT RAIL (Start in RTL, Desktop lg:col-span-3): Golden Primary Models
                 ================================================================= */}
              <aside
                aria-label="الموديلات الأساسية"
                className="hidden lg:sticky lg:top-[144px] lg:col-span-3 lg:flex lg:max-h-[calc(100dvh-170px)] lg:flex-col rounded-2xl border border-white/12 bg-[#09090b] p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="min-w-0">
                    <h2 className="truncate text-xs font-bold text-white">
                      {activeTab === 'edit'
                        ? `موديلات التعديل (${visiblePrimaryModels.length})`
                        : `الموديلات الأساسية (${visiblePrimaryModels.length})`}
                    </h2>
                    <p className="text-[10px] text-zinc-400">
                      سباق مزودين متوازٍ • الأسرع والأدق
                    </p>
                  </div>

                  {canUseMultiModel && (
                    <button
                      type="button"
                      onClick={handleToggleMultiModelMode}
                      aria-pressed={effectiveMultiModelMode}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                        effectiveMultiModelMode
                          ? 'border-white bg-white text-black'
                          : 'border-white/15 bg-black text-zinc-200 hover:border-white/35 hover:text-white'
                      }`}
                    >
                      <CheckSquare className="h-3 w-3" />
                      <span>تحديد متعدد</span>
                    </button>
                  )}
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto pl-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.2)_transparent]">
                  {visiblePrimaryModels.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 bg-black/50 p-4 text-center text-[11px] text-zinc-400">
                      لا توجد موديلات أساسية ظاهرة حالياً.
                    </div>
                  ) : (
                    visiblePrimaryModels.map((model, idx) =>
                      renderModelRailCard(model, idx, visiblePrimaryModels.length, false),
                    )
                  )}
                </div>
              </aside>

              {/* =================================================================
                  CENTER MAIN STAGE (Desktop lg:col-span-6, Mobile FIRST order-1):
                  Preview Canvas + Comparison Thumbnails + Always-Visible Prompt & Generate + Collapsible Settings
                 ================================================================= */}
              <section className="order-1 space-y-4 lg:order-none lg:col-span-6">
                {/* 1. Preview Canvas Stage */}
                <div className="rounded-2xl border border-white/12 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-white" />
                      <h2 className="text-xs font-bold text-white">
                        مسرح العرض والمعاينة الفورية
                      </h2>
                      {(activeJobsCount > 0 || waitingJobsCount > 0) && activeImage && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-zinc-200">
                          {activeJobsCount > 0 && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>
                            {activeJobsCount > 0 ? `${activeJobsCount} قيد التنفيذ` : ''}
                            {activeJobsCount > 0 && waitingJobsCount > 0 ? ' · ' : ''}
                            {waitingJobsCount > 0 ? `${waitingJobsCount} بالانتظار` : ''}
                          </span>
                        </span>
                      )}
                    </div>

                    {activeImage && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeImage.isTransparentCutout && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Scissors className="h-3 w-3" />
                            <span>PNG شفاف</span>
                          </span>
                        )}
                        <span className="rounded-lg border border-white/10 bg-black px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                          {activeImage.width}×{activeImage.height} ({activeImage.aspectId})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSeedInput(String(activeImage.seed));
                            setIsSeedLocked(true);
                            showTransientNotice(
                              `تم تثبيت البذرة #${activeImage.seed} للتوليدات القادمة.`,
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2 py-0.5 font-mono text-[10px] text-zinc-200 hover:border-white/40 hover:text-white"
                          title="اضغط لتثبيت رقم البذرة (Seed)"
                        >
                          <Lock className="h-2.5 w-2.5" />
                          <span>#{activeImage.seed}</span>
                        </button>
                        <span
                          dir="auto"
                          className="rounded-lg border border-white/15 bg-black px-2 py-0.5 text-[10px] font-semibold text-zinc-100"
                        >
                          {activeImage.usedModelName || tierLabelById(activeImage.usedTierId)}
                        </span>
                        {isAdminUser && activeImage.usedProvider && (
                          <span
                            dir="ltr"
                            className="rounded-lg border border-white/20 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-zinc-200"
                          >
                            {activeImage.usedProvider}
                          </span>
                        )}
                        {isAdminUser && activeImage.authMode && (
                          <span
                            dir="ltr"
                            title="فتحة توكن Hugging Face المستخدمة في هذا التوليد"
                            className="rounded-lg border border-white/25 bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                          >
                            {activeImage.authMode.startsWith('token_pool_#')
                              ? `HF ${activeImage.authMode.replace('token_pool_', '')}`
                              : activeImage.authMode === 'anonymous_fallback'
                                ? 'HF · Fallback'
                                : activeImage.authMode === 'primary'
                                  ? 'HF · Primary'
                                  : `HF · ${activeImage.authMode}`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {!activeImage && latestActiveJob ? (
                    <GenerationProgressCard
                      stage={
                        latestActiveJob.status === 'cutting_bg'
                          ? 'cutting_bg'
                          : latestActiveJob.elapsedMs < 900 && autoEnhancePrompt
                            ? 'enhancing'
                            : 'generating'
                      }
                      elapsedMs={latestActiveJob.elapsedMs}
                      tier={resolveUnifiedModelSpec(latestActiveJob.modelId)}
                      isSignedIn={Boolean(signedInUserId)}
                      transparentBg={latestActiveJob.transparentBg}
                      onCancel={() => handleCancelJob(latestActiveJob.id)}
                    />
                  ) : !activeImage ? (
                    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/70 p-6 text-center">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#09090b]">
                        <ImagePlus className="h-5 w-5 text-zinc-300" />
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        اكتب وصفاً بصرياً واضغط &quot;توليد الصورة الآن&quot;
                      </h3>
                      <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-400">
                        اختر موديلك من القائمتين الجانبيتين أو شغّل عدة موديلات بالتوازي لمقارنة النتائج مباشرة في مسرح العرض.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Interactive Before/After Split Slider when viewing an edited image with a reference */}
                      {activeImage.beforePreviewUrl && showBeforeAfterCompare ? (
                        <div className="space-y-2">
                          <div className="relative flex max-h-[440px] min-h-[280px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black select-none">
                            <img
                              src={activeImage.objectUrl}
                              alt="بعد التعديل"
                              className="max-h-[420px] w-auto object-contain"
                            />
                            <div
                              className="absolute inset-0 flex items-center justify-center overflow-hidden bg-black/40"
                              style={{
                                clipPath: `inset(0 ${100 - splitComparePercent}% 0 0)`,
                              }}
                            >
                              <img
                                src={activeImage.beforePreviewUrl}
                                alt="قبل التعديل"
                                className="max-h-[420px] w-auto object-contain"
                              />
                            </div>
                            <div className="pointer-events-none absolute top-3 right-3 rounded-md border border-white/20 bg-black/80 px-2 py-0.5 text-[10px] font-bold text-white">
                              المرجع الأصلي (قبل)
                            </div>
                            <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/20 bg-white px-2 py-0.5 text-[10px] font-bold text-black">
                              النتيجة (بعد)
                            </div>
                          </div>

                          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/60 px-3 py-2">
                            <span className="text-[11px] font-semibold text-zinc-300">
                              مقارنة قبل / بعد
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={splitComparePercent}
                              onChange={(e) =>
                                setSplitComparePercent(Number(e.target.value))
                              }
                              aria-label="شريط مقارنة قبل وبعد التعديل"
                              className="flex-1 accent-white"
                            />
                            <button
                              type="button"
                              onClick={() => setShowBeforeAfterCompare(false)}
                              className="rounded-lg border border-white/15 bg-black px-2 py-1 text-[10px] text-zinc-300 hover:border-white/35 hover:text-white"
                            >
                              عرض النتيجة فقط
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`group relative flex max-h-[440px] min-h-[280px] items-center justify-center overflow-hidden rounded-xl border border-white/15 ${
                            activeImage.isTransparentCutout
                              ? 'bg-[radial-gradient(#3f3f46_1px,transparent_1px)] [background-size:14px_14px] bg-zinc-950'
                              : 'bg-black'
                          }`}
                        >
                          <img
                            src={activeImage.objectUrl}
                            alt={activeImage.prompt}
                            className="max-h-[420px] w-auto object-contain"
                          />
                          {activeImage.beforePreviewUrl && (
                            <button
                              type="button"
                              onClick={() => setShowBeforeAfterCompare(true)}
                              className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white hover:bg-black"
                            >
                              <Layers className="h-3.5 w-3.5" />
                              <span>مقارنة قبل/بعد</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLightboxImage(activeImage)}
                            className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:border-white hover:bg-black"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>تكبير</span>
                          </button>
                        </div>
                      )}

                      {/* Compact Action Bar: Download + Publish + Cross-Tool Handoffs */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label="صيغة تحميل الصورة"
                            value={downloadFormat}
                            onChange={(e) =>
                              setDownloadFormat(e.target.value as ImageExportFormat)
                            }
                            className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-[11px] font-semibold text-white focus:border-white focus:outline-none"
                          >
                            <option value="image/png">PNG</option>
                            <option value="image/webp">WebP</option>
                            <option value="image/jpeg">JPG</option>
                          </select>

                          <button
                            type="button"
                            disabled={isExporting}
                            onClick={() =>
                              void handleDownloadImage(activeImage, downloadFormat)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>تحميل</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={publishingImageId === activeImage.id}
                            onClick={() => void handleTogglePublishActiveImage(activeImage)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                              activeImage.isPublic
                                ? 'bg-white text-black hover:bg-zinc-200'
                                : 'border border-white/20 bg-[#09090b] text-white hover:border-white hover:bg-white/10'
                            }`}
                          >
                            {publishingImageId === activeImage.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : activeImage.isPublic ? (
                              <Globe className="h-3 w-3" />
                            ) : (
                              <Compass className="h-3 w-3" />
                            )}
                            <span>{activeImage.isPublic ? 'منشورة' : 'نشر بالمعرض'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleUseAsReference(activeImage)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#09090b] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>كمرجع</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSendToBgRe(activeImage)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#09090b] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                          >
                            <Scissors className="h-3 w-3" />
                            <span>BG RE</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSendToSubEditorialCover(activeImage)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#09090b] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                          >
                            <Clapperboard className="h-3 w-3" />
                            <span>غلاف Sub</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setEnhanceTargetImage(activeImage)}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-400/40 bg-purple-500/15 px-2.5 py-1.5 text-[11px] font-bold text-purple-200 transition hover:border-purple-300 hover:bg-purple-500/25"
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>تحسين الدقة / ترميم الوجه</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSendToAiVideo(activeImage)}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-bold text-indigo-200 transition hover:border-indigo-300 hover:bg-indigo-500/25"
                          >
                            <Wand2 className="h-3 w-3" />
                            <span>تحريك إلى فيديو</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Compact Horizontal Session Comparison Thumbnail Strip */}
                  {gallery.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-3">
                      <div className="mb-2 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-zinc-200">
                          نتائج الجلسة والمقارنة الفورية ({gallery.length})
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          اضغط للمقارنة بين الموديلات
                        </span>
                      </div>

                      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.2)_transparent]">
                        {gallery.map((item) => {
                          const isCurrent = activeImage?.id === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`group relative w-24 shrink-0 overflow-hidden rounded-xl border bg-black transition ${
                                isCurrent
                                  ? 'border-white ring-1 ring-white'
                                  : 'border-white/12 hover:border-white/35'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setActiveImageId(item.id)}
                                className="block aspect-square w-full overflow-hidden"
                              >
                                <img
                                  src={item.objectUrl}
                                  alt={item.prompt}
                                  className="h-full w-full object-cover transition group-hover:scale-105"
                                />
                              </button>
                              <div className="flex items-center justify-between gap-1 bg-black/90 px-1.5 py-1 text-[9px] text-zinc-300">
                                <span
                                  dir="auto"
                                  className="truncate font-semibold"
                                  title={item.usedModelName || tierLabelById(item.usedTierId)}
                                >
                                  {item.usedModelName || tierLabelById(item.usedTierId)}
                                </span>
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImage(item)}
                                    className="rounded p-0.5 text-zinc-400 hover:bg-white/15 hover:text-white"
                                    aria-label="معاينة الصورة"
                                  >
                                    <Eye className="h-2.5 w-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGalleryItem(item.id)}
                                    className="rounded p-0.5 text-zinc-400 hover:bg-white/15 hover:text-white"
                                    aria-label="حذف الصورة"
                                  >
                                    <Trash2 className="h-2.5 w-2.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Always-Visible Prompt + Primary Generate Bar + Collapsible Settings Drawer */}
                <div className="rounded-2xl border border-white/12 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="ai-images-prompt-input"
                      className="text-xs font-bold text-white"
                    >
                      {activeTab === 'edit'
                        ? 'وصف التعديل أو الدمج المطلوب (بالعربية أو الإنجليزية)'
                        : 'وصف الصورة المطلوبة (بالعربية أو الإنجليزية)'}
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleOpenSavePromptPopover}
                        disabled={!prompt.trim()}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10 disabled:opacity-40"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>حفظ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowSavedPromptsDrawer(true);
                          void loadSavedPrompts();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                      >
                        <Bookmark className="h-3 w-3" />
                        <span>المحفوظة</span>
                        {savedPrompts.length > 0 && (
                          <span className="rounded bg-white/15 px-1 font-mono text-[10px] text-white">
                            {savedPrompts.length}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleEnhancePromptPreview()}
                        disabled={isEnhancingText || !prompt.trim()}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10 disabled:opacity-40"
                      >
                        {isEnhancingText ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Wand2 className="h-3 w-3" />
                        )}
                        <span>توسيع الوصف</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Save Prompt Name Popover */}
                  {showSavePromptPopover && (
                    <div className="mb-2.5 space-y-2 rounded-xl border border-white/20 bg-black/90 p-3 shadow-[0_14px_30px_rgba(0,0,0,0.85)]">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                        <span className="inline-flex items-center gap-1.5">
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          <span>تسمية البرومبت لحفظه</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSavePromptPopover(false)}
                          aria-label="إغلاق نافذة الحفظ"
                          className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={savePromptTitle}
                          onChange={(e) => setSavePromptTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleConfirmSavePrompt();
                            }
                          }}
                          placeholder="مثال: بورتريه سينمائي ليلي"
                          maxLength={120}
                          className="flex-1 rounded-lg border border-white/15 bg-[#09090b] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSavingPrompt || !savePromptTitle.trim()}
                          onClick={() => void handleConfirmSavePrompt()}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:opacity-40"
                        >
                          {isSavingPrompt && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>حفظ</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Preserved Prompt Box with 1-Click Quick Clear (x) Button */}
                  <div className="relative">
                    <textarea
                      id="ai-images-prompt-input"
                      data-nl-input="ai-images-prompt"
                      rows={3}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder={
                        activeTab === 'edit'
                          ? 'مثال: اجعل الإضاءة سينمائية داكنة بأسلوب النوير مع الحفاظ على ملامح الشخصية...'
                          : 'مثال: بورتريه سينمائي لشاعر عربي في مكتبة كلاسيكية مضاءة بالشموع، تفاصيل دقيقة جداً...'
                      }
                      className="w-full rounded-xl border border-white/15 bg-black p-3 pl-9 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                    />
                    {prompt.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPrompt('')}
                        aria-label="مسح الوصف"
                        title="مسح الوصف"
                        className="absolute top-2.5 left-2.5 flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-zinc-950/90 text-zinc-400 transition hover:border-white/40 hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Active Selected Model(s) Summary Pill */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-zinc-400">
                        {effectiveMultiModelMode ? 'الموديلات المحددة:' : 'الموديل النشط:'}
                      </span>
                      {effectiveMultiModelMode ? (
                        effectiveSelectedMultiIds.map((id) => (
                          <span
                            key={id}
                            dir="auto"
                            className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/[0.08] px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            <span>{tierLabelById(id)}</span>
                            {effectiveSelectedMultiIds.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedMultiModelIds((prev) =>
                                    prev.filter((mId) => mId !== id),
                                  )
                                }
                                aria-label={`إزالة ${tierLabelById(id)}`}
                                className="text-zinc-300 hover:text-white"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </span>
                        ))
                      ) : (
                        <span
                          dir="auto"
                          className="rounded-md border border-white/20 bg-white/[0.08] px-2 py-0.5 text-[10px] font-bold text-white"
                        >
                          {tierLabelById(currentTierSpec.id)}
                        </span>
                      )}

                      {isAdminUser && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setIsTempKeysModalOpen(true)}
                            title="إدارة مفاتيح التجربة المؤقتة للمزودين (للأدمن فقط)"
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md transition ${
                              activeTempKeyCount > 0
                                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100 hover:border-emerald-300/70 hover:bg-emerald-500/25'
                                : 'border-white/20 bg-white/[0.05] text-zinc-200 hover:border-white/40 hover:bg-white/[0.12] hover:text-white'
                            }`}
                          >
                            <KeyRound className="h-3 w-3 shrink-0" />
                            <span>مفاتيح مؤقتة</span>
                            {activeTempKeyCount > 0 && (
                              <span className="rounded-full bg-emerald-400/25 px-1.5 py-0.2 font-mono text-[9px] text-emerald-100">
                                {activeTempKeyCount}
                              </span>
                            )}
                          </button>
                          {activeTempKeyCount > 0 && (
                            <button
                              type="button"
                              onClick={clearAllAdminTempKeys}
                              aria-label="مسح جميع المفاتيح المؤقتة"
                              title="مسح جميع المفاتيح المؤقتة"
                              className="flex h-5 w-5 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-zinc-300 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {effectiveMultiModelMode && effectiveSelectedMultiIds.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMultiModelIds([
                            activeTab === 'edit' ? selectedEditTier : selectedTextTier,
                          ])
                        }
                        className="text-[10px] font-semibold text-zinc-400 hover:text-white"
                      >
                        تحديد موديل واحد فقط
                      </button>
                    )}
                  </div>

                  {/* Inline High-Contrast Error Banner right above Generate Action Bar */}
                  {errorMessage && (
                    <div
                      ref={errorBoxRef}
                      role="alert"
                      className="mt-3 flex items-start justify-between gap-2.5 rounded-xl border border-red-500/60 bg-red-950/90 px-3.5 py-2.5 text-xs text-red-100"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-red-400" />
                        <span className="leading-relaxed break-words">{errorMessage}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setErrorMessage(null)}
                        className="shrink-0 rounded-md p-0.5 text-red-200 hover:bg-red-500/20 hover:text-white"
                        aria-label="إغلاق رسالة الخطأ"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Primary Action Bar: Generate Button + Collapsible Settings Toggle Pill */}
                  <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-stretch">
                    <button
                      type="button"
                      data-nl-action="ai-images.generate"
                      onClick={handleGenerateImage}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black shadow-[0_14px_30px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {effectiveMultiModelMode && effectiveSelectedMultiIds.length > 1
                          ? `توليد عبر ${effectiveSelectedMultiIds.length} موديلات`
                          : activeTab === 'edit'
                            ? 'تطبيق التعديل وتوليد الصورة'
                            : 'توليد الصورة الآن'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsSettingsDrawerOpen((v) => !v)}
                      aria-expanded={isSettingsDrawerOpen}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                        isSettingsDrawerOpen
                          ? 'border-white bg-white/12 text-white'
                          : 'border-white/15 bg-black text-zinc-200 hover:border-white/35 hover:text-white'
                      }`}
                    >
                      <Settings2 className="h-4 w-4 shrink-0" />
                      <span>الإعدادات والخيارات</span>
                      <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-200">
                        {aspectId} · {clampedCurrentSteps} خطوة
                        {transparentBg ? ' · PNG' : ''}
                        {selectedStyleChipIds.length > 0
                          ? ` · ${selectedStyleChipIds.length} نمط`
                          : ''}
                      </span>
                      {isSettingsDrawerOpen ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                      )}
                    </button>
                  </div>

                  {/* Smooth Collapsible Settings Drawer */}
                  {isSettingsDrawerOpen && (
                    <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
                      {/* Reference Images Uploader (Auto-expanded on Edit tab or when supported) */}
                      {maxSelectedReferenceImages > 0 && (
                        <div className="rounded-xl border border-white/10 bg-black/60 p-3.5">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">
                              {references.length} / {maxSelectedReferenceImages} صور مرجعية
                              {activeTab === 'create' ? ' (اختياري للتعديل والدمج)' : ''}
                            </span>
                            {references.length < maxSelectedReferenceImages && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setShowUploadPicker(true)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white hover:text-white"
                                >
                                  <FolderOpen className="h-3 w-3" />
                                  <span>من صوري</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => refUploadInputRef.current?.click()}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-white hover:border-white/30 hover:bg-white/10"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>إضافة مرجع</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <input
                            ref={refUploadInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files) {
                                void addReferenceFiles(e.target.files);
                              }
                              e.target.value = '';
                            }}
                          />

                          {references.length === 0 ? (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingRef(true);
                              }}
                              onDragLeave={() => setIsDraggingRef(false)}
                              onDrop={(e) => {
                                e.preventDefault();
                                setIsDraggingRef(false);
                                if (e.dataTransfer.files) {
                                  void addReferenceFiles(e.dataTransfer.files);
                                }
                              }}
                              onClick={() => refUploadInputRef.current?.click()}
                              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-4 text-center transition ${
                                isDraggingRef
                                  ? 'border-white bg-white/10'
                                  : 'border-white/20 bg-black/60 hover:border-white/40 hover:bg-white/[0.03]'
                              }`}
                            >
                              <Upload className="mb-1.5 h-5 w-5 text-zinc-300" />
                              <p className="text-xs font-medium text-white">
                                اسحب وأفلت حتى {maxSelectedReferenceImages} صور مرجعية هنا أو اضغط للاختيار
                              </p>
                              <p className="mt-1 text-[10.5px] text-zinc-400">
                                يدعم الموديل المحدد تعديل ودمج الصور المرجعية مع مقارنة قبل/بعد
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                              {references.map((slot, index) => (
                                <div
                                  key={slot.id}
                                  className="group relative aspect-square overflow-hidden rounded-xl border border-white/15 bg-black"
                                >
                                  <img
                                    src={slot.previewUrl}
                                    alt={`مرجع ${index + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/80 px-2 py-1 text-[10px] text-zinc-200">
                                    <span>مرجع #{index + 1}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveReference(slot.id)}
                                      className="rounded p-0.5 text-zinc-300 hover:bg-white/20 hover:text-white"
                                      aria-label="حذف المرجع"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}

                              {references.length < maxSelectedReferenceImages && (
                                <button
                                  type="button"
                                  onClick={() => refUploadInputRef.current?.click()}
                                  className="flex aspect-square flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/60 text-xs text-zinc-400 transition hover:border-white/40 hover:text-white"
                                >
                                  <Plus className="mb-1 h-4 w-4" />
                                  <span>إضافة صورة</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Enhance Prompt & Transparent PNG Cutout Toggles */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-white" />
                            <div>
                              <div className="text-[11px] font-semibold text-white">
                                تحسين وترجمة الوصف تلقائياً
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                يوسّع الوصف العربي لإخراج احترافي
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={autoEnhancePrompt}
                            onClick={() => setAutoEnhancePrompt((v) => !v)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition ${
                              autoEnhancePrompt
                                ? 'border-white bg-white'
                                : 'border-white/20 bg-zinc-900'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                                autoEnhancePrompt
                                  ? '-translate-x-0.5 bg-black'
                                  : '-translate-x-5 bg-zinc-400'
                              }`}
                            />
                          </button>
                        </div>

                        {currentTierSpec.supportsTransparentBg && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <Scissors className="h-3.5 w-3.5 shrink-0 text-white" />
                              <div>
                                <div className="text-[11px] font-semibold text-white">
                                  خلفية شفافة PNG
                                </div>
                                <div className="text-[10px] text-zinc-400">
                                  تفريغ تلقائي للخلفية بالمتصفح
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-label="خلفية شفافة PNG"
                              aria-checked={transparentBg}
                              onClick={() => setTransparentBg((v) => !v)}
                              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition ${
                                transparentBg
                                  ? 'border-white bg-white'
                                  : 'border-white/20 bg-zinc-900'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                                  transparentBg
                                    ? '-translate-x-0.5 bg-black'
                                    : '-translate-x-5 bg-zinc-400'
                                }`}
                              />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Quick Style Chips */}
                      <div>
                        <div className="mb-2 text-xs font-semibold text-zinc-200">
                          الأنماط البصرية السريعة
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {AI_IMAGE_STYLE_CHIPS.map((chip) => {
                            const active = selectedStyleChipIds.includes(chip.id);
                            return (
                              <button
                                key={chip.id}
                                type="button"
                                onClick={() => handleToggleStyleChip(chip.id)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                                  active
                                    ? 'border-white bg-white text-black'
                                    : 'border-white/15 bg-black text-zinc-300 hover:border-white/35 hover:text-white'
                                }`}
                              >
                                {chip.labelAr}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Aspect Ratio Presets */}
                      <div>
                        <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-200">
                          <span>أبعاد الصورة ونسبة العرض</span>
                          <span className="font-mono text-[11px] text-zinc-400">
                            {currentAspectSpec.width}×{currentAspectSpec.height}px
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {AI_IMAGE_ASPECT_PRESETS.map((preset) => {
                            const active = aspectId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setAspectId(preset.id)}
                                className={`flex flex-col items-center justify-center rounded-xl border py-2 text-center transition ${
                                  active
                                    ? 'border-white bg-white font-bold text-black'
                                    : 'border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
                                }`}
                              >
                                <span className="text-xs font-bold">{preset.ratioLabel}</span>
                                <span
                                  className={`mt-0.5 text-[10px] ${
                                    active ? 'text-zinc-800' : 'text-zinc-400'
                                  }`}
                                >
                                  {preset.labelAr}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Negative Prompt (when supported by selected model(s)) */}
                      {anySelectedSupportsNegativePrompt && (
                        <div className="border-t border-white/10 pt-3">
                          <button
                            type="button"
                            onClick={() => setShowNegativeAccordion((v) => !v)}
                            className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
                          >
                            <span>استبعاد عناصر من الصورة (Negative Prompt)</span>
                            {showNegativeAccordion ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </button>
                          {showNegativeAccordion && (
                            <div className="mt-2">
                              <input
                                type="text"
                                value={negativePrompt}
                                onChange={(e) => setNegativePrompt(e.target.value)}
                                placeholder="مثال: تشويش، نصوص مشوهة، علامة مائية، إضاءة باهتة..."
                                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Advanced Sliders (Steps / CFG Scale / Seed) */}
                      <div className="border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() => setShowAdvancedAccordion((v) => !v)}
                          className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Sliders className="h-3.5 w-3.5" />
                            <span>
                              {currentTierSpec.supportsGuidance
                                ? 'إعدادات متقدمة (Steps / CFG Scale / Seed)'
                                : 'إعدادات متقدمة (Steps / Seed)'}
                            </span>
                          </span>
                          {showAdvancedAccordion ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>

                        {showAdvancedAccordion && (
                          <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-black/60 p-3">
                            <div>
                              <div className="mb-1 flex justify-between text-[11px] text-zinc-300">
                                <span>
                                  عدد خطوات المعالجة (Steps: {currentTierSpec.steps.min}–{currentTierSpec.steps.max})
                                </span>
                                <span className="font-mono font-bold text-white">
                                  {clampedCurrentSteps}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={currentTierSpec.steps.min}
                                max={currentTierSpec.steps.max}
                                value={clampedCurrentSteps}
                                onChange={(e) => setSteps(Number(e.target.value))}
                                className="w-full accent-white"
                              />
                            </div>

                            {currentTierSpec.supportsGuidance && (
                              <div>
                                <div className="mb-1 flex justify-between text-[11px] text-zinc-300">
                                  <span>قوة الالتزام بالوصف (CFG Scale: 1.0–12.0)</span>
                                  <span className="font-mono font-bold text-white">
                                    {Math.max(1.0, Math.min(12.0, guidance)).toFixed(1)}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={1.0}
                                  max={12.0}
                                  step={0.5}
                                  value={Math.max(1.0, Math.min(12.0, guidance))}
                                  onChange={(e) => setGuidance(Number(e.target.value))}
                                  className="w-full accent-white"
                                />
                              </div>
                            )}

                            <div>
                              <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-300">
                                <span>رقم البذرة البصرية (Seed)</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setIsSeedLocked((v) => !v)}
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                      isSeedLocked
                                        ? 'border-white bg-white text-black'
                                        : 'border-white/15 bg-black text-zinc-300 hover:border-white/35'
                                    }`}
                                  >
                                    <Lock className="h-2.5 w-2.5" />
                                    <span>
                                      {isSeedLocked ? 'البذرة مثبتة' : 'تثبيت البذرة'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleRandomizeSeed}
                                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black px-2 py-0.5 text-[10px] text-zinc-300 hover:border-white/35 hover:text-white"
                                  >
                                    <RefreshCw className="h-2.5 w-2.5" />
                                    <span>بذرة عشوائية</span>
                                  </button>
                                </div>
                              </div>
                              <input
                                type="number"
                                min={0}
                                value={seedInput}
                                onChange={(e) => setSeedInput(e.target.value)}
                                placeholder="اتركه فارغاً لتوليد عشوائي متجدد"
                                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-1.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-white focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* =================================================================
                  LEFT RAIL (End in RTL, Desktop lg:col-span-3): Dimmed Extended Models
                 ================================================================= */}
              <aside
                aria-label="موديلات إضافية وتجريبية"
                className="hidden lg:sticky lg:top-[144px] lg:col-span-3 lg:flex lg:max-h-[calc(100dvh-170px)] lg:flex-col rounded-2xl border border-white/[0.08] bg-[#09090b]/85 p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="min-w-0">
                    <h2 className="truncate text-xs font-bold text-zinc-200">
                      موديلات إضافية وتجريبية ({visibleExtendedModels.length})
                    </h2>
                    <p className="text-[10px] text-zinc-500">
                      تعمل بأرصدة مجتمعية أو ZeroGPU
                    </p>
                  </div>
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto pl-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]">
                  {visibleExtendedModels.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 bg-black/40 p-4 text-center text-[11px] text-zinc-500">
                      لا توجد موديلات إضافية ظاهرة حالياً.
                    </div>
                  ) : (
                    visibleExtendedModels.map((model, idx) =>
                      renderModelRailCard(model, idx, visibleExtendedModels.length, true),
                    )
                  )}
                </div>
              </aside>

              {/* =================================================================
                  MOBILE (< 1024px) COMPACT TABBED MODEL PICKER (Rendered AFTER Center Stage)
                 ================================================================= */}
              <section className="order-2 rounded-2xl border border-white/12 bg-[#09090b] p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.95)] lg:hidden">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-white/12 bg-black p-1">
                    <button
                      type="button"
                      onClick={() => setMobileModelTab('primary')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        mobileModelTab === 'primary'
                          ? 'bg-white text-black'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      الأساسية ({visiblePrimaryModels.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileModelTab('extended')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        mobileModelTab === 'extended'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      الإضافية ({visibleExtendedModels.length})
                    </button>
                  </div>

                  {canUseMultiModel && (
                    <button
                      type="button"
                      onClick={handleToggleMultiModelMode}
                      aria-pressed={effectiveMultiModelMode}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        effectiveMultiModelMode
                          ? 'border-white bg-white text-black'
                          : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
                      }`}
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>تحديد متعدد</span>
                    </button>
                  )}
                </div>

                <div className="grid max-h-[380px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                  {mobileModelTab === 'primary'
                    ? visiblePrimaryModels.map((model, idx) =>
                        renderModelRailCard(
                          model,
                          idx,
                          visiblePrimaryModels.length,
                          false,
                        ),
                      )
                    : visibleExtendedModels.map((model, idx) =>
                        renderModelRailCard(
                          model,
                          idx,
                          visibleExtendedModels.length,
                          true,
                        ),
                      )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* =====================================================================
            TAB 3: تحليل صورة إلى وصف (Image-to-Prompt Reverse Engineering)
           ===================================================================== */}
        {activeTab === 'vision' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-bold text-white">
                    رفع صورة لاستخراج وصف التوليد البصري (Image-to-Prompt)
                  </h2>
                  <ScanSearch className="h-4 w-4 text-white" />
                </div>

                <input
                  ref={visionUploadInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSelectVisionFile(f);
                    e.target.value = '';
                  }}
                />

                {!visionPreviewUrl ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleSelectVisionFile(f);
                    }}
                    onClick={() => visionUploadInputRef.current?.click()}
                    className="flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/60 p-6 text-center transition hover:border-white/40 hover:bg-white/[0.03]"
                  >
                    <Upload className="mb-3 h-6 w-6 text-zinc-300" />
                    <p className="text-xs font-bold text-white">
                      اسحب وأفلت أي صورة أو عمل فني هنا أو اضغط للاختيار
                    </p>
                    <p className="mt-1.5 text-[11px] text-zinc-400">
                      يستخرج الإضاءة، العدسة، التكوين، الألوان، والوصف الإنجليزي والعربي الكامل لإعادة توليدها
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative flex max-h-[300px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black">
                      <img
                        src={visionPreviewUrl}
                        alt="الصورة المراد تحليلها"
                        className="max-h-[280px] w-auto object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => visionUploadInputRef.current?.click()}
                        className="absolute bottom-2.5 left-2.5 rounded-lg border border-white/20 bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:border-white"
                      >
                        تغيير الصورة
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4">
                  <label className="mb-2 block text-xs font-semibold text-zinc-200">
                    مستوى عمق التحليل البصري
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVisionDetailLevel('cinema_pro')}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        visionDetailLevel === 'cinema_pro'
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      تحليل سينمائي شامل
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisionDetailLevel('concise')}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        visionDetailLevel === 'concise'
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      وصف مختصر ومركز
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!visionFile || isAnalyzingVision}
                  onClick={() => void handleAnalyzeVisionImage()}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-black shadow-[0_14px_30px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200 disabled:opacity-40"
                >
                  {isAnalyzingVision ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>جاري قراءة التكوين البصري واستخراج الوصف...</span>
                    </>
                  ) : (
                    <>
                      <ScanSearch className="h-4 w-4" />
                      <span>تحليل الصورة واستخراج الوصف</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            <section className="space-y-5 lg:col-span-7">
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                {!visionResult ? (
                  <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/60 p-8 text-center">
                    <ScanSearch className="mb-3 h-8 w-8 text-zinc-400" />
                    <h3 className="text-sm font-bold text-white">
                      نتائج الهندسة العكسية للصورة ستظهر هنا
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                      ارفع أي صورة على اليمين واضغط "تحليل الصورة واستخراج الوصف" للحصول على الوصف الإنجليزي الاحترافي، الملخص العربي، العناصر المستبعدة، والأبعاد المقترحة.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          البطاقة الهندسية المستخرجة من الصورة
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          الأبعاد المقترحة: {visionResult.suggestedAspect}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyVisionToCreate}
                        className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>توليد صورة مشابهة</span>
                      </button>
                    </div>

                    {/* English Generation Prompt */}
                    <div className="rounded-xl border border-white/10 bg-black p-3.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-bold text-white">
                          وصف التوليد الدقيق (English Prompt)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              visionResult.englishPrompt,
                            );
                            showTransientNotice('تم نسخ الوصف الإنجليزي.');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-zinc-200 hover:border-white/35"
                        >
                          <Copy className="h-3 w-3" />
                          <span>نسخ</span>
                        </button>
                      </div>
                      <p
                        dir="ltr"
                        className="text-left font-mono text-xs leading-relaxed text-zinc-200"
                      >
                        {visionResult.englishPrompt}
                      </p>
                    </div>

                    {/* Arabic Summary */}
                    {visionResult.arabicSummary && (
                      <div className="rounded-xl border border-white/10 bg-black p-3.5">
                        <span className="mb-1 block text-xs font-bold text-white">
                          الملخص البصري بالعربية
                        </span>
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {visionResult.arabicSummary}
                        </p>
                      </div>
                    )}

                    {/* Negative Prompt */}
                    {visionResult.negativePrompt && (
                      <div className="rounded-xl border border-white/10 bg-black p-3.5">
                        <span className="mb-1 block text-xs font-bold text-zinc-300">
                          العناصر المستبعدة المقترحة (Negative Prompt)
                        </span>
                        <p
                          dir="ltr"
                          className="text-left font-mono text-[11px] text-zinc-400"
                        >
                          {visionResult.negativePrompt}
                        </p>
                      </div>
                    )}

                    {/* Style Tags */}
                    {visionResult.styleTags.length > 0 && (
                      <div>
                        <span className="mb-2 block text-xs font-semibold text-zinc-300">
                          الوسوم الفنية المكتشفة
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {visionResult.styleTags.map((tag, i) => (
                            <span
                              key={`${tag}_${i}`}
                              className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] text-zinc-200"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* =====================================================================
            TAB 4: مجسمات 3D (Text-to-3D & Image-to-3D `.glb` Studio + Orbit Viewer)
           ===================================================================== */}
        {activeTab === 'model3d' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-bold text-white">
                    توليد مجسم ثلاثي الأبعاد (.glb) من النص أو الصورة
                  </h2>
                  <Box className="h-4 w-4 text-white" />
                </div>

                {/* Optional Reference Image Upload (Image-to-3D) */}
                <div className="mb-3 rounded-xl border border-white/10 bg-black/60 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-zinc-200">
                      صورة مرجعية اختيارية (تحويل صورة إلى 3D)
                    </span>
                    <button
                      type="button"
                      onClick={() => ref3dUploadInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-white transition hover:border-white/30 hover:bg-white/10"
                    >
                      <Upload className="h-3 w-3" />
                      <span>{ref3dPreviewUrl ? 'تغيير الصورة' : 'رفع صورة'}</span>
                    </button>
                  </div>

                  <input
                    ref={ref3dUploadInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      if (picked) void handleSelect3dReferenceFile(picked);
                      e.target.value = '';
                    }}
                  />

                  {ref3dPreviewUrl ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/15 bg-black p-2">
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <img
                          src={ref3dPreviewUrl}
                          alt="صورة مرجعية للتحويل إلى مجسم 3D"
                          className="h-12 w-12 shrink-0 rounded-lg border border-white/15 bg-white object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-semibold text-white">
                            {ref3dFile?.name || 'صورة مرجعية جاهزة'}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            سيتم تحويل هذه الصورة مباشرة إلى مجسم GLB بخامات PBR
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleClear3dReferenceFile}
                        aria-label="إزالة الصورة المرجعية"
                        className="rounded-lg border border-white/15 bg-white/[0.05] p-1.5 text-zinc-300 transition hover:border-white/30 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-[10px] leading-relaxed text-zinc-500">
                      يمكنك رفع صورة عنصر واضح لتحويلها مباشرة إلى مجسم ثلاثي الأبعاد، أو تركها فارغة والاكتفاء بالوصف النصي أدناه.
                    </p>
                  )}
                </div>

                <label
                  htmlFor="ai-3d-prompt-input"
                  className="mb-2 block text-xs font-semibold text-zinc-200"
                >
                  وصف المجسم ثلاثي الأبعاد (بالعربية أو الإنجليزية{ref3dBase64 ? ' — اختياري مع الصورة' : ''})
                </label>
                <textarea
                  id="ai-3d-prompt-input"
                  rows={4}
                  value={prompt3d}
                  onChange={(e) => setPrompt3d(e.target.value)}
                  placeholder="مثال: فانوس نحاسي مغربي تقليدي مزخرف بنقوش هندسية دقيقة، مجسم ثلاثي الأبعاد..."
                  className="w-full rounded-xl border border-white/15 bg-black p-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                />

                {/* Auto-Translate 3D Prompt Toggle */}
                <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/60 px-3 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      تحسين وترجمة وصف المجسم تلقائياً
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      يحول الوصف العربي إلى توصيف هندسي ثلاثي الأبعاد واضح المعالم
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoEnhance3d}
                    onClick={() => setAutoEnhance3d((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                      autoEnhance3d
                        ? 'border-white bg-white'
                        : 'border-white/20 bg-zinc-900'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition ${
                        autoEnhance3d
                          ? '-translate-x-1 bg-black'
                          : '-translate-x-5 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* 3D Guidance Sliders & Seed */}
                <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/60 p-3">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-300">
                      <span>دقة البنية الهندسية (Structure Guidance: 1–10)</span>
                      <span className="font-mono font-bold text-white">{ssCfgScale}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={ssCfgScale}
                      onChange={(e) => setSsCfgScale(Number(e.target.value))}
                      className="w-full accent-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-300">
                      <span>تفاصيل السطح والخامات (Texture Guidance: 1–10)</span>
                      <span className="font-mono font-bold text-white">{slCfgScale}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={slCfgScale}
                      onChange={(e) => setSlCfgScale(Number(e.target.value))}
                      className="w-full accent-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-300">
                      رقم البذرة الهندسية (Seed — اختياري)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={seed3dInput}
                      onChange={(e) => setSeed3dInput(e.target.value)}
                      placeholder="اتركه فارغاً لتوليد عشوائي"
                      className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-1.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isGenerating3d}
                  onClick={() => void handleGenerate3dModel()}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-black shadow-[0_14px_30px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200 disabled:opacity-50"
                >
                  {isGenerating3d ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{get3dStageLabelAr(stage3d)}</span>
                    </>
                  ) : (
                    <>
                      <Box className="h-4 w-4" />
                      <span>
                        {ref3dBase64 ? 'تحويل الصورة إلى مجسم 3D الآن' : 'توليد مجسم 3D الآن'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </section>

            <section className="space-y-5 lg:col-span-7">
              {isGenerating3d && (
                <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  {stage3dPreviewDataUrl ? (
                    <img
                      src={stage3dPreviewDataUrl}
                      alt="معاينة الصورة المرجعية"
                      className="h-16 w-16 shrink-0 rounded-xl border border-white/15 bg-white object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black">
                      <Loader2 className="h-6 w-6 animate-spin text-white" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      <span>{get3dStageLabelAr(stage3d)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={`rounded-md border px-2 py-0.5 ${
                          stage3d === 'preparing_image'
                            ? 'border-white bg-white text-black font-semibold'
                            : 'border-white/15 bg-white/[0.04] text-zinc-400'
                        }`}
                      >
                        1. تجهيز الصورة المرجعية
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 ${
                          stage3d === 'generating_3d'
                            ? 'border-white bg-white text-black font-semibold'
                            : 'border-white/15 bg-white/[0.04] text-zinc-400'
                        }`}
                      >
                        2. بناء المجسم وخامات PBR
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 ${
                          stage3d === 'downloading'
                            ? 'border-white bg-white text-black font-semibold'
                            : 'border-white/15 bg-white/[0.04] text-zinc-400'
                        }`}
                      >
                        3. تجهيز العارض
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {!active3dModel ? (
                <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <Box className="mb-3 h-10 w-10 text-zinc-400" />
                  <h3 className="text-sm font-bold text-white">
                    {isGenerating3d
                      ? get3dStageLabelAr(stage3d)
                      : 'مسرح معاينة المجسمات ثلاثية الأبعاد (.glb)'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                    اكتب وصفاً لأي عنصر أو ارفع صورة مرجعية واضغط "توليد مجسم 3D الآن" لمعاينته وتدويره بزاوية 360° وتحميله بصيغة GLB القياسية.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <GlbOrbitViewer
                    glbBlob={active3dModel.blob}
                    promptLabel={active3dModel.prompt}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#09090b] p-3.5">
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      <span className="rounded-lg border border-white/10 bg-black px-2.5 py-1 font-mono text-[11px]">
                        Seed: #{active3dModel.seed}
                      </span>
                      <span className="rounded-lg border border-white/10 bg-black px-2.5 py-1 text-[11px]">
                        {(active3dModel.blob.size / 1024).toFixed(1)} KB • GLB 2.0
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDownload3dGlb(active3dModel)}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200"
                    >
                      <Download className="h-4 w-4" />
                      <span>تحميل ملف .glb</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* =====================================================================
            TAB 5: خزينتي (Personal Cloud Vault: Generated Images + Uploaded Refs)
           ===================================================================== */}
        {activeTab === 'vault' && (
          <MyVaultTab
            userId={signedInUserId || getOrCreateGuestVaultUserId()}
            onReusePrompt={handleReusePromptFromGallery}
            onUseUploadInEdit={handleSelectVaultUploadAsReference}
            onOpenLightbox={(url, p) => setRemoteLightbox({ url, prompt: p })}
            refreshSignal={vaultRefreshSignal}
          />
        )}

        {/* =====================================================================
            TAB 6: Explore / المعرض (Public Community Gallery + Prompts + Stars)
           ===================================================================== */}
        {activeTab === 'explore' && (
          <ExploreGalleryTab
            userId={signedInUserId}
            onTryPrompt={handleReusePromptFromGallery}
            onOpenLightbox={(url, p) => setRemoteLightbox({ url, prompt: p })}
            refreshSignal={vaultRefreshSignal}
          />
        )}

        {activeTab === 'creative_labs' && (
          <CreativeLabsTab
            adminEmail={signedInEmail}
            onSendToBgRe={async (imageUrl, name) => {
              try {
                const res = await fetch(imageUrl);
                const blob = await res.blob();
                const file = new File([blob], name, { type: blob.type || 'image/png' });
                setPendingBgReHandoff({ file });
                openBgRe();
              } catch {
                setErrorMessage('تعذر إرسال الصورة إلى أداة تفريغ الخلفية.');
              }
            }}
            onSendToAiVideo={async (imageUrl, promptText) => {
              try {
                const res = await fetch(imageUrl);
                const blob = await res.blob();
                const file = new File([blob], 'creative-lab-frame.png', {
                  type: blob.type || 'image/png',
                });
                setPendingAiVideoHandoff({
                  file,
                  sourceImageBlob: blob,
                  prompt: promptText,
                  targetMode: 'i2v',
                  sourceStudio: 'aiImages',
                });
                appCtx.openAiVideo?.();
              } catch {
                setErrorMessage('تعذر إرسال الصورة إلى استوديو الفيديو.');
              }
            }}
          />
        )}

        {/* =====================================================================
            TAB 7: إدارة (Admin-Only Full Moderation Panel)
           ===================================================================== */}
        {activeTab === 'admin' && isAdminUser && signedInEmail && (
          <AdminModerationTab
            adminEmail={signedInEmail}
            onOpenLightbox={(url, p) => setRemoteLightbox({ url, prompt: p })}
            refreshSignal={vaultRefreshSignal}
          />
        )}
      </main>

      {/* Non-Blocking Multi-Job Queue Floating Tray */}
      <ImageJobQueueTray
        jobs={jobs}
        isAdminUser={isAdminUser}
        onCancelJob={handleCancelJob}
        onRetryJob={handleRetryJob}
        onOpenJobInViewer={handleOpenJobInViewer}
        onDownloadJob={handleDownloadJobOutput}
        onReusePrompt={handleReusePromptFromGallery}
        onDismissJob={handleDismissJob}
        onClearFinished={handleClearFinishedJobs}
      />

      {/* Uploaded Reference Vault Picker Modal for Tab 2 */}
      <UploadedVaultPickerModal
        open={showUploadPicker}
        userId={signedInUserId}
        onClose={() => setShowUploadPicker(false)}
        onSelectUpload={handleSelectVaultUploadAsReference}
      />

      {/* Saved Prompts Drawer (restores prompt & negativePrompt only) */}
      <SavedPromptsDrawer
        open={showSavedPromptsDrawer}
        items={savedPrompts}
        isLoading={isLoadingPrompts}
        deletingId={deletingPromptId}
        onClose={() => setShowSavedPromptsDrawer(false)}
        onRefresh={() => void loadSavedPrompts()}
        onSelectPrompt={handleRestoreSavedPrompt}
        onDeletePrompt={(id) => void handleDeleteSavedPrompt(id)}
      />

      {/* Admin-Only Model Trash Bin Modal (سلة الموديلات) */}
      {isAdminUser && (
        <ModelTrashBinModal
          open={showTrashBinModal}
          hiddenModels={resolvedCatalog.hiddenModels}
          isSaving={adminSaveStatus === 'saving'}
          onClose={() => setShowTrashBinModal(false)}
          onRestoreModel={handleRestoreModel}
          onRestoreAll={handleRestoreAllHiddenModels}
          onResetAllToDefault={handleResetAllAdminConfig}
        />
      )}

      {/* 4K Upscaling & Face Restoration Modal */}
      <ImageEnhanceModal
        open={Boolean(enhanceTargetImage)}
        sourceImageUrl={enhanceTargetImage?.objectUrl ?? null}
        sourcePrompt={enhanceTargetImage?.prompt ?? ''}
        isAdmin={isAdminUser}
        onClose={() => setEnhanceTargetImage(null)}
        onSaveEnhancedToHistory={(url, label) =>
          void handleSaveEnhancedToHistory(url, label)
        }
      />

      {/* Admin-Only Multi-Provider Ephemeral API Keys Vault Modal */}
      {isAdminUser && (
        <AdminTempApiKeysModal
          open={isTempKeysModalOpen}
          keys={adminTempKeys}
          multiOutputWithDefault={multiOutputWithDefault}
          activeModelName={tierLabelById(currentTierSpec.id)}
          activeModelSupportedProviders={activeModelSupportedProviders}
          onSave={({ keys: nextKeys, multiOutputWithDefault: nextMulti }) => {
            setAdminTempKeys(nextKeys);
            saveSessionAdminTempKeys(nextKeys);
            setMultiOutputWithDefault(nextMulti);
            saveSessionMultiOutputFlag(nextMulti);
          }}
          onClearAll={clearAllAdminTempKeys}
          onClose={() => setIsTempKeysModalOpen(false)}
        />
      )}

      {/* Fullscreen Lightbox Modal (Session + Remote Vault/Explore) */}
      {(lightboxImage || remoteLightbox) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-xl"
          onClick={() => {
            setLightboxImage(null);
            setRemoteLightbox(null);
          }}
        >
          <div
            className="nl-studio-glass-panel relative max-h-[92vh] max-w-5xl overflow-hidden rounded-2xl p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-2">
              <p className="truncate text-xs font-medium text-zinc-200">
                {lightboxImage ? lightboxImage.prompt : remoteLightbox?.prompt}
              </p>
              <button
                type="button"
                onClick={() => {
                  setLightboxImage(null);
                  setRemoteLightbox(null);
                }}
                className="nl-studio-glass-btn rounded-lg p-1.5 text-zinc-200 hover:text-white"
                aria-label="إغلاق المعاينة"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxImage ? lightboxImage.objectUrl : remoteLightbox?.url}
              alt={lightboxImage ? lightboxImage.prompt : remoteLightbox?.prompt || ''}
              className="max-h-[80vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </StudioGlassShell>
  );
}

export default AiImagesPage;
