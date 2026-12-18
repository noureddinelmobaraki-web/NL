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

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type { ZeroGpuHeartbeatInfo } from '../shared/zeroGpuBatchQueue';
import {
  consumeZeroGpuSseResponse,
  isSseContentType,
  ZeroGpuSseError,
} from '../shared/zeroGpuSseClient';
import {
  normalizeUnifiedModelId,
  type AdminTempProviderKind,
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
  forceProvider?: AdminTempProviderKind | 'workers_ai';
  adminTempKey?: string;
  adminWaveSpeedKey?: string;
  zeroGpuMode?: boolean;
  zeroGpuPollIntervalMs?: number;
  zeroGpuMaxPollMs?: number;
  onHeartbeat?: (info: ZeroGpuHeartbeatInfo) => void;
  signal?: AbortSignal;
}

export interface GenerateStudioImageResult {
  blob: Blob;
  usedTier: AiImageModelId;
  usedModelName?: string;
  usedProvider?: string;
  authMode?: string;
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

export type Studio3dProgressStage =
  | 'preparing_image'
  | 'generating_3d'
  | 'downloading';

export interface GenerateStudio3dParams {
  prompt?: string;
  imageBase64?: string;
  seed?: number | null;
  ssCfgScale?: number;
  slCfgScale?: number;
  quality?: 'fast' | 'balanced' | 'high';
  enhancePrompt?: boolean;
  onStageChange?: (
    stage: Studio3dProgressStage,
    previewImageDataUrl?: string,
  ) => void;
  pollIntervalMs?: number;
  maxPollMs?: number;
  signal?: AbortSignal;
}

export interface GenerateStudio3dResult {
  glbBlob: Blob;
  seed: number;
  previewImageDataUrl?: string;
}

async function buildStudioImageErrorFromResponse(res: Response): Promise<StudioImageError> {
  let errCode = '';
  let errDetail = '';
  let modelId: string | undefined;
  let attempts: ProviderAttemptDiagnostic[] = [];

  try {
    const errJson = (await res.json()) as {
      error?: string;
      modelId?: string;
      detail?: string;
      adminDetail?: string;
      message?: string;
      attempts?: Array<{
        provider?: string;
        model?: string;
        status?: number;
        reason?: string;
        elapsedMs?: number;
      }>;
    };
    errCode = String(errJson.error || '').trim();
    errDetail = String(errJson.adminDetail || errJson.detail || errJson.message || '').trim();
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

  return new StudioImageError({
    userMessage,
    adminDetail: diagnosticParts.join(' — '),
    attempts,
    httpStatus: res.status,
    errorCode: errCode || `http_${res.status}`,
    modelId,
  });
}

async function parseStudioImageSuccessResponse(
  res: Response,
  params: GenerateStudioImageParams,
): Promise<GenerateStudioImageResult> {
  const rawContentType = (res.headers.get('Content-Type') || '').toLowerCase();
  const rawBlob = await res.blob();
  const blob =
    rawContentType.includes('image/svg+xml') && rawBlob.type !== 'image/svg+xml'
      ? new Blob([rawBlob], { type: 'image/svg+xml' })
      : rawBlob;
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

  const rawAuthModeHeader = (res.headers.get('X-Studio-Auth-Mode') || '').trim();
  const authMode = rawAuthModeHeader || undefined;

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
    authMode,
    seed: resolvedSeed,
    elapsedMs,
    enhancedPrompt,
    debugAttempts,
  };
}

async function fetchWithBoundTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<{ res: Response; timedOut: false }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    return { res, timedOut: false };
  } catch (err) {
    if (timedOut && !externalSignal?.aborted && (err as Error)?.name === 'AbortError') {
      throw new StudioImageError({
        userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
        adminDetail: `Worker image request timed out after ${Math.round(timeoutMs / 1000)}s.`,
        httpStatus: 504,
        errorCode: 'client_timeout',
      });
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function decodeDataUrlToBlob(dataUrl: string, fallbackMime = 'image/png'): Blob {
  const match = dataUrl
    .trim()
    .match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new StudioImageError({
      userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
      adminDetail: 'Malformed base64 dataUrl returned from HF ZeroGPU SSE stream.',
      httpStatus: 502,
      errorCode: 'zerogpu_invalid_data_url',
    });
  }
  const mime = match[1] || fallbackMime;
  const b64 = match[2].replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function generateStudioZeroGpuAsync(
  params: GenerateStudioImageParams,
  reqHeaders: Record<string, string>,
  requestBodyJson: string,
): Promise<GenerateStudioImageResult> {
  const POLL_REQUEST_TIMEOUT_MS = 90_000;
  const POLL_INTERVAL_MS =
    typeof params.zeroGpuPollIntervalMs === 'number' && params.zeroGpuPollIntervalMs >= 0
      ? params.zeroGpuPollIntervalMs
      : 3000;
  const MAX_POLL_MS =
    typeof params.zeroGpuMaxPollMs === 'number' && params.zeroGpuMaxPollMs > 0
      ? params.zeroGpuMaxPollMs
      : 240_000;
  const STREAM_TIMEOUT_MS = MAX_POLL_MS + 15_000;
  const deadline = Date.now() + MAX_POLL_MS;

  const startHeaders: Record<string, string> = {
    ...reqHeaders,
    Accept: 'text/event-stream, application/json',
  };

  const { res: initialStartRes } = await fetchWithBoundTimeout(
    `${WORKER_STUDIO_BASE}/studio/zerogpu/start`,
    {
      method: 'POST',
      headers: startHeaders,
      body: requestBodyJson,
    },
    STREAM_TIMEOUT_MS,
    params.signal,
  );

  if (!initialStartRes.ok) {
    throw await buildStudioImageErrorFromResponse(initialStartRes);
  }

  // Primary path: Unified Unbroken Streaming Keepalive SSE (Zero 404 eviction, Zero 524 timeout)
  if (isSseContentType(initialStartRes)) {
    try {
      const sseResult = await consumeZeroGpuSseResponse<{
        ok?: boolean;
        dataUrl?: string;
        contentType?: string;
        tierId?: string;
        modelId?: string;
        modelName?: string;
        providerName?: string;
        authMode?: string;
        seed?: number;
        elapsedMs?: number;
        enhancedPrompt?: string;
      }>(initialStartRes, {
        onHeartbeat: params.onHeartbeat,
        signal: params.signal,
      });

      if (!sseResult?.dataUrl) {
        throw new StudioImageError({
          userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
          adminDetail: 'HF ZeroGPU SSE stream completed without image dataUrl.',
          httpStatus: 502,
          errorCode: 'zerogpu_sse_missing_image',
        });
      }

      const blob = decodeDataUrlToBlob(
        sseResult.dataUrl,
        sseResult.contentType || 'image/png',
      );
      if (blob.size < 128) {
        throw new StudioImageError({
          userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
          adminDetail: 'HF ZeroGPU SSE stream returned an empty image blob.',
          httpStatus: 502,
          errorCode: 'zerogpu_empty_image',
        });
      }

      const usedTier = normalizeUnifiedModelId(
        sseResult.tierId || sseResult.modelId || params.tier,
      );
      return {
        blob,
        usedTier,
        usedModelName: sseResult.modelName,
        usedProvider: sseResult.providerName,
        authMode: sseResult.authMode || 'token_pool',
        seed:
          typeof sseResult.seed === 'number' && Number.isFinite(sseResult.seed)
            ? sseResult.seed
            : typeof params.seed === 'number' && Number.isFinite(params.seed)
              ? params.seed
              : Math.floor(Math.random() * 2147483647),
        elapsedMs:
          typeof sseResult.elapsedMs === 'number' && Number.isFinite(sseResult.elapsedMs)
            ? sseResult.elapsedMs
            : undefined,
        enhancedPrompt: sseResult.enhancedPrompt || undefined,
      };
    } catch (sseErr) {
      if (sseErr instanceof ZeroGpuSseError) {
        const mappedAttempts: ProviderAttemptDiagnostic[] = Array.isArray(sseErr.attempts)
          ? sseErr.attempts.map((a) => ({
              provider: String(a.provider || a.space || 'HF ZeroGPU'),
              status: a.status,
              reason: String(a.reason || 'error'),
              elapsedMs: a.elapsedMs,
            }))
          : [];
        throw new StudioImageError({
          userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
          adminDetail: sseErr.adminDetail || sseErr.detail,
          attempts: mappedAttempts,
          httpStatus: 502,
          errorCode: sseErr.code,
          modelId: params.tier,
        });
      }
      throw sseErr;
    }
  }

  // Legacy JSON fallback path (75s unbroken Worker poll window)
  const parseStartToken = async (res: Response): Promise<string> => {
    const startJson = (await res.json()) as {
      ok?: boolean;
      status?: string;
      jobToken?: string;
      adminDetail?: string;
      detail?: string;
      error?: string;
    };
    const token = String(startJson?.jobToken || '').trim();
    if (startJson?.ok === false || startJson?.status !== 'pending' || !token) {
      throw new StudioImageError({
        userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
        adminDetail:
          String(startJson?.adminDetail || startJson?.detail || startJson?.error || '').trim() ||
          'HF ZeroGPU start did not return a valid pending jobToken.',
        httpStatus: 502,
        errorCode: String(startJson?.error || 'zerogpu_start_invalid'),
      });
    }
    return token;
  };

  const startJob = async (): Promise<string> => {
    const { res: startRes } = await fetchWithBoundTimeout(
      `${WORKER_STUDIO_BASE}/studio/zerogpu/start`,
      {
        method: 'POST',
        headers: reqHeaders,
        body: requestBodyJson,
      },
      30_000,
      params.signal,
    );
    if (!startRes.ok) {
      throw await buildStudioImageErrorFromResponse(startRes);
    }
    return parseStartToken(startRes);
  };

  let activeJobToken = await parseStartToken(initialStartRes);
  let clientRestarts = 0;

  while (Date.now() < deadline) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const { res: pollRes } = await fetchWithBoundTimeout(
      `${WORKER_STUDIO_BASE}/studio/zerogpu/poll`,
      {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify({ jobToken: activeJobToken }),
      },
      POLL_REQUEST_TIMEOUT_MS,
      params.signal,
    );

    const contentType = (pollRes.headers.get('Content-Type') || '').toLowerCase();
    if (pollRes.ok && contentType.startsWith('image/')) {
      return await parseStudioImageSuccessResponse(pollRes, params);
    }

    if (!pollRes.ok) {
      throw await buildStudioImageErrorFromResponse(pollRes);
    }

    const pollJson = (await pollRes.json()) as {
      ok?: boolean;
      status?: string;
      jobToken?: string;
      stage?: string;
      reason?: string;
      adminDetail?: string;
      detail?: string;
      error?: string;
    };

    if (pollJson?.ok === false || pollJson?.status === 'error') {
      throw new StudioImageError({
        userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
        adminDetail:
          String(pollJson?.adminDetail || pollJson?.detail || pollJson?.reason || pollJson?.error || '').trim() ||
          'HF ZeroGPU poll returned an error.',
        httpStatus: 502,
        errorCode: String(pollJson?.error || 'zerogpu_failed'),
      });
    }

    if (pollJson?.status === 'retry_next_token' && clientRestarts < 4) {
      clientRestarts += 1;
      activeJobToken = await startJob();
      continue;
    }

    if (pollJson?.status === 'pending') {
      if (typeof pollJson.jobToken === 'string' && pollJson.jobToken.trim()) {
        activeJobToken = pollJson.jobToken.trim();
      }
      if (Date.now() + POLL_INTERVAL_MS >= deadline) {
        break;
      }
      await sleepAbortable(POLL_INTERVAL_MS, params.signal);
      continue;
    }

    throw new StudioImageError({
      userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
      adminDetail: `Unexpected HF ZeroGPU poll status: ${String(pollJson?.status || 'unknown')}.`,
      httpStatus: 502,
      errorCode: 'zerogpu_unexpected_status',
    });
  }

  throw new StudioImageError({
    userMessage: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
    adminDetail: `HF ZeroGPU job stayed queued beyond ${Math.round(MAX_POLL_MS / 1000)}s.`,
    httpStatus: 504,
    errorCode: 'zerogpu_poll_timeout',
  });
}

/**
 * Calls `POST /studio/image` (or async `POST /studio/zerogpu/start` + `POST /studio/zerogpu/poll`
 * when `zeroGpuMode === true`) and returns the binary image Blob + resolved model, provider, and seed.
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
  const resolvedAdminTempKey =
    (params.adminTempKey && params.adminTempKey.trim()) ||
    (params.adminWaveSpeedKey && params.adminWaveSpeedKey.trim()) ||
    '';
  if (params.adminEmail && params.adminEmail.trim()) {
    reqHeaders['X-NL-Admin-Email'] = params.adminEmail.trim();
    try {
      const envAdminToken = (
        import.meta as unknown as { env?: Record<string, string | undefined> }
      ).env?.VITE_ADMIN_AUDIO_TOKEN;
      const storedAdminToken =
        typeof window !== 'undefined'
          ? (window.localStorage.getItem('nl_admin_token') || '').trim()
          : '';
      const resolvedAdminToken = (envAdminToken && envAdminToken.trim()) || storedAdminToken;
      if (resolvedAdminToken) {
        reqHeaders['X-NL-Admin-Token'] = resolvedAdminToken;
      }
    } catch {
      // ignore storage errors
    }
    if (resolvedAdminTempKey) {
      reqHeaders['X-NL-Admin-Temp-Key'] = resolvedAdminTempKey;
    }
    if (params.adminWaveSpeedKey && params.adminWaveSpeedKey.trim()) {
      reqHeaders['X-NL-Admin-WaveSpeed-Key'] = params.adminWaveSpeedKey.trim();
    }
    if (params.zeroGpuMode) {
      reqHeaders['X-NL-Admin-ZeroGPU'] = '1';
    }
  }

  const requestBodyJson = JSON.stringify({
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
    ...(params.forceProvider && params.forceProvider.trim()
      ? { forceProvider: params.forceProvider.trim() }
      : {}),
    ...(params.zeroGpuMode && params.adminEmail ? { zeroGpuMode: true } : {}),
  });

  if (params.zeroGpuMode === true) {
    return await generateStudioZeroGpuAsync(params, reqHeaders, requestBodyJson);
  }

  const STUDIO_IMAGE_FETCH_TIMEOUT_MS = 95_000;
  const { res } = await fetchWithBoundTimeout(
    `${WORKER_STUDIO_BASE}/studio/image`,
    {
      method: 'POST',
      headers: reqHeaders,
      body: requestBodyJson,
    },
    STUDIO_IMAGE_FETCH_TIMEOUT_MS,
    params.signal,
  );

  if (!res.ok) {
    throw await buildStudioImageErrorFromResponse(res);
  }

  return await parseStudioImageSuccessResponse(res, params);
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

async function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Calls the 2-stage async ZeroGPU 3D pipeline (`POST /studio/3d/start` -> `GET /studio/3d/poll?job=...`)
 * supporting both Text-to-3D and Image-to-3D with live progress stage callbacks.
 */
export async function generateStudio3dModel(
  params: GenerateStudio3dParams,
): Promise<GenerateStudio3dResult> {
  const cleanPrompt = String(params.prompt || '').trim();
  const cleanImageBase64 = String(params.imageBase64 || '')
    .replace(/^data:[^;]+;base64,/, '')
    .trim();

  if (!cleanPrompt && !cleanImageBase64) {
    throw new Error('يرجى كتابة وصف المجسم أو رفع صورة مرجعية أولاً.');
  }

  params.onStageChange?.('preparing_image');

  const startRes = await fetch(`${WORKER_STUDIO_BASE}/studio/3d/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...(cleanPrompt ? { prompt: cleanPrompt } : {}),
      ...(cleanImageBase64 ? { imageBase64: cleanImageBase64 } : {}),
      ...(typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? { seed: Math.round(params.seed) }
        : {}),
      ss_cfg_scale: typeof params.ssCfgScale === 'number' ? params.ssCfgScale : 7.5,
      sl_cfg_scale: typeof params.slCfgScale === 'number' ? params.slCfgScale : 3.0,
      quality: params.quality || 'balanced',
      enhancePrompt: params.enhancePrompt !== false,
    }),
    signal: params.signal,
  });

  if (!startRes.ok) {
    if (startRes.status === 429) {
      throw new Error('خدمة توليد المجسمات مشغولة حالياً، يرجى المحاولة بعد لحظات.');
    }
    throw new Error('تعذر توليد المجسم ثلاثي الأبعاد حالياً، يرجى المحاولة بوصف أوضح أو صورة أوضح.');
  }

  const startData = (await startRes.json()) as {
    ok?: boolean;
    jobToken?: string;
    seed?: number;
    previewImageDataUrl?: string;
  };

  let activeJobToken = String(startData?.jobToken || '').trim();
  if (!activeJobToken) {
    throw new Error('تعذر بدء مهمة توليد المجسم ثلاثي الأبعاد حالياً.');
  }

  const previewImageDataUrl =
    typeof startData?.previewImageDataUrl === 'string' &&
    startData.previewImageDataUrl.startsWith('data:image/')
      ? startData.previewImageDataUrl
      : undefined;

  const startSeed =
    typeof startData?.seed === 'number' && Number.isFinite(startData.seed) && startData.seed >= 0
      ? Math.round(startData.seed)
      : typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed >= 0
        ? Math.round(params.seed)
        : 0;

  params.onStageChange?.('generating_3d', previewImageDataUrl);

  const pollIntervalMs =
    typeof params.pollIntervalMs === 'number' && params.pollIntervalMs >= 0
      ? params.pollIntervalMs
      : 2500;
  const maxPollMs =
    typeof params.maxPollMs === 'number' && params.maxPollMs > 0
      ? params.maxPollMs
      : 120_000;
  const deadline = Date.now() + maxPollMs;

  while (Date.now() < deadline) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const pollRes = await fetch(
      `${WORKER_STUDIO_BASE}/studio/3d/poll?job=${encodeURIComponent(activeJobToken)}`,
      {
        method: 'GET',
        signal: params.signal,
      },
    );

    if (pollRes.status === 202) {
      try {
        const pendingCt = (pollRes.headers.get('Content-Type') || '').toLowerCase();
        if (pendingCt.includes('application/json')) {
          const pendingJson = (await pollRes.json()) as { jobToken?: string };
          if (typeof pendingJson?.jobToken === 'string' && pendingJson.jobToken.trim()) {
            activeJobToken = pendingJson.jobToken.trim();
          }
        }
      } catch {
        // Ignore parse failure on 202 keepalive
      }
      if (Date.now() + pollIntervalMs >= deadline) break;
      await sleepAbortable(pollIntervalMs, params.signal);
      continue;
    }

    if (!pollRes.ok) {
      if (pollRes.status === 429) {
        throw new Error('خدمة توليد المجسمات مشغولة حالياً، يرجى المحاولة بعد لحظات.');
      }
      throw new Error('تعذر إكمال توليد المجسم ثلاثي الأبعاد حالياً، يرجى المحاولة مرة أخرى.');
    }

    const ct = (pollRes.headers.get('Content-Type') || '').toLowerCase();
    if (ct.includes('application/json')) {
      const jsonStatus = (await pollRes.json()) as { status?: string; jobToken?: string };
      if (jsonStatus?.status === 'pending') {
        if (typeof jsonStatus.jobToken === 'string' && jsonStatus.jobToken.trim()) {
          activeJobToken = jsonStatus.jobToken.trim();
        }
        if (Date.now() + pollIntervalMs >= deadline) break;
        await sleepAbortable(pollIntervalMs, params.signal);
        continue;
      }
      throw new Error('تعذر إكمال توليد المجسم ثلاثي الأبعاد حالياً، يرجى المحاولة مرة أخرى.');
    }

    params.onStageChange?.('downloading', previewImageDataUrl);

    const glbBlob = await pollRes.blob();
    if (!glbBlob || glbBlob.size < 64) {
      throw new Error('تم استلام ملف مجسم 3D غير مكتمل، يرجى إعادة المحاولة.');
    }

    const rawSeedHeader = Number(pollRes.headers.get('X-Image-Seed'));
    const resolvedSeed =
      Number.isFinite(rawSeedHeader) && rawSeedHeader >= 0
        ? Math.round(rawSeedHeader)
        : startSeed;

    return {
      glbBlob,
      seed: resolvedSeed,
      previewImageDataUrl,
    };
  }

  throw new Error('استغرق توليد المجسم ثلاثي الأبعاد وقتاً أطول من المعتاد، يرجى المحاولة مرة أخرى.');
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
