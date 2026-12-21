import React from 'react';
import {
  Download,
  Loader2,
  Mic2,
  AlertCircle,
  CheckCircle2,
  ArrowUpRight,
  Trash2,
  Route,
  Clock,
} from 'lucide-react';
import type { VoiceCloneJobItem } from '../types/voiceCloning.types';

export interface VoiceOutputPlayerProps {
  activeJob: VoiceCloneJobItem | null;
  jobs: VoiceCloneJobItem[];
  isAdminUser?: boolean;
  onSelectJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onUpdateJobDuration?: (id: string, durationSec: number) => void;
  onOpenAudioEdit?: () => void;
  onSendToAiVideoLipsync?: (job: VoiceCloneJobItem) => void;
}

function formatAudioDuration(sec?: number | null): string | null {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return null;
  if (sec < 60) return `${sec.toFixed(1)}ث`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function resolveJobRouteBadge(job: VoiceCloneJobItem): string {
  return (
    job.routeLabel ||
    job.spaceId ||
    job.diagnostics?.spaceId ||
    'المسار الافتراضي'
  );
}

export const VoiceOutputPlayer: React.FC<VoiceOutputPlayerProps> = ({
  activeJob,
  jobs,
  isAdminUser = false,
  onSelectJob,
  onRemoveJob,
  onUpdateJobDuration,
  onOpenAudioEdit,
  onSendToAiVideoLipsync,
}) => {
  if (!activeJob && jobs.length === 0) {
    return null;
  }

  const isRunning =
    activeJob?.status === 'starting' || activeJob?.status === 'polling';
  const activeRouteBadge = activeJob ? resolveJobRouteBadge(activeJob) : '';
  const activeDurationLabel = activeJob
    ? formatAudioDuration(activeJob.audioDurationSec)
    : null;

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-rose-500/30 space-y-4">
      {activeJob && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-rose-600/25 border border-rose-400/40 flex items-center justify-center text-rose-200 shrink-0">
                <Mic2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    {activeJob.profileName
                      ? `${activeJob.profileName} (${activeJob.modelTitleAr})`
                      : activeJob.modelTitleAr}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-indigo-400/35 bg-indigo-500/15 text-indigo-100 font-bold max-w-full sm:max-w-[260px] truncate"
                    title={activeRouteBadge}
                  >
                    <Route className="w-3 h-3 shrink-0 text-indigo-300" />
                    <span className="truncate">{activeRouteBadge}</span>
                  </span>
                  {activeDurationLabel && (
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-emerald-400/30 bg-emerald-500/15 text-emerald-200 font-bold">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{activeDurationLabel}</span>
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-rose-200/75 mt-0.5">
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
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-8 px-3 rounded-xl text-xs font-bold text-rose-100 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                    <span>مزامنة شفاه في استوديو الفيديو</span>
                  </button>
                )}

                {onOpenAudioEdit && (
                  <button
                    type="button"
                    onClick={onOpenAudioEdit}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 h-11 sm:h-8 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold"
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
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    onUpdateJobDuration?.(activeJob.id, dur);
                  }
                }}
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

      {/* Session History Cards Grid (Model + Route/Space + Script + Inline Player + Duration) */}
      {jobs.length > 0 && (
        <div className="pt-3 border-t border-white/10 space-y-2.5">
          <div className="text-xs font-bold text-white/80">
            التسجيلات المستنسخة في هذه الجلسة ({jobs.length}):
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {jobs.map((job) => {
              const isCurrent = job.id === activeJob?.id;
              const adminDetail = job.diagnostics?.detail || job.diagnostics?.errorDetail;
              const routeBadgeText = resolveJobRouteBadge(job);
              const durationText = formatAudioDuration(job.audioDurationSec);

              return (
                <div
                  key={job.id}
                  onClick={() => onSelectJob(job.id)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    isCurrent
                      ? 'border-rose-400 bg-rose-500/20 text-white shadow-[0_0_18px_rgba(225,29,72,0.2)]'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06] text-white/85'
                  }`}
                >
                  {/* Top row: Bold Model Name badge + Route/Space pill + status icon + Trash */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/25 border border-rose-400/40 text-[11px] font-extrabold text-rose-100 max-w-full truncate"
                        title={job.modelTitleAr}
                      >
                        {job.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : job.status === 'failed' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300 shrink-0" />
                        )}
                        <span className="truncate">{job.modelTitleAr}</span>
                      </span>

                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-400/30 text-[10px] font-bold text-indigo-100 max-w-full sm:max-w-[210px] truncate"
                        title={routeBadgeText}
                      >
                        <Route className="w-3 h-3 text-indigo-300 shrink-0" />
                        <span className="truncate">{routeBadgeText}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-label="حذف التسجيل"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveJob(job.id);
                      }}
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1 rounded-lg bg-white/10 text-white/65 hover:text-white cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Middle row: Script snippet (line-clamp-2) */}
                  <p className="text-[11px] text-white/75 line-clamp-2 leading-relaxed">
                    {job.script}
                  </p>

                  {job.status !== 'completed' && (
                    <div
                      className={`text-[10px] font-semibold ${
                        job.status === 'failed' ? 'text-rose-300' : 'text-rose-200/80'
                      }`}
                    >
                      {job.statusMessageAr}
                    </div>
                  )}

                  {/* Bottom row (when completed & audioUrl): compact audio player + duration badge + Download WAV */}
                  {job.status === 'completed' && job.audioUrl && (
                    <div
                      className="pt-1.5 border-t border-white/10 space-y-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <audio
                        controls
                        preload="metadata"
                        src={job.audioUrl}
                        onLoadedMetadata={(e) => {
                          const dur = e.currentTarget.duration;
                          if (Number.isFinite(dur) && dur > 0) {
                            onUpdateJobDuration?.(job.id, dur);
                          }
                        }}
                        className="w-full h-8"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {durationText && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{durationText}</span>
                            </span>
                          )}
                        </div>
                        <a
                          href={job.audioUrl}
                          download={`nl-cloned-voice-${job.modelId}-${job.id}.wav`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 text-white text-[10px] font-extrabold"
                        >
                          <Download className="w-3 h-3" />
                          <span>تحميل WAV</span>
                        </a>
                      </div>
                    </div>
                  )}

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
