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
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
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
  emitAgentTaskCompleted,
  registerPageCommandHandler,
  registerPageStateReader,
  type AgentPageCommandAck,
} from '../agentControl';
import {
  isCallPhaseActive,
  useCallSessionStore,
} from '../call/callSessionLite';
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
  getModelPowerScore,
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
import {
  PrismApertureEmblem,
  PrismCornerReticles,
} from './components/PrismChromeSvg';
import { usePrismPointerGlint } from './hooks/usePrismPointerGlint';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import './styles/prismCrystalLight.css';

const ASPECT_LABEL_EN: Record<AiImageAspectId, string> = {
  '1:1': 'Square',
  '16:9': 'Wide',
  '9:16': 'Vertical',
  '4:3': 'Classic',
  '3:4': 'Portrait',
};

const STYLE_CHIP_LABEL_EN: Record<string, string> = {
  cinematic_realistic: 'Cinematic',
  album_cover: 'Album Cover',
  noir_bw: 'Noir B&W',
  hd_anime: 'HD Anime',
  classic_oil: 'Oil Painting',
  modern_graphic: 'Graphic',
  render_3d: '3D Render',
};

function get3dStageLabelEn(stage: Studio3dProgressStage | null): string {
  switch (stage) {
    case 'preparing_image':
      return 'Preparing reference image...';
    case 'generating_3d':
      return 'Building 3D mesh & PBR textures...';
    case 'downloading':
      return 'Loading 3D viewer...';
    default:
      return 'Generating 3D model...';
  }
}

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
  const appCtx = useAppActions() as ReturnType<typeof useAppActions> & {
    openAiVideo?: () => void;
  };
  const { openBgRe, openSub } = appCtx;
  const auth = useAuthSessionOptional();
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

  // Scoped pointer optical glint for Crystal Light Prism Glass cards
  const prismRootRef = useRef<HTMLDivElement | null>(null);
  usePrismPointerGlint(prismRootRef);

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
            powerScore: getModelPowerScore(id),
          } as ResolvedStudioModel);
        return {
          ...base,
          badge:
            activeTab === 'edit' && base.maxReferenceImages > 0
              ? 'Zero 14-HF · Edit'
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

  const aiImagesStateRef = useRef({ activeTab, prompt, aspectId });
  aiImagesStateRef.current = { activeTab, prompt, aspectId };

  useEffect(() => {
    const validAspects = new Set<AiImageAspectId>(['1:1', '16:9', '9:16', '4:3', '3:4']);

    const unregHandler = registerPageCommandHandler(
      'ai_images',
      (command, params = {}): AgentPageCommandAck => {
        const cmd = (command || '').trim().toLowerCase();
        if (cmd === 'read_state') {
          return { ok: true, message: 'Read AI Images state.', data: aiImagesStateRef.current };
        }
        if (cmd === 'switch_tab') {
          const nextTab = String(params.tab || params.query || '').trim().toLowerCase();
          if (nextTab === 'create' || nextTab === 'edit' || nextTab === 'gallery' || nextTab === 'studio') {
            setActiveTab(nextTab as typeof activeTab);
            return { ok: true, message: `Switched AI Images tab to ${nextTab}.`, data: { activeTab: nextTab } };
          }
        }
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
            return {
              ok: false,
              message: 'Missing prompt text for AI Images Studio.',
            };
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
            return {
              ok: true,
              message:
                'Prompt inserted into AI Images Studio and image generation started in background. Wait for [LIVE_SITE_EVENT] before telling the caller the image is ready.',
              data: {
                prompt: cleanPrompt,
                ...(chosenAspect ? { aspectRatio: chosenAspect } : {}),
                generating: true,
              },
            };
          }
          return {
            ok: true,
            message: 'Prompt inserted into AI Images Studio.',
            data: {
              prompt: cleanPrompt,
              ...(chosenAspect ? { aspectRatio: chosenAspect } : {}),
              generating: false,
            },
          };
        }

        return {
          ok: false,
          message: `Unsupported ai_images command "${cmd}".`,
        };
      },
    );

    const unregReader = registerPageStateReader('ai_images', () => ({
      activeTab: aiImagesStateRef.current.activeTab,
      prompt: aiImagesStateRef.current.prompt,
      aspectId: aiImagesStateRef.current.aspectId,
    }));

    return () => {
      unregHandler();
      unregReader();
    };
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
      dir="ltr"
      dimmerOpacity={0}
      showBackdrop={false}
      layoutMode="scroll"
      studioTone="aiImages"
      className="relative w-full h-full overflow-y-auto text-slate-900 selection:bg-sky-200 selection:text-slate-950"
    >
      <div
        ref={prismRootRef}
        data-nl-skin="prism-crystal-light"
        dir="ltr"
        className="relative min-h-full text-slate-900"
      >
        {/* Universal Admin-Configurable Page Backdrop + Prism Optical Veil */}
        <PageSkinBackdrop pageId="ai-images" variant="prism-crystal-light" />

        <div className="relative z-10">
          {/* Top Studio Header Bar (md:pr-32 avoids floating top-right global Login pill on desktop) */}
          <header className="nl-prism-header relative md:sticky md:top-0 z-30">
            <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 sm:gap-3 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2 sm:px-6 sm:py-3 md:pr-32">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <div className="nl-prism-surface flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl">
                  <PrismApertureEmblem className="h-5 w-5 sm:h-6 sm:w-6" />
                </div>
                <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-lg truncate">
                  AI Images
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {isAdminUser && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminEditMode((v) => !v);
                        setEditingModelId(null);
                      }}
                      aria-pressed={isAdminEditMode}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                        isAdminEditMode
                          ? 'nl-prism-cta'
                          : 'nl-prism-btn'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Customize Models</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTrashBinModal(true)}
                      className="nl-prism-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        Model Bin
                        {resolvedCatalog.hiddenModels.length > 0
                          ? ` (${resolvedCatalog.hiddenModels.length})`
                          : ''}
                      </span>
                    </button>

                    <div className="nl-prism-surface hidden min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700 xl:flex">
                      <ShieldCheck className="h-3.5 w-3.5 text-sky-700" />
                      <span>Auto-Archive</span>
                    </div>

                    <AdminHfTokenPoolPill className="nl-prism-btn min-h-[40px] !border-slate-900/15 !bg-white/85 !text-slate-900 hover:!bg-white" />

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
                      title="Route Qwen 2.1, MiniMax H3, Flux Krea, and Ideogram 4.6 through the 14-token HF ZeroGPU pool"
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        adminZeroGpuMode
                          ? 'border-amber-500/70 bg-amber-100 text-amber-950 shadow-[0_8px_20px_-8px_rgba(217,119,6,0.45)]'
                          : 'nl-prism-btn'
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-600" />
                      <span>Zero</span>
                      {adminZeroGpuMode && (
                        <span className="rounded bg-amber-900/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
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
                  className="nl-prism-btn inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1 sm:gap-1.5 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              </div>
            </div>

            {/* 7-Tab Navigation Bar (single horizontal scrollable rail on mobile, wrapped on md+) */}
            <div className="mx-auto max-w-[1560px] px-3 pb-2 sm:px-6 sm:pb-3">
              <div
                role="tablist"
                aria-label="AI Images Studio sections"
                className="nl-prism-tabs flex flex-nowrap overflow-x-auto no-scrollbar md:flex-wrap md:overflow-visible items-center gap-1 sm:gap-1.5 rounded-xl sm:rounded-2xl p-1 sm:p-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'create'}
                  data-active={activeTab === 'create' ? 'true' : undefined}
                  onClick={() => setActiveTab('create')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[100px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'create' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Create</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'edit'}
                  data-active={activeTab === 'edit' ? 'true' : undefined}
                  onClick={() => setActiveTab('edit')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[115px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'edit' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <Layers className="h-3.5 w-3.5" />
                  <span>Edit & Merge</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'creative_labs'}
                  data-active={activeTab === 'creative_labs' ? 'true' : undefined}
                  onClick={() => setActiveTab('creative_labs')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[120px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'creative_labs' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Creative Labs</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'vision'}
                  data-active={activeTab === 'vision' ? 'true' : undefined}
                  onClick={() => setActiveTab('vision')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[130px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'vision' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <ScanSearch className="h-3.5 w-3.5" />
                  <span>Image to Prompt</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'model3d'}
                  data-active={activeTab === 'model3d' ? 'true' : undefined}
                  onClick={() => setActiveTab('model3d')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[105px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'model3d' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <Box className="h-3.5 w-3.5" />
                  <span>3D Models</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'vault'}
                  data-active={activeTab === 'vault' ? 'true' : undefined}
                  onClick={() => setActiveTab('vault')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[100px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'vault' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>My Vault</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'explore'}
                  data-active={activeTab === 'explore' ? 'true' : undefined}
                  onClick={() => setActiveTab('explore')}
                  className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[100px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                >
                  {activeTab === 'explore' && (
                    <span className="nl-prism-chip-dot" aria-hidden="true" />
                  )}
                  <Compass className="h-3.5 w-3.5" />
                  <span>Explore</span>
                </button>

                {isAdminUser && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'admin'}
                    data-active={activeTab === 'admin' ? 'true' : undefined}
                    onClick={() => setActiveTab('admin')}
                    className="nl-prism-chip flex shrink-0 whitespace-nowrap min-h-[44px] sm:min-h-[40px] md:flex-1 md:min-w-[90px] items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold"
                  >
                    {activeTab === 'admin' && (
                      <span className="nl-prism-chip-dot" aria-hidden="true" />
                    )}
                    <Shield className="h-3.5 w-3.5" />
                    <span>Admin</span>
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Main Studio Workspace */}
          <main
            className={`mx-auto px-3 py-3.5 pb-[max(5rem,calc(env(safe-area-inset-bottom,0px)+4.5rem))] sm:px-6 sm:py-5 sm:pb-24 ${
              activeTab === 'create' || activeTab === 'edit'
                ? 'max-w-[1560px]'
                : 'max-w-7xl'
            }`}
          >
            {/* Status / Error Banners */}
            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-900 shadow-[0_12px_28px_-14px_rgba(225,29,72,0.28)] sm:backdrop-blur-md"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-rose-600" />
                  <span className="leading-relaxed break-words">{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="rounded-lg p-1.5 text-rose-700 transition hover:bg-rose-200/70 hover:text-rose-950"
                  aria-label="Dismiss alert"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {noticeMessage && (
              <div className="nl-prism-surface mb-4 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-medium text-slate-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{noticeMessage}</span>
              </div>
            )}

            {/* =====================================================================
                TABS 1 & 2: 3-COLUMN WORKSTATION LAYOUT
                Left Rail (3 cols): Core Models
                Center Stage (6 cols): Preview + Thumbnail Strip + Prompt + Generate + Collapsible Settings
                Right Rail (3 cols): Experimental & ZeroGPU Models
               ===================================================================== */}
            {(activeTab === 'create' || activeTab === 'edit') && (
              <div className="space-y-4">
                {/* Admin-Only Customization Control Bar */}
                {isAdminUser && isAdminEditMode && (
                  <div className="nl-prism-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-600/25 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-900">
                        <Shield className="h-3.5 w-3.5 text-sky-700" />
                        <span>Model Customization Mode</span>
                      </span>

                      <div className="nl-prism-well flex items-center gap-2.5 rounded-xl px-3 py-1.5">
                        <span className="text-xs font-semibold text-slate-800">
                          Allow Public Multi-Model
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={adminConfig.allowPublicMultiModel}
                          aria-label="Allow public multi-model generation"
                          onClick={handleToggleAllowPublicMultiModel}
                          className="nl-prism-switch relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full"
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                              adminConfig.allowPublicMultiModel
                                ? 'translate-x-5 bg-white shadow-sm'
                                : 'translate-x-0.5 bg-slate-500'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {adminSaveStatus === 'saving' && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
                          <span>Saving...</span>
                        </span>
                      )}
                      {adminSaveStatus === 'saved' && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/25 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Saved globally</span>
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={adminSaveStatus === 'saving'}
                        onClick={() =>
                          void persistAdminConfig(
                            { ...adminConfig, updatedAt: Date.now() },
                            'Model configuration saved for all users.',
                          )
                        }
                        className="nl-prism-cta inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
                      >
                        <span>Save Changes</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                  {/* =================================================================
                      LEFT RAIL (Desktop lg:col-span-3): Core Models
                     ================================================================= */}
                  <aside
                    aria-label="Core Models"
                    className="nl-prism-surface hidden rounded-2xl p-3.5 lg:sticky lg:top-[136px] lg:col-span-3 lg:flex lg:max-h-[calc(100dvh-160px)] lg:flex-col"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
                      <h2 className="truncate text-xs font-bold text-slate-900">
                        {activeTab === 'edit'
                          ? `Edit Models (${visiblePrimaryModels.length})`
                          : `Core Models (${visiblePrimaryModels.length})`}
                      </h2>

                      {canUseMultiModel && (
                        <button
                          type="button"
                          onClick={handleToggleMultiModelMode}
                          aria-pressed={effectiveMultiModelMode}
                          data-active={effectiveMultiModelMode ? 'true' : undefined}
                          className="nl-prism-chip inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-[10px] font-bold"
                        >
                          {effectiveMultiModelMode && (
                            <span className="nl-prism-chip-dot" aria-hidden="true" />
                          )}
                          <CheckSquare className="h-3 w-3" />
                          <span>Multi</span>
                        </button>
                      )}
                    </div>

                    <div className="nl-prism-scroll flex-1 space-y-2 overflow-y-auto pr-1">
                      {visiblePrimaryModels.length === 0 ? (
                        <div className="nl-prism-well rounded-xl border-dashed p-4 text-center text-[11px] text-slate-600">
                          No core models visible.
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
                    <div className="nl-prism-surface rounded-2xl p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="h-4 w-4 text-sky-700" />
                          <h2 className="text-xs font-bold text-slate-900">
                            Preview Stage
                          </h2>
                          {(activeJobsCount > 0 || waitingJobsCount > 0) && activeImage && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-sky-600/25 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                              {activeJobsCount > 0 && (
                                <Loader2 className="h-3 w-3 animate-spin text-sky-700" />
                              )}
                              <span>
                                {activeJobsCount > 0 ? `${activeJobsCount} running` : ''}
                                {activeJobsCount > 0 && waitingJobsCount > 0 ? ' · ' : ''}
                                {waitingJobsCount > 0 ? `${waitingJobsCount} queued` : ''}
                              </span>
                            </span>
                          )}
                        </div>

                        {activeImage && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activeImage.isTransparentCutout && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-sky-600/25 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                                <Scissors className="h-3 w-3" />
                                <span>Transparent PNG</span>
                              </span>
                            )}
                            <span className="rounded-lg border border-slate-900/12 bg-white/85 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                              {activeImage.width}x{activeImage.height} ({activeImage.aspectId})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSeedInput(String(activeImage.seed));
                                setIsSeedLocked(true);
                                showTransientNotice(
                                  `Locked seed #${activeImage.seed} for upcoming generations.`,
                                );
                              }}
                              className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-800"
                              title="Click to lock this seed"
                            >
                              <Lock className="h-2.5 w-2.5 text-sky-700" />
                              <span>#{activeImage.seed}</span>
                            </button>
                            <span
                              dir="auto"
                              className="rounded-lg border border-slate-900/12 bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-900"
                            >
                              {activeImage.usedModelName || tierLabelById(activeImage.usedTierId)}
                            </span>
                            {isAdminUser && activeImage.usedProvider && (
                              <span
                                dir="ltr"
                                className="rounded-lg border border-violet-600/20 bg-violet-50/90 px-2 py-0.5 text-[10px] font-semibold text-violet-900"
                              >
                                {activeImage.usedProvider}
                              </span>
                            )}
                            {isAdminUser && activeImage.authMode && (
                              <span
                                dir="ltr"
                                title="Hugging Face token slot used for this generation"
                                className="rounded-lg border border-sky-600/25 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-900"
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
                              : 'generating'
                          }
                          startedAt={latestActiveJob.startedAt}
                          autoEnhancePrompt={autoEnhancePrompt}
                          tier={resolveUnifiedModelSpec(latestActiveJob.modelId)}
                          isSignedIn={Boolean(signedInUserId)}
                          transparentBg={latestActiveJob.transparentBg}
                          onCancel={() => handleCancelJob(latestActiveJob.id)}
                        />
                      ) : !activeImage ? (
                        <div className="nl-prism-frame relative flex min-h-[280px] flex-col items-center justify-center rounded-xl border-dashed p-6 text-center">
                          <PrismCornerReticles />
                          <div className="nl-prism-surface mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                            <PrismApertureEmblem className="h-6 w-6" />
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">
                            Describe your image and press Generate
                          </h3>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Interactive Before/After Split Slider when viewing an edited image with a reference */}
                          {activeImage.beforePreviewUrl && showBeforeAfterCompare ? (
                            <div className="space-y-2">
                              <div className="nl-prism-frame relative flex max-h-[440px] min-h-[280px] items-center justify-center overflow-hidden rounded-xl select-none">
                                <PrismCornerReticles />
                                <img
                                  src={activeImage.objectUrl}
                                  alt="After edit"
                                  className="max-h-[420px] w-auto object-contain"
                                />
                                <div
                                  className="absolute inset-0 flex items-center justify-center overflow-hidden bg-slate-900/15"
                                  style={{
                                    clipPath: `inset(0 ${100 - splitComparePercent}% 0 0)`,
                                  }}
                                >
                                  <img
                                    src={activeImage.beforePreviewUrl}
                                    alt="Before edit"
                                    className="max-h-[420px] w-auto object-contain"
                                  />
                                </div>
                                <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-slate-900/15 bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-sm sm:backdrop-blur-md">
                                  Before
                                </div>
                                <div className="pointer-events-none absolute top-3 right-3 rounded-md border border-slate-900 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                                  After
                                </div>
                              </div>

                              <div className="nl-prism-well flex items-center gap-3 rounded-xl px-3 py-2">
                                <span className="text-[11px] font-semibold text-slate-700">
                                  Compare
                                </span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={splitComparePercent}
                                  onChange={(e) =>
                                    setSplitComparePercent(Number(e.target.value))
                                  }
                                  aria-label="Before and after comparison slider"
                                  className="nl-prism-slider flex-1"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowBeforeAfterCompare(false)}
                                  className="nl-prism-btn rounded-lg px-2.5 py-1 text-[10px] font-semibold text-slate-800"
                                >
                                  Result Only
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`nl-prism-frame group relative flex max-h-[440px] min-h-[280px] items-center justify-center overflow-hidden rounded-xl ${
                                activeImage.isTransparentCutout
                                  ? 'nl-prism-cutout-grid'
                                  : ''
                              }`}
                            >
                              <PrismCornerReticles />
                              <img
                                src={activeImage.objectUrl}
                                alt={activeImage.prompt}
                                className="max-h-[420px] w-auto object-contain"
                              />
                              {activeImage.beforePreviewUrl && (
                                <button
                                  type="button"
                                  onClick={() => setShowBeforeAfterCompare(true)}
                                  className="nl-prism-btn absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900"
                                >
                                  <Layers className="h-3.5 w-3.5 text-sky-700" />
                                  <span>Compare</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setLightboxImage(activeImage)}
                                className="nl-prism-btn absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900"
                              >
                                <Maximize2 className="h-3.5 w-3.5 text-sky-700" />
                                <span>Expand</span>
                              </button>
                            </div>
                          )}

                          {/* Compact Action Bar: Download + Publish + Cross-Tool Handoffs */}
                          <div className="nl-prism-well flex flex-wrap items-center justify-between gap-2 rounded-xl p-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <select
                                aria-label="Download image format"
                                value={downloadFormat}
                                onChange={(e) =>
                                  setDownloadFormat(e.target.value as ImageExportFormat)
                                }
                                className="nl-prism-input min-h-[34px] rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-900"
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
                                className="nl-prism-cta inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download</span>
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={publishingImageId === activeImage.id}
                                onClick={() => void handleTogglePublishActiveImage(activeImage)}
                                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                                  activeImage.isPublic
                                    ? 'nl-prism-cta'
                                    : 'nl-prism-btn'
                                }`}
                              >
                                {publishingImageId === activeImage.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : activeImage.isPublic ? (
                                  <Globe className="h-3 w-3" />
                                ) : (
                                  <Compass className="h-3 w-3" />
                                )}
                                <span>{activeImage.isPublic ? 'Published' : 'Publish'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleUseAsReference(activeImage)}
                                className="nl-prism-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-900"
                              >
                                <RefreshCw className="h-3 w-3" />
                                <span>Use as Ref</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSendToBgRe(activeImage)}
                                className="nl-prism-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-900"
                              >
                                <Scissors className="h-3 w-3" />
                                <span>BG RE</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSendToSubEditorialCover(activeImage)}
                                className="nl-prism-btn inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-900"
                              >
                                <Clapperboard className="h-3 w-3" />
                                <span>Sub Cover</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setEnhanceTargetImage(activeImage)}
                                className="nl-prism-btn-violet inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                              >
                                <Sparkles className="h-3 w-3" />
                                <span>Enhance 4K</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSendToAiVideo(activeImage)}
                                className="nl-prism-btn-sky inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                              >
                                <Wand2 className="h-3 w-3" />
                                <span>Animate</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Compact Horizontal Session Comparison Thumbnail Strip */}
                      {gallery.length > 0 && (
                        <div className="mt-3 border-t border-slate-900/10 pt-3">
                          <div className="mb-2 flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-800">
                              Session Results ({gallery.length})
                            </span>
                          </div>

                          <div className="nl-prism-scroll flex gap-2 overflow-x-auto pb-1">
                            {gallery.map((item) => {
                              const isCurrent = activeImage?.id === item.id;
                              return (
                                <div
                                  key={item.id}
                                  className={`group relative w-24 shrink-0 overflow-hidden rounded-xl border bg-white/90 transition ${
                                    isCurrent
                                      ? 'border-sky-600 ring-2 ring-sky-500/35 shadow-[0_8px_18px_-8px_rgba(2,132,199,0.4)]'
                                      : 'border-slate-900/12 hover:border-sky-500/45'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setActiveImageId(item.id)}
                                    className="block aspect-square w-full overflow-hidden bg-slate-100"
                                  >
                                    <img
                                      src={item.objectUrl}
                                      alt={item.prompt}
                                      className="h-full w-full object-cover transition group-hover:scale-105"
                                    />
                                  </button>
                                  <div className="flex items-center justify-between gap-1 bg-white/95 px-1.5 py-1 text-[9px] text-slate-700">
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
                                        className="rounded p-0.5 text-slate-500 hover:bg-slate-900/10 hover:text-slate-900"
                                        aria-label="Preview image"
                                      >
                                        <Eye className="h-2.5 w-2.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteGalleryItem(item.id)}
                                        className="rounded p-0.5 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                                        aria-label="Delete image"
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
                    <div className="nl-prism-dock p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="ai-images-prompt-input"
                          className="text-xs font-bold text-slate-900"
                        >
                          {activeTab === 'edit' ? 'Edit Prompt' : 'Prompt'}
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleOpenSavePromptPopover}
                            disabled={!prompt.trim()}
                            className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                          >
                            <BookmarkPlus className="h-3 w-3 text-sky-700" />
                            <span>Save</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShowSavedPromptsDrawer(true);
                              void loadSavedPrompts();
                            }}
                            className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                          >
                            <Bookmark className="h-3 w-3 text-violet-700" />
                            <span>Saved</span>
                            {savedPrompts.length > 0 && (
                              <span className="rounded bg-sky-100 px-1 font-mono text-[10px] font-bold text-sky-900">
                                {savedPrompts.length}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleEnhancePromptPreview()}
                            disabled={isEnhancingText || !prompt.trim()}
                            className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                          >
                            {isEnhancingText ? (
                              <Loader2 className="h-3 w-3 animate-spin text-sky-600" />
                            ) : (
                              <Wand2 className="h-3 w-3 text-sky-700" />
                            )}
                            <span>Expand</span>
                          </button>
                        </div>
                      </div>

                      {/* Compact Save Prompt Name Popover */}
                      {showSavePromptPopover && (
                        <div className="nl-prism-surface mb-2.5 space-y-2 rounded-xl p-3">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5">
                              <BookmarkPlus className="h-3.5 w-3.5 text-sky-700" />
                              <span>Save Prompt</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowSavePromptPopover(false)}
                              aria-label="Close save prompt dialog"
                              className="rounded p-0.5 text-slate-500 hover:bg-slate-900/10 hover:text-slate-900"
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
                              placeholder="Prompt title..."
                              maxLength={120}
                              className="nl-prism-input flex-1 rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={isSavingPrompt || !savePromptTitle.trim()}
                              onClick={() => void handleConfirmSavePrompt()}
                              className="nl-prism-cta inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
                            >
                              {isSavingPrompt && <Loader2 className="h-3 w-3 animate-spin" />}
                              <span>Save</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Preserved Prompt Box with 1-Click Quick Clear (x) Button */}
                      <div className="relative">
                        <textarea
                          id="ai-images-prompt-input"
                          data-nl-input="ai-images-prompt"
                          dir="auto"
                          rows={3}
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder={
                            activeTab === 'edit'
                              ? 'Describe the edit or merge you want to apply...'
                              : 'Describe your image in English or Arabic...'
                          }
                          className="nl-prism-input w-full rounded-xl p-3 pr-9 text-xs leading-relaxed"
                        />
                        {prompt.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPrompt('')}
                            aria-label="Clear prompt"
                            title="Clear prompt"
                            className="nl-prism-btn absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-lg text-slate-600 hover:text-slate-950"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Active Selected Model(s) Summary Pill */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-600">
                            {effectiveMultiModelMode ? 'Selected:' : 'Model:'}
                          </span>
                          {effectiveMultiModelMode ? (
                            effectiveSelectedMultiIds.map((id) => (
                              <span
                                key={id}
                                dir="auto"
                                className="inline-flex items-center gap-1 rounded-md border border-sky-600/25 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-950"
                              >
                                <span className="nl-prism-chip-dot" aria-hidden="true" />
                                <span>{tierLabelById(id)}</span>
                                {effectiveSelectedMultiIds.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedMultiModelIds((prev) =>
                                        prev.filter((mId) => mId !== id),
                                      )
                                    }
                                    aria-label={`Remove ${tierLabelById(id)}`}
                                    className="text-sky-700 hover:text-slate-950"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                  </button>
                                )}
                              </span>
                            ))
                          ) : (
                            <span
                              dir="auto"
                              className="inline-flex items-center gap-1 rounded-md border border-sky-600/25 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-950"
                            >
                              <span className="nl-prism-chip-dot" aria-hidden="true" />
                              <span>{tierLabelById(currentTierSpec.id)}</span>
                            </span>
                          )}

                          {isAdminUser && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setIsTempKeysModalOpen(true)}
                                title="Manage temporary provider API keys (Admin only)"
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                                  activeTempKeyCount > 0
                                    ? 'border-emerald-500/45 bg-emerald-50 text-emerald-900 hover:border-emerald-600/60 hover:bg-emerald-100'
                                    : 'nl-prism-btn'
                                }`}
                              >
                                <KeyRound className="h-3 w-3 shrink-0" />
                                <span>Temp Keys</span>
                                {activeTempKeyCount > 0 && (
                                  <span className="rounded-full bg-emerald-600/15 px-1.5 py-0.2 font-mono text-[9px] text-emerald-900">
                                    {activeTempKeyCount}
                                  </span>
                                )}
                              </button>
                              {activeTempKeyCount > 0 && (
                                <button
                                  type="button"
                                  onClick={clearAllAdminTempKeys}
                                  aria-label="Clear all temporary keys"
                                  title="Clear all temporary keys"
                                  className="nl-prism-btn flex h-5 w-5 items-center justify-center rounded-full text-slate-600 hover:border-rose-400 hover:bg-rose-50 hover:text-rose-700"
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
                            className="text-[10px] font-semibold text-sky-700 hover:text-sky-900"
                          >
                            Single model only
                          </button>
                        )}
                      </div>

                      {/* Inline High-Contrast Error Banner right above Generate Action Bar */}
                      {errorMessage && (
                        <div
                          ref={errorBoxRef}
                          role="alert"
                          className="mt-3 flex items-start justify-between gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900"
                        >
                          <div className="flex items-start gap-2">
                            <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-rose-600" />
                            <span className="leading-relaxed break-words">{errorMessage}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setErrorMessage(null)}
                            className="shrink-0 rounded-md p-0.5 text-rose-700 hover:bg-rose-200/70 hover:text-rose-950"
                            aria-label="Dismiss error"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {/* Primary Action Bar: Generate Button + Collapsible Settings Toggle */}
                      <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-stretch">
                        <button
                          type="button"
                          data-nl-action="ai-images.generate"
                          data-loading={activeJobsCount > 0 ? 'true' : undefined}
                          onClick={handleGenerateImage}
                          className="nl-prism-cta flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>
                            {effectiveMultiModelMode && effectiveSelectedMultiIds.length > 1
                              ? `Generate (${effectiveSelectedMultiIds.length} Models)`
                              : activeTab === 'edit'
                                ? 'Apply Edit'
                                : 'Generate'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsSettingsDrawerOpen((v) => !v)}
                          aria-expanded={isSettingsDrawerOpen}
                          data-active={isSettingsDrawerOpen ? 'true' : undefined}
                          className="nl-prism-chip inline-flex min-h-[46px] items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold"
                        >
                          <Settings2 className="h-4 w-4 shrink-0 text-sky-700" />
                          <span>Settings</span>
                          <span className="rounded-md border border-slate-900/12 bg-white/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {aspectId} · {clampedCurrentSteps}st
                            {transparentBg ? ' · PNG' : ''}
                            {selectedStyleChipIds.length > 0
                              ? ` · ${selectedStyleChipIds.length}`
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
                        <div className="mt-4 space-y-4 border-t border-slate-900/10 pt-4">
                          {/* Reference Images Uploader */}
                          {maxSelectedReferenceImages > 0 && (
                            <div className="nl-prism-well rounded-xl p-3.5">
                              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900">
                                  Reference Images ({references.length}/{maxSelectedReferenceImages})
                                </span>
                                {references.length < maxSelectedReferenceImages && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setShowUploadPicker(true)}
                                      className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-800"
                                    >
                                      <FolderOpen className="h-3 w-3 text-sky-700" />
                                      <span>From Vault</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => refUploadInputRef.current?.click()}
                                      className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-900"
                                    >
                                      <Plus className="h-3 w-3 text-sky-700" />
                                      <span>Add Reference</span>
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
                                      ? 'border-sky-500 bg-sky-50/90'
                                      : 'border-slate-900/20 bg-white/70 hover:border-sky-500/50 hover:bg-white'
                                  }`}
                                >
                                  <Upload className="mb-1.5 h-5 w-5 text-sky-700" />
                                  <p className="text-xs font-medium text-slate-900">
                                    Drop up to {maxSelectedReferenceImages} reference images or click to browse
                                  </p>
                                </div>
                              ) : (
                                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                  {references.map((slot, index) => (
                                    <div
                                      key={slot.id}
                                      className="group relative aspect-square overflow-hidden rounded-xl border border-slate-900/15 bg-white"
                                    >
                                      <img
                                        src={slot.previewUrl}
                                        alt={`Reference ${index + 1}`}
                                        className="h-full w-full object-cover"
                                      />
                                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-white/90 px-2 py-1 text-[10px] font-semibold text-slate-800 sm:backdrop-blur-sm">
                                        <span>Ref #{index + 1}</span>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveReference(slot.id)}
                                          className="rounded p-0.5 text-slate-600 hover:bg-rose-100 hover:text-rose-700"
                                          aria-label="Remove reference"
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
                                      className="flex aspect-square flex-col items-center justify-center rounded-xl border border-dashed border-slate-900/20 bg-white/75 text-xs font-medium text-slate-600 transition hover:border-sky-500/50 hover:bg-white hover:text-slate-900"
                                    >
                                      <Plus className="mb-1 h-4 w-4 text-sky-700" />
                                      <span>Add Image</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Enhance Prompt & Transparent PNG Cutout Toggles */}
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <div className="nl-prism-well flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                                <div>
                                  <div className="text-[11px] font-semibold text-slate-900">
                                    Auto-Enhance Prompt
                                  </div>
                                  <div className="text-[10px] text-slate-600">
                                    Translate & expand for detail
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-label="Auto-Enhance Prompt"
                                aria-checked={autoEnhancePrompt}
                                onClick={() => setAutoEnhancePrompt((v) => !v)}
                                className="nl-prism-switch relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full"
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                                    autoEnhancePrompt
                                      ? 'translate-x-5 bg-white shadow-sm'
                                      : 'translate-x-0.5 bg-slate-500'
                                  }`}
                                />
                              </button>
                            </div>

                            {currentTierSpec.supportsTransparentBg && (
                              <div className="nl-prism-well flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <Scissors className="h-3.5 w-3.5 shrink-0 text-violet-700" />
                                  <div>
                                    <div className="text-[11px] font-semibold text-slate-900">
                                      Transparent PNG
                                    </div>
                                    <div className="text-[10px] text-slate-600">
                                      Local background cutout
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-label="Transparent PNG"
                                  aria-checked={transparentBg}
                                  onClick={() => setTransparentBg((v) => !v)}
                                  className="nl-prism-switch relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full"
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition ${
                                      transparentBg
                                        ? 'translate-x-5 bg-white shadow-sm'
                                        : 'translate-x-0.5 bg-slate-500'
                                    }`}
                                  />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Quick Style Chips */}
                          <div>
                            <div className="mb-2 text-xs font-semibold text-slate-800">
                              Style Presets
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {AI_IMAGE_STYLE_CHIPS.map((chip) => {
                                const active = selectedStyleChipIds.includes(chip.id);
                                return (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    data-active={active ? 'true' : undefined}
                                    onClick={() => handleToggleStyleChip(chip.id)}
                                    className="nl-prism-chip inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                                  >
                                    {active && (
                                      <span className="nl-prism-chip-dot" aria-hidden="true" />
                                    )}
                                    <span>{STYLE_CHIP_LABEL_EN[chip.id] || chip.id}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Aspect Ratio Presets */}
                          <div>
                            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-800">
                              <span>Aspect Ratio</span>
                              <span className="font-mono text-[11px] text-slate-600">
                                {currentAspectSpec.width}x{currentAspectSpec.height}px
                              </span>
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                              {AI_IMAGE_ASPECT_PRESETS.map((preset) => {
                                const active = aspectId === preset.id;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    data-active={active ? 'true' : undefined}
                                    onClick={() => setAspectId(preset.id)}
                                    className="nl-prism-chip flex flex-col items-center justify-center py-2 text-center"
                                  >
                                    <span className="flex items-center gap-1 text-xs font-bold">
                                      {active && (
                                        <span className="nl-prism-chip-dot" aria-hidden="true" />
                                      )}
                                      <span>{preset.ratioLabel}</span>
                                    </span>
                                    <span className="mt-0.5 text-[10px] text-slate-600">
                                      {ASPECT_LABEL_EN[preset.id]}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Negative Prompt */}
                          {anySelectedSupportsNegativePrompt && (
                            <div className="border-t border-slate-900/10 pt-3">
                              <button
                                type="button"
                                onClick={() => setShowNegativeAccordion((v) => !v)}
                                className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-950"
                              >
                                <span>Negative Prompt</span>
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
                                    placeholder="blur, watermark, distorted text, low quality..."
                                    className="nl-prism-input w-full rounded-xl px-3 py-2 text-xs"
                                  />
                                </div>
                              )}
                            </div>
                          )}

                          {/* Advanced Sliders (Steps / CFG Scale / Seed) */}
                          <div className="border-t border-slate-900/10 pt-3">
                            <button
                              type="button"
                              onClick={() => setShowAdvancedAccordion((v) => !v)}
                              className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-950"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <Sliders className="h-3.5 w-3.5 text-sky-700" />
                                <span>
                                  {currentTierSpec.supportsGuidance
                                    ? 'Advanced (Steps / CFG / Seed)'
                                    : 'Advanced (Steps / Seed)'}
                                </span>
                              </span>
                              {showAdvancedAccordion ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>

                            {showAdvancedAccordion && (
                              <div className="nl-prism-well mt-3 space-y-3 rounded-xl p-3">
                                <div>
                                  <div className="mb-1.5 flex justify-between text-[11px] text-slate-700">
                                    <span>
                                      Steps ({currentTierSpec.steps.min}–{currentTierSpec.steps.max})
                                    </span>
                                    <span className="font-mono font-bold text-slate-950">
                                      {clampedCurrentSteps}
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min={currentTierSpec.steps.min}
                                    max={currentTierSpec.steps.max}
                                    value={clampedCurrentSteps}
                                    onChange={(e) => setSteps(Number(e.target.value))}
                                    className="nl-prism-slider w-full"
                                  />
                                </div>

                                {currentTierSpec.supportsGuidance && (
                                  <div>
                                    <div className="mb-1.5 flex justify-between text-[11px] text-slate-700">
                                      <span>CFG Scale (1.0–12.0)</span>
                                      <span className="font-mono font-bold text-slate-950">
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
                                      className="nl-prism-slider w-full"
                                    />
                                  </div>
                                )}

                                <div>
                                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-700">
                                    <span>Seed</span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        data-active={isSeedLocked ? 'true' : undefined}
                                        onClick={() => setIsSeedLocked((v) => !v)}
                                        className="nl-prism-chip inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold"
                                      >
                                        <Lock className="h-2.5 w-2.5" />
                                        <span>{isSeedLocked ? 'Locked' : 'Lock Seed'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={handleRandomizeSeed}
                                        className="nl-prism-btn inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium text-slate-700"
                                      >
                                        <RefreshCw className="h-2.5 w-2.5" />
                                        <span>Random</span>
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    type="number"
                                    min={0}
                                    value={seedInput}
                                    onChange={(e) => setSeedInput(e.target.value)}
                                    placeholder="Leave blank for random seed"
                                    className="nl-prism-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs placeholder:font-sans"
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
                      RIGHT RAIL (Desktop lg:col-span-3): Experimental & ZeroGPU
                     ================================================================= */}
                  <aside
                    aria-label="Experimental & ZeroGPU"
                    className="nl-prism-surface-muted hidden rounded-2xl p-3.5 lg:sticky lg:top-[136px] lg:col-span-3 lg:flex lg:max-h-[calc(100dvh-160px)] lg:flex-col"
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
                      <h2 className="truncate text-xs font-bold text-slate-800">
                        Experimental & ZeroGPU ({visibleExtendedModels.length})
                      </h2>
                    </div>

                    <div className="nl-prism-scroll flex-1 space-y-2 overflow-y-auto pr-1">
                      {visibleExtendedModels.length === 0 ? (
                        <div className="nl-prism-well rounded-xl border-dashed p-4 text-center text-[11px] text-slate-600">
                          No experimental models visible.
                        </div>
                      ) : (
                        visibleExtendedModels.map((model, idx) =>
                          renderModelRailCard(model, idx, visibleExtendedModels.length, true),
                        )
                      )}
                    </div>
                  </aside>

                  {/* =================================================================
                      MOBILE (< 1024px) COMPACT TABBED MODEL PICKER
                     ================================================================= */}
                  <section className="nl-prism-surface order-2 rounded-2xl p-3.5 lg:hidden">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="nl-prism-tabs inline-flex rounded-xl p-1">
                        <button
                          type="button"
                          data-active={mobileModelTab === 'primary' ? 'true' : undefined}
                          onClick={() => setMobileModelTab('primary')}
                          className="nl-prism-chip px-3 py-1.5 text-xs font-bold"
                        >
                          Core ({visiblePrimaryModels.length})
                        </button>
                        <button
                          type="button"
                          data-active={mobileModelTab === 'extended' ? 'true' : undefined}
                          onClick={() => setMobileModelTab('extended')}
                          className="nl-prism-chip px-3 py-1.5 text-xs font-bold"
                        >
                          Experimental ({visibleExtendedModels.length})
                        </button>
                      </div>

                      {canUseMultiModel && (
                        <button
                          type="button"
                          onClick={handleToggleMultiModelMode}
                          aria-pressed={effectiveMultiModelMode}
                          data-active={effectiveMultiModelMode ? 'true' : undefined}
                          className="nl-prism-chip inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          {effectiveMultiModelMode && (
                            <span className="nl-prism-chip-dot" aria-hidden="true" />
                          )}
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>Multi</span>
                        </button>
                      )}
                    </div>

                    <div className="nl-prism-scroll grid max-h-[380px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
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
                TAB 3: Image to Prompt
               ===================================================================== */}
            {activeTab === 'vision' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="space-y-5 lg:col-span-5">
                  <div className="nl-prism-surface rounded-2xl p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-xs font-bold text-slate-900">
                        Image to Prompt
                      </h2>
                      <ScanSearch className="h-4 w-4 text-sky-700" />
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
                        className="nl-prism-frame flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-xl border-dashed p-6 text-center transition hover:border-sky-500/50 hover:bg-white/95"
                      >
                        <Upload className="mb-3 h-6 w-6 text-sky-700" />
                        <p className="text-xs font-bold text-slate-900">
                          Drop an image here or click to upload
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="nl-prism-frame relative flex max-h-[300px] items-center justify-center overflow-hidden rounded-xl">
                          <img
                            src={visionPreviewUrl}
                            alt="Image to analyze"
                            className="max-h-[280px] w-auto object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => visionUploadInputRef.current?.click()}
                            className="nl-prism-btn absolute right-2.5 bottom-2.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-900"
                          >
                            Change Image
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-4">
                      <label className="mb-2 block text-xs font-semibold text-slate-800">
                        Detail Level
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-active={visionDetailLevel === 'cinema_pro' ? 'true' : undefined}
                          onClick={() => setVisionDetailLevel('cinema_pro')}
                          className="nl-prism-chip flex min-h-[42px] items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold"
                        >
                          {visionDetailLevel === 'cinema_pro' && (
                            <span className="nl-prism-chip-dot" aria-hidden="true" />
                          )}
                          <span>Detailed Cinema</span>
                        </button>
                        <button
                          type="button"
                          data-active={visionDetailLevel === 'concise' ? 'true' : undefined}
                          onClick={() => setVisionDetailLevel('concise')}
                          className="nl-prism-chip flex min-h-[42px] items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold"
                        >
                          {visionDetailLevel === 'concise' && (
                            <span className="nl-prism-chip-dot" aria-hidden="true" />
                          )}
                          <span>Concise</span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!visionFile || isAnalyzingVision}
                      data-loading={isAnalyzingVision ? 'true' : undefined}
                      onClick={() => void handleAnalyzeVisionImage()}
                      className="nl-prism-cta mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold"
                    >
                      {isAnalyzingVision ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Analyzing image...</span>
                        </>
                      ) : (
                        <>
                          <ScanSearch className="h-4 w-4" />
                          <span>Analyze Image</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                <section className="space-y-5 lg:col-span-7">
                  <div className="nl-prism-surface rounded-2xl p-5">
                    {!visionResult ? (
                      <div className="nl-prism-frame flex min-h-[380px] flex-col items-center justify-center rounded-xl border-dashed p-8 text-center">
                        <ScanSearch className="mb-3 h-8 w-8 text-sky-700/70" />
                        <h3 className="text-sm font-bold text-slate-900">
                          Extracted prompt details will appear here
                        </h3>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-3">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Extracted Prompt
                            </h3>
                            <p className="text-[11px] text-slate-600">
                              Suggested Aspect: {visionResult.suggestedAspect}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleApplyVisionToCreate}
                            className="nl-prism-cta inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Use in Studio</span>
                          </button>
                        </div>

                        {/* English Generation Prompt */}
                        <div className="nl-prism-well rounded-xl p-3.5">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">
                              English Prompt
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(
                                  visionResult.englishPrompt,
                                );
                                showTransientNotice('Prompt copied to clipboard.');
                              }}
                              className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-800"
                            >
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </button>
                          </div>
                          <p
                            dir="ltr"
                            className="text-left font-mono text-xs leading-relaxed text-slate-800"
                          >
                            {visionResult.englishPrompt}
                          </p>
                        </div>

                        {/* Arabic Summary */}
                        {visionResult.arabicSummary && (
                          <div className="nl-prism-well rounded-xl p-3.5">
                            <span className="mb-1 block text-xs font-bold text-slate-900">
                              Summary
                            </span>
                            <p dir="auto" className="text-xs leading-relaxed text-slate-700">
                              {visionResult.arabicSummary}
                            </p>
                          </div>
                        )}

                        {/* Negative Prompt */}
                        {visionResult.negativePrompt && (
                          <div className="nl-prism-well rounded-xl p-3.5">
                            <span className="mb-1 block text-xs font-bold text-slate-800">
                              Negative Prompt
                            </span>
                            <p
                              dir="ltr"
                              className="text-left font-mono text-[11px] text-slate-600"
                            >
                              {visionResult.negativePrompt}
                            </p>
                          </div>
                        )}

                        {/* Style Tags */}
                        {visionResult.styleTags.length > 0 && (
                          <div>
                            <span className="mb-2 block text-xs font-semibold text-slate-800">
                              Style Tags
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {visionResult.styleTags.map((tag, i) => (
                                <span
                                  key={`${tag}_${i}`}
                                  className="rounded-lg border border-slate-900/12 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-800"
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
                TAB 4: 3D Models (.glb)
               ===================================================================== */}
            {activeTab === 'model3d' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="space-y-5 lg:col-span-5">
                  <div className="nl-prism-surface rounded-2xl p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-xs font-bold text-slate-900">
                        3D Model Generator (.glb)
                      </h2>
                      <Box className="h-4 w-4 text-sky-700" />
                    </div>

                    {/* Optional Reference Image Upload (Image-to-3D) */}
                    <div className="nl-prism-well mb-3 rounded-xl p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-800">
                          Reference Image (Optional)
                        </span>
                        <button
                          type="button"
                          onClick={() => ref3dUploadInputRef.current?.click()}
                          className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-800"
                        >
                          <Upload className="h-3 w-3 text-sky-700" />
                          <span>{ref3dPreviewUrl ? 'Change' : 'Upload'}</span>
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
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-900/12 bg-white/90 p-2">
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            <img
                              src={ref3dPreviewUrl}
                              alt="3D reference"
                              className="h-12 w-12 shrink-0 rounded-lg border border-slate-900/12 bg-white object-cover"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-semibold text-slate-900">
                                {ref3dFile?.name || 'Reference ready'}
                              </div>
                              <div className="text-[10px] text-slate-600">
                                Image-to-3D GLB mesh with PBR textures
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleClear3dReferenceFile}
                            aria-label="Remove reference image"
                            className="nl-prism-btn rounded-lg p-1.5 text-slate-600 hover:text-rose-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10px] leading-relaxed text-slate-600">
                          Upload a single object image for Image-to-3D, or leave empty to generate from text.
                        </p>
                      )}
                    </div>

                    <label
                      htmlFor="ai-3d-prompt-input"
                      className="mb-2 block text-xs font-semibold text-slate-800"
                    >
                      3D Prompt {ref3dBase64 ? '(Optional with image)' : ''}
                    </label>
                    <textarea
                      id="ai-3d-prompt-input"
                      dir="auto"
                      rows={4}
                      value={prompt3d}
                      onChange={(e) => setPrompt3d(e.target.value)}
                      placeholder="Describe the 3D object to generate..."
                      className="nl-prism-input w-full rounded-xl p-3 text-xs leading-relaxed"
                    />

                    {/* Auto-Translate 3D Prompt Toggle */}
                    <div className="nl-prism-well mt-3 flex items-center justify-between rounded-xl px-3 py-2.5">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Auto-Enhance 3D Prompt
                        </div>
                        <div className="text-[10px] text-slate-600">
                          Optimizes prompt geometry details
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Auto-Enhance 3D Prompt"
                        aria-checked={autoEnhance3d}
                        onClick={() => setAutoEnhance3d((v) => !v)}
                        className="nl-prism-switch relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full"
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full transition ${
                            autoEnhance3d
                              ? 'translate-x-6 bg-white shadow-sm'
                              : 'translate-x-1 bg-slate-500'
                          }`}
                        />
                      </button>
                    </div>

                    {/* 3D Guidance Sliders & Seed */}
                    <div className="nl-prism-well mt-4 space-y-3 rounded-xl p-3">
                      <div>
                        <div className="mb-1.5 flex justify-between text-[11px] text-slate-700">
                          <span>Structure Guidance (1–10)</span>
                          <span className="font-mono font-bold text-slate-950">{ssCfgScale}</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={0.5}
                          value={ssCfgScale}
                          onChange={(e) => setSsCfgScale(Number(e.target.value))}
                          className="nl-prism-slider w-full"
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex justify-between text-[11px] text-slate-700">
                          <span>Texture Guidance (1–10)</span>
                          <span className="font-mono font-bold text-slate-950">{slCfgScale}</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          step={0.5}
                          value={slCfgScale}
                          onChange={(e) => setSlCfgScale(Number(e.target.value))}
                          className="nl-prism-slider w-full"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-700">
                          Seed (Optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={seed3dInput}
                          onChange={(e) => setSeed3dInput(e.target.value)}
                          placeholder="Leave blank for random seed"
                          className="nl-prism-input w-full rounded-lg px-2.5 py-1.5 font-mono text-xs placeholder:font-sans"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isGenerating3d}
                      data-loading={isGenerating3d ? 'true' : undefined}
                      onClick={() => void handleGenerate3dModel()}
                      className="nl-prism-cta mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold"
                    >
                      {isGenerating3d ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{get3dStageLabelEn(stage3d)}</span>
                        </>
                      ) : (
                        <>
                          <Box className="h-4 w-4" />
                          <span>
                            {ref3dBase64 ? 'Convert to 3D Model' : 'Generate 3D Model'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                <section className="space-y-5 lg:col-span-7">
                  {isGenerating3d && (
                    <div className="nl-prism-surface flex items-center gap-4 rounded-2xl p-4">
                      {stage3dPreviewDataUrl ? (
                        <img
                          src={stage3dPreviewDataUrl}
                          alt="Reference preview"
                          className="h-16 w-16 shrink-0 rounded-xl border border-slate-900/12 bg-white object-cover"
                        />
                      ) : (
                        <div className="nl-prism-well flex h-16 w-16 shrink-0 items-center justify-center rounded-xl">
                          <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-600" />
                          <span>{get3dStageLabelEn(stage3d)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span
                            className={`rounded-md border px-2 py-0.5 ${
                              stage3d === 'preparing_image'
                                ? 'border-sky-600 bg-sky-50 font-semibold text-sky-950'
                                : 'border-slate-900/10 bg-white/70 text-slate-600'
                            }`}
                          >
                            1. Reference
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 ${
                              stage3d === 'generating_3d'
                                ? 'border-sky-600 bg-sky-50 font-semibold text-sky-950'
                                : 'border-slate-900/10 bg-white/70 text-slate-600'
                            }`}
                          >
                            2. Mesh & PBR
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 ${
                              stage3d === 'downloading'
                                ? 'border-sky-600 bg-sky-50 font-semibold text-sky-950'
                                : 'border-slate-900/10 bg-white/70 text-slate-600'
                            }`}
                          >
                            3. Viewer
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {!active3dModel ? (
                    <div className="nl-prism-surface flex min-h-[420px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
                      <Box className="mb-3 h-10 w-10 text-sky-700/75" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {isGenerating3d
                          ? get3dStageLabelEn(stage3d)
                          : '3D Model Preview (.glb)'}
                      </h3>
                      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
                        Enter a prompt or upload an image to generate an interactive 3D GLB model.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <GlbOrbitViewer
                        glbBlob={active3dModel.blob}
                        promptLabel={active3dModel.prompt}
                      />

                      <div className="nl-prism-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5">
                        <div className="flex items-center gap-2 text-xs text-slate-700">
                          <span className="rounded-lg border border-slate-900/12 bg-white/85 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800">
                            Seed: #{active3dModel.seed}
                          </span>
                          <span className="rounded-lg border border-slate-900/12 bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                            {(active3dModel.blob.size / 1024).toFixed(1)} KB · GLB 2.0
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDownload3dGlb(active3dModel)}
                          className="nl-prism-cta inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                        >
                          <Download className="h-4 w-4" />
                          <span>Download .glb</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* =====================================================================
                TAB 5: My Vault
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
                TAB 6: Explore Gallery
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
                    setErrorMessage('Could not send image to BG RE.');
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
                    setErrorMessage('Could not send image to AI Video.');
                  }
                }}
              />
            )}

            {/* =====================================================================
                TAB 7: Admin Moderation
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

          {/* Uploaded Reference Vault Picker Modal */}
          <UploadedVaultPickerModal
            open={showUploadPicker}
            userId={signedInUserId}
            onClose={() => setShowUploadPicker(false)}
            onSelectUpload={handleSelectVaultUploadAsReference}
          />

          {/* Saved Prompts Drawer */}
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

          {/* Admin-Only Model Trash Bin Modal */}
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
              className="fixed inset-0 z-[10600] flex items-center justify-center bg-slate-900/65 px-2.5 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] sm:p-4 sm:backdrop-blur-xl"
              onClick={() => {
                setLightboxImage(null);
                setRemoteLightbox(null);
              }}
            >
              <div
                className="nl-prism-surface relative max-h-[90dvh] w-full max-w-5xl overflow-y-auto overscroll-contain rounded-2xl p-2.5 sm:p-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-2 flex items-center justify-between gap-3 px-1.5 sm:px-2">
                  <p dir="auto" className="truncate text-xs font-semibold text-slate-900">
                    {lightboxImage ? lightboxImage.prompt : remoteLightbox?.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxImage(null);
                      setRemoteLightbox(null);
                    }}
                    className="nl-prism-btn flex h-11 w-11 sm:h-auto sm:w-auto items-center justify-center rounded-lg p-1.5 text-slate-700 hover:text-slate-950"
                    aria-label="Close preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="nl-prism-frame relative overflow-hidden rounded-xl p-1">
                  <PrismCornerReticles />
                  <img
                    src={lightboxImage ? lightboxImage.objectUrl : remoteLightbox?.url}
                    alt={lightboxImage ? lightboxImage.prompt : remoteLightbox?.prompt || ''}
                    className="mx-auto max-h-[75dvh] sm:max-h-[calc(100dvh-12rem)] w-auto rounded-lg object-contain"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </StudioGlassShell>
  );
}

export default AiImagesPage;
