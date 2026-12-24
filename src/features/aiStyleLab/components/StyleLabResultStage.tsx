import React, { useState } from 'react';
import {
  Box,
  Clock,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Route,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { StyleLabJob } from '../types/aiStyleLab.types';

export interface StyleLabResultStageProps {
  activeJob: StyleLabJob | null;
  jobs: readonly StyleLabJob[];
  onSelectJob: (id: string) => void;
  onCancelJob: (id: string) => void;
  onRemoveJob: (id: string) => void;
  onSendToVideo?: (job: StyleLabJob) => void;
  onSendToImages?: (job: StyleLabJob) => void;
  isAdminUser?: boolean;
}

function resolveStyleLabRouteBadge(job: StyleLabJob): string {
  return (
    job.routeLabel ||
    job.spaceId ||
    job.adminDiagnostics?.spaceId ||
    (job.routeKey ? `المسار ${job.routeKey}` : 'المسار الافتراضي')
  );
}

export const StyleLabResultStage: React.FC<StyleLabResultStageProps> = ({
  activeJob,
  jobs,
  onSelectJob,
  onCancelJob,
  onRemoveJob,
  onSendToVideo,
  onSendToImages,
  isAdminUser = false,
}) => {
  const [comparePosition, setComparePosition] = useState<number>(50);

  const canCompareBeforeAfter = Boolean(
    activeJob?.status === 'completed' &&
      activeJob.outputUrl &&
      activeJob.beforePreviewUrl &&
      activeJob.outputFormat === 'image/png',
  );

  return (
    <div className="space-y-4">
      <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4 min-h-[360px] flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="text-xs font-extrabold text-white">
              {activeJob ? activeJob.modelTitleAr : 'معاينة النتيجة والمقارنة التفاعلية (قبل / بعد)'}
            </span>
            {activeJob && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-amber-200 max-w-full sm:max-w-[260px] truncate">
                <Route className="w-3 h-3 shrink-0 text-pink-300" />
                <span className="truncate">{resolveStyleLabRouteBadge(activeJob)}</span>
              </span>
            )}
          </div>
          {canCompareBeforeAfter && (
            <span className="inline-flex items-center gap-1 text-[11px] text-pink-200 bg-pink-500/15 border border-pink-400/30 px-2.5 py-0.5 rounded-lg">
              <SlidersHorizontal className="w-3 h-3" />
              اسحب للمقارنة ({comparePosition}%)
            </span>
          )}
        </div>

        <div className="flex-1 flex items-center justify-center">
          {!activeJob ? (
            <div className="text-center space-y-2 py-12 text-white/55">
              <ImageIcon className="w-10 h-10 mx-auto text-pink-300/60" />
              <p className="text-sm font-bold text-white/80">منصة العرض جاهزة</p>
              <p className="text-xs max-w-md mx-auto">
                اختر المحرك المناسب من النافذة النشطة وارفع الصور المرجعية لبدء المعالجة وعرض النتيجة بمقارنة قبل/بعد.
              </p>
            </div>
          ) : activeJob.status === 'queued' || activeJob.status === 'processing' ? (
            <div className="text-center space-y-3 py-12">
              <Loader2 className="w-10 h-10 mx-auto animate-spin text-pink-300" />
              <p className="text-sm font-extrabold text-white">
                جاري المعالجة عبر {activeJob.modelTitleAr}...
              </p>
              <p className="text-[11px] font-semibold text-amber-200/90">
                {resolveStyleLabRouteBadge(activeJob)}
              </p>
              <p className="text-xs text-white/60">
                يتم حفظ الهوية وتفاصيل الإضاءة بدقة استوديو
              </p>
              <button
                type="button"
                onClick={() => onCancelJob(activeJob.id)}
                className="inline-flex items-center gap-1.5 h-11 sm:h-8 px-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-100 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                إلغاء المهمة
              </button>
            </div>
          ) : activeJob.status === 'failed' ? (
            <div className="text-center space-y-2.5 py-10 max-w-md mx-auto">
              <XCircle className="w-9 h-9 mx-auto text-rose-300" />
              <p className="text-sm font-bold text-rose-100">
                {activeJob.errorMessage || 'تعذر إتمام المعالجة، يرجى تجربة محرك بديل.'}
              </p>
              {isAdminUser && (activeJob.adminDiagnostics?.detail || activeJob.spaceId) && (
                <details className="text-right rounded-xl border border-amber-400/25 bg-black/50 p-2.5">
                  <summary className="text-[11px] font-bold text-amber-200 cursor-pointer">
                    تفاصيل تقنية للأدمن
                  </summary>
                  <div className="mt-2 space-y-1 text-[10px] font-mono text-amber-100/85 break-all">
                    {activeJob.spaceId && <div>Space: {activeJob.spaceId}</div>}
                    {activeJob.routeKey && <div>Route: {activeJob.routeKey}</div>}
                    {activeJob.adminDiagnostics?.detail && (
                      <div>{activeJob.adminDiagnostics.detail}</div>
                    )}
                  </div>
                </details>
              )}
            </div>
          ) : activeJob.outputFormat === 'model/gltf-binary' && activeJob.outputUrl ? (
            <div className="w-full nl-studio-glass-surface rounded-2xl p-6 text-center space-y-3 border border-amber-400/35">
              <Box className="w-12 h-12 mx-auto text-amber-300" />
              <h3 className="text-base font-extrabold text-white">
                تم توليد مجسم الشعر ثلاثي الأبعاد (GLB Mesh) بنجاح
              </h3>
              <p className="text-xs text-white/70">
                الملف جاهز للتصدير والتركيب على الشخصيات والأفاتار في برامج الـ 3D والألعاب.
              </p>
              <a
                href={activeJob.outputUrl}
                download={`nl-hair-mesh-${activeJob.id}.glb`}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-2 h-10 px-5 rounded-xl text-xs font-extrabold"
              >
                <Download className="w-4 h-4" />
                تنزيل مجسم 3D (.glb)
              </a>
            </div>
          ) : canCompareBeforeAfter && activeJob.outputUrl && activeJob.beforePreviewUrl ? (
            <div className="w-full space-y-3">
              <div className="relative w-full h-[380px] rounded-2xl overflow-hidden border border-white/15 bg-black/60 select-none">
                {/* After (Full Output) */}
                <img
                  src={activeJob.outputUrl}
                  alt="النتيجة بعد المعالجة"
                  className="absolute inset-0 w-full h-full object-contain"
                />
                {/* Before (Clipped Overlay) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                >
                  <img
                    src={activeJob.beforePreviewUrl}
                    alt="الصورة قبل المعالجة"
                    className="w-full h-full object-contain"
                  />
                </div>
                {/* Divider Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-pink-400 shadow-[0_0_12px_rgba(244,114,182,0.9)] pointer-events-none"
                  style={{ left: `${comparePosition}%` }}
                />
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-black/65 text-[10px] font-bold text-white/90">
                  بعد
                </span>
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md bg-black/65 text-[10px] font-bold text-white/90">
                  قبل
                </span>
              </div>

              <input
                type="range"
                aria-label="منزلق مقارنة قبل وبعد"
                min={0}
                max={100}
                value={comparePosition}
                onChange={(e) => setComparePosition(Number(e.target.value))}
                className="w-full accent-pink-400 cursor-ew-resize"
              />
            </div>
          ) : activeJob.outputUrl ? (
            <div className="relative w-full h-[380px] rounded-2xl overflow-hidden border border-white/15 bg-black/60 flex items-center justify-center">
              <img
                src={activeJob.outputUrl}
                alt="النتيجة النهائية"
                className="w-full h-full object-contain"
              />
            </div>
          ) : null}
        </div>

        {/* Actions Bar for Completed Job */}
        {activeJob?.status === 'completed' && activeJob.outputUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={activeJob.outputUrl}
                download={`nl-style-lab-${activeJob.modelId}.${
                  activeJob.outputFormat === 'model/gltf-binary'
                    ? 'glb'
                    : activeJob.outputFormat === 'video/mp4'
                      ? 'mp4'
                      : 'png'
                }`}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-extrabold"
              >
                <Download className="w-3.5 h-3.5" />
                تنزيل النتيجة
              </a>

              {activeJob.outputFormat === 'image/png' && onSendToVideo && (
                <button
                  type="button"
                  onClick={() => onSendToVideo(activeJob)}
                  className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-indigo-300" />
                  تحريك في استوديو الفيديو
                </button>
              )}

              {activeJob.outputFormat === 'image/png' && onSendToImages && (
                <button
                  type="button"
                  onClick={() => onSendToImages(activeJob)}
                  className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-pink-300" />
                  تعديل إضافي في استوديو الصور
                </button>
              )}
            </div>

            {isAdminUser && (activeJob.spaceId || activeJob.adminDiagnostics?.spaceId) && (
              <span className="text-[10px] font-mono text-amber-200/80">
                {activeJob.spaceId || activeJob.adminDiagnostics?.spaceId}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Session Job Tray */}
      {jobs.length > 0 && (
        <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-white/85">
            <Clock className="w-3.5 h-3.5 text-pink-300" />
            <span>سجل الجلسة الحالية ({jobs.length})</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {jobs.map((job) => {
              const selected = activeJob?.id === job.id;
              const routeBadge = resolveStyleLabRouteBadge(job);
              const downloadExt =
                job.outputFormat === 'model/gltf-binary'
                  ? 'glb'
                  : job.outputFormat === 'video/mp4'
                    ? 'mp4'
                    : 'png';
              return (
                <div
                  key={job.id}
                  onClick={() => onSelectJob(job.id)}
                  className={`relative rounded-xl border p-2.5 space-y-2 cursor-pointer transition-all ${
                    selected
                      ? 'border-pink-400 bg-pink-500/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="h-28 rounded-lg bg-black/50 overflow-hidden flex items-center justify-center">
                    {job.outputUrl && job.outputFormat === 'image/png' ? (
                      <img
                        src={job.outputUrl}
                        alt={job.modelTitleAr}
                        className="w-full h-full object-cover"
                      />
                    ) : job.outputFormat === 'model/gltf-binary' && job.outputUrl ? (
                      <Box className="w-7 h-7 text-amber-300" />
                    ) : job.status === 'failed' ? (
                      <XCircle className="w-6 h-6 text-rose-300" />
                    ) : (
                      <Loader2 className="w-6 h-6 animate-spin text-pink-300" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold text-white truncate">
                        {job.modelTitleAr}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {job.status === 'completed' && job.outputUrl && (
                          <a
                            href={job.outputUrl}
                            download={`nl-style-lab-${job.modelId}.${downloadExt}`}
                            onClick={(e) => e.stopPropagation()}
                            title="تنزيل"
                            className="p-1 rounded-md bg-white/10 hover:bg-pink-500/30 text-pink-200 transition"
                          >
                            <Download className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveJob(job.id);
                          }}
                          className="p-1 text-white/40 hover:text-rose-300 cursor-pointer"
                          aria-label="حذف من الجلسة"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 max-w-full text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-black/40 border border-white/10 text-amber-200/90">
                      <Route className="w-2.5 h-2.5 shrink-0 text-pink-300" />
                      <span className="truncate">{routeBadge}</span>
                    </div>

                    {job.status === 'failed' && isAdminUser && job.adminDiagnostics?.detail && (
                      <details
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-lg border border-amber-400/20 bg-black/50 p-1.5 text-[10px]"
                      >
                        <summary className="text-amber-200 font-bold cursor-pointer">
                          تشخيص تقني
                        </summary>
                        <p className="mt-1 font-mono text-amber-100/80 break-all">
                          {job.adminDiagnostics.detail}
                        </p>
                      </details>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
