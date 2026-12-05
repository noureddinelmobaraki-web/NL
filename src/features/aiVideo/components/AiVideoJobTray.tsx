import React from 'react';
import {
  CheckCircle2,
  Loader2,
  AlertCircle,
  Trash2,
  Play,
  XCircle,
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {jobs.map((job) => {
          const isCurrent = job.id === activeJobId;
          const isRunning = job.status === 'starting' || job.status === 'polling';
          const adminDetail = job.diagnostics?.detail || job.diagnostics?.errorDetail;
          return (
            <div
              key={job.id}
              onClick={() => onSelectJob(job.id)}
              className={`p-3 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                isCurrent
                  ? 'border-indigo-400 bg-indigo-500/20 text-white'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center shrink-0">
                    {isRunning ? (
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-300" />
                    ) : job.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{job.modelTitleAr}</div>
                    <div className="text-[11px] text-white/60 truncate">
                      {job.prompt || job.statusMessageAr}
                    </div>
                  </div>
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
