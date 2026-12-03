/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Playback-Locked Full-Resolution Export Modal for NL Vid Edit.
 * Supports 720p/1080p/1440p/4K/9:16/1:1, 24/30/60 FPS, MP4-first + WebM fallback,
 * bitrate tiers (8/16/28/45 Mbps + 192 kbps audio), silent audio capture,
 * live FPS + ETA telemetry, and Playback-Lock pause/resume handling.
 */

import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  VolumeX,
  X,
} from 'lucide-react';
import {
  EXPORT_QUALITY_TIERS,
  EXPORT_RESOLUTION_OPTIONS,
  PLAYBACK_LOCK_MESSAGE,
  detectExportHardwareProfile,
  exportProjectInBrowser,
  resolveExportDimensions,
  type ExportControllerHandle,
  type ExportFormatPreference,
  type ExportFpsOption,
  type ExportProgressInfo,
  type ExportQualityTierId,
  type ExportResolutionPreset,
  type ExportVideoResult,
} from '../browserVideoExporter';
import type { VidProjectState } from '../vidEdit.types';
import { useAuthOptional } from '../../../context/AuthContext';
import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import { trackVaultActivity } from '../../universalVault/vaultActivityQueue';

export interface ExportModalProps {
  project: VidProjectState;
  onClose: () => void;
}

function defaultResolutionForProject(aspectRatio: VidProjectState['aspectRatio']): ExportResolutionPreset {
  if (aspectRatio === '9:16') return '9:16';
  if (aspectRatio === '1:1') return '1:1';
  return '1080p';
}

export function ExportModal({ project, onClose }: ExportModalProps) {
  const auth = useAuthOptional();
  const hw = useMemo(() => detectExportHardwareProfile(), []);
  const [resolutionPreset, setResolutionPreset] = useState<ExportResolutionPreset>(() =>
    defaultResolutionForProject(project.aspectRatio),
  );
  const [fps, setFps] = useState<ExportFpsOption>(() =>
    project.fps === 60 ? 60 : 30,
  );
  const [format, setFormat] = useState<ExportFormatPreference>('mp4');
  const [qualityTierId, setQualityTierId] = useState<ExportQualityTierId>('high');

  const [isExporting, setIsExporting] = useState(false);
  const [pausedByLock, setPausedByLock] = useState(false);
  const [lockMessage, setLockMessage] = useState<string>('');
  const [progress, setProgress] = useState<ExportProgressInfo | null>(null);
  const [result, setResult] = useState<ExportVideoResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const controllerRef = useRef<ExportControllerHandle | null>(null);

  const activeTier = useMemo(
    () => EXPORT_QUALITY_TIERS.find((t) => t.id === qualityTierId) ?? EXPORT_QUALITY_TIERS[1],
    [qualityTierId],
  );
  const resolvedDims = useMemo(
    () => resolveExportDimensions(resolutionPreset, project.aspectRatio),
    [project.aspectRatio, resolutionPreset],
  );

  const startExport = async () => {
    setErrorMsg(null);
    setResult(null);
    setProgress(null);
    setPausedByLock(false);
    setLockMessage('');
    setIsExporting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const out = await exportProjectInBrowser({
        project,
        resolutionPreset,
        fps,
        format,
        videoBitrateMbps: activeTier.videoBitrateMbps,
        audioBitrateKbps: activeTier.audioBitrateKbps,
        onProgress: (info) => setProgress(info),
        onPlaybackLockChange: (paused, msg) => {
          setPausedByLock(paused);
          setLockMessage(msg || PLAYBACK_LOCK_MESSAGE);
        },
        onControllerReady: (ctrl) => {
          controllerRef.current = ctrl;
        },
        signal: controller.signal,
      });
      setResult(out);
      void recordUniversalVaultItem({
        user: auth?.user,
        category: 'tools',
        tool: 'vidEdit',
        title: `تصدير فيديو: ${project.name || out.filename}`,
        summary: `${resolvedDims.width}x${resolvedDims.height} · ${fps}fps · ${format.toUpperCase()}`,
        mimeType: out.blob.type || 'video/mp4',
        file: out.blob.size <= 8 * 1024 * 1024 ? out.blob : null,
        fileName: out.filename,
        payload: {
          filename: out.filename,
          width: resolvedDims.width,
          height: resolvedDims.height,
          fps,
          format,
          sizeBytes: out.blob.size,
          clipCount: project.mediaClips.length + project.audioClips.length,
        },
      });
      trackVaultActivity({
        user: auth?.user,
        domain: 'studios',
        tool: 'vidEdit',
        action: 'export_video',
        title: project.name || out.filename,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('تم إلغاء عملية التصدير.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'تعذّر تصدير الفيديو.');
      }
    } finally {
      setIsExporting(false);
      setPausedByLock(false);
      abortRef.current = null;
      controllerRef.current = null;
    }
  };

  const triggerDownload = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const modalContent = (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9500] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#09090b] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-5 text-white my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Film size={17} className="text-white" />
            <div>
              <h2 className="text-sm font-semibold">تصدير الفيديو بدقة كاملة</h2>
              <p className="text-[11px] text-white/50">
                رندرة متزامنة محلياً مع دمج كامل للصوت
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
            aria-label="إغلاق نافذة التصدير"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Hardware Adaptive Summary */}
          <div className="rounded-xl bg-[#111113] border border-white/10 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-white/85">
              <span className="flex items-center gap-1.5 font-medium">
                <Cpu size={14} />
                <span>ملف العتاد المكتشف</span>
              </span>
              <span className="text-white/65">{hw.tierLabel}</span>
            </div>
            <div className="flex items-center justify-between text-white/55 font-mono tabular-nums text-[11px]">
              <span>
                {resolvedDims.width}×{resolvedDims.height} · {fps}fps · {format.toUpperCase()}
              </span>
              <span>
                {hw.cpuCores} Threads · WebGL2 {hw.webgl2Supported ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          {/* Resolution Presets */}
          <div className="space-y-1.5">
            <label className="text-xs text-white/75 flex items-center justify-between">
              <span>دقة التصدير (Resolution)</span>
              <span className="font-mono text-[11px] text-white/50 tabular-nums">
                {resolvedDims.width} × {resolvedDims.height}
              </span>
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {EXPORT_RESOLUTION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setResolutionPreset(opt.id)}
                  className={`py-2 px-2 rounded-lg text-xs border transition-colors text-center ${
                    resolutionPreset === opt.id
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#111113] text-white/75 border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  <div>{opt.labelAr}</div>
                  <div
                    className={`text-[10px] font-mono tabular-nums ${
                      resolutionPreset === opt.id ? 'text-black/65' : 'text-white/40'
                    }`}
                  >
                    {opt.dimsLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* FPS & Format Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-white/75 block">معدل الإطارات (FPS)</label>
              <div className="grid grid-cols-3 gap-1.5">
                {([24, 30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setFps(f)}
                    className={`py-1.5 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                      fps === f
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#111113] text-white/75 border-white/10 hover:text-white'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-white/75 block">صيغة الملف (Container)</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'mp4', label: 'MP4' },
                    { id: 'webm', label: 'WebM' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setFormat(fmt.id)}
                    className={`py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                      format === fmt.id
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#111113] text-white/75 border-white/10 hover:text-white'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quality / Bitrate Tiers */}
          <div className="space-y-1.5">
            <label className="text-xs text-white/75 flex items-center justify-between">
              <span>جودة الترميز (Video Bitrate)</span>
              <span className="font-mono text-[10px] text-white/45">
                صوت {activeTier.audioBitrateKbps} kbps
              </span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {EXPORT_QUALITY_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setQualityTierId(tier.id)}
                  className={`py-2 px-2 rounded-lg text-[11px] border transition-colors ${
                    qualityTierId === tier.id
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#111113] text-white/75 border-white/10 hover:text-white'
                  }`}
                >
                  {tier.labelAr}
                </button>
              ))}
            </div>
          </div>

          {/* Silent Audio Capture Info */}
          <div className="flex items-center gap-2 rounded-lg bg-white/[0.04] border border-white/10 px-3 py-2 text-[11px] text-white/70">
            <VolumeX size={14} className="shrink-0 text-white/60" />
            <span>
              يتم التقاط صوت الفيديو والمسارات الصوتية بصمت داخل الملف النهائي دون إزعاج السماعات أثناء الرندرة.
            </span>
          </div>

          {/* Playback-Lock Banner */}
          {isExporting && pausedByLock && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-200 text-xs">
                <AlertTriangle size={16} className="shrink-0" />
                <span className="font-semibold">{lockMessage || PLAYBACK_LOCK_MESSAGE}</span>
              </div>
              <button
                type="button"
                onClick={() => controllerRef.current?.resume()}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-300 text-black text-xs font-semibold hover:bg-amber-200"
              >
                <Play size={13} />
                <span>استئناف الرندرة</span>
              </button>
            </div>
          )}

          {/* Live Progress */}
          {progress && (
            <div className="space-y-1.5 rounded-xl bg-[#111113] border border-white/10 p-3">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-white/85">
                <span>
                  Frame {progress.frame} / {progress.totalFrames}
                </span>
                <span>
                  {progress.percent}% · {progress.currentFps} fps
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    pausedByLock ? 'bg-amber-400' : 'bg-white'
                  }`}
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-white/50">
                <span>المنقضي: {(progress.elapsedMs / 1000).toFixed(1)}s</span>
                <span>
                  {progress.percent >= 100
                    ? 'اكتمل التصيير'
                    : pausedByLock
                      ? 'متوقف مؤقتاً'
                      : `المتبقي: ~${progress.etaSec}s`}
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-400/20 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {result && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-white">
                <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                <span>
                  جاهز ({(result.blob.size / (1024 * 1024)).toFixed(2)} MB ·{' '}
                  {result.width}×{result.height} · {result.extension.toUpperCase()})
                </span>
              </div>
              <button
                type="button"
                onClick={triggerDownload}
                className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold hover:bg-white/90 shrink-0"
              >
                تنزيل الآن
              </button>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          <div>
            {isExporting && (
              <button
                type="button"
                onClick={() =>
                  pausedByLock
                    ? controllerRef.current?.resume()
                    : controllerRef.current?.pause()
                }
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-white/80 hover:text-white border border-white/15 bg-[#111113]"
              >
                {pausedByLock ? <Play size={13} /> : <Pause size={13} />}
                <span>{pausedByLock ? 'استئناف' : 'إيقاف مؤقت'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 rounded-lg text-xs text-white/75 hover:text-white border border-white/10 bg-[#111113]"
            >
              {isExporting ? 'إلغاء' : 'إغلاق'}
            </button>
            {!result && (
              <button
                type="button"
                disabled={isExporting}
                onClick={startExport}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-white/90 disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>جاري الرندرة...</span>
                  </>
                ) : (
                  <>
                    <Download size={14} />
                    <span>بدء التصدير</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
