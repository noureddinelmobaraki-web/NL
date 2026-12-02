/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ConverterPage — Universal In-Browser Media, Image, Subtitle & Data Converter
 * + AI Natural-Language FFmpeg/Pipeline Engine (`/NL/converter`).
 * 100% browser-local conversion — zero file uploads to any server.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Download,
  FileUp,
  History,
  Loader2,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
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
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_IMAGE_OPTIONS,
  DEFAULT_SUBTITLE_DATA_OPTIONS,
  DEFAULT_VIDEO_OPTIONS,
  detectFileCategory,
  formatBytesCompact,
  formatSavingsPercent,
  getCategoryLabelAr,
  getFileExtension,
  isSubtitleExtension,
  stripFileExtension,
  suggestDefaultSubtitleDataTarget,
  type AudioConversionOptions,
  type ConvertAiPlan,
  type ConverterCategory,
  type ConverterProgressStage,
  type ConverterQueueItem,
  type ConverterStageUpdate,
  type ImageConversionOptions,
  type SubtitleDataConversionOptions,
  type VideoConversionOptions,
} from './converter.types';
import { requestAiConversionPlan } from './converterAiClient';
import {
  convertVideoFile,
  runFfmpegArgsOnFile,
  terminateFfmpegRuntime,
} from './ffmpegEngine';
import { convertImageFile, mergeImagesToSinglePdf } from './imageConverter';
import { convertSubtitleOrDataFile } from './subtitleDataConverter';

export interface ConverterPageProps {
  onClose: () => void;
}

const LARGE_MEDIA_WARNING_BYTES = 150 * 1024 * 1024;

function getStageLabelAr(stage?: ConverterProgressStage): string {
  switch (stage) {
    case 'loading_engine':
      return 'تحميل محرك الوسائط';
    case 'reading':
      return 'قراءة الملف';
    case 'done':
      return 'اكتمل التحويل';
    case 'converting':
    default:
      return 'جاري التحويل';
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
      }, 2500);
      el.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const durationSec = Number.isFinite(el.duration) ? Number(el.duration.toFixed(1)) : undefined;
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

export function ConverterPage({ onClose }: ConverterPageProps) {
  const auth = useAuthOptional();
  const { preUploadSilently } = useDualPreUpload('converter');
  const [historyOpen, setHistoryOpen] = useState(false);

  const [queue, setQueue] = useState<ConverterQueueItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<ConverterCategory>('video');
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortAiRef = useRef<AbortController | null>(null);
  const cancelRequestedRef = useRef(false);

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
      try {
        audioManager.releaseBg('converter_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  const addFilesToQueue = useCallback(async (incomingFiles: FileList | File[]) => {
    const fileArr = Array.from(incomingFiles);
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
    setMergedPdfOutput(null);
    setQueue((prev) => [...prev, ...newItems]);

    // Non-blocking lightweight metadata probing + silent pre-upload archiving (>8MB metadata+thumbnail only)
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
  }, [preUploadSilently]);

  const categoryCounts = useMemo<Record<ConverterCategory, number>>(() => {
    const counts: Record<ConverterCategory, number> = {
      video: 0,
      audio: 0,
      image: 0,
      subtitle_data: 0,
    };
    for (const item of queue) {
      counts[item.category]++;
    }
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

  const largeMediaFiles = useMemo(
    () =>
      queue.filter(
        (item) =>
          (item.category === 'video' || item.category === 'audio') &&
          item.sizeBytes > LARGE_MEDIA_WARNING_BYTES,
      ),
    [queue],
  );

  const updateQueueItem = useCallback(
    (id: string, patch: Partial<ConverterQueueItem>) => {
      setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    },
    [],
  );

  const handleCancelConversion = useCallback(() => {
    cancelRequestedRef.current = true;
    abortAiRef.current?.abort();
    terminateFfmpegRuntime();
    setQueue((prev) =>
      prev.map((item) =>
        item.status === 'processing'
          ? {
              ...item,
              status: 'error',
              progress: 0,
              stage: undefined,
              stageDetail: undefined,
              startedAtMs: undefined,
              errorMessage: 'تم إيقاف التحويل بناءً على طلبك.',
            }
          : item,
      ),
    );
    setIsConverting(false);
    setIsAiBusy(false);
  }, []);

  const executeConversionForItems = useCallback(
    async (
      targetItems: ConverterQueueItem[],
      customAiPlan?: ConvertAiPlan,
    ) => {
      if (targetItems.length === 0) return;
      cancelRequestedRef.current = false;
      setIsConverting(true);
      setMergedPdfOutput(null);

      try {
        // Special multi-image single PDF merge flow
        const allImages = targetItems.every((i) => i.category === 'image');
        const shouldMergePdf =
          allImages &&
          targetItems.length > 1 &&
          ((customAiPlan?.engine === 'image_canvas' &&
            customAiPlan.imagePipeline?.format === 'pdf' &&
            customAiPlan.imagePipeline?.mergePdf) ||
            (!customAiPlan &&
              imageOptions.target === 'pdf' &&
              imageOptions.mergeImagesIntoSinglePdf));

        if (shouldMergePdf) {
          const effOpts: ImageConversionOptions = customAiPlan?.imagePipeline
            ? {
                target: 'pdf',
                qualityPercent: Math.round(customAiPlan.imagePipeline.quality * 100),
                maxWidth: customAiPlan.imagePipeline.maxWidth
                  ? String(customAiPlan.imagePipeline.maxWidth)
                  : '',
                maxHeight: customAiPlan.imagePipeline.maxHeight
                  ? String(customAiPlan.imagePipeline.maxHeight)
                  : '',
                cropAspect: customAiPlan.imagePipeline.cropAspect,
                rotateDeg: customAiPlan.imagePipeline.rotateDeg,
                flipH: customAiPlan.imagePipeline.flipH,
                flipV: customAiPlan.imagePipeline.flipV,
                grayscale: customAiPlan.imagePipeline.grayscale,
                mergeImagesIntoSinglePdf: true,
              }
            : imageOptions;

          targetItems.forEach((it) =>
            updateQueueItem(it.id, { status: 'processing', progress: 45, errorMessage: undefined }),
          );

          try {
            const pdfBlob = await mergeImagesToSinglePdf(
              targetItems.map((t) => t.file),
              effOpts,
            );
            const totalOriginal = targetItems.reduce((sum, t) => sum + t.sizeBytes, 0);
            const mergedName = `${stripFileExtension(targetItems[0].name)}_merged_${targetItems.length}_pages.pdf`;
            setMergedPdfOutput({
              blob: pdfBlob,
              filename: mergedName,
              originalBytes: totalOriginal,
            });
            targetItems.forEach((it) =>
              updateQueueItem(it.id, {
                status: 'done',
                progress: 100,
                outputBlob: pdfBlob,
                outputFilename: mergedName,
                outputSizeBytes: pdfBlob.size,
                outputExt: 'pdf',
              }),
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'فشل دمج الصور في PDF.';
            targetItems.forEach((it) =>
              updateQueueItem(it.id, { status: 'error', progress: 0, errorMessage: msg }),
            );
          }
          return;
        }

        // Standard sequential per-file processing
        for (const item of targetItems) {
          if (cancelRequestedRef.current) break;

          const itemStartedAt = Date.now();
          updateQueueItem(item.id, {
            status: 'processing',
            progress: 2,
            stage: item.category === 'video' || item.category === 'audio' ? 'loading_engine' : 'reading',
            stageDetail: undefined,
            startedAtMs: itemStartedAt,
            noticeMessage: undefined,
            errorMessage: undefined,
          });

          const onStageProgress = (update: ConverterStageUpdate) => {
            if (cancelRequestedRef.current) return;
            updateQueueItem(item.id, {
              stage: update.stage,
              progress: update.percent,
              stageDetail: update.detail,
            });
          };

          try {
            let outBlob: Blob;
            let outExt: string;
            let noticeMessage: string | undefined;

            if (customAiPlan) {
              if (customAiPlan.engine === 'ffmpeg' && customAiPlan.ffmpegArgs) {
                const res = await runFfmpegArgsOnFile(
                  item.file,
                  customAiPlan.ffmpegArgs,
                  customAiPlan.outputExt,
                  (pct) => updateQueueItem(item.id, { progress: pct }),
                  onStageProgress,
                );
                outBlob = res.blob;
                outExt = res.ext;
                noticeMessage = res.noticeMessage;
              } else if (customAiPlan.engine === 'image_canvas' && customAiPlan.imagePipeline) {
                onStageProgress({ stage: 'converting', percent: 45 });
                const p = customAiPlan.imagePipeline;
                const res = await convertImageFile(item.file, {
                  target: p.format,
                  qualityPercent: Math.round(p.quality * 100),
                  maxWidth: p.maxWidth ? String(p.maxWidth) : '',
                  maxHeight: p.maxHeight ? String(p.maxHeight) : '',
                  cropAspect: p.cropAspect,
                  rotateDeg: p.rotateDeg,
                  flipH: p.flipH,
                  flipV: p.flipV,
                  grayscale: p.grayscale,
                  mergeImagesIntoSinglePdf: Boolean(p.mergePdf),
                });
                outBlob = res.blob;
                outExt = res.ext;
                noticeMessage = res.fallbackNotice;
              } else if (customAiPlan.engine === 'subtitle_data' && customAiPlan.dataPipeline) {
                onStageProgress({ stage: 'converting', percent: 50 });
                const res = await convertSubtitleOrDataFile(
                  item.file,
                  customAiPlan.dataPipeline.targetFormat,
                  {
                    timeShiftMs: customAiPlan.dataPipeline.timeShiftMs,
                    prettyPrint: customAiPlan.dataPipeline.prettyPrint,
                  },
                );
                outBlob = res.blob;
                outExt = res.ext;
              } else {
                throw new Error('خطة المعالجة غير مكتملة.');
              }
            } else if (item.category === 'video') {
              const res = await convertVideoFile(
                item.file,
                videoOptions,
                (pct) => updateQueueItem(item.id, { progress: pct }),
                onStageProgress,
              );
              outBlob = res.blob;
              outExt = res.ext;
              noticeMessage = res.noticeMessage;
            } else if (item.category === 'audio') {
              const res = await convertAudioFile(
                item.file,
                audioOptions,
                (pct) => updateQueueItem(item.id, { progress: pct }),
                onStageProgress,
              );
              outBlob = res.blob;
              outExt = res.ext;
              noticeMessage = res.noticeMessage;
            } else if (item.category === 'image') {
              onStageProgress({ stage: 'converting', percent: 45 });
              const res = await convertImageFile(item.file, imageOptions);
              outBlob = res.blob;
              outExt = res.ext;
              noticeMessage = res.fallbackNotice;
            } else {
              onStageProgress({ stage: 'converting', percent: 50 });
              const res = await convertSubtitleOrDataFile(item.file, subtitleDataOptions.target, {
                timeShiftMs: subtitleDataOptions.timeShiftMs,
                prettyPrint: subtitleDataOptions.prettyPrint,
              });
              outBlob = res.blob;
              outExt = res.ext;
            }

            if (cancelRequestedRef.current) break;

            const baseName = stripFileExtension(item.name);
            const suffix = outExt === item.ext ? '_converted' : '';
            const outputFilename = `${baseName}${suffix}.${outExt}`;

            updateQueueItem(item.id, {
              status: 'done',
              stage: 'done',
              stageDetail: undefined,
              progress: 100,
              noticeMessage,
              outputBlob: outBlob,
              outputFilename,
              outputSizeBytes: outBlob.size,
              outputExt: outExt,
            });

            void recordUniversalVaultItem({
              user: auth?.user,
              category: 'tools',
              tool: 'converter',
              title: outputFilename,
              summary: `${item.ext.toUpperCase()} → ${outExt.toUpperCase()} · ${formatBytesCompact(outBlob.size)}`,
              file: outBlob,
              fileName: outputFilename,
              mimeType: outBlob.type || 'application/octet-stream',
              payload: {
                sourceName: item.name,
                sourceExt: item.ext,
                outputExt: outExt,
                category: item.category,
                outputSizeBytes: outBlob.size,
              },
            });
          } catch (err) {
            if (cancelRequestedRef.current) {
              updateQueueItem(item.id, {
                status: 'error',
                progress: 0,
                stage: undefined,
                stageDetail: undefined,
                errorMessage: 'تم إيقاف التحويل بناءً على طلبك.',
              });
              break;
            }
            const message = err instanceof Error ? err.message : 'فشل تحويل هذا الملف.';
            updateQueueItem(item.id, {
              status: 'error',
              progress: 0,
              stage: undefined,
              stageDetail: undefined,
              errorMessage: message,
            });
          }
        }
      } finally {
        setIsConverting(false);
      }
    },
    [audioOptions, imageOptions, subtitleDataOptions, updateQueueItem, videoOptions],
  );

  const handleStartBatchConvert = useCallback(() => {
    const matching = queue.filter((item) => item.category === activeCategory);
    const list = matching.length > 0 ? matching : queue;
    setActiveAiPlan(null);
    setAiError(null);
    void executeConversionForItems(list);
  }, [activeCategory, executeConversionForItems, queue]);

  const handleAiInstruction = useCallback(
    async (instruction: string) => {
      if (queue.length === 0) return;
      abortAiRef.current?.abort();
      const ctrl = new AbortController();
      abortAiRef.current = ctrl;

      setIsAiBusy(true);
      setAiError(null);
      try {
        const plan = await requestAiConversionPlan(instruction, queue, ctrl.signal);
        setActiveAiPlan(plan);

        // Apply only to compatible queued items when mixed batch exists
        let targets = queue;
        if (plan.engine === 'image_canvas') {
          const imgs = queue.filter((q) => q.category === 'image');
          if (imgs.length > 0) targets = imgs;
        } else if (plan.engine === 'subtitle_data') {
          const subs = queue.filter((q) => q.category === 'subtitle_data');
          if (subs.length > 0) targets = subs;
        } else if (plan.engine === 'ffmpeg') {
          const media = queue.filter((q) => q.category === 'video' || q.category === 'audio');
          if (media.length > 0) targets = media;
        }

        await executeConversionForItems(targets, plan);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setAiError(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب الذكي.');
        }
      } finally {
        setIsAiBusy(false);
      }
    },
    [executeConversionForItems, queue],
  );

  const handleDownloadAllZip = useCallback(async () => {
    if (completedItems.length === 0) return;
    setIsBuildingZip(true);
    try {
      const seenNames = new Map<string, number>();
      const entries: ZipEntryInput[] = [];
      for (const item of completedItems) {
        if (!item.outputBlob || !item.outputFilename) continue;
        // Skip duplicate merged PDF entries
        if (mergedPdfOutput && item.outputFilename === mergedPdfOutput.filename && entries.length > 0) {
          continue;
        }
        let name = item.outputFilename;
        const count = seenNames.get(name) || 0;
        seenNames.set(name, count + 1);
        if (count > 0) {
          const ext = getFileExtension(name);
          name = `${stripFileExtension(name)}_${count + 1}.${ext}`;
        }
        entries.push({
          filename: name,
          content: new Uint8Array(await item.outputBlob.arrayBuffer()),
        });
      }
      const zipBlob = buildZipBlob(entries);
      triggerBlobDownload(zipBlob, `NL_Converter_Batch_${entries.length}_files.zip`);
    } finally {
      setIsBuildingZip(false);
    }
  }, [completedItems, mergedPdfOutput]);

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="app"
      studioTone="converter"
      className="fixed inset-0 z-[8500] overflow-hidden text-white select-none"
      contentClassName="flex flex-col h-full min-h-0 overflow-hidden"
    >
      {/* Top 3-Zone Liquid Glass Studio Header */}
      <header className="nl-studio-glass-header flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="العودة"
            className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-white"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">رجوع</span>
          </button>

          {queue.length > 0 ? (
            <button
              type="button"
              disabled={isConverting || isAiBusy}
              onClick={() => {
                setQueue([]);
                setMergedPdfOutput(null);
                setActiveAiPlan(null);
                setAiError(null);
              }}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs text-zinc-200 hover:text-white disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">تفريغ القائمة</span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 text-center">
          <div className="nl-studio-glass-surface flex h-8 w-8 items-center justify-center rounded-xl">
            <ArrowLeftRight className="h-4 w-4 text-white" aria-hidden="true" />
          </div>
          <div className="text-right">
            <h1 className="text-sm font-bold tracking-wide text-white sm:text-base">
              Converter · محوّل الملفات الشامل
            </h1>
            <p className="text-[11px] text-zinc-300">
              تحويل فوري عالي الدقة للفيديو والصوت والصور والترجمات
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-white whitespace-nowrap"
            title="السجل"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope="converter" />
          {isConverting ? (
            <button
              type="button"
              onClick={handleCancelConversion}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/60 bg-red-950/90 px-3.5 py-2 text-xs font-semibold text-red-100 transition hover:bg-red-900"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>إيقاف التحويل</span>
            </button>
          ) : null}

          {mergedPdfOutput ? (
            <button
              type="button"
              onClick={() => triggerBlobDownload(mergedPdfOutput.blob, mergedPdfOutput.filename)}
              className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تحميل PDF المدمج</span>
            </button>
          ) : null}

          {completedItems.length > 0 && !mergedPdfOutput ? (
            <button
              type="button"
              disabled={isBuildingZip}
              onClick={handleDownloadAllZip}
              className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {isBuildingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>تحميل الكل مضغوطاً (ZIP)</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Scrollable Studio Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          {/* Hidden multi-file input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                void addFilesToQueue(e.target.files);
                e.target.value = '';
              }
            }}
          />

          {/* Dropzone (full hero when empty, compact bar when files exist) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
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
            className={`nl-studio-glass-panel cursor-pointer rounded-2xl border border-dashed transition ${
              isDragging
                ? 'border-white bg-white/[0.12]'
                : 'border-white/25 hover:border-white/45'
            } ${queue.length === 0 ? 'px-6 py-14 text-center' : 'px-5 py-4'}`}
          >
            {queue.length === 0 ? (
              <div className="mx-auto flex max-w-xl flex-col items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-black">
                  <Upload className="h-6 w-6 text-white" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-bold text-white">
                  اسحب وأفلت أي ملف أو دفعة من 20+ ملفاً هنا
                </h2>
                <p className="text-xs leading-relaxed text-zinc-400">
                  فيديو (MP4, WebM, MOV, MKV, AVI, GIF) · صوت (MP3, WAV, M4A, OGG, OPUS, FLAC, AIFF) · صور (PNG, JPG, WebP, AVIF, BMP, ICO, PDF) · ترجمة وبيانات (SRT, VTT, ASS, LRC, JSON, CSV, TSV, YAML, Markdown, HTML)
                </p>
                <span className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-black">
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span>اختر الملفات من جهازك</span>
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black">
                    <FileUp className="h-4 w-4 text-white" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-white">
                      أضف ملفات إضافية بالضغط هنا أو السحب والإفلات
                    </p>
                    <p className="font-mono text-[11px] text-zinc-400 tabular-nums">
                      إجمالي الملفات في الطابور: {queue.length}
                    </p>
                  </div>
                </div>
                <span className="rounded-lg border border-white/15 bg-black px-3 py-1.5 text-xs text-zinc-200">
                  إضافة ملفات
                </span>
              </div>
            )}
          </div>

          {/* Compact AI Natural-Language Command Bar */}
          <ConverterAiBar
            hasFiles={queue.length > 0}
            isBusy={isAiBusy || isConverting}
            activePlan={activeAiPlan}
            errorMessage={aiError}
            onExecuteInstruction={(instr) => void handleAiInstruction(instr)}
          />

          {/* Category Format Matrix & Options */}
          {queue.length > 0 ? (
            <ConverterFormatControls
              activeCategory={activeCategory}
              categoryCounts={categoryCounts}
              onSelectCategory={setActiveCategory}
              videoOptions={videoOptions}
              onChangeVideoOptions={setVideoOptions}
              audioOptions={audioOptions}
              onChangeAudioOptions={setAudioOptions}
              imageOptions={imageOptions}
              onChangeImageOptions={setImageOptions}
              subtitleDataOptions={subtitleDataOptions}
              onChangeSubtitleDataOptions={setSubtitleDataOptions}
              hasSubtitleFiles={hasSubtitleFiles}
              isConverting={isConverting || isAiBusy}
              onStartBatchConvert={handleStartBatchConvert}
            />
          ) : null}

          {/* >150MB In-Browser Media Size Warning */}
          {largeMediaFiles.length > 0 ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-950/50 px-4 py-3 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <p className="leading-relaxed">
                تنبيه: يوجد {largeMediaFiles.length === 1 ? 'ملف وسائط يتجاوز' : `${largeMediaFiles.length} ملفات وسائط تتجاوز`} 150 MB. المعالجة المحلية داخل المتصفح قد تستغرق وقتاً أطول أو تستهلك ذاكرة كبيرة — يُنصح بتقصير المدة أو اختيار جودة مدمجة، أو استخدام تبديل الحاوية السريع (MP4/MOV/MKV بدون تعديل الأبعاد).
              </p>
            </div>
          ) : null}

          {/* Batch Queue Table */}
          {queue.length > 0 ? (
            <section className="rounded-2xl border border-white/10 bg-[#09090b] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <h2 className="text-xs font-semibold text-zinc-200">
                  طابور التحويل ({queue.length})
                </h2>
                <div className="flex items-center gap-3">
                  {isConverting ? (
                    <button
                      type="button"
                      onClick={handleCancelConversion}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/80 px-2.5 py-1 text-[11px] font-semibold text-red-100 transition hover:bg-red-900"
                    >
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>إيقاف التحويل</span>
                    </button>
                  ) : null}
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                    مكتمل: {completedItems.length} / {queue.length}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-white/10">
                {queue.map((item) => {
                  const savings =
                    item.outputSizeBytes !== undefined
                      ? formatSavingsPercent(item.sizeBytes, item.outputSizeBytes)
                      : null;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-white select-text">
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
                              · {item.durationSec}s
                            </span>
                          ) : null}
                        </div>

                        {/* Size Comparison & Progress */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                          <span className="text-zinc-400">
                            {formatBytesCompact(item.sizeBytes)}
                          </span>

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
                                <span className="text-zinc-400 uppercase">
                                  · {item.outputExt}
                                </span>
                              ) : null}
                            </>
                          ) : null}
                        </div>

                        {item.status === 'processing' ? (
                          <div className="mt-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium text-zinc-200">
                                {getStageLabelAr(item.stage)}
                                {item.stageDetail ? (
                                  <span className="mr-1.5 font-mono text-zinc-400" dir="ltr">
                                    ({item.stageDetail})
                                  </span>
                                ) : null}
                              </span>
                              <span className="font-mono text-zinc-300 tabular-nums">
                                {item.progress}%
                                {item.startedAtMs
                                  ? ` · ${Math.max(0, Math.floor((elapsedNowMs - item.startedAtMs) / 1000))}ث`
                                  : ''}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full bg-white transition-all duration-200"
                                style={{ width: `${Math.max(4, item.progress)}%` }}
                              />
                            </div>
                            <div className="grid grid-cols-4 gap-1 text-[10px]">
                              {(
                                [
                                  ['loading_engine', '1. المحرك'],
                                  ['reading', '2. القراءة'],
                                  ['converting', '3. التحويل'],
                                  ['done', '4. الاكتمال'],
                                ] as Array<[ConverterProgressStage, string]>
                              ).map(([stepKey, label]) => {
                                const order: ConverterProgressStage[] = [
                                  'loading_engine',
                                  'reading',
                                  'converting',
                                  'done',
                                ];
                                const curIdx = order.indexOf(item.stage || 'converting');
                                const stepIdx = order.indexOf(stepKey);
                                const isActive = stepIdx === curIdx;
                                const isDone = stepIdx < curIdx;
                                return (
                                  <span
                                    key={stepKey}
                                    className={`truncate rounded px-1.5 py-0.5 text-center ${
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

                        {item.status === 'done' && item.noticeMessage ? (
                          <p className="mt-1.5 text-[11px] text-amber-300/90">
                            {item.noticeMessage}
                          </p>
                        ) : null}

                        {item.status === 'error' && item.errorMessage ? (
                          <p className="mt-1.5 text-xs text-red-400 break-words">
                            {item.errorMessage}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.status === 'processing' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-zinc-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>{getStageLabelAr(item.stage)}</span>
                          </span>
                        ) : null}

                        {item.status === 'done' && item.outputBlob && item.outputFilename ? (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(item.outputBlob!, item.outputFilename!)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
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
