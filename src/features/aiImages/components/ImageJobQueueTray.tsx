/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ImageJobQueueTray — Compact docked/floating non-blocking multi-job queue tray
 * - Live exact timer (0.0s) for running & cutting_bg jobs
 * - Collapsible summary pill with live active & completed counters
 * - Role-aware diagnostics (clean friendly error for regular users; expandable
 *   provider-by-provider admin technical breakdown for isAdmin users)
 * - 1-click Cancel, Retry, Open in Viewer, Download, and Reuse Prompt
 */

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  Layers,
  Loader2,
  RefreshCw,
  Scissors,
  Shield,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { ImageGenerationJob } from '../aiImagesTypes';
import { FRIENDLY_TRY_ANOTHER_MODEL_ERROR } from '../aiImagesClient';

export interface ImageJobQueueTrayProps {
  jobs: readonly ImageGenerationJob[];
  isAdminUser: boolean;
  onCancelJob: (jobId: string) => void;
  onRetryJob: (job: ImageGenerationJob) => void;
  onOpenJobInViewer: (job: ImageGenerationJob) => void;
  onDownloadJob: (job: ImageGenerationJob) => void;
  onReusePrompt: (prompt: string) => void;
  onDismissJob: (jobId: string) => void;
  onClearFinished: () => void;
}

export function summarizeJobQueueCounts(jobs: readonly ImageGenerationJob[]): {
  activeCount: number;
  doneCount: number;
  errorCount: number;
  cancelledCount: number;
} {
  let activeCount = 0;
  let doneCount = 0;
  let errorCount = 0;
  let cancelledCount = 0;
  for (const j of jobs) {
    if (j.status === 'running' || j.status === 'cutting_bg') activeCount += 1;
    else if (j.status === 'done') doneCount += 1;
    else if (j.status === 'error') errorCount += 1;
    else if (j.status === 'cancelled') cancelledCount += 1;
  }
  return { activeCount, doneCount, errorCount, cancelledCount };
}

function countWaitingJobs(jobs: readonly ImageGenerationJob[]): number {
  let count = 0;
  for (const j of jobs) {
    if (j.status === 'queued' || j.status === 'cooldown') count += 1;
  }
  return count;
}

function getStatusBadgeMeta(
  status: ImageGenerationJob['status'],
  cooldownRemainingSec?: number,
  queuePosition?: number,
  liveStageAr?: string,
): {
  labelAr: string;
  className: string;
} {
  switch (status) {
    case 'queued':
      return {
        labelAr:
          typeof queuePosition === 'number' && queuePosition > 0
            ? `في الطابور (#${queuePosition})...`
            : 'في قائمة الانتظار',
        className: 'border-white/20 bg-white/[0.06] text-zinc-200',
      };
    case 'cooldown':
      return {
        labelAr:
          typeof cooldownRemainingSec === 'number' && cooldownRemainingSec > 0
            ? `انتظار تجهيز الموديل: ${cooldownRemainingSec} ث`
            : 'انتظار تجهيز الموديل...',
        className: 'border-amber-400/40 bg-amber-950/50 text-amber-200',
      };
    case 'running':
      return {
        labelAr: liveStageAr || 'جاري التوليد...',
        className: 'border-white/30 bg-white/10 text-white',
      };
    case 'cutting_bg':
      return {
        labelAr: 'جاري تفريغ الخلفية...',
        className: 'border-white/30 bg-white/10 text-zinc-100',
      };
    case 'done':
      return {
        labelAr: 'مكتمل',
        className: 'border-white/25 bg-white text-black',
      };
    case 'error':
      return {
        labelAr: 'فشل',
        className: 'border-red-500/50 bg-red-950/80 text-red-200',
      };
    case 'cancelled':
      return {
        labelAr: 'ملغى',
        className: 'border-white/15 bg-zinc-900 text-zinc-400',
      };
  }
}

export const ImageJobQueueTray: React.FC<ImageJobQueueTrayProps> = ({
  jobs,
  isAdminUser,
  onCancelJob,
  onRetryJob,
  onOpenJobInViewer,
  onDownloadJob,
  onReusePrompt,
  onDismissJob,
  onClearFinished,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [expandedAdminJobIds, setExpandedAdminJobIds] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => summarizeJobQueueCounts(jobs), [jobs]);
  const waitingCount = useMemo(() => countWaitingJobs(jobs), [jobs]);

  if (jobs.length === 0) return null;

  const hasFinished = counts.doneCount + counts.errorCount + counts.cancelledCount > 0;

  const summarySegments: string[] = [];
  if (counts.activeCount > 0) summarySegments.push(`${counts.activeCount} قيد التنفيذ`);
  if (waitingCount > 0) summarySegments.push(`${waitingCount} بالانتظار`);
  if (counts.doneCount > 0) summarySegments.push(`${counts.doneCount} مكتملة`);
  if (counts.errorCount > 0) summarySegments.push(`${counts.errorCount} فشلت`);
  if (counts.cancelledCount > 0 && summarySegments.length === 0) {
    summarySegments.push(`${counts.cancelledCount} ملغاة`);
  }

  const toggleAdminReport = (jobId: string) => {
    setExpandedAdminJobIds((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
  };

  return (
    <aside
      dir="rtl"
      aria-label="قائمة مهام توليد الصور"
      className="fixed bottom-4 left-4 z-40 w-[calc(100vw-2rem)] max-w-md overflow-hidden rounded-2xl border border-white/20 bg-[#09090b]/95 text-white shadow-[0_24px_65px_rgba(0,0,0,0.95)] backdrop-blur-xl"
    >
      {/* Compact Header / Toggle Pill */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-black/80 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-right"
          aria-expanded={isExpanded}
        >
          {counts.activeCount > 0 ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white" />
          ) : waitingCount > 0 ? (
            <Clock className="h-4 w-4 shrink-0 text-amber-300" />
          ) : counts.errorCount > 0 && counts.doneCount === 0 ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Layers className="h-4 w-4 shrink-0 text-white" />
          )}
          <span className="text-xs font-bold text-white">
            المهام ({summarySegments.join(' • ')})
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          {hasFinished && isExpanded && (
            <button
              type="button"
              onClick={onClearFinished}
              className="rounded-lg border border-white/15 bg-black px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-white/35 hover:text-white"
            >
              مسح المكتمل
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="rounded-lg p-1 text-zinc-300 transition hover:bg-white/10 hover:text-white"
            aria-label={isExpanded ? 'طي نافذة المهام' : 'توسيع نافذة المهام'}
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Compact Job Cards */}
      {isExpanded && (
        <div className="max-h-[58vh] space-y-2.5 overflow-y-auto p-3">
          {jobs.map((job) => {
            const isActive = job.status === 'running' || job.status === 'cutting_bg';
            const isWaiting = job.status === 'queued' || job.status === 'cooldown';
            const badge = getStatusBadgeMeta(
              job.status,
              job.cooldownRemainingSec,
              job.queuePosition,
              job.liveStageAr,
            );
            const secStr = `${(Math.max(0, job.elapsedMs) / 1000).toFixed(1)}s`;
            const isAdminReportOpen = Boolean(expandedAdminJobIds[job.id]);
            const hasAdminDetails =
              isAdminUser &&
              (Boolean(job.adminDetail) ||
                (Array.isArray(job.adminAttempts) && job.adminAttempts.length > 0));

            return (
              <div
                key={job.id}
                className={`rounded-xl border p-3 transition ${
                  job.status === 'error'
                    ? 'border-red-500/40 bg-red-950/30'
                    : isActive
                      ? 'border-white/30 bg-black/90'
                      : isWaiting
                        ? 'border-amber-400/25 bg-black/80'
                        : 'border-white/12 bg-black/75'
                }`}
              >
                {/* Row 1: Model name + Exact Live Timer + Status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span dir="auto" className="truncate text-xs font-bold text-white">
                      {job.modelName}
                    </span>
                    {job.transparentBg && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-white/20 bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-semibold text-zinc-200">
                        <Scissors className="h-2.5 w-2.5" />
                        <span>PNG شفاف</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isWaiting && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-300">
                        <Clock className="h-3 w-3 text-zinc-400" />
                        <span dir="ltr">{secStr}</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {isActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                      {isWaiting && <Clock className="h-2.5 w-2.5" />}
                      {job.status === 'done' && <CheckCircle2 className="h-2.5 w-2.5" />}
                      <span>{badge.labelAr}</span>
                    </span>
                    {isWaiting ? (
                      <button
                        type="button"
                        onClick={() => onCancelJob(job.id)}
                        className="rounded p-0.5 text-zinc-400 transition hover:bg-white/15 hover:text-white"
                        aria-label="إلغاء المهمة المنتظرة"
                        title="إلغاء المهمة"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : !isActive ? (
                      <button
                        type="button"
                        onClick={() => onDismissJob(job.id)}
                        className="rounded p-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                        aria-label="إزالة المهمة من القائمة"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Prompt snippet */}
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-300">
                  {job.prompt}
                </p>

                {/* Waiting / Cooldown Banner + Cancel */}
                {isWaiting && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
                    <span className="text-[10px] text-zinc-300">
                      {job.status === 'cooldown' &&
                      typeof job.cooldownRemainingSec === 'number' &&
                      job.cooldownRemainingSec > 0
                        ? `انتظار تجهيز الموديل: ${job.cooldownRemainingSec} ث (فترة تهدئة لحماية نفس الموديل)`
                        : 'بانتظار دور الموديل أو توفر قناة تنفيذ متوازية...'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCancelJob(job.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/20 bg-black px-2 py-0.5 text-[10px] font-bold text-zinc-200 transition hover:border-white hover:bg-white hover:text-black"
                    >
                      <X className="h-3 w-3" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                )}

                {/* Active Progress + Cancel */}
                {isActive && (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full border border-white/10 bg-zinc-900">
                      <div
                        className="h-full animate-pulse rounded-full bg-white transition-all duration-300"
                        style={{
                          width: job.status === 'cutting_bg' ? '88%' : '58%',
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onCancelJob(job.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/25 bg-black px-2.5 py-1 text-[10px] font-bold text-white transition hover:border-white hover:bg-white hover:text-black"
                    >
                      <XCircle className="h-3 w-3" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                )}

                {/* Completed Output Preview + Actions */}
                {job.status === 'done' && (
                  <div className="mt-2.5 flex items-center gap-3">
                    {job.previewUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenJobInViewer(job)}
                        className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/20 ${
                          job.cutoutSucceeded
                            ? 'bg-[radial-gradient(#3f3f46_1px,transparent_1px)] [background-size:8px_8px] bg-zinc-900'
                            : 'bg-black'
                        }`}
                        aria-label="فتح الصورة في المسرح"
                      >
                        <img
                          src={job.previewUrl}
                          alt={job.prompt}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                        {typeof job.seed === 'number' && job.seed > 0 && (
                          <span dir="ltr" className="font-mono text-zinc-300">
                            Seed #{job.seed}
                          </span>
                        )}
                        <span dir="ltr" className="font-mono">
                          {job.width}×{job.height}
                        </span>
                        {isAdminUser && job.usedProvider && (
                          <span
                            dir="ltr"
                            className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-semibold text-zinc-200"
                          >
                            {job.usedProvider}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenJobInViewer(job)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-black transition hover:bg-zinc-200"
                        >
                          <Eye className="h-3 w-3" />
                          <span>عرض</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadJob(job)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-black px-2 py-1 text-[10px] font-semibold text-white transition hover:border-white/40 hover:bg-white/10"
                        >
                          <Download className="h-3 w-3" />
                          <span>تحميل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReusePrompt(job.prompt)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-white/35 hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                          <span>نسخ الوصف</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Failed State (Role-Aware) */}
                {job.status === 'error' && (
                  <div className="mt-2 space-y-2">
                    <p className="text-[11px] font-medium leading-relaxed text-red-100">
                      {job.userError || FRIENDLY_TRY_ANOTHER_MODEL_ERROR}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onRetryJob(job)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-black px-2.5 py-1 text-[10px] font-bold text-white transition hover:border-white hover:bg-white hover:text-black"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>إعادة المحاولة</span>
                      </button>

                      {hasAdminDetails && (
                        <button
                          type="button"
                          onClick={() => toggleAdminReport(job.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-black/70 px-2 py-1 text-[10px] font-semibold text-red-200 transition hover:border-red-300 hover:text-white"
                        >
                          <Shield className="h-3 w-3" />
                          <span>تقرير الأدمن التقني</span>
                          {isAdminReportOpen ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>

                    {hasAdminDetails && isAdminReportOpen && (
                      <div
                        dir="ltr"
                        className="mt-2 space-y-1.5 rounded-lg border border-red-500/35 bg-black/90 p-2.5 text-left font-mono text-[10px] text-zinc-200"
                      >
                        {job.adminAttempts && job.adminAttempts.length > 0 ? (
                          <div className="space-y-1">
                            {job.adminAttempts.map((att, idx) => (
                              <div
                                key={`${job.id}_att_${idx}`}
                                className="rounded border border-white/10 bg-zinc-950 px-2 py-1"
                              >
                                <div className="flex items-center justify-between gap-2 font-bold text-white">
                                  <span>{att.provider}</span>
                                  <span className="text-red-300">
                                    {att.status ? `HTTP ${att.status}` : 'ERR'}
                                    {typeof att.elapsedMs === 'number'
                                      ? ` • ${att.elapsedMs}ms`
                                      : ''}
                                  </span>
                                </div>
                                <div className="mt-0.5 break-words text-zinc-400">
                                  {att.reason}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="break-words text-red-200">{job.adminDetail}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Cancelled State */}
                {job.status === 'cancelled' && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-400">تم إيقاف هذه المهمة.</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRetryJob(job)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-black px-2 py-1 text-[10px] font-semibold text-white transition hover:border-white/40 hover:bg-white/10"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>إعادة المحاولة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissJob(job.id)}
                        className="rounded-lg border border-white/10 bg-black px-2 py-1 text-[10px] text-zinc-400 hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};

export default ImageJobQueueTray;
