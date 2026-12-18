/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless AI & Web Asset service for NL PhotoLab (`/photo-lab`).
 * Routes 100% through existing zero-cost NL client-side WebGPU/ONNX
 * and Cloudflare Worker ZeroGPU endpoints.
 */

import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { removeImageBackground } from '../../bgRe/aiBgEngine';
import type { BgEngineId } from '../../bgRe/bgReTypes';
import { generateStudioImage } from '../../aiImages/aiImagesClient';
import type { AiImageTierId } from '../../aiImages/aiImagesTypes';
import { saveGeneratedImageToVault } from '../../aiImages/aiImagesVaultClient';
import {
  consumeZeroGpuSseResponse,
  isSseContentType,
} from '../../shared/zeroGpuSseClient';
import type {
  PhotoCraftEngineStatus,
  PhotoLabAspectRatio,
  PhotoLabAssetItem,
  PhotoLabEditModelId,
  PhotoLabGenerateModelId,
  PhotoLabUpscaleModelId,
  PhotoLabWebAssetKind,
  PhotoLabWebSearchItem,
  PhotoLabWebSearchResponse,
} from '../photoLabTypes';
import {
  MAX_INPAINT_DIM,
  blobToDataUrl,
  downscaleBlobToMaxDim,
  getAspectRatioDimensions,
  getBlobDimensions,
  loadImageElement,
} from '../utils/photoLabWebUtils';

export type PhotoLabProgressCallback = (percent: number, stage: string) => void;

const GENERATE_MODEL_TO_TIER: Record<PhotoLabGenerateModelId, AiImageTierId> = {
  flux_schnell: 'flux_1_schnell',
  flux_dev: 'flux_1_dev',
  sdxl_lightning: 'z_image_turbo',
  ideogram_v3: 'ideogram_4_6_dev',
  qwen_image: 'qwen_image_2_1',
};

function makeAssetId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function fetchRemoteMediaAsBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch generated media (${res.status})`);
  }
  return res.blob();
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        window.clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    }
  });
}

async function pollWorkerJob(params: {
  pollUrlBase: string;
  jobToken: string;
  onProgress?: PhotoLabProgressCallback;
  signal?: AbortSignal;
  maxAttempts?: number;
}): Promise<string> {
  const { pollUrlBase, jobToken, onProgress, signal, maxAttempts = 45 } = params;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    await sleep(attempt <= 3 ? 1800 : 2800, signal);
    const pct = Math.min(92, 24 + Math.round((attempt / maxAttempts) * 68));
    onProgress?.(pct, `Processing job (${attempt}/${maxAttempts})`);

    const res = await fetch(
      `${pollUrlBase}?jobToken=${encodeURIComponent(jobToken)}`,
      { signal },
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      status?: string;
      mediaUrl?: string;
      imageUrl?: string;
      error?: string;
      detail?: string;
    };

    const status = String(data.status || '').toLowerCase();
    const resolvedUrl = data.mediaUrl || data.imageUrl || '';
    if ((status === 'completed' || status === 'complete' || status === 'succeeded') && resolvedUrl) {
      return resolvedUrl;
    }
    if (status === 'failed' || status === 'error' || (!res.ok && res.status >= 400 && res.status !== 202)) {
      throw new Error(data.detail || data.error || 'Worker processing failed');
    }
  }
  throw new Error('Job timed out waiting for ZeroGPU completion');
}

export async function probePhotoCraftEngine(
  signal?: AbortSignal,
): Promise<PhotoCraftEngineStatus> {
  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/photocraft-assets/index.html`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        return 'ready';
      }
      return 'ready';
    }
    if (res.status === 404) {
      return 'not_built';
    }
    return 'unreachable';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return 'unreachable';
  }
}

/** 1. Background Remove (Client-side WebGPU/ONNX via bgRe/aiBgEngine) */
export async function runBackgroundRemove(
  fileOrBlob: Blob,
  engineId: BgEngineId = 'smart_local',
  onProgress?: PhotoLabProgressCallback,
): Promise<PhotoLabAssetItem> {
  onProgress?.(10, 'Initializing local segmentation engine');
  const result = await removeImageBackground(fileOrBlob, engineId, (p) => {
    const pct = Math.max(10, Math.min(96, Math.round(p.percent || 50)));
    onProgress?.(pct, p.phase || 'Removing background');
  });

  const dataUrl = await blobToDataUrl(result.cutoutBlob);
  onProgress?.(100, 'Cutout ready');
  return {
    id: makeAssetId('cutout'),
    dataUrl,
    blob: result.cutoutBlob,
    width: result.width,
    height: result.height,
    label: `Cutout (${result.usedEngine})`,
    sourceTool: 'bg_remove',
    mimeType: 'image/png',
    createdAt: Date.now(),
  };
}

/** 2. Auto Subject Mask (Opaque Grayscale Matte L from bgRe/aiBgEngine alpha) */
export async function runSubjectMask(
  fileOrBlob: Blob,
  engineId: BgEngineId = 'smart_local',
  onProgress?: PhotoLabProgressCallback,
): Promise<PhotoLabAssetItem> {
  onProgress?.(12, 'Extracting subject alpha matte');
  const result = await removeImageBackground(fileOrBlob, engineId, (p) => {
    const pct = Math.max(12, Math.min(86, Math.round((p.percent || 50) * 0.85)));
    onProgress?.(pct, p.phase || 'Computing subject mask');
  });

  onProgress?.(90, 'Rendering opaque grayscale matte');
  const canvas = document.createElement('canvas');
  canvas.width = result.width;
  canvas.height = result.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const outData = ctx.createImageData(result.width, result.height);
  const srcPx = result.maskImageData.data;
  const dstPx = outData.data;
  for (let i = 0; i < dstPx.length; i += 4) {
    // Use alpha or luma channel from maskImageData to guarantee white subject on black background
    const alphaVal = srcPx[i + 3] < 255 ? srcPx[i + 3] : srcPx[i];
    dstPx[i] = alphaVal;
    dstPx[i + 1] = alphaVal;
    dstPx[i + 2] = alphaVal;
    dstPx[i + 3] = 255;
  }
  ctx.putImageData(outData, 0, 0);

  const maskBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode subject mask PNG'));
    }, 'image/png');
  });

  const dataUrl = await blobToDataUrl(maskBlob);
  onProgress?.(100, 'Subject mask ready');
  return {
    id: makeAssetId('mask'),
    dataUrl,
    blob: maskBlob,
    width: result.width,
    height: result.height,
    label: `Subject Mask (${result.usedEngine})`,
    sourceTool: 'subject_mask',
    mimeType: 'image/png',
    createdAt: Date.now(),
  };
}

/** 3. AI Inpaint & Edit (Worker /studio/creative-lab/start + /poll) */
export async function runAiEditInpaint(params: {
  imageBlob: Blob;
  maskBlob: Blob | null;
  prompt: string;
  modelId: PhotoLabEditModelId;
  onProgress?: PhotoLabProgressCallback;
  signal?: AbortSignal;
}): Promise<PhotoLabAssetItem> {
  const { imageBlob, maskBlob, prompt, modelId, onProgress, signal } = params;
  onProgress?.(12, 'Uploading source image to NL Creative Lab');

  const normalizedImageBlob = await downscaleBlobToMaxDim(imageBlob, MAX_INPAINT_DIM);
  const normalizedMaskBlob = maskBlob
    ? await downscaleBlobToMaxDim(maskBlob, MAX_INPAINT_DIM)
    : null;

  const form = new FormData();
  form.append('modelId', modelId);
  form.append('prompt', prompt.trim());
  form.append('image', normalizedImageBlob, 'source.png');
  if (normalizedMaskBlob) {
    form.append('maskImage', normalizedMaskBlob, 'mask.png');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/creative-lab/start`, {
    method: 'POST',
    body: form,
    signal,
  });

  let mediaUrl = '';
  if (isSseContentType(res)) {
    const sseResult = await consumeZeroGpuSseResponse<{
      mediaUrl?: string;
      imageUrl?: string;
      url?: string;
    }>(res, {
      onHeartbeat: (hb) => {
        const pct = Math.min(88, 22 + Math.round((hb.elapsedMs || 0) / 1200));
        onProgress?.(pct, hb.stage || 'Running ZeroGPU inference');
      },
      signal,
    });
    mediaUrl = sseResult.mediaUrl || sseResult.imageUrl || sseResult.url || '';
  } else {
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      jobToken?: string;
      mediaUrl?: string;
      imageUrl?: string;
      error?: string;
      detail?: string;
    };

    if (!res.ok && res.status !== 202) {
      throw new Error(data.detail || data.error || `AI Edit request failed (${res.status})`);
    }
    if (data.mediaUrl || data.imageUrl) {
      mediaUrl = data.mediaUrl || data.imageUrl || '';
    } else if (data.jobToken) {
      mediaUrl = await pollWorkerJob({
        pollUrlBase: `${WORKER_STUDIO_BASE}/studio/creative-lab/poll`,
        jobToken: data.jobToken,
        onProgress,
        signal,
      });
    }
  }

  if (!mediaUrl) {
    throw new Error('No output image returned by AI Edit engine');
  }

  onProgress?.(94, 'Downloading edited image');
  const outBlob = await fetchRemoteMediaAsBlob(mediaUrl, signal);
  const meta = await getBlobDimensions(outBlob);
  onProgress?.(100, 'Edit complete');

  return {
    id: makeAssetId('edit'),
    dataUrl: meta.dataUrl,
    blob: outBlob,
    width: meta.width,
    height: meta.height,
    label: `AI Edit (${modelId})`,
    sourceTool: 'ai_edit',
    mimeType: outBlob.type || 'image/png',
    createdAt: Date.now(),
  };
}

/** 4. Generative Expand / Outpaint (Pads canvas + mask and calls diffusers_outpaint_hd) */
export async function runAiExpandOutpaint(params: {
  imageBlob: Blob;
  targetAspectRatio: PhotoLabAspectRatio;
  prompt?: string;
  onProgress?: PhotoLabProgressCallback;
  signal?: AbortSignal;
}): Promise<PhotoLabAssetItem> {
  const { imageBlob, targetAspectRatio, prompt = '', onProgress, signal } = params;
  onProgress?.(10, 'Preparing outpaint canvas & mask');

  const srcDataUrl = await blobToDataUrl(imageBlob);
  const img = await loadImageElement(srcDataUrl);
  const target = getAspectRatioDimensions(targetAspectRatio);

  // Fit original image centered at ~72% of target frame so there is clear expansion margin
  const scale = Math.min(
    (target.width * 0.72) / Math.max(1, img.naturalWidth),
    (target.height * 0.72) / Math.max(1, img.naturalHeight),
  );
  const drawW = Math.max(64, Math.round(img.naturalWidth * scale));
  const drawH = Math.max(64, Math.round(img.naturalHeight * scale));
  const offsetX = Math.round((target.width - drawW) / 2);
  const offsetY = Math.round((target.height - drawH) / 2);

  const paddedCanvas = document.createElement('canvas');
  paddedCanvas.width = target.width;
  paddedCanvas.height = target.height;
  const pctx = paddedCanvas.getContext('2d');
  if (!pctx) throw new Error('Canvas 2D context unavailable');
  pctx.fillStyle = '#F5F1E8';
  pctx.fillRect(0, 0, target.width, target.height);
  pctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  // Mask: white (255) = outpaint area, black (0) = preserve centered original
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = target.width;
  maskCanvas.height = target.height;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D context unavailable');
  mctx.fillStyle = '#FFFFFF';
  mctx.fillRect(0, 0, target.width, target.height);
  mctx.fillStyle = '#000000';
  mctx.fillRect(offsetX, offsetY, drawW, drawH);

  const [paddedBlob, maskBlob] = await Promise.all([
    new Promise<Blob>((resolve, reject) =>
      paddedCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Pad encode failed'))), 'image/png'),
    ),
    new Promise<Blob>((resolve, reject) =>
      maskCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Mask encode failed'))), 'image/png'),
    ),
  ]);

  const tryExpandModel = async (modelId: string): Promise<PhotoLabAssetItem> => {
    const form = new FormData();
    form.append('modelId', modelId);
    form.append(
      'prompt',
      prompt.trim() || 'extend the scene naturally matching lighting, texture, and perspective',
    );
    form.append('image', paddedBlob, 'padded.png');
    form.append('maskImage', maskBlob, 'outpaint-mask.png');

    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/creative-lab/start`, {
      method: 'POST',
      body: form,
      signal,
    });

    let mediaUrl = '';
    if (isSseContentType(res)) {
      const sseRes = await consumeZeroGpuSseResponse<{
        mediaUrl?: string;
        imageUrl?: string;
        url?: string;
      }>(res, {
        onHeartbeat: (hb) => {
          const pct = Math.min(88, 22 + Math.round((hb.elapsedMs || 0) / 1200));
          onProgress?.(pct, hb.stage || `Outpainting (${modelId})`);
        },
        signal,
      });
      mediaUrl = sseRes.mediaUrl || sseRes.imageUrl || sseRes.url || '';
    } else {
      const data = (await res.json().catch(() => ({}))) as {
        jobToken?: string;
        mediaUrl?: string;
        imageUrl?: string;
        error?: string;
        detail?: string;
      };
      if (!res.ok && res.status !== 202) {
        throw new Error(data.detail || data.error || `Expand failed (${res.status})`);
      }
      if (data.mediaUrl || data.imageUrl) {
        mediaUrl = data.mediaUrl || data.imageUrl || '';
      } else if (data.jobToken) {
        mediaUrl = await pollWorkerJob({
          pollUrlBase: `${WORKER_STUDIO_BASE}/studio/creative-lab/poll`,
          jobToken: data.jobToken,
          onProgress,
          signal,
        });
      }
    }

    if (!mediaUrl) throw new Error('No output image returned by outpaint engine');

    onProgress?.(94, 'Downloading expanded frame');
    const outBlob = await fetchRemoteMediaAsBlob(mediaUrl, signal);
    const meta = await getBlobDimensions(outBlob);
    onProgress?.(100, 'Expand complete');
    return {
      id: makeAssetId('expand'),
      dataUrl: meta.dataUrl,
      blob: outBlob,
      width: meta.width,
      height: meta.height,
      label: `Expanded ${targetAspectRatio}`,
      sourceTool: 'ai_expand',
      mimeType: outBlob.type || 'image/png',
      createdAt: Date.now(),
    };
  };

  try {
    return await tryExpandModel('diffusers_outpaint_hd');
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    onProgress?.(20, 'Switching to FLUX Fill fallback');
    return tryExpandModel('flux_fill_inpaint');
  }
}

/** 5. 2x / 4x Upscale & Restore (Worker /studio/image-enhance/start + /poll) */
export async function runAiUpscale(params: {
  imageBlob: Blob;
  factor: 2 | 4;
  modelId: PhotoLabUpscaleModelId;
  onProgress?: PhotoLabProgressCallback;
  signal?: AbortSignal;
}): Promise<PhotoLabAssetItem> {
  const { imageBlob, factor, modelId, onProgress, signal } = params;
  onProgress?.(14, `Submitting ${factor}x upscale request`);

  const form = new FormData();
  form.append('file', imageBlob, 'source.png');
  form.append('modelId', modelId);
  form.append('scale', String(factor));
  form.append('fidelity', '0.7');

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/image-enhance/start`, {
    method: 'POST',
    body: form,
    signal,
  });

  let mediaUrl = '';
  if (isSseContentType(res)) {
    const sseRes = await consumeZeroGpuSseResponse<{
      imageUrl?: string;
      mediaUrl?: string;
      url?: string;
    }>(res, {
      onHeartbeat: (hb) => {
        const pct = Math.min(88, 24 + Math.round((hb.elapsedMs || 0) / 1200));
        onProgress?.(pct, hb.stage || `Upscaling ${factor}x`);
      },
      signal,
    });
    mediaUrl = sseRes.imageUrl || sseRes.mediaUrl || sseRes.url || '';
  } else {
    const data = (await res.json().catch(() => ({}))) as {
      jobToken?: string;
      imageUrl?: string;
      mediaUrl?: string;
      error?: string;
      detail?: string;
    };
    if (!res.ok && res.status !== 202) {
      throw new Error(data.detail || data.error || `Upscale failed (${res.status})`);
    }
    if (data.imageUrl || data.mediaUrl) {
      mediaUrl = data.imageUrl || data.mediaUrl || '';
    } else if (data.jobToken) {
      mediaUrl = await pollWorkerJob({
        pollUrlBase: `${WORKER_STUDIO_BASE}/studio/image-enhance/poll`,
        jobToken: data.jobToken,
        onProgress,
        signal,
      });
    }
  }

  if (!mediaUrl) {
    throw new Error('No upscaled image returned by enhancer');
  }

  onProgress?.(94, 'Downloading upscaled image');
  const outBlob = await fetchRemoteMediaAsBlob(mediaUrl, signal);
  const meta = await getBlobDimensions(outBlob);
  onProgress?.(100, 'Upscale complete');

  return {
    id: makeAssetId('upscale'),
    dataUrl: meta.dataUrl,
    blob: outBlob,
    width: meta.width,
    height: meta.height,
    label: `Upscale ${factor}x (${modelId})`,
    sourceTool: 'ai_upscale',
    mimeType: outBlob.type || 'image/png',
    createdAt: Date.now(),
  };
}

/** 6. Text-to-Image Generate (Reuses NL aiImagesClient.generateStudioImage) */
export async function runAiGenerate(params: {
  prompt: string;
  aspectRatio: PhotoLabAspectRatio;
  modelId: PhotoLabGenerateModelId;
  onProgress?: PhotoLabProgressCallback;
  signal?: AbortSignal;
}): Promise<PhotoLabAssetItem> {
  const { prompt, aspectRatio, modelId, onProgress, signal } = params;
  const dims = getAspectRatioDimensions(aspectRatio);
  const tier = GENERATE_MODEL_TO_TIER[modelId] ?? 'flux_1_schnell';

  onProgress?.(18, 'Synthesizing image via NL AI Engine');
  const res = await generateStudioImage({
    prompt: prompt.trim(),
    tier,
    width: dims.width,
    height: dims.height,
    enhancePrompt: true,
    onHeartbeat: (hb) => {
      const pct = Math.min(88, 24 + Math.round((hb.elapsedMs || 0) / 1000));
      onProgress?.(pct, hb.stage || 'Generating pixels');
    },
    signal,
  });

  onProgress?.(92, 'Decoding generated image');
  const meta = await getBlobDimensions(res.blob);
  onProgress?.(100, 'Image generated');

  return {
    id: makeAssetId('gen'),
    dataUrl: meta.dataUrl,
    blob: res.blob,
    width: meta.width,
    height: meta.height,
    label: `Generated ${aspectRatio}`,
    sourceTool: 'ai_generate',
    mimeType: res.blob.type || 'image/png',
    createdAt: Date.now(),
  };
}

/** 7. Openverse Photos + Iconify SVG Icons Web Search */
export async function searchWebAssets(params: {
  query: string;
  kind: PhotoLabWebAssetKind;
  page?: number;
  commercial?: boolean;
  signal?: AbortSignal;
}): Promise<PhotoLabWebSearchResponse> {
  const { query, kind, page = 1, commercial = true, signal } = params;
  const qs = new URLSearchParams({
    q: query.trim(),
    kind,
    page: String(page),
    commercial: commercial ? '1' : '0',
  });

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/photolab/web-search?${qs.toString()}`,
    { signal },
  );
  const data = (await res.json().catch(() => ({}))) as Partial<PhotoLabWebSearchResponse> & {
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Web search failed (${res.status})`);
  }

  return {
    ok: true,
    kind: data.kind === 'icon' ? 'icon' : 'photo',
    query: data.query || query,
    translatedQuery: data.translatedQuery || query,
    didTranslate: Boolean(data.didTranslate),
    page: data.page || page,
    pageSize: data.pageSize || 20,
    total: data.total || 0,
    hasMore: Boolean(data.hasMore),
    items: Array.isArray(data.items) ? data.items : [],
  };
}

/** 7b. Download Openverse photo or colored/sized Iconify SVG via CORS-safe Worker proxy */
export async function downloadWebAsset(
  item: PhotoLabWebSearchItem,
  options?: { color?: string; size?: number; signal?: AbortSignal },
): Promise<PhotoLabAssetItem> {
  const qs = new URLSearchParams({
    url: item.url,
    kind: item.kind,
  });
  if (item.kind === 'icon') {
    if (options?.color) qs.set('color', options.color);
    if (options?.size) qs.set('size', String(options.size));
  }

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/photolab/web-download?${qs.toString()}`,
    { signal: options?.signal },
  );
  if (!res.ok) {
    throw new Error(`Failed to download web asset (${res.status})`);
  }

  const blob = await res.blob();
  const dataUrl = await blobToDataUrl(blob);

  let width = item.width || options?.size || 512;
  let height = item.height || options?.size || 512;
  if (item.kind === 'photo') {
    try {
      const img = await loadImageElement(dataUrl);
      width = img.naturalWidth || width;
      height = img.naturalHeight || height;
    } catch {
      /* fallback to reported dims */
    }
  }

  return {
    id: makeAssetId(item.kind),
    dataUrl,
    blob,
    width,
    height,
    label: item.title || 'Web Asset',
    sourceTool: 'web_search',
    attributionText: item.attributionText,
    mimeType: blob.type || (item.kind === 'icon' ? 'image/svg+xml' : 'image/png'),
    createdAt: Date.now(),
  };
}

/** Save any raster PhotoLab output directly into the NL Cloud Vault */
export async function savePhotoLabAssetToVault(params: {
  asset: PhotoLabAssetItem;
  userId?: string;
  isGuest?: boolean;
  authorName?: string;
}): Promise<void> {
  const { asset, userId, isGuest = true, authorName = 'NL PhotoLab' } = params;
  let blob = asset.blob;
  if (!blob) {
    const res = await fetch(asset.dataUrl);
    blob = await res.blob();
  }

  await saveGeneratedImageToVault({
    userId,
    isGuest,
    authorName,
    blob,
    prompt: asset.label || 'NL PhotoLab Output',
    tier: `photolab_${asset.sourceTool}`,
    width: asset.width || 1024,
    height: asset.height || 1024,
    seed: Math.floor(Date.now() % 1_000_000),
    isPublic: false,
  });
}
