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
  label: string;
  className: string;
} {
  switch (status) {
    case 'queued':
      return {
        label:
          typeof queuePosition === 'number' && queuePosition > 0
            ? `Queued (#${queuePosition})`
            : 'Queued',
        className: 'border-slate-900/15 bg-white/85 text-slate-800',
      };
    case 'cooldown':
      return {
        label:
          typeof cooldownRemainingSec === 'number' && cooldownRemainingSec > 0
            ? `Cooldown ${cooldownRemainingSec}s`
            : 'Cooldown...',
        className: 'border-amber-500/45 bg-amber-50 text-amber-950',
      };
    case 'running':
      return {
        label: liveStageAr || 'Generating...',
        className: 'border-sky-500/45 bg-sky-50 text-sky-900',
      };
    case 'cutting_bg':
      return {
        label: 'Cutting BG...',
        className: 'border-violet-500/40 bg-violet-50 text-violet-900',
      };
    case 'done':
      return {
        label: 'Done',
        className: 'border-emerald-500/50 bg-emerald-50 text-emerald-900',
      };
    case 'error':
      return {
        label: 'Failed',
        className: 'border-rose-400/60 bg-rose-100 text-rose-900',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        className: 'border-slate-900/12 bg-slate-100 text-slate-600',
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
  if (counts.activeCount > 0) summarySegments.push(`${counts.activeCount} running`);
  if (waitingCount > 0) summarySegments.push(`${waitingCount} queued`);
  if (counts.doneCount > 0) summarySegments.push(`${counts.doneCount} done`);
  if (counts.errorCount > 0) summarySegments.push(`${counts.errorCount} failed`);
  if (counts.cancelledCount > 0 && summarySegments.length === 0) {
    summarySegments.push(`${counts.cancelledCount} cancelled`);
  }

  const toggleAdminReport = (jobId: string) => {
    setExpandedAdminJobIds((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
  };

  return (
    <aside
      dir="ltr"
      aria-label="Image generation queue"
      className="nl-prism-surface fixed right-[max(1rem,env(safe-area-inset-right,0px))] sm:right-4 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] sm:bottom-4 z-40 flex max-h-[calc(100dvh-max(60px,calc(env(safe-area-inset-top,0px)+52px))-env(safe-area-inset-bottom,0px)-2rem)] sm:max-h-[calc(100dvh-5.5rem)] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl text-slate-900"
    >
      {/* Compact Header / Toggle Pill */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-900/10 bg-white/85 px-3.5 py-2.5 sm:backdrop-blur-md">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left"
          aria-expanded={isExpanded}
        >
          {counts.activeCount > 0 ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
          ) : waitingCount > 0 ? (
            <Clock className="h-4 w-4 shrink-0 text-amber-600" />
          ) : counts.errorCount > 0 && counts.doneCount === 0 ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          ) : (
            <Layers className="h-4 w-4 shrink-0 text-sky-700" />
          )}
          <span className="text-xs font-bold text-slate-900">
            Jobs ({summarySegments.join(' · ')})
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          {hasFinished && isExpanded && (
            <button
              type="button"
              onClick={onClearFinished}
              className="nl-prism-btn rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-700"
            >
              Clear Done
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="nl-prism-btn rounded-lg p-1 text-slate-700"
            aria-label={isExpanded ? 'Collapse queue tray' : 'Expand queue tray'}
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
        <div className="nl-prism-scroll max-h-[calc(100dvh-10rem)] space-y-2.5 overflow-y-auto overscroll-contain p-3">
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
                className={`rounded-xl border p-3 shadow-sm transition ${
                  job.status === 'error'
                    ? 'border-rose-300/80 bg-rose-50/85'
                    : job.status === 'done'
                      ? 'border-emerald-400/70 bg-emerald-50/65'
                      : isActive
                        ? 'border-sky-400/60 bg-white/95 shadow-[0_8px_20px_-10px_rgba(2,132,199,0.28)]'
                        : isWaiting
                          ? 'border-amber-400/50 bg-amber-50/65'
                          : 'border-slate-900/12 bg-white/80'
                }`}
              >
                {/* Row 1: Model name + Exact Live Timer + Status */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span dir="auto" className="truncate text-xs font-bold text-slate-900">
                      {job.modelName}
                    </span>
                    {job.transparentBg && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-sky-600/25 bg-sky-50 px-1.5 py-0.5 text-[9px] font-semibold text-sky-900">
                        <Scissors className="h-2.5 w-2.5" />
                        <span>PNG</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isWaiting && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-600">
                        <Clock className="h-3 w-3 text-slate-500" />
                        <span>{secStr}</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {isActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                      {isWaiting && <Clock className="h-2.5 w-2.5" />}
                      {job.status === 'done' && <CheckCircle2 className="h-2.5 w-2.5" />}
                      <span>{badge.label}</span>
                    </span>
                    {isWaiting ? (
                      <button
                        type="button"
                        onClick={() => onCancelJob(job.id)}
                        className="rounded p-0.5 text-slate-500 transition hover:bg-slate-900/10 hover:text-slate-900"
                        aria-label="Cancel queued job"
                        title="Cancel job"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : !isActive ? (
                      <button
                        type="button"
                        onClick={() => onDismissJob(job.id)}
                        className="rounded p-0.5 text-slate-500 transition hover:bg-slate-900/10 hover:text-slate-900"
                        aria-label="Dismiss job"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Prompt snippet */}
                <p dir="auto" className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-700">
                  {job.prompt}
                </p>

                {/* Waiting / Cooldown Banner + Cancel */}
                {isWaiting && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-white/80 px-2.5 py-1.5">
                    <span className="text-[10px] font-medium text-amber-950">
                      {job.status === 'cooldown' &&
                      typeof job.cooldownRemainingSec === 'number' &&
                      job.cooldownRemainingSec > 0
                        ? `Model cooldown: ${job.cooldownRemainingSec}s`
                        : 'Waiting for available worker slot...'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCancelJob(job.id)}
                      className="nl-prism-btn inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-slate-800"
                    >
                      <X className="h-3 w-3" />
                      <span>Cancel</span>
                    </button>
                  </div>
                )}

                {/* Active Progress + Cancel */}
                {isActive && (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full border border-slate-900/10 bg-slate-200/80">
                      <div
                        className="nl-prism-shimmer-bar h-full rounded-full transition-all duration-300"
                        style={{
                          width: job.status === 'cutting_bg' ? '88%' : '58%',
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onCancelJob(job.id)}
                      className="nl-prism-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-slate-900"
                    >
                      <XCircle className="h-3 w-3 text-rose-600" />
                      <span>Cancel</span>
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
                        className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-900/15 ${
                          job.cutoutSucceeded
                            ? 'nl-prism-cutout-grid'
                            : 'bg-slate-100'
                        }`}
                        aria-label="Open image in stage"
                      >
                        <img
                          src={job.previewUrl}
                          alt={job.prompt}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600">
                        {typeof job.seed === 'number' && job.seed > 0 && (
                          <span className="font-mono font-medium text-slate-700">
                            Seed #{job.seed}
                          </span>
                        )}
                        <span className="font-mono">
                          {job.width}x{job.height}
                        </span>
                        {isAdminUser && job.usedProvider && (
                          <span className="rounded border border-violet-600/20 bg-violet-50 px-1.5 py-0.5 text-[9px] font-semibold text-violet-900">
                            {job.usedProvider}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenJobInViewer(job)}
                          className="nl-prism-cta inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadJob(job)}
                          className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-900"
                        >
                          <Download className="h-3 w-3" />
                          <span>Download</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReusePrompt(job.prompt)}
                          className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-700"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Reuse</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Failed State (Role-Aware) */}
                {job.status === 'error' && (
                  <div className="mt-2 space-y-2">
                    <p dir="auto" className="text-[11px] font-medium leading-relaxed text-rose-900">
                      {job.userError || FRIENDLY_TRY_ANOTHER_MODEL_ERROR}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onRetryJob(job)}
                        className="nl-prism-cta inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>

                      {hasAdminDetails && (
                        <button
                          type="button"
                          onClick={() => toggleAdminReport(job.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white/90 px-2 py-1 text-[10px] font-semibold text-rose-900 transition hover:bg-rose-100"
                        >
                          <Shield className="h-3 w-3" />
                          <span>Admin Diagnostics</span>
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
                        className="mt-2 space-y-1.5 rounded-lg border border-slate-300 bg-slate-100/95 p-2.5 text-left font-mono text-[10px] text-slate-900"
                      >
                        {job.adminAttempts && job.adminAttempts.length > 0 ? (
                          <div className="space-y-1">
                            {job.adminAttempts.map((att, idx) => (
                              <div
                                key={`${job.id}_att_${idx}`}
                                className="rounded border border-slate-300/80 bg-white px-2 py-1"
                              >
                                <div className="flex items-center justify-between gap-2 font-bold text-slate-900">
                                  <span>{att.provider}</span>
                                  <span className="text-rose-700">
                                    {att.status ? `HTTP ${att.status}` : 'ERR'}
                                    {typeof att.elapsedMs === 'number'
                                      ? ` · ${att.elapsedMs}ms`
                                      : ''}
                                  </span>
                                </div>
                                <div className="mt-0.5 break-words text-slate-700">
                                  {att.reason}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="break-words text-rose-900">{job.adminDetail}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Cancelled State */}
                {job.status === 'cancelled' && (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-600">Job cancelled.</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRetryJob(job)}
                        className="nl-prism-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-slate-900"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissJob(job.id)}
                        className="nl-prism-btn rounded-lg px-2 py-1 text-[10px] text-slate-600 hover:text-rose-700"
                        aria-label="Remove job"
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
