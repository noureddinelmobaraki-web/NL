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
  Box,
  Check,
  Clapperboard,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  Route,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AdminActiveTestBanner,
  StudioAdminRouteDrawer,
} from '../../studioAdmin/StudioAdminRouteDrawer';
import { useStudioModelManager } from '../../studioAdmin/useStudioModelManager';
import {
  CREATIVE_LAB_CATEGORIES,
  CREATIVE_LAB_MODELS,
  getCreativeLabModelById,
  type CreativeLabCategoryId,
  type CreativeLabModelId,
} from '../constants/creativeLabsModels';
import { useCreativeLab } from '../hooks/useCreativeLab';
import { GlbOrbitViewer } from './GlbOrbitViewer';

export interface CreativeLabsTabProps {
  adminEmail?: string | null;
  onSendToBgRe: (imageUrl: string, name: string) => void;
  onSendToAiVideo: (imageUrl: string, prompt: string) => void;
}

const CATEGORY_LABEL_EN: Record<CreativeLabCategoryId, string> = {
  ocr_code_forensics: 'OCR, UI Code & Forensics',
  svg_360_3d: 'SVG, 360 & 3DGS',
  erase_relight: 'Erase & Relight',
  game_pbr_pixel: 'Game, PBR & Pixel',
  colorize_art: 'Colorize & Art',
  sketch_control: 'Sketch & Control',
  outpaint_fill: 'Outpaint & Fill',
  relight_color: 'Relight & Color',
  stickers_svg: 'Stickers & Vector',
  depth_pbr: 'Depth & Normals',
};

export const CreativeLabsTab: React.FC<CreativeLabsTabProps> = ({
  adminEmail,
  onSendToBgRe,
  onSendToAiVideo,
}) => {
  const adminManager = useStudioModelManager('aiImages');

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
  const [routeDrawerModel, setRouteDrawerModel] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [copiedText, setCopiedText] = useState<boolean>(false);

  const startInputRef = useRef<HTMLInputElement | null>(null);
  const maskInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = useRef<{ start: string | null; mask: string | null }>({
    start: null,
    mask: null,
  });

  const lab = useCreativeLab();

  useEffect(() => {
    return () => {
      if (previewUrlsRef.current.start) URL.revokeObjectURL(previewUrlsRef.current.start);
      if (previewUrlsRef.current.mask) URL.revokeObjectURL(previewUrlsRef.current.mask);
      previewUrlsRef.current = { start: null, mask: null };
    };
  }, []);

  const categoryModels = useMemo(() => {
    const raw = CREATIVE_LAB_MODELS.filter((m) => m.category === activeCategory);
    return adminManager.resolveModelsForWindow(
      `creative_lab_${activeCategory}`,
      raw,
    ).visibleModels;
  }, [activeCategory, adminManager]);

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
    if (previewUrlsRef.current.start) {
      URL.revokeObjectURL(previewUrlsRef.current.start);
      previewUrlsRef.current.start = null;
    }
    if (!file) {
      setStartFile(null);
      setStartPreview(null);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlsRef.current.start = nextUrl;
    setStartFile(file);
    setStartPreview(nextUrl);
  };

  const handleUploadMask = (file: File | null) => {
    if (previewUrlsRef.current.mask) {
      URL.revokeObjectURL(previewUrlsRef.current.mask);
      previewUrlsRef.current.mask = null;
    }
    if (!file) {
      setMaskFile(null);
      setMaskPreview(null);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlsRef.current.mask = nextUrl;
    setMaskFile(file);
    setMaskPreview(nextUrl);
  };

  const handleRun = () => {
    const pinnedRouteKey = adminManager.getPinnedRouteKey(selectedModelId);
    const activeTest =
      adminManager.isAdmin &&
      adminManager.activeTestRoute?.modelId === selectedModelId
        ? adminManager.activeTestRoute
        : null;

    void lab.runCreativeLab({
      modelId: selectedModelId,
      prompt,
      startImageFile: startFile,
      maskImageFile: maskFile,
      azimuth,
      elevation,
      hardness,
      pinnedRouteKey,
      adminTestRouteKey: activeTest?.routeKey,
      adminTestSpaceId: activeTest?.customSpaceId,
      adminEmail,
    });
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const RARE_2026_CATEGORY_ORDER: readonly CreativeLabCategoryId[] = useMemo(
    () => [
      'ocr_code_forensics',
      'svg_360_3d',
      'erase_relight',
      'game_pbr_pixel',
      'colorize_art',
    ],
    [],
  );

  const orderedCategories = useMemo(() => {
    const rareSet = new Set<CreativeLabCategoryId>(RARE_2026_CATEGORY_ORDER);
    const rareFirst = RARE_2026_CATEGORY_ORDER.map((id) =>
      CREATIVE_LAB_CATEGORIES.find((c) => c.id === id),
    ).filter((c): c is (typeof CREATIVE_LAB_CATEGORIES)[number] => Boolean(c));
    const classics = CREATIVE_LAB_CATEGORIES.filter((c) => !rareSet.has(c.id));
    return [...rareFirst, ...classics];
  }, [RARE_2026_CATEGORY_ORDER]);

  const rareCategorySet = useMemo(
    () => new Set<CreativeLabCategoryId>(RARE_2026_CATEGORY_ORDER),
    [RARE_2026_CATEGORY_ORDER],
  );

  return (
    <div dir="ltr" className="space-y-5">
      {/* Category Switcher — Horizontally Scrollable Frosted Segmented Rail */}
      <div className="nl-prism-tabs rounded-2xl p-1.5">
        <div
          role="tablist"
          aria-label="Creative Labs Categories"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {orderedCategories.map((cat) => {
            const active = activeCategory === cat.id;
            const isRare2026 = rareCategorySet.has(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? 'true' : undefined}
                onClick={() => handleSelectCategory(cat.id)}
                className="nl-prism-chip inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 py-2 text-xs font-bold"
              >
                {active ? (
                  <span className="nl-prism-chip-dot" aria-hidden="true" />
                ) : isRare2026 ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500"
                  />
                ) : null}
                <span>{CATEGORY_LABEL_EN[cat.id] || cat.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AdminActiveTestBanner manager={adminManager} />

      {lab.errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-2xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{lab.errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => lab.setErrorMessage(null)}
            className="cursor-pointer font-semibold text-rose-800 underline hover:text-rose-950"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Category Tools */}
        <div className="nl-prism-surface space-y-2.5 rounded-2xl p-4 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <Layers className="h-4 w-4 text-sky-700" />
              <span>Lab Tools ({categoryModels.length})</span>
            </div>
            <span className="text-[10px] font-medium text-slate-600">Fast Inference</span>
          </div>

          <div className="nl-prism-scroll max-h-[600px] space-y-2 overflow-y-auto pr-1">
            {categoryModels.map((model) => {
              const active = model.id === selectedModelId;
              return (
                <div
                  key={model.id}
                  role="button"
                  tabIndex={0}
                  data-selected={active ? 'true' : undefined}
                  onClick={() => setSelectedModelId(model.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedModelId(model.id);
                    }
                  }}
                  className="nl-prism-card nl-prism-interactive relative w-full cursor-pointer rounded-2xl p-3 pl-4 text-left"
                >
                  <span className="nl-prism-spine" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      {model.displayName}
                    </span>
                    <span className="shrink-0 rounded-lg border border-slate-900/12 bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {model.outputsGlb ? '3D GLB' : model.outputsText ? 'Text / Code' : model.requiresStartImage ? 'Image In' : 'Studio'}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {model.outputsGlb && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        <Box className="h-2.5 w-2.5" />
                        <span>3D GLB</span>
                      </span>
                    )}
                    {model.outputsText && (
                      <span className="inline-flex items-center gap-1 rounded border border-sky-500/35 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                        <FileText className="h-2.5 w-2.5" />
                        <span>Text / Code</span>
                      </span>
                    )}
                    {adminManager.isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRouteDrawerModel({
                            id: model.id,
                            title: model.displayName,
                          });
                        }}
                        className="nl-prism-btn-violet inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                      >
                        <Route className="h-2.5 w-2.5" />
                        <span>Routes</span>
                        {adminManager.getPinnedRouteKey(model.id) && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Controls + Result Viewer */}
        <div className="space-y-4 lg:col-span-8">
          {/* Input & Uploads */}
          <div className="nl-prism-surface space-y-4 rounded-2xl p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Primary Image Slot */}
              <div className="nl-prism-well space-y-2.5 rounded-2xl p-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5 text-slate-900">
                    <ImagePlus className="h-4 w-4 text-sky-700" />
                    <span>Primary Image (Start / Sketch / Target)</span>
                  </span>
                  <span className="text-[10px] text-slate-600">
                    {selectedModel.requiresStartImage ? 'Required' : 'Optional'}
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
                  <div className="nl-prism-frame relative overflow-hidden rounded-xl">
                    <img
                      src={startPreview}
                      alt="Primary input"
                      className="h-44 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => handleUploadStart(null)}
                      className="nl-prism-btn absolute top-2 right-2 cursor-pointer rounded-lg p-1.5 text-slate-700 hover:text-rose-700"
                      aria-label="Remove primary image"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startInputRef.current?.click()}
                    className="flex h-36 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-900/20 bg-white/75 text-xs font-medium text-slate-700 transition hover:border-sky-500/50 hover:bg-white hover:text-slate-900"
                  >
                    <Upload className="h-5 w-5 text-sky-700" />
                    <span>Upload image (PNG / JPG / WebP)</span>
                  </button>
                )}
              </div>

              {/* Optional Mask Image Slot */}
              {selectedModel.supportsMaskImage && (
                <div className="nl-prism-well space-y-2.5 rounded-2xl p-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-slate-900">
                      <Layers className="h-4 w-4 text-violet-700" />
                      <span>Edit / Erase Mask (Optional)</span>
                    </span>
                    <span className="text-[10px] text-slate-600">White on black</span>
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
                    <div className="nl-prism-frame relative overflow-hidden rounded-xl">
                      <img
                        src={maskPreview}
                        alt="Mask image"
                        className="h-44 w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => handleUploadMask(null)}
                        className="nl-prism-btn absolute top-2 right-2 cursor-pointer rounded-lg p-1.5 text-slate-700 hover:text-rose-700"
                        aria-label="Remove mask image"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => maskInputRef.current?.click()}
                      className="flex h-36 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-900/20 bg-white/75 text-xs font-medium text-slate-700 transition hover:border-sky-500/50 hover:bg-white hover:text-slate-900"
                    >
                      <Upload className="h-5 w-5 text-violet-700" />
                      <span>Upload mask image to target a region</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Relighting Sliders (IC-Light / LBM) */}
            {selectedModel.supportsRelightControls && (
              <div className="nl-prism-well space-y-3 rounded-2xl p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Sun className="h-4 w-4 text-amber-600" />
                  <span>3D Relighting Angles</span>
                </div>
                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <div className="mb-1.5 flex justify-between text-slate-700">
                      <span>Azimuth</span>
                      <span className="font-mono font-bold text-slate-950">{azimuth}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={5}
                      value={azimuth}
                      onChange={(e) => setAzimuth(Number(e.target.value))}
                      className="nl-prism-slider w-full cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between text-slate-700">
                      <span>Elevation</span>
                      <span className="font-mono font-bold text-slate-950">{elevation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={90}
                      step={5}
                      value={elevation}
                      onChange={(e) => setElevation(Number(e.target.value))}
                      className="nl-prism-slider w-full cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex justify-between text-slate-700">
                      <span>Light Hardness</span>
                      <span className="font-mono font-bold text-slate-950">
                        {Math.round(hardness * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={hardness}
                      onChange={(e) => setHardness(Number(e.target.value))}
                      className="nl-prism-slider w-full cursor-pointer"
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
                placeholder="Describe the transformation, edit, or target style..."
                className="nl-prism-input w-full rounded-xl px-3.5 py-2.5 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-600">
                  Selected Tool:{' '}
                  <strong className="text-slate-900">{selectedModel.name}</strong>
                </span>
                <button
                  type="button"
                  disabled={lab.isRunning}
                  data-loading={lab.isRunning ? 'true' : undefined}
                  onClick={handleRun}
                  className="nl-prism-cta inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-extrabold"
                >
                  {lab.isRunning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Run Creative Lab</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Result Stage */}
          {(lab.isRunning || lab.activeResult) && (
            <div className="nl-prism-surface space-y-3 rounded-2xl p-4">
              {lab.isRunning && (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs font-medium text-slate-700">
                  <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
                  <span>{lab.statusMessage || 'Running model...'}</span>
                </div>
              )}

              {lab.activeResult && !lab.isRunning && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-2.5">
                    <span className="text-xs font-bold text-slate-900">
                      Output — {lab.activeResult.modelName}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!lab.activeResult.isText && !lab.activeResult.isGlb && lab.activeResult.mediaUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onSendToBgRe(
                                lab.activeResult!.mediaUrl,
                                `${lab.activeResult!.modelId}.png`,
                              )
                            }
                            className="nl-prism-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-bold text-slate-900"
                          >
                            <Scissors className="h-3.5 w-3.5" />
                            <span>Remove BG</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSendToAiVideo(
                                lab.activeResult!.mediaUrl,
                                lab.activeResult!.prompt,
                              )
                            }
                            className="nl-prism-btn-sky inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3 text-[11px] font-bold"
                          >
                            <Clapperboard className="h-3.5 w-3.5" />
                            <span>Animate in Video</span>
                          </button>
                        </>
                      )}

                      {lab.activeResult.isText && lab.activeResult.textContent && (
                        <button
                          type="button"
                          onClick={() => void handleCopyText(lab.activeResult!.textContent!)}
                          className="nl-prism-btn inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold text-slate-900"
                        >
                          {copiedText ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Text / Code</span>
                            </>
                          )}
                        </button>
                      )}

                      {lab.activeResult.mediaUrl && (
                        <a
                          href={lab.activeResult.mediaUrl}
                          download={`nl-creative-lab-${lab.activeResult.modelId}.${
                            lab.activeResult.isGlb
                              ? 'glb'
                              : lab.activeResult.isSvg
                                ? 'svg'
                                : lab.activeResult.isText
                                  ? 'md'
                                  : 'png'
                          }`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="nl-prism-cta inline-flex h-8 items-center gap-1 rounded-xl px-3.5 text-[11px] font-extrabold"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {lab.activeResult.isGlb
                              ? 'Download GLB'
                              : lab.activeResult.isSvg
                                ? 'Download SVG'
                                : lab.activeResult.isText
                                  ? 'Download File'
                                  : 'Download PNG'}
                          </span>
                        </a>
                      )}
                    </div>
                  </div>

                  {lab.activeResult.isGlb ? (
                    <GlbOrbitViewer
                      glbBlob={lab.activeResult.glbBlob ?? null}
                      promptLabel={lab.activeResult.modelName}
                    />
                  ) : lab.activeResult.isText ? (
                    <div className="nl-prism-well rounded-2xl p-4">
                      <pre
                        dir="auto"
                        className="nl-prism-scroll max-h-[420px] overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-900"
                      >
                        {lab.activeResult.textContent || 'Processing complete. Download the generated output above.'}
                      </pre>
                    </div>
                  ) : (
                    <div className="nl-prism-frame flex items-center justify-center rounded-2xl p-2">
                      <img
                        src={lab.activeResult.mediaUrl}
                        alt={lab.activeResult.modelName}
                        referrerPolicy="no-referrer"
                        className="max-h-[440px] max-w-full w-auto rounded-xl object-contain"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {adminManager.isAdmin && (
        <StudioAdminRouteDrawer
          isOpen={Boolean(routeDrawerModel)}
          onClose={() => setRouteDrawerModel(null)}
          manager={adminManager}
          modelId={routeDrawerModel?.id ?? null}
          modelTitleAr={routeDrawerModel?.title}
        />
      )}
    </div>
  );
};

