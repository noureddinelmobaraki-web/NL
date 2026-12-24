/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — Triple-Engine AI Background Removal (`aiBgEngine.ts`)
 * - Engine 1 (`smart_local`): In-browser neural matting via CDN ESM (`briaai/RMBG-1.4` fp16 -> q8 -> `Xenova/modnet` fallback)
 * - Engine 2 (`studio_local`): High-precision local matting (`isnet_fp16`) with automatic failover to Engine 1
 * - Engine 3 (`cloud_ultra`): Cloud neural matting (`not-lain/background-removal` `/png` or `/image`) with 25s timeout & auto-failover to Engine 1
 * - Strict CSP compliance: zero dynamic code evaluation, using native dynamic ESM import.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type { BgEngineId, BgRemovalProgress, BgRemovalResult } from './bgReTypes';

export const TRANSFORMERS_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
export const TRANSFORMERS_WASM_PATHS =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
export const IMGLY_CDN_URL = 'https://esm.sh/@imgly/background-removal@1.7.0';
export const IMGLY_PUBLIC_PATH =
  'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/';
export const GRADIO_CLIENT_CDN_URL = 'https://cdn.jsdelivr.net/npm/@gradio/client/+esm';
export const CLOUD_SPACE_ID = 'not-lain/background-removal';
export const CLOUD_TIMEOUT_MS = 25_000;

export type ExternalEsmLoader = (url: string) => Promise<any>;

/**
 * Native dynamic ESM loader with `@vite-ignore` — 100% CSP safe.
 */
export const loadExternalEsm: ExternalEsmLoader = (url: string) =>
  import(/* @vite-ignore */ url);

let customEsmLoader: ExternalEsmLoader | null = null;

/** Allows unit tests to inject a deterministic mock ESM loader without network calls. */
export function setCustomEsmLoaderForTests(loader: ExternalEsmLoader | null): void {
  customEsmLoader = loader;
}

function getEsmLoader(): ExternalEsmLoader {
  return customEsmLoader ?? loadExternalEsm;
}

interface CachedSmartPipeline {
  model: any;
  processor: any;
  RawImage: any;
}

let cachedSmartPipeline: CachedSmartPipeline | null = null;
let smartPipelineLoadingPromise: Promise<CachedSmartPipeline> | null = null;
let sharedBgWorker: Worker | null = null;
let workerJobSeq = 0;
let activeWorkerJobs = 0;
let workerIdleTimer: ReturnType<typeof setTimeout> | null = null;
let engineDisposedEpoch = 0;

function clearWorkerIdleTimer(): void {
  if (workerIdleTimer !== null) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
}

/** Terminates the idle local-matting Web Worker after a quiet period to reclaim WASM memory. */
export function scheduleBgWorkerIdleTermination(delayMs = 60_000): void {
  clearWorkerIdleTimer();
  if (!sharedBgWorker || activeWorkerJobs > 0) return;
  workerIdleTimer = setTimeout(() => {
    workerIdleTimer = null;
    if (activeWorkerJobs === 0 && sharedBgWorker) {
      try {
        sharedBgWorker.terminate();
      } catch {
        /* ignore */
      }
      sharedBgWorker = null;
    }
  }, delayMs);
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function getOrCreateBgWorker(): Worker | null {
  if (customEsmLoader !== null) return null;
  if (typeof Worker === 'undefined') return null;
  if (sharedBgWorker) return sharedBgWorker;
  try {
    sharedBgWorker = new Worker(new URL('./bgInference.worker.ts', import.meta.url), {
      type: 'module',
    });
    return sharedBgWorker;
  } catch {
    sharedBgWorker = null;
    return null;
  }
}

/** Resets cached pipelines and terminates any active worker (useful on unmount and in unit tests). */
export function resetAiBgEngineCache(): void {
  engineDisposedEpoch += 1;
  clearWorkerIdleTimer();
  try {
    cachedSmartPipeline?.model?.dispose?.();
  } catch {
    /* ignore */
  }
  cachedSmartPipeline = null;
  smartPipelineLoadingPromise = null;
  if (sharedBgWorker) {
    try {
      sharedBgWorker.terminate();
    } catch {
      /* ignore */
    }
    sharedBgWorker = null;
  }
}

function createSafeImageData(width: number, height: number, data?: Uint8ClampedArray): ImageData {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const buf = data ? new Uint8ClampedArray(data) : new Uint8ClampedArray(w * h * 4);
  if (typeof ImageData !== 'undefined') {
    return new ImageData(buf, w, h);
  }
  return {
    data: buf,
    width: w,
    height: h,
    colorSpace: 'srgb',
  } as ImageData;
}

/**
 * Decodes an image Blob/File into an RGBA ImageData and canvas dimensions.
 */
export async function decodeImageToRgba(source: Blob): Promise<{
  width: number;
  height: number;
  imageData: ImageData;
  canvas: HTMLCanvasElement;
}> {
  if (typeof document === 'undefined') {
    const fallback = createSafeImageData(64, 64);
    return {
      width: 64,
      height: 64,
      imageData: fallback,
      canvas: {} as HTMLCanvasElement,
    };
  }

  const url = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = url;
    });

    const width = Math.max(1, img.naturalWidth || img.width || 512);
    const height = Math.max(1, img.naturalHeight || img.height || 512);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_2D_UNAVAILABLE');
    }
    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    return { width, height, imageData, canvas };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Extracts an alpha mask `ImageData` (where R=255, G=255, B=255, A=cutout alpha)
 * from an existing transparent cutout PNG Blob, and normalizes dimensions to (targetW, targetH).
 */
export async function extractMaskFromCutoutBlob(
  cutoutBlob: Blob,
  targetW?: number,
  targetH?: number,
): Promise<{
  cutoutBlob: Blob;
  maskImageData: ImageData;
  width: number;
  height: number;
}> {
  const decoded = await decodeImageToRgba(cutoutBlob);
  const width = targetW ?? decoded.width;
  const height = targetH ?? decoded.height;

  let rgba = decoded.imageData.data;
  if ((targetW && targetW !== decoded.width) || (targetH && targetH !== decoded.height)) {
    if (typeof document !== 'undefined' && typeof decoded.canvas.getContext === 'function') {
      const scaled = document.createElement('canvas');
      scaled.width = width;
      scaled.height = height;
      const sctx = scaled.getContext('2d');
      if (sctx) {
        sctx.drawImage(decoded.canvas, 0, 0, width, height);
        rgba = sctx.getImageData(0, 0, width, height).data;
      }
    }
  }

  const maskBuf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    maskBuf[i] = 255;
    maskBuf[i + 1] = 255;
    maskBuf[i + 2] = 255;
    maskBuf[i + 3] = a;
  }

  return {
    cutoutBlob,
    maskImageData: createSafeImageData(width, height, maskBuf),
    width,
    height,
  };
}

/**
 * Applies a single-channel or 4-channel alpha mask array onto the original image's RGBA pixels
 * and returns both the transparent PNG `cutoutBlob` and `maskImageData`.
 */
export async function buildCutoutFromAlphaMask(
  sourceBlob: Blob,
  alphaValues: Uint8Array | Uint8ClampedArray,
  maskChannels = 1,
): Promise<{
  cutoutBlob: Blob;
  maskImageData: ImageData;
  width: number;
  height: number;
}> {
  const { width, height, imageData } = await decodeImageToRgba(sourceBlob);
  await yieldToMainThread();
  const totalPixels = width * height;
  const outRgba = new Uint8ClampedArray(imageData.data);
  const maskRgba = new Uint8ClampedArray(totalPixels * 4);

  for (let p = 0; p < totalPixels; p++) {
    const alpha =
      maskChannels === 4
        ? (alphaValues[p * 4 + 3] ?? alphaValues[p * 4] ?? 255)
        : (alphaValues[p] ?? 255);
    const idx = p * 4;
    outRgba[idx + 3] = alpha;
    maskRgba[idx] = 255;
    maskRgba[idx + 1] = 255;
    maskRgba[idx + 2] = 255;
    maskRgba[idx + 3] = alpha;
  }

  await yieldToMainThread();
  const maskImageData = createSafeImageData(width, height, maskRgba);

  if (typeof document === 'undefined') {
    return {
      cutoutBlob: new Blob([outRgba], { type: 'image/png' }),
      maskImageData,
      width,
      height,
    };
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    return {
      cutoutBlob: new Blob([outRgba], { type: 'image/png' }),
      maskImageData,
      width,
      height,
    };
  }
  ctx.putImageData(createSafeImageData(width, height, outRgba), 0, 0);

  const cutoutBlob = await new Promise<Blob>((resolve) => {
    outCanvas.toBlob(
      (b) => resolve(b ?? new Blob([outRgba], { type: 'image/png' })),
      'image/png',
      1,
    );
  });

  return {
    cutoutBlob,
    maskImageData,
    width,
    height,
  };
}

/**
 * Probes WebGPU availability safely inside a try/catch, falling back to 'wasm'.
 */
async function probePreferredDevice(preferWebGpu = false): Promise<'webgpu' | 'wasm'> {
  if (!preferWebGpu) return 'wasm';
  try {
    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (nav && nav.gpu && typeof nav.gpu.requestAdapter === 'function') {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    /* immediate fallback to wasm */
  }
  return 'wasm';
}

/**
 * Loads and caches Engine 1 (`smart_local`) neural matting model & processor.
 */
async function ensureSmartLocalPipeline(
  onProgress?: (progress: BgRemovalProgress) => void,
): Promise<CachedSmartPipeline> {
  if (cachedSmartPipeline) return cachedSmartPipeline;
  if (smartPipelineLoadingPromise) return smartPipelineLoadingPromise;

  smartPipelineLoadingPromise = (async () => {
    onProgress?.({
      engine: 'smart_local',
      phase: 'loading_model',
      percent: 8,
    });

    const loader = getEsmLoader();
    const transformers = await loader(TRANSFORMERS_CDN_URL);
    const { env, AutoModel, AutoProcessor, RawImage } = transformers;

    if (env) {
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      if (!env.backends) env.backends = {};
      if (!env.backends.onnx) env.backends.onnx = {};
      if (!env.backends.onnx.wasm) env.backends.onnx.wasm = {};
      env.backends.onnx.wasm.wasmPaths = TRANSFORMERS_WASM_PATHS;
      const isIsolated =
        typeof window !== 'undefined' && Boolean(window.crossOriginIsolated);
      const cores =
        typeof navigator !== 'undefined' && navigator.hardwareConcurrency
          ? navigator.hardwareConcurrency
          : 4;
      env.backends.onnx.wasm.numThreads = isIsolated ? cores : 1;
    }

    const handleDownloadProgress = (info: any) => {
      if (!info || !onProgress) return;
      if (typeof info.loaded === 'number') {
        const loadedMB = +(info.loaded / (1024 * 1024)).toFixed(1);
        const totalMB =
          typeof info.total === 'number' && info.total > 0
            ? +(info.total / (1024 * 1024)).toFixed(1)
            : undefined;
        const pct =
          typeof info.progress === 'number'
            ? Math.min(85, Math.max(10, Math.round(info.progress * 0.85)))
            : totalMB
              ? Math.min(85, Math.max(10, Math.round((loadedMB / totalMB) * 85)))
              : 35;
        onProgress({
          engine: 'smart_local',
          phase: 'downloading',
          percent: pct,
          loadedMB,
          totalMB,
        });
      }
    };

    // Optional WebGPU probe wrapped in strict try/catch falling back immediately to 'wasm'
    const probedDevice = await probePreferredDevice(false);

    let model: any = null;
    let processor: any = null;

    // 1. Primary attempt: briaai/RMBG-1.4 with wasm + fp16
    try {
      [model, processor] = await Promise.all([
        AutoModel.from_pretrained('briaai/RMBG-1.4', {
          device: probedDevice,
          dtype: 'fp16',
          progress_callback: handleDownloadProgress,
        }),
        AutoProcessor.from_pretrained('briaai/RMBG-1.4', {
          progress_callback: handleDownloadProgress,
        }),
      ]);
    } catch {
      // 2. Fallback attempt: briaai/RMBG-1.4 with wasm + q8
      try {
        [model, processor] = await Promise.all([
          AutoModel.from_pretrained('briaai/RMBG-1.4', {
            device: 'wasm',
            dtype: 'q8',
            progress_callback: handleDownloadProgress,
          }),
          AutoProcessor.from_pretrained('briaai/RMBG-1.4', {
            progress_callback: handleDownloadProgress,
          }),
        ]);
      } catch {
        // 3. Memory-constrained fallback: Xenova/modnet
        [model, processor] = await Promise.all([
          AutoModel.from_pretrained('Xenova/modnet', {
            device: 'wasm',
            progress_callback: handleDownloadProgress,
          }),
          AutoProcessor.from_pretrained('Xenova/modnet', {
            progress_callback: handleDownloadProgress,
          }),
        ]);
      }
    }

    cachedSmartPipeline = { model, processor, RawImage };
    return cachedSmartPipeline;
  })();

  try {
    return await smartPipelineLoadingPromise;
  } catch (err) {
    smartPipelineLoadingPromise = null;
    throw err;
  }
}

/**
 * Executes local neural matting inside `bgInference.worker.ts` off the main UI thread
 * using Transferable ArrayBuffers so the browser never freezes.
 */
async function runSmartLocalInWorker(
  worker: Worker,
  sourceBlob: Blob,
  onProgress?: (progress: BgRemovalProgress) => void,
  fallbackFrom?: BgEngineId,
): Promise<BgRemovalResult> {
  const jobId = `bg_job_${++workerJobSeq}_${Date.now()}`;
  const imageBuffer = await sourceBlob.arrayBuffer();

  const workerResult = await new Promise<{
    maskBytes: Uint8ClampedArray;
    channels: number;
  }>((resolve, reject) => {
    const onMessage = (ev: MessageEvent<any>) => {
      const data = ev.data;
      if (!data || data.jobId !== jobId) return;
      if (data.type === 'progress') {
        onProgress?.({
          engine: 'smart_local',
          phase: data.phase,
          percent: data.percent,
          loadedMB: data.loadedMB,
          totalMB: data.totalMB,
          fallbackFrom,
        });
      } else if (data.type === 'result') {
        cleanup();
        resolve({
          maskBytes: new Uint8ClampedArray(data.maskBuffer),
          channels: Number(data.channels) || 1,
        });
      } else if (data.type === 'error') {
        cleanup();
        reject(new Error(data.message || 'WORKER_INFERENCE_FAILED'));
      }
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      reject(new Error(err.message || 'WORKER_RUNTIME_ERROR'));
    };

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage(
      {
        type: 'run',
        jobId,
        imageBuffer,
        mimeType: sourceBlob.type || 'image/png',
        fallbackFrom,
      },
      [imageBuffer],
    );
  });

  const built = await buildCutoutFromAlphaMask(
    sourceBlob,
    workerResult.maskBytes,
    workerResult.channels,
  );

  onProgress?.({
    engine: 'smart_local',
    phase: 'processing',
    percent: 100,
    fallbackFrom,
  });

  return {
    ...built,
    usedEngine: 'smart_local',
    didFallback: Boolean(fallbackFrom),
    fallbackFrom,
  };
}

/**
 * Runs Engine 1 (`smart_local`) — prefers dedicated off-main-thread Web Worker,
 * with graceful main-thread fallback ONLY if Web Workers are unavailable.
 */
async function runSmartLocalEngine(
  sourceBlob: Blob,
  onProgress?: (progress: BgRemovalProgress) => void,
  fallbackFrom?: BgEngineId,
): Promise<BgRemovalResult> {
  const startEpoch = engineDisposedEpoch;
  const worker = getOrCreateBgWorker();
  if (worker) {
    clearWorkerIdleTimer();
    activeWorkerJobs += 1;
    try {
      return await runSmartLocalInWorker(worker, sourceBlob, onProgress, fallbackFrom);
    } catch (err) {
      if (startEpoch !== engineDisposedEpoch) {
        throw err;
      }
      // Terminate broken worker instance and fall back cleanly to main-thread pipeline
      try {
        worker.terminate();
      } catch {
        /* ignore */
      }
      if (sharedBgWorker === worker) {
        sharedBgWorker = null;
      }
    } finally {
      activeWorkerJobs = Math.max(0, activeWorkerJobs - 1);
      if (activeWorkerJobs === 0 && sharedBgWorker) {
        scheduleBgWorkerIdleTermination(60_000);
      }
    }
  }

  const { model, processor, RawImage } = await ensureSmartLocalPipeline(onProgress);

  onProgress?.({
    engine: 'smart_local',
    phase: 'processing',
    percent: 88,
    fallbackFrom,
  });

  const tempUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(sourceBlob)
      : 'blob:mock';

  try {
    const rawImage =
      typeof RawImage.fromBlob === 'function'
        ? await RawImage.fromBlob(sourceBlob)
        : await RawImage.fromURL(tempUrl);

    const origW = rawImage.width || 512;
    const origH = rawImage.height || 512;

    const { pixel_values } = await processor(rawImage);
    const { output } = await model({ input: pixel_values });

    const maskImage = await RawImage.fromTensor(
      output[0].mul(255).to('uint8'),
    ).resize(origW, origH);

    const maskBytes: Uint8Array = maskImage.data;
    const channels = maskImage.channels || 1;

    const built = await buildCutoutFromAlphaMask(sourceBlob, maskBytes, channels);

    onProgress?.({
      engine: 'smart_local',
      phase: 'processing',
      percent: 100,
      fallbackFrom,
    });

    return {
      ...built,
      usedEngine: 'smart_local',
      didFallback: Boolean(fallbackFrom),
      fallbackFrom,
    };
  } finally {
    if (tempUrl.startsWith('blob:') && tempUrl !== 'blob:mock') {
      URL.revokeObjectURL(tempUrl);
    }
  }
}

/**
 * Runs Engine 2 (`studio_local` via `@imgly/background-removal@1.7.0`),
 * automatically falling back to Engine 1 (`smart_local`) on any browser error.
 */
async function runStudioLocalEngine(
  sourceBlob: Blob,
  onProgress?: (progress: BgRemovalProgress) => void,
): Promise<BgRemovalResult> {
  try {
    onProgress?.({
      engine: 'studio_local',
      phase: 'loading_model',
      percent: 10,
    });

    const loader = getEsmLoader();
    const imglyModule = await loader(IMGLY_CDN_URL);
    const removeBackground =
      imglyModule?.removeBackground || imglyModule?.default || imglyModule;

    if (typeof removeBackground !== 'function') {
      throw new Error('STUDIO_LOCAL_ENTRY_MISSING');
    }

    const resultBlob: Blob = await removeBackground(sourceBlob, {
      publicPath: IMGLY_PUBLIC_PATH,
      device: 'cpu',
      model: 'isnet_fp16',
      output: {
        format: 'image/png',
        quality: 1,
      },
      progress: (_key: string, current: number, total: number) => {
        if (!onProgress || !total) return;
        const loadedMB = +(current / (1024 * 1024)).toFixed(1);
        const totalMB = +(total / (1024 * 1024)).toFixed(1);
        const pct = Math.min(92, Math.max(15, Math.round((current / total) * 90)));
        onProgress({
          engine: 'studio_local',
          phase: 'downloading',
          percent: pct,
          loadedMB,
          totalMB,
        });
      },
    });

    onProgress?.({
      engine: 'studio_local',
      phase: 'processing',
      percent: 96,
    });

    const extracted = await extractMaskFromCutoutBlob(resultBlob);

    onProgress?.({
      engine: 'studio_local',
      phase: 'processing',
      percent: 100,
    });

    return {
      ...extracted,
      usedEngine: 'studio_local',
      didFallback: false,
    };
  } catch {
    onProgress?.({
      engine: 'smart_local',
      phase: 'fallback',
      percent: 15,
      fallbackFrom: 'studio_local',
    });
    return runSmartLocalEngine(sourceBlob, onProgress, 'studio_local');
  }
}

/**
 * Runs Engine 3 (`cloud_ultra` via `@gradio/client/+esm` -> `"not-lain/background-removal"`),
 * with a strict 25-second timeout & quota guard; auto-completes via Engine 1 on timeout or error.
 */
async function runCloudUltraEngine(
  sourceBlob: Blob,
  onProgress?: (progress: BgRemovalProgress) => void,
  timeoutMs = CLOUD_TIMEOUT_MS,
  preStagedVaultPath?: string,
  engineId: 'cloud_ultra' | 'bria_rmbg_2' | 'birefnet_dynamic' = 'cloud_ultra',
): Promise<BgRemovalResult> {
  try {
    onProgress?.({
      engine: engineId,
      phase: 'loading_model',
      percent: 18,
    });

    // Fast path: if the file was already silently pre-staged in the archive, or if bria_rmbg_2 / birefnet_dynamic is selected,
    // call the Worker /studio/bg-re/cloud endpoint which cascades Bria RMBG 2.0 -> BiRefNet Dynamic -> not-lain/background-removal.
    if ((preStagedVaultPath && preStagedVaultPath.trim()) || engineId !== 'cloud_ultra') {
      try {
        onProgress?.({
          engine: engineId,
          phase: 'processing',
          percent: 52,
        });
        const controller = new AbortController();
        const fastTimer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 24_000));
        try {
          let workerRes: Response;
          if (preStagedVaultPath && preStagedVaultPath.trim()) {
            workerRes = await fetch(`${WORKER_STUDIO_BASE}/studio/bg-re/cloud`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                preStagedVaultPath: preStagedVaultPath.trim(),
                engine: engineId,
              }),
              signal: controller.signal,
            });
          } else {
            const fd = new FormData();
            fd.append('file', sourceBlob, 'source.png');
            fd.append('engine', engineId);
            workerRes = await fetch(`${WORKER_STUDIO_BASE}/studio/bg-re/cloud`, {
              method: 'POST',
              body: fd,
              signal: controller.signal,
            });
          }
          if (workerRes.ok) {
            const workerBlob = await workerRes.blob();
            if (workerBlob.size > 200) {
              const extracted = await extractMaskFromCutoutBlob(workerBlob);
              onProgress?.({
                engine: engineId,
                phase: 'processing',
                percent: 100,
              });
              return {
                ...extracted,
                usedEngine: engineId,
                didFallback: false,
              };
            }
          }
        } finally {
          clearTimeout(fastTimer);
        }
      } catch {
        // Fall through seamlessly to Gradio / local matting
      }
    }

    const loader = getEsmLoader();

    const cloudTask = (async (): Promise<Blob> => {
      const gradioMod = await loader(GRADIO_CLIENT_CDN_URL);
      const Client = gradioMod?.Client || gradioMod?.default?.Client || gradioMod?.default;
      if (!Client || typeof Client.connect !== 'function') {
        throw new Error('CLOUD_CLIENT_UNAVAILABLE');
      }

      const app = await Client.connect(CLOUD_SPACE_ID);

      onProgress?.({
        engine: engineId,
        phase: 'processing',
        percent: 55,
      });

      let prediction: any = null;
      try {
        prediction = await app.predict('/png', [sourceBlob]);
      } catch {
        prediction = await app.predict('/image', [sourceBlob]);
      }

      const rawOut = Array.isArray(prediction?.data)
        ? prediction.data[0]
        : prediction?.data;
      const targetItem = Array.isArray(rawOut) ? rawOut[0] : rawOut;

      if (targetItem instanceof Blob) {
        return targetItem;
      }
      const remoteUrl =
        typeof targetItem === 'string'
          ? targetItem
          : typeof targetItem?.url === 'string'
            ? targetItem.url
            : null;

      if (!remoteUrl) {
        throw new Error('CLOUD_OUTPUT_INVALID');
      }

      const resp = await fetch(remoteUrl);
      if (!resp.ok) {
        throw new Error(`CLOUD_FETCH_${resp.status}`);
      }
      return await resp.blob();
    })();

    let timerId: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => {
        reject(new Error('CLOUD_TIMEOUT_25S'));
      }, timeoutMs);
    });

    let cutoutBlob: Blob;
    try {
      cutoutBlob = await Promise.race([cloudTask, timeoutPromise]);
    } finally {
      if (timerId !== null) clearTimeout(timerId);
    }

    const extracted = await extractMaskFromCutoutBlob(cutoutBlob);

    onProgress?.({
      engine: engineId,
      phase: 'processing',
      percent: 100,
    });

    return {
      ...extracted,
      usedEngine: engineId,
      didFallback: false,
    };
  } catch {
    onProgress?.({
      engine: 'smart_local',
      phase: 'fallback',
      percent: 15,
      fallbackFrom: engineId,
    });
    return runSmartLocalEngine(sourceBlob, onProgress, engineId);
  }
}

/**
 * Main entry point: runs the user's selected neural matting engine (`smart_local`, `studio_local`, `cloud_ultra`, `bria_rmbg_2`, or `birefnet_dynamic`)
 * with automatic seamless failover to Engine 1 (`smart_local`).
 */
export async function removeImageBackground(
  sourceBlob: Blob,
  engine: BgEngineId = 'cloud_ultra',
  onProgress?: (progress: BgRemovalProgress) => void,
  options?: { cloudTimeoutMs?: number; preStagedVaultPath?: string },
): Promise<BgRemovalResult> {
  if (engine === 'studio_local') {
    return runStudioLocalEngine(sourceBlob, onProgress);
  }
  if (engine === 'cloud_ultra' || engine === 'bria_rmbg_2' || engine === 'birefnet_dynamic') {
    return runCloudUltraEngine(
      sourceBlob,
      onProgress,
      options?.cloudTimeoutMs,
      options?.preStagedVaultPath,
      engine,
    );
  }
  return runSmartLocalEngine(sourceBlob, onProgress);
}
