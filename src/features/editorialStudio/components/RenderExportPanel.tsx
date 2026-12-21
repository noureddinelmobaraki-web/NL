import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  Film,
  Play,
  Search,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  RESOLUTION_PRESETS,
  type ExportConfig,
  type ExportFormat,
  type ExportQualityTier,
  type HardwareProfile,
  type RenderStatus,
  type ResolutionPreset,
  type StudioLogEntry,
} from '../types/editorial.types';
import type { CloudRenderJobState } from '../hooks/useRenderController';
import { CloudRenderCard } from './CloudRenderCard';

export interface RenderExportPanelProps {
  exportConfig: ExportConfig;
  hardwareProfile: HardwareProfile | null;
  status: RenderStatus;
  logs: StudioLogEntry[];
  lastExport: { filename: string; sizeMb: number; url: string } | null;
  isRendering: boolean;
  cloudJob: CloudRenderJobState;
  isCloudBusy: boolean;
  hasLyrics: boolean;
  isAdminUser: boolean;
  onPatchExport: (patch: Partial<ExportConfig>) => void;
  onSelectResolutionPreset: (preset: ResolutionPreset) => void;
  onStartFullRender: () => Promise<void>;
  onStartTrialRender: () => Promise<void>;
  onResumeRender: () => Promise<void>;
  onCancelRender: () => void;
  onClearLogs: () => void;
  onStartCloudFullRender: () => void;
  onStartCloudTrialRender: () => void;
  onCancelCloudRender: () => void;
  onResetCloudJob: () => void;
}

function fmtEta(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '—';
  const s = Math.ceil(sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}د ${rem}ث` : `${rem}ث`;
}

export const RenderExportPanel: React.FC<RenderExportPanelProps> = ({
  exportConfig,
  hardwareProfile,
  status,
  logs,
  lastExport,
  isRendering,
  cloudJob,
  isCloudBusy,
  hasLyrics,
  isAdminUser,
  onPatchExport,
  onSelectResolutionPreset,
  onStartFullRender,
  onStartTrialRender,
  onResumeRender,
  onCancelRender,
  onClearLogs,
  onStartCloudFullRender,
  onStartCloudTrialRender,
  onCancelCloudRender,
  onResetCloudJob,
}) => {
  const [logSearch, setLogSearch] = useState('');
  const [copiedLogs, setCopiedLogs] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (entry) =>
        entry.message.toLowerCase().includes(q) ||
        entry.level.toLowerCase().includes(q) ||
        entry.ts.includes(q)
    );
  }, [logs, logSearch]);

  const handleCopyLogs = async () => {
    const body = filteredLogs.map((l) => `[${l.ts}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
    try {
      await navigator.clipboard.writeText(body);
      setCopiedLogs(true);
      window.setTimeout(() => setCopiedLogs(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadLogs = () => {
    const body = logs.map((l) => `[${l.ts}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nl-editorial-render-logs-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const pipelineHint =
    hardwareProfile?.recommendedPipeline === 'webcodecs-mp4'
      ? 'WebCodecs MP4 (H.264 + AAC) — أعلى جودة وتوافق'
      : hardwareProfile?.recommendedPipeline === 'mediarecorder-mp4'
        ? 'MediaRecorder MP4 مباشر'
        : 'MediaRecorder WebM (بديل تلقائي عند غياب MP4)';

  return (
    <div className="space-y-4 text-xs">
      {/* 0. Primary Studio Cloud Render */}
      <CloudRenderCard
        cloudJob={cloudJob}
        isCloudBusy={isCloudBusy}
        isLocalRendering={isRendering}
        exportConfig={exportConfig}
        hasLyrics={hasLyrics}
        isAdminUser={isAdminUser}
        onPatchExport={onPatchExport}
        onStartCloudFullRender={onStartCloudFullRender}
        onStartCloudTrialRender={onStartCloudTrialRender}
        onCancelCloudRender={onCancelCloudRender}
        onResetCloudJob={onResetCloudJob}
      />

      {/* 1. Export Settings */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-white">
            <Film className="w-4 h-4 text-neutral-300" />
            <span>إعدادات الدقة والتصدير</span>
          </div>
          <span className="text-[11px] text-neutral-400 tabular-nums">
            {exportConfig.width}×{exportConfig.height}
          </span>
        </div>

        {/* Resolution preset */}
        <label className="block space-y-1">
          <span className="text-[11px] text-neutral-400">دقة التصدير (Resolution Preset)</span>
          <select
            value={exportConfig.preset}
            disabled={isRendering}
            onChange={(e) => onSelectResolutionPreset(e.target.value as ResolutionPreset)}
            className="w-full h-9 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white disabled:opacity-50"
          >
            {RESOLUTION_PRESETS.map((opt) => (
              <option key={opt.preset} value={opt.preset}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Custom Width x Height */}
        {exportConfig.preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-neutral-400">العرض (Width px)</span>
              <input
                type="number"
                min={320}
                max={4096}
                step={2}
                disabled={isRendering}
                value={exportConfig.width}
                onChange={(e) =>
                  onPatchExport({
                    width: Math.max(320, Math.min(4096, Math.round((Number(e.target.value) || 1920) / 2) * 2)),
                  })
                }
                className="w-full h-8 px-2.5 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-neutral-400">الارتفاع (Height px)</span>
              <input
                type="number"
                min={320}
                max={4096}
                step={2}
                disabled={isRendering}
                value={exportConfig.height}
                onChange={(e) =>
                  onPatchExport({
                    height: Math.max(320, Math.min(4096, Math.round((Number(e.target.value) || 1080) / 2) * 2)),
                  })
                }
                className="w-full h-8 px-2.5 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white tabular-nums"
              />
            </label>
          </div>
        )}

        {/* FPS + Format + Quality */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="text-[11px] text-neutral-400">الإطارات (FPS)</span>
            <select
              value={exportConfig.fps}
              disabled={isRendering}
              onChange={(e) => onPatchExport({ fps: Number(e.target.value) as 24 | 30 | 60 })}
              className="w-full h-8 px-2 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white tabular-nums"
            >
              <option value={24}>24 fps</option>
              <option value={30}>30 fps</option>
              <option value={60}>60 fps</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] text-neutral-400">الصيغة</span>
            <select
              value={exportConfig.format}
              disabled={isRendering}
              onChange={(e) => onPatchExport({ format: e.target.value as ExportFormat })}
              className="w-full h-8 px-2 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white"
            >
              <option value="mp4">MP4 (افتراضي)</option>
              <option value="webm">WebM</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] text-neutral-400">مستوى الجودة</span>
            <select
              value={exportConfig.quality}
              disabled={isRendering}
              onChange={(e) => {
                const q = e.target.value as ExportQualityTier;
                const bitrateMbps = q === 'master' ? 28 : q === 'high' ? 18 : 10;
                onPatchExport({ quality: q, bitrateMbps });
              }}
              className="w-full h-8 px-2 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white"
            >
              <option value="master">ماستر (Master)</option>
              <option value="high">عالية (High)</option>
              <option value="balanced">متوازنة</option>
            </select>
          </label>
        </div>

        {/* Video & Audio Bitrates */}
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-400">معدل الفيديو</span>
              <span className="text-neutral-200 tabular-nums">{exportConfig.bitrateMbps} Mbps</span>
            </div>
            <input
              type="range"
              min={4}
              max={45}
              step={1}
              disabled={isRendering}
              value={exportConfig.bitrateMbps}
              onChange={(e) => onPatchExport({ bitrateMbps: Number(e.target.value) })}
              className="w-full accent-white cursor-pointer"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-400">معدل الصوت</span>
              <span className="text-neutral-200 tabular-nums">
                {exportConfig.audioBitrateKbps} kbps
              </span>
            </div>
            <input
              type="range"
              min={96}
              max={320}
              step={32}
              disabled={isRendering}
              value={exportConfig.audioBitrateKbps}
              onChange={(e) => onPatchExport({ audioBitrateKbps: Number(e.target.value) })}
              className="w-full accent-white cursor-pointer"
            />
          </label>
        </div>

        {/* Trial Render Duration */}
        <div className="rounded-lg border border-white/10 bg-black/70 p-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-neutral-200 font-medium">مدة الرندرة التجريبية السريعة</div>
            <div className="text-[10px] text-neutral-500">
              لتجربة الجودة والحركة قبل تصدير الأغنية كاملة (1 إلى 600 ثانية)
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              type="number"
              min={1}
              max={600}
              disabled={isRendering}
              value={exportConfig.trialDurationSec}
              onChange={(e) =>
                onPatchExport({
                  trialDurationSec: Math.max(1, Math.min(600, Number(e.target.value) || 12)),
                })
              }
              className="w-16 h-8 px-2 rounded-md border border-white/15 bg-[#09090b] text-base lg:text-xs text-white text-center tabular-nums"
            />
            <span className="text-[11px] text-neutral-400">ثانية</span>
          </div>
        </div>

        <div className="pt-1 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-neutral-300">تصدير محلي سريع في المتصفح</span>
            <span className="text-[10px] text-neutral-500">{pipelineHint}</span>
          </div>

          {/* Local Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {!isRendering ? (
              <>
                <button
                  type="button"
                  disabled={isCloudBusy}
                  onClick={onStartFullRender}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/20 bg-white/10 text-white font-semibold text-xs hover:bg-white/15 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                  <span>تصدير محلي كامل</span>
                </button>
                <button
                  type="button"
                  disabled={isCloudBusy}
                  onClick={onStartTrialRender}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-white/15 bg-[#111113] text-neutral-200 font-semibold text-xs hover:bg-white/10 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>تصدير محلي تجريبي ({exportConfig.trialDurationSec}ث)</span>
                </button>
              </>
          ) : (
            <button
              type="button"
              onClick={onCancelRender}
              className="sm:col-span-2 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-red-500/40 bg-red-500/15 text-red-200 font-bold text-xs hover:bg-red-500/25 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>إلغاء وإيقاف الرندرة</span>
            </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Strict Playback-Lock Alert Banner */}
      {status.phase === 'paused_waiting_playback' && (
        <div className="rounded-xl border border-white/30 bg-white/[0.08] p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-white shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-bold text-white">«المرجو تشغيل الفيديو لتتم الرندرة»</div>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                الرندرة متوقفة مؤقتاً للحفاظ على تزامن الصوت والإطارات بدقة كاملة. اضغط الزر أدناه
                لاستئناف التشغيل ومتابعة التصدير.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onResumeRender}
            className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-lg bg-white text-black font-bold text-xs hover:bg-neutral-200 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>تشغيل ومتابعة الرندرة</span>
          </button>
        </div>
      )}

      {/* 3. Live Render Progress Telemetry */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-white">{status.message}</span>
          <span className="font-bold text-white tabular-nums">{status.progress.toFixed(1)}%</span>
        </div>

        <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-150"
            style={{ width: `${Math.max(0, Math.min(100, status.progress))}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] tabular-nums">
          <div className="rounded-lg border border-white/8 bg-black/70 px-2.5 py-1.5">
            <div className="text-[10px] text-neutral-500">الإطارات</div>
            <div className="text-neutral-200 font-semibold">{status.renderedFrames}</div>
          </div>
          <div className="rounded-lg border border-white/8 bg-black/70 px-2.5 py-1.5">
            <div className="text-[10px] text-neutral-500">سرعة الرندرة</div>
            <div className="text-neutral-200 font-semibold">
              {status.measuredFps > 0 ? `${status.measuredFps.toFixed(1)} fps` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-white/8 bg-black/70 px-2.5 py-1.5">
            <div className="text-[10px] text-neutral-500">الوقت المتبقي</div>
            <div className="text-neutral-200 font-semibold">{fmtEta(status.etaSec)}</div>
          </div>
        </div>

        {status.activeCodec && (
          <div className="text-[10px] text-neutral-500 font-mono truncate" dir="ltr">
            {status.activeFormat.toUpperCase()} · {status.activeCodec} · {status.outputWidth}×
            {status.outputHeight}
          </div>
        )}

        {status.errorDetail && (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2 text-[11px] text-red-200">
            {status.errorDetail}
          </div>
        )}

        {lastExport && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/[0.06] px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{lastExport.filename}</div>
              <div className="text-[10px] text-neutral-400 tabular-nums">
                الحجم: {lastExport.sizeMb.toFixed(2)} MB
              </div>
            </div>
            <a
              href={lastExport.url}
              download={lastExport.filename}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white text-black font-bold text-[11px] shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تنزيل</span>
            </a>
          </div>
        )}
      </section>

      {/* 4. Render & Diagnostics Logs */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-white">
            <Terminal className="w-4 h-4 text-neutral-300" />
            <span>سجل الرندرة والتشخيص ({logs.length})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyLogs}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/12 bg-[#111113] text-[10px] text-neutral-300 hover:text-white cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedLogs ? 'تم النسخ' : 'نسخ'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadLogs}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/12 bg-[#111113] text-[10px] text-neutral-300 hover:text-white cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>TXT</span>
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              className="p-1 rounded-md border border-white/12 bg-[#111113] text-neutral-400 hover:text-red-400 cursor-pointer"
              title="مسح السجل"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder="تصفية سجل التشخيص..."
            className="w-full h-8 pr-8 pl-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-[11px] text-white placeholder:text-neutral-500"
          />
        </div>

        <div className="max-h-48 overflow-y-auto rounded-lg border border-white/8 bg-black p-2 space-y-1 font-mono text-[10px] leading-relaxed">
          {filteredLogs.length === 0 ? (
            <div className="text-neutral-600 text-center py-4">لا توجد سجلات مطابقة.</div>
          ) : (
            filteredLogs.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2">
                <span className="text-neutral-500 tabular-nums shrink-0">{entry.ts}</span>
                <span
                  className={
                    entry.level === 'error'
                      ? 'text-red-400'
                      : entry.level === 'warn'
                        ? 'text-amber-300'
                        : entry.level === 'success'
                          ? 'text-emerald-400'
                          : 'text-neutral-300'
                  }
                >
                  {entry.message}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
