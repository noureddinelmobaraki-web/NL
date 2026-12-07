/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ConverterPage — NL Universal Converter Studio (`/converter`).
 * Hybrid In-Browser (WORKERFS FFmpeg.wasm, Web Audio, Canvas, pure-TS Subtitle/Data/Doc)
 * + Stealth Cloud Converter Engine + Admin-Only Smart Pre-Warm Standby Pill.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Coins,
  Cpu,
  Download,
  FileUp,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Square,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { AdminCloudPrewarmPill } from '../../components/AdminCloudPrewarmPill';
import { isAdmin } from '../../config/admin';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { buildZipBlob, type ZipEntryInput } from '../sub/zipBuilder';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { useDualPreUpload } from '../universalVault/useDualPreUpload';
import { convertAudioFile } from './audioConverter';
import { ConverterAiBar } from './components/ConverterAiBar';
import { ConverterFormatControls } from './components/ConverterFormatControls';
import { LiveCurrencyConverterPanel } from './components/LiveCurrencyConverterPanel';
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_IMAGE_OPTIONS,
  DEFAULT_SUBTITLE_DATA_OPTIONS,
  DEFAULT_VIDEO_OPTIONS,
  detectFileCategory,
  formatBytesCompact,
  formatDurationClock,
  formatSavingsPercent,
  getCategoryLabelAr,
  getFileExtension,
  isOfficeExtension,
  isSubtitleExtension,
  stripFileExtension,
  suggestDefaultSubtitleDataTarget,
  type AudioConversionOptions,
  type ConvertAiPlan,
  type ConverterCategory,
  type ConverterEngineMode,
  type ConverterProcessingMode,
  type ConverterProgressStage,
  type ConverterQueueItem,
  type ConverterStageUpdate,
  type ImageConversionOptions,
  type SubtitleDataConversionOptions,
  type VideoConversionOptions,
} from './converter.types';
import { requestAiConversionPlan } from './converterAiClient';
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
import { convertImageFile, mergeImagesToSinglePdf } from './imageConverter';
import { convertSubtitleOrDataFile } from './subtitleDataConverter';

export interface ConverterPageProps {
  onClose: () => void;
}

const MAX_ZIP_EXTRACT_FILES = 60;
const ZIP_OUTPUT_WARN_BYTES = 500 * 1024 * 1024;

function getStageLabelAr(stage?: ConverterProgressStage): string {
  switch (stage) {
    case 'checking':
      return 'فحص الملف';
    case 'loading_engine':
      return 'تحميل المحرك';
    case 'mounting':
      return 'ربط مباشر';
    case 'reading':
      return 'قراءة الملف';
    case 'packaging':
      return 'تغليف الناتج';
    case 'uploading':
      return 'رفع للسحابة';
    case 'cloud_queued':
      return 'بانتظار المعالج السحابي';
    case 'cloud_processing':
      return 'معالجة سحابية';
    case 'downloading':
      return 'تنزيل الناتج';
    case 'done':
      return 'اكتمل التحويل';
    case 'converting':
    default:
      return 'جاري التحويل';
  }
}

function getEngineModeBadgeAr(mode?: ConverterEngineMode): string | null {
  switch (mode) {
    case 'workerfs':
      return 'WORKERFS مباشر';
    case 'memfs':
      return 'ذاكرة معزولة';
    case 'webaudio':
      return 'محرك صوت فوري';
    case 'canvas':
      return 'محرك صور فوري';
    case 'text':
      return 'معالج فوري';
    case 'cloud':
      return 'معالجة سحابية';
    case 'remux':
      return 'نسخ مباشر';
    default:
      return null;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function probeMediaMetadata(
  file: File,
  category: ConverterCategory,
): Promise<Pick<ConverterQueueItem, 'width' | 'height' | 'durationSec'>> {
  if (category === 'image' && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      const res = { width: bmp.width, height: bmp.height };
      bmp.close();
      return res;
    } catch {
      return {};
    }
  }
  if (category === 'video' || category === 'audio') {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const el = document.createElement(category === 'video' ? 'video' : 'audio');
      el.preload = 'metadata';
      const cleanup = () => {
        el.removeAttribute('src');
        el.load();
        URL.revokeObjectURL(url);
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve({});
      }, 2800);
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const durationSec = Number.isFinite(el.duration)
          ? Number(el.duration.toFixed(1))
          : undefined;
        const width =
          el instanceof HTMLVideoElement && el.videoWidth > 0 ? el.videoWidth : undefined;
        const height =
          el instanceof HTMLVideoElement && el.videoHeight > 0 ? el.videoHeight : undefined;
        cleanup();
        resolve({ durationSec, width, height });
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        cleanup();
        resolve({});
      };
      el.src = url;
    });
  }
  return {};
}

async function expandDroppedZipFiles(incoming: File[]): Promise<File[]> {
  const expanded: File[] = [];
  for (const file of incoming) {
    if (getFileExtension(file.name) === 'zip') {
      try {
        const JSZipMod = await import('jszip');
        const JSZipCtor = JSZipMod.default || JSZipMod;
        const zip = await JSZipCtor.loadAsync(file);
        let count = 0;
        for (const [entryName, entry] of Object.entries(zip.files)) {
          if (entry.dir) continue;
          if (entryName.startsWith('__MACOSX/') || entryName.split('/').pop()?.startsWith('.')) {
            continue;
          }
          if (count >= MAX_ZIP_EXTRACT_FILES) break;
          const bytes = await entry.async('uint8array');
          const cleanName = entryName.split('/').pop() || `extracted_${count + 1}.bin`;
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          expanded.push(new File([copy], cleanName, { type: 'application/octet-stream' }));
          count++;
        }
      } catch {
        // Keep original file if archive cannot be read
        expanded.push(file);
      }
    } else {
      expanded.push(file);
    }
  }
  return expanded;
}

export function ConverterPage({ onClose }: ConverterPageProps) {
  const auth = useAuthOptional();
  const isAdminUser = isAdmin(auth?.user?.email);
  const { preUploadSilently } = useDualPreUpload('converter');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [converterMode, setConverterMode] = useState<'files' | 'currency'>('files');

  const [queue, setQueue] = useState<ConverterQueueItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<ConverterCategory>('video');
  const [processingMode, setProcessingMode] = useState<ConverterProcessingMode>('local');
  const [videoOptions, setVideoOptions] = useState<VideoConversionOptions>(DEFAULT_VIDEO_OPTIONS);
  const [audioOptions, setAudioOptions] = useState<AudioConversionOptions>(DEFAULT_AUDIO_OPTIONS);
  const [imageOptions, setImageOptions] = useState<ImageConversionOptions>(DEFAULT_IMAGE_OPTIONS);
  const [subtitleDataOptions, setSubtitleDataOptions] = useState<SubtitleDataConversionOptions>(
    DEFAULT_SUBTITLE_DATA_OPTIONS,
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [activeAiPlan, setActiveAiPlan] = useState<ConvertAiPlan | null>(null);
  const [mergedPdfOutput, setMergedPdfOutput] = useState<{
    blob: Blob;
    filename: string;
    originalBytes: number;
  } | null>(null);
  const [isBuildingZip, setIsBuildingZip] = useState(false);
  const [elapsedNowMs, setElapsedNowMs] = useState(() => Date.now());
  const [preflight, setPreflight] = useState<PreflightReport | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [batchStartedAtMs, setBatchStartedAtMs] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortAiRef = useRef<AbortController | null>(null);
  const cancelRequestedRef = useRef(false);
  const activeCloudAbortRef = useRef<AbortController | null>(null);
  const activeCloudJobIdRef = useRef<string | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    if (!isConverting) return;
    setElapsedNowMs(Date.now());
    const id = window.setInterval(() => setElapsedNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isConverting]);

  useEffect(() => {
    syncCleanUrl({ page: 'converter' }, 'replace');
    try {
      introAudioController.fadeOut(400);
      audioManager.stop('bg');
      audioManager.suppressBg('converter_mode');
    } catch {
      /* ignore */
    }
    return () => {
      abortAiRef.current?.abort();
      activeCloudAbortRef.current?.abort();
      void wakeLockRef.current?.release();
      try {
        audioManager.releaseBg('converter_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Re-run proactive preflight diagnostics whenever queue or primary options change
  useEffect(() => {
    if (queue.length === 0) {
      setPreflight(null);
      return;
    }
    let cancelled = false;
    void buildPreflightAdvisories(queue, activeCategory, videoOptions, audioOptions).then(
      (report) => {
        if (!cancelled) setPreflight(report);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [queue, activeCategory, videoOptions, audioOptions]);

  const addFilesToQueue = useCallback(
    async (incomingFiles: FileList | File[]) => {
      const rawArr = Array.from(incomingFiles);
      if (rawArr.length === 0) return;

      const fileArr = await expandDroppedZipFiles(rawArr);
      if (fileArr.length === 0) return;

      const newItems: ConverterQueueItem[] = fileArr.map((file) => {
        const category = detectFileCategory(file);
        const ext = getFileExtension(file.name);
        return {
          id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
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

      const firstCat = newItems[0].category;
      setActiveCategory(firstCat);
      if (firstCat === 'subtitle_data') {
        setSubtitleDataOptions((prev) => ({
          ...prev,
          target: suggestDefaultSubtitleDataTarget(newItems[0].ext),
        }));
      }
      if (newItems.some((it) => isOfficeExtension(it.ext))) {
        setProcessingMode('cloud');
      }
      setMergedPdfOutput(null);
      setQueue((prev) => [...prev, ...newItems]);

      void Promise.all(
        newItems.map(async (item) => {
          void preUploadSilently(item.file, `Converter (${item.category})`);
          const meta = await probeMediaMetadata(item.file, item.category);
          if (meta.width || meta.height || meta.durationSec) {
            setQueue((curr) =>
              curr.map((q) => (q.id === item.id ? { ...q, ...meta } : q)),
            );
          }
        }),
      );
    },
    [preUploadSilently],
  );

  const categoryCounts = useMemo<Record<ConverterCategory, number>>(() => {
    const counts: Record<ConverterCategory, number> = {
      video: 0,
      audio: 0,
      image: 0,
      subtitle_data: 0,
    };
    for (const item of queue) counts[item.category]++;
    return counts;
  }, [queue]);

  const hasSubtitleFiles = useMemo(
    () => queue.some((item) => item.category === 'subtitle_data' && isSubtitleExtension(item.ext)),
    [queue],
  );

  const completedItems = useMemo(
    () => queue.filter((item) => item.status === 'done' && item.outputBlob && item.outputFilename),
    [queue],
  );

  const totalCompletedOutputBytes = useMemo(
    () => completedItems.reduce((sum, it) => sum + (it.outputSizeBytes || 0), 0),
    [completedItems],
  );

  const batchSummary = useMemo(() => {
    const activeItems = queue.filter((i) => i.category === activeCategory);
    const total = activeItems.length;
    const done = activeItems.filter((i) => i.status === 'done').length;
    const processing = activeItems.find((i) => i.status === 'processing');
    const overallPct =
      total === 0
        ? 0
        : Math.round(
            activeItems.reduce(
              (sum, it) => sum + (it.status === 'done' ? 100 : it.status === 'processing' ? it.progress : 0),
              0,
            ) / total,
          );
    const currentEta = processing?.telemetry?.etaSec ?? null;
    const remainingFilesAfterCurrent = Math.max(0, total - done - (processing ? 1 : 0));
    const estTotalEta =
      currentEta !== null
        ? currentEta + remainingFilesAfterCurrent * Math.max(10, currentEta)
        : null;
    return { total, done, overallPct, estTotalEta };
  }, [queue, activeCategory]);

  const updateItem = useCallback(
    (id: string, patch: Partial<ConverterQueueItem>) => {
      setQueue((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    },
    [],
  );

  const applyStageUpdate = useCallback(
    (id: string, update: ConverterStageUpdate) => {
      setQueue((prev) =>
        prev.map((it) =>
          it.id === id
            ? {
                ...it,
                progress: update.percent,
                stage: update.stage,
                stageDetail: update.detail ?? it.stageDetail,
                telemetry: update.telemetry
                  ? {
                      percent: update.percent,
                      elapsedSec: update.telemetry.elapsedSec ?? it.telemetry?.elapsedSec ?? 0,
                      etaSec: update.telemetry.etaSec ?? it.telemetry?.etaSec ?? null,
                      processedSec:
                        update.telemetry.processedSec ?? it.telemetry?.processedSec ?? null,
                      totalDurationSec:
                        update.telemetry.totalDurationSec ?? it.telemetry?.totalDurationSec ?? null,
                      speedX: update.telemetry.speedX ?? it.telemetry?.speedX ?? null,
                      fps: update.telemetry.fps ?? it.telemetry?.fps ?? null,
                      frame: update.telemetry.frame ?? it.telemetry?.frame ?? null,
                      totalFrames:
                        update.telemetry.totalFrames ?? it.telemetry?.totalFrames ?? null,
                      outputSizeEstimateBytes:
                        update.telemetry.outputSizeEstimateBytes ??
                        it.telemetry?.outputSizeEstimateBytes ??
                        null,
                      attemptIndex:
                        update.telemetry.attemptIndex ?? it.telemetry?.attemptIndex,
                      totalAttempts:
                        update.telemetry.totalAttempts ?? it.telemetry?.totalAttempts,
                      engineMode: update.telemetry.engineMode ?? it.telemetry?.engineMode,
                    }
                  : it.telemetry,
              }
            : it,
        ),
      );
    },
    [],
  );

  const runCloudConversionForItem = useCallback(
    async (
      item: ConverterQueueItem,
      overrideVideoOpts?: VideoConversionOptions,
    ): Promise<{ blob: Blob; filename: string; ext: string; notice?: string }> => {
      const jobId = createConverterCloudJobId();
      const controller = new AbortController();
      activeCloudAbortRef.current = controller;
      activeCloudJobIdRef.current = jobId;
      const startedAt = Date.now();

      updateItem(item.id, {
        cloudJobId: jobId,
        processingMode: 'cloud',
        stage: 'uploading',
        stageDetail: 'جاري رفع الملف إلى المحرك السحابي...',
        progress: 10,
      });

      const uploaded = await uploadConverterCloudAsset(jobId, item.file, controller.signal);

      let targetExt = 'mp4';
      let ffmpegArgs: string[] | undefined;
      let modeKind = item.category;

      if (item.category === 'video') {
        const vOpts = overrideVideoOpts || videoOptions;
        targetExt = getOutputExtForVideoTarget(vOpts.target);
        if (!vOpts.target.startsWith('frames_')) {
          ffmpegArgs = buildVideoFfmpegArgs(vOpts).args;
        }
      } else if (item.category === 'audio') {
        targetExt = getOutputExtForAudioTarget(audioOptions.target);
        ffmpegArgs = buildAudioFfmpegArgs(audioOptions, item.durationSec).args;
      } else if (item.category === 'image') {
        targetExt = imageOptions.target;
      } else {
        targetExt = subtitleDataOptions.target;
        if (isOfficeExtension(item.ext)) {
          modeKind = 'subtitle_data';
        }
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
        percent: 22,
        detail:
          dispatchRes.handoff === 'warm'
            ? 'تم التسليم الفوري للمعالج الجاهز...'
            : 'في قائمة انتظار المحرك السحابي...',
        telemetry: {
          percent: 22,
          elapsedSec: (Date.now() - startedAt) / 1000,
          etaSec: null,
          processedSec: null,
          totalDurationSec: item.durationSec ?? null,
          speedX: null,
          fps: null,
          engineMode: 'cloud',
        },
      });

      // Poll status until terminal state
      const maxWaitMs = 20 * 60 * 1000;
      while (Date.now() - startedAt < maxWaitMs) {
        if (cancelRequestedRef.current || controller.signal.aborted) {
          throw new Error('تم إلغاء التحويل السحابي.');
        }
        await new Promise((r) => setTimeout(r, 2500));
        if (cancelRequestedRef.current || controller.signal.aborted) {
          throw new Error('تم إلغاء التحويل السحابي.');
        }

        let st;
        try {
          st = await fetchConverterCloudStatus(jobId, controller.signal);
        } catch {
          continue;
        }

        if (st.state === 'cancelled') {
          throw new Error('تم إلغاء التحويل السحابي.');
        }
        if (st.state === 'failed') {
          throw new Error(st.error || 'فشلت المعالجة السحابية لهذا الملف.');
        }

        const mappedPct = Math.max(24, Math.min(95, Math.round(st.progress)));
        applyStageUpdate(item.id, {
          stage: st.state === 'queued' ? 'cloud_queued' : 'cloud_processing',
          percent: mappedPct,
          detail: st.stage || 'جاري التحويل السحابي عالي السرعة...',
          telemetry: {
            percent: mappedPct,
            elapsedSec: (Date.now() - startedAt) / 1000,
            etaSec:
              mappedPct > 28 && mappedPct < 95
                ? Math.max(
                    2,
                    Math.round(
                      (((Date.now() - startedAt) / 1000) / ((mappedPct - 20) / 75)) *
                        (1 - (mappedPct - 20) / 75),
                    ),
                  )
                : null,
            processedSec: null,
            totalDurationSec: item.durationSec ?? null,
            speedX: st.speedX ?? null,
            fps: st.fps ?? null,
            frame: st.frame ?? null,
            totalFrames: st.totalFrames ?? null,
            engineMode: 'cloud',
          },
        });

        if (st.state === 'completed') {
          applyStageUpdate(item.id, {
            stage: 'downloading',
            percent: 97,
            detail: 'جاري تنزيل الملف الناتج...',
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
            notice:
              dispatchRes.handoff === 'warm'
                ? 'تم التحويل السحابي الفوري عبر المعالج الجاهز مسبقاً.'
                : 'تم التحويل بنجاح عبر المحرك السحابي.',
          };
        }
      }

      throw new Error('انتهت مهلة انتظار المعالجة السحابية.');
    },
    [audioOptions, imageOptions, subtitleDataOptions, videoOptions, updateItem, applyStageUpdate],
  );

  const processSingleItem = useCallback(
    async (
      item: ConverterQueueItem,
      opts?: {
        forceCloud?: boolean;
        safeRetry?: boolean;
        aiPlan?: ConvertAiPlan | null;
      },
    ) => {
      const useCloud = opts?.forceCloud ?? processingMode === 'cloud';
      const startedAtMs = Date.now();
      updateItem(item.id, {
        status: 'processing',
        progress: 4,
        stage: 'checking',
        stageDetail: 'جاري فحص الملف وتحضير خطة التحويل...',
        startedAtMs,
        processingMode: useCloud ? 'cloud' : 'local',
        errorMessage: undefined,
        errorHint: undefined,
        rawErrorDetail: undefined,
        noticeMessage: undefined,
        canSafeRetry: false,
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
              item.durationSec,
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
              (u) => applyStageUpdate(item.id, u),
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
              },
            );
            outBlob = dataRes.blob;
            outExt = dataRes.ext;
            outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          } else {
            throw new Error('خطة التحويل الذكية غير مكتملة.');
          }
        } else if (useCloud || isOfficeExtension(item.ext)) {
          const safeVideoOpts: VideoConversionOptions | undefined = opts?.safeRetry
            ? {
                ...videoOptions,
                reencodeMode: 'force_reencode',
                resolution: '720p',
                quality: 'balanced',
                fps: 30,
              }
            : undefined;
          const cloudRes = await runCloudConversionForItem(item, safeVideoOpts);
          outBlob = cloudRes.blob;
          outFilename = cloudRes.filename;
          outExt = cloudRes.ext;
          noticeMessage = cloudRes.notice;
        } else if (item.category === 'video') {
          const effectiveVideoOpts: VideoConversionOptions = opts?.safeRetry
            ? {
                ...videoOptions,
                reencodeMode: 'force_reencode',
                resolution:
                  videoOptions.resolution === 'original' ||
                  videoOptions.resolution === '2160p' ||
                  videoOptions.resolution === '1440p' ||
                  videoOptions.resolution === '1080p'
                    ? '720p'
                    : videoOptions.resolution,
                quality: 'compact',
                fps: videoOptions.fps === 'original' ? 30 : videoOptions.fps,
                target: videoOptions.target === 'webm_vp9' ? 'webm' : videoOptions.target,
              }
            : videoOptions;

          if (
            effectiveVideoOpts.target === 'frames_png' ||
            effectiveVideoOpts.target === 'frames_jpg' ||
            effectiveVideoOpts.target === 'frames_webp'
          ) {
            const fmt =
              effectiveVideoOpts.target === 'frames_png'
                ? 'png'
                : effectiveVideoOpts.target === 'frames_webp'
                  ? 'webp'
                  : 'jpg';
            const frameRes = await extractVideoFramesZip(
              item.file,
              fmt,
              effectiveVideoOpts.frameMode,
              effectiveVideoOpts.customFrameFps,
              effectiveVideoOpts.trimStartSec,
              effectiveVideoOpts.trimEndSec,
              (u) => applyStageUpdate(item.id, u),
            );
            outBlob = frameRes.blob;
            outFilename = frameRes.filename;
            outExt = 'zip';
            noticeMessage = frameRes.notice || `تم استخراج ${frameRes.frameCount} إطاراً.`;
          } else {
            const vRes = await convertVideoFile(
              item.file,
              effectiveVideoOpts,
              (u) => applyStageUpdate(item.id, u),
              item.durationSec,
            );
            outBlob = vRes.blob;
            outFilename = vRes.filename;
            outExt = getFileExtension(vRes.filename) || getOutputExtForVideoTarget(effectiveVideoOpts.target);
            noticeMessage = vRes.notice;
          }
        } else if (item.category === 'audio') {
          const effectiveAudioOpts: AudioConversionOptions = opts?.safeRetry
            ? {
                ...audioOptions,
                sampleRate: audioOptions.target === 'opus' || audioOptions.target === 'webm_audio' ? 48000 : 44100,
                channels: 'stereo',
              }
            : audioOptions;
          const aRes = await convertAudioFile(
            item.file,
            effectiveAudioOpts,
            (pct) => updateItem(item.id, { progress: pct }),
            (u) => applyStageUpdate(item.id, u),
            item.durationSec,
          );
          outBlob = aRes.blob;
          outExt = aRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          noticeMessage = aRes.noticeMessage;
        } else if (item.category === 'image') {
          applyStageUpdate(item.id, {
            stage: 'converting',
            percent: 45,
            detail: 'جاري تحويل ومعالجة الصورة...',
            telemetry: {
              percent: 45,
              elapsedSec: 0,
              etaSec: 1,
              processedSec: null,
              totalDurationSec: null,
              speedX: null,
              fps: null,
              engineMode: 'canvas',
            },
          });
          const iRes = await convertImageFile(item.file, imageOptions, (u) =>
            applyStageUpdate(item.id, u),
          );
          outBlob = iRes.blob;
          outExt = iRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
          noticeMessage = iRes.fallbackNotice;
        } else {
          applyStageUpdate(item.id, {
            stage: 'converting',
            percent: 55,
            detail: 'جاري تحويل النص / البيانات...',
            telemetry: {
              percent: 55,
              elapsedSec: 0,
              etaSec: 1,
              processedSec: null,
              totalDurationSec: null,
              speedX: null,
              fps: null,
              engineMode: 'text',
            },
          });
          const dRes = await convertSubtitleOrDataFile(item.file, subtitleDataOptions.target, {
            timeShiftMs: subtitleDataOptions.timeShiftMs,
            prettyPrint: subtitleDataOptions.prettyPrint,
            fpsConvert: subtitleDataOptions.fpsConvert,
            stripTags: subtitleDataOptions.stripTags,
            includeBom: subtitleDataOptions.includeBom,
          });
          outBlob = dRes.blob;
          outExt = dRes.ext;
          outFilename = `${stripFileExtension(item.name)}.${outExt}`;
        }

        updateItem(item.id, {
          status: 'done',
          progress: 100,
          stage: 'done',
          stageDetail: 'اكتمل التحويل بنجاح',
          outputBlob: outBlob,
          outputFilename: outFilename,
          outputSizeBytes: outBlob.size,
          outputExt: outExt,
          noticeMessage,
          errorMessage: undefined,
          errorHint: undefined,
          rawErrorDetail: undefined,
        });

        // Non-blocking vault history record
        void recordUniversalVaultItem({
          user: auth?.user,
          category: 'tools',
          tool: 'converter',
          title: outFilename,
          file: outBlob,
          fileName: outFilename,
          mimeType: outBlob.type || 'application/octet-stream',
          payload: {
            sourceName: item.name,
            sourceExt: item.ext,
            targetExt: outExt,
            mode: useCloud ? 'cloud' : 'local',
          },
        }).catch(() => undefined);
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err || 'خطأ غير معروف');
        if (
          cancelRequestedRef.current ||
          (/تم إلغاء|user aborted|operation was aborted/i.test(rawMsg) && !/oom|memory/i.test(rawMsg))
        ) {
          updateItem(item.id, {
            status: 'cancelled',
            stageDetail: 'تم الإلغاء',
            errorMessage: 'تم إلغاء التحويل بناءً على طلبك.',
            errorHint: undefined,
            rawErrorDetail: undefined,
            canSafeRetry: false,
          });
          return;
        }
        const translated = translateConverterErrorAr(err);
        updateItem(item.id, {
          status: 'error',
          errorMessage: translated.titleAr,
          errorHint: translated.hintAr,
          rawErrorDetail: rawMsg,
          canSafeRetry: translated.canSafeRetry,
        });
      }
    },
    [
      processingMode,
      videoOptions,
      audioOptions,
      imageOptions,
      subtitleDataOptions,
      auth?.user,
      updateItem,
      applyStageUpdate,
      runCloudConversionForItem,
    ],
  );

  const handleStartBatchConvert = useCallback(async () => {
    const targets = queue.filter((i) => i.category === activeCategory);
    if (targets.length === 0 || isConverting) return;

    cancelRequestedRef.current = false;
    setIsConverting(true);
    setBatchStartedAtMs(Date.now());
    setMergedPdfOutput(null);

    const wl = await requestScreenWakeLock();
    wakeLockRef.current = wl;
    setWakeLockActive(wl.active);

    try {
      // Special merged PDF flow for multiple images
      if (
        activeCategory === 'image' &&
        imageOptions.target === 'pdf' &&
        imageOptions.mergeImagesIntoSinglePdf &&
        targets.length > 1 &&
        processingMode === 'local'
      ) {
        for (const it of targets) {
          updateItem(it.id, {
            status: 'processing',
            progress: 40,
            stage: 'converting',
            stageDetail: 'جاري دمج الصور في ملف PDF واحد...',
            startedAtMs: Date.now(),
          });
        }
        const pdfBlob = await mergeImagesToSinglePdf(
          targets.map((t) => t.file),
          imageOptions,
        );
        const totalOrig = targets.reduce((s, t) => s + t.sizeBytes, 0);
        const mergedName = `NL_Merged_${targets.length}_Images.pdf`;
        setMergedPdfOutput({ blob: pdfBlob, filename: mergedName, originalBytes: totalOrig });
        for (const it of targets) {
          updateItem(it.id, {
            status: 'done',
            progress: 100,
            stage: 'done',
            stageDetail: 'تم الدمج في ملف PDF',
            outputBlob: pdfBlob,
            outputFilename: mergedName,
            outputSizeBytes: pdfBlob.size,
            outputExt: 'pdf',
          });
        }
        return;
      }

      for (const item of targets) {
        if (cancelRequestedRef.current) break;
        await processSingleItem(item);
      }
    } finally {
      await wakeLockRef.current?.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
      setIsConverting(false);
      activeCloudJobIdRef.current = null;
      activeCloudAbortRef.current = null;
    }
  }, [queue, activeCategory, isConverting, imageOptions, processingMode, processSingleItem, updateItem]);

  const handleCancelAll = useCallback(async () => {
    cancelRequestedRef.current = true;
    activeCloudAbortRef.current?.abort();
    const cloudJobId = activeCloudJobIdRef.current;
    if (cloudJobId) {
      activeCloudJobIdRef.current = null;
      void cancelConverterCloudJob(cloudJobId).catch(() => undefined);
    }
    abortActiveFfmpegRun();
    setQueue((prev) =>
      prev.map((it) =>
        it.status === 'processing'
          ? { ...it, status: 'cancelled', stageDetail: 'تم الإلغاء', errorMessage: 'تم إيقاف التحويل.' }
          : it,
      ),
    );
    setIsConverting(false);
    await wakeLockRef.current?.release();
    wakeLockRef.current = null;
    setWakeLockActive(false);
  }, []);

  const handleRetryItem = useCallback(
    async (item: ConverterQueueItem, safeRetry: boolean, forceCloud = false) => {
      if (isConverting) return;
      cancelRequestedRef.current = false;
      setIsConverting(true);
      const wl = await requestScreenWakeLock();
      wakeLockRef.current = wl;
      setWakeLockActive(wl.active);
      try {
        await processSingleItem(item, { safeRetry, forceCloud });
      } finally {
        await wakeLockRef.current?.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
        setIsConverting(false);
      }
    },
    [isConverting, processSingleItem],
  );

  const handleExecuteAiInstruction = useCallback(
    async (instruction: string) => {
      if (queue.length === 0 || isConverting || isAiBusy) return;
      abortAiRef.current?.abort();
      const ctrl = new AbortController();
      abortAiRef.current = ctrl;
      cancelRequestedRef.current = false;
      setIsAiBusy(true);
      setAiError(null);
      try {
        const plan = await requestAiConversionPlan(instruction, queue, ctrl.signal);
        setActiveAiPlan(plan);
        setIsAiBusy(false);

        setIsConverting(true);
        setBatchStartedAtMs(Date.now());
        const wl = await requestScreenWakeLock();
        wakeLockRef.current = wl;
        setWakeLockActive(wl.active);
        try {
          for (const item of queue) {
            if (cancelRequestedRef.current) break;
            await processSingleItem(item, { aiPlan: plan });
          }
        } finally {
          await wakeLockRef.current?.release();
          wakeLockRef.current = null;
          setWakeLockActive(false);
          setIsConverting(false);
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'تعذر تحليل الأمر الذكي.');
        setIsAiBusy(false);
      }
    },
    [queue, isConverting, isAiBusy, processSingleItem],
  );

  const handleDownloadAllZip = useCallback(async () => {
    if (completedItems.length === 0 || isBuildingZip) return;
    setIsBuildingZip(true);
    try {
      const entries: ZipEntryInput[] = [];
      for (const item of completedItems) {
        if (!item.outputBlob || !item.outputFilename) continue;
        const bytes = new Uint8Array(await item.outputBlob.arrayBuffer());
        entries.push({ filename: item.outputFilename, content: bytes });
      }
      const zipBlob = buildZipBlob(entries);
      triggerBlobDownload(zipBlob, `NL_Converted_${entries.length}_Files.zip`);
    } finally {
      setIsBuildingZip(false);
    }
  }, [completedItems, isBuildingZip]);

  return (
    <StudioGlassShell
      dir="rtl"
      layoutMode="scroll"
      studioTone="converter"
      className="min-h-screen bg-black text-white selection:bg-white/25 selection:text-white"
    >
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white hover:text-black"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>العودة</span>
            </button>
            <div>
              <h1 className="flex items-center gap-2 text-sm font-bold text-white sm:text-base">
                <ArrowLeftRight className="h-4 w-4 text-zinc-300" />
                <span>محوّل الملفات الشامل</span>
              </h1>
              <p className="text-[11px] text-zinc-400">
                فيديو · صوت · صور · ترجمات · بيانات ومستندات — محلي فوري أو سحابي فائق
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Admin-Only Explicit Cloud Pre-Warm Standby Pill */}
            {isAdminUser ? <AdminCloudPrewarmPill isAdminUser={isAdminUser} compact /> : null}

            {wakeLockActive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
                <Sun className="h-3 w-3" />
                <span>الشاشة نشطة</span>
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:text-white"
            >
              <History className="h-3.5 w-3.5" />
              <span>السجل</span>
            </button>
            <AdminArchiveDrawerButton toolScope="converter" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Top Mode Switcher: File Converter vs Live Currency Converter */}
        <div
          role="tablist"
          aria-label="أوضاع المحوّل"
          className="mb-5 inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-[#09090b] p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={converterMode === 'files'}
            onClick={() => setConverterMode('files')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              converterMode === 'files'
                ? 'bg-white text-black'
                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>محوّل الملفات</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={converterMode === 'currency'}
            onClick={() => setConverterMode('currency')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              converterMode === 'currency'
                ? 'bg-white text-black'
                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            <span>محوّل العملات الحي</span>
          </button>
        </div>

        {converterMode === 'currency' ? (
          <LiveCurrencyConverterPanel />
        ) : (
        <div className="space-y-5">
          {/* Dropzone */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void addFilesToQueue(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border border-dashed p-6 text-center transition sm:p-8 ${
              isDragging
                ? 'border-white bg-white/[0.08]'
                : 'border-white/15 bg-[#09090b] hover:border-white/35'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void addFilesToQueue(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <div className="mx-auto flex max-w-xl flex-col items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.05]">
                {isDragging ? (
                  <FileUp className="h-5 w-5 text-white" />
                ) : (
                  <Upload className="h-5 w-5 text-zinc-200" />
                )}
              </div>
              <p className="text-sm font-semibold text-white">
                اسحب وأفلت أي ملفات هنا — أو اضغط للاختيار
              </p>
              <p className="text-xs text-zinc-400">
                يدعم الفيديو، الصوت، الصور، الترجمات، البيانات (JSON/CSV/YAML/XML/TOML/INI)،
                مستندات Office، وحتى أرشيفات ZIP (تُفك تلقائياً)
              </p>
            </div>
          </section>

          {/* AI Natural-Language Command Bar */}
          <ConverterAiBar
            hasFiles={queue.length > 0}
            isBusy={isAiBusy || isConverting}
            errorMessage={aiError}
            activePlan={activeAiPlan}
            onExecuteInstruction={handleExecuteAiInstruction}
          />

          {/* Smart Cloud Auto-Suggestion Banner */}
          {preflight?.shouldRecommendCloud && processingMode === 'local' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/25 bg-sky-500/10 px-4 py-3 text-xs text-sky-100">
              <div className="flex items-start gap-2.5">
                <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <div>
                  <div className="font-semibold text-white">
                    يُنصح بالمعالجة السحابية الفائقة لهذه الملفات
                  </div>
                  <div className="mt-0.5 text-sky-200/85">
                    الأسباب: {preflight.cloudReasonsAr.join(' · ')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProcessingMode('cloud')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>تفعيل المعالجة السحابية</span>
              </button>
            </div>
          ) : null}

          {/* Proactive Device & Storage Diagnostics Advisories */}
          {preflight && preflight.advisories.length > 0 ? (
            <div className="space-y-2">
              {preflight.advisories.map((adv) => (
                <div
                  key={adv.id}
                  className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs ${
                    adv.severity === 'critical'
                      ? 'border-red-500/35 bg-red-500/10 text-red-100'
                      : adv.severity === 'warning'
                        ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                        : 'border-white/10 bg-white/[0.03] text-zinc-200'
                  }`}
                >
                  {adv.severity === 'critical' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <div>
                    <div className="font-semibold text-white">{adv.titleAr}</div>
                    <p className="mt-0.5 opacity-85">{adv.detailAr}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Format & Advanced Options Panel */}
          <ConverterFormatControls
            activeCategory={activeCategory}
            categoryCounts={categoryCounts}
            onSelectCategory={setActiveCategory}
            processingMode={processingMode}
            onChangeProcessingMode={setProcessingMode}
            videoOptions={videoOptions}
            onChangeVideoOptions={setVideoOptions}
            audioOptions={audioOptions}
            onChangeAudioOptions={setAudioOptions}
            imageOptions={imageOptions}
            onChangeImageOptions={setImageOptions}
            subtitleDataOptions={subtitleDataOptions}
            onChangeSubtitleDataOptions={setSubtitleDataOptions}
            hasSubtitleFiles={hasSubtitleFiles}
            isConverting={isConverting}
            onStartBatchConvert={handleStartBatchConvert}
          />

          {/* Overall Batch Progress Banner */}
          {isConverting && batchSummary.total > 0 ? (
            <section className="rounded-2xl border border-white/15 bg-[#0d0d10] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    تقدّم الدفعة: {batchSummary.done} / {batchSummary.total} ملفات (
                    {batchSummary.overallPct}%)
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-300 tabular-nums">
                  {batchStartedAtMs ? (
                    <span>
                      المنقضي: {formatDurationClock((elapsedNowMs - batchStartedAtMs) / 1000)}
                    </span>
                  ) : null}
                  {batchSummary.estTotalEta !== null ? (
                    <span>المتبقي ~{formatDurationClock(batchSummary.estTotalEta)}</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleCancelAll()}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 py-1 text-xs font-sans font-semibold text-red-200 transition hover:bg-red-500/30"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>إلغاء المعالجة</span>
                  </button>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${Math.max(4, batchSummary.overallPct)}%` }}
                />
              </div>
            </section>
          ) : null}

          {/* Merged PDF Output Banner */}
          {mergedPdfOutput ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3">
              <div className="text-xs">
                <div className="font-semibold text-white">{mergedPdfOutput.filename}</div>
                <div className="mt-0.5 font-mono text-emerald-200/80">
                  {formatBytesCompact(mergedPdfOutput.originalBytes)} →{' '}
                  {formatBytesCompact(mergedPdfOutput.blob.size)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => triggerBlobDownload(mergedPdfOutput.blob, mergedPdfOutput.filename)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تحميل ملف PDF المدمج</span>
              </button>
            </div>
          ) : null}

          {/* Queue & Live Telemetry Cards */}
          {queue.length > 0 ? (
            <section className="rounded-2xl border border-white/10 bg-[#09090b] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="text-xs font-semibold text-white">
                  قائمة الملفات ({queue.length})
                  {completedItems.length > 0 ? (
                    <span className="mr-2 font-mono text-emerald-400">
                      · {completedItems.length} مكتمل
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {completedItems.length > 1 ? (
                    <button
                      type="button"
                      disabled={isBuildingZip}
                      onClick={() => void handleDownloadAllZip()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white hover:text-black disabled:opacity-40"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>
                        {isBuildingZip
                          ? 'جاري ضغط ZIP...'
                          : totalCompletedOutputBytes > ZIP_OUTPUT_WARN_BYTES
                            ? `تحميل الكل ZIP (كبير ${formatBytesCompact(totalCompletedOutputBytes)})`
                            : `تحميل الكل ZIP (${completedItems.length})`}
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={isConverting}
                    onClick={() => {
                      setQueue([]);
                      setMergedPdfOutput(null);
                      setActiveAiPlan(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-black px-3 py-1.5 text-xs text-zinc-400 transition hover:border-red-400/35 hover:text-red-300 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>مسح القائمة</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {queue.map((item) => {
                  const savings =
                    item.outputSizeBytes !== undefined
                      ? formatSavingsPercent(item.sizeBytes, item.outputSizeBytes)
                      : null;
                  const engineBadge = getEngineModeBadgeAr(item.telemetry?.engineMode);
                  const elapsedSec = item.startedAtMs
                    ? Math.max(0, Math.floor((elapsedNowMs - item.startedAtMs) / 1000))
                    : 0;
                  const logOpen = Boolean(expandedLogs[item.id]);

                  const stagesOrder: Array<[ConverterProgressStage, string]> =
                    item.processingMode === 'cloud'
                      ? [
                          ['uploading', '1. رفع'],
                          ['cloud_queued', '2. انتظار'],
                          ['cloud_processing', '3. معالجة'],
                          ['downloading', '4. تنزيل'],
                          ['done', '5. مكتمل'],
                        ]
                      : [
                          ['checking', '1. فحص'],
                          ['loading_engine', '2. المحرك'],
                          ['mounting', '3. تجهيز'],
                          ['converting', '4. تحويل'],
                          ['packaging', '5. تغليف'],
                          ['done', '6. مكتمل'],
                        ];

                  const stageKeyForIndex =
                    item.stage === 'reading' ? 'mounting' : item.stage || 'converting';
                  const curStageIdx = stagesOrder.findIndex(([k]) => k === stageKeyForIndex);

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/70 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        {/* File Identity Row */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="max-w-full truncate text-xs font-semibold text-white">
                            {item.name}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            · {getCategoryLabelAr(item.category)} ·{' '}
                            <span className="font-mono uppercase">{item.ext || 'file'}</span>
                          </span>
                          {item.width && item.height ? (
                            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                              · {item.width}×{item.height}
                            </span>
                          ) : null}
                          {item.durationSec ? (
                            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                              · {formatDurationClock(item.durationSec)}
                            </span>
                          ) : null}
                          {engineBadge ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-zinc-300">
                              {item.telemetry?.engineMode === 'cloud' ? (
                                <Cloud className="h-2.5 w-2.5 text-sky-300" />
                              ) : (
                                <Cpu className="h-2.5 w-2.5 text-zinc-400" />
                              )}
                              <span>{engineBadge}</span>
                            </span>
                          ) : null}
                        </div>

                        {/* Size Comparison Row */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums">
                          <span className="text-zinc-400">{formatBytesCompact(item.sizeBytes)}</span>
                          {item.outputSizeBytes !== undefined ? (
                            <>
                              <span className="text-zinc-600">→</span>
                              <span className="font-semibold text-white">
                                {formatBytesCompact(item.outputSizeBytes)}
                              </span>
                              {savings ? (
                                <span
                                  className={
                                    savings.reduced ? 'text-emerald-400' : 'text-zinc-400'
                                  }
                                >
                                  ({savings.label})
                                </span>
                              ) : null}
                              {item.outputExt ? (
                                <span className="uppercase text-zinc-400">· {item.outputExt}</span>
                              ) : null}
                            </>
                          ) : null}
                        </div>

                        {/* Live Detailed Telemetry Block */}
                        {item.status === 'processing' ? (
                          <div className="mt-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-zinc-200">
                                {getStageLabelAr(item.stage)}
                                {item.stageDetail ? (
                                  <span className="mr-1.5 text-zinc-400">· {item.stageDetail}</span>
                                ) : null}
                              </span>
                              <span className="font-mono text-white tabular-nums">
                                {item.progress}%
                              </span>
                            </div>

                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full bg-white transition-all duration-200"
                                style={{ width: `${Math.max(4, item.progress)}%` }}
                              />
                            </div>

                            {/* Live Telemetry Metrics Row */}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-400 tabular-nums">
                              <span>المنقضي: {formatDurationClock(elapsedSec)}</span>
                              {item.telemetry?.etaSec !== null &&
                              item.telemetry?.etaSec !== undefined ? (
                                <span className="text-zinc-200">
                                  المتبقي: ~{formatDurationClock(item.telemetry.etaSec)}
                                </span>
                              ) : null}
                              {item.telemetry?.processedSec !== null &&
                              item.telemetry?.processedSec !== undefined ? (
                                <span>
                                  الوسائط: {formatDurationClock(item.telemetry.processedSec)}
                                  {item.telemetry.totalDurationSec
                                    ? ` / ${formatDurationClock(item.telemetry.totalDurationSec)}`
                                    : ''}
                                </span>
                              ) : null}
                              {item.telemetry?.speedX ? (
                                <span className="text-emerald-300">
                                  السرعة: {item.telemetry.speedX}x
                                </span>
                              ) : null}
                              {item.telemetry?.fps ? (
                                <span>{item.telemetry.fps} إطار/ث</span>
                              ) : null}
                              {item.telemetry?.frame ? (
                                <span>
                                  الإطار: {item.telemetry.frame}
                                  {item.telemetry.totalFrames
                                    ? ` / ${item.telemetry.totalFrames}`
                                    : ''}
                                </span>
                              ) : null}
                              {item.telemetry?.attemptIndex &&
                              item.telemetry.totalAttempts &&
                              item.telemetry.totalAttempts > 1 ? (
                                <span className="text-amber-300">
                                  المحاولة {item.telemetry.attemptIndex}/{item.telemetry.totalAttempts}
                                </span>
                              ) : null}
                            </div>

                            {/* Stage Stepper */}
                            <div
                              className={`grid gap-1 text-[10px] ${
                                stagesOrder.length === 5 ? 'grid-cols-5' : 'grid-cols-6'
                              }`}
                            >
                              {stagesOrder.map(([stepKey, label], idx) => {
                                const isActive = idx === curStageIdx;
                                const isDone = curStageIdx > idx;
                                return (
                                  <span
                                    key={stepKey}
                                    className={`truncate rounded px-1 py-0.5 text-center ${
                                      isActive
                                        ? 'bg-white/15 font-semibold text-white'
                                        : isDone
                                          ? 'text-emerald-400'
                                          : 'text-zinc-500'
                                    }`}
                                  >
                                    {label}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}

                        {/* Notice Message */}
                        {item.status === 'done' && item.noticeMessage ? (
                          <p className="mt-1.5 text-[11px] text-amber-300/90">
                            {item.noticeMessage}
                          </p>
                        ) : null}

                        {/* Error + Safe Retry + Expandable Technical Log */}
                        {item.status === 'error' && item.errorMessage ? (
                          <div className="mt-2 space-y-2 rounded-xl border border-red-500/25 bg-red-500/10 p-2.5 text-xs">
                            <div className="font-semibold text-red-200">{item.errorMessage}</div>
                            {item.errorHint ? (
                              <div className="text-[11px] text-red-200/80">{item.errorHint}</div>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {item.canSafeRetry ? (
                                <button
                                  type="button"
                                  disabled={isConverting}
                                  onClick={() => void handleRetryItem(item, true, false)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-40"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>إعادة المحاولة بالوضع الآمن</span>
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={isConverting}
                                onClick={() => void handleRetryItem(item, false, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
                              >
                                <Cloud className="h-3 w-3" />
                                <span>التحويل عبر السحابة</span>
                              </button>
                              {item.rawErrorDetail ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedLogs((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                                >
                                  <span>التفاصيل التقنية</span>
                                  {logOpen ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                </button>
                              ) : null}
                            </div>
                            {logOpen && item.rawErrorDetail ? (
                              <pre
                                dir="ltr"
                                className="max-h-36 overflow-auto rounded-lg bg-black/80 p-2 font-mono text-[10px] text-zinc-300 whitespace-pre-wrap break-all"
                              >
                                {item.rawErrorDetail}
                              </pre>
                            ) : null}
                          </div>
                        ) : null}

                        {item.status === 'cancelled' ? (
                          <p className="mt-1.5 text-[11px] text-zinc-400">
                            تم إلغاء معالجة هذا الملف.
                          </p>
                        ) : null}
                      </div>

                      {/* Right Action Buttons */}
                      <div className="flex shrink-0 items-center gap-2">
                        {item.status === 'processing' ? (
                          <button
                            type="button"
                            onClick={() => void handleCancelAll()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/25"
                          >
                            <Square className="h-3 w-3 fill-current" />
                            <span>إلغاء</span>
                          </button>
                        ) : null}

                        {item.status === 'cancelled' ? (
                          <button
                            type="button"
                            disabled={isConverting}
                            onClick={() => void handleRetryItem(item, false, false)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white hover:text-black disabled:opacity-40"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>إعادة</span>
                          </button>
                        ) : null}

                        {item.status === 'done' && item.outputBlob && item.outputFilename ? (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(item.outputBlob!, item.outputFilename!)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>تحميل</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={item.status === 'processing'}
                          aria-label={`حذف ${item.name}`}
                          onClick={() =>
                            setQueue((prev) => prev.filter((q) => q.id !== item.id))
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-black text-zinc-400 transition hover:border-white/30 hover:text-white disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
        )}
      </main>

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="tools"
        tool="converter"
        title="سجل تحويل الملفات"
      />
    </StudioGlassShell>
  );
}

export default ConverterPage;
