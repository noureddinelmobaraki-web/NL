/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless client for:
 * - `POST /studio/image` (Unified 8-model multi-provider wave-racing engine)
 * - `POST /studio/vision` (Image-to-Prompt Reverse Engineering)
 * - `POST /studio/3d` (Text-to-3D `.glb` generation)
 * - Offscreen Canvas image conversion & normalization
 * - Role-aware error formatting (`StudioImageError`)
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import {
  normalizeUnifiedModelId,
  type AiImageAspectId,
  type AiImageModelId,
  type AiImageTierId,
  type ImageExportFormat,
  type ProviderAttemptDiagnostic,
  type VisionDetailLevel,
  type VisionPromptAnalysisResult,
} from './aiImagesTypes';

export const FRIENDLY_TRY_ANOTHER_MODEL_ERROR =
  'تعذر توليد الصورة بهذا الموديل حالياً — جرّب موديلاً آخر.';

export class StudioImageError extends Error {
  readonly userMessage: string;
  readonly adminDetail: string;
  readonly attempts: ProviderAttemptDiagnostic[];
  readonly httpStatus: number;
  readonly errorCode: string;
  readonly modelId?: string;

  constructor(params: {
    userMessage: string;
    adminDetail: string;
    attempts?: ProviderAttemptDiagnostic[];
    httpStatus?: number;
    errorCode?: string;
    modelId?: string;
  }) {
    super(params.userMessage);
    this.name = 'StudioImageError';
    this.userMessage = params.userMessage;
    this.adminDetail = params.adminDetail;
    this.attempts = Array.isArray(params.attempts) ? params.attempts : [];
    this.httpStatus = params.httpStatus ?? 502;
    this.errorCode = params.errorCode ?? 'all_providers_failed';
    this.modelId = params.modelId;
  }
}

export interface RoleFormattedImageError {
  message: string;
  adminDetail?: string;
  attempts: ProviderAttemptDiagnostic[];
  httpStatus?: number;
}

/**
 * Formats any image generation failure cleanly by role:
 * - Regular users ALWAYS get a friendly, non-technical message ("جرّب موديلاً آخر").
 * - Admins receive the full technical detail and per-provider attempt breakdown.
 */
export function formatStudioImageErrorForRole(
  err: unknown,
  isAdminUser: boolean,
): RoleFormattedImageError {
  if (err instanceof StudioImageError) {
    return {
      message: err.userMessage,
      adminDetail: isAdminUser ? err.adminDetail : undefined,
      attempts: isAdminUser ? err.attempts : [],
      httpStatus: err.httpStatus,
    };
  }

  const rawMsg =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return {
    message: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
    adminDetail: isAdminUser && rawMsg ? rawMsg : undefined,
    attempts:
      isAdminUser && rawMsg
        ? [{ provider: 'Client / Network', reason: rawMsg }]
        : [],
  };
}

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
  adminEmail?: string | null;
  signal?: AbortSignal;
}

export interface GenerateStudioImageResult {
  blob: Blob;
  usedTier: AiImageModelId;
  usedModelName?: string;
  usedProvider?: string;
  seed: number;
  elapsedMs?: number;
  enhancedPrompt?: string;
  debugAttempts?: ProviderAttemptDiagnostic[];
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

/**
 * Calls `POST /studio/image` and returns the binary image Blob + resolved model, provider, and seed.
 */
export async function generateStudioImage(
  params: GenerateStudioImageParams,
): Promise<GenerateStudioImageResult> {
  const cleanPrompt = String(params.prompt || '').trim();
  if (!cleanPrompt) {
    throw new StudioImageError({
      userMessage: 'يرجى كتابة وصف الصورة أولاً.',
      adminDetail: 'Empty prompt submitted.',
      httpStatus: 400,
      errorCode: 'empty_prompt',
    });
  }

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.adminEmail && params.adminEmail.trim()) {
    reqHeaders['X-NL-Admin-Email'] = params.adminEmail.trim();
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/image`, {
    method: 'POST',
    headers: reqHeaders,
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
        ? { referenceImages: params.referenceImages.slice(0, 4) }
        : {}),
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let errCode = '';
    let errDetail = '';
    let modelId: string | undefined;
    let attempts: ProviderAttemptDiagnostic[] = [];

    try {
      const errJson = (await res.json()) as {
        error?: string;
        modelId?: string;
        detail?: string;
        attempts?: Array<{
          provider?: string;
          model?: string;
          status?: number;
          reason?: string;
          elapsedMs?: number;
        }>;
      };
      errCode = String(errJson.error || '').trim();
      errDetail = String(errJson.detail || '').trim();
      modelId = errJson.modelId ? String(errJson.modelId).trim() : undefined;
      if (Array.isArray(errJson.attempts)) {
        attempts = errJson.attempts.map((a) => ({
          provider: String(a.provider || a.model || 'Unknown Provider').trim(),
          model: a.model ? String(a.model).trim() : undefined,
          status:
            typeof a.status === 'number' && Number.isFinite(a.status)
              ? a.status
              : undefined,
          reason: String(a.reason || 'Failed').trim(),
          elapsedMs:
            typeof a.elapsedMs === 'number' && Number.isFinite(a.elapsedMs)
              ? Math.round(a.elapsedMs)
              : undefined,
        }));
      }
    } catch {
      try {
        errDetail = (await res.text()).slice(0, 300).trim();
      } catch {
        /* ignore */
      }
    }

    const userMessage =
      errCode === 'prompt_too_long' || res.status === 413
        ? 'وصف الصورة طويل جداً، يرجى اختصاره قليلاً.'
        : FRIENDLY_TRY_ANOTHER_MODEL_ERROR;

    const diagnosticParts = [
      `HTTP ${res.status}`,
      errCode,
      errDetail,
      attempts.length > 0
        ? attempts
            .map(
              (a) =>
                `${a.provider}${a.status ? ` (${a.status})` : ''}: ${a.reason}`,
            )
            .join(' | ')
        : '',
    ].filter(Boolean);

    throw new StudioImageError({
      userMessage,
      adminDetail: diagnosticParts.join(' — '),
      attempts,
      httpStatus: res.status,
      errorCode: errCode || `http_${res.status}`,
      modelId,
    });
  }

  const blob = await res.blob();
  if (!blob || blob.size < 64) {
    throw new StudioImageError({
      userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
      adminDetail: 'Received incomplete or empty image binary payload (< 64 bytes).',
      httpStatus: 502,
      errorCode: 'empty_image_blob',
    });
  }

  const rawTierHeader = (res.headers.get('X-Studio-Image-Tier') || params.tier).trim();
  const usedTier = normalizeUnifiedModelId(rawTierHeader);

  const rawModelHeader = (res.headers.get('X-Studio-Image-Model') || '').trim();
  const usedModelName = rawModelHeader || undefined;

  const rawProviderHeader = (res.headers.get('X-Studio-Image-Provider') || '').trim();
  const usedProvider = rawProviderHeader || undefined;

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

  let debugAttempts: ProviderAttemptDiagnostic[] | undefined;
  const rawDebugAttempts = res.headers.get('X-Studio-Debug-Attempts');
  if (rawDebugAttempts) {
    try {
      const parsedAttempts = JSON.parse(rawDebugAttempts);
      if (Array.isArray(parsedAttempts) && parsedAttempts.length > 0) {
        debugAttempts = parsedAttempts.map((entry: Record<string, unknown>) => ({
          provider: String(entry?.provider || entry?.model || 'Unknown Provider').trim(),
          model: entry?.model ? String(entry.model).trim() : undefined,
          status:
            typeof entry?.status === 'number' && Number.isFinite(entry.status)
              ? entry.status
              : undefined,
          reason: String(entry?.reason || entry?.message || entry?.error || 'ok').trim(),
          elapsedMs:
            typeof entry?.elapsedMs === 'number' && Number.isFinite(entry.elapsedMs)
              ? Math.round(entry.elapsedMs)
              : undefined,
        }));
      }
    } catch {
      // Ignore malformed diagnostic header
    }
  }

  return {
    blob,
    usedTier,
    usedModelName,
    usedProvider,
    seed: resolvedSeed,
    elapsedMs,
    enhancedPrompt,
    debugAttempts,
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
