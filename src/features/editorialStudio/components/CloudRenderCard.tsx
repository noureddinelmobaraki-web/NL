import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react';
import type { CloudRenderJobState } from '../hooks/useRenderController';
import type { ExportConfig } from '../types/editorial.types';

export interface CloudRenderCardProps {
  cloudJob: CloudRenderJobState;
  isCloudBusy: boolean;
  isLocalRendering: boolean;
  exportConfig: ExportConfig;
  hasLyrics: boolean;
  isAdminUser: boolean;
  onPatchExport?: (patch: Partial<ExportConfig>) => void;
  onStartCloudFullRender: () => void;
  onStartCloudTrialRender: () => void;
  onCancelCloudRender: () => void;
  onResetCloudJob: () => void;
}

const CLOUD_STAGES: ReadonlyArray<{ label: string; minProgress: number }> = [
  { label: 'تجهيز الملفات', minProgress: 0 },
  { label: 'رندرة الإطارات المتوازية', minProgress: 25 },
  { label: 'دمج الصوت عالي الجودة', minProgress: 82 },
  { label: 'الفيديو جاهز للتنزيل', minProgress: 100 },
];

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const CloudRenderCard: React.FC<CloudRenderCardProps> = ({
  cloudJob,
  isCloudBusy,
  isLocalRendering,
  exportConfig,
  hasLyrics,
  isAdminUser,
  onPatchExport,
  onStartCloudFullRender,
  onStartCloudTrialRender,
  onCancelCloudRender,
  onResetCloudJob,
}) => {
  const isNonStandardAspect =
    exportConfig.preset === 'shorts_1080x1920' ||
    exportConfig.preset === 'square_1080x1080' ||
    exportConfig.preset === 'custom';

  const activeCloudCodec = exportConfig.cloudVideoCodec === 'h264' ? 'h264' : 'hevc';
  const disabledButtons = isCloudBusy || isLocalRendering || !hasLyrics;

  const framesDisplay =
    cloudJob.frame !== null && cloudJob.totalFrames !== null && cloudJob.totalFrames > 0
      ? `${cloudJob.frame} / ${cloudJob.totalFrames}`
      : cloudJob.frame !== null && cloudJob.frame > 0
        ? `${cloudJob.frame}`
        : 'جارٍ الحساب...';

  const speedDisplay =
    cloudJob.currentFps !== null && cloudJob.currentFps > 0
      ? `${cloudJob.currentFps.toFixed(1)} إطار/ث`
      : 'جارٍ القياس...';

  const slicesDisplay =
    cloudJob.slices !== null && cloudJob.slices > 1
      ? cloudJob.slices >= 11
        ? `المعالجة الذكية: ${cloudJob.slices} مساراً متوازياً`
        : `المعالجة الذكية: ${cloudJob.slices} مسارات متوازية`
      : cloudJob.slices === 1
        ? 'مسار مباشر (1)'
        : 'توزيع ذكي تلقائي...';

  return (
    <section className="rounded-2xl border border-white/18 bg-white/[0.04] backdrop-blur-md p-4 space-y-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-white font-bold text-xs">
            <Cloud className="w-4 h-4 text-sky-300" />
            <span>التصدير السحابي فائق الجودة (موصى به)</span>
          </div>
          <p className="text-[11px] text-neutral-300 leading-relaxed">
            معالجة متوازية عالية الدقة تحافظ على كافة تفاصيل الزجاج السائل، الوهج، والخطوط العربية بأقصى ثبات.
          </p>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-[10px] font-semibold text-sky-200">
          <Sparkles className="w-3 h-3" />
          <span>جودة الاستوديو</span>
        </span>
      </div>

      {/* Non-16:9 Notice */}
      {isNonStandardAspect && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 flex items-start gap-2 text-[11px] text-amber-100">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" />
          <span>
            تلميح الأبعاد ({exportConfig.width}×{exportConfig.height}): ستُطبَّق أبعادك المختارة داخل إعدادات التصدير، ولأفضل توازن مع القالب السينمائي الجانبي يُفضَّل مقاس 16:9 (1080p أو 4K).
          </span>
        </div>
      )}

      {/* Cloud Video Codec Selector (H.265 HEVC default vs H.264) */}
      {(cloudJob.state === 'idle' ||
        cloudJob.state === 'failed' ||
        cloudJob.state === 'cancelled') && (
        <div className="space-y-2.5">
          {onPatchExport && (
            <div className="rounded-xl border border-white/12 bg-black/40 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-1 text-[10px]">
                <span className="font-semibold text-neutral-300">ترميز النسخة الأصلية (Master Codec)</span>
                <span className="text-sky-300/90 tabular-nums">توزيع ذكي تلقائي (1–12 مساراً)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" role="radiogroup" aria-label="ترميز الفيديو السحابي">
                <button
                  type="button"
                  role="radio"
                  aria-checked={activeCloudCodec === 'hevc'}
                  disabled={isCloudBusy || isLocalRendering}
                  onClick={() => onPatchExport({ cloudVideoCodec: 'hevc' })}
                  className={`rounded-lg border px-2.5 py-2 text-right transition-all cursor-pointer disabled:opacity-50 ${
                    activeCloudCodec === 'hevc'
                      ? 'border-sky-300/55 bg-sky-400/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="text-[11px] font-bold">H.265 HEVC</div>
                  <div className="text-[10px] text-neutral-300/90 leading-snug">
                    ضغط استوديو فائق — حجم أصغر ~50% بنفس الجودة
                  </div>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={activeCloudCodec === 'h264'}
                  disabled={isCloudBusy || isLocalRendering}
                  onClick={() => onPatchExport({ cloudVideoCodec: 'h264' })}
                  className={`rounded-lg border px-2.5 py-2 text-right transition-all cursor-pointer disabled:opacity-50 ${
                    activeCloudCodec === 'h264'
                      ? 'border-sky-300/55 bg-sky-400/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="text-[11px] font-bold">H.264</div>
                  <div className="text-[10px] text-neutral-300/90 leading-snug">
                    توافق كلاسيكي شامل مع كافة الأجهزة القديمة
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Primary Cloud CTA Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              data-nl-action="sub.start-cloud-render"
              disabled={disabledButtons}
              onClick={onStartCloudFullRender}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-all disabled:opacity-45 cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>رندرة سحابية حقيقية (جودة استوديو)</span>
            </button>

            <button
              type="button"
              data-nl-action="sub.start-trial-render"
              disabled={disabledButtons}
              onClick={onStartCloudTrialRender}
              className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-white/20 bg-white/[0.06] text-white font-semibold text-xs hover:bg-white/[0.12] transition-all disabled:opacity-45 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-sky-300" />
              <span>معاينة سحابية سريعة (30 ثانية)</span>
            </button>
          </div>
        </div>
      )}

      {/* Active Liquid Glass Progress State */}
      {(cloudJob.state === 'uploading' ||
        cloudJob.state === 'queued' ||
        cloudJob.state === 'rendering') && (
        <div className="rounded-xl border border-white/15 bg-black/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Loader2 className="w-4 h-4 text-sky-300 animate-spin" />
              <span>جارٍ الرندرة السحابية بجودة الاستوديو...</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-neutral-300 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-neutral-400" />
              <span>{formatElapsed(cloudJob.elapsedSec)}</span>
            </div>
          </div>

          {/* Progress Track */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-sky-200 font-semibold truncate">
                {cloudJob.isReconnecting
                  ? 'جارٍ إعادة الاتصال تلقائياً...'
                  : cloudJob.liveStageDetail || cloudJob.stageLabel}
              </span>
              <span className="text-white font-bold tabular-nums shrink-0">
                {Math.round(cloudJob.progress)}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-sky-300 via-white to-sky-200 transition-all duration-500"
                style={{ width: `${Math.max(4, Math.min(100, cloudJob.progress))}%` }}
              />
            </div>
          </div>

          {/* Live Telemetry Strip (3 compact Glass pills) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10px] tabular-nums">
            <div className="rounded-lg border border-white/12 bg-white/[0.04] backdrop-blur-sm px-2.5 py-1.5 flex items-center justify-between sm:block">
              <span className="text-neutral-400">الإطارات: </span>
              <span className="text-white font-semibold">{framesDisplay}</span>
            </div>
            <div className="rounded-lg border border-white/12 bg-white/[0.04] backdrop-blur-sm px-2.5 py-1.5 flex items-center justify-between sm:block">
              <span className="text-neutral-400">السرعة: </span>
              <span className="text-white font-semibold">{speedDisplay}</span>
            </div>
            <div className="rounded-lg border border-white/12 bg-white/[0.04] backdrop-blur-sm px-2.5 py-1.5 flex items-center justify-between sm:block">
              <span className="text-neutral-400">المعالجة: </span>
              <span className="text-white font-semibold">{slicesDisplay}</span>
            </div>
          </div>

          {/* Stage Checkpoints */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
            {CLOUD_STAGES.map((stage) => {
              const reached =
                cloudJob.progress >= stage.minProgress && stage.minProgress < 100
                  ? true
                  : cloudJob.progress >= stage.minProgress;
              const isCurrent = cloudJob.stageLabel === stage.label;
              return (
                <div
                  key={stage.label}
                  className={`rounded-lg border px-2 py-1.5 text-[10px] text-center transition-colors ${
                    isCurrent
                      ? 'border-sky-300/50 bg-sky-300/15 text-white font-bold'
                      : reached
                        ? 'border-white/20 bg-white/[0.06] text-neutral-200'
                        : 'border-white/8 bg-black/30 text-neutral-500'
                  }`}
                >
                  {stage.label}
                </div>
              );
            })}
          </div>

          {/* Real Server-Side Cancel Action */}
          <div className="flex items-center justify-between gap-2 pt-1">
            {isAdminUser && cloudJob.jobId ? (
              <span
                dir="ltr"
                className="text-[10px] font-mono text-neutral-400 truncate max-w-[60%]"
              >
                job={cloudJob.jobId}
                {cloudJob.githubRunId ? ` · run=${cloudJob.githubRunId}` : ''}
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              disabled={cloudJob.isCancelling}
              onClick={onCancelCloudRender}
              aria-label="إلغاء العملية"
              className="inline-flex items-center justify-center gap-1.5 h-11 lg:h-8 px-3 rounded-full border border-red-400/35 bg-red-500/15 backdrop-blur-sm text-red-100 font-semibold text-[11px] hover:bg-red-500/25 transition-colors disabled:opacity-55 cursor-pointer"
            >
              {cloudJob.isCancelling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-red-300" />
              )}
              <span>{cloudJob.isCancelling ? 'جارٍ الإلغاء...' : 'إلغاء العملية'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Neutral Notice When Cancelled */}
      {cloudJob.state === 'cancelled' && (
        <div className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-neutral-200">
          <div className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
            <span>تم إلغاء المعالجة السحابية.</span>
          </div>
          <button
            type="button"
            onClick={onResetCloudJob}
            className="text-[10px] text-neutral-400 underline hover:text-white shrink-0 cursor-pointer"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Completed Result: Lightweight Fast-Start Video Preview + Full Master MP4 Download */}
      {cloudJob.state === 'completed' && cloudJob.previewUrl && cloudJob.downloadUrl && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>الفيديو جاهز للتنزيل</span>
            </div>
            <span className="text-[11px] text-neutral-300 tabular-nums">
              {formatElapsed(cloudJob.elapsedSec)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>
                  معاينة فورية خفيفة للبث
                  {cloudJob.previewSizeMb > 0 ? ` · ${cloudJob.previewSizeMb.toFixed(1)} MB` : ''}
                </span>
              </span>
            </div>

            <video
              controls
              preload="metadata"
              playsInline
              src={cloudJob.previewUrl}
              className="w-full rounded-xl border border-white/15 bg-black aspect-video max-h-64 object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={cloudJob.downloadUrl}
              download={cloudJob.filename || 'editorial-studio.mp4'}
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 h-11 lg:h-10 px-4 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {cloudJob.sizeMb > 0
                  ? `تنزيل النسخة الأصلية (Master MP4 · ${cloudJob.sizeMb.toFixed(1)} MB)`
                  : 'تنزيل النسخة الأصلية (Master MP4)'}
              </span>
            </a>

            <button
              type="button"
              onClick={onResetCloudJob}
              className="inline-flex items-center justify-center gap-1.5 h-11 lg:h-10 px-3 rounded-xl border border-white/20 bg-white/[0.05] text-xs text-neutral-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إخفاء / رندرة جديدة</span>
            </button>
          </div>
        </div>
      )}

      {/* Failed State (Clean Arabic for users + Admin-only diagnostic) */}
      {cloudJob.state === 'failed' && cloudJob.error && (
        <div className="rounded-xl border border-red-400/35 bg-red-500/10 p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 text-[11px] text-red-100">
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{cloudJob.error}</span>
            </div>
            <button
              type="button"
              onClick={onResetCloudJob}
              className="text-[10px] text-red-200 underline hover:text-white shrink-0 cursor-pointer"
            >
              إخفاء
            </button>
          </div>
          {isAdminUser && (cloudJob.adminDiagnostic || cloudJob.jobId) && (
            <div
              dir="ltr"
              className="rounded-lg border border-red-400/20 bg-black/60 p-2 font-mono text-[10px] text-red-200/90 break-all space-y-0.5"
            >
              {cloudJob.jobId && (
                <div>
                  job={cloudJob.jobId}
                  {cloudJob.githubRunId ? ` · run=${cloudJob.githubRunId}` : ''}
                </div>
              )}
              {cloudJob.adminDiagnostic && <div>{cloudJob.adminDiagnostic}</div>}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
