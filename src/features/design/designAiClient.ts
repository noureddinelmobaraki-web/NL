/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless AI Design Director client for `/NL/design`:
 * - `POST /studio/design-ai` (Presentations, CVs, Posters/Social, Palettes, Text Rewrite, AI Editor)
 * - `POST /studio/image` (In-canvas AI images & reference-based AI image edits)
 * - Browser `BG RE` (`removeImageBackground`) for transparent die-cut stickers & background removal
 *
 * STRICT RULES:
 * - Zero server persistence (`Cache-Control: no-store`).
 * - Always materializes generated images as persistent `data:` URLs for local IndexedDB & PNG/PDF/SVG export.
 * - Zero provider/model brand names in user-facing UI/error strings.
 */

import { generateStudioImage } from '../aiImages/aiImagesClient';
import type { AiImageTierId } from '../aiImages/aiImagesTypes';
import { removeImageBackground } from '../bgRe/aiBgEngine';
import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import {
  DEFAULT_IMAGE_FILTERS,
  createDesignId,
  type DesignBackground,
  type DesignColorPalette,
  type DesignElement,
  type DesignImageElement,
  type DesignOperation,
  type DesignPage,
  type DesignPresetKind,
  type DesignProject,
} from './design.types';

export type DesignAiLanguage = 'ar' | 'en' | 'fr';
export type DesignAiCvStyle = 'modern_minimal' | 'executive_dark' | 'creative_two_col';
export type DesignAiPosterPreset = 'poster' | 'youtube' | 'instagram' | 'story' | 'album';
export type DesignAiRewriteIntent =
  | 'shorter'
  | 'punchy_headline'
  | 'professional'
  | 'arabic_diacritize'
  | 'translate_ar'
  | 'translate_en'
  | 'translate_fr';

export interface AiPresentationResult {
  ok: true;
  mode: 'generate_presentation';
  title: string;
  palette: string[];
  pages: DesignPage[];
}

export interface AiCvResult {
  ok: true;
  mode: 'generate_cv';
  title: string;
  pages: DesignPage[];
}

export interface AiPosterResult {
  ok: true;
  mode: 'generate_poster';
  title: string;
  backgroundImagePrompt?: string;
  stickerImagePrompt?: string;
  pages: DesignPage[];
}

export interface AiPaletteResult extends DesignColorPalette {
  ok: true;
  mode: 'create_palette_and_fonts';
}

export interface AiRewriteResult {
  ok: true;
  mode: 'rewrite_text';
  text: string;
}

export type WorkerDesignEditOp =
  | { op: 'set_background'; background: DesignBackground }
  | { op: 'update_element'; elementId: string; patch: Partial<DesignElement> }
  | { op: 'add_element'; element: DesignElement; useStickerCutout?: boolean }
  | { op: 'delete_element'; elementIds: string[] }
  | { op: 'reorder_element'; elementId: string; direction: 'front' | 'back' | 'forward' | 'backward' }
  | { op: 'apply_palette'; scope: 'page' | 'project'; palette: DesignColorPalette }
  | { op: 'auto_align_layout'; paddingPx?: number };

export interface AiEditDesignResult {
  ok: true;
  mode: 'edit_design';
  replyArabic: string;
  operations: WorkerDesignEditOp[];
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const mime = blob.type && blob.type.includes('/') ? blob.type : 'image/png';
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x4000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function srcToBlob(src: string): Promise<Blob> {
  const res = await fetch(src);
  if (!res.ok) {
    throw new Error('تعذر تحميل الصورة للمعالجة.');
  }
  return res.blob();
}

export async function srcToNormalizedBase64(src: string, maxDim = 1024): Promise<string> {
  const trimmed = String(src || '').trim();
  if (!trimmed) {
    throw new Error('لا توجد صورة صالحة للمعالجة.');
  }
  if (trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/png;base64,')) {
    // If reasonable length, send directly without re-encoding unless huge
    const rawB64 = trimmed.replace(/^data:[^;]+;base64,/, '');
    if (rawB64.length < 1_800_000) {
      return rawB64;
    }
  }

  const blob = await srcToBlob(trimmed);
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width || 512;
          let h = img.naturalHeight || img.height || 512;
          if (w > maxDim || h > maxDim) {
            const scale = maxDim / Math.max(w, h);
            w = Math.max(64, Math.round(w * scale));
            h = Math.max(64, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('تعذر تهيئة محرك الصور.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/png');
          resolve(dataUrl.replace(/^data:[^;]+;base64,/, ''));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('تعذر فك ترميز الصورة.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function snapStudioImageDims(
  targetWidth: number,
  targetHeight: number,
): { width: number; height: number } {
  const w = Math.max(64, targetWidth || 1024);
  const h = Math.max(64, targetHeight || 1024);
  const ratio = w / h;
  let outW = 1024;
  let outH = 1024;
  if (ratio >= 1) {
    outW = 1024;
    outH = Math.max(512, Math.min(1024, Math.round((1024 / ratio) / 16) * 16));
  } else {
    outH = 1024;
    outW = Math.max(512, Math.min(1024, Math.round((1024 * ratio) / 16) * 16));
  }
  return { width: outW, height: outH };
}

export async function requestDesignAi<T>(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/design-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let errCode = '';
    try {
      const errBody = (await res.json()) as { error?: string };
      errCode = String(errBody?.error || '');
    } catch {
      /* ignore */
    }
    if (res.status === 429) {
      throw new Error('محرك التصميم الذكي مشغول حالياً، يرجى المحاولة بعد لحظات.');
    }
    if (errCode.startsWith('empty_')) {
      throw new Error('يرجى إدخال وصف أو تفاصيل كافية أولاً.');
    }
    throw new Error('تعذر تنفيذ طلب التصميم الذكي حالياً، يرجى إعادة المحاولة.');
  }

  return (await res.json()) as T;
}

export async function generateAiDesignVisual(params: {
  prompt: string;
  width?: number;
  height?: number;
  asSticker?: boolean;
  tier?: AiImageTierId;
  enhancePrompt?: boolean;
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const dims = snapStudioImageDims(params.width ?? 1024, params.height ?? 1024);
  const finalPrompt = params.asSticker
    ? `${params.prompt.trim()}, isolated centered single subject on a clean plain solid white background, crisp studio cutout silhouette, no text`
    : params.prompt.trim();

  params.onStatus?.('جاري توليد الصورة بالذكاء الاصطناعي...');
  const imgRes = await generateStudioImage({
    prompt: finalPrompt,
    tier: params.tier ?? 'design_covers',
    width: dims.width,
    height: dims.height,
    enhancePrompt: params.enhancePrompt !== false,
    signal: params.signal,
  });

  let finalBlob = imgRes.blob;
  let finalW = dims.width;
  let finalH = dims.height;

  if (params.asSticker) {
    params.onStatus?.('جاري عزل الخلفية وتحويلها إلى ستيكر شفاف...');
    const cutout = await removeImageBackground(imgRes.blob, 'smart_local');
    finalBlob = cutout.cutoutBlob;
    finalW = cutout.width || dims.width;
    finalH = cutout.height || dims.height;
  }

  const dataUrl = await blobToDataUrl(finalBlob);
  return { dataUrl, width: finalW, height: finalH };
}

export async function cutoutImageWithBgRe(src: string): Promise<string> {
  const blob = await srcToBlob(src);
  const cutout = await removeImageBackground(blob, 'smart_local');
  return blobToDataUrl(cutout.cutoutBlob);
}

export async function editDesignImageWithAi(params: {
  src: string;
  editPrompt: string;
  width: number;
  height: number;
  signal?: AbortSignal;
}): Promise<string> {
  const cleanPrompt = params.editPrompt.trim();
  if (!cleanPrompt) {
    throw new Error('يرجى كتابة التعديل المطلوب على الصورة.');
  }
  const refBase64 = await srcToNormalizedBase64(params.src, 1024);
  const dims = snapStudioImageDims(params.width, params.height);
  const res = await generateStudioImage({
    prompt: cleanPrompt,
    tier: 'edit_smart_balanced',
    width: dims.width,
    height: dims.height,
    referenceImages: [refBase64],
    signal: params.signal,
  });
  return blobToDataUrl(res.blob);
}

async function hydratePagesImageSlots(
  pages: DesignPage[],
  canvasWidth: number,
  canvasHeight: number,
  options: {
    backgroundImagePrompt?: string;
    stickerImagePrompt?: string;
    onStatus?: (msg: string) => void;
    signal?: AbortSignal;
  } = {},
): Promise<DesignPage[]> {
  const nextPages: DesignPage[] = pages.map((p) => ({
    ...p,
    background: { ...p.background },
    elements: p.elements.map((e) => ({ ...e })),
  }));

  const maxImagesPerRun = 6;
  const tasks: Array<() => Promise<void>> = [];

  // 1. Optional poster backdrop prompt -> applied to first page backdrop if requested
  if (options.backgroundImagePrompt && nextPages[0] && tasks.length < maxImagesPerRun) {
    const bgPrompt = options.backgroundImagePrompt;
    tasks.push(async () => {
      try {
        const { dataUrl } = await generateAiDesignVisual({
          prompt: bgPrompt,
          width: canvasWidth,
          height: canvasHeight,
          asSticker: false,
          tier: 'fast_nextgen',
          enhancePrompt: false,
          onStatus: options.onStatus,
          signal: options.signal,
        });
        nextPages[0].background = {
          type: 'image',
          imageUrl: dataUrl,
          blur: 0,
          opacity: 0.72,
        };
      } catch {
        /* gracefully keep solid/gradient background */
      }
    });
  }

  // 2. Optional poster sticker hero prompt -> generates & cuts out via BG RE
  let generatedStickerEl: DesignImageElement | null = null;
  if (options.stickerImagePrompt && nextPages[0] && tasks.length < maxImagesPerRun) {
    const stickerPrompt = options.stickerImagePrompt;
    tasks.push(async () => {
      try {
        const { dataUrl } = await generateAiDesignVisual({
          prompt: stickerPrompt,
          width: 1024,
          height: 1024,
          asSticker: true,
          tier: 'fast_nextgen',
          enhancePrompt: false,
          onStatus: options.onStatus,
          signal: options.signal,
        });
        const size = Math.round(Math.min(canvasWidth, canvasHeight) * 0.42);
        generatedStickerEl = {
          id: createDesignId('stk'),
          name: 'AI Sticker Visual',
          kind: 'image',
          x: Math.round((canvasWidth - size) / 2),
          y: Math.round(canvasHeight * 0.34),
          width: size,
          height: size,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          src: dataUrl,
          fit: 'contain',
          filters: { ...DEFAULT_IMAGE_FILTERS },
          stickerStroke: { enabled: true, width: 10, color: '#ffffff' },
          shadow: { enabled: true, color: 'rgba(0,0,0,0.45)', blur: 22, offsetX: 0, offsetY: 12 },
        };
      } catch {
        /* keep typography/shape layout cleanly */
      }
    });
  }

  // 3. Collect per-page & per-element `aiImagePrompt` slots across pages
  const failedElementIds = new Set<string>();
  for (const page of nextPages) {
    if (
      page.background.type === 'image' &&
      page.background.aiImagePrompt &&
      !page.background.imageUrl &&
      tasks.length < maxImagesPerRun
    ) {
      const prompt = page.background.aiImagePrompt;
      tasks.push(async () => {
        try {
          const { dataUrl } = await generateAiDesignVisual({
            prompt,
            width: canvasWidth,
            height: canvasHeight,
            asSticker: false,
            tier: 'fast_nextgen',
            enhancePrompt: false,
            onStatus: options.onStatus,
            signal: options.signal,
          });
          page.background.imageUrl = dataUrl;
        } catch {
          page.background = { type: 'solid', color: '#09090b' };
        }
      });
    }

    for (let i = 0; i < page.elements.length; i++) {
      const el = page.elements[i];
      if (el.kind === 'image' && el.aiImagePrompt && !el.src && tasks.length < maxImagesPerRun) {
        const slotIndex = i;
        const slotEl = el;
        const slotPrompt = el.aiImagePrompt;
        const isSticker = Boolean(el.stickerStroke?.enabled);
        const taskNum = tasks.length + 1;
        tasks.push(async () => {
          try {
            options.onStatus?.(`جاري توليد صورة (${taskNum})...`);
            const { dataUrl } = await generateAiDesignVisual({
              prompt: slotPrompt,
              width: slotEl.width,
              height: slotEl.height,
              asSticker: isSticker,
              tier: 'fast_nextgen',
              enhancePrompt: false,
              signal: options.signal,
            });
            page.elements[slotIndex] = { ...slotEl, src: dataUrl };
          } catch {
            failedElementIds.add(slotEl.id);
          }
        });
      } else if (el.kind === 'image' && !el.src) {
        failedElementIds.add(el.id);
      }
    }
  }

  // Execute visual slot hydration with concurrency = 2 for fast multi-slide generation
  if (tasks.length > 0) {
    let cursor = 0;
    const workerCount = Math.min(2, tasks.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < tasks.length) {
          if (options.signal?.aborted) break;
          const idx = cursor++;
          await tasks[idx]();
        }
      }),
    );
  }

  // Prune any unresolved empty image slots and insert poster sticker cleanly
  for (const page of nextPages) {
    page.elements = page.elements.filter((el) => {
      if (el.kind !== 'image') return true;
      if (failedElementIds.has(el.id)) return false;
      return Boolean(el.src);
    });
  }

  if (generatedStickerEl && nextPages[0]) {
    const firstTextIdx = nextPages[0].elements.findIndex((el) => el.kind === 'text');
    if (firstTextIdx >= 0) {
      nextPages[0].elements.splice(firstTextIdx, 0, generatedStickerEl);
    } else {
      nextPages[0].elements.push(generatedStickerEl);
    }
  }

  return nextPages;
}

export async function generateAiPresentationProject(params: {
  topic: string;
  language: DesignAiLanguage;
  slideCount: number;
  themeMood: string;
  includeAiVisuals: boolean;
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<DesignProject> {
  params.onStatus?.('جاري تصميم هيكل العرض التقديمي والشرائح...');
  const res = await requestDesignAi<AiPresentationResult>(
    {
      mode: 'generate_presentation',
      topic: params.topic.trim(),
      language: params.language,
      slideCount: params.slideCount,
      themeMood: params.themeMood.trim(),
      includeAiVisuals: params.includeAiVisuals,
    },
    params.signal,
  );

  const pages = await hydratePagesImageSlots(res.pages, 1920, 1080, {
    onStatus: params.onStatus,
    signal: params.signal,
  });

  return {
    id: createDesignId('proj'),
    title: res.title || params.topic.slice(0, 60),
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    pages,
    updatedAt: Date.now(),
  };
}

export async function generateAiCvProject(params: {
  userDetailsText: string;
  language: DesignAiLanguage;
  style: DesignAiCvStyle;
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<DesignProject> {
  params.onStatus?.('جاري تنسيق السيرة الذاتية على مقاس A4...');
  const res = await requestDesignAi<AiCvResult>(
    {
      mode: 'generate_cv',
      userDetailsText: params.userDetailsText.trim(),
      language: params.language,
      style: params.style,
    },
    params.signal,
  );

  const pages = await hydratePagesImageSlots(res.pages, 1240, 1754, {
    onStatus: params.onStatus,
    signal: params.signal,
  });

  return {
    id: createDesignId('proj'),
    title: res.title || 'السيرة الذاتية',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    pages,
    updatedAt: Date.now(),
  };
}

export async function generateAiPosterProject(params: {
  description: string;
  presetKind: DesignAiPosterPreset;
  width: number;
  height: number;
  language: DesignAiLanguage;
  includeAiVisuals?: boolean;
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<DesignProject> {
  params.onStatus?.('جاري تصميم العناصر والتخطيط البصري...');
  const res = await requestDesignAi<AiPosterResult>(
    {
      mode: 'generate_poster',
      description: params.description.trim(),
      presetKind: params.presetKind,
      width: params.width,
      height: params.height,
      language: params.language,
    },
    params.signal,
  );

  const shouldHydrate = params.includeAiVisuals !== false;
  const pages = await hydratePagesImageSlots(res.pages, params.width, params.height, {
    backgroundImagePrompt: shouldHydrate ? res.backgroundImagePrompt : undefined,
    stickerImagePrompt: shouldHydrate ? res.stickerImagePrompt : undefined,
    onStatus: params.onStatus,
    signal: params.signal,
  });

  return {
    id: createDesignId('proj'),
    title: res.title || params.description.slice(0, 60),
    presetKind: params.presetKind as DesignPresetKind,
    width: params.width,
    height: params.height,
    pages,
    updatedAt: Date.now(),
  };
}

export async function generateAiBrandPalette(
  moodDescription: string,
  signal?: AbortSignal,
): Promise<AiPaletteResult> {
  return requestDesignAi<AiPaletteResult>(
    {
      mode: 'create_palette_and_fonts',
      moodDescription: moodDescription.trim(),
    },
    signal,
  );
}

export async function rewriteDesignText(params: {
  text: string;
  intent: DesignAiRewriteIntent;
  signal?: AbortSignal;
}): Promise<string> {
  const res = await requestDesignAi<AiRewriteResult>(
    {
      mode: 'rewrite_text',
      text: params.text,
      intent: params.intent,
    },
    params.signal,
  );
  return res.text;
}

export function buildCurrentPageSummary(project: DesignProject, page: DesignPage) {
  return {
    projectTitle: project.title,
    canvasWidth: project.width,
    canvasHeight: project.height,
    pageId: page.id,
    pageName: page.name,
    background: page.background,
    elements: page.elements.slice(0, 42).map((el) => {
      const base = {
        id: el.id,
        kind: el.kind,
        name: el.name,
        x: el.x,
        y: el.y,
        width: el.width,
        height: el.height,
        rotation: el.rotation,
        opacity: el.opacity,
      };
      if (el.kind === 'text') {
        return {
          ...base,
          text: el.text.slice(0, 240),
          color: el.color,
          fontSize: el.fontSize,
          fontFamily: el.fontFamily,
          align: el.align,
          dir: el.dir,
        };
      }
      if (el.kind === 'shape') {
        return {
          ...base,
          shapeType: el.shapeType,
          fill: el.fill,
          strokeColor: el.strokeColor,
        };
      }
      if (el.kind === 'icon') {
        return { ...base, iconName: el.iconName, color: el.color };
      }
      return {
        ...base,
        fit: el.fit,
        hasStickerStroke: Boolean(el.stickerStroke?.enabled),
      };
    }),
  };
}

export async function executeDesignAiEditCommand(params: {
  project: DesignProject;
  page: DesignPage;
  command: string;
  applyDesignOperations: (ops: DesignOperation[]) => void;
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<{ replyArabic: string; appliedCount: number }> {
  params.onStatus?.('جاري تحليل الأمر وتجهيز التعديلات...');
  const summary = buildCurrentPageSummary(params.project, params.page);

  const res = await requestDesignAi<AiEditDesignResult>(
    {
      mode: 'edit_design',
      command: params.command.trim(),
      currentPageSummary: summary,
    },
    params.signal,
  );

  const storeOps: DesignOperation[] = [];
  for (const wOp of res.operations) {
    switch (wOp.op) {
      case 'set_background': {
        const bg: DesignBackground = { ...wOp.background };
        if (bg.type === 'image' && bg.aiImagePrompt && !bg.imageUrl) {
          const { dataUrl } = await generateAiDesignVisual({
            prompt: bg.aiImagePrompt,
            width: params.project.width,
            height: params.project.height,
            asSticker: false,
            tier: 'fast_nextgen',
            enhancePrompt: false,
            onStatus: params.onStatus,
            signal: params.signal,
          });
          bg.imageUrl = dataUrl;
        }
        storeOps.push({ op: 'setPageBackground', pageId: params.page.id, background: bg });
        break;
      }

      case 'update_element': {
        storeOps.push({
          op: 'updateElement',
          pageId: params.page.id,
          elementId: wOp.elementId,
          patch: wOp.patch,
        });
        break;
      }

      case 'add_element': {
        let el: DesignElement = {
          ...wOp.element,
          id: createDesignId(wOp.element.kind.slice(0, 3)),
        };
        if (el.kind === 'image' && el.aiImagePrompt && !el.src) {
          const asSticker = Boolean(wOp.useStickerCutout || el.stickerStroke?.enabled);
          const { dataUrl } = await generateAiDesignVisual({
            prompt: el.aiImagePrompt,
            width: el.width,
            height: el.height,
            asSticker,
            tier: 'fast_nextgen',
            enhancePrompt: false,
            onStatus: params.onStatus,
            signal: params.signal,
          });
          el = {
            ...el,
            src: dataUrl,
            fit: asSticker ? 'contain' : el.fit,
            ...(asSticker
              ? {
                  stickerStroke: el.stickerStroke ?? { enabled: true, width: 10, color: '#ffffff' },
                  shadow: el.shadow ?? {
                    enabled: true,
                    color: 'rgba(0,0,0,0.45)',
                    blur: 20,
                    offsetX: 0,
                    offsetY: 10,
                  },
                }
              : {}),
          };
        }
        if (el.kind === 'image' && !el.src) break;
        storeOps.push({ op: 'addElement', pageId: params.page.id, element: el, select: true });
        break;
      }

      case 'delete_element': {
        storeOps.push({ op: 'deleteElements', pageId: params.page.id, elementIds: wOp.elementIds });
        break;
      }

      case 'reorder_element': {
        storeOps.push({
          op: 'reorderElement',
          pageId: params.page.id,
          elementId: wOp.elementId,
          direction: wOp.direction,
        });
        break;
      }

      case 'apply_palette': {
        storeOps.push({
          op: 'applyPalette',
          pageId: params.page.id,
          scope: wOp.scope,
          palette: wOp.palette,
        });
        break;
      }

      case 'auto_align_layout': {
        storeOps.push({
          op: 'autoAlignPage',
          pageId: params.page.id,
          paddingPx: wOp.paddingPx,
        });
        break;
      }
    }
  }

  if (storeOps.length > 0) {
    params.applyDesignOperations(storeOps);
  }

  return {
    replyArabic: res.replyArabic || 'تم تحديث التصميم.',
    appliedCount: storeOps.length,
  };
}
