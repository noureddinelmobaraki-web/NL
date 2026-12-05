import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Download,
  Check,
  Loader2,
  Sliders,
  Maximize2,
  Wand2,
  AlertCircle,
} from 'lucide-react';
import {
  IMAGE_ENHANCE_MODELS,
  useImageEnhance,
} from '../hooks/useImageEnhance';

export interface ImageEnhanceModalProps {
  open: boolean;
  sourceImageUrl: string | null;
  sourcePrompt?: string;
  isAdmin?: boolean;
  onClose: () => void;
  onSaveEnhancedToHistory?: (enhancedImageUrl: string, modelLabel: string) => void;
}

export const ImageEnhanceModal: React.FC<ImageEnhanceModalProps> = ({
  open,
  sourceImageUrl,
  sourcePrompt = '',
  isAdmin = false,
  onClose,
  onSaveEnhancedToHistory,
}) => {
  const {
    selectedModel,
    setSelectedModel,
    scale,
    setScale,
    fidelity,
    setFidelity,
    prompt,
    setPrompt,
    status,
    statusMessage,
    errorMessage,
    result,
    startEnhance,
    resetEnhance,
  } = useImageEnhance();

  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [savedFlag, setSavedFlag] = useState<boolean>(false);

  if (!open || !sourceImageUrl) return null;

  const activeSpec =
    IMAGE_ENHANCE_MODELS.find((m) => m.id === selectedModel) ?? IMAGE_ENHANCE_MODELS[0];

  const isRunning = status === 'starting' || status === 'polling';

  const handleRunEnhance = () => {
    setSavedFlag(false);
    void startEnhance(sourceImageUrl);
  };

  const handleDownloadEnhanced = async () => {
    if (!result?.imageUrl) return;
    try {
      const res = await fetch(result.imageUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nl-enhanced-${selectedModel}-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1800);
    } catch {
      const a = document.createElement('a');
      a.href = result.imageUrl;
      a.download = `nl-enhanced-${selectedModel}-${Date.now()}.png`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleSaveToStudio = () => {
    if (!result?.imageUrl || !onSaveEnhancedToHistory) return;
    onSaveEnhancedToHistory(result.imageUrl, activeSpec.titleAr);
    setSavedFlag(true);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9200] flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xl animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunning) {
          resetEnhance();
          onClose();
        }
      }}
    >
      <div className="nl-studio-glass-panel relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-white/15 bg-zinc-950/90 text-white shadow-2xl p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-500/30 to-sky-500/30 border border-purple-400/30 flex items-center justify-center text-purple-200">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                استوديو تحسين الدقة الفائقة وترميم الوجوه (4K)
              </h2>
              <p className="text-xs text-white/65">
                4 محركات عصبية متخصصة لتكبير الصور، تعزيز الحدة الفوتوغرافية، وترميم الملامح
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetEnhance();
              onClose();
            }}
            className="nl-studio-glass-btn w-9 h-9 rounded-xl flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
          {/* Controls Column */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-white/80 mb-2">
                اختر محرك التحسين أو الترميم:
              </label>
              <div className="space-y-2">
                {IMAGE_ENHANCE_MODELS.map((m) => {
                  const active = m.id === selectedModel;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setSelectedModel(m.id)}
                      className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'border-purple-400/70 bg-purple-500/15 text-white shadow-sm'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06] text-white/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold">{m.titleAr}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white/10 text-purple-200 font-semibold shrink-0">
                          {m.badgeAr}
                        </span>
                      </div>
                      <p className="text-[11px] text-white/60 mt-1 leading-relaxed">{m.descAr}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scale Selector */}
            {activeSpec.supportsScale && (
              <div className="p-3.5 rounded-2xl border border-white/10 bg-white/[0.03] space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white/85">
                  <span className="inline-flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>مضاعف التكبير (Upscale Factor):</span>
                  </span>
                  <span className="text-sky-300">{scale}x</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 4] as const).map((factor) => (
                    <button
                      key={factor}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setScale(factor)}
                      className={`h-9 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        scale === factor
                          ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                          : 'border-white/10 bg-white/[0.03] text-white/70 hover:text-white'
                      }`}
                    >
                      تكبير {factor}x ({factor === 4 ? '4K Ultra' : '2K HD'})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* CodeFormer Fidelity Slider */}
            {activeSpec.supportsFidelity && (
              <div className="p-3.5 rounded-2xl border border-white/10 bg-white/[0.03] space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white/85">
                  <span className="inline-flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-purple-400" />
                    <span>توازن الترميم والمطابقة للأصل (Fidelity):</span>
                  </span>
                  <span className="text-purple-300">{Math.round(fidelity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={fidelity}
                  disabled={isRunning}
                  onChange={(e) => setFidelity(parseFloat(e.target.value))}
                  className="w-full accent-purple-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-white/50">
                  <span>ترميم إبداعي أقصى (0.1)</span>
                  <span>مطابقة صارمة للملامح (1.0)</span>
                </div>
              </div>
            )}

            {/* Optional Guidance Prompt */}
            {activeSpec.supportsPrompt && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-white/80">
                  وصف توجيهي للتفاصيل (اختياري):
                </label>
                <input
                  type="text"
                  value={prompt}
                  disabled={isRunning}
                  placeholder={sourcePrompt || 'مثال: تفاصيل بشرة واقعية، إضاءة سينمائية حادة، 8k...'}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-white/12 bg-black/40 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-purple-400"
                />
              </div>
            )}

            {/* Action Button */}
            <button
              type="button"
              disabled={isRunning}
              onClick={handleRunEnhance}
              className="nl-studio-glass-btn-primary w-full h-11 rounded-2xl text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{statusMessage || 'جاري تحسين الدقة...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>بدء التحسين والترميم الآن</span>
                </>
              )}
            </button>

            {errorMessage && (
              <div className="p-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {isAdmin && result?.diagnostics && (
              <div className="p-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 text-[11px] text-amber-200 font-mono" dir="ltr">
                <div>Space: {result.diagnostics.spaceId || 'verified-space'}</div>
                {result.diagnostics.apiName && <div>Endpoint: {result.diagnostics.apiName}</div>}
              </div>
            )}
          </div>

          {/* Preview / Before-After Compare Column */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/10 bg-black/45 p-4 min-h-[340px]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-white/80">
                {result?.imageUrl ? 'مقارنة تفاعلية (قبل / بعد التحسين)' : 'معاينة الصورة المصدر'}
              </span>
              {result?.imageUrl && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-white/60">حرك المؤشر للمقارنة:</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    className="w-28 accent-sky-400 cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Stage */}
            <div className="relative flex-1 flex items-center justify-center overflow-hidden rounded-xl bg-zinc-900/80 border border-white/10 min-h-[260px]">
              {!result?.imageUrl ? (
                <img
                  src={sourceImageUrl}
                  alt="الصورة المصدر"
                  className="max-h-[360px] w-auto object-contain rounded-lg"
                />
              ) : (
                <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden">
                  {/* After (Enhanced) Full Image */}
                  <img
                    src={result.imageUrl}
                    alt="بعد التحسين"
                    className="max-h-[360px] w-auto object-contain"
                  />
                  {/* Before (Original) Clipped Overlay */}
                  <div
                    className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <img
                      src={sourceImageUrl}
                      alt="قبل التحسين"
                      className="max-h-[360px] w-auto object-contain"
                    />
                  </div>
                  {/* Badges */}
                  <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 text-[11px] font-bold text-white/90">
                    قبل
                  </span>
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-purple-600/80 border border-purple-300/30 text-[11px] font-bold text-white">
                    بعد ({scale}x)
                  </span>
                </div>
              )}
            </div>

            {/* Footer actions when result is ready */}
            {result?.imageUrl && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 mt-4 pt-3 border-t border-white/10">
                {onSaveEnhancedToHistory && (
                  <button
                    type="button"
                    onClick={handleSaveToStudio}
                    disabled={savedFlag}
                    className="nl-studio-glass-btn h-9 px-3.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{savedFlag ? 'تم الحفظ في سجل الاستوديو' : 'حفظ كنسخة في الاستوديو'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDownloadEnhanced}
                  className="nl-studio-glass-btn-primary h-9 px-4 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل الصورة المحسّنة (PNG)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
