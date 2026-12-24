/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — Bulk / Batch Processing Studio (`BulkBatchStudio.tsx`)
 * - Drag & drop 50+ JPG / PNG / WebP / AVIF images at once
 * - Sequential RAM-safe queue with per-image progress badges & live transparent/composed previews
 * - Global background, aspect ratio & watermark settings applied across all batch items
 * - Individual downloads + 1-click "تحميل الكل مضغوطاً (ZIP)" via pure TypeScript `buildZipBlob`
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FolderPlus,
  Loader2,
  Pause,
  Play,
  Sliders,
  Trash2,
  Wand2,
} from 'lucide-react';
import { buildZipBlob, type ZipEntryInput } from '../../sub/zipBuilder';
import { sanitizeStem } from '../../sub/subtitleExporters';
import { decodeImageToRgba, extractMaskFromCutoutBlob, removeImageBackground } from '../aiBgEngine';
import type { BgReTranslations } from '../bgReI18n';
import {
  DEFAULT_CUTOUT_EFFECTS,
  DEFAULT_DUAL_ADJUSTMENTS,
  SOLID_COLOR_PRESETS,
  type AspectPresetId,
  type BackgroundConfig,
  type BgEngineId,
  type BgReStudioTheme,
  type BulkQueueItem,
  type ExportFormatMime,
} from '../bgReTypes';
import {
  exportComposedCanvasBlob,
  renderStudioComposite,
} from '../canvasCompositor';

export interface BulkBatchStudioProps {
  t: BgReTranslations;
  studioTheme: BgReStudioTheme;
  engine: BgEngineId;
  globalBackground: BackgroundConfig;
  onChangeGlobalBackground: (patch: Partial<BackgroundConfig>) => void;
  globalAspect: AspectPresetId;
  onChangeGlobalAspect: (preset: AspectPresetId) => void;
  exportFormat: ExportFormatMime;
  exportQuality: number;
  onEditItemInSingleStudio: (item: BulkQueueItem) => void;
}

export function BulkBatchStudio({
  t,
  studioTheme,
  engine,
  globalBackground,
  onChangeGlobalBackground,
  globalAspect,
  onChangeGlobalAspect,
  exportFormat,
  exportQuality,
  onEditItemInSingleStudio,
}: BulkBatchStudioProps) {
  const [items, setItems] = useState<BulkQueueItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isBuildingZip, setIsBuildingZip] = useState(false);
  const [watermarkText, setWatermarkText] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isRunningRef = useRef(false);
  const itemsRef = useRef<BulkQueueItem[]>(items);
  itemsRef.current = items;

  const isAlabaster = studioTheme === 'alabaster';

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      isRunningRef.current = false;
      for (const item of itemsRef.current) {
        if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const addFilesToQueue = useCallback((fileList: FileList | File[]) => {
    const arr = Array.from(fileList).filter((f) =>
      /\.(jpe?g|png|webp|avif|bmp)$/i.test(f.name) || f.type.startsWith('image/'),
    );
    if (arr.length === 0) return;

    const newEntries: BulkQueueItem[] = arr.map((file, idx) => ({
      id: `bulk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      file,
      name: file.name,
      originalUrl: URL.createObjectURL(file),
      status: 'queued',
      progress: 0,
    }));

    setItems((prev) => [...prev, ...newEntries]);
  }, []);

  /**
   * Renders a finished item with the current global background, aspect ratio, and watermark.
   */
  const composeBatchItemBlob = useCallback(
    async (
      sourceFile: File,
      maskImageData: ImageData,
    ): Promise<{ blob: Blob; width: number; height: number }> => {
      const decoded = await decodeImageToRgba(sourceFile);
      const offscreen = document.createElement('canvas');
      const dims = renderStudioComposite({
        targetCanvas: offscreen,
        originalImage: decoded.canvas,
        originalWidth: decoded.width,
        originalHeight: decoded.height,
        maskImageData,
        aspectPreset: globalAspect,
        background: globalBackground,
        textLayers: [],
        effects: DEFAULT_CUTOUT_EFFECTS,
        adjustments: DEFAULT_DUAL_ADJUSTMENTS,
        watermarkText,
      });

      const blob = await exportComposedCanvasBlob(offscreen, {
        format: exportFormat,
        quality: exportQuality,
      });
      return { blob, width: dims.width, height: dims.height };
    },
    [globalAspect, globalBackground, watermarkText, exportFormat, exportQuality],
  );

  /**
   * Sequential RAM-safe processor: processes 1 queued item at a time.
   */
  const runSequentialQueue = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;
    setIsRunning(true);

    try {
      while (isRunningRef.current) {
        const nextItem = itemsRef.current.find((it) => it.status === 'queued');
        if (!nextItem) break;

        setItems((prev) =>
          prev.map((it) =>
            it.id === nextItem.id ? { ...it, status: 'processing', progress: 12 } : it,
          ),
        );

        try {
          const res = await removeImageBackground(nextItem.file, engine, (prog) => {
            setItems((prev) =>
              prev.map((it) =>
                it.id === nextItem.id
                  ? { ...it, progress: Math.max(12, Math.min(95, prog.percent)) }
                  : it,
              ),
            );
          });

          const composed = await composeBatchItemBlob(nextItem.file, res.maskImageData);
          const previewUrl = URL.createObjectURL(composed.blob);

          setItems((prev) =>
            prev.map((it) =>
              it.id === nextItem.id
                  ? {
                    ...it,
                    status: 'done',
                    progress: 100,
                    cutoutBlob: res.cutoutBlob,
                    composedBlob: composed.blob,
                    previewUrl,
                    width: composed.width,
                    height: composed.height,
                    usedEngine: res.usedEngine,
                    didFallback: res.didFallback,
                  }
                : it,
            ),
          );
        } catch {
          setItems((prev) =>
            prev.map((it) =>
              it.id === nextItem.id
                ? {
                    ...it,
                    status: 'error',
                    progress: 0,
                    errorMsg: t.progress.errorGeneric,
                  }
                : it,
            ),
          );
        }

        // Brief yield to keep browser UI responsive across 50+ images
        await new Promise((r) => setTimeout(r, 40));
      }
    } finally {
      isRunningRef.current = false;
      setIsRunning(false);
    }
  }, [engine, composeBatchItemBlob, t.progress.errorGeneric]);

  const handlePauseQueue = () => {
    isRunningRef.current = false;
    setIsRunning(false);
  };

  const handleClearQueue = () => {
    isRunningRef.current = false;
    setIsRunning(false);
    for (const item of itemsRef.current) {
      if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
  };

  const extForMime = (mime: ExportFormatMime): string => {
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/jpeg') return 'jpg';
    return 'png';
  };

  const handleDownloadSingle = async (item: BulkQueueItem) => {
    if (!item.cutoutBlob && !item.maskImageData && !item.composedBlob) return;
    let targetBlob = item.composedBlob;
    if (item.maskImageData) {
      const fresh = await composeBatchItemBlob(item.file, item.maskImageData);
      targetBlob = fresh.blob;
    } else if (item.cutoutBlob) {
      const extracted = await extractMaskFromCutoutBlob(item.cutoutBlob, item.width, item.height);
      const fresh = await composeBatchItemBlob(item.file, extracted.maskImageData);
      targetBlob = fresh.blob;
    }
    if (!targetBlob) return;

    const ext = extForMime(exportFormat);
    const stem = sanitizeStem(item.name.replace(/\.[^.]+$/, '')) || 'cutout';
    const url = URL.createObjectURL(targetBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stem}-bg-re.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownloadAllZip = async () => {
    const doneItems = items.filter(
      (it) => it.status === 'done' && (it.cutoutBlob || it.maskImageData || it.composedBlob),
    );
    if (doneItems.length === 0) return;

    setIsBuildingZip(true);
    try {
      const ext = extForMime(exportFormat);
      const zipEntries: ZipEntryInput[] = [];
      const usedNames = new Set<string>();

      for (let i = 0; i < doneItems.length; i++) {
        const it = doneItems[i];
        let blob = it.composedBlob;
        if (it.maskImageData) {
          const fresh = await composeBatchItemBlob(it.file, it.maskImageData);
          blob = fresh.blob;
        } else if (it.cutoutBlob) {
          const extracted = await extractMaskFromCutoutBlob(it.cutoutBlob, it.width, it.height);
          const fresh = await composeBatchItemBlob(it.file, extracted.maskImageData);
          blob = fresh.blob;
        }
        if (!blob) continue;

        const bytes = new Uint8Array(await blob.arrayBuffer());
        const baseStem = sanitizeStem(it.name.replace(/\.[^.]+$/, '')) || `image_${i + 1}`;
        let filename = `${baseStem}-bg-re.${ext}`;
        let dup = 2;
        while (usedNames.has(filename)) {
          filename = `${baseStem}-bg-re-${dup}.${ext}`;
          dup++;
        }
        usedNames.add(filename);
        zipEntries.push({ filename, content: bytes });
      }

      if (zipEntries.length === 0) return;
      const zipBlob = buildZipBlob(zipEntries);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NL-BG-RE-Batch-${zipEntries.length}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2500);
    } finally {
      setIsBuildingZip(false);
    }
  };

  const doneCount = items.filter((it) => it.status === 'done').length;
  const queuedCount = items.filter((it) => it.status === 'queued').length;

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Global Batch Settings & Action Bar */}
      <div
        className={`rounded-2xl border p-5 flex flex-col gap-4 ${
          isAlabaster
            ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
            : 'bg-zinc-950/90 border-white/10 text-zinc-100'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-sm font-bold">
              {t.bulk.queueStats
                .replace('{done}', String(doneCount))
                .replace('{total}', String(items.length))}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/avif,image/*"
              onChange={(e) => {
                if (e.target.files) addFilesToQueue(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                isAlabaster
                  ? 'border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800'
                  : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5 text-sky-400" />
              <span>{t.bulk.selectFilesBtn}</span>
            </button>

            {!isRunning ? (
              <button
                type="button"
                disabled={queuedCount === 0}
                onClick={() => void runSequentialQueue()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{t.bulk.startQueueBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePauseQueue}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>{t.bulk.pauseQueueBtn}</span>
              </button>
            )}

            <button
              type="button"
              disabled={doneCount === 0 || isBuildingZip}
              onClick={() => void handleDownloadAllZip()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {isBuildingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              <span>{t.bulk.downloadZipBtn}</span>
            </button>

            {items.length > 0 && (
              <button
                type="button"
                onClick={handleClearQueue}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.bulk.clearAllBtn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Global Batch Background, Aspect & Watermark Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-current/10">
          {/* Global Background */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold opacity-75">{t.tabs.background}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeGlobalBackground({ kind: 'transparent' })}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  globalBackground.kind === 'transparent'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-current/15 opacity-75'
                }`}
              >
                {t.bg.transparent}
              </button>
              <button
                type="button"
                onClick={() => onChangeGlobalBackground({ kind: 'bokeh' })}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  globalBackground.kind === 'bokeh'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-current/15 opacity-75'
                }`}
              >
                {t.bg.bokeh}
              </button>
              {SOLID_COLOR_PRESETS.slice(0, 3).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onChangeGlobalBackground({ kind: 'solid', solidColor: c.hex })
                  }
                  title={t.bg.colors[c.labelKey]}
                  style={{ backgroundColor: c.hex }}
                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                    globalBackground.kind === 'solid' &&
                    globalBackground.solidColor === c.hex
                      ? 'ring-2 ring-sky-400 border-white'
                      : 'border-slate-500/40'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Global Aspect Preset */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold opacity-75">{t.adjust.aspectTitle}</span>
            <select
              value={globalAspect}
              onChange={(e) => onChangeGlobalAspect(e.target.value as AspectPresetId)}
              className={`h-8 px-2.5 rounded-xl border text-base lg:text-xs font-semibold focus:outline-none ${
                isAlabaster
                  ? 'bg-slate-100 border-slate-300 text-slate-900'
                  : 'bg-zinc-900 border-white/15 text-zinc-100'
              }`}
            >
              <option value="original">{t.adjust.aspects.original}</option>
              <option value="1:1">{t.adjust.aspects['1:1']}</option>
              <option value="16:9">{t.adjust.aspects['16:9']}</option>
              <option value="9:16">{t.adjust.aspects['9:16']}</option>
              <option value="id_photo">{t.adjust.aspects.id_photo}</option>
            </select>
          </div>

          {/* Global Watermark */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold opacity-75">{t.bulk.watermarkLabel}</span>
            <input
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder={t.bulk.watermarkPlaceholder}
              className={`h-8 px-3 rounded-xl border text-base lg:text-xs focus:outline-none ${
                isAlabaster
                  ? 'bg-slate-100 border-slate-300 text-slate-900 placeholder:text-slate-400'
                  : 'bg-zinc-900 border-white/15 text-zinc-100 placeholder:text-zinc-500'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Bulk Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          if (e.dataTransfer.files) {
            addFilesToQueue(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2.5 ${
          isDraggingOver
            ? 'border-sky-400 bg-sky-500/10'
            : isAlabaster
              ? 'border-slate-300 hover:border-slate-400 bg-white/70 text-slate-800'
              : 'border-white/15 hover:border-white/30 bg-zinc-950/60 text-zinc-200'
        }`}
      >
        <FolderPlus className="w-8 h-8 text-sky-400" />
        <p className="text-sm font-bold">{t.bulk.dropTitle}</p>
        <p className="text-xs opacity-65 max-w-xl">{t.bulk.dropSubtitle}</p>
      </div>

      {/* Batch Items Grid */}
      {items.length === 0 ? (
        <div
          className={`rounded-2xl border p-8 text-center text-xs opacity-70 ${
            isAlabaster
              ? 'bg-white border-slate-200 text-slate-600'
              : 'bg-zinc-950/60 border-white/10 text-zinc-400'
          }`}
        >
          {t.bulk.emptyQueueHint}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
                isAlabaster
                  ? 'bg-white border-slate-200 text-slate-800 shadow-sm'
                  : 'bg-zinc-950/90 border-white/10 text-zinc-100'
              }`}
            >
              {/* Thumbnail over Checkerboard */}
              <div
                className="relative h-48 w-full flex items-center justify-center overflow-hidden"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #18181b 25%, transparent 25%), linear-gradient(-45deg, #18181b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #18181b 75%), linear-gradient(-45deg, transparent 75%, #18181b 75%)',
                  backgroundSize: '18px 18px',
                  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                  backgroundColor: '#09090b',
                }}
              >
                <img
                  src={item.previewUrl || item.originalUrl}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className="max-h-full max-w-full object-contain"
                />

                {/* Status Badge */}
                <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/80 sm:backdrop-blur-md border border-white/15 text-[11px] font-semibold flex items-center gap-1.5">
                  {item.status === 'processing' && (
                    <>
                      <Loader2 className="w-3 h-3 text-sky-400 animate-spin" />
                      <span className="text-sky-300">{item.progress}%</span>
                    </>
                  )}
                  {item.status === 'queued' && (
                    <span className="text-zinc-300">{t.bulk.statusQueued}</span>
                  )}
                  {item.status === 'done' && (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-300">{t.bulk.statusDone}</span>
                    </>
                  )}
                  {item.status === 'error' && (
                    <span className="text-rose-400">{t.bulk.statusError}</span>
                  )}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate" title={item.name}>
                    {item.name}
                  </span>
                  {item.width && item.height && (
                    <span className="text-[10px] font-mono opacity-60 shrink-0" dir="ltr">
                      {item.width}×{item.height}
                    </span>
                  )}
                </div>

                {item.status === 'done' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSingle(item)}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.bulk.downloadSingle}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditItemInSingleStudio(item)}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{t.bulk.openInStudio}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
