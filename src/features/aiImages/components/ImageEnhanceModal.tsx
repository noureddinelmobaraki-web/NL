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
  type ImageEnhanceModelId,
  useImageEnhance,
} from '../hooks/useImageEnhance';

const ENHANCE_MODEL_EN: Record<
  ImageEnhanceModelId,
  { badge: string; desc: string }
> = {
  seedvr2_3b: {
    badge: 'Flagship · Photoreal',
    desc: 'Ultra-high-resolution upscaling with realistic fine texture reconstruction.',
  },
  flux_controlnet_upscaler: {
    badge: 'Creative · 4K',
    desc: 'Rebuilds cinematic visual detail while preserving the original composition.',
  },
  finegrain_enhancer: {
    badge: 'Photo · Crisp Edges',
    desc: 'Enhances optical sharpness and removes noise with natural color fidelity.',
  },
  codeformer: {
    badge: 'Face Restoration',
    desc: 'Restores facial features, eyes, and skin clarity with tunable fidelity control.',
  },
};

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
    onSaveEnhancedToHistory(result.imageUrl, activeSpec.titleEn);
    setSavedFlag(true);
  };

  return (
    <div
      dir="ltr"
      role="dialog"
      aria-modal="true"
      aria-label="4K Super-Resolution & Face Restoration Studio"
      className="fixed inset-0 z-[9200] flex items-center justify-center px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:p-6 bg-slate-900/50 sm:backdrop-blur-md animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunning) {
          resetEnhance();
          onClose();
        }
      }}
    >
      <div className="nl-prism-surface nl-prism-scroll relative w-full max-w-4xl max-h-full sm:max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain rounded-3xl text-slate-900 p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-900/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700 shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                4K Upscale &amp; Face Restoration
              </h2>
              <p className="text-xs text-slate-600">
                4 specialized neural engines for super-resolution, optical sharpening, and facial recovery
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetEnhance();
              onClose();
            }}
            className="nl-prism-btn w-11 h-11 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-slate-700 hover:text-slate-900 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
          {/* Controls Column */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-2">
                Select Enhancement Engine
              </label>
              <div className="space-y-2">
                {IMAGE_ENHANCE_MODELS.map((m) => {
                  const active = m.id === selectedModel;
                  const meta = ENHANCE_MODEL_EN[m.id];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isRunning}
                      data-selected={active ? 'true' : undefined}
                      onClick={() => setSelectedModel(m.id)}
                      className="nl-prism-card nl-prism-interactive w-full text-left p-3 pl-4 rounded-2xl cursor-pointer disabled:opacity-60"
                    >
                      <span className="nl-prism-spine" aria-hidden="true" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">{m.titleEn}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold shrink-0 ${
                            active
                              ? 'bg-sky-50 border-sky-200 text-sky-800'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          {meta.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{meta.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scale Selector */}
            {activeSpec.supportsScale && (
              <div className="nl-prism-well p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="inline-flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Upscale Factor</span>
                  </span>
                  <span className="font-mono text-sky-700">{scale}x</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 4] as const).map((factor) => (
                    <button
                      key={factor}
                      type="button"
                      disabled={isRunning}
                      data-active={scale === factor ? 'true' : undefined}
                      onClick={() => setScale(factor)}
                      className="nl-prism-chip h-10 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {scale === factor && <span className="nl-prism-chip-dot" aria-hidden="true" />}
                      <span>{factor}x ({factor === 4 ? '4K Ultra' : '2K HD'})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* CodeFormer Fidelity Slider */}
            {activeSpec.supportsFidelity && (
              <div className="nl-prism-well p-3.5 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="inline-flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-violet-600" />
                    <span>Restoration Fidelity</span>
                  </span>
                  <span className="font-mono text-violet-700">{Math.round(fidelity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={fidelity}
                  disabled={isRunning}
                  onChange={(e) => setFidelity(parseFloat(e.target.value))}
                  className="nl-prism-slider w-full"
                />
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Max Restoration (0.1)</span>
                  <span>Strict Identity (1.0)</span>
                </div>
              </div>
            )}

            {/* Optional Guidance Prompt */}
            {activeSpec.supportsPrompt && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Detail Guidance Prompt (Optional)
                </label>
                <input
                  type="text"
                  value={prompt}
                  disabled={isRunning}
                  placeholder={sourcePrompt || 'e.g., realistic skin pores, sharp studio lighting, 8k...'}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="nl-prism-input w-full h-10 px-3 rounded-xl text-xs"
                />
              </div>
            )}

            {/* Action Button */}
            <button
              type="button"
              disabled={isRunning}
              data-loading={isRunning ? 'true' : undefined}
              onClick={handleRunEnhance}
              className="nl-prism-cta w-full h-11 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{statusMessage || 'Enhancing resolution...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Start Enhancement</span>
                </>
              )}
            </button>

            {errorMessage && (
              <div className="p-3 rounded-2xl border border-rose-300 bg-rose-50/90 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            {isAdmin && result?.diagnostics && (
              <div className="p-2.5 rounded-xl border border-slate-300 bg-slate-100/95 text-[11px] text-slate-900 font-mono" dir="ltr">
                <div>Space: {result.diagnostics.spaceId || 'verified-space'}</div>
                {result.diagnostics.apiName && <div>Endpoint: {result.diagnostics.apiName}</div>}
              </div>
            )}
          </div>

          {/* Preview / Before-After Compare Column */}
          <div className="nl-prism-well lg:col-span-7 flex flex-col justify-between rounded-2xl p-4 min-h-[340px]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-slate-800">
                {result?.imageUrl ? 'Interactive Compare (Before / After)' : 'Source Image Preview'}
              </span>
              {result?.imageUrl && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-600">Split:</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    className="nl-prism-slider w-28"
                  />
                </div>
              )}
            </div>

            {/* Stage */}
            <div className="nl-prism-frame relative flex-1 flex items-center justify-center overflow-hidden rounded-xl min-h-[260px]">
              {!result?.imageUrl ? (
                <img
                  src={sourceImageUrl}
                  alt="Source image"
                  className="max-h-[360px] w-auto object-contain rounded-lg"
                />
              ) : (
                <div className="relative w-full h-full flex items-center justify-center select-none overflow-hidden">
                  {/* After (Enhanced) Full Image */}
                  <img
                    src={result.imageUrl}
                    alt="Enhanced result"
                    className="max-h-[360px] w-auto object-contain"
                  />
                  {/* Before (Original) Clipped Overlay */}
                  <div
                    className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <img
                      src={sourceImageUrl}
                      alt="Before enhancement"
                      className="max-h-[360px] w-auto object-contain"
                    />
                  </div>
                  {/* Badges */}
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-white/90 border border-slate-900/15 text-[11px] font-bold text-slate-900 shadow-sm">
                    Before
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-sky-400/40 text-[11px] font-bold text-white shadow-sm">
                    After ({scale}x)
                  </span>
                </div>
              )}
            </div>

            {/* Footer actions when result is ready */}
            {result?.imageUrl && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 mt-4 pt-3 border-t border-slate-900/10">
                {onSaveEnhancedToHistory && (
                  <button
                    type="button"
                    onClick={handleSaveToStudio}
                    disabled={savedFlag}
                    className="nl-prism-btn h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{savedFlag ? 'Saved to Studio' : 'Save Copy to Studio'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDownloadEnhanced}
                  className="nl-prism-cta h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Enhanced (PNG)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
