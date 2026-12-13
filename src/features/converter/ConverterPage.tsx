/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ConverterPage — NL Universal Converter Deck (`/converter`).
 * Cassette Futurism (Retro) Drop-First Workbench with:
 * - Hybrid In-Browser Media Engine (WORKERFS FFmpeg.wasm, Web Audio, Canvas, Subtitle/Data)
 * - Stealth Cloud Converter Engine + Admin Pre-Warm Standby Pill
 * - 100% Client-Side PDF Studio (pdf-lib, lazy) & ZIP Archive Inspector (jszip, lazy)
 * - 26-Tool Lazy-Loaded Utilities Suite + Smart Paste Auto-Detection + Ctrl+K Library
 * - Recessed VFD AI Agent Console (`nemotron-3-ultra-550b`) with 7-Action Page Control
 */

import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import './styles/cassetteConverter.css';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  CassetteTape,
  Check,
  ClockCounterClockwise,
  Cloud,
  Desktop,
  DownloadSimple,
  Eject,
  FileArchive,
  FilePdf,
  FilmStrip,
  Image as ImageIcon,
  MagnifyingGlass,
  Play,
  SlidersHorizontal,
  Sparkle,
  Stop,
  Trash,
  UploadSimple,
  Warning,
  Waveform,
  X,
} from '@phosphor-icons/react';
import { introAudioController } from '../../audio/introAudioController';
import { AdminCloudPrewarmPill } from '../../components/AdminCloudPrewarmPill';
import { isAdmin } from '../../config/admin';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { buildZipBlob, type ZipEntryInput } from '../sub/zipBuilder';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { convertAudioFile } from './audioConverter';
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_IMAGE_OPTIONS,
  DEFAULT_SUBTITLE_DATA_OPTIONS,
  DEFAULT_VIDEO_OPTIONS,
  detectFileCategory,
  formatBytesCompact,
  getFileExtension,
  isOfficeExtension,
  isSubtitleExtension,
  stripFileExtension,
  suggestDefaultSubtitleDataTarget,
  type AudioConversionOptions,
  type AudioTargetFormat,
  type ConvertAiPlan,
  type ConverterCategory,
  type ConverterProcessingMode,
  type ConverterQueueItem,
  type ConverterStageUpdate,
  type ImageConversionOptions,
  type ImageTargetFormat,
  type SubtitleDataConversionOptions,
  type SubtitleDataTargetFormat,
  type VideoConversionOptions,
  type VideoTargetFormat,
} from './converter.types';
import {
  cancelConverterCloudJob,
  createConverterCloudJobId,
  dispatchConverterCloudJob,
  downloadConverterCloudBlob,
  fetchConverterCloudStatus,
  uploadConverterCloudAsset,
} from './converterCloudClient';
import {
  buildPreflightAdvisories,
  requestScreenWakeLock,
  translateConverterErrorAr,
  type PreflightReport,
  type WakeLockHandle,
} from './converterDiagnostics';
import {
  abortActiveFfmpegRun,
  buildAudioFfmpegArgs,
  buildVideoFfmpegArgs,
  convertVideoFile,
  extractVideoFramesZip,
  getOutputExtForAudioTarget,
  getOutputExtForVideoTarget,
  runFfmpegArgsOnFile,
} from './ffmpegEngine';
import { convertImageFile } from './imageConverter';
import { convertSubtitleOrDataFile } from './subtitleDataConverter';
import { ConverterFormatControls } from './components/ConverterFormatControls';
import { CassetteDeckMotif, SegmentedLedMeter } from './components/CassetteHardwareMotifs';
import { ConverterAgentBar } from './components/ConverterAgentBar';
import { BrowseToolsModal, renderConverterToolIcon } from './components/BrowseToolsModal';
import { TransformToolRunner } from './components/TransformToolRunner';
import {
  CONVERTER_TOOLS,
  detectBestToolForPastedText,
  getToolById,
  getToolsForFileExtension,
  loadFavoriteToolIds,
  loadRecentToolIds,
  recordRecentToolId,
  toggleFavoriteToolId,
  type SmartPasteMatch,
} from './tools/toolRegistry';
import type {
  ConverterToolCategory,
  ConverterToolDefinition,
  CustomToolPanelProps,
  PdfStudioInitialAction,
  ZipArchiveInitialAction,
} from './tools/toolTypes';
import type {
  ConverterAgentAction,
  ConverterAgentRuntimeState,
} from './agent/converterAgentContext';
import {
  resolveCustomFfmpegPlan,
  runConverterAgentCommand,
} from './converterAgentBridge';

export interface ConverterPageProps {
  onClose: () => void;
}

const IMAGE_TARGET_SET = new Set<string>(['webp', 'png', 'jpg', 'avif', 'bmp', 'tiff', 'gif', 'ico', 'svg', 'pdf']);
const AUDIO_TARGET_SET = new Set<string>(['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'webm_audio']);
const VIDEO_TARGET_SET = new Set<string>(['mp4', 'webm', 'webm_vp9', 'mov', 'mkv', 'gif', 'webp_anim', 'mp3', 'wav']);
const DATA_TARGET_SET = new Set<string>([
  'srt', 'vtt', 'ass', 'lrc', 'sbv', 'txt', 'json', 'jsonl', 'csv', 'tsv', 'yaml', 'xml', 'toml', 'ini', 'md', 'html', 'rtf', 'pdf',
]);

function mapCategoryForAgent(
  file: File
): ConverterAgentRuntimeState['queuedFiles'][number]['category'] {
  const ext = getFileExtension(file.name);
  if (ext === 'pdf') return 'pdf';
  if (ext === 'zip') return 'zip';
  const cat = detectFileCategory(file);
  if (cat === 'image' || cat === 'audio' || cat === 'video') return cat;
  if (cat === 'subtitle_data') return 'data';
  return 'other';
}

export function ConverterPage({ onClose }: ConverterPageProps) {
  const auth = useAuthOptional();
  const userEmail = auth?.user?.email ?? null;
  const userIsAdmin = isAdmin(userEmail);

  // Media Queue & Conversion State
  const [queue, setQueue] = useState<ConverterQueueItem[]>([]);
  const [processingMode, setProcessingMode] = useState<ConverterProcessingMode>('local');
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [showAdvancedControls, setShowAdvancedControls] = useState<boolean>(false);
  const [preflight, setPreflight] = useState<PreflightReport | null>(null);

  const [imageOptions, setImageOptions] = useState<ImageConversionOptions>(DEFAULT_IMAGE_OPTIONS);
  const [audioOptions, setAudioOptions] = useState<AudioConversionOptions>(DEFAULT_AUDIO_OPTIONS);
  const [videoOptions, setVideoOptions] = useState<VideoConversionOptions>(DEFAULT_VIDEO_OPTIONS);
  const [subtitleDataOptions, setSubtitleDataOptions] = useState<SubtitleDataConversionOptions>(
    DEFAULT_SUBTITLE_DATA_OPTIONS
  );

  // Utility Tool & Custom Studio State
  const [activeTool, setActiveTool] = useState<ConverterToolDefinition | null>(null);
  const [LoadedCustomTool, setLoadedCustomTool] =
    useState<React.ComponentType<CustomToolPanelProps> | null>(null);
  const [customToolLoading, setCustomToolLoading] = useState<boolean>(false);
  const [toolInitialInput, setToolInitialInput] = useState<string | undefined>(undefined);
  const [toolInitialOptions, setToolInitialOptions] = useState<
    Record<string, string | boolean | number> | undefined
  >(undefined);
  const [toolInitialFiles, setToolInitialFiles] = useState<File[] | undefined>(undefined);
  const [toolPdfAction, setToolPdfAction] = useState<PdfStudioInitialAction | null>(null);
  const [toolZipAction, setToolZipAction] = useState<ZipArchiveInitialAction | null>(null);
  const [toolAutoRunToken, setToolAutoRunToken] = useState<number>(0);

  // Browse Library Modal, Favorites, Recents & Smart Paste
  const [browseOpen, setBrowseOpen] = useState<boolean>(false);
  const [browseQuery, setBrowseQuery] = useState<string>('');
  const [browseCategory, setBrowseCategory] = useState<ConverterToolCategory | 'all'>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteToolIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentToolIds());
  const [smartPasteMatch, setSmartPasteMatch] = useState<{
    match: SmartPasteMatch;
    text: string;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

  // VFD AI Agent State
  const [agentBusy, setAgentBusy] = useState<boolean>(false);
  const [agentStatus, setAgentStatus] = useState<string>(
    'READY — DROP MEDIA, PDF, ZIP, PASTE CODE, OR ISSUE A COMMAND'
  );
  const [deckNotice, setDeckNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);
  const activeCloudJobIdRef = useRef<string | null>(null);
  const activeCloudAbortRef = useRef<AbortController | null>(null);
  const agentAbortRef = useRef<AbortController | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => browseOpen || historyOpen,
  });

  // Pause ambient intro audio while workbench is mounted & sync URL
  useEffect(() => {
    syncCleanUrl({ page: 'converter' });
    try {
      introAudioController.pause?.();
    } catch {
      // non-critical audio teardown
    }
    return () => {
      activeCloudAbortRef.current?.abort();
      agentAbortRef.current?.abort();
      void wakeLockRef.current?.release();
    };
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Browse All Tools
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBrowseOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Smart Paste Auto-Detection when not typing inside an input/textarea
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!text.trim()) return;
      const match = detectBestToolForPastedText(text);
      if (match) {
        setSmartPasteMatch({ match, text });
        setAgentStatus(`SMART PASTE: ${match.reason.toUpperCase()} -> ${match.toolName.toUpperCase()}`);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const activeCategory: ConverterCategory = useMemo(() => {
    return queue[0]?.category ?? 'image';
  }, [queue]);

  // Run Preflight diagnostics whenever media queue or format changes
  useEffect(() => {
    if (queue.length === 0) {
      setPreflight(null);
      return;
    }
    let cancelled = false;
    void buildPreflightAdvisories(queue, activeCategory, videoOptions, audioOptions).then(
      (report) => {
        if (!cancelled) setPreflight(report);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [queue, activeCategory, videoOptions, audioOptions]);

  const openTool = useCallback(
    async (
      tool: ConverterToolDefinition,
      opts?: {
        input?: string;
        options?: Record<string, string | boolean | number>;
        files?: File[];
        pdfAction?: PdfStudioInitialAction | null;
        zipAction?: ZipArchiveInitialAction | null;
        autoRun?: boolean;
      }
    ) => {
      setBrowseOpen(false);
      setSmartPasteMatch(null);
      setActiveTool(tool);
      setToolInitialInput(opts?.input);
      setToolInitialOptions(opts?.options);
      setToolInitialFiles(opts?.files);
      setToolPdfAction(opts?.pdfAction ?? null);
      setToolZipAction(opts?.zipAction ?? null);
      if (opts?.autoRun) {
        setToolAutoRunToken((n) => n + 1);
      }
      setRecentIds(recordRecentToolId(tool.id));
      setAgentStatus(`CARTRIDGE LOADED: ${tool.name.toUpperCase()}`);

      if (tool.kind === 'custom' && tool.loadCustomComponent) {
        setCustomToolLoading(true);
        setLoadedCustomTool(null);
        try {
          const mod = await tool.loadCustomComponent();
          setLoadedCustomTool(() => mod.default);
        } catch (err) {
          setDeckNotice(
            err instanceof Error ? `Failed to load ${tool.shortName}: ${err.message}` : 'Tool load failed.'
          );
        } finally {
          setCustomToolLoading(false);
        }
      } else {
        setLoadedCustomTool(null);
      }
    },
    []
  );

  const updateItem = useCallback((id: string, patch: Partial<ConverterQueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const applyStageUpdate = useCallback(
    (id: string, update: ConverterStageUpdate) => {
      updateItem(id, {
        stage: update.stage,
        progress: Math.max(0, Math.min(100, Math.round(update.percent))),
        stageDetail: update.detail,
      });
    },
    [updateItem]
  );

  // Smart Dropzone File Ingestion (PDF -> PDF Studio, ZIP -> ZIP Inspector, Media -> Queue)
  const ingestDroppedFiles = useCallback(
    (rawFiles: File[]) => {
      if (!rawFiles.length) return;
      setDeckNotice(null);

      const allPdf = rawFiles.every(
        (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'
      );
      if (allPdf) {
        const pdfTool = getToolById('pdf-studio');
        if (pdfTool) {
          void openTool(pdfTool, {
            files: rawFiles,
            pdfAction: { subMode: rawFiles.length >= 2 ? 'merge' : 'split' },
          });
          return;
        }
      }

      const allZip = rawFiles.every(
        (f) =>
          /\.zip$/i.test(f.name) ||
          f.type === 'application/zip' ||
          f.type === 'application/x-zip-compressed'
      );
      if (allZip) {
        const zipTool = getToolById('zip-archive');
        if (zipTool) {
          void openTool(zipTool, {
            files: rawFiles,
            zipAction: { subMode: 'inspect' },
          });
          return;
        }
      }

      // Otherwise load into the Media / Subtitle / Data Conversion Queue
      setActiveTool(null);
      const newItems: ConverterQueueItem[] = rawFiles.map((file) => {
        const ext = getFileExtension(file.name);
        const category = detectFileCategory(file);
        return {
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          name: file.name,
          ext,
          mime: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          category,
          status: 'pending',
          progress: 0,
        };
      });

      if (newItems[0]?.category === 'subtitle_data') {
        const suggested = suggestDefaultSubtitleDataTarget(newItems[0].ext);
        setSubtitleDataOptions((prev) => ({ ...prev, target: suggested }));
      }

      setQueue((prev) => [...prev, ...newItems]);
      setAgentStatus(
        `LOADED ${newItems.length} FILE(S) INTO CASSETTE BAY (${newItems[0]?.category.toUpperCase() ?? 'MEDIA'})`
      );
    },
    [openTool]
  );

  const runCloudConversionForItem = useCallback(
    async (
      item: ConverterQueueItem,
      overrideVideoOpts?: VideoConversionOptions
    ): Promise<{ blob: Blob; filename: string; ext: string; notice?: string }> => {
      const controller = new AbortController();
      activeCloudAbortRef.current = controller;
      const startedAt = Date.now();
      const jobId = createConverterCloudJobId();
      activeCloudJobIdRef.current = jobId;

      applyStageUpdate(item.id, {
        stage: 'uploading',
        percent: 12,
        detail: 'Uploading file to cloud processor...',
      });

      const uploaded = await uploadConverterCloudAsset(jobId, item.file, controller.signal);

      let targetExt = 'mp4';
      let ffmpegArgs: string[] | undefined;
      let modeKind: ConverterCategory = item.category;

      if (item.category === 'video') {
        const vOpts = overrideVideoOpts || videoOptions;
        targetExt = getOutputExtForVideoTarget(vOpts.target);
        ffmpegArgs = buildVideoFfmpegArgs(vOpts).args;
      } else if (item.category === 'audio') {
        targetExt = getOutputExtForAudioTarget(audioOptions.target);
        ffmpegArgs = buildAudioFfmpegArgs(audioOptions, item.durationSec).args;
      } else if (item.category === 'image') {
        targetExt = imageOptions.target;
      } else {
        targetExt = subtitleDataOptions.target;
        if (isOfficeExtension(item.ext)) modeKind = 'subtitle_data';
      }

      const payload: Record<string, unknown> = {
        input_url: uploaded.url,
        input_filename: uploaded.filename,
        source_ext: item.ext,
        category: modeKind,
        target_ext: targetExt,
        ffmpeg_args: ffmpegArgs,
        options:
          item.category === 'video'
            ? overrideVideoOpts || videoOptions
            : item.category === 'audio'
              ? audioOptions
              : item.category === 'image'
                ? imageOptions
                : subtitleDataOptions,
      };

      const dispatchRes = await dispatchConverterCloudJob(jobId, payload, controller.signal);
      applyStageUpdate(item.id, {
        stage: 'cloud_queued',
        percent: 24,
        detail:
          dispatchRes.handoff === 'warm'
            ? 'Warm standby worker attached...'
            : 'Queued for cloud processing...',
      });

      const maxWaitMs = 20 * 60 * 1000;
      while (Date.now() - startedAt < maxWaitMs) {
        if (cancelRequestedRef.current || controller.signal.aborted) {
          throw new Error('Cloud conversion cancelled.');
        }
        await new Promise((r) => setTimeout(r, 2500));
        let st;
        try {
          st = await fetchConverterCloudStatus(jobId, controller.signal);
        } catch {
          continue;
        }
        if (st.state === 'cancelled') throw new Error('Cloud conversion cancelled.');
        if (st.state === 'failed') throw new Error(st.error || 'Cloud conversion failed.');

        const mappedPct = Math.max(25, Math.min(95, Math.round(st.progress)));
        applyStageUpdate(item.id, {
          stage: st.state === 'queued' ? 'cloud_queued' : 'cloud_processing',
          percent: mappedPct,
          detail: st.stage || 'Processing in cloud worker...',
        });

        if (st.state === 'completed') {
          applyStageUpdate(item.id, {
            stage: 'downloading',
            percent: 97,
            detail: 'Downloading converted output...',
          });
          const dl = await downloadConverterCloudBlob(jobId, controller.signal);
          const finalName =
            dl.filename || st.filename || `${stripFileExtension(item.name)}.${targetExt}`;
          const finalExt = getFileExtension(finalName) || targetExt;
          activeCloudJobIdRef.current = null;
          return {
            blob: dl.blob,
            filename: finalName,
            ext: finalExt,
            notice: 'Converted via high-speed cloud engine.',
          };
        }
      }
      throw new Error('Cloud conversion timed out.');
    },
    [audioOptions, imageOptions, subtitleDataOptions, videoOptions, applyStageUpdate]
  );

  const processSingleItem = useCallback(
    async (
      item: ConverterQueueItem,
      opts?: {
        forceCloud?: boolean;
        aiPlan?: ConvertAiPlan | null;
        overrideImageOpts?: ImageConversionOptions;
        overrideAudioOpts?: AudioConversionOptions;
        overrideVideoOpts?: VideoConversionOptions;
        overrideSubOpts?: SubtitleDataConversionOptions;
      }
    ) => {
      const useCloud = opts?.forceCloud ?? processingMode === 'cloud';
      const imgOpts = opts?.overrideImageOpts ?? imageOptions;
      const audOpts = opts?.overrideAudioOpts ?? audioOptions;
      const vidOpts = opts?.overrideVideoOpts ?? videoOptions;
      const subOpts = opts?.overrideSubOpts ?? subtitleDataOptions;

      updateItem(item.id, {
        status: 'processing',
        progress: 5,
        stage: 'checking',
        stageDetail: 'Preparing conversion pipeline...',
        startedAtMs: Date.now(),
        processingMode: useCloud ? 'cloud' : 'local',
        errorMessage: undefined,
        errorHint: undefined,
        noticeMessage: undefined,
      });

      try {
        let outBlob: Blob;
        let outFilename: string;
        let outExt: string;
        let noticeMessage: string | undefined;

        const plan = opts?.aiPlan;
        if (plan) {
          if (plan.engine === 'ffmpeg' && plan.ffmpegArgs) {
            const res = await runFfmpegArgsOnFile(
              item.file,
              plan.ffmpegArgs,
              plan.outputExt,
              (u) => applyStageUpdate(item.id, u),
              item.durationSec
            );
            outBlob = res.blob;
            outFilename = res.filename;
            outExt = plan.outputExt;
            noticeMessage = res.notice;
          } else if (plan.engine === 'image_canvas' && plan.imagePipeline) {
            const imgRes = await convertImageFile(
              item.file,
              {
                ...DEFAULT_IMAGE_OPTIONS,
                target: plan.imagePipeline.format,
                qualityPercent: Math.round((plan.imagePipeline.quality || 0.88) * 100),
                maxWidth: plan.imagePipeline.maxWidth ? String(plan.imagePipeline.maxWidth) : '',
                maxHeight: plan.imagePipeline.maxHeight ? String(plan.imagePipeline.maxHeight) : '',
                resizeMode: plan.imagePipeline.resizeMode || 'fit',
                cropAspect: plan.imagePipeline.cropAspect || 'none',
                rotateDeg: plan.imagePipeline.rotateDeg || 0,
                flipH: plan.imagePipeline.flipH,
                flipV: plan.imagePipeline.flipV,
                grayscale: plan.imagePipeline.grayscale,
                icoSize: plan.imagePipeline.icoSize || 256,
                backgroundColor: plan.imagePipeline.backgroundColor || '#ffffff',
              },
              (u) => applyStageUpdate(item.id, u)
            );
            outBlob = imgRes.blob;
            outExt = imgRes.ext;
            outFilename = `${stripFileExtension(item.name)}.${outExt}`;
            noticeMessage = imgRes.fallbackNotice;
          } else if (plan.engine === 'subtitle_data' && plan.dataPipeline) {
            const dataRes = await convertSubtitleOrDataFile(
              item.file,
              plan.dataPipeline.targetFormat,
              {
                timeShiftMs: plan.dataPipeline.timeShiftMs,
                prettyPrint: plan.dataPipeline.prettyPrint,
                fpsConvert: plan.dataPipeline.fpsConvert,
                stripTags: plan.dataPipeline.stripTags,
                includeBom: plan.dataPipeline.includeBom,
              }
            );
            outBlob = dataRes.blob;
            outExt = dataRes.ext;
            outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          } else {
            throw new Error('Incomplete AI FFmpeg conversion plan.');
          }
        } else if (useCloud || isOfficeExtension(item.ext)) {
          const cloudRes = await runCloudConversionForItem(item, vidOpts);
          outBlob = cloudRes.blob;
          outFilename = cloudRes.filename;
          outExt = cloudRes.ext;
          noticeMessage = cloudRes.notice;
        } else if (item.category === 'video') {
          if (
            vidOpts.target === 'frames_png' ||
            vidOpts.target === 'frames_jpg' ||
            vidOpts.target === 'frames_webp'
          ) {
            const fmt =
              vidOpts.target === 'frames_png'
                ? 'png'
                : vidOpts.target === 'frames_webp'
                  ? 'webp'
                  : 'jpg';
            const frameRes = await extractVideoFramesZip(
              item.file,
              fmt,
              vidOpts.frameMode,
              vidOpts.customFrameFps,
              vidOpts.trimStartSec,
              vidOpts.trimEndSec,
              (u) => applyStageUpdate(item.id, u)
            );
            outBlob = frameRes.blob;
            outFilename = frameRes.filename;
            outExt = 'zip';
            noticeMessage = frameRes.notice || `Extracted ${frameRes.frameCount} frames.`;
          } else {
            const vRes = await convertVideoFile(
              item.file,
              vidOpts,
              (u) => applyStageUpdate(item.id, u),
              item.durationSec
            );
            outBlob = vRes.blob;
            outFilename = vRes.filename;
            outExt = getFileExtension(vRes.filename) || getOutputExtForVideoTarget(vidOpts.target);
            noticeMessage = vRes.notice;
          }
        } else if (item.category === 'audio') {
          const aRes = await convertAudioFile(
            item.file,
            audOpts,
            (pct) => updateItem(item.id, { progress: pct }),
            (u) => applyStageUpdate(item.id, u),
            item.durationSec
          );
          outBlob = aRes.blob;
          outExt = aRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          noticeMessage = aRes.noticeMessage;
        } else if (item.category === 'image') {
          const iRes = await convertImageFile(item.file, imgOpts, (u) =>
            applyStageUpdate(item.id, u)
          );
          outBlob = iRes.blob;
          outExt = iRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          noticeMessage = iRes.fallbackNotice;
        } else {
          const dRes = await convertSubtitleOrDataFile(item.file, subOpts.target, {
            timeShiftMs: subOpts.timeShiftMs,
            prettyPrint: subOpts.prettyPrint,
            fpsConvert: subOpts.fpsConvert,
            stripTags: subOpts.stripTags,
            includeBom: subOpts.includeBom,
          });
          outBlob = dRes.blob;
          outExt = dRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
        }

        updateItem(item.id, {
          status: 'done',
          progress: 100,
          stage: 'done',
          stageDetail: 'Conversion complete',
          outputBlob: outBlob,
          outputFilename: outFilename,
          outputSizeBytes: outBlob.size,
          outputExt: outExt,
          noticeMessage,
        });

        void recordUniversalVaultItem({
          user: auth?.user ?? null,
          category: 'tools',
          tool: 'converter',
          title: `${item.name} -> .${outExt}`,
          summary: `${formatBytesCompact(item.sizeBytes)} -> ${formatBytesCompact(outBlob.size)} (${useCloud ? 'cloud' : 'local'})`,
          file: outBlob,
          fileName: outFilename,
          mimeType: outBlob.type || 'application/octet-stream',
        }).catch(() => undefined);
      } catch (err) {
        const translated = translateConverterErrorAr(err);
        updateItem(item.id, {
          status: 'error',
          progress: 0,
          errorMessage: err instanceof Error ? err.message : translated.titleAr,
          errorHint: translated.hintAr,
          canSafeRetry: translated.canSafeRetry,
        });
      }
    },
    [
      processingMode,
      imageOptions,
      audioOptions,
      videoOptions,
      subtitleDataOptions,
      updateItem,
      applyStageUpdate,
      runCloudConversionForItem,
    ]
  );

  const runQueueConversion = useCallback(
    async (opts?: {
      forceCloud?: boolean;
      aiPlan?: ConvertAiPlan | null;
      overrideImageOpts?: ImageConversionOptions;
      overrideAudioOpts?: AudioConversionOptions;
      overrideVideoOpts?: VideoConversionOptions;
      overrideSubOpts?: SubtitleDataConversionOptions;
    }) => {
      if (queue.length === 0 || isConverting) return;
      cancelRequestedRef.current = false;
      setIsConverting(true);
      wakeLockRef.current = await requestScreenWakeLock();
      try {
        for (const item of queue) {
          if (cancelRequestedRef.current) break;
          await processSingleItem(item, opts);
        }
      } finally {
        await wakeLockRef.current?.release();
        wakeLockRef.current = null;
        setIsConverting(false);
      }
    },
    [queue, isConverting, processSingleItem]
  );

  const handleAbortConversion = () => {
    cancelRequestedRef.current = true;
    abortActiveFfmpegRun();
    if (activeCloudJobIdRef.current) {
      void cancelConverterCloudJob(activeCloudJobIdRef.current).catch(() => undefined);
    }
    activeCloudAbortRef.current?.abort();
    setIsConverting(false);
    setAgentStatus('CONVERSION ABORTED BY OPERATOR');
  };

  const handleDownloadAll = useCallback(async () => {
    const doneItems = queue.filter((q) => q.status === 'done' && q.outputBlob && q.outputFilename);
    if (doneItems.length === 0) return;

    if (doneItems.length === 1) {
      const single = doneItems[0];
      const url = URL.createObjectURL(single.outputBlob!);
      const a = document.createElement('a');
      a.href = url;
      a.download = single.outputFilename!;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const entries: ZipEntryInput[] = [];
    for (const item of doneItems) {
      entries.push({
        filename: item.outputFilename!,
        content: new Uint8Array(await item.outputBlob!.arrayBuffer()),
      });
    }
    const zipBlob = buildZipBlob(entries);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nl-converted-batch.zip';
    a.click();
    URL.revokeObjectURL(url);
  }, [queue]);

  // ── Full 7-Action AI Agent Dispatcher ─────────────────────────────────────
  const executeConverterAgentAction = useCallback(
    async (action: ConverterAgentAction, rawCommand: string) => {
      setAgentStatus(action.reply);
      setDeckNotice(null);

      switch (action.action) {
        case 'convert_file': {
          if (queue.length === 0) {
            setDeckNotice('Load a media, image, audio, or data file into the Cassette Bay first.');
            return;
          }
          const fmt = action.targetFormat.toLowerCase();
          const forceCloud =
            action.engine === 'cloud' ? true : action.engine === 'local' ? false : undefined;
          if (action.engine === 'cloud') setProcessingMode('cloud');
          else if (action.engine === 'local') setProcessingMode('local');

          if (action.useAiFfmpegPlan) {
            try {
              const plan = await resolveCustomFfmpegPlan(rawCommand, queue);
              if (action.autoStart !== false) {
                void runQueueConversion({ forceCloud, aiPlan: plan });
              }
              return;
            } catch (err) {
              setDeckNotice(
                err instanceof Error ? err.message : 'Custom FFmpeg planner failed; falling back to presets.'
              );
            }
          }

          let nextImg = imageOptions;
          let nextAud = audioOptions;
          let nextVid = videoOptions;
          let nextSub = subtitleDataOptions;

          if (activeCategory === 'image' && IMAGE_TARGET_SET.has(fmt)) {
            nextImg = {
              ...imageOptions,
              target: fmt as ImageTargetFormat,
              qualityPercent: action.quality ?? imageOptions.qualityPercent,
              maxWidth: action.width ? String(action.width) : imageOptions.maxWidth,
              maxHeight: action.height ? String(action.height) : imageOptions.maxHeight,
            };
            setImageOptions(nextImg);
          } else if (activeCategory === 'audio' && AUDIO_TARGET_SET.has(fmt)) {
            nextAud = {
              ...audioOptions,
              target: fmt as AudioTargetFormat,
              trimStartSec:
                action.trimStartSec !== undefined ? String(action.trimStartSec) : audioOptions.trimStartSec,
              trimEndSec:
                action.trimEndSec !== undefined ? String(action.trimEndSec) : audioOptions.trimEndSec,
            };
            setAudioOptions(nextAud);
          } else if (activeCategory === 'video' && VIDEO_TARGET_SET.has(fmt)) {
            nextVid = {
              ...videoOptions,
              target: fmt as VideoTargetFormat,
              trimStartSec:
                action.trimStartSec !== undefined ? String(action.trimStartSec) : videoOptions.trimStartSec,
              trimEndSec:
                action.trimEndSec !== undefined ? String(action.trimEndSec) : videoOptions.trimEndSec,
            };
            setVideoOptions(nextVid);
          } else if (DATA_TARGET_SET.has(fmt)) {
            nextSub = {
              ...subtitleDataOptions,
              target: fmt as SubtitleDataTargetFormat,
            };
            setSubtitleDataOptions(nextSub);
          }

          if (action.autoStart !== false) {
            void runQueueConversion({
              forceCloud,
              overrideImageOpts: nextImg,
              overrideAudioOpts: nextAud,
              overrideVideoOpts: nextVid,
              overrideSubOpts: nextSub,
            });
          }
          return;
        }

        case 'run_pdf_action': {
          const pdfTool = getToolById('pdf-studio');
          if (!pdfTool) return;
          const carriedFiles = queue.length > 0 ? queue.map((q) => q.file) : undefined;
          await openTool(pdfTool, {
            files: carriedFiles,
            pdfAction: {
              subMode: action.subMode,
              pageRange: action.pageRange,
              degrees: action.degrees,
              watermarkText: action.watermarkText,
              opacity: action.opacity,
              title: action.title,
              author: action.author,
              stripMetadata: action.stripMetadata,
              pageSize: action.pageSize,
              autoStart: action.autoStart,
            },
          });
          return;
        }

        case 'run_zip_action': {
          const zipTool = getToolById('zip-archive');
          if (!zipTool) return;
          const carriedFiles = queue.length > 0 ? queue.map((q) => q.file) : undefined;
          await openTool(zipTool, {
            files: carriedFiles,
            zipAction: {
              subMode: action.subMode,
              compressionLevel: action.compressionLevel,
              archiveName: action.archiveName,
              autoStart: action.autoStart,
            },
          });
          return;
        }

        case 'open_and_run_tool': {
          const tool = getToolById(action.toolId);
          if (!tool) {
            setBrowseQuery(action.toolId);
            setBrowseOpen(true);
            return;
          }
          await openTool(tool, {
            input: action.input,
            options: action.options,
            autoRun: action.autoRun,
          });
          return;
        }

        case 'open_browse_tools': {
          setBrowseQuery(action.query ?? '');
          setBrowseCategory((action.category as ConverterToolCategory | 'all') || 'all');
          setBrowseOpen(true);
          return;
        }

        case 'page_control': {
          switch (action.command) {
            case 'clear_queue':
              setQueue([]);
              setPreflight(null);
              break;
            case 'download_all':
              void handleDownloadAll();
              break;
            case 'open_history':
              setHistoryOpen(true);
              break;
            case 'close_tool':
              setActiveTool(null);
              break;
            case 'switch_engine_local':
              setProcessingMode('local');
              break;
            case 'switch_engine_cloud':
              setProcessingMode('cloud');
              break;
          }
          return;
        }

        case 'explain':
        default:
          setDeckNotice(action.reply);
      }
    },
    [
      queue,
      activeCategory,
      imageOptions,
      audioOptions,
      videoOptions,
      subtitleDataOptions,
      runQueueConversion,
      openTool,
      handleDownloadAll,
    ]
  );

  const handleAgentCommand = useCallback(
    async (command: string) => {
      agentAbortRef.current?.abort();
      const controller = new AbortController();
      agentAbortRef.current = controller;
      setAgentBusy(true);
      setAgentStatus('ROUTING COMMAND VIA NEMOTRON 3 ULTRA 550B...');

      const runtimeState: ConverterAgentRuntimeState = {
        activeView: activeTool ? 'tool' : queue.length > 0 ? 'media_queue' : 'dropzone',
        activeToolId: activeTool?.id ?? null,
        executionMode: processingMode,
        queuedFiles: queue.slice(0, 20).map((q) => ({
          name: q.name,
          extension: q.ext,
          sizeKb: Math.max(1, Math.round(q.sizeBytes / 1024)),
          category: mapCategoryForAgent(q.file),
        })),
        pastedTextPreview: smartPasteMatch?.text.slice(0, 200),
      };

      try {
        const action = await runConverterAgentCommand({
          command,
          state: runtimeState,
          adminEmail: userEmail,
          signal: controller.signal,
        });
        await executeConverterAgentAction(action, command);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setAgentStatus(
            err instanceof Error ? `AGENT ERR: ${err.message}` : 'AI agent temporarily unavailable.'
          );
        }
      } finally {
        setAgentBusy(false);
      }
    },
    [
      activeTool,
      queue,
      processingMode,
      smartPasteMatch,
      userEmail,
      executeConverterAgentAction,
    ]
  );

  const pinnedTools = useMemo(() => {
    const orderedIds = Array.from(new Set([...favoriteIds, ...recentIds])).slice(0, 8);
    const list = orderedIds
      .map((id) => getToolById(id))
      .filter((t): t is ConverterToolDefinition => Boolean(t));
    return list.length > 0 ? list : CONVERTER_TOOLS.slice(0, 6);
  }, [favoriteIds, recentIds]);

  const allQueueImages = queue.length >= 2 && queue.every((q) => q.category === 'image');
  const matchingQueueTool = useMemo(() => {
    if (!queue[0]) return undefined;
    return getToolsForFileExtension(queue[0].name).find((t) => t.kind === 'transform');
  }, [queue]);
  const completedCount = queue.filter((q) => q.status === 'done').length;
  const averageProgress = useMemo(() => {
    if (queue.length === 0) return 0;
    const sum = queue.reduce((acc, q) => acc + (q.progress || 0), 0);
    return Math.round(sum / queue.length);
  }, [queue]);

  const contextSuggestions = useMemo(() => {
    if (queue.length > 0 && activeCategory === 'image') {
      return ['Convert to WebP quality 85', 'Pack images into PDF', 'Resize to 1280px PNG'];
    }
    if (queue.length > 0 && activeCategory === 'video') {
      return ['Extract MP3 audio', 'Convert to MP4', 'Switch to cloud engine'];
    }
    return [
      'Open PDF Studio',
      'Explain cron */15 9-17 * * 1-5',
      'Generate 5 ULIDs',
      'Open QR Code Generator',
    ];
  }, [queue.length, activeCategory]);

  return (
    <div data-nl-skin="cassette-futurism-converter">
      <PageSkinBackdrop pageId="converter" variant="cassette-putty" />

      <div className="cf-shell">
        {/* Hardware Top Faceplate Bar */}
        <header className="cf-topbar">
          <div className="cf-brand-block">
            <button
              type="button"
              className="cf-keycap cf-keycap--sm"
              onClick={onClose}
              aria-label="Back to NL Home"
            >
              <ArrowLeft size={14} weight="bold" />
              HOME
            </button>

            <span className="cf-model-badge">
              <CassetteTape size={14} weight="duotone" />
              NL-DECK 09
            </span>

            <div className="cf-title-group">
              <h1 className="cf-title">Universal Converter</h1>
              <p className="cf-subtitle">
                MEDIA · PDF STUDIO · ZIP · 26 LOCAL CARTRIDGES
              </p>
            </div>
          </div>

          <div className="cf-topbar-actions">
            <button
              type="button"
              className="cf-keycap cf-keycap--sm"
              onClick={() => setBrowseOpen(true)}
            >
              <MagnifyingGlass size={14} weight="bold" />
              ALL TOOLS
              <span className="cf-kbd">CTRL+K</span>
            </button>

            <button
              type="button"
              className={`cf-keycap cf-keycap--sm ${processingMode === 'local' ? 'is-active' : ''}`}
              onClick={() => setProcessingMode('local')}
              title="Run locally in browser (zero uploads)"
            >
              <Desktop size={14} weight="duotone" />
              LOCAL
            </button>

            <button
              type="button"
              className={`cf-keycap cf-keycap--sm ${processingMode === 'cloud' ? 'is-active' : ''}`}
              onClick={() => setProcessingMode('cloud')}
              title="Offload heavy video or office jobs to cloud"
            >
              <Cloud size={14} weight="duotone" />
              CLOUD
            </button>

            <button
              type="button"
              className="cf-keycap cf-keycap--sm"
              onClick={() => setHistoryOpen(true)}
            >
              <ClockCounterClockwise size={14} weight="bold" />
              HISTORY
            </button>

            {userIsAdmin && (
              <>
                <AdminCloudPrewarmPill isAdminUser={userIsAdmin} compact />
                <AdminArchiveDrawerButton />
              </>
            )}
          </div>
        </header>

        {/* Compact Recessed VFD AI Agent Console */}
        <ConverterAgentBar
          busy={agentBusy}
          statusMessage={agentStatus}
          suggestions={contextSuggestions}
          onSubmitCommand={(cmd) => void handleAgentCommand(cmd)}
          onCancel={() => {
            agentAbortRef.current?.abort();
            setAgentBusy(false);
            setAgentStatus('AGENT REQUEST CANCELLED');
          }}
        />

        {/* Smart Paste Instant Detection Banner */}
        {smartPasteMatch && (
          <div className="cf-banner cf-banner--vfd">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkle size={16} weight="fill" />
              <span>
                <strong>Smart Paste:</strong> {smartPasteMatch.match.reason}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="cf-keycap cf-keycap--orange cf-keycap--sm"
                onClick={() => {
                  const def = getToolById(smartPasteMatch.match.toolId);
                  if (def) {
                    void openTool(def, {
                      input: smartPasteMatch.text,
                      options: smartPasteMatch.match.suggestedOptions,
                      autoRun: true,
                    });
                  }
                }}
              >
                OPEN IN {smartPasteMatch.match.toolName.toUpperCase()}
              </button>
              <button
                type="button"
                className="cf-keycap cf-keycap--sm"
                onClick={() => setSmartPasteMatch(null)}
                aria-label="Dismiss smart paste"
              >
                <X size={13} weight="bold" />
              </button>
            </div>
          </div>
        )}

        {deckNotice && (
          <div className="cf-banner">
            <span>{deckNotice}</span>
            <button
              type="button"
              className="cf-keycap cf-keycap--sm"
              onClick={() => setDeckNotice(null)}
              aria-label="Dismiss notice"
            >
              <X size={13} weight="bold" />
            </button>
          </div>
        )}

        {/* Hidden Master File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            ingestDroppedFiles(files);
            e.target.value = '';
          }}
        />

        {/* VIEW 1: ACTIVE UTILITY TOOL OR CUSTOM STUDIO (PDF / ZIP / QR / DIFF / REGEX / CURRENCY) */}
        {activeTool ? (
          <main className="cf-panel">
            <div className="cf-panel-header">
              <div>
                <h2 className="cf-panel-title">
                  {renderConverterToolIcon(activeTool.iconName, 20)}
                  {activeTool.name}
                </h2>
                <span className="cf-mono-label">{activeTool.description}</span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => setBrowseOpen(true)}
                >
                  SWITCH CARTRIDGE
                </button>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => {
                    setActiveTool(null);
                    setLoadedCustomTool(null);
                  }}
                >
                  <Eject size={14} weight="bold" />
                  EJECT TO BAY
                </button>
              </div>
            </div>

            {activeTool.kind === 'transform' ? (
              <TransformToolRunner
                tool={activeTool}
                initialInput={toolInitialInput}
                initialOptions={toolInitialOptions}
                autoRunToken={toolAutoRunToken}
                onResultReady={(summary) => setAgentStatus(summary.toUpperCase())}
              />
            ) : customToolLoading ? (
              <div className="cf-banner">
                <span>Loading {activeTool.shortName} module chunk...</span>
              </div>
            ) : LoadedCustomTool ? (
              <LoadedCustomTool
                initialInput={toolInitialInput}
                initialOptions={toolInitialOptions}
                initialFiles={toolInitialFiles}
                initialPdfAction={toolPdfAction}
                initialZipAction={toolZipAction}
                onResultReady={(summary) => setAgentStatus(summary.toUpperCase())}
                onClose={() => setActiveTool(null)}
              />
            ) : (
              <div className="cf-banner cf-banner--error">
                <span>Unable to mount {activeTool.shortName}. Try reloading the cartridge.</span>
              </div>
            )}
          </main>
        ) : queue.length > 0 ? (
          /* VIEW 2: LOADED MEDIA / SUBTITLE / DATA CONVERSION QUEUE */
          <main className="cf-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="cf-panel-header" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <CassetteDeckMotif spinning={isConverting} compact label={`${queue.length} LOADED`} />
                <div>
                  <h2 className="cf-panel-title">
                    {activeCategory === 'image' && <ImageIcon size={18} weight="duotone" />}
                    {activeCategory === 'audio' && <Waveform size={18} weight="duotone" />}
                    {activeCategory === 'video' && <FilmStrip size={18} weight="duotone" />}
                    CASSETTE BAY — {queue.length} {activeCategory.toUpperCase()} FILE(S)
                  </h2>
                  <span className="cf-mono-label">
                    ENGINE: {processingMode.toUpperCase()} · {completedCount}/{queue.length} DONE
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadSimple size={14} weight="bold" />
                  ADD FILES
                </button>

                {allQueueImages && (
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--dark cf-keycap--sm"
                    onClick={() => {
                      const pdfTool = getToolById('pdf-studio');
                      if (pdfTool) {
                        void openTool(pdfTool, {
                          files: queue.map((q) => q.file),
                          pdfAction: { subMode: 'images-to-pdf', pageSize: 'a4' },
                        });
                      }
                    }}
                  >
                    <FilePdf size={14} weight="duotone" />
                    PACK AS PDF
                  </button>
                )}

                {matchingQueueTool && (
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--dark cf-keycap--sm"
                    onClick={() => {
                      const firstFile = queue[0]?.file;
                      if (!firstFile) return;
                      void firstFile.text().then((text) =>
                        openTool(matchingQueueTool, { input: text, autoRun: true })
                      );
                    }}
                  >
                    {renderConverterToolIcon(matchingQueueTool.iconName, 14)}
                    OPEN IN {matchingQueueTool.shortName.toUpperCase()}
                  </button>
                )}

                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  disabled={isConverting}
                  onClick={() => {
                    setQueue([]);
                    setPreflight(null);
                  }}
                >
                  <Trash size={14} weight="bold" />
                  EJECT ALL
                </button>
              </div>
            </div>

            {/* Preflight Cloud Recommendation Banner */}
            {preflight?.shouldRecommendCloud && processingMode === 'local' && (
              <div className="cf-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Warning size={16} weight="bold" />
                  <span>
                    Heavy workload detected (est. {formatBytesCompact(preflight.estimatedTotalOutputBytes)}).
                    Cloud engine recommended for faster, memory-safe output.
                  </span>
                </div>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => setProcessingMode('cloud')}
                >
                  <Cloud size={14} weight="duotone" />
                  SWITCH TO CLOUD
                </button>
              </div>
            )}

            {/* Quick Format Selector + Collapsible Advanced Controls */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '12px',
                background: '#E6E2D8',
                border: '2px solid #1C1B18',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                <span className="cf-mono-label" style={{ color: '#1C1B18' }}>
                  TARGET FORMAT:
                </span>
                {activeCategory === 'image' &&
                  (['webp', 'png', 'jpg', 'avif', 'ico', 'pdf'] as ImageTargetFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={`cf-keycap cf-keycap--sm ${imageOptions.target === fmt ? 'is-active' : ''}`}
                      onClick={() => setImageOptions((prev) => ({ ...prev, target: fmt }))}
                    >
                      .{fmt.toUpperCase()}
                    </button>
                  ))}

                {activeCategory === 'audio' &&
                  (['mp3', 'wav', 'ogg', 'm4a', 'flac'] as AudioTargetFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={`cf-keycap cf-keycap--sm ${audioOptions.target === fmt ? 'is-active' : ''}`}
                      onClick={() => setAudioOptions((prev) => ({ ...prev, target: fmt }))}
                    >
                      .{fmt.toUpperCase()}
                    </button>
                  ))}

                {activeCategory === 'video' &&
                  (['mp4', 'webm', 'gif', 'mp3', 'wav'] as VideoTargetFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={`cf-keycap cf-keycap--sm ${videoOptions.target === fmt ? 'is-active' : ''}`}
                      onClick={() => setVideoOptions((prev) => ({ ...prev, target: fmt }))}
                    >
                      .{fmt.toUpperCase()}
                    </button>
                  ))}

                {activeCategory === 'subtitle_data' &&
                  (['json', 'csv', 'yaml', 'xml', 'srt', 'vtt', 'md', 'pdf'] as SubtitleDataTargetFormat[]).map(
                    (fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`cf-keycap cf-keycap--sm ${subtitleDataOptions.target === fmt ? 'is-active' : ''}`}
                        onClick={() => setSubtitleDataOptions((prev) => ({ ...prev, target: fmt }))}
                      >
                        .{fmt.toUpperCase()}
                      </button>
                    )
                  )}
              </div>

              <button
                type="button"
                className="cf-keycap cf-keycap--sm"
                onClick={() => setShowAdvancedControls((v) => !v)}
              >
                <SlidersHorizontal size={14} weight="bold" />
                ADVANCED
                {showAdvancedControls ? <CaretUp size={13} /> : <CaretDown size={13} />}
              </button>
            </div>

            {showAdvancedControls && (
              <div style={{ padding: '12px', border: '2px solid #1C1B18', background: '#FAF8F4' }}>
                <ConverterFormatControls
                  activeCategory={activeCategory}
                  categoryCounts={{
                    video: queue.filter((q) => q.category === 'video').length,
                    audio: queue.filter((q) => q.category === 'audio').length,
                    image: queue.filter((q) => q.category === 'image').length,
                    subtitle_data: queue.filter((q) => q.category === 'subtitle_data').length,
                  }}
                  onSelectCategory={() => undefined}
                  processingMode={processingMode}
                  onChangeProcessingMode={setProcessingMode}
                  imageOptions={imageOptions}
                  onChangeImageOptions={setImageOptions}
                  audioOptions={audioOptions}
                  onChangeAudioOptions={setAudioOptions}
                  videoOptions={videoOptions}
                  onChangeVideoOptions={setVideoOptions}
                  subtitleDataOptions={subtitleDataOptions}
                  onChangeSubtitleDataOptions={setSubtitleDataOptions}
                  hasSubtitleFiles={queue.some((q) => isSubtitleExtension(q.ext))}
                  isConverting={isConverting}
                  onStartBatchConvert={() => void runQueueConversion()}
                />
              </div>
            )}

            {/* Segmented LED Progress Bar */}
            {(isConverting || completedCount > 0) && (
              <SegmentedLedMeter
                percent={averageProgress}
                label={isConverting ? 'DECK TRANSPORT ACTIVE' : 'BATCH COMPLETE'}
              />
            )}

            {/* File Queue Items */}
            <div className="cf-queue-list">
              {queue.map((item) => (
                <div key={item.id} className="cf-queue-item">
                  <div className="cf-queue-meta">
                    <span className="cf-spec-tag">{item.ext.toUpperCase() || 'FILE'}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="cf-queue-name">{item.name}</div>
                      <div className="cf-queue-sub">
                        {formatBytesCompact(item.sizeBytes)}
                        {item.outputSizeBytes
                          ? ` -> ${formatBytesCompact(item.outputSizeBytes)} (.${item.outputExt})`
                          : ''}
                        {item.stageDetail ? ` · ${item.stageDetail}` : ''}
                      </div>
                      {item.errorMessage && (
                        <div style={{ fontSize: '12px', color: '#9E1F13', marginTop: '3px' }}>
                          {item.errorMessage}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {item.status === 'done' && item.outputBlob && item.outputFilename && (
                      <button
                        type="button"
                        className="cf-keycap cf-keycap--dark cf-keycap--sm"
                        onClick={() => {
                          const url = URL.createObjectURL(item.outputBlob!);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = item.outputFilename!;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                      >
                        <DownloadSimple size={14} weight="bold" />
                        SAVE
                      </button>
                    )}

                    {item.status === 'done' && (
                      <span className="cf-spec-tag" style={{ background: '#D5F2DF' }}>
                        <Check size={12} weight="bold" />
                        DONE
                      </span>
                    )}

                    <button
                      type="button"
                      className="cf-keycap cf-keycap--sm"
                      disabled={isConverting}
                      onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash size={13} weight="bold" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Primary Transport Keycaps */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              {isConverting ? (
                <button
                  type="button"
                  className="cf-keycap cf-keycap--orange"
                  onClick={handleAbortConversion}
                >
                  <Stop size={15} weight="fill" />
                  STOP DECK
                </button>
              ) : (
                <button
                  type="button"
                  className="cf-keycap cf-keycap--orange"
                  onClick={() => void runQueueConversion()}
                >
                  <Play size={15} weight="fill" />
                  CONVERT {queue.length} FILE(S)
                </button>
              )}

              {completedCount > 0 && (
                <button
                  type="button"
                  className="cf-keycap cf-keycap--dark"
                  onClick={() => void handleDownloadAll()}
                >
                  <DownloadSimple size={15} weight="bold" />
                  {completedCount > 1 ? `DOWNLOAD ALL (${completedCount} ZIP)` : 'DOWNLOAD OUTPUT'}
                </button>
              )}
            </div>
          </main>
        ) : (
          /* VIEW 3: ZEN DROP-FIRST CASSETTE BAY + PINNED CARTRIDGE DECK */
          <>
            <main className="cf-panel">
              <div
                className={`cf-dropbay ${dragOver ? 'is-dragover' : ''}`}
                role="button"
                tabIndex={0}
                aria-label="Drop files into Cassette Bay or click to browse"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const files = Array.from(e.dataTransfer.files);
                  ingestDroppedFiles(files);
                }}
              >
                <CassetteDeckMotif spinning={dragOver} label="DROP BAY · AUTO-DETECT" />

                <h2 className="cf-dropbay-headline">
                  DROP ANY MEDIA, PDF, OR ZIP INTO THE BAY
                </h2>

                <p className="cf-dropbay-sub">
                  Instant local routing: drop <strong>.PDF</strong> to launch PDF Studio,{' '}
                  <strong>.ZIP</strong> to inspect archives, images/audio/video to convert offline,
                  or press <strong>Ctrl+V</strong> anywhere to auto-detect JSON, JWT, SQL, YAML,
                  or Cron.
                </p>

                <div className="cf-dropbay-formats">
                  <span className="cf-spec-tag">
                    <ImageIcon size={13} weight="duotone" />
                    WEBP / PNG / AVIF / JPG
                  </span>
                  <span className="cf-spec-tag">
                    <FilmStrip size={13} weight="duotone" />
                    MP4 / WEBM / GIF / MP3
                  </span>
                  <span className="cf-spec-tag">
                    <FilePdf size={13} weight="duotone" />
                    PDF STUDIO
                  </span>
                  <span className="cf-spec-tag">
                    <FileArchive size={13} weight="duotone" />
                    ZIP ARCHIVE
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--orange"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                  >
                    <UploadSimple size={15} weight="bold" />
                    INSERT FILES
                  </button>
                  <button
                    type="button"
                    className="cf-keycap"
                    onClick={(e) => {
                      e.stopPropagation();
                      setBrowseOpen(true);
                    }}
                  >
                    <MagnifyingGlass size={15} weight="bold" />
                    BROWSE 26 TOOLS
                  </button>
                </div>
              </div>
            </main>

            {/* Quick Cartridge Launch Strip */}
            <section className="cf-panel">
              <div className="cf-panel-header">
                <h2 className="cf-panel-title">QUICK CARTRIDGES</h2>
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => setBrowseOpen(true)}
                >
                  VIEW ALL 26 TOOLS
                </button>
              </div>

              <div className="cf-quick-deck">
                {pinnedTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className="cf-cartridge"
                    onClick={() => void openTool(tool)}
                  >
                    <div className="cf-cartridge-top">
                      {renderConverterToolIcon(tool.iconName, 18)}
                      <span className="cf-spec-tag">{tool.badge || tool.category}</span>
                    </div>
                    <span className="cf-cartridge-name">{tool.shortName}</span>
                    <span className="cf-cartridge-desc">{tool.description}</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Ctrl+K Cartridge Library Modal */}
      <BrowseToolsModal
        open={browseOpen}
        initialQuery={browseQuery}
        initialCategory={browseCategory}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        onToggleFavorite={(id) => setFavoriteIds(toggleFavoriteToolId(id))}
        onSelectTool={(tool) => void openTool(tool)}
        onClose={() => setBrowseOpen(false)}
      />

      {/* Converter History Drawer */}
      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="tools"
        tool="converter"
        title="Converter History"
      />
    </div>
  );
}

export default ConverterPage;
