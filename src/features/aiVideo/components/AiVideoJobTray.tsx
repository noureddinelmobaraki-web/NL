import React from 'react';
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  Trash2,
  Play,
  XCircle,
  Route,
  Download,
} from 'lucide-react';
import type { AiVideoJobItem } from '../types/aiVideo.types';

export interface AiVideoJobTrayProps {
  jobs: AiVideoJobItem[];
  activeJobId: string | null;
  isAdminUser?: boolean;
  onSelectJob: (id: string) => void;
  onCancelJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
}

function resolveVideoRouteBadge(job: AiVideoJobItem): string {
  return (
    job.routeLabel ||
    job.spaceId ||
    job.diagnostics?.spaceId ||
    'المسار الافتراضي'
  );
}

export const AiVideoJobTray: React.FC<AiVideoJobTrayProps> = ({
  jobs,
  activeJobId,
  isAdminUser = false,
  onSelectJob,
  onCancelJob,
  onRemoveJob,
}) => {
  if (jobs.length === 0) return null;

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold text-white">
          طابور وسجل مشاهد الجلسة ({jobs.length})
        </span>
        <span className="text-[11px] text-white/55">
          اضغط على أي مشهد لعرضه في المشغل الرئيسي
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {jobs.map((job) => {
          const isCurrent = job.id === activeJobId;
          const isRunning = job.status === 'starting' || job.status === 'polling';
          const adminDetail = job.diagnostics?.detail || job.diagnostics?.errorDetail;
          const routeBadgeText = resolveVideoRouteBadge(job);

          return (
            <div
              key={job.id}
              onClick={() => onSelectJob(job.id)}
              className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                isCurrent
                  ? 'border-indigo-400 bg-indigo-500/20 text-white shadow-[0_0_18px_rgba(129,140,248,0.2)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/25 border border-indigo-400/40 text-[11px] font-extrabold text-indigo-100 max-w-full truncate"
                    title={job.modelTitleAr}
                  >
                    {isRunning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-300 shrink-0" />
                    ) : job.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    <span className="truncate">{job.modelTitleAr}</span>
                  </span>

                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[10px] font-bold text-sky-100 max-w-full sm:max-w-[210px] truncate"
                    title={routeBadgeText}
                  >
                    <Route className="w-3 h-3 text-sky-300 shrink-0" />
                    <span className="truncate">{routeBadgeText}</span>
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {job.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => onSelectJob(job.id)}
                      className="p-1.5 rounded-lg bg-indigo-500/25 text-indigo-200 hover:bg-indigo-500/40 cursor-pointer"
                      title="تشغيل"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isRunning && (
                    <button
                      type="button"
                      onClick={() => onCancelJob(job.id)}
                      className="p-1.5 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/35 cursor-pointer"
                      title="إلغاء"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveJob(job.id)}
                    className="p-1.5 rounded-lg bg-white/10 text-white/65 hover:text-white cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-white/70 line-clamp-2 leading-relaxed">
                {job.prompt || job.statusMessageAr}
              </div>

              {job.status !== 'completed' && (
                <div
                  className={`text-[10px] font-semibold ${
                    job.status === 'failed' ? 'text-rose-300' : 'text-indigo-200/80'
                  }`}
                >
                  {job.statusMessageAr}
                </div>
              )}

              {job.status === 'completed' && job.videoUrl && (
                <div
                  className="pt-1.5 border-t border-white/10 space-y-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <video
                    src={job.videoUrl}
                    controls
                    playsInline
                    muted
                    preload="metadata"
                    className="w-full h-36 rounded-xl object-cover bg-black border border-white/10"
                  />
                  <div className="flex items-center justify-end">
                    <a
                      href={job.videoUrl}
                      download={`nl-video-${job.modelId}-${job.id}.mp4`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-indigo-600/85 hover:bg-indigo-500 text-white text-[10px] font-extrabold"
                    >
                      <Download className="w-3 h-3" />
                      <span>تحميل MP4</span>
                    </a>
                  </div>
                </div>
              )}

              {isAdminUser && job.status === 'failed' && adminDetail && (
                <details
                  onClick={(e) => e.stopPropagation()}
                  className="rounded-xl border border-amber-400/30 bg-black/60 px-2.5 py-1.5 text-[10px] font-mono text-amber-200"
                  dir="ltr"
                >
                  <summary className="cursor-pointer select-none font-bold text-amber-300">
                    Admin Technical Diagnostic
                  </summary>
                  <div className="mt-1 whitespace-pre-wrap break-all text-amber-100/90">
                    {adminDetail}
                  </div>
                </details>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
