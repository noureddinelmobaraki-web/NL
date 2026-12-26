/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Right-hand Swiss-grid NL AI Studio Dock (360px - 420px desktop, full width mobile).
 * Implements 100% parity with all 7 creative tools powered by free NL engines:
 * 01 Background Remove | 02 Subject Mask | 03 AI Inpaint/Edit |
 * 04 Generative Expand | 05 2x/4x Upscale | 06 Text-to-Image | 07 Web Assets
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Download,
  Expand,
  Globe,
  Image as ImageIcon,
  Layers,
  Paintbrush,
  Scissors,
  Search,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  PHOTOLAB_ASPECT_RATIOS,
  PHOTOLAB_TOOLS,
  type PhotoLabAspectRatio,
  type PhotoLabAssetItem,
  type PhotoLabBgEngineId,
  type PhotoLabEditModelId,
  type PhotoLabGenerateModelId,
  type PhotoLabLocale,
  type PhotoLabProgressState,
  type PhotoLabToolId,
  type PhotoLabUpscaleModelId,
  type PhotoLabWebAssetKind,
  type PhotoLabWebSearchItem,
} from '../photoLabTypes';
import {
  downloadWebAsset,
  runAiEditInpaint,
  runAiExpandOutpaint,
  runAiGenerate,
  runAiUpscale,
  runBackgroundRemove,
  runSubjectMask,
  searchWebAssets,
} from '../services/photoLabAiService';
import { InpaintMaskCanvas } from './InpaintMaskCanvas';
import { ExpandPreviewFrame } from './ExpandPreviewFrame';
import { BeforeAfterResultCard } from './BeforeAfterResultCard';
import { useIsFinePointer } from '../../../hooks/useMediaQuery';

export interface PhotoLabAiDockProps {
  locale: PhotoLabLocale;
  activeAsset: PhotoLabAssetItem | null;
  latestResult: PhotoLabAssetItem | null;
  history: PhotoLabAssetItem[];
  savingToVault: boolean;
  vaultSavedId: string | null;
  onUploadFile: (file: File) => void;
  onResultReady: (asset: PhotoLabAssetItem) => void;
  onSelectActiveAsset: (asset: PhotoLabAssetItem) => void;
  onSaveToVault: (asset: PhotoLabAssetItem) => void;
}

const TOOL_ICON_MAP: Record<PhotoLabToolId, React.ComponentType<{ size?: number }>> = {
  bg_remove: Scissors,
  subject_mask: Contrast,
  ai_edit: Paintbrush,
  ai_expand: Expand,
  ai_upscale: ArrowUpRight,
  ai_generate: Sparkles,
  web_search: Globe,
};

export const PhotoLabAiDock: React.FC<PhotoLabAiDockProps> = ({
  locale,
  activeAsset,
  latestResult,
  history,
  savingToVault,
  vaultSavedId,
  onUploadFile,
  onResultReady,
  onSelectActiveAsset,
  onSaveToVault,
}) => {
  const isAr = locale === 'ar';
  const isFinePointer = useIsFinePointer();
  const [activeTool, setActiveTool] = useState<PhotoLabToolId>('bg_remove');
  const [progress, setProgress] = useState<PhotoLabProgressState>({
    active: false,
    tool: null,
    percent: 0,
    stage: '',
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tool 1 & 2 state
  const [bgEngine, setBgEngine] = useState<PhotoLabBgEngineId>('smart_local');

  // Tool 3 state (AI Edit / Inpaint)
  const [editModel, setEditModel] = useState<PhotoLabEditModelId>('flux_fill_inpaint');
  const [editPrompt, setEditPrompt] = useState('');
  const [maskBlob, setMaskBlob] = useState<Blob | null>(null);

  // Tool 4 state (Generative Expand)
  const [expandRatio, setExpandRatio] = useState<PhotoLabAspectRatio>('16:9');
  const [expandPrompt, setExpandPrompt] = useState('');

  // Tool 5 state (Upscale)
  const [upscaleFactor, setUpscaleFactor] = useState<2 | 4>(2);
  const [upscaleModel, setUpscaleModel] =
    useState<PhotoLabUpscaleModelId>('finegrain_enhancer');

  // Tool 6 state (Text-to-Image)
  const [genPrompt, setGenPrompt] = useState('');
  const [genRatio, setGenRatio] = useState<PhotoLabAspectRatio>('1:1');
  const [genModel, setGenModel] = useState<PhotoLabGenerateModelId>('flux_schnell');

  // Tool 7 state (Openverse + Iconify Web Search)
  const [webKind, setWebKind] = useState<PhotoLabWebAssetKind>('photo');
  const [webQuery, setWebQuery] = useState('');
  const [webCommercial, setWebCommercial] = useState(true);
  const [webPage, setWebPage] = useState(1);
  const [webLoading, setWebLoading] = useState(false);
  const [webResults, setWebResults] = useState<PhotoLabWebSearchItem[]>([]);
  const [webTranslated, setWebTranslated] = useState<string | null>(null);
  const [webHasMore, setWebHasMore] = useState(false);
  const [iconColor, setIconColor] = useState('#111111');
  const [iconSize, setIconSize] = useState<number>(512);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const ensureActiveBlob = useCallback(async (): Promise<Blob> => {
    if (!activeAsset) {
      throw new Error(
        isAr ? 'اختر أو الصق صورة أولاً لتشغيل هذه الأداة.' : 'Select or paste an image first.',
      );
    }
    if (activeAsset.blob) return activeAsset.blob;
    const res = await fetch(activeAsset.dataUrl);
    return res.blob();
  }, [activeAsset, isAr]);

  const startToolTask = useCallback(
    async (tool: PhotoLabToolId, runner: (signal: AbortSignal) => Promise<PhotoLabAssetItem>) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setErrorMsg(null);
      setProgress({
        active: true,
        tool,
        percent: 8,
        stage: isAr ? 'جارٍ التهيئة...' : 'Initializing...',
      });

      try {
        const asset = await runner(ctrl.signal);
        onResultReady(asset);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(msg || (isAr ? 'تعذر إتمام العملية.' : 'Operation failed.'));
      } finally {
        setProgress({ active: false, tool: null, percent: 0, stage: '' });
      }
    },
    [isAr, onResultReady],
  );

  const handleRunBgRemove = () => {
    void startToolTask('bg_remove', async () => {
      const blob = await ensureActiveBlob();
      return runBackgroundRemove(blob, bgEngine, (percent, stage) => {
        setProgress({ active: true, tool: 'bg_remove', percent, stage });
      });
    });
  };

  const handleRunSubjectMask = () => {
    void startToolTask('subject_mask', async () => {
      const blob = await ensureActiveBlob();
      return runSubjectMask(blob, bgEngine, (percent, stage) => {
        setProgress({ active: true, tool: 'subject_mask', percent, stage });
      });
    });
  };

  const handleRunAiEdit = () => {
    if (editModel !== 'ddcolor_colorizer' && !editPrompt.trim() && editModel !== 'magic_eraser_object') {
      setErrorMsg(
        isAr ? 'أدخل وصف التعديل المطلوب أولاً.' : 'Enter an edit instruction prompt first.',
      );
      return;
    }
    void startToolTask('ai_edit', async (signal) => {
      const blob = await ensureActiveBlob();
      return runAiEditInpaint({
        imageBlob: blob,
        maskBlob,
        prompt:
          editPrompt.trim() ||
          (editModel === 'magic_eraser_object'
            ? 'remove selected object cleanly and reconstruct background'
            : 'natural balanced colorization'),
        modelId: editModel,
        signal,
        onProgress: (percent, stage) =>
          setProgress({ active: true, tool: 'ai_edit', percent, stage }),
      });
    });
  };

  const handleRunAiExpand = () => {
    void startToolTask('ai_expand', async (signal) => {
      const blob = await ensureActiveBlob();
      return runAiExpandOutpaint({
        imageBlob: blob,
        targetAspectRatio: expandRatio,
        prompt: expandPrompt,
        signal,
        onProgress: (percent, stage) =>
          setProgress({ active: true, tool: 'ai_expand', percent, stage }),
      });
    });
  };

  const handleRunUpscale = () => {
    void startToolTask('ai_upscale', async (signal) => {
      const blob = await ensureActiveBlob();
      return runAiUpscale({
        imageBlob: blob,
        factor: upscaleFactor,
        modelId: upscaleModel,
        signal,
        onProgress: (percent, stage) =>
          setProgress({ active: true, tool: 'ai_upscale', percent, stage }),
      });
    });
  };

  const handleRunGenerate = () => {
    if (!genPrompt.trim()) {
      setErrorMsg(
        isAr ? 'اكتب وصف الصورة المطلوب توليدها.' : 'Enter a prompt to generate an image.',
      );
      return;
    }
    void startToolTask('ai_generate', async (signal) => {
      return runAiGenerate({
        prompt: genPrompt,
        aspectRatio: genRatio,
        modelId: genModel,
        signal,
        onProgress: (percent, stage) =>
          setProgress({ active: true, tool: 'ai_generate', percent, stage }),
      });
    });
  };

  const executeWebSearch = useCallback(
    async (targetPage: number, overrideKind?: PhotoLabWebAssetKind) => {
      const q = webQuery.trim();
      if (!q) return;
      const kind = overrideKind ?? webKind;
      setWebLoading(true);
      setErrorMsg(null);
      try {
        const res = await searchWebAssets({
          query: q,
          kind,
          page: targetPage,
          commercial: webCommercial,
        });
        setWebResults(res.items);
        setWebPage(res.page);
        setWebHasMore(res.hasMore);
        setWebTranslated(res.didTranslate ? res.translatedQuery : null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Web search failed');
      } finally {
        setWebLoading(false);
      }
    },
    [webCommercial, webKind, webQuery],
  );

  const handleDownloadWebItem = async (
    item: PhotoLabWebSearchItem,
    useAsWorkingInput: boolean,
  ) => {
    setDownloadingUrl(item.url);
    setErrorMsg(null);
    try {
      const asset = await downloadWebAsset(item, {
        color: item.kind === 'icon' ? iconColor : undefined,
        size: item.kind === 'icon' ? iconSize : undefined,
      });
      onResultReady(asset);
      if (useAsWorkingInput && asset.mimeType !== 'image/svg+xml') {
        onSelectActiveAsset(asset);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Asset download failed');
    } finally {
      setDownloadingUrl(null);
    }
  };

  const activeToolMeta =
    PHOTOLAB_TOOLS.find((t) => t.id === activeTool) ?? PHOTOLAB_TOOLS[0];

  return (
    <aside
      aria-label={isAr ? 'استوديو الذكاء الاصطناعي NL' : 'NL AI Studio Dock'}
      className="flex flex-col h-full bg-[#F5F1E8]/95 min-w-0"
    >
      {/* 7-Tool Architectural Tab Strip */}
      <div
        role="tablist"
        aria-label={isAr ? 'أدوات PhotoLab السبع' : 'PhotoLab 7 AI Tools'}
        className="grid grid-cols-7 max-sm:flex max-sm:overflow-x-auto max-sm:snap-x bg-white"
      >
        {PHOTOLAB_TOOLS.map((tool) => {
          const Icon = TOOL_ICON_MAP[tool.id];
          const isSelected = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-active={isSelected ? 'true' : 'false'}
              data-tool-id={tool.id}
              onClick={() => {
                setActiveTool(tool.id);
                setErrorMsg(null);
              }}
              className="pl-tool-tab max-sm:shrink-0 max-sm:min-w-[74px] max-sm:snap-start"
              title={isAr ? tool.labelAr : tool.labelEn}
            >
              <Icon size={15} />
              <span className="text-[10px] leading-none tracking-wide uppercase truncate max-w-full px-0.5">
                {isAr ? tool.shortAr : tool.shortEn}
              </span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Tool Workspace */}
      <div className="flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] lg:pb-4 space-y-4">
        {/* Tool Header */}
        <div className="flex items-baseline justify-between gap-2 pb-2 pl-hairline-b">
          <div>
            <p className="pl-grid-label">
              {activeToolMeta.index} / NL AI STUDIO
            </p>
            <h2 className="pl-headline text-base mt-0.5">
              {isAr ? activeToolMeta.labelAr : activeToolMeta.labelEn}
            </h2>
          </div>
          <span className="pl-badge">ZERO-COST</span>
        </div>

        {/* Active Working Image Dropzone (for image-based tools 01..05) */}
        {activeToolMeta.requiresImage && (
          <div className="pl-surface-card p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="pl-grid-label">
                {isAr ? 'الصورة النشطة' : 'WORKING INPUT'}
              </span>
              {activeAsset && (
                <span className="pl-mono text-[11px] text-[#595959]">
                  {activeAsset.width}x{activeAsset.height}
                </span>
              )}
            </div>

            {activeAsset ? (
              <div className="flex items-center gap-3">
                <img
                  src={activeAsset.dataUrl}
                  alt={activeAsset.label}
                  className="w-16 h-16 object-cover border border-[rgba(17,17,17,0.18)] pl-checkerboard shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-semibold truncate text-[#111111]">
                    {activeAsset.label}
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="pl-btn-secondary !min-h-[32px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
                  >
                    <Upload size={13} />
                    <span>{isAr ? 'تبديل الصورة' : 'Replace Image'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-5 px-3 border border-dashed border-[rgba(17,17,17,0.28)] bg-[#F5F1E8] hover:bg-white transition-opacity flex flex-col items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload size={18} />
                <span className="text-xs font-semibold text-[#111111]">
                  {isAr
                    ? isFinePointer
                      ? 'ارفع صورة أو الصق Ctrl+V'
                      : 'ارفع صورة'
                    : isFinePointer
                      ? 'Upload image or paste Ctrl+V'
                      : 'Upload image'}
                </span>
                <span className="pl-mono text-[10px] text-[#595959]">PNG / JPG / WEBP</span>
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = '';
              }}
            />
          </div>
        )}

        {/* Tool-Specific Controls */}
        {(activeTool === 'bg_remove' || activeTool === 'subject_mask') && (
          <div className="pl-surface-card p-3 space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="pl-bg-engine" className="pl-grid-label block">
                {isAr ? 'محرك العزل المحلي' : 'LOCAL ENGINE'}
              </label>
              <select
                id="pl-bg-engine"
                value={bgEngine}
                onChange={(e) => setBgEngine(e.target.value as PhotoLabBgEngineId)}
                className="w-full px-3 py-2 text-xs"
              >
                <option value="smart_local">Smart Local (BRIA RMBG-1.4 Browser)</option>
                <option value="studio_local">Studio Local (ISNet FP16)</option>
                <option value="bria_rmbg_2">BRIA RMBG 2.0 (Cloud ZeroGPU)</option>
                <option value="birefnet_dynamic">BiRefNet Dynamic (Fine Hair)</option>
                <option value="cloud_ultra">Cloud Ultra Matting</option>
              </select>
            </div>

            <p className="text-xs text-[#595959] leading-relaxed">
              {activeTool === 'bg_remove'
                ? isAr
                  ? 'يعزل العنصر الرئيسي بخلفية PNG شفافة بالكامل داخل متصفحك مجاناً.'
                  : 'Extracts the primary subject onto a transparent RGBA PNG directly in your browser.'
                : isAr
                  ? 'يولّد قناعاً رمادياً معتماً (أبيض للعنصر وأسود للخلفية) جاهزاً لقنوات ألفا في PhotoCraft.'
                  : 'Generates an opaque grayscale L-channel matte (white subject, black background) ready for layer masks.'}
            </p>

            <button
              type="button"
              disabled={!activeAsset || progress.active}
              onClick={activeTool === 'bg_remove' ? handleRunBgRemove : handleRunSubjectMask}
              className="pl-btn-primary w-full"
            >
              {activeTool === 'bg_remove' ? <Scissors size={15} /> : <Contrast size={15} />}
              <span>
                {activeTool === 'bg_remove'
                  ? isAr
                    ? 'إزالة الخلفية الآن'
                    : 'Remove Background'
                  : isAr
                    ? 'استخراج قناع العنصر'
                    : 'Generate Subject Mask'}
              </span>
            </button>
          </div>
        )}

        {activeTool === 'ai_edit' && (
          <div className="space-y-3">
            {activeAsset && (
              <InpaintMaskCanvas
                imageDataUrl={activeAsset.dataUrl}
                imageWidth={activeAsset.width}
                imageHeight={activeAsset.height}
                locale={locale}
                onMaskChange={setMaskBlob}
              />
            )}

            <div className="pl-surface-card p-3 space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="pl-edit-model" className="pl-grid-label block">
                  {isAr ? 'نموذج التعديل' : 'EDIT ENGINE'}
                </label>
                <select
                  id="pl-edit-model"
                  value={editModel}
                  onChange={(e) => setEditModel(e.target.value as PhotoLabEditModelId)}
                  className="w-full px-3 py-2 text-xs"
                >
                  <option value="flux_fill_inpaint">FLUX Fill Inpaint (Masked Edit)</option>
                  <option value="magic_eraser_object">Magic Eraser (Object Removal)</option>
                  <option value="ic_light_relight">IC-Light Studio Relighting</option>
                  <option value="ddcolor_colorizer">DDColor Photo Colorizer</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pl-edit-prompt" className="pl-grid-label block">
                  {isAr ? 'وصف التعديل' : 'EDIT PROMPT'}
                </label>
                <textarea
                  id="pl-edit-prompt"
                  rows={3}
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: استبدل الكوب بفنجان قهوة خزفي بإضاءة دافئة...'
                      : 'Example: replace the mug with a ceramic espresso cup in warm studio light...'
                  }
                  className="w-full p-2.5 text-xs resize-none"
                />
              </div>

              <button
                type="button"
                disabled={!activeAsset || progress.active}
                onClick={handleRunAiEdit}
                className="pl-btn-primary w-full"
              >
                <Wand2 size={15} />
                <span>{isAr ? 'تطبيق التعديل بالذكاء' : 'Apply AI Edit'}</span>
              </button>
            </div>
          </div>
        )}

        {activeTool === 'ai_expand' && (
          <div className="space-y-3">
            {activeAsset && (
              <ExpandPreviewFrame
                imageDataUrl={activeAsset.dataUrl}
                targetRatio={expandRatio}
                locale={locale}
              />
            )}

            <div className="pl-surface-card p-3 space-y-3">
              <div className="space-y-1.5">
                <span className="pl-grid-label block">
                  {isAr ? 'نسبة الإطار المستهدفة' : 'TARGET ASPECT RATIO'}
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {PHOTOLAB_ASPECT_RATIOS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setExpandRatio(r.id)}
                      className={
                        expandRatio === r.id
                          ? 'pl-btn-primary !min-h-[34px] !px-1 pl-mono !text-[11px]'
                          : 'pl-btn-secondary !min-h-[34px] !px-1 pl-mono !text-[11px]'
                      }
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pl-expand-prompt" className="pl-grid-label block">
                  {isAr ? 'توجيه المشهد الممتد (اختياري)' : 'SCENE CONTINUATION (OPTIONAL)'}
                </label>
                <input
                  id="pl-expand-prompt"
                  type="text"
                  value={expandPrompt}
                  onChange={(e) => setExpandPrompt(e.target.value)}
                  placeholder={
                    isAr
                      ? 'امتداد طبيعي للخلفية والإضاءة...'
                      : 'Natural extension of lighting and surroundings...'
                  }
                  className="w-full px-3 py-2 text-xs"
                />
              </div>

              <button
                type="button"
                disabled={!activeAsset || progress.active}
                onClick={handleRunAiExpand}
                className="pl-btn-primary w-full"
              >
                <Expand size={15} />
                <span>{isAr ? 'توسيع الإطار الآن' : 'Expand Frame'}</span>
              </button>
            </div>
          </div>
        )}

        {activeTool === 'ai_upscale' && (
          <div className="pl-surface-card p-3 space-y-3">
            <div className="space-y-1.5">
              <span className="pl-grid-label block">
                {isAr ? 'معامل التكبير' : 'SCALE FACTOR'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([2, 4] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => setUpscaleFactor(factor)}
                    className={
                      upscaleFactor === factor
                        ? 'pl-btn-primary pl-mono'
                        : 'pl-btn-secondary pl-mono'
                    }
                  >
                    {factor}x HD
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pl-upscale-model" className="pl-grid-label block">
                {isAr ? 'محرك الترميم والتكبير' : 'RESTORE ENGINE'}
              </label>
              <select
                id="pl-upscale-model"
                value={upscaleModel}
                onChange={(e) => setUpscaleModel(e.target.value as PhotoLabUpscaleModelId)}
                className="w-full px-3 py-2 text-xs"
              >
                <option value="finegrain_enhancer">Finegrain Enhancer (Sharp Detail)</option>
                <option value="seedvr2_3b">SeedVR2 3B (Photorealistic Super-Res)</option>
                <option value="codeformer">CodeFormer (Portrait Face Restore)</option>
              </select>
            </div>

            <button
              type="button"
              disabled={!activeAsset || progress.active}
              onClick={handleRunUpscale}
              className="pl-btn-primary w-full"
            >
              <ArrowUpRight size={15} />
              <span>
                {isAr ? `تكبير وترميم ${upscaleFactor}x` : `Upscale & Restore ${upscaleFactor}x`}
              </span>
            </button>
          </div>
        )}

        {activeTool === 'ai_generate' && (
          <div className="pl-surface-card p-3 space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="pl-gen-prompt" className="pl-grid-label block">
                {isAr ? 'وصف الصورة' : 'IMAGE PROMPT'}
              </label>
              <textarea
                id="pl-gen-prompt"
                rows={3}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
                placeholder={
                  isAr
                    ? 'صورة معمارية بسويسرية بضوء نهاري طبيعي وتكوين هندسي حاد...'
                    : 'Swiss architectural still life, daylight shadows, crisp editorial geometry...'
                }
                className="w-full p-2.5 text-xs resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pl-gen-model" className="pl-grid-label block">
                {isAr ? 'نموذج التوليد' : 'MODEL'}
              </label>
              <select
                id="pl-gen-model"
                value={genModel}
                onChange={(e) => setGenModel(e.target.value as PhotoLabGenerateModelId)}
                className="w-full px-3 py-2 text-xs"
              >
                <option value="flux_schnell">FLUX.1 Schnell (Fast Crisp)</option>
                <option value="flux_dev">FLUX.1 Dev (High Detail)</option>
                <option value="sdxl_lightning">Z-Image Turbo (Speed)</option>
                <option value="ideogram_v3">Ideogram Typography</option>
                <option value="qwen_image">Qwen Image (Multilingual)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="pl-grid-label block">
                {isAr ? 'الأبعاد' : 'ASPECT RATIO'}
              </span>
              <div className="grid grid-cols-5 gap-1">
                {PHOTOLAB_ASPECT_RATIOS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setGenRatio(r.id)}
                    className={
                      genRatio === r.id
                        ? 'pl-btn-primary !min-h-[34px] !px-1 pl-mono !text-[11px]'
                        : 'pl-btn-secondary !min-h-[34px] !px-1 pl-mono !text-[11px]'
                    }
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={progress.active}
              onClick={handleRunGenerate}
              className="pl-btn-primary w-full"
            >
              <Sparkles size={15} />
              <span>{isAr ? 'توليد الصورة' : 'Generate Image'}</span>
            </button>
          </div>
        )}

        {activeTool === 'web_search' && (
          <div className="space-y-3">
            <div className="pl-surface-card p-3 space-y-3">
              {/* Photo / Icon Kind Switch */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setWebKind('photo');
                    setWebResults([]);
                  }}
                  className={webKind === 'photo' ? 'pl-btn-primary !min-h-[36px] max-lg:!min-h-[44px]' : 'pl-btn-secondary !min-h-[36px] max-lg:!min-h-[44px]'}
                >
                  <ImageIcon size={14} />
                  <span>{isAr ? 'صور Openverse' : 'Openverse Photos'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWebKind('icon');
                    setWebResults([]);
                  }}
                  className={webKind === 'icon' ? 'pl-btn-primary !min-h-[36px] max-lg:!min-h-[44px]' : 'pl-btn-secondary !min-h-[36px] max-lg:!min-h-[44px]'}
                >
                  <Layers size={14} />
                  <span>{isAr ? 'أيقونات Iconify' : 'Iconify SVG'}</span>
                </button>
              </div>

              {/* Search Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void executeWebSearch(1);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="search"
                  value={webQuery}
                  onChange={(e) => setWebQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث بالعربية أو الإنجليزية (مثال: قهوة، مسجد، عمارة)...'
                      : 'Search English or Arabic (e.g. coffee, قطة, architecture)...'
                  }
                  className="flex-1 min-w-0 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={webLoading || !webQuery.trim()}
                  className="pl-btn-primary !px-3 shrink-0"
                  aria-label={isAr ? 'بحث' : 'Search web assets'}
                >
                  <Search size={15} />
                </button>
              </form>

              {webKind === 'photo' ? (
                <label className="flex items-center gap-2 text-xs text-[#111111] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={webCommercial}
                    onChange={(e) => setWebCommercial(e.target.checked)}
                    className="w-4 h-4 accent-[#111111]"
                  />
                  <span>
                    {isAr ? 'تراخيص تجارية فقط (CC0 / CC BY)' : 'Commercial-safe licenses only'}
                  </span>
                </label>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="space-y-1">
                    <label htmlFor="pl-icon-color" className="pl-grid-label block">
                      {isAr ? 'لون الأيقونة' : 'SVG COLOR'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="pl-icon-color"
                        type="color"
                        value={iconColor}
                        onChange={(e) => setIconColor(e.target.value)}
                        className="w-9 h-9 max-lg:w-11 max-lg:h-11 p-0.5 cursor-pointer"
                      />
                      <span className="pl-mono text-xs">{iconColor.toUpperCase()}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pl-icon-size" className="pl-grid-label block">
                      {isAr ? 'الحجم (PX)' : 'SIZE (PX)'}
                    </label>
                    <select
                      id="pl-icon-size"
                      value={iconSize}
                      onChange={(e) => setIconSize(Number(e.target.value))}
                      className="w-full px-2 py-2 text-xs pl-mono"
                    >
                      <option value={128}>128px</option>
                      <option value={256}>256px</option>
                      <option value={512}>512px</option>
                      <option value={1024}>1024px</option>
                    </select>
                  </div>
                </div>
              )}

              {webTranslated && (
                <p className="pl-mono text-[11px] text-[#595959]">
                  {isAr ? 'ترجمة البحث التلقائية:' : 'Auto-translated:'}{' '}
                  <strong className="text-[#111111]">{webTranslated}</strong>
                </p>
              )}
            </div>

            {/* Shimmer Skeleton Grid while Searching */}
            {webLoading && (
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="pl-surface-card p-2 space-y-2"
                  >
                    <div className="pl-shimmer h-24 w-full" />
                    <div className="pl-shimmer h-3 w-3/4" />
                    <div className="pl-shimmer h-7 w-full" />
                  </div>
                ))}
              </div>
            )}

            {/* Results Grid */}
            {!webLoading && webResults.length > 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  {webResults.map((item) => {
                    const isDownloading = downloadingUrl === item.url;
                    return (
                      <article
                        key={`${item.kind}-${item.url}`}
                        className="pl-surface-card p-2 flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1.5">
                          <div className="h-24 w-full bg-[#F5F1E8] border border-[rgba(17,17,17,0.12)] flex items-center justify-center overflow-hidden p-1">
                            <img
                              src={item.thumbUrl}
                              alt={item.title}
                              loading="lazy"
                              className={
                                item.kind === 'icon'
                                  ? 'w-12 h-12 object-contain'
                                  : 'w-full h-full object-cover'
                              }
                            />
                          </div>
                          <p
                            className="text-[11px] font-semibold text-[#111111] truncate"
                            title={item.title}
                          >
                            {item.title}
                          </p>
                          <div className="flex items-center justify-between gap-1">
                            <span className="pl-badge !text-[9px] !px-1.5 truncate max-w-[72%]">
                              {item.licence}
                            </span>
                            <span className="pl-mono text-[9px] text-[#595959] truncate">
                              {item.provider}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => void handleDownloadWebItem(item, item.kind === 'photo')}
                          className="pl-btn-secondary !min-h-[32px] max-lg:!min-h-[44px] !px-2 !text-[11px] w-full"
                        >
                          <Download size={12} />
                          <span>
                            {isDownloading
                              ? isAr
                                ? 'جارٍ الجلب...'
                                : 'Loading...'
                              : item.kind === 'icon'
                                ? isAr
                                  ? 'جلب SVG'
                                  : 'Fetch SVG'
                                : isAr
                                  ? 'استيراد للمعمل'
                                  : 'Import'}
                          </span>
                        </button>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={webPage <= 1 || webLoading}
                    onClick={() => void executeWebSearch(webPage - 1)}
                    className="pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
                  >
                    <ChevronLeft size={14} />
                    <span>{isAr ? 'السابق' : 'Prev'}</span>
                  </button>
                  <span className="pl-mono text-xs text-[#595959]">
                    PAGE {webPage}
                  </span>
                  <button
                    type="button"
                    disabled={!webHasMore || webLoading}
                    onClick={() => void executeWebSearch(webPage + 1)}
                    className="pl-btn-secondary !min-h-[34px] max-lg:!min-h-[44px] !px-2.5 !text-xs"
                  >
                    <span>{isAr ? 'التالي' : 'Next'}</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Shimmer Progress Bar (Zero Circular Spinners) */}
        {progress.active && (
          <div
            role="status"
            aria-live="polite"
            className="pl-surface-card p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="pl-grid-label truncate">{progress.stage}</span>
              <span className="pl-mono text-xs font-semibold">{progress.percent}%</span>
            </div>
            <div className="h-2 w-full bg-[#EAE4D7] overflow-hidden">
              <div
                className="h-full bg-[#111111]"
                style={{
                  width: `${Math.max(8, progress.percent)}%`,
                  transition: 'width 200ms ease-out',
                }}
              />
            </div>
            <div className="pl-shimmer h-20 w-full border border-[rgba(17,17,17,0.12)]" />
          </div>
        )}

        {/* Inline Error Notice */}
        {errorMsg && (
          <div
            role="alert"
            className="pl-surface-card p-3 border-[#111111] bg-white flex items-start gap-2.5"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-[#8C684D]" />
            <p className="text-xs text-[#111111] leading-relaxed">{errorMsg}</p>
          </div>
        )}

        {/* Latest AI Output Card with Before/After Compare & 4 Output Actions */}
        {latestResult && !progress.active && (
          <BeforeAfterResultCard
            result={latestResult}
            sourceAsset={activeAsset}
            locale={locale}
            savingToVault={savingToVault}
            vaultSaved={vaultSavedId === latestResult.id}
            onChainResult={(asset) => {
              onSelectActiveAsset(asset);
            }}
            onSaveToVault={onSaveToVault}
          />
        )}

        {/* Session History Strip */}
        {history.length > 0 && (
          <section className="space-y-2 pt-2 pl-hairline-t">
            <div className="flex items-center justify-between">
              <span className="pl-grid-label">
                {isAr ? 'سجل الجلسة' : 'SESSION HISTORY'}
              </span>
              <span className="pl-mono text-[11px] text-[#595959]">{history.length}</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {history.map((item) => {
                const isSelected = activeAsset?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectActiveAsset(item)}
                    className={`shrink-0 w-14 h-14 p-0.5 border bg-white cursor-pointer ${
                      isSelected ? 'border-2 border-[#B38B6D]' : 'border-[rgba(17,17,17,0.18)]'
                    }`}
                    title={item.label}
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.label}
                      className="w-full h-full object-cover pl-checkerboard"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
