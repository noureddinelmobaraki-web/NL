/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BgRePage — NL `BG RE` All-in-One AI Background Remover, Bulk Cutout & Creative Photo Studio (`/NL/bg-re`)
 * - Triple-Engine AI Background Removal (`smart_local`, `studio_local`, `cloud_ultra`) with automatic failover
 * - 4-Language Instant Localization (`ar` RTL default, `en`, `fr`, `pt-BR`) persisted in localStorage
 * - Noir Black (`#000000`) default & Daylight Alabaster (`#F9FAFB`) studio themes
 * - Draggable Before / After Curtain Comparison Slider over checkerboard transparency grid
 * - 5-Layer Non-Destructive Canvas Compositor (Background/DSLR Bokeh -> Text Behind Subject -> Shadow & Sticker -> Subject -> Front Text)
 * - Interactive Magic Brush (Erase / Restore Mask) with Ctrl+Z / Ctrl+Y Undo/Redo
 * - Bulk Batch Processing (50+ images) with 1-click pure TypeScript ZIP download
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Cpu,
  Download,
  Eraser,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Moon,
  Palette,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { consumeHandoff } from '../../core/intentHandoffBus';
import type { PendingBgReHandoff } from '../sub/subHandoffStore';
import { sanitizeStem } from '../sub/subtitleExporters';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { useDualPreUpload } from '../universalVault/useDualPreUpload';
import {
  extractMaskFromCutoutBlob,
  removeImageBackground,
  resetAiBgEngineCache,
} from './aiBgEngine';
import {
  BG_RE_TRANSLATIONS,
  loadBgReLang,
  loadBgReTheme,
  saveBgReLang,
  saveBgReTheme,
} from './bgReI18n';
import {
  DEFAULT_BACKGROUND_CONFIG,
  DEFAULT_COLOR_ADJUST,
  DEFAULT_CUTOUT_EFFECTS,
  DEFAULT_DUAL_ADJUSTMENTS,
  DEFAULT_EXPORT_CONFIG,
  MESH_GRADIENT_PRESETS,
  SOLID_COLOR_PRESETS,
  STUDIO_FONTS,
  type AspectPresetId,
  type BackgroundConfig,
  type BgEngineId,
  type BgReLang,
  type BgReMode,
  type BgReStudioTheme,
  type BgRemovalProgress,
  type BulkQueueItem,
  type ColorAdjustConfig,
  type CutoutEffectsConfig,
  type DualColorAdjustments,
  type ExportConfig,
  type ExportFormatMime,
  type MagicBrushState,
  type StudioFontFamily,
  type StudioInspectorTab,
  type TextLayerItem,
} from './bgReTypes';
import {
  cloneImageData,
  createStudioSampleArtwork,
  exportComposedCanvasBlob,
  formatBytesReadable,
  getTargetCanvasDimensions,
  renderStudioComposite,
} from './canvasCompositor';
import {
  BeforeAfterStage,
  type StageInteractionView,
} from './components/BeforeAfterStage';
import { BulkBatchStudio } from './components/BulkBatchStudio';
import {
  AGENT_SWITCH_TAB_EVENT,
  type DispatchAgentEventDetail,
} from '../agentControl/types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface BgRePageProps {
  onClose: () => void;
}

const MAX_HISTORY_STEPS = 25;

export function BgRePage({ onClose }: BgRePageProps) {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.editorialSerif.id, GOOGLE_FONT_PRESETS.editorialSerif.href);
  }, []);

  const auth = useAuthSessionOptional();
  const { preUploadSilently, getPreStagedVaultPath } = useDualPreUpload('bgRe');
  const [historyOpen, setHistoryOpen] = useState(false);

  const [lang, setLang] = useState<BgReLang>(() => loadBgReLang());
  const [studioTheme, setStudioTheme] = useState<BgReStudioTheme>(() => loadBgReTheme());
  const [mode, setMode] = useState<BgReMode>('single');
  const [engine, setEngine] = useState<BgEngineId>('cloud_ultra');
  const [activeTab, setActiveTab] = useState<StudioInspectorTab>('background');
  const [stageView, setStageView] = useState<StageInteractionView>('compare');

  // Active image & mask state in Single Studio
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [originalImgEl, setOriginalImgEl] = useState<HTMLImageElement | null>(null);
  const [originalDims, setOriginalDims] = useState<{ width: number; height: number }>({
    width: 1080,
    height: 1080,
  });
  const [initialAiMask, setInitialAiMask] = useState<ImageData | null>(null);
  const [currentMask, setCurrentMask] = useState<ImageData | null>(null);
  const [maskHistory, setMaskHistory] = useState<ImageData[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // Processing & status banners
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<BgRemovalProgress | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);

  // Non-destructive 5-layer compositor settings
  const [aspectPreset, setAspectPreset] = useState<AspectPresetId>('original');
  const [background, setBackground] = useState<BackgroundConfig>(DEFAULT_BACKGROUND_CONFIG);
  const [customBgImgEl, setCustomBgImgEl] = useState<HTMLImageElement | null>(null);
  const [textLayers, setTextLayers] = useState<TextLayerItem[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [effects, setEffects] = useState<CutoutEffectsConfig>(DEFAULT_CUTOUT_EFFECTS);
  const [adjustments, setAdjustments] = useState<DualColorAdjustments>(
    DEFAULT_DUAL_ADJUSTMENTS,
  );
  const [adjustTarget, setAdjustTarget] = useState<'subject' | 'background'>('subject');
  const [brush, setBrush] = useState<MagicBrushState>({
    active: false,
    mode: 'erase',
    size: 36,
  });
  const [exportConfig, setExportConfig] = useState<ExportConfig>(DEFAULT_EXPORT_CONFIG);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);

  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const singleUploadInputRef = useRef<HTMLInputElement | null>(null);
  const customBgInputRef = useRef<HTMLInputElement | null>(null);
  const originalUrlRef = useRef<string | null>(null);
  const customBgUrlRef = useRef<string | null>(null);

  const t = useMemo(() => BG_RE_TRANSLATIONS[lang] ?? BG_RE_TRANSLATIONS.ar, [lang]);
  // Unified dark Liquid Glass DNA across all surfaces; toggle adjusts glass frost brightness gently
  const isLightGlass = studioTheme === 'alabaster';
  const isAlabaster = false;

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const onAgentTab = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page !== 'bgRe') return;
      if (detail.tab === 'single' || detail.tab === 'bulk') {
        setMode(detail.tab);
        return;
      }
      if (
        detail.tab === 'background' ||
        detail.tab === 'text' ||
        detail.tab === 'effects' ||
        detail.tab === 'brush' ||
        detail.tab === 'adjust' ||
        detail.tab === 'export'
      ) {
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = `${t.studioTitle} | NL`;
    syncCleanUrl({ page: 'bgRe' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, [t.studioTitle]);

  // Quiet studio mode
  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('bg_re_mode');
    } catch {
      /* ignore */
    }
    return () => {
      try {
        audioManager.releaseBg('bg_re_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Revoke object URLs and release AI worker/model resources on unmount
  useEffect(() => {
    return () => {
      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
      if (customBgUrlRef.current) URL.revokeObjectURL(customBgUrlRef.current);
      resetAiBgEngineCache();
    };
  }, []);

  const handleSelectLang = (nextLang: BgReLang) => {
    setLang(nextLang);
    saveBgReLang(nextLang);
  };

  const handleToggleStudioTheme = () => {
    const next: BgReStudioTheme = studioTheme === 'noir' ? 'alabaster' : 'noir';
    setStudioTheme(next);
    saveBgReTheme(next);
  };

  const pushMaskToHistory = useCallback((mask: ImageData) => {
    const cloned = cloneImageData(mask);
    setCurrentMask(cloned);
    setMaskHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      const next = [...sliced, cloneImageData(cloned)].slice(-MAX_HISTORY_STEPS);
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [historyIndex]);

  const handleUpdateMaskLive = useCallback(
    (nextMask: ImageData, commitHistory: boolean) => {
      setCurrentMask(nextMask);
      if (commitHistory) {
        pushMaskToHistory(nextMask);
      }
    },
    [pushMaskToHistory],
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex >= 0 && historyIndex < maskHistory.length - 1;

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    const target = maskHistory[nextIdx];
    if (target) {
      setHistoryIndex(nextIdx);
      setCurrentMask(cloneImageData(target));
    }
  }, [historyIndex, maskHistory]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= maskHistory.length - 1) return;
    const nextIdx = historyIndex + 1;
    const target = maskHistory[nextIdx];
    if (target) {
      setHistoryIndex(nextIdx);
      setCurrentMask(cloneImageData(target));
    }
  }, [historyIndex, maskHistory]);

  // Keyboard shortcuts for Undo / Redo (Ctrl+Z / Ctrl+Y / Cmd+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Decode HTMLImageElement when originalUrl changes
  const loadHtmlImage = useCallback((url: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('IMAGE_LOAD_ERROR'));
      img.src = url;
    });
  }, []);

  /**
   * Processes a File through the selected neural matting engine (or uses precomputed mask for instant sample demo).
   */
  const loadAndCutImageFile = useCallback(
    async (
      file: File,
      selectedEngine: BgEngineId,
      precomputedMask?: { maskImageData: ImageData; width: number; height: number },
    ) => {
      setErrorMessage(null);
      setNoticeMessage(null);
      setIsProcessing(true);
      setProgressState({
        engine: selectedEngine,
        phase: 'loading_model',
        percent: 10,
      });

      try {
        if (originalUrlRef.current) {
          URL.revokeObjectURL(originalUrlRef.current);
        }
        const objUrl = URL.createObjectURL(file);
        originalUrlRef.current = objUrl;
        setSourceFile(file);
        setOriginalUrl(objUrl);

        const imgEl = await loadHtmlImage(objUrl);
        setOriginalImgEl(imgEl);

        // Dual-purpose silent pre-upload (even in offline/local modes) for archiving & instant Cloud mode reuse
        if (!precomputedMask) {
          void preUploadSilently(file, `BG RE (${selectedEngine})`);
        }

        if (precomputedMask) {
          const w = precomputedMask.width;
          const h = precomputedMask.height;
          setOriginalDims({ width: w, height: h });
          const maskClone = cloneImageData(precomputedMask.maskImageData);
          setInitialAiMask(cloneImageData(maskClone));
          setCurrentMask(maskClone);
          setMaskHistory([cloneImageData(maskClone)]);
          setHistoryIndex(0);
          setNoticeMessage(t.progress.completedNotice);
          window.setTimeout(() => setNoticeMessage(null), 2600);
          return;
        }

        const preStagedVaultPath =
          selectedEngine === 'cloud_ultra' ||
          selectedEngine === 'bria_rmbg_2' ||
          selectedEngine === 'birefnet_dynamic'
            ? await getPreStagedVaultPath(file)
            : undefined;

        const res = await removeImageBackground(
          file,
          selectedEngine,
          (prog) => {
            setProgressState(prog);
          },
          preStagedVaultPath ? { preStagedVaultPath } : undefined,
        );

        setOriginalDims({ width: res.width, height: res.height });
        const maskClone = cloneImageData(res.maskImageData);
        setInitialAiMask(cloneImageData(maskClone));
        setCurrentMask(maskClone);
        setMaskHistory([cloneImageData(maskClone)]);
        setHistoryIndex(0);

        // Silently archive finished cutout for user history & Admin archive
        if (res.cutoutBlob && res.cutoutBlob.size > 0) {
          void recordUniversalVaultItem({
            user: auth?.user,
            category: 'tools',
            tool: 'bgRe',
            title: file.name.replace(/\.[^.]+$/, '') || 'صورة معزولة الخلفية',
            summary: `${res.width}×${res.height} · ${res.usedEngine}`,
            file: res.cutoutBlob,
            fileName: `${sanitizeStem(file.name.replace(/\.[^.]+$/, '') || 'cutout')}.png`,
            mimeType: 'image/png',
            payload: { width: res.width, height: res.height, engine: res.usedEngine },
          });
        }

        if (res.didFallback) {
          setNoticeMessage(t.progress.fallbackNotice);
        } else {
          setNoticeMessage(t.progress.completedNotice);
        }
        window.setTimeout(() => setNoticeMessage(null), 3200);
      } catch {
        setErrorMessage(t.progress.errorGeneric);
      } finally {
        setIsProcessing(false);
        setProgressState(null);
      }
    },
    [auth?.user, getPreStagedVaultPath, loadHtmlImage, preUploadSilently, t.progress],
  );

  // Consume in-memory handoff once on mount (StrictMode-safe)
  useEffect(() => {
    const env = consumeHandoff<PendingBgReHandoff>('bgRe', { consumerId: 'bg_re_page' });
    const file = env?.payload?.file;
    if (!file) return;
    setMode('single');
    void loadAndCutImageFile(file, engine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrySample = async (kind: 'portrait' | 'product') => {
    const sample = await createStudioSampleArtwork(kind);
    await loadAndCutImageFile(sample.file, engine, {
      maskImageData: sample.maskImageData,
      width: sample.width,
      height: sample.height,
    });
  };

  // Re-render 5-layer composite whenever any layer state changes
  const outputDimensions = useMemo(
    () =>
      getTargetCanvasDimensions(
        originalDims.width,
        originalDims.height,
        aspectPreset,
      ),
    [originalDims.width, originalDims.height, aspectPreset],
  );

  useEffect(() => {
    const canvas = compositeCanvasRef.current;
    if (!canvas || !originalImgEl || !currentMask) return undefined;

    renderStudioComposite({
      targetCanvas: canvas,
      originalImage: originalImgEl,
      originalWidth: originalDims.width,
      originalHeight: originalDims.height,
      maskImageData: currentMask,
      aspectPreset,
      background,
      customBgImage: customBgImgEl,
      textLayers,
      effects,
      adjustments,
    });

    if (activeTab !== 'export') return undefined;

    // Debounced live file-size estimation (only when Export tab is active)
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void exportComposedCanvasBlob(canvas, exportConfig).then((blob) => {
        if (!cancelled) {
          setEstimatedBytes(blob.size);
        }
      });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    originalImgEl,
    originalDims.width,
    originalDims.height,
    currentMask,
    aspectPreset,
    background,
    customBgImgEl,
    textLayers,
    effects,
    adjustments,
    exportConfig,
    activeTab,
  ]);

  const handleUploadCustomBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (customBgUrlRef.current) {
      URL.revokeObjectURL(customBgUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    customBgUrlRef.current = url;
    try {
      const img = await loadHtmlImage(url);
      setCustomBgImgEl(img);
      setBackground((prev) => ({ ...prev, kind: 'image', customBgUrl: url }));
    } catch {
      /* ignore */
    }
  };

  const handleAddTextLayer = () => {
    const newId = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultFontSize = Math.round(
      Math.max(48, Math.min(160, outputDimensions.width * 0.11)),
    );
    const newLayer: TextLayerItem = {
      id: newId,
      text: t.text.defaultSampleText,
      placement: 'behind',
      fontFamily: lang === 'ar' ? 'Cairo' : 'Inter',
      fontSize: defaultFontSize,
      fontWeight: 800,
      color: '#FFFFFF',
      strokeColor: '#000000',
      strokeWidth: 3,
      shadowColor: '#000000',
      shadowBlur: 18,
      shadowOffsetX: 0,
      shadowOffsetY: 8,
      rotation: 0,
      x: 0.5,
      y: 0.34,
      opacity: 1,
    };
    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedTextId(newId);
    setStageView('composite');
    setBrush((b) => ({ ...b, active: false }));
  };

  const selectedTextLayer = useMemo(
    () => textLayers.find((l) => l.id === selectedTextId) ?? textLayers[0] ?? null,
    [textLayers, selectedTextId],
  );

  const updateSelectedTextLayer = (patch: Partial<TextLayerItem>) => {
    if (!selectedTextLayer) return;
    setTextLayers((prev) =>
      prev.map((l) => (l.id === selectedTextLayer.id ? { ...l, ...patch } : l)),
    );
  };

  const handleMoveTextLayer = useCallback((id: string, normX: number, normY: number) => {
    setTextLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, x: normX, y: normY } : l)),
    );
  }, []);

  const handleDeleteTextLayer = (id: string) => {
    setTextLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedTextId === id) {
      setSelectedTextId(null);
    }
  };

  const activeColorAdjust: ColorAdjustConfig = adjustments[adjustTarget];
  const updateActiveColorAdjust = (patch: Partial<ColorAdjustConfig>) => {
    setAdjustments((prev) => ({
      ...prev,
      [adjustTarget]: { ...prev[adjustTarget], ...patch },
    }));
  };

  const handleDownloadFinal = async () => {
    const canvas = compositeCanvasRef.current;
    if (!canvas) return;
    const blob = await exportComposedCanvasBlob(canvas, exportConfig);
    const ext =
      exportConfig.format === 'image/webp'
        ? 'webp'
        : exportConfig.format === 'image/jpeg'
          ? 'jpg'
          : 'png';
    const stem = sanitizeStem(sourceFile?.name.replace(/\.[^.]+$/, '') || 'nl-bg-re');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stem}-bg-re.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1800);
  };

  const handleCopyPngToClipboard = async () => {
    const canvas = compositeCanvasRef.current;
    if (!canvas || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      const pngBlob = await exportComposedCanvasBlob(canvas, {
        format: 'image/png',
        quality: 1,
      });
      if (typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        setNoticeMessage(t.exportTab.copiedNotice);
        window.setTimeout(() => setNoticeMessage(null), 2400);
      }
    } catch {
      /* ignore clipboard permission limitations */
    }
  };

  const bgReRef = useRef({
    mode,
    engine,
    activeTab,
    lang,
    studioTheme,
    sourceFile,
    currentMask,
    aspectPreset,
    handleDownloadFinal,
    handleCopyPngToClipboard,
    handleToggleStudioTheme,
  });
  bgReRef.current = {
    mode,
    engine,
    activeTab,
    lang,
    studioTheme,
    sourceFile,
    currentMask,
    aspectPreset,
    handleDownloadFinal,
    handleCopyPngToClipboard,
    handleToggleStudioTheme,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('bg_re', () => {
      const s = bgReRef.current;
      return {
        mode: s.mode,
        engine: s.engine,
        tab: s.activeTab,
        lang: s.lang,
        studioLook: s.studioTheme,
        hasSourceFile: Boolean(s.sourceFile),
        hasMask: Boolean(s.currentMask),
        aspectPreset: s.aspectPreset,
      };
    });

    const unregisterHandler = registerPageCommandHandler('bg_re', async (command, params = {}) => {
      const s = bgReRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'BG RE state read.',
            data: {
              mode: s.mode,
              engine: s.engine,
              tab: s.activeTab,
              hasSourceFile: Boolean(s.sourceFile),
              hasMask: Boolean(s.currentMask),
              aspectPreset: s.aspectPreset,
            },
          };
        case 'set_mode': {
          const next = params.mode === 'bulk' ? 'bulk' : params.mode === 'single' ? 'single' : null;
          if (!next) return { ok: false, message: 'mode must be single or bulk.' };
          setMode(next);
          return { ok: true, message: `BG RE mode set to ${next}.` };
        }
        case 'set_tab': {
          const tab = String(params.tab || '');
          const allowed = ['background', 'text', 'effects', 'brush', 'adjust', 'export'];
          if (!allowed.includes(tab)) return { ok: false, message: `Unsupported tab: ${tab}` };
          setActiveTab(tab as StudioInspectorTab);
          return { ok: true, message: `Switched BG RE tab to ${tab}.` };
        }
        case 'set_engine':
        case 'select_engine': {
          const eng = String(params.engine || '');
          const allowed = ['smart_local', 'studio_local', 'cloud_ultra', 'bria_rmbg_2', 'birefnet_dynamic'];
          if (!allowed.includes(eng)) return { ok: false, message: `Unsupported engine: ${eng}` };
          setEngine(eng as BgEngineId);
          return { ok: true, message: `BG RE engine set to ${eng}.` };
        }
        case 'set_studio_look': {
          s.handleToggleStudioTheme();
          return { ok: true, message: 'Toggled BG RE studio look.' };
        }
        case 'set_background': {
          const kind = String(params.kind || '');
          if (kind === 'transparent' || kind === 'solid' || kind === 'gradient' || kind === 'bokeh' || kind === 'image') {
            setBackground((prev) => ({
              ...prev,
              kind: kind as BackgroundConfig['kind'],
              ...(typeof params.value === 'string' ? { solidColor: params.value } : {}),
            }));
            return { ok: true, message: `Background set to ${kind}.` };
          }
          return { ok: false, message: `Unsupported background kind: ${kind}` };
        }
        case 'export_image': {
          if (params.confirmed !== true) {
            return {
              ok: false,
              message: 'Please confirm before exporting the image.',
              data: { confirmRequired: true },
            };
          }
          if (params.action === 'copy') {
            await s.handleCopyPngToClipboard();
            return { ok: true, message: 'Copied PNG to clipboard.' };
          }
          await s.handleDownloadFinal();
          return { ok: true, message: 'Exported composed image.' };
        }
        default:
          return { ok: false, message: `Unknown bg_re command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const handleEditBulkItemInSingleStudio = async (item: BulkQueueItem) => {
    setMode('single');
    if (item.maskImageData && item.width && item.height) {
      await loadAndCutImageFile(item.file, engine, {
        maskImageData: item.maskImageData,
        width: item.width,
        height: item.height,
      });
    } else if (item.cutoutBlob) {
      try {
        const extracted = await extractMaskFromCutoutBlob(item.cutoutBlob, item.width, item.height);
        await loadAndCutImageFile(item.file, engine, {
          maskImageData: extracted.maskImageData,
          width: extracted.width,
          height: extracted.height,
        });
      } catch {
        await loadAndCutImageFile(item.file, engine);
      }
    } else {
      await loadAndCutImageFile(item.file, engine);
    }
  };

  const handleResetNewImage = () => {
    if (originalUrlRef.current) {
      URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = null;
    }
    setSourceFile(null);
    setOriginalUrl(null);
    setOriginalImgEl(null);
    setInitialAiMask(null);
    setCurrentMask(null);
    setMaskHistory([]);
    setHistoryIndex(-1);
    setTextLayers([]);
    setSelectedTextId(null);
  };

  const inspectorTabs: Array<{
    id: StudioInspectorTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'background', label: t.tabs.background, icon: ImageIcon },
    { id: 'text', label: t.tabs.text, icon: Type },
    { id: 'effects', label: t.tabs.effects, icon: Layers },
    { id: 'brush', label: t.tabs.brush, icon: Brush },
    { id: 'adjust', label: t.tabs.adjust, icon: Sliders },
    { id: 'export', label: t.tabs.export, icon: Download },
  ];

  return (
    <StudioGlassShell
      dir={t.dir}
      dimmerOpacity={isLightGlass ? 0.5 : 0.62}
      layoutMode="scroll"
      studioTone="bgRe"
      className="relative w-full h-full overflow-y-auto text-zinc-100 selection:bg-sky-500/30"
      style={{
        fontFamily: "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      {/* Top Studio Header */}
      <header className="nl-studio-glass-header sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-3 lg:py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left / Start: Home Button & Studio Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.dir === 'rtl' ? (
                <ArrowRight className="w-4 h-4" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              <span>{t.homeBtn}</span>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="nl-studio-glass-surface w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white">
                <Scissors className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-white truncate">
                  {t.studioTitle}
                </h1>
                <p className="text-[11px] text-white/70 hidden md:block truncate">
                  {t.studioSubtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Center: Single Studio vs Bulk Batch Mode Switcher */}
          <div className="nl-studio-glass-surface inline-flex items-center gap-1 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'single'
                  ? 'nl-studio-glass-btn-primary'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              {t.singleMode}
            </button>
            <button
              type="button"
              onClick={() => setMode('bulk')}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'bulk'
                  ? 'nl-studio-glass-btn-primary'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              {t.bulkMode}
            </button>
          </div>

          {/* Right / End: Privacy Badge + Theme Toggle + 4-Language Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-white/75 px-2.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{t.privacyBadge}</span>
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              title="السجل"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل</span>
            </button>

            <AdminHfTokenPoolPill />

            <AdminArchiveDrawerButton toolScope="bgRe" />

            {/* Glass Intensity Toggle (Deep Glass vs Frosted Glass) */}
            <button
              type="button"
              onClick={handleToggleStudioTheme}
              title={isLightGlass ? t.themeNoir : t.themeAlabaster}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white cursor-pointer"
            >
              {isLightGlass ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-sky-200" />
                  <span className="hidden sm:inline">{t.themeNoir}</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">{t.themeAlabaster}</span>
                </>
              )}
            </button>

            {/* 4-Language Switcher (AR / EN / FR / PT-BR) */}
            <div className="nl-studio-glass-btn inline-flex items-center gap-1 px-2 h-9 rounded-xl text-white">
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => handleSelectLang(e.target.value as BgReLang)}
                className="bg-transparent text-base lg:text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="ar" className="bg-zinc-900 text-white">
                  العربية (AR)
                </option>
                <option value="en" className="bg-zinc-900 text-white">
                  English (EN)
                </option>
                <option value="fr" className="bg-zinc-900 text-white">
                  Français (FR)
                </option>
                <option value="pt-BR" className="bg-zinc-900 text-white">
                  Português (PT)
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* Triple-Engine AI Selector Bar (Capability-based labels only — zero provider names) */}
        <div className="border-t border-white/10 bg-black/25 px-4 sm:px-6 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold opacity-80">
                <Cpu className="w-3.5 h-3.5 text-sky-400" />
                <span>{t.engineLabel}</span>
              </span>

              {(['smart_local', 'studio_local', 'cloud_ultra', 'bria_rmbg_2', 'birefnet_dynamic'] as BgEngineId[]).map(
                (engId) => {
                  const info = t.engines[engId];
                  const isSelected = engine === engId;
                  return (
                    <button
                      key={engId}
                      type="button"
                      onClick={() => setEngine(engId)}
                      title={info.desc}
                      className={`inline-flex items-center gap-2 h-8 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? 'border-sky-400 bg-sky-500/20 text-sky-300 shadow-2xs'
                          : isAlabaster
                            ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                            : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300'
                      }`}
                    >
                      <span>{info.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                          isSelected
                            ? 'bg-sky-400/25 text-sky-200'
                            : 'bg-current/10 opacity-75'
                        }`}
                      >
                        {info.badge}
                      </span>
                    </button>
                  );
                },
              )}
            </div>

            {sourceFile && mode === 'single' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-nl-action="bgre.remove"
                  disabled={isProcessing}
                  onClick={() => void loadAndCutImageFile(sourceFile, engine)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`}
                  />
                  <span>{t.reprocessBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetNewImage}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    isAlabaster
                      ? 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                      : 'border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.resetAllBtn}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-24 flex flex-col gap-5">
        {/* Real-Time Engine Download & Matting Progress Banner */}
        {isProcessing && progressState && (
          <div
            className={`rounded-2xl border p-4 flex flex-col gap-2.5 ${
              isAlabaster
                ? 'bg-white border-sky-300 text-slate-900 shadow-sm'
                : 'bg-zinc-950/90 border-sky-500/40 text-zinc-100'
            }`}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                <span>
                  {progressState.phase === 'downloading'
                    ? t.progress.downloadingWeights
                    : progressState.phase === 'fallback'
                      ? t.progress.fallbackNotice
                      : progressState.phase === 'processing'
                        ? t.progress.processingCutout
                        : t.progress.loadingModel}
                </span>
              </div>
              <div className="font-mono tabular-nums text-sky-400" dir="ltr">
                {typeof progressState.loadedMB === 'number' &&
                typeof progressState.totalMB === 'number'
                  ? `${progressState.loadedMB} / ${progressState.totalMB} MB (${progressState.percent}%)`
                  : typeof progressState.loadedMB === 'number'
                    ? `${progressState.loadedMB} MB (${progressState.percent}%)`
                    : `${progressState.percent}%`}
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-current/10 overflow-hidden">
              <div
                style={{ width: `${Math.max(6, Math.min(100, progressState.percent))}%` }}
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-200"
              />
            </div>
          </div>
        )}

        {noticeMessage && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-200 flex items-center justify-between gap-3"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="underline cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {mode === 'bulk' ? (
          <BulkBatchStudio
            t={t}
            studioTheme="noir"
            engine={engine}
            globalBackground={background}
            onChangeGlobalBackground={(patch) =>
              setBackground((prev) => ({ ...prev, ...patch }))
            }
            globalAspect={aspectPreset}
            onChangeGlobalAspect={setAspectPreset}
            exportFormat={exportConfig.format}
            exportQuality={exportConfig.quality}
            onEditItemInSingleStudio={(item) =>
              void handleEditBulkItemInSingleStudio(item)
            }
          />
        ) : !originalUrl || !currentMask ? (
          /* Single Studio Empty / Upload Dropzone State */
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingUpload(true);
            }}
            onDragLeave={() => setIsDraggingUpload(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingUpload(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void loadAndCutImageFile(file, engine);
            }}
            className={`nl-studio-glass-panel rounded-3xl border-2 border-dashed p-10 sm:p-16 text-center transition-all flex flex-col items-center justify-center gap-5 text-zinc-100 ${
              isDraggingUpload ? 'border-sky-400 bg-sky-500/15' : 'border-white/20'
            }`}
          >
            <input
              ref={singleUploadInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void loadAndCutImageFile(file, engine);
              }}
              className="hidden"
            />

            <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
              <Scissors className="w-8 h-8" />
            </div>

            <div className="flex flex-col gap-1.5 max-w-lg">
              <h2 className="text-lg sm:text-xl font-bold">{t.uploadTitle}</h2>
              <p className="text-xs sm:text-sm opacity-70">{t.uploadSubtitle}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => singleUploadInputRef.current?.click()}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{t.uploadBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleTrySample('portrait')}
                className={`inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isAlabaster
                    ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                    : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>{t.trySamplePortrait}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleTrySample('product')}
                className={`inline-flex items-center gap-1.5 h-11 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isAlabaster
                    ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                    : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t.trySampleProduct}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Single Studio Active 2-Column Workspace: Interactive Canvas Stage (7 cols) + Multi-Layer Inspector (5 cols) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left / Center Stage (7 cols) */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <BeforeAfterStage
                t={t}
                studioTheme="noir"
                compositeCanvasRef={compositeCanvasRef}
                originalUrl={originalUrl}
                originalWidth={originalDims.width}
                originalHeight={originalDims.height}
                outputWidth={outputDimensions.width}
                outputHeight={outputDimensions.height}
                maskImageData={currentMask}
                onUpdateMaskLive={handleUpdateMaskLive}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={handleUndo}
                onRedo={handleRedo}
                brush={brush}
                onChangeBrush={(patch) => setBrush((prev) => ({ ...prev, ...patch }))}
                textLayers={textLayers}
                selectedTextId={selectedTextId}
                onSelectTextLayer={setSelectedTextId}
                onMoveTextLayer={handleMoveTextLayer}
                stageView={stageView}
                onChangeStageView={setStageView}
              />
            </div>

            {/* Right Studio Inspector (5 cols) */}
            <div className="nl-studio-glass-panel lg:col-span-5 rounded-2xl p-4 sm:p-5 flex flex-col gap-4 text-zinc-100">
              {/* 6-Tab Inspector Bar */}
              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-1.5">
                {inspectorTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        if (tab.id === 'brush') {
                          setStageView('brush');
                          setBrush((b) => ({ ...b, active: true }));
                        } else if (stageView === 'brush') {
                          setStageView('composite');
                          setBrush((b) => ({ ...b, active: false }));
                        }
                      }}
                      className={`flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                          : isAlabaster
                            ? 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: Background Studio & DSLR Bokeh Blur */}
              {activeTab === 'background' && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xs font-bold opacity-85">{t.bg.title}</h3>

                  {/* Background Kind Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'transparent', label: t.bg.transparent },
                        { id: 'solid', label: t.bg.solid },
                        { id: 'gradient', label: t.bg.gradient },
                        { id: 'bokeh', label: t.bg.bokeh },
                        { id: 'image', label: t.bg.customImage },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setBackground((prev) => ({ ...prev, kind: item.id }));
                          if (stageView === 'compare') setStageView('composite');
                        }}
                        className={`h-9 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          background.kind === item.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                            : isAlabaster
                              ? 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                              : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-zinc-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* Solid Color Swatches */}
                  {background.kind === 'solid' && (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-3 gap-2">
                        {SOLID_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              setBackground((prev) => ({
                                ...prev,
                                kind: 'solid',
                                solidColor: preset.hex,
                              }))
                            }
                            className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                              background.solidColor.toUpperCase() === preset.hex
                                ? 'border-sky-400 ring-1 ring-sky-400'
                                : 'border-current/15'
                            }`}
                          >
                            <span
                              style={{ backgroundColor: preset.hex }}
                              className="w-5 h-5 rounded-full border border-slate-400/40 shrink-0"
                            />
                            <span className="truncate">{t.bg.colors[preset.labelKey]}</span>
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs opacity-75">{t.bg.customColor}</span>
                        <input
                          type="color"
                          value={background.solidColor}
                          onChange={(e) =>
                            setBackground((prev) => ({
                              ...prev,
                              kind: 'solid',
                              solidColor: e.target.value,
                            }))
                          }
                          className="w-11 h-11 rounded-lg cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    </div>
                  )}

                  {/* Mesh Gradient Presets */}
                  {background.kind === 'gradient' && (
                    <div className="grid grid-cols-2 gap-2">
                      {MESH_GRADIENT_PRESETS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            setBackground((prev) => ({
                              ...prev,
                              kind: 'gradient',
                              gradientId: g.id,
                            }))
                          }
                          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                            background.gradientId === g.id
                              ? 'border-sky-400 ring-1 ring-sky-400'
                              : 'border-current/15'
                          }`}
                        >
                          <span
                            style={{
                              background: `linear-gradient(${g.angleDeg}deg, ${g.stops[0]}, ${g.stops[1]}, ${g.stops[2]})`,
                            }}
                            className="w-7 h-7 rounded-lg shrink-0 border border-white/20"
                          />
                          <span className="truncate">{t.bg.gradients[g.nameKey]}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Portrait DSLR Bokeh Blur Slider */}
                  {background.kind === 'bokeh' && (
                    <div className="flex flex-col gap-2.5 p-3.5 rounded-xl border border-sky-400/30 bg-sky-500/10">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{t.bg.bokehIntensity}</span>
                        <span className="font-mono" dir="ltr">
                          {background.bokehBlur} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={40}
                        value={background.bokehBlur}
                        onChange={(e) =>
                          setBackground((prev) => ({
                            ...prev,
                            bokehBlur: Number(e.target.value),
                          }))
                        }
                        className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                      />
                      <p className="text-[11px] opacity-75">{t.bg.bokehHint}</p>
                    </div>
                  )}

                  {/* Custom Background Image Upload */}
                  {background.kind === 'image' && (
                    <div className="flex flex-col gap-2.5">
                      <input
                        ref={customBgInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadCustomBg(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => customBgInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>{t.bg.uploadCustomBg}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Text Behind Subject (`النص خلف العنصر`) & Full Typography */}
              {activeTab === 'text' && (
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold opacity-85">{t.text.title}</h3>
                    <button
                      type="button"
                      onClick={handleAddTextLayer}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t.text.addLayerBtn}</span>
                    </button>
                  </div>

                  {textLayers.length === 0 ? (
                    <p className="text-xs opacity-65 py-6 text-center border border-dashed border-current/15 rounded-xl">
                      {t.text.emptyHint}
                    </p>
                  ) : (
                    <>
                      {/* Layer Selector Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {textLayers.map((layer, idx) => (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => setSelectedTextId(layer.id)}
                            className={`h-7 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                              selectedTextLayer?.id === layer.id
                                ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                                : 'border-current/15 opacity-75'
                            }`}
                          >
                            #{idx + 1} · {layer.text.slice(0, 14) || 'Text'}
                          </button>
                        ))}
                      </div>

                      {selectedTextLayer && (
                        <div className="flex flex-col gap-3 pt-1">
                          {/* 1-Click Behind Subject / In Front Toggle */}
                          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/25 border border-current/10">
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedTextLayer({ placement: 'behind' })
                              }
                              className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                selectedTextLayer.placement === 'behind'
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'opacity-75 hover:opacity-100'
                              }`}
                            >
                              {t.text.behindSubject}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedTextLayer({ placement: 'front' })
                              }
                              className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                selectedTextLayer.placement === 'front'
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'opacity-75 hover:opacity-100'
                              }`}
                            >
                              {t.text.inFrontSubject}
                            </button>
                          </div>

                          {/* Text Content Input */}
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] opacity-75">
                              {t.text.textContent}
                            </label>
                            <input
                              type="text"
                              value={selectedTextLayer.text}
                              onChange={(e) =>
                                updateSelectedTextLayer({ text: e.target.value })
                              }
                              className={`h-9 px-3 rounded-xl border text-base lg:text-xs font-semibold focus:outline-none ${
                                isAlabaster
                                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                                  : 'bg-zinc-900 border-white/15 text-white'
                              }`}
                            />
                          </div>

                          {/* Font Family Picker (Arabic & Latin Fonts) */}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex flex-col gap-1">
                              <label className="text-[11px] opacity-75">
                                {t.text.fontFamily}
                              </label>
                              <select
                                value={selectedTextLayer.fontFamily}
                                onChange={(e) =>
                                  updateSelectedTextLayer({
                                    fontFamily: e.target.value as StudioFontFamily,
                                  })
                                }
                                className={`h-9 px-2.5 rounded-xl border text-base lg:text-xs font-semibold focus:outline-none ${
                                  isAlabaster
                                    ? 'bg-slate-50 border-slate-300 text-slate-900'
                                    : 'bg-zinc-900 border-white/15 text-white'
                                }`}
                              >
                                {STUDIO_FONTS.map((f) => (
                                  <option key={f} value={f}>
                                    {f}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
                              <span className="text-xs opacity-75">{t.text.textColor}</span>
                              <input
                                type="color"
                                value={selectedTextLayer.color}
                                onChange={(e) =>
                                  updateSelectedTextLayer({ color: e.target.value })
                                }
                                className="w-11 h-11 rounded cursor-pointer bg-transparent border-0"
                              />
                              <span className="text-xs opacity-75">{t.text.strokeColor}</span>
                              <input
                                type="color"
                                value={selectedTextLayer.strokeColor}
                                onChange={(e) =>
                                  updateSelectedTextLayer({ strokeColor: e.target.value })
                                }
                                className="w-11 h-11 rounded cursor-pointer bg-transparent border-0"
                              />
                            </div>
                          </div>

                          {/* Sliders: Size, Stroke, Shadow, Rotation */}
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="flex flex-col gap-1">
                              <div className="flex justify-between">
                                <span>{t.text.fontSize}</span>
                                <span className="font-mono" dir="ltr">
                                  {selectedTextLayer.fontSize}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={18}
                                max={240}
                                value={selectedTextLayer.fontSize}
                                onChange={(e) =>
                                  updateSelectedTextLayer({
                                    fontSize: Number(e.target.value),
                                  })
                                }
                                className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex justify-between">
                                <span>{t.text.strokeWidth}</span>
                                <span className="font-mono" dir="ltr">
                                  {selectedTextLayer.strokeWidth}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={20}
                                value={selectedTextLayer.strokeWidth}
                                onChange={(e) =>
                                  updateSelectedTextLayer({
                                    strokeWidth: Number(e.target.value),
                                  })
                                }
                                className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex justify-between">
                                <span>{t.text.shadowBlur}</span>
                                <span className="font-mono" dir="ltr">
                                  {selectedTextLayer.shadowBlur}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={40}
                                value={selectedTextLayer.shadowBlur}
                                onChange={(e) =>
                                  updateSelectedTextLayer({
                                    shadowBlur: Number(e.target.value),
                                  })
                                }
                                className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex justify-between">
                                <span>{t.text.rotation}</span>
                                <span className="font-mono" dir="ltr">
                                  {selectedTextLayer.rotation}°
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-180}
                                max={180}
                                value={selectedTextLayer.rotation}
                                onChange={(e) =>
                                  updateSelectedTextLayer({
                                    rotation: Number(e.target.value),
                                  })
                                }
                                className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] opacity-65">
                              {t.text.dragHint}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTextLayer(selectedTextLayer.id)}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{t.text.deleteLayer}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: Sticker Border & Studio Drop Shadow */}
              {activeTab === 'effects' && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xs font-bold opacity-85">{t.effects.title}</h3>

                  {/* Sticker Border */}
                  <div className="flex flex-col gap-2.5 p-3.5 rounded-xl border border-current/10">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{t.effects.stickerBorderTitle}</span>
                      <span className="font-mono" dir="ltr">
                        {effects.stickerWidth} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={effects.stickerWidth}
                      onChange={(e) => {
                        setEffects((prev) => ({
                          ...prev,
                          stickerWidth: Number(e.target.value),
                        }));
                        if (stageView === 'compare') setStageView('composite');
                      }}
                      className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span>{t.effects.stickerColor}</span>
                      <input
                        type="color"
                        value={effects.stickerColor}
                        onChange={(e) =>
                          setEffects((prev) => ({ ...prev, stickerColor: e.target.value }))
                        }
                        className="w-11 h-11 rounded cursor-pointer bg-transparent border-0"
                      />
                    </div>
                  </div>

                  {/* Studio Drop Shadow */}
                  <div className="flex flex-col gap-3 p-3.5 rounded-xl border border-current/10">
                    <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                      <span>{t.effects.enableShadow}</span>
                      <input
                        type="checkbox"
                        checked={effects.shadowEnabled}
                        onChange={(e) => {
                          setEffects((prev) => ({
                            ...prev,
                            shadowEnabled: e.target.checked,
                          }));
                          if (stageView === 'compare') setStageView('composite');
                        }}
                        className="w-4 h-4 accent-sky-400 cursor-pointer"
                      />
                    </label>

                    {effects.shadowEnabled && (
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>{t.effects.shadowOffsetX}</span>
                            <span className="font-mono" dir="ltr">
                              {effects.shadowOffsetX}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            value={effects.shadowOffsetX}
                            onChange={(e) =>
                              setEffects((prev) => ({
                                ...prev,
                                shadowOffsetX: Number(e.target.value),
                              }))
                            }
                            className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>{t.effects.shadowOffsetY}</span>
                            <span className="font-mono" dir="ltr">
                              {effects.shadowOffsetY}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-50}
                            max={50}
                            value={effects.shadowOffsetY}
                            onChange={(e) =>
                              setEffects((prev) => ({
                                ...prev,
                                shadowOffsetY: Number(e.target.value),
                              }))
                            }
                            className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>{t.effects.shadowBlur}</span>
                            <span className="font-mono" dir="ltr">
                              {effects.shadowBlur}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={70}
                            value={effects.shadowBlur}
                            onChange={(e) =>
                              setEffects((prev) => ({
                                ...prev,
                                shadowBlur: Number(e.target.value),
                              }))
                            }
                            className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>{t.effects.shadowOpacity}</span>
                            <span className="font-mono" dir="ltr">
                              {Math.round(effects.shadowOpacity * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            value={effects.shadowOpacity}
                            onChange={(e) =>
                              setEffects((prev) => ({
                                ...prev,
                                shadowOpacity: Number(e.target.value),
                              }))
                            }
                            className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: Interactive Magic Brush (Erase & Restore Mask) */}
              {activeTab === 'brush' && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xs font-bold opacity-85">{t.brush.title}</h3>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStageView('brush');
                        setBrush((b) => ({ ...b, active: true, mode: 'erase' }));
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        brush.mode === 'erase'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                          : 'border-current/15 opacity-75'
                      }`}
                    >
                      <Eraser className="w-4 h-4" />
                      <span>{t.brush.eraseMode}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStageView('brush');
                        setBrush((b) => ({ ...b, active: true, mode: 'restore' }));
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        brush.mode === 'restore'
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-current/15 opacity-75'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{t.brush.restoreMode}</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>{t.brush.brushSize}</span>
                      <span className="font-mono" dir="ltr">
                        {brush.size} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={150}
                      value={brush.size}
                      onChange={(e) =>
                        setBrush((b) => ({ ...b, size: Number(e.target.value) }))
                      }
                      className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={handleUndo}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border border-current/15 text-xs font-semibold cursor-pointer disabled:opacity-35"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>{t.undoBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canRedo}
                      onClick={handleRedo}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border border-current/15 text-xs font-semibold cursor-pointer disabled:opacity-35"
                    >
                      <Redo2 className="w-3.5 h-3.5" />
                      <span>{t.redoBtn}</span>
                    </button>
                  </div>

                  {initialAiMask && (
                    <button
                      type="button"
                      onClick={() => pushMaskToHistory(initialAiMask)}
                      className="inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t.brush.resetMask}</span>
                    </button>
                  )}

                  <p className="text-[11px] opacity-70 leading-relaxed">
                    {t.brush.brushHint}
                  </p>
                </div>
              )}

              {/* TAB 5: Independent Color Adjustments & 1-Click Aspect Ratio Presets */}
              {activeTab === 'adjust' && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xs font-bold opacity-85">{t.adjust.title}</h3>

                  {/* Subject vs Background Target Switch */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/20 border border-current/10">
                    <button
                      type="button"
                      onClick={() => setAdjustTarget('subject')}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                        adjustTarget === 'subject'
                          ? 'bg-sky-400 text-slate-950'
                          : 'opacity-75'
                      }`}
                    >
                      {t.adjust.targetSubject}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustTarget('background')}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                        adjustTarget === 'background'
                          ? 'bg-sky-400 text-slate-950'
                          : 'opacity-75'
                      }`}
                    >
                      {t.adjust.targetBackground}
                    </button>
                  </div>

                  {/* 4 Color Sliders */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        { key: 'brightness', label: t.adjust.brightness },
                        { key: 'contrast', label: t.adjust.contrast },
                        { key: 'saturation', label: t.adjust.saturation },
                        { key: 'warmth', label: t.adjust.warmth },
                      ] as const
                    ).map((slider) => (
                      <div key={slider.key} className="flex flex-col gap-1">
                        <div className="flex justify-between">
                          <span>{slider.label}</span>
                          <span className="font-mono" dir="ltr">
                            {activeColorAdjust[slider.key]}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeColorAdjust[slider.key]}
                          onChange={(e) => {
                            updateActiveColorAdjust({
                              [slider.key]: Number(e.target.value),
                            });
                            if (stageView === 'compare') setStageView('composite');
                          }}
                          className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => updateActiveColorAdjust({ ...DEFAULT_COLOR_ADJUST })}
                    className="self-start inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-current/15 text-[11px] font-semibold cursor-pointer"
                  >
                    <Palette className="w-3 h-3" />
                    <span>{t.adjust.resetAdjust}</span>
                  </button>

                  {/* 1-Click Aspect Ratio Presets */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-current/10">
                    <span className="text-xs font-bold opacity-85">
                      {t.adjust.aspectTitle}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(
                        ['original', '1:1', '16:9', '9:16', 'id_photo'] as AspectPresetId[]
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setAspectPreset(preset);
                            if (stageView === 'compare' && preset !== 'original') {
                              setStageView('composite');
                            }
                          }}
                          className={`h-8 px-2.5 rounded-xl border text-xs font-semibold text-start truncate cursor-pointer ${
                            aspectPreset === preset
                              ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                              : 'border-current/15 opacity-80'
                          }`}
                        >
                          {t.adjust.aspects[preset]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: Smart Export (PNG / WebP / JPG + Quality + Live Size Estimator) */}
              {activeTab === 'export' && (
                <div className="flex flex-col gap-4">
                  <h3 className="text-xs font-bold opacity-85">{t.exportTab.title}</h3>

                  {/* Format Picker */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { mime: 'image/png', label: 'PNG (Lossless)' },
                        { mime: 'image/webp', label: 'WebP (Smart)' },
                        { mime: 'image/jpeg', label: 'JPG (Compact)' },
                      ] as Array<{ mime: ExportFormatMime; label: string }>
                    ).map((fmt) => (
                      <button
                        key={fmt.mime}
                        type="button"
                        onClick={() =>
                          setExportConfig((prev) => ({ ...prev, format: fmt.mime }))
                        }
                        className={`h-9 px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                          exportConfig.format === fmt.mime
                            ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                            : 'border-current/15 opacity-75'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>

                  {/* Quality Slider for WebP & JPG */}
                  {exportConfig.format !== 'image/png' && (
                    <div className="flex flex-col gap-1.5 text-xs">
                      <div className="flex justify-between">
                        <span>{t.exportTab.qualityLabel}</span>
                        <span className="font-mono" dir="ltr">
                          {Math.round(exportConfig.quality * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.02}
                        value={exportConfig.quality}
                        onChange={(e) =>
                          setExportConfig((prev) => ({
                            ...prev,
                            quality: Number(e.target.value),
                          }))
                        }
                        className="w-full min-h-[44px] py-2.5 accent-sky-400 cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Live Estimated File Size & Dimensions Card */}
                  <div
                    className={`rounded-xl border p-3.5 flex flex-col gap-2 text-xs ${
                      isAlabaster
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="opacity-75">{t.exportTab.estimatedSize}</span>
                      <span className="font-mono font-bold text-emerald-400" dir="ltr">
                        {formatBytesReadable(estimatedBytes)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="opacity-75">{t.exportTab.dimensionsLabel}</span>
                      <span className="font-mono" dir="ltr">
                        {outputDimensions.width} × {outputDimensions.height} px
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadFinal()}
                      className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.exportTab.downloadBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyPngToClipboard()}
                      className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl border border-current/15 hover:bg-current/5 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t.exportTab.copyPngBtn}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Persistent Quick Download Footer inside Inspector */}
              {activeTab !== 'export' && (
                <div className="pt-3 border-t border-current/10 flex items-center justify-between gap-2">
                  <div className="flex flex-col text-[11px]">
                    <span className="opacity-65">{t.exportTab.estimatedSize}</span>
                    <span className="font-mono font-bold text-emerald-400" dir="ltr">
                      {estimatedBytes > 0 ? `${formatBytesReadable(estimatedBytes)} · ` : ''}
                      {outputDimensions.width}×{outputDimensions.height}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyPngToClipboard()}
                      title={t.exportTab.copyPngBtn}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-current/15 hover:bg-current/10 cursor-pointer"
                    >
                      <ClipboardCopy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadFinal()}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.exportTab.downloadBtn}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="tools"
        tool="bgRe"
        title="سجل إزالة الخلفية"
      />
    </StudioGlassShell>
  );
}

export default BgRePage;
