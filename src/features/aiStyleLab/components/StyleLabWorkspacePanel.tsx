import React from 'react';
import {
  Film,
  ImagePlus,
  Loader2,
  Shirt,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { STYLE_LAB_GARMENT_CATEGORIES } from '../constants/styleLabModels';
import type { StyleLabGarmentCategory, StyleLabModelSpec } from '../types/aiStyleLab.types';

export interface StyleLabWorkspacePanelProps {
  selectedModel: StyleLabModelSpec;
  prompt: string;
  onChangePrompt: (value: string) => void;
  negativePrompt: string;
  onChangeNegativePrompt: (value: string) => void;
  primaryImageFile: File | null;
  primaryPreviewUrl: string | null;
  onChangePrimaryImage: (file: File | null) => void;
  secondaryImageFile: File | null;
  secondaryPreviewUrl: string | null;
  onChangeSecondaryImage: (file: File | null) => void;
  drivingVideoFile: File | null;
  drivingVideoPreviewUrl: string | null;
  onChangeDrivingVideo: (file: File | null) => void;
  garmentCategory: StyleLabGarmentCategory;
  onChangeGarmentCategory: (cat: StyleLabGarmentCategory) => void;
  ageShift: number;
  onChangeAgeShift: (val: number) => void;
  smileRatio: number;
  onChangeSmileRatio: (val: number) => void;
  eyeOpenRatio: number;
  onChangeEyeOpenRatio: (val: number) => void;
  hairStylePrompt: string;
  onChangeHairStylePrompt: (val: string) => void;
  makeupPrompt: string;
  onChangeMakeupPrompt: (val: string) => void;
  steps: number;
  onChangeSteps: (val: number) => void;
  seedInput: string;
  onChangeSeedInput: (val: string) => void;
  activeInFlightCount: number;
  batchJobCount?: number;
  onSubmit: () => void;
}

export const StyleLabWorkspacePanel: React.FC<StyleLabWorkspacePanelProps> = ({
  selectedModel,
  prompt,
  onChangePrompt,
  negativePrompt,
  onChangeNegativePrompt,
  primaryImageFile,
  primaryPreviewUrl,
  onChangePrimaryImage,
  secondaryImageFile,
  secondaryPreviewUrl,
  onChangeSecondaryImage,
  drivingVideoFile,
  drivingVideoPreviewUrl,
  onChangeDrivingVideo,
  garmentCategory,
  onChangeGarmentCategory,
  ageShift,
  onChangeAgeShift,
  smileRatio,
  onChangeSmileRatio,
  eyeOpenRatio,
  onChangeEyeOpenRatio,
  hairStylePrompt,
  onChangeHairStylePrompt,
  makeupPrompt,
  onChangeMakeupPrompt,
  steps,
  onChangeSteps,
  seedInput,
  onChangeSeedInput,
  activeInFlightCount,
  batchJobCount = 0,
  onSubmit,
}) => {
  const showSecondarySlot = Boolean(selectedModel.secondaryLabelAr);

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Adaptive Media Upload Slots */}
      <div className={`grid grid-cols-1 ${showSecondarySlot ? 'md:grid-cols-2' : ''} gap-3`}>
        {/* Primary Image Slot */}
        <div className="nl-studio-glass-surface rounded-xl p-3 space-y-2 border border-white/10">
          <div className="flex items-center justify-between text-xs font-bold text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-pink-300" />
              {selectedModel.primaryLabelAr}
            </span>
            {primaryImageFile && (
              <button
                type="button"
                onClick={() => onChangePrimaryImage(null)}
                className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 text-[11px] cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> إزالة
              </button>
            )}
          </div>

          {primaryPreviewUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-white/15 bg-black/50 h-44 flex items-center justify-center">
              <img
                src={primaryPreviewUrl}
                alt="الصورة الأساسية"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-pink-400/35 bg-black/30 h-44 cursor-pointer hover:border-pink-400/70 transition-colors">
              <ImagePlus className="w-6 h-6 text-pink-300/80" />
              <span className="text-xs font-semibold text-white/75">اختر الصورة الأساسية (PNG / JPG / WEBP)</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onChangePrimaryImage(e.target.files?.[0] || null)}
              />
            </label>
          )}
        </div>

        {/* Secondary Image Slot (Target Face / Garment / Reference Hair/Makeup) */}
        {showSecondarySlot && (
          <div className="nl-studio-glass-surface rounded-xl p-3 space-y-2 border border-white/10">
            <div className="flex items-center justify-between text-xs font-bold text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <Shirt className="w-3.5 h-3.5 text-amber-300" />
                {selectedModel.secondaryLabelAr}
              </span>
              {secondaryImageFile && (
                <button
                  type="button"
                  onClick={() => onChangeSecondaryImage(null)}
                  className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> إزالة
                </button>
              )}
            </div>

            {secondaryPreviewUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-white/15 bg-black/50 h-44 flex items-center justify-center">
                <img
                  src={secondaryPreviewUrl}
                  alt="الصورة المرجعية الثانية"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400/35 bg-black/30 h-44 cursor-pointer hover:border-amber-400/70 transition-colors">
                <ImagePlus className="w-6 h-6 text-amber-300/80" />
                <span className="text-xs font-semibold text-white/75">
                  {selectedModel.requiresSecondaryImage
                    ? 'ارفع الصورة المرجعية المطلوبة'
                    : 'ارفع مرجعاً إضافياً (اختياري)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onChangeSecondaryImage(e.target.files?.[0] || null)}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Optional Driving Video for Expressions */}
      {selectedModel.supportsDrivingVideo && (
        <div className="nl-studio-glass-surface rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 border border-white/10">
          <div className="flex items-center gap-2 text-xs text-white/80">
            <Film className="w-4 h-4 text-pink-300" />
            <span>فيديو مرجعي لقيادة التعابير (اختياري MP4):</span>
            {drivingVideoFile && (
              <span className="text-[11px] text-emerald-300 font-semibold truncate max-w-[180px]">
                {drivingVideoFile.name}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {drivingVideoPreviewUrl && (
              <button
                type="button"
                onClick={() => onChangeDrivingVideo(null)}
                className="text-xs text-rose-300 hover:underline cursor-pointer"
              >
                مسح
              </button>
            )}
            <label className="nl-studio-glass-btn px-3 h-8 inline-flex items-center rounded-lg text-xs font-bold cursor-pointer">
              رفع فيديو تعابير
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => onChangeDrivingVideo(e.target.files?.[0] || null)}
              />
            </label>
          </div>
        </div>
      )}

      {/* Window-Specific Specialty Controls */}
      {selectedModel.supportsGarmentCategory && (
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">فئة الملابس المستهدفة</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {STYLE_LAB_GARMENT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChangeGarmentCategory(cat.id)}
                className={`h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  garmentCategory === cat.id
                    ? 'border-pink-400 bg-pink-500/20 text-white'
                    : 'border-white/10 bg-white/[0.04] text-white/70 hover:text-white'
                }`}
              >
                {cat.labelAr}
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedModel.supportsAgeSlider && (
        <div className="nl-studio-glass-surface rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-white/85">
            <span>محور التحول العمري المستهدف</span>
            <span className="text-amber-300 font-extrabold">
              {ageShift === 0 ? 'العمر الحالي (0)' : ageShift > 0 ? `+${ageShift} سنة (أكبر)` : `${ageShift} سنة (أصغر)`}
            </span>
          </div>
          <input
            type="range"
            min={-40}
            max={40}
            step={5}
            value={ageShift}
            onChange={(e) => onChangeAgeShift(Number(e.target.value))}
            className="w-full accent-pink-400"
          />
          <div className="flex justify-between text-[10px] text-white/50">
            <span>-40 (طفولة/شباب)</span>
            <span>متعادل</span>
            <span>+40 (كبر السن)</span>
          </div>
        </div>
      )}

      {selectedModel.supportsExpressionSliders && (
        <div className="nl-studio-glass-surface rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-white/85">
              <span>درجة الابتسامة</span>
              <span className="text-pink-300">{smileRatio.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={1.0}
              step={0.05}
              value={smileRatio}
              onChange={(e) => onChangeSmileRatio(Number(e.target.value))}
              className="w-full accent-pink-400"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-white/85">
              <span>انفتاح العينين</span>
              <span className="text-amber-300">{eyeOpenRatio.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={0.8}
              step={0.05}
              value={eyeOpenRatio}
              onChange={(e) => onChangeEyeOpenRatio(Number(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>
        </div>
      )}

      {selectedModel.supportsHairControls && (
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">
            تخصيص لون وقصة الشعر (اختياري)
          </label>
          <input
            type="text"
            value={hairStylePrompt}
            onChange={(e) => onChangeHairStylePrompt(e.target.value)}
            placeholder="مثال: شعر قصير مموج بلون كستنائي دافئ مع لمعان طبيعي..."
            className="w-full h-11 sm:h-10 rounded-xl border border-white/15 bg-black/45 px-3 text-base sm:text-xs text-white focus:border-pink-400 focus:outline-none"
          />
        </div>
      )}

      {selectedModel.supportsMakeupControls && (
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">
            وصف أسلوب المكياج الرقمي (اختياري)
          </label>
          <input
            type="text"
            value={makeupPrompt}
            onChange={(e) => onChangeMakeupPrompt(e.target.value)}
            placeholder="مثال: مكياج ناعم مسائي، ظلال برونزية وروج مخملي طبيعي..."
            className="w-full h-11 sm:h-10 rounded-xl border border-white/15 bg-black/45 px-3 text-base sm:text-xs text-white focus:border-pink-400 focus:outline-none"
          />
        </div>
      )}

      {/* Prompt & Negative Prompt */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <label className="text-xs font-bold text-white/85 block">
            الوصف الإبداعي أو التوجيه الدقيق
          </label>
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => onChangePrompt(e.target.value)}
            placeholder="صف تفاصيل الإضاءة أو الوضعية أو المشهد أو الزوايا المطلوبة..."
            className="w-full rounded-xl border border-white/15 bg-black/45 p-3 text-base sm:text-xs text-white focus:border-pink-400 focus:outline-none resize-none"
          />
        </div>

        <details className="nl-studio-glass-surface rounded-xl px-3 py-2">
          <summary className="text-[11px] font-bold text-white/70 cursor-pointer flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-pink-300" />
            <span>خيارات متقدمة (البرومبت السلبي، الخطوات، البذرة)</span>
          </summary>
          <div className="mt-3 space-y-3">
            <input
              type="text"
              value={negativePrompt}
              onChange={(e) => onChangeNegativePrompt(e.target.value)}
              placeholder="البرومبت السلبي: تشوه ملامح، ضبابية، تداخل ألوان..."
              className="w-full h-11 sm:h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-base sm:text-xs text-white focus:border-pink-400 focus:outline-none"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-white/75 mb-1">
                  <span>خطوات التنعيم</span>
                  <span>{steps}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={40}
                  step={2}
                  value={steps}
                  onChange={(e) => onChangeSteps(Number(e.target.value))}
                  className="w-full accent-pink-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/75 mb-1">البذرة (Seed)</label>
                <input
                  type="number"
                  value={seedInput}
                  onChange={(e) => onChangeSeedInput(e.target.value)}
                  placeholder="عشوائي"
                  className="w-full h-11 sm:h-8 rounded-lg border border-white/15 bg-black/50 px-2.5 text-base sm:text-xs text-white focus:border-pink-400 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </details>
      </div>

      {/* Primary Action */}
      <button
        type="button"
        onClick={onSubmit}
        disabled={batchJobCount > 0 ? activeInFlightCount >= 3 : activeInFlightCount >= 2}
        className="nl-studio-glass-btn-primary w-full h-11 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {activeInFlightCount > 0 ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>تشغيل معالجة المختبر ({activeInFlightCount} قيد التنفيذ)</span>
          </>
        ) : batchJobCount > 0 ? (
          <>
            <Wand2 className="w-4 h-4" />
            <span>توليد متوازي ({batchJobCount} مهمة)</span>
            <Sparkles className="w-3.5 h-3.5" />
          </>
        ) : (
          <>
            <Wand2 className="w-4 h-4" />
            <span>تنفيذ المعالجة الآن</span>
            <Sparkles className="w-3.5 h-3.5" />
          </>
        )}
      </button>
    </div>
  );
};
