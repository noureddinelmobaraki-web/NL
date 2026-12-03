/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mode 5: Audio Export & Mastering Panel —
 * Instant Local Client-Side Export (WAV 16/24-bit, MP3 128-320 kbps, M4A/AAC, WebM/Opus)
 * + On-Demand Stealth Cloud Audio DSP Card (for large files, long tracks, heavy videos, or FLAC).
 */

import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import { shouldSuggestCloudAudioDsp } from '../audioCloudClient';
import type {
  AudioCloudJobState,
  AudioExportFormat,
  AudioExportOptions,
  AudioSelectionRange,
  AudioSourceMeta,
} from '../audioEdit.types';
import type { OfflineRenderResult } from '../audioRenderEngine';

export interface AudioExportPanelProps {
  sourceMeta: AudioSourceMeta | null;
  selection: AudioSelectionRange | null;
  exportOptions: AudioExportOptions;
  isExporting: boolean;
  exportProgress: number;
  exportStage: string;
  lastExport: (OfflineRenderResult & { objectUrl: string }) | null;
  cloudJob: AudioCloudJobState;
  isCloudBusy: boolean;
  isAdminUser: boolean;
  onChangeExportOptions: (patch: Partial<AudioExportOptions>) => void;
  onStartLocalExport: () => void;
  onCancelLocalExport: () => void;
  onStartCloudRender: () => void;
  onCancelCloudRender: () => void;
  onResetCloudJob: () => void;
}

const FORMAT_CARDS: Array<{
  id: AudioExportFormat;
  label: string;
  sub: string;
  cloudOnly?: boolean;
}> = [
  { id: 'mp3', label: 'MP3', sub: '128–320 kbps · توافق شامل' },
  { id: 'wav16', label: 'WAV 16-bit', sub: 'غير مضغوط · جودة CD' },
  { id: 'wav24', label: 'WAV 24-bit', sub: 'ماستر استوديو احترافي' },
  { id: 'm4a', label: 'M4A / AAC', sub: 'خفيف وعالي النقاء' },
  { id: 'webm', label: 'WebM / Opus', sub: 'بث ويب فائق الكفاءة' },
  { id: 'flac', label: 'FLAC', sub: 'ضغط بدون فقد (سحابي)', cloudOnly: true },
];

function fmtElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const AudioExportPanel: React.FC<AudioExportPanelProps> = ({
  sourceMeta,
  selection,
  exportOptions,
  isExporting,
  exportProgress,
  exportStage,
  lastExport,
  cloudJob,
  isCloudBusy,
  isAdminUser,
  onChangeExportOptions,
  onStartLocalExport,
  onCancelLocalExport,
  onStartCloudRender,
  onCancelCloudRender,
  onResetCloudJob,
}) => {
  const hasSelection = selection !== null && selection.endSec - selection.startSec >= 0.05;
  const cloudSuggestion = shouldSuggestCloudAudioDsp(sourceMeta, exportOptions.format);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
      {/* Left: Format & Local Instant Export */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white flex items-center gap-1.5">
            <Download className="w-4 h-4 text-lime-300" />
            <span>إعدادات التصدير المحلي الفوري</span>
          </h3>
          <span className="text-[10px] text-lime-300">معالجة مباشرة داخل جهازك</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {FORMAT_CARDS.map((fmt) => {
            const active = exportOptions.format === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onChangeExportOptions({ format: fmt.id })}
                className={`rounded-lg border p-2 text-right transition-all cursor-pointer ${
                  active
                    ? 'border-lime-300/70 bg-lime-400/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-neutral-200 hover:bg-white/[0.08]'
                }`}
              >
                <div className="font-bold text-[11px]">{fmt.label}</div>
                <div className="text-[9.5px] text-neutral-400 mt-0.5">{fmt.sub}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(exportOptions.format === 'mp3' || exportOptions.format === 'm4a') && (
            <label className="space-y-1">
              <span className="text-[10px] text-neutral-400">معدل البت</span>
              <select
                value={exportOptions.mp3BitrateKbps}
                onChange={(e) =>
                  onChangeExportOptions({
                    mp3BitrateKbps: Number(e.target.value) as 128 | 192 | 256 | 320,
                  })
                }
                className="w-full h-8 px-2 rounded-lg border border-white/15 bg-black/65 text-white font-mono"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps</option>
              </select>
            </label>
          )}

          <label className="space-y-1">
            <span className="text-[10px] text-neutral-400">تردد العينات</span>
            <select
              value={exportOptions.sampleRate}
              onChange={(e) =>
                onChangeExportOptions({ sampleRate: Number(e.target.value) as 44100 | 48000 })
              }
              className="w-full h-8 px-2 rounded-lg border border-white/15 bg-black/65 text-white font-mono"
            >
              <option value={44100}>44.1 kHz</option>
              <option value={48000}>48 kHz</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[10px] text-neutral-400">القنوات</span>
            <select
              value={exportOptions.channels}
              onChange={(e) =>
                onChangeExportOptions({ channels: e.target.value as 'stereo' | 'mono' })
              }
              className="w-full h-8 px-2 rounded-lg border border-white/15 bg-black/65 text-white"
            >
              <option value="stereo">ستيريو (Stereo)</option>
              <option value="mono">أحادي (Mono)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[10px] text-neutral-400">النطاق</span>
            <select
              value={exportOptions.range}
              onChange={(e) =>
                onChangeExportOptions({ range: e.target.value as 'full' | 'selection' })
              }
              className="w-full h-8 px-2 rounded-lg border border-white/15 bg-black/65 text-white"
            >
              <option value="full">المسار بالكامل</option>
              <option value="selection" disabled={!hasSelection}>
                التحديد فقط
              </option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={exportOptions.filename}
            onChange={(e) => onChangeExportOptions({ filename: e.target.value })}
            placeholder="اسم الملف الصوتي..."
            className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-white/15 bg-black/60 text-white placeholder:text-neutral-500"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={exportOptions.normalize}
              onChange={(e) => onChangeExportOptions({ normalize: e.target.checked })}
              className="accent-lime-400"
            />
            <span>توحيد القمم (-1 dBFS)</span>
          </label>
        </div>

        {/* Local Export Button / Progress */}
        {!isExporting ? (
          <button
            type="button"
            disabled={exportOptions.format === 'flac'}
            onClick={onStartLocalExport}
            className="w-full h-10 rounded-xl bg-lime-300 text-black font-bold hover:bg-lime-200 transition-colors disabled:opacity-45 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>
              {exportOptions.format === 'flac'
                ? 'صيغة FLAC متاحة عبر المعالجة السحابية ←'
                : 'تصدير وتنزيل فوري من المتصفح'}
            </span>
          </button>
        ) : (
          <div className="rounded-xl border border-lime-300/30 bg-black/55 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-lime-200 font-semibold">{exportStage}</span>
              <span className="font-mono font-bold text-white tabular-nums">{exportProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-lime-300 to-cyan-300 transition-all duration-150"
                style={{ width: `${Math.max(4, exportProgress)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelLocalExport}
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg border border-red-400/35 bg-red-500/15 text-red-200 text-[11px] font-semibold cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>إلغاء التصدير</span>
            </button>
          </div>
        )}

        {/* Completed Local Export Inline Preview & Download */}
        {lastExport && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/[0.08] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-emerald-200 truncate">{lastExport.filename}</span>
              <span className="font-mono text-neutral-300 shrink-0 tabular-nums">
                {lastExport.sizeMb.toFixed(2)} MB · {lastExport.durationSec.toFixed(1)}ث
              </span>
            </div>
            <audio controls src={lastExport.objectUrl} className="w-full h-9" />
            <a
              href={lastExport.objectUrl}
              download={lastExport.filename}
              className="w-full h-9 rounded-lg bg-white text-black font-bold inline-flex items-center justify-center gap-1.5 hover:bg-neutral-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>حفظ الملف الصوتي ({lastExport.filename})</span>
            </a>
          </div>
        )}
      </div>

      {/* Right: Optional On-Demand Cloud Audio DSP Mastering */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-bold text-white flex items-center gap-1.5">
              <Cloud className="w-4 h-4 text-cyan-300" />
              <span>معالجة سحابية احترافية (عند الحاجة)</span>
            </h3>
            <p className="text-[11px] text-neutral-300/85 mt-0.5 leading-relaxed">
              تُستخدم اختيارياً للملفات الضخمة (+30 MB)، التسجيلات الطويلة (+15 دقيقة)، استخراج صوت الفيديو الكبير، أو تصدير FLAC بجودة الاستوديو.
            </p>
          </div>
          {cloudSuggestion.recommended && (
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-cyan-300/40 bg-cyan-400/15 text-[10px] font-bold text-cyan-200">
              <Sparkles className="w-3 h-3" />
              <span>موصى به</span>
            </span>
          )}
        </div>

        {cloudSuggestion.reason && (
          <div className="rounded-lg border border-cyan-300/30 bg-cyan-400/[0.08] px-3 py-2 text-[11px] text-cyan-100">
            {cloudSuggestion.reason}
          </div>
        )}

        {(cloudJob.state === 'idle' ||
          cloudJob.state === 'failed' ||
          cloudJob.state === 'cancelled') && (
          <button
            type="button"
            disabled={isCloudBusy || isExporting || !sourceMeta}
            onClick={onStartCloudRender}
            className="w-full h-10 rounded-xl border border-cyan-300/45 bg-cyan-400/15 text-cyan-50 font-bold hover:bg-cyan-400/25 transition-colors disabled:opacity-45 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Cloud className="w-4 h-4 text-cyan-300" />
            <span>بدء المعالجة السحابية الاحترافية</span>
          </button>
        )}

        {(cloudJob.state === 'uploading' ||
          cloudJob.state === 'queued' ||
          cloudJob.state === 'rendering') && (
          <div className="rounded-xl border border-white/15 bg-black/55 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-white font-bold">
                <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
                <span>
                  {cloudJob.isReconnecting
                    ? 'جارٍ إعادة الاتصال تلقائياً...'
                    : cloudJob.liveStageDetail || cloudJob.stageLabel}
                </span>
              </div>
              <div className="flex items-center gap-1 font-mono text-neutral-300 tabular-nums">
                <Clock className="w-3 h-3" />
                <span>{fmtElapsed(cloudJob.elapsedSec)}</span>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-cyan-300 via-white to-lime-300 transition-all duration-500"
                style={{ width: `${Math.max(5, Math.min(100, cloudJob.progress))}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              {isAdminUser && cloudJob.jobId ? (
                <span dir="ltr" className="text-[10px] font-mono text-neutral-400 truncate max-w-[60%]">
                  job={cloudJob.jobId}
                  {cloudJob.githubRunId ? ` · run=${cloudJob.githubRunId}` : ''}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-white tabular-nums">
                  {Math.round(cloudJob.progress)}%
                </span>
              )}
              <button
                type="button"
                disabled={cloudJob.isCancelling}
                onClick={onCancelCloudRender}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-red-400/35 bg-red-500/15 text-red-100 text-[11px] font-semibold hover:bg-red-500/25 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{cloudJob.isCancelling ? 'جارٍ الإلغاء...' : 'إلغاء المعالجة'}</span>
              </button>
            </div>
          </div>
        )}

        {cloudJob.state === 'completed' && cloudJob.streamUrl && cloudJob.downloadUrl && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/[0.08] p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-emerald-200 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>الملف الصوتي جاهز من السحابة</span>
              </span>
              <span className="font-mono text-neutral-300 tabular-nums">
                {fmtElapsed(cloudJob.elapsedSec)}
              </span>
            </div>
            <audio controls preload="metadata" src={cloudJob.streamUrl} className="w-full h-9" />
            <div className="flex items-center gap-2">
              <a
                href={cloudJob.downloadUrl}
                download={cloudJob.filename || 'NL_Audio_Master.mp3'}
                className="flex-1 h-9 rounded-lg bg-white text-black font-bold inline-flex items-center justify-center gap-1.5 hover:bg-neutral-200 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  تنزيل النسخة الأصلية{cloudJob.sizeMb > 0 ? ` (${cloudJob.sizeMb.toFixed(1)} MB)` : ''}
                </span>
              </a>
              <button
                type="button"
                onClick={onResetCloudJob}
                className="h-9 px-3 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {cloudJob.state === 'failed' && cloudJob.error && (
          <div className="rounded-xl border border-red-400/35 bg-red-500/10 p-3 space-y-1.5">
            <div className="flex items-start gap-2 text-[11px] text-red-100">
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{cloudJob.error}</span>
            </div>
            {isAdminUser && cloudJob.adminDiagnostic && (
              <div dir="ltr" className="rounded bg-black/60 p-2 font-mono text-[10px] text-red-200 break-all">
                {cloudJob.adminDiagnostic}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
