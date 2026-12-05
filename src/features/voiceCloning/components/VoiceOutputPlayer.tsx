import React from 'react';
import {
  Download,
  Loader2,
  Mic2,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  Trash2,
} from 'lucide-react';
import type { VoiceCloneJobItem } from '../types/voiceCloning.types';

export interface VoiceOutputPlayerProps {
  activeJob: VoiceCloneJobItem | null;
  jobs: VoiceCloneJobItem[];
  isAdminUser?: boolean;
  onSelectJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onOpenAudioEdit?: () => void;
  onSendToAiVideoLipsync?: (job: VoiceCloneJobItem) => void;
}

export const VoiceOutputPlayer: React.FC<VoiceOutputPlayerProps> = ({
  activeJob,
  jobs,
  isAdminUser = false,
  onSelectJob,
  onRemoveJob,
  onOpenAudioEdit,
  onSendToAiVideoLipsync,
}) => {
  if (!activeJob && jobs.length === 0) {
    return null;
  }

  const isRunning =
    activeJob?.status === 'starting' || activeJob?.status === 'polling';

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-rose-500/30 space-y-4">
      {activeJob && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-rose-600/25 border border-rose-400/40 flex items-center justify-center text-rose-200">
                <Mic2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  {activeJob.profileName
                    ? `${activeJob.profileName} (${activeJob.modelTitleAr})`
                    : activeJob.modelTitleAr}
                </div>
                <div className="text-[11px] text-rose-200/75">
                  {activeJob.statusMessageAr}
                </div>
              </div>
            </div>

            {activeJob.status === 'completed' && activeJob.audioUrl && (
              <div className="flex flex-wrap items-center gap-2">
                {onSendToAiVideoLipsync && (
                  <button
                    type="button"
                    onClick={() => onSendToAiVideoLipsync(activeJob)}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-rose-100 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                    <span>مزامنة شفاه في استوديو الفيديو</span>
                  </button>
                )}

                {onOpenAudioEdit && (
                  <button
                    type="button"
                    onClick={onOpenAudioEdit}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>فتح في محرر الصوت</span>
                  </button>
                )}

                <a
                  href={activeJob.audioUrl}
                  download={`nl-cloned-voice-${activeJob.modelId}-${activeJob.id}.wav`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل التسجيل (WAV)</span>
                </a>
              </div>
            )}
          </div>

          {isRunning && (
            <div className="p-6 rounded-2xl border border-rose-500/25 bg-black/50 flex items-center justify-center gap-3 text-xs text-rose-100 font-bold">
              <Loader2 className="w-5 h-5 animate-spin text-rose-400" />
              <span>{activeJob.statusMessageAr}</span>
            </div>
          )}

          {activeJob.status === 'failed' && (
            <div className="p-4 rounded-2xl border border-rose-500/45 bg-rose-500/15 text-xs text-rose-100 space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                <span>{activeJob.statusMessageAr}</span>
              </div>
              {isAdminUser &&
                (activeJob.diagnostics?.detail || activeJob.diagnostics?.errorDetail) && (
                  <details
                    data-testid="admin-diagnostic-details"
                    className="rounded-xl border border-amber-400/30 bg-black/50 px-3 py-2 text-[11px] font-mono text-amber-200"
                    dir="ltr"
                  >
                    <summary className="cursor-pointer select-none font-bold text-amber-300">
                      Admin Technical Diagnostic
                    </summary>
                    <div className="mt-1.5 whitespace-pre-wrap break-all text-amber-100/90">
                      {activeJob.diagnostics.detail || activeJob.diagnostics.errorDetail}
                    </div>
                  </details>
                )}
            </div>
          )}

          {activeJob.status === 'completed' && activeJob.audioUrl && (
            <div className="p-4 rounded-2xl border border-rose-400/35 bg-rose-950/25 space-y-2">
              <audio
                key={activeJob.audioUrl}
                controls
                autoPlay
                src={activeJob.audioUrl}
                className="w-full h-10"
              />
              <p className="text-xs text-white/75 leading-relaxed">{activeJob.script}</p>
            </div>
          )}

          {isAdminUser && activeJob.diagnostics && (
            <div className="text-[11px] font-mono text-amber-300" dir="ltr">
              Space: {activeJob.diagnostics.spaceId || 'verified-space'}{' '}
              {activeJob.diagnostics.apiName ? `(${activeJob.diagnostics.apiName})` : ''}
            </div>
          )}
        </div>
      )}

      {/* Session History List */}
      {jobs.length > 1 && (
        <div className="pt-3 border-t border-white/10 space-y-2">
          <div className="text-xs font-bold text-white/75">
            التسجيلات المستنسخة في هذه الجلسة ({jobs.length}):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {jobs.map((job) => {
              const isCurrent = job.id === activeJob?.id;
              const adminDetail = job.diagnostics?.detail || job.diagnostics?.errorDetail;
              return (
                <div
                  key={job.id}
                  onClick={() => onSelectJob(job.id)}
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                    isCurrent
                      ? 'border-rose-400 bg-rose-500/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-white/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {job.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : job.status === 'failed' ? (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      ) : (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-400 shrink-0" />
                      )}
                      <span className="text-xs font-bold truncate">
                        {job.script.slice(0, 48)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveJob(job.id);
                      }}
                      className="p-1 rounded-lg bg-white/10 text-white/65 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {isAdminUser && job.status === 'failed' && adminDetail && (
                    <details
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-lg border border-amber-400/30 bg-black/50 px-2.5 py-1.5 text-[10px] font-mono text-amber-200"
                      dir="ltr"
                    >
                      <summary className="cursor-pointer select-none font-bold text-amber-300">
                        Admin Diagnostic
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
      )}
    </div>
  );
};
