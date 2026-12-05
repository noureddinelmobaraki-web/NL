import React from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Loader2,
  Music,
  Trash2,
  Video,
} from 'lucide-react';
import type { AiMusicJob } from '../types/aiMusic.types';

export interface AiMusicPlayerStageProps {
  activeJob: AiMusicJob | null;
  jobs: AiMusicJob[];
  isAdminUser?: boolean;
  onSelectJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onOpenAudioEdit?: () => void;
  onOpenAiVideo?: () => void;
  onUseResultAsSourceAudio?: (audioUrl: string, label: string) => void;
}

export const AiMusicPlayerStage: React.FC<AiMusicPlayerStageProps> = ({
  activeJob,
  jobs,
  isAdminUser = false,
  onSelectJob,
  onRemoveJob,
  onOpenAudioEdit,
  onOpenAiVideo,
  onUseResultAsSourceAudio,
}) => {
  if (!activeJob && jobs.length === 0) {
    return null;
  }

  const isRunning =
    activeJob?.status === 'starting' || activeJob?.status === 'polling';

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-emerald-500/35 space-y-4">
      {activeJob && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/30 to-amber-500/25 border border-emerald-400/45 flex items-center justify-center text-emerald-200">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-extrabold text-white">
                  {activeJob.modelTitleAr}
                </div>
                <div className="text-[11px] text-emerald-200/80">
                  {activeJob.statusMessageAr}
                </div>
              </div>
            </div>

            {activeJob.status === 'completed' && activeJob.audioUrl && (
              <div className="flex flex-wrap items-center gap-2">
                {onUseResultAsSourceAudio && (
                  <button
                    type="button"
                    onClick={() =>
                      onUseResultAsSourceAudio(
                        activeJob.audioUrl!,
                        `مخرج: ${activeJob.modelTitleAr}`,
                      )
                    }
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-amber-100 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-amber-300" />
                    <span>استخدام كمسار مصدر (لفصل المسارات أو الماسترينغ)</span>
                  </button>
                )}

                {onOpenAudioEdit && (
                  <button
                    type="button"
                    onClick={onOpenAudioEdit}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-emerald-300" />
                    <span>فتح في محرر الصوت</span>
                  </button>
                )}

                {onOpenAiVideo && (
                  <button
                    type="button"
                    onClick={onOpenAiVideo}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5 text-amber-300" />
                    <span>تحريك فيديو غنائي</span>
                  </button>
                )}

                <a
                  href={activeJob.audioUrl}
                  download={`nl-ai-music-${activeJob.modelId}-${activeJob.id}.wav`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل الأغنية (WAV)</span>
                </a>
              </div>
            )}
          </div>

          {isRunning && (
            <div className="p-6 rounded-2xl border border-emerald-500/30 bg-black/55 flex items-center justify-center gap-3 text-xs text-emerald-100 font-bold">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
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
            <div className="p-4 rounded-2xl border border-emerald-400/35 bg-emerald-950/25 space-y-3">
              {activeJob.modelId === 'basic_pitch_midi' ||
              activeJob.modelId === 'yourmt3_multitrack' ||
              /\.mid(i)?($|\?)/i.test(activeJob.audioUrl) ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-black/40 p-3.5">
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-emerald-200">
                      ملف النوتات الموسيقية MIDI جاهز للتصدير
                    </div>
                    <p className="text-[11px] text-white/65">
                      يمكنك تحميل ملف .mid وفتحه في FL Studio أو Ableton أو Logic Pro.
                    </p>
                  </div>
                  <a
                    href={activeJob.audioUrl}
                    download={`nl-ai-music-${activeJob.modelId}-${activeJob.id}.mid`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل ملف MIDI (.mid)</span>
                  </a>
                </div>
              ) : activeJob.modelId === 'allin1_bpm_chords' ||
                /\.json($|\?)/i.test(activeJob.audioUrl) ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-black/40 p-3.5">
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-emerald-200">
                      تقرير تحليل المقام والأكوردات والسرعة (BPM) جاهز
                    </div>
                    <p className="text-[11px] text-white/65">
                      يحتوي التقرير على الأكوردات، مواضع النبضات، والمقاطع الزمنية للأغنية.
                    </p>
                  </div>
                  <a
                    href={activeJob.audioUrl}
                    download={`nl-ai-music-analysis-${activeJob.id}.json`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل التحليل (JSON)</span>
                  </a>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-200">
                    {activeJob.modelId === 'bs_roformer_sep'
                      ? 'المسار الأول (الغناء المعزول / Vocals):'
                      : 'المسار الصوتي الرئيسي:'}
                  </div>
                  <audio
                    key={activeJob.audioUrl}
                    controls
                    autoPlay
                    src={activeJob.audioUrl}
                    className="w-full h-10"
                  />
                </div>
              )}

              {activeJob.secondaryAudioUrl && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-200">
                      المسار الثاني (التوزيع الموسيقي / Instrumental):
                    </span>
                    <a
                      href={activeJob.secondaryAudioUrl}
                      download={`nl-ai-music-stem2-${activeJob.id}.wav`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-amber-300 hover:underline font-bold"
                    >
                      تحميل المسار الثاني
                    </a>
                  </div>
                  <audio
                    key={activeJob.secondaryAudioUrl}
                    controls
                    src={activeJob.secondaryAudioUrl}
                    className="w-full h-10"
                  />
                </div>
              )}

              {activeJob.lyrics && (
                <pre className="text-xs text-white/80 whitespace-pre-wrap font-sans leading-relaxed bg-black/40 rounded-xl p-3 border border-white/10 max-h-44 overflow-y-auto">
                  {activeJob.lyrics}
                </pre>
              )}
            </div>
          )}

          {isAdminUser && activeJob.diagnostics && (
            <div className="text-[11px] font-mono text-amber-300" dir="ltr">
              Space: {activeJob.diagnostics.spaceId || 'verified-music-space'}{' '}
              {activeJob.diagnostics.apiName
                ? `(${activeJob.diagnostics.apiName})`
                : ''}
            </div>
          )}
        </div>
      )}

      {/* Session Songs History */}
      {jobs.length > 1 && (
        <div className="pt-3 border-t border-white/10 space-y-2">
          <div className="text-xs font-bold text-white/75">
            الأغاني والمقاطع المولدة في هذه الجلسة ({jobs.length}):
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
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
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
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {job.modelTitleAr}
                        </div>
                        <div className="text-[10px] text-white/60 truncate">
                          {job.lyrics
                            ? job.lyrics.replace(/\[[^\]]+\]/g, '').trim().slice(0, 42)
                            : job.stylePrompt.slice(0, 42)}
                        </div>
                      </div>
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
