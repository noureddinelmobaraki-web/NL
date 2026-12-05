/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * CreativeLabsTab — 8th Tab in `/ai-images` ("مختبرات إبداعية").
 * Zero Unicode emojis enforced across all labels and controls.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Clapperboard,
  Download,
  ImagePlus,
  Layers,
  Loader2,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CREATIVE_LAB_CATEGORIES,
  CREATIVE_LAB_MODELS,
  getCreativeLabModelById,
  type CreativeLabCategoryId,
  type CreativeLabModelId,
} from '../constants/creativeLabsModels';
import { useCreativeLab } from '../hooks/useCreativeLab';

export interface CreativeLabsTabProps {
  adminEmail?: string | null;
  onSendToBgRe: (imageUrl: string, name: string) => void;
  onSendToAiVideo: (imageUrl: string, prompt: string) => void;
}

export const CreativeLabsTab: React.FC<CreativeLabsTabProps> = ({
  adminEmail,
  onSendToBgRe,
  onSendToAiVideo,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<CreativeLabCategoryId>('sketch_control');
  const [selectedModelId, setSelectedModelId] =
    useState<CreativeLabModelId>('flux_canny_depth');
  const [prompt, setPrompt] = useState<string>('');
  const [azimuth, setAzimuth] = useState<number>(45);
  const [elevation, setElevation] = useState<number>(30);
  const [hardness, setHardness] = useState<number>(0.65);

  const [startFile, setStartFile] = useState<File | null>(null);
  const [startPreview, setStartPreview] = useState<string | null>(null);
  const [maskFile, setMaskFile] = useState<File | null>(null);
  const [maskPreview, setMaskPreview] = useState<string | null>(null);

  const startInputRef = useRef<HTMLInputElement | null>(null);
  const maskInputRef = useRef<HTMLInputElement | null>(null);

  const lab = useCreativeLab();

  useEffect(() => {
    return () => {
      if (startPreview) URL.revokeObjectURL(startPreview);
      if (maskPreview) URL.revokeObjectURL(maskPreview);
    };
  }, [maskPreview, startPreview]);

  const categoryModels = useMemo(
    () => CREATIVE_LAB_MODELS.filter((m) => m.category === activeCategory),
    [activeCategory],
  );

  const selectedModel = useMemo(
    () => getCreativeLabModelById(selectedModelId),
    [selectedModelId],
  );

  const handleSelectCategory = (cat: CreativeLabCategoryId) => {
    setActiveCategory(cat);
    const first = CREATIVE_LAB_MODELS.find((m) => m.category === cat);
    if (first) setSelectedModelId(first.id);
  };

  const handleUploadStart = (file: File | null) => {
    if (startPreview) URL.revokeObjectURL(startPreview);
    if (!file) {
      setStartFile(null);
      setStartPreview(null);
      return;
    }
    setStartFile(file);
    setStartPreview(URL.createObjectURL(file));
  };

  const handleUploadMask = (file: File | null) => {
    if (maskPreview) URL.revokeObjectURL(maskPreview);
    if (!file) {
      setMaskFile(null);
      setMaskPreview(null);
      return;
    }
    setMaskFile(file);
    setMaskPreview(URL.createObjectURL(file));
  };

  const handleRun = () => {
    void lab.runCreativeLab({
      modelId: selectedModelId,
      prompt,
      startImageFile: startFile,
      maskImageFile: maskFile,
      azimuth,
      elevation,
      hardness,
      adminEmail,
    });
  };

  return (
    <div className="space-y-5">
      {/* Category Switcher */}
      <div className="nl-studio-glass-panel rounded-2xl p-2 flex flex-wrap items-center gap-1.5">
        {CREATIVE_LAB_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`flex-1 min-w-[140px] rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-white text-black shadow-[0_8px_20px_rgba(0,0,0,0.8)]'
                  : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {cat.labelAr}
            </button>
          );
        })}
      </div>

      {lab.errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/50 bg-red-950/75 px-4 py-3 text-xs text-red-100 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-300" />
            <span>{lab.errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => lab.setErrorMessage(null)}
            className="underline text-red-200 hover:text-white cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Category Tools */}
        <div className="lg:col-span-4 nl-studio-glass-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
              <Layers className="w-4 h-4 text-zinc-200" />
              <span>أدوات المختبر ({categoryModels.length})</span>
            </div>
            <span className="text-[10px] text-zinc-400">معالجة سريعة</span>
          </div>

          <div className="space-y-2">
            {categoryModels.map((model) => {
              const active = model.id === selectedModelId;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setSelectedModelId(model.id)}
                  className={`w-full text-right p-3 rounded-2xl border transition cursor-pointer ${
                    active
                      ? 'border-white bg-white/12 text-white shadow-[0_0_20px_rgba(255,255,255,0.12)]'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">{model.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-lg border border-white/15 bg-black/50 text-zinc-200 shrink-0">
                      {model.badgeAr}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                    {model.descAr}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Controls + Result Viewer */}
        <div className="lg:col-span-8 space-y-4">
          {/* Input & Uploads */}
          <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Primary Image Slot */}
              <div className="rounded-2xl border border-white/12 bg-black/45 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-white">
                    <ImagePlus className="w-4 h-4 text-zinc-300" />
                    <span>الصورة الأساسية (Start / Sketch / Target)</span>
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {selectedModel.requiresStartImage ? 'مطلوبة' : 'اختيارية'}
                  </span>
                </div>

                <input
                  ref={startInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f) handleUploadStart(f);
                    e.target.value = '';
                  }}
                />

                {startPreview ? (
                  <div className="relative rounded-xl overflow-hidden border border-white/15 bg-black">
                    <img
                      src={startPreview}
                      alt="الصورة الأساسية"
                      className="w-full h-44 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => handleUploadStart(null)}
                      className="absolute top-2 left-2 p-1.5 rounded-lg bg-black/80 text-white hover:text-red-300 cursor-pointer"
                      aria-label="إزالة الصورة الأساسية"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startInputRef.current?.click()}
                    className="w-full h-36 rounded-xl border border-dashed border-white/25 hover:border-white/50 bg-white/[0.02] flex flex-col items-center justify-center gap-2 text-xs text-zinc-300 cursor-pointer"
                  >
                    <Upload className="w-5 h-5 text-zinc-400" />
                    <span>اضغط لرفع صورة (PNG / JPG / WebP)</span>
                  </button>
                )}
              </div>

              {/* Optional Mask Image Slot */}
              {selectedModel.supportsMaskImage && (
                <div className="rounded-2xl border border-white/12 bg-black/45 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-white">
                      <Layers className="w-4 h-4 text-zinc-300" />
                      <span>قناع التعديل / المسح (Mask - اختياري)</span>
                    </span>
                    <span className="text-[10px] text-zinc-400">أبيض على أسود</span>
                  </div>

                  <input
                    ref={maskInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) handleUploadMask(f);
                      e.target.value = '';
                    }}
                  />

                  {maskPreview ? (
                    <div className="relative rounded-xl overflow-hidden border border-white/15 bg-black">
                      <img
                        src={maskPreview}
                        alt="قناع التعديل"
                        className="w-full h-44 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => handleUploadMask(null)}
                        className="absolute top-2 left-2 p-1.5 rounded-lg bg-black/80 text-white hover:text-red-300 cursor-pointer"
                        aria-label="إزالة القناع"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => maskInputRef.current?.click()}
                      className="w-full h-36 rounded-xl border border-dashed border-white/25 hover:border-white/50 bg-white/[0.02] flex flex-col items-center justify-center gap-2 text-xs text-zinc-300 cursor-pointer"
                    >
                      <Upload className="w-5 h-5 text-zinc-400" />
                      <span>ارفع صورة القناع (Mask) لتحديد المنطقة بدقة</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Relighting Sliders (IC-Light) */}
            {selectedModel.supportsRelightControls && (
              <div className="rounded-2xl border border-white/15 bg-black/45 p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Sun className="w-4 h-4 text-zinc-200" />
                  <span>التحكم بزوايا الإضاءة ثلاثية الأبعاد (IC-Light)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>الاتجاه (Azimuth)</span>
                      <span>{azimuth}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={azimuth}
                      onChange={(e) => setAzimuth(Number(e.target.value))}
                      className="w-full accent-white cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>الارتفاع (Elevation)</span>
                      <span>{elevation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={90}
                      step={5}
                      value={elevation}
                      onChange={(e) => setElevation(Number(e.target.value))}
                      className="w-full accent-white cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>صلابة الإضاءة</span>
                      <span>{Math.round(hardness * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={hardness}
                      onChange={(e) => setHardness(Number(e.target.value))}
                      className="w-full accent-white cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Prompt & Submit */}
            <div className="space-y-2.5">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="اكتب وصف المعالجة أو التعديل المطلوب (بالعربية أو الإنجليزية)..."
                className="w-full rounded-xl border border-white/15 bg-black/55 px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-400">
                  الأداة المختارة: <strong className="text-white">{selectedModel.name}</strong>
                </span>
                <button
                  type="button"
                  disabled={lab.isRunning}
                  onClick={handleRun}
                  className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                >
                  {lab.isRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري المعالجة...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>تنفيذ المعالجة الإبداعية</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Result Stage */}
          {(lab.isRunning || lab.activeResult) && (
            <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3">
              {lab.isRunning && (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-zinc-200">
                  <Loader2 className="w-7 h-7 animate-spin text-white" />
                  <span>{lab.statusMessage || 'جاري التنفيذ...'}</span>
                </div>
              )}

              {lab.activeResult && !lab.isRunning && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <span className="text-xs font-bold text-white">
                      النتيجة — {lab.activeResult.modelName}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSendToBgRe(
                            lab.activeResult!.mediaUrl,
                            `${lab.activeResult!.modelId}.png`,
                          )
                        }
                        className="nl-studio-glass-btn inline-flex items-center gap-1 h-8 px-3 rounded-xl text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>تفريغ الخلفية (BG RE)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSendToAiVideo(
                            lab.activeResult!.mediaUrl,
                            lab.activeResult!.prompt,
                          )
                        }
                        className="nl-studio-glass-btn inline-flex items-center gap-1 h-8 px-3 rounded-xl text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Clapperboard className="w-3.5 h-3.5" />
                        <span>تحريك في استوديو الفيديو</span>
                      </button>
                      <a
                        href={lab.activeResult.mediaUrl}
                        download={`nl-creative-lab-${lab.activeResult.modelId}.${
                          lab.activeResult.isSvg ? 'svg' : 'png'
                        }`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 h-8 px-3.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-[11px] font-extrabold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{lab.activeResult.isSvg ? 'تحميل SVG' : 'تحميل PNG'}</span>
                      </a>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/12 bg-black/70 p-2 flex items-center justify-center">
                    <img
                      src={lab.activeResult.mediaUrl}
                      alt={lab.activeResult.modelName}
                      referrerPolicy="no-referrer"
                      className="max-h-[440px] w-auto rounded-xl object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
