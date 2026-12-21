import React from 'react';
import {
  Clapperboard,
  Check,
  Download,
  Globe,
  Loader2,
  Sparkles,
  AlertCircle,
  Volume2,
  ArrowUpRight,
  Route,
} from 'lucide-react';
import type { AiVideoJobItem } from '../types/aiVideo.types';

export interface AiVideoStagePlayerProps {
  activeJob: AiVideoJobItem | null;
  isAdminUser?: boolean;
  onUpscaleVideo?: (job: AiVideoJobItem) => void;
  onOpenVidEdit?: () => void;
  onPublishToExplore?: (job: AiVideoJobItem) => void;
  isPublishing?: boolean;
  isPublished?: boolean;
}

export const AiVideoStagePlayer: React.FC<AiVideoStagePlayerProps> = ({
  activeJob,
  isAdminUser = false,
  onUpscaleVideo,
  onOpenVidEdit,
  onPublishToExplore,
  isPublishing = false,
  isPublished = false,
}) => {
  if (!activeJob) {
    return (
      <div className="nl-studio-glass-panel rounded-2xl p-8 min-h-[340px] flex flex-col items-center justify-center text-center space-y-3">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-rose-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shadow-[0_0_32px_rgba(129,140,248,0.2)]">
          <Clapperboard className="w-8 h-8" />
        </div>
        <h2 className="text-base sm:text-lg font-extrabold text-white">
          شاشة العرض السينمائي جاهزة للإخراج
        </h2>
        <p className="text-xs text-white/65 max-w-md leading-relaxed">
          اختر محرك الفيديو من القائمة (مثل LTX-2.5 بصوت متزامن أو MiniMax H3 Turbo أو LivePortrait)، اكتب وصف المشهد أو ارفع صورة مرجعية، ثم اضغط توليد المشهد.
        </p>
      </div>
    );
  }

  const isRunning = activeJob.status === 'starting' || activeJob.status === 'polling';
  const activeRouteBadge =
    activeJob.routeLabel ||
    activeJob.spaceId ||
    activeJob.diagnostics?.spaceId ||
    'المسار الافتراضي';

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
            {activeJob.modelTitleAr}
          </span>
          <span
            className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-indigo-400/35 bg-indigo-500/15 text-indigo-100 font-bold max-w-full sm:max-w-[260px] truncate"
            title={activeRouteBadge}
          >
            <Route className="w-3 h-3 shrink-0 text-indigo-300" />
            <span className="truncate">{activeRouteBadge}</span>
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white/10 text-indigo-200 font-bold">
            {activeJob.aspectRatio} · {activeJob.durationSec}s
          </span>
          {activeJob.syncAudio && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold">
              <Volume2 className="w-3 h-3" />
              <span>صوت متزامن</span>
            </span>
          )}
        </div>

        {activeJob.status === 'completed' && activeJob.videoUrl && (
          <div className="flex flex-wrap items-center gap-2">
            {onUpscaleVideo && activeJob.modelId !== 'kandinsky_6_vsr' && (
              <button
                type="button"
                onClick={() => onUpscaleVideo(activeJob)}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-indigo-200 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>رفع دقة الفيديو (VSR)</span>
              </button>
            )}

            {onPublishToExplore && (
              <button
                type="button"
                disabled={isPublishing || isPublished}
                onClick={() => onPublishToExplore(activeJob)}
                className={`nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold cursor-pointer disabled:cursor-default ${
                  isPublished
                    ? 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15'
                    : 'text-sky-200 hover:text-white'
                }`}
              >
                {isPublishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPublished ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                <span>
                  {isPublishing
                    ? 'جارٍ النشر...'
                    : isPublished
                      ? 'تم النشر في المعرض'
                      : 'نشر في المعرض العام'}
                </span>
              </button>
            )}

            {onOpenVidEdit && (
              <button
                type="button"
                onClick={onOpenVidEdit}
                className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>فتح استوديو المونتاج</span>
              </button>
            )}

            <a
              href={activeJob.videoUrl}
              download={`nl-video-${activeJob.modelId}-${activeJob.id}.mp4`}
              target="_blank"
              rel="noopener noreferrer"
              className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs font-extrabold text-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل الفيديو (MP4)</span>
            </a>
          </div>
        )}
      </div>

      {/* Video Stage */}
      <div className="relative rounded-2xl overflow-hidden bg-black/75 border border-white/12 min-h-[300px] flex items-center justify-center">
        {isRunning && (
          <div className="p-8 text-center space-y-3">
            <Loader2 className="w-9 h-9 animate-spin text-indigo-400 mx-auto" />
            <div className="text-sm font-extrabold text-white">
              {activeJob.statusMessageAr}
            </div>
            <p className="text-xs text-white/60">
              يتم توليد الفيديو في طابور غير حاجب، يمكنك تجهيز مشاهد أخرى أثناء الانتظار
            </p>
          </div>
        )}

        {activeJob.status === 'failed' && (
          <div className="p-6 text-center space-y-2.5 max-w-lg w-full">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="text-sm font-bold text-rose-200">
              {activeJob.statusMessageAr}
            </div>
            {isAdminUser &&
              (activeJob.diagnostics?.detail || activeJob.diagnostics?.errorDetail) && (
                <details
                  data-testid="admin-diagnostic-details"
                  className="rounded-xl border border-amber-400/30 bg-black/60 px-3 py-2 text-[11px] font-mono text-amber-200 text-left"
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

        {activeJob.status === 'completed' && activeJob.videoUrl && (
          <video
            key={activeJob.videoUrl}
            src={activeJob.videoUrl}
            controls
            autoPlay
            loop
            playsInline
            className="max-w-full max-h-[55dvh] sm:max-h-[440px] w-auto rounded-xl object-contain"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/70">
        <p className="truncate max-w-2xl">{activeJob.prompt}</p>
        {isAdminUser && activeJob.diagnostics && (
          <span className="text-[11px] font-mono text-amber-300" dir="ltr">
            Space: {activeJob.diagnostics.spaceId || 'verified-space'}{' '}
            {activeJob.diagnostics.apiName ? `(${activeJob.diagnostics.apiName})` : ''}
          </span>
        )}
      </div>
    </div>
  );
};
