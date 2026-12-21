/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ConverterPage — NL Universal Converter (`/converter`).
 * Pure full-screen minimalist white canvas with:
 * - 100% In-Browser Media Engine (FFmpeg.wasm, Web Audio, Canvas, Subtitle/Data)
 * - Client-Side PDF Studio (pdf-lib, lazy) & ZIP Archive Inspector (jszip, lazy)
 * - 26-Tool Lazy-Loaded Utilities Suite + Smart Paste Auto-Detection + Ctrl+K Library
 * - Compact Help AI Popover with Full 7-Action Page Control
 */

import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/share-tech-mono/400.css';
import './styles/cassetteConverter.css';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BracketsAngle,
  BracketsCurly,
  CaretDown,
  CaretUp,
  Check,
  Clock,
  Code,
  CurrencyDollar,
  DownloadSimple,
  FileArchive,
  FileCsv,
  FileMd,
  FilePdf,
  FileSql,
  FileText,
  FilmStrip,
  Fingerprint,
  GitDiff,
  Image as ImageIcon,
  Key,
  Palette,
  Play,
  Plus,
  QrCode,
  SlidersHorizontal,
  Sparkle,
  SquaresFour,
  Stop,
  TerminalWindow,
  Trash,
  UploadSimple,
  Waveform,
  X,
} from '@phosphor-icons/react';
import { introAudioController } from '../../audio/introAudioController';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { buildZipBlob, type ZipEntryInput } from '../sub/zipBuilder';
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
  requestScreenWakeLock,
  translateConverterErrorAr,
  type WakeLockHandle,
} from './converterDiagnostics';
import {
  abortActiveFfmpegRun,
  convertVideoFile,
  extractVideoFramesZip,
  getOutputExtForVideoTarget,
  runFfmpegArgsOnFile,
} from './ffmpegEngine';
import { convertImageFile } from './imageConverter';
import { convertSubtitleOrDataFile } from './subtitleDataConverter';
import { ConverterFormatControls } from './components/ConverterFormatControls';
import { SegmentedLedMeter } from './components/CassetteHardwareMotifs';
import { ConverterAgentBar } from './components/ConverterAgentBar';
import { BrowseToolsModal, renderConverterToolIcon } from './components/BrowseToolsModal';
import { TransformToolRunner } from './components/TransformToolRunner';
import {
  useBilingualTypewriter,
  type BilingualPhrase,
} from './hooks/useBilingualTypewriter';
import {
  detectBestToolForPastedText,
  getToolById,
  getToolsForFileExtension,
  loadFavoriteToolIds,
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
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface ConverterPageProps {
  onClose: () => void;
}

const HEADLINE_PHRASES: readonly [BilingualPhrase, BilingualPhrase] = [
  { text: 'Drop anything here', dir: 'ltr' },
  { text: 'اسحب أي ملف هنا', dir: 'rtl' },
];

const MOBILE_HEADLINE_PHRASES: readonly [BilingualPhrase, BilingualPhrase] = [
  { text: 'Upload any file', dir: 'ltr' },
  { text: 'ارفع أي ملف', dir: 'rtl' },
];

interface MarqueeFormatItem {
  code: string;
  toolId?: string;
  renderIcon: () => React.ReactNode;
}

const MARQUEE_ITEMS: MarqueeFormatItem[] = [
  { code: 'MP4', renderIcon: () => <FilmStrip size={16} weight="duotone" /> },
  { code: 'WEBM', renderIcon: () => <FilmStrip size={16} weight="duotone" /> },
  { code: 'MP3', renderIcon: () => <Waveform size={16} weight="duotone" /> },
  { code: 'WAV', renderIcon: () => <Waveform size={16} weight="duotone" /> },
  { code: 'FLAC', renderIcon: () => <Waveform size={16} weight="duotone" /> },
  { code: 'WEBP', renderIcon: () => <ImageIcon size={16} weight="duotone" /> },
  { code: 'PNG', renderIcon: () => <ImageIcon size={16} weight="duotone" /> },
  { code: 'AVIF', renderIcon: () => <ImageIcon size={16} weight="duotone" /> },
  { code: 'GIF', renderIcon: () => <ImageIcon size={16} weight="duotone" /> },
  { code: 'PDF', toolId: 'pdf-studio', renderIcon: () => <FilePdf size={16} weight="duotone" /> },
  { code: 'ZIP', toolId: 'zip-archive', renderIcon: () => <FileArchive size={16} weight="duotone" /> },
  { code: 'JSON', toolId: 'json-format', renderIcon: () => <BracketsCurly size={16} weight="duotone" /> },
  { code: 'YAML', toolId: 'yaml-json', renderIcon: () => <BracketsCurly size={16} weight="duotone" /> },
  { code: 'XML', toolId: 'xml-json', renderIcon: () => <BracketsAngle size={16} weight="duotone" /> },
  { code: 'CSV', toolId: 'csv-json', renderIcon: () => <FileCsv size={16} weight="duotone" /> },
  { code: 'SQL', toolId: 'sql-format', renderIcon: () => <FileSql size={16} weight="duotone" /> },
  { code: 'MD', toolId: 'markdown-html', renderIcon: () => <FileMd size={16} weight="duotone" /> },
  { code: 'JWT', toolId: 'jwt-decode', renderIcon: () => <Key size={16} weight="duotone" /> },
  { code: 'BASE64', toolId: 'base64-codec', renderIcon: () => <Code size={16} weight="duotone" /> },
  { code: 'QR', toolId: 'qr-generator', renderIcon: () => <QrCode size={16} weight="duotone" /> },
  { code: 'SHA-256', toolId: 'webcrypto-hash', renderIcon: () => <Fingerprint size={16} weight="duotone" /> },
  { code: 'DIFF', toolId: 'text-diff', renderIcon: () => <GitDiff size={16} weight="duotone" /> },
  { code: 'REGEX', toolId: 'regex-tester', renderIcon: () => <TerminalWindow size={16} weight="duotone" /> },
  { code: 'CRON', toolId: 'cron-explainer', renderIcon: () => <Clock size={16} weight="duotone" /> },
  { code: 'HEX', toolId: 'color-convert', renderIcon: () => <Palette size={16} weight="duotone" /> },
  { code: 'SRT', renderIcon: () => <FileText size={16} weight="duotone" /> },
  { code: 'FX', toolId: 'currency-live', renderIcon: () => <CurrencyDollar size={16} weight="duotone" /> },
];

const QUICK_IMAGE_TARGETS: Array<{ id: ImageTargetFormat; code: string; hint: string }> = [
  { id: 'webp', code: 'WEBP', hint: 'Web' },
  { id: 'png', code: 'PNG', hint: 'Lossless' },
  { id: 'jpg', code: 'JPG', hint: 'Photo' },
  { id: 'avif', code: 'AVIF', hint: 'Next-Gen' },
  { id: 'ico', code: 'ICO', hint: 'Icon' },
  { id: 'pdf', code: 'PDF', hint: 'Document' },
];

const QUICK_AUDIO_TARGETS: Array<{ id: AudioTargetFormat; code: string; hint: string }> = [
  { id: 'mp3', code: 'MP3', hint: 'Universal' },
  { id: 'wav', code: 'WAV', hint: 'PCM' },
  { id: 'ogg', code: 'OGG', hint: 'Vorbis' },
  { id: 'm4a', code: 'M4A', hint: 'AAC' },
  { id: 'flac', code: 'FLAC', hint: 'Lossless' },
  { id: 'opus', code: 'OPUS', hint: '48 kHz' },
];

const QUICK_VIDEO_TARGETS: Array<{ id: VideoTargetFormat; code: string; hint: string }> = [
  { id: 'mp4', code: 'MP4', hint: 'H.264' },
  { id: 'webm', code: 'WEBM', hint: 'VP8' },
  { id: 'mov', code: 'MOV', hint: 'QuickTime' },
  { id: 'gif', code: 'GIF', hint: 'Animated' },
  { id: 'mp3', code: 'MP3', hint: 'Audio' },
  { id: 'wav', code: 'WAV', hint: 'PCM Audio' },
];

const QUICK_DATA_TARGETS: Array<{ id: SubtitleDataTargetFormat; code: string; hint: string }> = [
  { id: 'json', code: 'JSON', hint: 'Structured' },
  { id: 'csv', code: 'CSV', hint: 'Table' },
  { id: 'yaml', code: 'YAML', hint: 'Config' },
  { id: 'xml', code: 'XML', hint: 'Markup' },
  { id: 'srt', code: 'SRT', hint: 'SubRip' },
  { id: 'vtt', code: 'VTT', hint: 'WebVTT' },
  { id: 'md', code: 'MD', hint: 'Markdown' },
  { id: 'pdf', code: 'PDF', hint: 'Document' },
];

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
  const auth = useAuthSessionOptional();
  const userEmail = auth?.user?.email ?? null;

  // Media Queue & Conversion State (strictly local in-browser)
  const processingMode: ConverterProcessingMode = 'local';
  const [queue, setQueue] = useState<ConverterQueueItem[]>([]);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [showAdvancedControls, setShowAdvancedControls] = useState<boolean>(false);
  const [selectedCategoryOverride, setSelectedCategoryOverride] = useState<ConverterCategory | null>(null);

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

  // Full-Page Tools View, Favorites & Smart Paste
  const [browseOpen, setBrowseOpen] = useState<boolean>(false);
  const [browseQuery, setBrowseQuery] = useState<string>('');
  const [browseCategory, setBrowseCategory] = useState<ConverterToolCategory | 'all'>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteToolIds());
  const [smartPasteMatch, setSmartPasteMatch] = useState<{
    match: SmartPasteMatch;
    text: string;
  } | null>(null);

  // Compact Help AI Popover State
  const [agentBusy, setAgentBusy] = useState<boolean>(false);
  const [agentStatus, setAgentStatus] = useState<string>('');
  const [deckNotice, setDeckNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);
  const agentAbortRef = useRef<AbortController | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  const [isMobileTouch, setIsMobileTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileTouch(e.matches);
    setIsMobileTouch(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const isLandingView = !browseOpen && !activeTool && queue.length === 0;
  const headlineState = useBilingualTypewriter({
    phrases: isMobileTouch ? MOBILE_HEADLINE_PHRASES : HEADLINE_PHRASES,
    typeSpeedMs: 72,
    eraseSpeedMs: 40,
    pauseMs: 1800,
    enabled: isLandingView,
  });

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => browseOpen || Boolean(activeTool),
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
      agentAbortRef.current?.abort();
      void wakeLockRef.current?.release();
    };
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for View All Tools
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
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const activeCategory: ConverterCategory = useMemo(() => {
    if (selectedCategoryOverride && queue.some((q) => q.category === selectedCategoryOverride)) {
      return selectedCategoryOverride;
    }
    return queue[0]?.category ?? 'image';
  }, [queue, selectedCategoryOverride]);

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
      recordRecentToolId(tool.id);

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
      setBrowseOpen(false);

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

      // Load into the Media / Subtitle / Data Conversion Queue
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

      setSelectedCategoryOverride(null);
      setQueue((prev) => [...prev, ...newItems]);
    },
    [openTool]
  );

  const processSingleItem = useCallback(
    async (
      item: ConverterQueueItem,
      opts?: {
        aiPlan?: ConvertAiPlan | null;
        overrideImageOpts?: ImageConversionOptions;
        overrideAudioOpts?: AudioConversionOptions;
        overrideVideoOpts?: VideoConversionOptions;
        overrideSubOpts?: SubtitleDataConversionOptions;
      }
    ) => {
      const imgOpts = opts?.overrideImageOpts ?? imageOptions;
      const audOpts = opts?.overrideAudioOpts ?? audioOptions;
      const vidOpts = opts?.overrideVideoOpts ?? videoOptions;
      const subOpts = opts?.overrideSubOpts ?? subtitleDataOptions;

      updateItem(item.id, {
        status: 'processing',
        progress: 5,
        stage: 'checking',
        stageDetail: 'Preparing...',
        startedAtMs: Date.now(),
        processingMode: 'local',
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
            throw new Error('Incomplete conversion plan.');
          }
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
          stageDetail: 'Done',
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
          summary: `${formatBytesCompact(item.sizeBytes)} -> ${formatBytesCompact(outBlob.size)} (local)`,
          file: outBlob,
          fileName: outFilename,
          mimeType: outBlob.type || 'application/octet-stream',
        }).catch(() => undefined);
      } catch (err) {
        const translated = translateConverterErrorAr(err);
        updateItem(item.id, {
          status: 'error',
          progress: 0,
          errorMessage: err instanceof Error ? err.message : 'Conversion failed.',
          errorHint: translated.hintAr,
          canSafeRetry: translated.canSafeRetry,
        });
      }
    },
    [
      auth?.user,
      imageOptions,
      audioOptions,
      videoOptions,
      subtitleDataOptions,
      updateItem,
      applyStageUpdate,
    ]
  );

  const runQueueConversion = useCallback(
    async (opts?: {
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
    setIsConverting(false);
    setAgentStatus('Conversion cancelled.');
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

  // Full 7-Action AI Agent Dispatcher
  const executeConverterAgentAction = useCallback(
    async (action: ConverterAgentAction, rawCommand: string) => {
      setAgentStatus(action.reply);
      setDeckNotice(null);

      switch (action.action) {
        case 'convert_file': {
          if (queue.length === 0) {
            setAgentStatus('Drop a file first, then specify the format.');
            return;
          }
          const fmt = action.targetFormat.toLowerCase();

          if (action.useAiFfmpegPlan) {
            try {
              const plan = await resolveCustomFfmpegPlan(rawCommand, queue);
              if (action.autoStart !== false) {
                void runQueueConversion({ aiPlan: plan });
              }
              return;
            } catch (err) {
              setDeckNotice(
                err instanceof Error ? err.message : 'Custom planner failed; falling back to presets.'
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
              break;
            case 'download_all':
              void handleDownloadAll();
              break;
            case 'close_tool':
              setActiveTool(null);
              break;
            default:
              break;
          }
          return;
        }

        case 'explain':
        default:
          setAgentStatus(action.reply);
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
      setAgentStatus('Working...');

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
            err instanceof Error ? err.message : 'Unable to process request right now.'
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

  const converterRef = useRef({
    queue,
    isConverting,
    activeTool,
    showAdvancedControls,
    processingMode,
    imageOptions,
    audioOptions,
    videoOptions,
    subtitleDataOptions,
    handleAgentCommand,
    executeConverterAgentAction,
    handleDownloadAll,
    runQueueConversion,
  });
  converterRef.current = {
    queue,
    isConverting,
    activeTool,
    showAdvancedControls,
    processingMode,
    imageOptions,
    audioOptions,
    videoOptions,
    subtitleDataOptions,
    handleAgentCommand,
    executeConverterAgentAction,
    handleDownloadAll,
    runQueueConversion,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('converter', () => {
      const s = converterRef.current;
      return {
        queueCount: s.queue.length,
        isConverting: s.isConverting,
        activeToolId: s.activeTool?.id ?? null,
        advancedOpen: s.showAdvancedControls,
        processingMode: s.processingMode,
        imageTarget: s.imageOptions.target,
        audioTarget: s.audioOptions.target,
        videoTarget: s.videoOptions.target,
        dataTarget: s.subtitleDataOptions.target,
      };
    });

    const unregisterHandler = registerPageCommandHandler('converter', async (command, params = {}) => {
      const s = converterRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Converter state read.',
            data: {
              queueCount: s.queue.length,
              isConverting: s.isConverting,
              activeToolId: s.activeTool?.id ?? null,
              advancedOpen: s.showAdvancedControls,
            },
          };
        case 'delegate_bridge': {
          const action = (params.payload || params) as ConverterAgentAction;
          if (action && typeof action === 'object' && 'kind' in action) {
            await s.executeConverterAgentAction(action, String(params.prompt || ''));
            return { ok: true, message: 'Executed converter bridge action.' };
          }
          const promptText = String(params.command || params.prompt || '').trim();
          if (!promptText) return { ok: false, message: 'command or payload is required.' };
          await s.handleAgentCommand(promptText);
          return { ok: true, message: 'Delegated converter command.' };
        }
        case 'configure_media': {
          const fmt = typeof params.targetFormat === 'string' ? params.targetFormat.toLowerCase() : '';
          if (fmt) {
            if (IMAGE_TARGET_SET.has(fmt)) setImageOptions((prev) => ({ ...prev, target: fmt as ImageTargetFormat }));
            if (AUDIO_TARGET_SET.has(fmt)) setAudioOptions((prev) => ({ ...prev, target: fmt as AudioTargetFormat }));
            if (VIDEO_TARGET_SET.has(fmt)) setVideoOptions((prev) => ({ ...prev, target: fmt as VideoTargetFormat }));
            if (DATA_TARGET_SET.has(fmt)) setSubtitleDataOptions((prev) => ({ ...prev, target: fmt as SubtitleDataTargetFormat }));
          }
          if (typeof params.mute === 'boolean') setVideoOptions((prev) => ({ ...prev, muteAudio: params.mute as boolean }));
          return { ok: true, message: 'Converter media options updated.' };
        }
        case 'queue_action': {
          const action = String(params.action || '');
          if (action === 'clear') {
            setQueue([]);
            return { ok: true, message: 'Cleared converter queue.' };
          }
          if (action === 'stop') {
            abortActiveFfmpegRun();
            return { ok: true, message: 'Requested converter stop.' };
          }
          if (action === 'download_all_zip') {
            await s.handleDownloadAll();
            return { ok: true, message: 'Downloading converted files archive.' };
          }
          if (action === 'start') {
            if (params.confirmed !== true) {
              return {
                ok: false,
                message: 'Please confirm before starting batch conversion.',
                data: { confirmRequired: true },
              };
            }
            if (s.isConverting) {
              return { ok: false, message: 'Converter queue is already running.' };
            }
            if (s.queue.length === 0) {
              return { ok: false, message: 'No queued files ready to convert.' };
            }
            void s.runQueueConversion();
            return { ok: true, message: 'Started converter queue.' };
          }
          return { ok: false, message: `Unsupported queue_action: ${action}` };
        }
        default:
          return { ok: false, message: `Unknown converter command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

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

  const handleTopBack = () => {
    if (browseOpen) {
      setBrowseOpen(false);
      return;
    }
    if (activeTool) {
      setActiveTool(null);
      setLoadedCustomTool(null);
      return;
    }
    if (queue.length > 0 && !isConverting) {
      setQueue([]);
      setShowAdvancedControls(false);
      return;
    }
    onClose();
  };

  const handleMarqueeClick = (item: MarqueeFormatItem) => {
    if (item.toolId) {
      const def = getToolById(item.toolId);
      if (def) {
        void openTool(def);
        return;
      }
    }
    fileInputRef.current?.click();
  };

  return (
    <div data-nl-skin="cassette-futurism-converter">
      <PageSkinBackdrop pageId="converter" variant="cassette-putty" />

      <div className="nlc-root">
        {/* Minimal Top Bar: Back on Left, Help on Right */}
        <header className="nlc-topbar">
          <button
            type="button"
            className="nlc-icon-btn !px-2.5"
            onClick={handleTopBack}
            aria-label={isLandingView ? 'Back to NL Home' : 'Back'}
          >
            <ArrowLeft size={16} weight="bold" />
          </button>

          <ConverterAgentBar
            busy={agentBusy}
            statusMessage={agentStatus}
            onSubmitCommand={(cmd) => void handleAgentCommand(cmd)}
            onCancel={() => {
              agentAbortRef.current?.abort();
              setAgentBusy(false);
              setAgentStatus('Cancelled.');
            }}
          />
        </header>

        {/* Hidden Master File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            ingestDroppedFiles(files);
            e.target.value = '';
          }}
        />

        {/* STATE 1: FULL-PAGE ATTACHED-TILE TOOLS VIEW */}
        {browseOpen ? (
          <BrowseToolsModal
            open={browseOpen}
            initialQuery={browseQuery}
            initialCategory={browseCategory}
            favoriteIds={favoriteIds}
            recentIds={[]}
            onToggleFavorite={(id) => setFavoriteIds(toggleFavoriteToolId(id))}
            onSelectTool={(tool) => void openTool(tool)}
            onClose={() => setBrowseOpen(false)}
          />
        ) : activeTool ? (
          /* STATE 2: FULL-WIDTH ACTIVE TOOL WORKSPACE */
          <main className="nlc-workspace">
            <div className="cf-panel">
              <div className="cf-panel-header">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
                    onClick={() => {
                      setActiveTool(null);
                      setLoadedCustomTool(null);
                    }}
                  >
                    <ArrowLeft size={14} weight="bold" />
                    <span>Back</span>
                  </button>

                  <h1 className="cf-panel-title">
                    {renderConverterToolIcon(activeTool.iconName, 20)}
                    <span>{activeTool.shortName}</span>
                  </h1>
                </div>

                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => setBrowseOpen(true)}
                >
                  <SquaresFour size={14} weight="bold" />
                  <span>View All</span>
                </button>
              </div>

              {deckNotice && (
                <div className="cf-banner mb-4">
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

              {activeTool.kind === 'transform' ? (
                <TransformToolRunner
                  tool={activeTool}
                  initialInput={toolInitialInput}
                  initialOptions={toolInitialOptions}
                  autoRunToken={toolAutoRunToken}
                  onResultReady={(summary) => setAgentStatus(summary)}
                />
              ) : customToolLoading ? (
                <div className="cf-banner">
                  <span>Loading {activeTool.shortName}...</span>
                </div>
              ) : LoadedCustomTool ? (
                <LoadedCustomTool
                  initialInput={toolInitialInput}
                  initialOptions={toolInitialOptions}
                  initialFiles={toolInitialFiles}
                  initialPdfAction={toolPdfAction}
                  initialZipAction={toolZipAction}
                  onResultReady={(summary) => setAgentStatus(summary)}
                  onClose={() => setActiveTool(null)}
                />
              ) : (
                <div className="cf-banner cf-banner--error">
                  <span>Unable to load {activeTool.shortName}.</span>
                </div>
              )}
            </div>
          </main>
        ) : queue.length > 0 ? (
          /* STATE 3: FULL-WIDTH ACTIVE FILE WORKSPACE */
          <main
            className={`nlc-workspace ${dragOver ? 'ring-2 ring-inset ring-[#111111] bg-[#F9FAFB]' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              ingestDroppedFiles(Array.from(e.dataTransfer.files));
            }}
          >
            {/* Compact Top Queue Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="cf-spec-tag">{activeCategory.replace('_', ' ')}</span>
                <span className="truncate text-sm font-semibold text-[#111111]">
                  {queue.length === 1 ? queue[0].name : `${queue.length} files`}
                </span>
                <span className="font-mono text-xs text-[#6B7280] tabular-nums">
                  {formatBytesCompact(queue.reduce((acc, q) => acc + q.sizeBytes, 0))}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Plus size={14} weight="bold" />
                  <span>Add</span>
                </button>

                {allQueueImages && (
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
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
                    <span>Pack as PDF</span>
                  </button>
                )}

                {matchingQueueTool && (
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
                    onClick={() => {
                      const firstFile = queue[0]?.file;
                      if (!firstFile) return;
                      void firstFile.text().then((text) =>
                        openTool(matchingQueueTool, { input: text, autoRun: true })
                      );
                    }}
                  >
                    {renderConverterToolIcon(matchingQueueTool.iconName, 14)}
                    <span>{matchingQueueTool.shortName}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="cf-keycap cf-keycap--sm"
                  disabled={isConverting}
                  onClick={() => {
                    setQueue([]);
                    setShowAdvancedControls(false);
                  }}
                >
                  <Trash size={14} weight="bold" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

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

            {/* Format Selection: Quick Attached-Tile Bar or Full Advanced Format Controls */}
            {showAdvancedControls ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="cf-mono-label">All Target Formats & Parameters</span>
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
                    onClick={() => setShowAdvancedControls(false)}
                  >
                    <SlidersHorizontal size={14} weight="bold" />
                    <span>Compact</span>
                    <CaretUp size={13} />
                  </button>
                </div>

                <ConverterFormatControls
                  activeCategory={activeCategory}
                  categoryCounts={{
                    video: queue.filter((q) => q.category === 'video').length,
                    audio: queue.filter((q) => q.category === 'audio').length,
                    image: queue.filter((q) => q.category === 'image').length,
                    subtitle_data: queue.filter((q) => q.category === 'subtitle_data').length,
                  }}
                  onSelectCategory={(cat) => setSelectedCategoryOverride(cat)}
                  processingMode={processingMode}
                  onChangeProcessingMode={() => undefined}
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
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="cf-mono-label">Target Format</span>
                  <button
                    type="button"
                    className="cf-keycap cf-keycap--sm"
                    onClick={() => setShowAdvancedControls(true)}
                  >
                    <SlidersHorizontal size={14} weight="bold" />
                    <span>Advanced</span>
                    <CaretDown size={13} />
                  </button>
                </div>

                {activeCategory === 'image' && (
                  <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-6">
                    {QUICK_IMAGE_TARGETS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setImageOptions((prev) => ({ ...prev, target: fmt.id }))}
                        className={`nlc-tile !gap-1 !p-3 ${imageOptions.target === fmt.id ? 'is-selected' : ''}`}
                      >
                        <span className="font-mono text-xs font-semibold">{fmt.code}</span>
                        <span className="nlc-tile-sub">{fmt.hint}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeCategory === 'audio' && (
                  <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-6">
                    {QUICK_AUDIO_TARGETS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setAudioOptions((prev) => ({ ...prev, target: fmt.id }))}
                        className={`nlc-tile !gap-1 !p-3 ${audioOptions.target === fmt.id ? 'is-selected' : ''}`}
                      >
                        <span className="font-mono text-xs font-semibold">{fmt.code}</span>
                        <span className="nlc-tile-sub">{fmt.hint}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeCategory === 'video' && (
                  <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-6">
                    {QUICK_VIDEO_TARGETS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setVideoOptions((prev) => ({ ...prev, target: fmt.id }))}
                        className={`nlc-tile !gap-1 !p-3 ${videoOptions.target === fmt.id ? 'is-selected' : ''}`}
                      >
                        <span className="font-mono text-xs font-semibold">{fmt.code}</span>
                        <span className="nlc-tile-sub">{fmt.hint}</span>
                      </button>
                    ))}
                  </div>
                )}

                {activeCategory === 'subtitle_data' && (
                  <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-8">
                    {QUICK_DATA_TARGETS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setSubtitleDataOptions((prev) => ({ ...prev, target: fmt.id }))}
                        className={`nlc-tile !gap-1 !p-3 ${subtitleDataOptions.target === fmt.id ? 'is-selected' : ''}`}
                      >
                        <span className="font-mono text-xs font-semibold">{fmt.code}</span>
                        <span className="nlc-tile-sub">{fmt.hint}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Progress Bar */}
            {(isConverting || completedCount > 0) && (
              <SegmentedLedMeter
                percent={averageProgress}
                label={isConverting ? 'Converting' : 'Complete'}
              />
            )}

            {/* File Queue Items */}
            <div className="cf-queue-list">
              {queue.map((item) => (
                <div key={item.id} className="cf-queue-item">
                  <div className="cf-queue-meta">
                    <span className="cf-spec-tag">{item.ext.toUpperCase() || 'FILE'}</span>
                    <div className="min-w-0">
                      <div className="cf-queue-name">{item.name}</div>
                      <div className="cf-queue-sub">
                        {formatBytesCompact(item.sizeBytes)}
                        {item.outputSizeBytes
                          ? ` -> ${formatBytesCompact(item.outputSizeBytes)} (.${item.outputExt})`
                          : ''}
                        {item.stageDetail ? ` · ${item.stageDetail}` : ''}
                      </div>
                      {item.errorMessage && (
                        <div className="mt-0.5 text-xs text-[#B91C1C]">{item.errorMessage}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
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
                        <span>Save</span>
                      </button>
                    )}

                    {item.status === 'done' && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#166534]">
                        <Check size={12} weight="bold" />
                        Done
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

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isConverting ? (
                <button
                  type="button"
                  className="cf-keycap cf-keycap--orange"
                  onClick={handleAbortConversion}
                >
                  <Stop size={15} weight="fill" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="cf-keycap cf-keycap--orange"
                  onClick={() => void runQueueConversion()}
                >
                  <Play size={15} weight="fill" />
                  <span>Convert</span>
                </button>
              )}

              {completedCount > 0 && (
                <button
                  type="button"
                  className="cf-keycap"
                  onClick={() => void handleDownloadAll()}
                >
                  <DownloadSimple size={15} weight="bold" />
                  <span>
                    {completedCount > 1 ? `Download All (${completedCount})` : 'Download'}
                  </span>
                </button>
              )}
            </div>
          </main>
        ) : (
          /* STATE 0: FULL-SCREEN PURE WHITE ZEN RECEPTION SCREEN */
          <>
            <main
              className={`nlc-dropzone ${dragOver ? 'is-dragover' : ''}`}
              role={isMobileTouch ? undefined : 'button'}
              tabIndex={isMobileTouch ? undefined : 0}
              aria-label={isMobileTouch ? undefined : 'Drop any file here or click to upload'}
              onClick={isMobileTouch ? undefined : () => fileInputRef.current?.click()}
              onKeyDown={
                isMobileTouch
                  ? undefined
                  : (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }
              }
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                ingestDroppedFiles(Array.from(e.dataTransfer.files));
              }}
            >
              <div className="nlc-typewriter-wrap">
                <h1 className="nlc-typewriter-headline" dir={headlineState.dir}>
                  <span>{headlineState.text}</span>
                  {!headlineState.reducedMotion && (
                    <span className="nlc-caret" aria-hidden="true" />
                  )}
                </h1>
              </div>

              <p className="nlc-dropzone-sub">
                {isMobileTouch
                  ? 'Choose any file from your device and convert it to any format.'
                  : 'Drop any file and convert it to any format.'}
              </p>

              {isMobileTouch && (
                <button
                  type="button"
                  className="nlc-mobile-upload-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  <UploadSimple size={18} weight="bold" />
                  <span>Upload File</span>
                </button>
              )}

              {smartPasteMatch && (
                <div
                  className="mt-5 inline-flex max-w-[calc(100vw-28px)] flex-wrap sm:flex-nowrap items-center gap-2 rounded-full border border-[#111111] bg-white py-1 pl-3 pr-1.5 text-xs text-[#111111]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Sparkle size={13} weight="fill" />
                  <button
                    type="button"
                    className="min-h-[44px] sm:min-h-0 font-medium hover:underline"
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
                    Open pasted content in {smartPasteMatch.match.toolName}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSmartPasteMatch(null)}
                    aria-label="Dismiss pasted content suggestion"
                    className="inline-flex h-11 w-11 -mr-1.5 sm:mr-0 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F5F5F4] hover:text-[#111111]"
                  >
                    <X size={12} weight="bold" />
                  </button>
                </div>
              )}
            </main>

            {/* Bottom 3-Layer Stack */}
            <div className="nlc-bottom-stack">
              <div className="nlc-viewall-wrap">
                <button
                  type="button"
                  className="nlc-viewall-btn"
                  onClick={() => setBrowseOpen(true)}
                >
                  <SquaresFour size={16} weight="duotone" />
                  <span>View All</span>
                </button>
              </div>

              <div className="nlc-marquee-shell" aria-label="Supported formats and tools">
                <div className="nlc-marquee-track">
                  {[0, 1].map((dup) => (
                    <div
                      key={dup}
                      className="nlc-marquee-group"
                      aria-hidden={dup === 1 ? true : undefined}
                    >
                      {MARQUEE_ITEMS.map((item) => (
                        <button
                          key={`${dup}-${item.code}`}
                          type="button"
                          tabIndex={dup === 1 ? -1 : 0}
                          className="nlc-marquee-item"
                          onClick={() => handleMarqueeClick(item)}
                        >
                          {item.renderIcon()}
                          <span>{item.code}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        <footer className="nlc-privacy-footer">
          100% local in your browser — no files or data are ever uploaded anywhere.
        </footer>
      </div>
    </div>
  );
}

export default ConverterPage;
