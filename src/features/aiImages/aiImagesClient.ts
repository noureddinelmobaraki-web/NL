/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless client for:
 * - `POST /studio/image` (Dual-Cloud 7-tier Text-to-Image & 3-tier Multi-Reference Image Edit)
 * - `POST /studio/vision` (Image-to-Prompt Reverse Engineering)
 * - `POST /studio/3d` (Text-to-3D `.glb` generation)
 * - Offscreen Canvas image conversion & normalization
 *
 * STRICT RULES:
 * - Zero server persistence (`Cache-Control: no-store`).
 * - Zero provider/model brand names in error or status strings.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import type {
  AiImageAspectId,
  AiImageTierId,
  ImageExportFormat,
  VisionDetailLevel,
  VisionPromptAnalysisResult,
} from './aiImagesTypes';

export interface GenerateStudioImageParams {
  prompt: string;
  negativePrompt?: string;
  tier: AiImageTierId;
  width: number;
  height: number;
  steps?: number;
  guidance?: number;
  seed?: number | null;
  enhancePrompt?: boolean;
  referenceImages?: string[];
  signal?: AbortSignal;
}

export interface GenerateStudioImageResult {
  blob: Blob;
  usedTier: AiImageTierId;
  usedModelName?: string;
  seed: number;
  elapsedMs?: number;
  enhancedPrompt?: string;
}

export interface AnalyzeImageToPromptParams {
  imageBase64: string;
  mimeType?: string;
  detailLevel?: VisionDetailLevel;
  signal?: AbortSignal;
}

export interface GenerateStudio3dParams {
  prompt: string;
  seed?: number | null;
  ssCfgScale?: number;
  slCfgScale?: number;
  enhancePrompt?: boolean;
  signal?: AbortSignal;
}

export interface GenerateStudio3dResult {
  glbBlob: Blob;
  seed: number;
}

const VALID_ALL_TIERS: readonly AiImageTierId[] = [
  'flux_1_schnell_cf',
  'flux_2_klein_cf',
  'flux_2_dev_cf',
  'leonardo_lucid_cf',
  'leonardo_phoenix_cf',
  'flux_1_dev_nv',
  'sd35_large_nv',
  'pollinations_flux',
  'ai_horde_flux',
  'nextgen_ultra',
  'cinematic_pro',
  'photoreal_alt',
  'design_covers',
  'creative_art',
  'fast_nextgen',
  'instant',
  'edit_multi_ultra',
  'edit_smart_balanced',
  'edit_fast',
  'ultra_realistic',
  'smart_edit',
  'fast_edit',
];

/**
 * Calls `POST /studio/image` and returns the binary image Blob + resolved model + seed.
 */
export async function generateStudioImage(
  params: GenerateStudioImageParams,
): Promise<GenerateStudioImageResult> {
  const cleanPrompt = String(params.prompt || '').trim();
  if (!cleanPrompt) {
    throw new Error('يرجى كتابة وصف الصورة أولاً.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: cleanPrompt,
      negativePrompt: params.negativePrompt ? params.negativePrompt.trim() : '',
      tier: params.tier,
      width: params.width,
      height: params.height,
      steps: params.steps,
      guidance: params.guidance,
      ...(typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? { seed: Math.round(params.seed) }
        : {}),
      enhancePrompt: Boolean(params.enhancePrompt),
      ...(Array.isArray(params.referenceImages) && params.referenceImages.length > 0
        ? { referenceImages: params.referenceImages.slice(0, 3) }
        : {}),
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let errCode = '';
    let errDetail = '';
    try {
      const errJson = (await res.json()) as {
        error?: string;
        detail?: string;
        attempts?: Array<{ model?: string; reason?: string }>;
      };
      errCode = String(errJson.error || '').trim();
      errDetail = String(errJson.detail || '').trim();
      if (!errDetail && Array.isArray(errJson.attempts) && errJson.attempts.length > 0) {
        errDetail = errJson.attempts
          .map((a) => `${a.model || 'model'}: ${a.reason || 'failed'}`)
          .join(' | ');
      }
    } catch {
      try {
        errDetail = (await res.text()).slice(0, 300).trim();
      } catch {
        /* ignore */
      }
    }
    if (res.status === 429) {
      throw new Error(
        `الخدمة مشغولة حالياً (HTTP 429)${errDetail ? `: ${errDetail}` : ' — يرجى المحاولة بعد لحظات أو اختيار نموذج Pollinations FLUX المجاني.'}`,
      );
    }
    if (errCode === 'prompt_too_long' || res.status === 413) {
      throw new Error('وصف الصورة طويل جداً، يرجى اختصاره قليلاً.');
    }
    const diagnostic = [errCode, errDetail].filter(Boolean).join(' — ');
    throw new Error(
      diagnostic
        ? `تعذر توليد الصورة (HTTP ${res.status}): ${diagnostic}`
        : `تعذر توليد الصورة حالياً (HTTP ${res.status})، يرجى المحاولة مرة أخرى أو اختيار نموذج آخر.`,
    );
  }

  const blob = await res.blob();
  if (!blob || blob.size < 64) {
    throw new Error('تم استلام بيانات صورة غير مكتملة، يرجى إعادة المحاولة.');
  }

  const rawTierHeader = (res.headers.get('X-Studio-Image-Tier') || params.tier).trim();
  const usedTier: AiImageTierId = VALID_ALL_TIERS.includes(rawTierHeader as AiImageTierId)
    ? (rawTierHeader as AiImageTierId)
    : params.tier;

  const rawModelHeader = (res.headers.get('X-Studio-Image-Model') || '').trim();
  const usedModelName = rawModelHeader || undefined;

  const rawSeedHeader = Number(res.headers.get('X-Image-Seed'));
  const resolvedSeed =
    Number.isFinite(rawSeedHeader) && rawSeedHeader >= 0
      ? Math.round(rawSeedHeader)
      : typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? Math.round(params.seed)
        : 0;

  const rawElapsedHeader = Number(res.headers.get('X-Studio-Image-Elapsed-Ms'));
  const elapsedMs =
    Number.isFinite(rawElapsedHeader) && rawElapsedHeader > 0
      ? Math.round(rawElapsedHeader)
      : undefined;

  let enhancedPrompt: string | undefined;
  const rawEnhanced = res.headers.get('X-Enhanced-Prompt');
  if (rawEnhanced) {
    try {
      enhancedPrompt = decodeURIComponent(rawEnhanced).trim() || undefined;
    } catch {
      enhancedPrompt = rawEnhanced.trim() || undefined;
    }
  }

  return {
    blob,
    usedTier,
    usedModelName,
    seed: resolvedSeed,
    elapsedMs,
    enhancedPrompt,
  };
}

/**
 * Calls `POST /studio/vision` to reverse-engineer an uploaded image into a generation prompt.
 */
export async function analyzeImageToPrompt(
  params: AnalyzeImageToPromptParams,
): Promise<VisionPromptAnalysisResult> {
  const cleanBase64 = String(params.imageBase64 || '')
    .replace(/^data:[^;]+;base64,/, '')
    .trim();
  if (!cleanBase64) {
    throw new Error('يرجى رفع صورة أولاً لتحليلها.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageBase64: cleanBase64,
      mimeType: params.mimeType || 'image/jpeg',
      detailLevel: params.detailLevel === 'concise' ? 'concise' : 'cinema_pro',
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error('خدمة التحليل البصري مشغولة حالياً، يرجى المحاولة بعد لحظات.');
    }
    throw new Error('تعذر تحليل الصورة إلى وصف حالياً، يرجى المحاولة مرة أخرى.');
  }

  const data = (await res.json()) as Partial<VisionPromptAnalysisResult>;
  const validAspects: AiImageAspectId[] = ['1:1', '16:9', '9:16', '4:3', '3:4'];
  const suggestedAspect: AiImageAspectId = validAspects.includes(
    data.suggestedAspect as AiImageAspectId,
  )
    ? (data.suggestedAspect as AiImageAspectId)
    : '1:1';

  return {
    ok: true,
    englishPrompt: String(data.englishPrompt || '').trim(),
    arabicSummary: String(data.arabicSummary || '').trim(),
    negativePrompt: String(
      data.negativePrompt || 'blurry, low quality, distorted anatomy, watermark, text, artifacts',
    ).trim(),
    suggestedAspect,
    styleTags: Array.isArray(data.styleTags)
      ? data.styleTags.map((t) => String(t || '').trim()).filter(Boolean)
      : [],
  };
}

/**
 * Calls `POST /studio/3d` to generate a binary `.glb` 3D asset from a text description.
 */
export async function generateStudio3dModel(
  params: GenerateStudio3dParams,
): Promise<GenerateStudio3dResult> {
  const cleanPrompt = String(params.prompt || '').trim();
  if (!cleanPrompt) {
    throw new Error('يرجى كتابة وصف المجسم ثلاثي الأبعاد أولاً.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/3d`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: cleanPrompt,
      ...(typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? { seed: Math.round(params.seed) }
        : {}),
      ss_cfg_scale: typeof params.ssCfgScale === 'number' ? params.ssCfgScale : 7.5,
      sl_cfg_scale: typeof params.slCfgScale === 'number' ? params.slCfgScale : 3.0,
      enhancePrompt: params.enhancePrompt !== false,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error('خدمة توليد المجسمات مشغولة حالياً، يرجى المحاولة بعد لحظات.');
    }
    throw new Error('تعذر توليد المجسم ثلاثي الأبعاد حالياً، يرجى المحاولة بوصف أوضح.');
  }

  const glbBlob = await res.blob();
  if (!glbBlob || glbBlob.size < 64) {
    throw new Error('تم استلام ملف مجسم 3D غير مكتمل، يرجى إعادة المحاولة.');
  }

  const rawSeedHeader = Number(res.headers.get('X-Image-Seed'));
  const resolvedSeed =
    Number.isFinite(rawSeedHeader) && rawSeedHeader >= 0
      ? Math.round(rawSeedHeader)
      : typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? Math.round(params.seed)
        : 0;

  return {
    glbBlob,
    seed: resolvedSeed,
  };
}

/**
 * Downscales and encodes an uploaded File to a clean base64 data payload (max 1024px)
 * so reference images upload quickly and stay within Worker payload limits.
 */
export async function fileToNormalizedBase64(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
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
          URL.revokeObjectURL(url);
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        URL.revokeObjectURL(url);
        resolve(dataUrl.replace(/^data:[^;]+;base64,/, ''));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    img.src = url;
  });
}

/**
 * Converts a generated image Blob to PNG, WebP, or JPG via an offscreen HTMLCanvasElement.
 */
export async function convertImageBlobFormat(
  sourceBlob: Blob,
  format: ImageExportFormat,
  quality = 0.94,
): Promise<Blob> {
  if (format === 'image/png' && sourceBlob.type === 'image/png') {
    return sourceBlob;
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(sourceBlob);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 1024;
        const h = img.naturalHeight || img.height || 1024;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(sourceBlob);
          return;
        }
        if (format === 'image/jpeg') {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (out) => {
            URL.revokeObjectURL(url);
            resolve(out || sourceBlob);
          },
          format,
          quality,
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(sourceBlob);
    };
    img.src = url;
  });
}
