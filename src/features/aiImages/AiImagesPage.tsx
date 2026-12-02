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
  Box,
  CheckCircle2,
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
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Plus,
  RefreshCw,
  ScanSearch,
  Scissors,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppContext } from '../../context/AppContext';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { runStudioTextAssist } from '../studioAssist/textAssistClient';
import {
  setPendingBgReHandoff,
  setPendingEditorialCoverHandoff,
} from '../sub/subHandoffStore';
import { sanitizeStem } from '../sub/subtitleExporters';
import {
  analyzeImageToPrompt,
  convertImageBlobFormat,
  fileToNormalizedBase64,
  generateStudio3dModel,
  generateStudioImage,
} from './aiImagesClient';
import {
  AI_IMAGE_ASPECT_PRESETS,
  AI_IMAGE_EDIT_TIERS,
  AI_IMAGE_STYLE_CHIPS,
  AI_IMAGE_TIERS,
  type AiImageAspectId,
  type AiImageEditTierId,
  type AiImageStudioTab,
  type AiImageTextTierId,
  type AiImageTierId,
  type Generated3dModelItem,
  type GeneratedSessionImage,
  type GenerationProgressStage,
  type ImageExportFormat,
  type ReferenceImageSlot,
  type VaultUploadRecord,
  type VisionDetailLevel,
  type VisionPromptAnalysisResult,
} from './aiImagesTypes';
import {
  fetchVaultImageAsReference,
  saveGeneratedImageToVault,
  saveUploadedRefToVault,
  updateVaultImageItem,
} from './aiImagesVaultClient';
import { AdminModerationTab } from './components/AdminModerationTab';
import { ExploreGalleryTab } from './components/ExploreGalleryTab';
import { GenerationProgressCard } from './components/GenerationProgressCard';
import { GlbOrbitViewer } from './components/GlbOrbitViewer';
import { MyVaultTab } from './components/MyVaultTab';
import { UploadedVaultPickerModal } from './components/UploadedVaultPickerModal';

export interface AiImagesPageProps {
  onClose: () => void;
}

export function AiImagesPage({ onClose }: AiImagesPageProps) {
  const { openBgRe, openSub } = useAppContext();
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

  // Tab 1 (Text-to-Image) & Tab 2 (Image-to-Image) state
  const [selectedTextTier, setSelectedTextTier] =
    useState<AiImageTextTierId>('flux_1_schnell_cf');
  const [selectedEditTier, setSelectedEditTier] =
    useState<AiImageEditTierId>('edit_multi_ultra');
  const [prompt, setPrompt] = useState<string>('');
  const [autoEnhancePrompt, setAutoEnhancePrompt] = useState<boolean>(true);
  const [showNegativeAccordion, setShowNegativeAccordion] = useState<boolean>(false);
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [selectedStyleChipIds, setSelectedStyleChipIds] = useState<string[]>([]);
  const [aspectId, setAspectId] = useState<AiImageAspectId>('1:1');

  // Full Studio Sliders: Steps (1-50), CFG Scale / Guidance (1.5-15), Seed Lock / Randomize
  const [showAdvancedAccordion, setShowAdvancedAccordion] = useState<boolean>(true);
  const [steps, setSteps] = useState<number>(4);
  const [guidance, setGuidance] = useState<number>(3.5);
  const [seedInput, setSeedInput] = useState<string>('');
  const [isSeedLocked, setIsSeedLocked] = useState<boolean>(false);

  // Tab 2: Reference Images (1 to 3 slots) + Before/After split slider position (0..100)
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

  // Tab 4: Text-to-3D `.glb` (`POST /studio/3d`)
  const [prompt3d, setPrompt3d] = useState<string>('');
  const [autoEnhance3d, setAutoEnhance3d] = useState<boolean>(true);
  const [seed3dInput, setSeed3dInput] = useState<string>('');
  const [ssCfgScale, setSsCfgScale] = useState<number>(7.5);
  const [slCfgScale, setSlCfgScale] = useState<number>(3.0);
  const [isGenerating3d, setIsGenerating3d] = useState<boolean>(false);
  const [models3d, setModels3d] = useState<Generated3dModelItem[]>([]);
  const [active3dId, setActive3dId] = useState<string | null>(null);

  // Shared Status, Live Progress & Gallery states
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationStage, setGenerationStage] =
    useState<GenerationProgressStage>('enhancing');
  const [generationElapsedMs, setGenerationElapsedMs] = useState<number>(0);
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
  const abortControllerRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef<boolean>(false);
  const errorBoxRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (errorMessage && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMessage]);

  useOverlayPageFrame({ onClose });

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

  // Cleanup session ObjectURLs on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const currentTierSpec = useMemo(() => {
    if (activeTab === 'edit') {
      return (
        AI_IMAGE_EDIT_TIERS.find((t) => t.id === selectedEditTier) ??
        AI_IMAGE_EDIT_TIERS[0]
      );
    }
    return (
      AI_IMAGE_TIERS.find((t) => t.id === selectedTextTier) ?? AI_IMAGE_TIERS[0]
    );
  }, [activeTab, selectedEditTier, selectedTextTier]);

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

  const handleSelectTextTier = (tierId: AiImageTextTierId) => {
    setSelectedTextTier(tierId);
    const spec = AI_IMAGE_TIERS.find((t) => t.id === tierId);
    if (spec) {
      setSteps(spec.defaultSteps);
      setGuidance(spec.defaultGuidance);
    }
  };

  const handleSelectEditTier = (tierId: AiImageEditTierId) => {
    setSelectedEditTier(tierId);
    const spec = AI_IMAGE_EDIT_TIERS.find((t) => t.id === tierId);
    if (spec) {
      setSteps(spec.defaultSteps);
      setGuidance(spec.defaultGuidance);
    }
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
    async (files: FileList | File[]) => {
      const incoming = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (incoming.length === 0) return;

      setErrorMessage(null);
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
        setReferences((prev) => [...prev, ...createdSlots].slice(0, 3));
        setActiveTab('edit');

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
    [signedInUserId],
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
      setReferences((prev) => [...prev, slot].slice(0, 3));
      setActiveTab('edit');
      showTransientNotice('تم استدعاء الصورة من خزينتك وإضافتها كمرجع للتعديل.');
    },
    [showTransientNotice],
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

  const handleCancelGeneration = useCallback(() => {
    userCancelledRef.current = true;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setGenerationElapsedMs(0);
    showTransientNotice('تم إلغاء المهمة البصرية بنجاح.');
  }, [showTransientNotice]);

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
          : 'تمت إعادة الصورة إلى الوضع الخاص في خزينتك.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'تعذر تحديث حالة النشر.');
    } finally {
      setPublishingImageId(null);
    }
  };

  const handleGenerateImage = async () => {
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
    setIsGenerating(true);
    setGenerationStage(autoEnhancePrompt ? 'enhancing' : 'generating');
    setGenerationElapsedMs(0);

    userCancelledRef.current = false;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const startedAt = Date.now();
    const tickId = window.setInterval(() => {
      setGenerationElapsedMs(Date.now() - startedAt);
    }, 100);
    const stageTimeoutId = window.setTimeout(() => {
      setGenerationStage((prev) => (prev === 'enhancing' ? 'generating' : prev));
    }, 850);

    try {
      const styleSuffixes = AI_IMAGE_STYLE_CHIPS.filter((c) =>
        selectedStyleChipIds.includes(c.id),
      ).map((c) => c.promptSuffix);

      const composedPrompt =
        styleSuffixes.length > 0
          ? `${cleanPrompt}, ${styleSuffixes.join(', ')}`
          : cleanPrompt;

      const parsedSeed =
        seedInput.trim() !== '' && Number.isFinite(Number(seedInput.trim()))
          ? Math.max(0, Math.floor(Number(seedInput.trim())))
          : null;

      const targetTier: AiImageTierId = isEditMode
        ? selectedEditTier
        : selectedTextTier;

      const result = await generateStudioImage({
        prompt: composedPrompt,
        negativePrompt: negativePrompt.trim(),
        tier: targetTier,
        width: currentAspectSpec.width,
        height: currentAspectSpec.height,
        steps,
        guidance,
        seed: parsedSeed,
        enhancePrompt: autoEnhancePrompt,
        referenceImages: isEditMode ? references.map((r) => r.base64) : undefined,
        signal: controller.signal,
      });

      setGenerationStage('finalizing');

      const objectUrl = URL.createObjectURL(result.blob);
      objectUrlsRef.current.push(objectUrl);

      if (isSeedLocked) {
        setSeedInput(String(result.seed));
      }

      const localId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newItem: GeneratedSessionImage = {
        id: localId,
        blob: result.blob,
        objectUrl,
        prompt: cleanPrompt,
        enhancedPrompt: result.enhancedPrompt,
        negativePrompt: negativePrompt.trim(),
        tierId: targetTier,
        usedTierId: result.usedTier,
        usedModelName: result.usedModelName,
        aspectId,
        width: currentAspectSpec.width,
        height: currentAspectSpec.height,
        seed: result.seed,
        steps,
        guidance,
        elapsedMs: result.elapsedMs ?? Date.now() - startedAt,
        createdAt: Date.now(),
        mode: isEditMode ? 'image_edit' : 'text_to_image',
        beforePreviewUrl: isEditMode ? references[0]?.previewUrl : undefined,
        isPublic: false,
        vaultSyncState: signedInUserId ? 'saving' : 'idle',
      };

      setGallery((prev) => [newItem, ...prev]);
      setActiveImageId(newItem.id);

      // Auto-save to user's personal cloud vault in the background when signed in
      if (signedInUserId) {
        void saveGeneratedImageToVault({
          userId: signedInUserId,
          authorName: authorDisplayName,
          blob: result.blob,
          prompt: cleanPrompt,
          enhancedPrompt: result.enhancedPrompt,
          tier: result.usedTier,
          width: currentAspectSpec.width,
          height: currentAspectSpec.height,
          seed: result.seed,
          isPublic: false,
        })
          .then((saved) => {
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
          })
          .catch(() => {
            setGallery((prev) =>
              prev.map((img) =>
                img.id === localId ? { ...img, vaultSyncState: 'error' } : img,
              ),
            );
          });
      }

      const secStr = ((result.elapsedMs ?? Date.now() - startedAt) / 1000).toFixed(1);
      const resolvedModelLabel =
        result.usedModelName || tierLabelById(result.usedTier);
      if (result.usedTier !== targetTier) {
        showTransientNotice(
          `تم التوليد خلال ${secStr} ث عبر النموذج البديل (${resolvedModelLabel}).`,
        );
      } else {
        showTransientNotice(
          `تم توليد الصورة بنجاح خلال ${secStr} ثانية عبر ${resolvedModelLabel}.`,
        );
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (userCancelledRef.current) {
          userCancelledRef.current = false;
          return;
        }
        setErrorMessage(
          'انتهت مهلة الاتصال بالخادم أو انقطع الطلب — يرجى المحاولة مرة أخرى أو اختيار نموذج أسرع مثل FLUX.1 Schnell أو Pollinations.',
        );
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذر توليد الصورة حالياً، يرجى المحاولة مرة أخرى.',
      );
    } finally {
      window.clearInterval(tickId);
      window.clearTimeout(stageTimeoutId);
      setIsGenerating(false);
    }
  };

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

  // Tab 4: Text-to-3D `.glb` handler
  const handleGenerate3dModel = async () => {
    const cleanPrompt = prompt3d.trim();
    if (!cleanPrompt) {
      setErrorMessage('يرجى كتابة وصف المجسم ثلاثي الأبعاد أولاً.');
      return;
    }
    setErrorMessage(null);
    setIsGenerating3d(true);
    try {
      const parsedSeed =
        seed3dInput.trim() !== '' && Number.isFinite(Number(seed3dInput.trim()))
          ? Math.max(0, Math.floor(Number(seed3dInput.trim())))
          : null;

      const res = await generateStudio3dModel({
        prompt: cleanPrompt,
        seed: parsedSeed,
        ssCfgScale,
        slCfgScale,
        enhancePrompt: autoEnhance3d,
      });

      const objectUrl = URL.createObjectURL(res.glbBlob);
      objectUrlsRef.current.push(objectUrl);

      const newModel: Generated3dModelItem = {
        id: `glb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        blob: res.glbBlob,
        objectUrl,
        prompt: cleanPrompt,
        seed: res.seed,
        ssCfgScale,
        slCfgScale,
        createdAt: Date.now(),
      };

      setModels3d((prev) => [newModel, ...prev]);
      setActive3dId(newModel.id);
      showTransientNotice('تم توليد المجسم ثلاثي الأبعاد (.glb) بنجاح.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذر توليد المجسم ثلاثي الأبعاد حالياً.',
      );
    } finally {
      setIsGenerating3d(false);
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
      await addReferenceFiles([file]);
      setActiveTab('edit');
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

  const tierLabelById = useCallback((tierId: AiImageTierId) => {
    const foundText = AI_IMAGE_TIERS.find((t) => t.id === tierId);
    if (foundText) return foundText.labelAr;
    const foundEdit = AI_IMAGE_EDIT_TIERS.find((t) => t.id === tierId);
    if (foundEdit) return foundEdit.labelAr;
    return AI_IMAGE_TIERS[0].labelAr;
  }, []);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 overflow-y-auto bg-black text-white selection:bg-white selection:text-black"
    >
      {/* Top Studio Header Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-[#09090b] shadow-[0_12px_30px_rgba(0,0,0,0.9)]">
              <ImagePlus className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  AI Images — استوديو الصور والمجسمات الذكي
                </h1>
                <span className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-zinc-200">
                  استوديو متكامل
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                إنشاء صور سينمائية، تعديل ودمج المراجع، تحليل الصور إلى وصف، وتوليد مجسمات 3D بخصوصية تامة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-[#09090b] px-3 py-1.5 text-xs text-zinc-300 sm:flex">
              <ShieldCheck className="h-3.5 w-3.5 text-white" />
              <span>
                {signedInUserId
                  ? 'خزينتك السحابية مفعّلة — حفظ تلقائي لصورك'
                  : 'جلسة فورية خاصة — سجّل الدخول لحفظ صورك'}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090b] px-3.5 py-2 text-xs font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
            >
              <span>العودة</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 7-Tab Navigation Bar */}
        <div className="mx-auto max-w-7xl px-4 pb-3 sm:px-6">
          <div
            role="tablist"
            aria-label="أقسام استوديو الصور الذكي"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/10 bg-[#09090b] p-1.5"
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
              <span>خزينتي</span>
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
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Status / Error Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-red-500/60 bg-red-950/90 px-4 py-3 text-xs text-red-100 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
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
          <div className="mb-5 flex items-center gap-2 rounded-2xl border border-white/20 bg-[#09090b] px-4 py-3 text-xs text-zinc-200 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {/* =====================================================================
            TABS 1 & 2: إنشاء صورة (Text-to-Image) & تعديل ودمج الصور (Image-to-Image)
           ===================================================================== */}
        {(activeTab === 'create' || activeTab === 'edit') && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Right Column in RTL (Controls & Prompt Studio — 5 cols) */}
            <section className="space-y-5 lg:col-span-5">
              {/* Tab 2 Multi-Reference Upload Zone (1 to 3 reference images) */}
              {activeTab === 'edit' && (
                <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      الصور المرجعية للتعديل أو الدمج ({references.length}/3)
                    </span>
                    {references.length < 3 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowUploadPicker(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white hover:text-white"
                        >
                          <FolderOpen className="h-3 w-3" />
                          <span>اختيار من خزينة صوري المرفوعة</span>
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
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition ${
                        isDraggingRef
                          ? 'border-white bg-white/10'
                          : 'border-white/20 bg-black/60 hover:border-white/40 hover:bg-white/[0.03]'
                      }`}
                    >
                      <Upload className="mb-2 h-5 w-5 text-zinc-300" />
                      <p className="text-xs font-medium text-white">
                        اسحب وأفلت حتى 3 صور مرجعية هنا أو اضغط للاختيار
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        لتعديل عناصر الصورة أو دمج أسلوب ومحتوى عدة صور مرجعية مع مقارنة قبل/بعد
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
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

                      {references.length < 3 && (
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

              {/* Model Selector (9 Real Models for Create, 3 Models for Edit) */}
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-3 flex items-center justify-between">
                  <label className="text-xs font-bold text-white">
                    {activeTab === 'edit'
                      ? 'نموذج التعديل ودمج المراجع (3 نماذج)'
                      : 'اختر نموذج توليد الصور (9 نماذج حقيقية مع تبديل تلقائي)'}
                  </label>
                  <span className="rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-300">
                    تبديل ذكي تلقائي
                  </span>
                </div>

                <div className="space-y-2">
                  {(activeTab === 'edit' ? AI_IMAGE_EDIT_TIERS : AI_IMAGE_TIERS).map(
                    (tier) => {
                      const isSelected =
                        activeTab === 'edit'
                          ? selectedEditTier === tier.id
                          : selectedTextTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() =>
                            activeTab === 'edit'
                              ? handleSelectEditTier(tier.id as AiImageEditTierId)
                              : handleSelectTextTier(tier.id as AiImageTextTierId)
                          }
                          className={`w-full rounded-xl border p-3 text-right transition ${
                            isSelected
                              ? 'border-white bg-white text-black shadow-[0_14px_30px_rgba(0,0,0,0.9)]'
                              : 'border-white/10 bg-black/60 text-white hover:border-white/25 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
                                  isSelected
                                    ? 'bg-black text-white'
                                    : 'border border-white/15 bg-white/[0.06] text-zinc-200'
                                }`}
                              >
                                {tier.rank}
                              </span>
                              <span className="text-xs font-bold" dir="ltr">
                                {tier.labelAr}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                                  isSelected
                                    ? 'bg-black/10 text-zinc-800'
                                    : 'border border-white/10 bg-white/[0.03] text-zinc-400'
                                }`}
                              >
                                {tier.providerBadge}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                  isSelected
                                    ? 'bg-black/15 text-black'
                                    : 'border border-white/10 bg-white/[0.05] text-zinc-300'
                                }`}
                              >
                                {tier.badgeAr}
                              </span>
                            </div>
                          </div>
                          <p
                            className={`mt-1.5 text-[11px] leading-relaxed ${
                              isSelected ? 'text-zinc-800' : 'text-zinc-400'
                            }`}
                          >
                            {tier.descAr}
                          </p>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Prompt Studio, Style Presets, Aspect Ratios & Full Sliders */}
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ai-images-prompt-input"
                    className="text-xs font-bold text-white"
                  >
                    {activeTab === 'edit'
                      ? 'وصف التعديل أو الدمج المطلوب (بالعربية أو الإنجليزية)'
                      : 'وصف الصورة المطلوبة (بالعربية أو الإنجليزية)'}
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleEnhancePromptPreview()}
                    disabled={isEnhancingText || !prompt.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:border-white/35 hover:bg-white/10 disabled:opacity-40"
                  >
                    {isEnhancingText ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Wand2 className="h-3 w-3" />
                    )}
                    <span>توسيع الوصف الآن</span>
                  </button>
                </div>

                <textarea
                  id="ai-images-prompt-input"
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    activeTab === 'edit'
                      ? 'مثال: اجعل الإضاءة سينمائية داكنة بأسلوب النوير مع الحفاظ على ملامح الشخصية...'
                      : 'مثال: بورتريه سينمائي لشاعر عربي في مكتبة كلاسيكية مضاءة بالشموع، تفاصيل دقيقة جداً...'
                  }
                  className="w-full rounded-xl border border-white/15 bg-black p-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
                />

                {/* Auto-Translate & Enhance Toggle */}
                <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/60 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-white" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        تحسين وترجمة الوصف تلقائياً
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        يحول الوصف العربي أو المختصر إلى وصف بصري احترافي عالي الدقة
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoEnhancePrompt}
                    onClick={() => setAutoEnhancePrompt((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                      autoEnhancePrompt
                        ? 'border-white bg-white'
                        : 'border-white/20 bg-zinc-900'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition ${
                        autoEnhancePrompt
                          ? '-translate-x-1 bg-black'
                          : '-translate-x-5 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                {/* Visual Style Chips */}
                <div className="mt-4">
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
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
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

                {/* Aspect Ratio Presets (16px multiples within 1,062,400 px max) */}
                <div className="mt-4">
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

                {/* Negative Prompt Accordion */}
                <div className="mt-4 border-t border-white/10 pt-3">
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

                {/* Full Studio Sliders: Steps (1-50), CFG Scale (1.5-15), Seed Lock / Randomize */}
                <div className="mt-3 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedAccordion((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sliders className="h-3.5 w-3.5" />
                      <span>إعدادات الاستوديو الدقيقة (Steps / CFG Scale / Seed)</span>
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
                          <span>عدد خطوات المعالجة (Steps: 1–{currentTierSpec.maxSteps})</span>
                          <span className="font-mono font-bold text-white">{steps}</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={currentTierSpec.maxSteps}
                          value={Math.min(steps, currentTierSpec.maxSteps)}
                          onChange={(e) => setSteps(Number(e.target.value))}
                          className="w-full accent-white"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-[11px] text-zinc-300">
                          <span>قوة الالتزام بالوصف (CFG Scale: 1.5–15)</span>
                          <span className="font-mono font-bold text-white">{guidance}</span>
                        </div>
                        <input
                          type="range"
                          min={1.5}
                          max={15}
                          step={0.5}
                          value={guidance}
                          onChange={(e) => setGuidance(Number(e.target.value))}
                          className="w-full accent-white"
                        />
                      </div>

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
                              <span>{isSeedLocked ? 'البذرة مثبتة' : 'تثبيت البذرة'}</span>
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

                {/* Inline High-Contrast Error Banner right above Generate Button */}
                {errorMessage && (
                  <div
                    ref={errorBoxRef}
                    role="alert"
                    className="mt-4 flex items-start justify-between gap-2.5 rounded-xl border border-red-500/60 bg-red-950/90 px-3.5 py-2.5 text-xs text-red-100"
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

                {/* Primary Generate Action Button */}
                <button
                  type="button"
                  onClick={() => void handleGenerateImage()}
                  disabled={isGenerating}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-black shadow-[0_14px_30px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200 disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>جاري توليد الصورة بجودة الاستوديو...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {activeTab === 'edit'
                          ? 'تطبيق التعديل وتوليد الصورة'
                          : 'توليد الصورة الآن'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Left Column in RTL (Active Preview Stage & Session Gallery — 7 cols) */}
            <section className="space-y-5 lg:col-span-7">
              {/* Active Canvas Stage */}
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-white" />
                    <h2 className="text-xs font-bold text-white">
                      مسرح العرض والمعاينة الفورية
                    </h2>
                  </div>

                  {activeImage && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg border border-white/10 bg-black px-2.5 py-1 text-[11px] text-zinc-300">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2.5 py-1 font-mono text-[11px] text-zinc-200 hover:border-white/40 hover:text-white"
                        title="اضغط لتثبيت رقم البذرة (Seed)"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Seed: {activeImage.seed}</span>
                      </button>
                      <span
                        dir="ltr"
                        className="rounded-lg border border-white/15 bg-black px-2.5 py-1 text-[11px] font-medium text-zinc-200"
                      >
                        {activeImage.usedModelName || tierLabelById(activeImage.usedTierId)}
                      </span>
                    </div>
                  )}
                </div>

                {isGenerating ? (
                  <GenerationProgressCard
                    stage={generationStage}
                    elapsedMs={generationElapsedMs}
                    tier={currentTierSpec}
                    isSignedIn={Boolean(signedInUserId)}
                    onCancel={handleCancelGeneration}
                  />
                ) : !activeImage ? (
                  <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/70 p-8 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-[#09090b]">
                      <ImagePlus className="h-6 w-6 text-zinc-300" />
                    </div>
                    <h3 className="text-sm font-bold text-white">
                      اكتب وصفاً بصرياً واضغط &quot;توليد الصورة الآن&quot;
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                      يمكنك الكتابة بالعربية أو الإنجليزية، واختيار المستوى الأنسب من سلم القدرات البصرية، ثم حفظ النتيجة في خزينتك أو نشرها في المعرض أو إرسالها إلى BG RE والكلمات السينمائية.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Interactive Before/After Split Slider when viewing an edited image with a reference */}
                    {activeImage.beforePreviewUrl && showBeforeAfterCompare ? (
                      <div className="space-y-2">
                        <div className="relative flex max-h-[540px] min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black select-none">
                          <img
                            src={activeImage.objectUrl}
                            alt="بعد التعديل"
                            className="max-h-[520px] w-auto object-contain"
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
                              className="max-h-[520px] w-auto object-contain"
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
                            شريط مقارنة قبل / بعد التعديل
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
                      <div className="group relative flex max-h-[540px] min-h-[360px] items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black">
                        <img
                          src={activeImage.objectUrl}
                          alt={activeImage.prompt}
                          className="max-h-[520px] w-auto object-contain"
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

                    {/* Action Bar: Download (PNG/WebP/JPG) + Cross-Tool Studio Handoffs */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/60 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="صيغة تحميل الصورة"
                          value={downloadFormat}
                          onChange={(e) =>
                            setDownloadFormat(e.target.value as ImageExportFormat)
                          }
                          className="rounded-xl border border-white/15 bg-black px-3 py-2 text-xs font-semibold text-white focus:border-white focus:outline-none"
                        >
                          <option value="image/png">PNG (أعلى جودة)</option>
                          <option value="image/webp">WebP (حجم مضغوط)</option>
                          <option value="image/jpeg">JPG (متوافق شامل)</option>
                        </select>

                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() =>
                            void handleDownloadImage(activeImage, downloadFormat)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)] transition hover:bg-zinc-200 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>تحميل الصورة</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={publishingImageId === activeImage.id}
                          onClick={() => void handleTogglePublishActiveImage(activeImage)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            activeImage.isPublic
                              ? 'bg-white text-black hover:bg-zinc-200'
                              : 'border border-white/25 bg-[#09090b] text-white hover:border-white hover:bg-white/10'
                          }`}
                        >
                          {publishingImageId === activeImage.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : activeImage.isPublic ? (
                            <Globe className="h-3.5 w-3.5" />
                          ) : (
                            <Compass className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {activeImage.isPublic
                              ? 'منشورة في المعرض (Explore)'
                              : 'نشر في المعرض (Explore)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleUseAsReference(activeImage)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090b] px-3 py-2 text-xs font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>استخدام كمرجع للتعديل</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSendToBgRe(activeImage)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090b] px-3 py-2 text-xs font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          <span>إزالة الخلفية (BG RE)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSendToSubEditorialCover(activeImage)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090b] px-3 py-2 text-xs font-semibold text-white transition hover:border-white/35 hover:bg-white/10"
                        >
                          <Clapperboard className="h-3.5 w-3.5" />
                          <span>إرسال كغلاف للكلمات السينمائية</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Session Output Gallery */}
              {gallery.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-white">
                      معرض الجلسة الحالية ({gallery.length})
                    </h3>
                    <span className="text-[11px] text-zinc-400">
                      يُحفظ في ذاكرة المتصفح المؤقتة فقط خلال جلستك
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {gallery.map((item) => {
                      const isCurrent = activeImage?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`group relative overflow-hidden rounded-xl border bg-black transition ${
                            isCurrent
                              ? 'border-white ring-1 ring-white'
                              : 'border-white/10 hover:border-white/30'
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

                          <div className="flex items-center justify-between bg-black/85 px-2 py-1.5 text-[10px] text-zinc-300">
                            <span className="truncate font-mono">
                              #{item.seed} • {item.aspectId}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setLightboxImage(item)}
                                className="rounded p-1 text-zinc-300 hover:bg-white/15 hover:text-white"
                                aria-label="معاينة الصورة"
                              >
                                <Eye className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteGalleryItem(item.id)}
                                className="rounded p-1 text-zinc-300 hover:bg-white/15 hover:text-white"
                                aria-label="حذف الصورة"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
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
            TAB 4: مجسمات 3D (Text-to-3D `.glb` Studio + Interactive Orbit Viewer)
           ===================================================================== */}
        {activeTab === 'model3d' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-xs font-bold text-white">
                    توليد مجسم ثلاثي الأبعاد (.glb) من النص
                  </h2>
                  <Box className="h-4 w-4 text-white" />
                </div>

                <label
                  htmlFor="ai-3d-prompt-input"
                  className="mb-2 block text-xs font-semibold text-zinc-200"
                >
                  وصف المجسم ثلاثي الأبعاد (بالعربية أو الإنجليزية)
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
                      <span>جاري بناء المجسم ثلاثي الأبعاد (.glb)...</span>
                    </>
                  ) : (
                    <>
                      <Box className="h-4 w-4" />
                      <span>توليد مجسم 3D الآن</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            <section className="space-y-5 lg:col-span-7">
              {!active3dModel ? (
                <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
                  <Box className="mb-3 h-10 w-10 text-zinc-400" />
                  <h3 className="text-sm font-bold text-white">
                    {isGenerating3d
                      ? 'جاري تشكيل المجسم ثلاثي الأبعاد وبناء الشبكة الهندسية...'
                      : 'مسرح معاينة المجسمات ثلاثية الأبعاد (.glb)'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                    اكتب وصفاً لأي عنصر أو مجسم واضغط "توليد مجسم 3D الآن" لمعاينته وتدويره بزاوية 360° وتحميله بصيغة GLB القياسية.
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
            userId={signedInUserId}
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

      {/* Uploaded Reference Vault Picker Modal for Tab 2 */}
      <UploadedVaultPickerModal
        open={showUploadPicker}
        userId={signedInUserId}
        onClose={() => setShowUploadPicker(false)}
        onSelectUpload={handleSelectVaultUploadAsReference}
      />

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
            className="relative max-h-[92vh] max-w-5xl overflow-hidden rounded-2xl border border-white/20 bg-[#09090b] p-3 shadow-[0_30px_90px_rgba(0,0,0,0.98)]"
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
                className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 hover:border-white hover:text-white"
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
    </div>
  );
}

export default AiImagesPage;
