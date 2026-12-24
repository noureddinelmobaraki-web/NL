/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Module Web Worker for Off-Main-Thread Local Neural Matting (`briaai/RMBG-1.4` / `Xenova/modnet`).
 * Runs `@huggingface/transformers` ONNX WASM inference completely off the browser UI thread
 * using Transferable ArrayBuffers so the page stays 60fps responsive with zero tab freezing.
 */

const TRANSFORMERS_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const TRANSFORMERS_WASM_PATHS =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';

interface WorkerRunMessage {
  type: 'run';
  jobId: string;
  imageBuffer: ArrayBuffer;
  mimeType: string;
  fallbackFrom?: string;
}

interface WorkerProgressMessage {
  type: 'progress';
  jobId: string;
  phase: 'loading_model' | 'downloading' | 'processing';
  percent: number;
  loadedMB?: number;
  totalMB?: number;
  fallbackFrom?: string;
}

interface WorkerResultMessage {
  type: 'result';
  jobId: string;
  maskBuffer: ArrayBuffer;
  width: number;
  height: number;
  channels: number;
}

interface WorkerErrorMessage {
  type: 'error';
  jobId: string;
  message: string;
}

interface CachedPipeline {
  model: any;
  processor: any;
  RawImage: any;
}

let cachedPipeline: CachedPipeline | null = null;
let loadingPromise: Promise<CachedPipeline> | null = null;

function postProgress(msg: WorkerProgressMessage): void {
  self.postMessage(msg);
}

async function ensureWorkerPipeline(
  jobId: string,
  fallbackFrom?: string,
): Promise<CachedPipeline> {
  if (cachedPipeline) return cachedPipeline;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    postProgress({
      type: 'progress',
      jobId,
      phase: 'loading_model',
      percent: 10,
      fallbackFrom,
    });

    const transformers: any = await import(/* @vite-ignore */ TRANSFORMERS_CDN_URL);
    const { env, AutoModel, AutoProcessor, RawImage } = transformers;

    if (env) {
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      if (!env.backends) env.backends = {};
      if (!env.backends.onnx) env.backends.onnx = {};
      if (!env.backends.onnx.wasm) env.backends.onnx.wasm = {};
      env.backends.onnx.wasm.wasmPaths = TRANSFORMERS_WASM_PATHS;
      const isIsolated = Boolean((self as any).crossOriginIsolated);
      const cores =
        typeof navigator !== 'undefined' && navigator.hardwareConcurrency
          ? Math.max(1, Math.min(4, navigator.hardwareConcurrency))
          : 2;
      env.backends.onnx.wasm.numThreads = isIsolated ? cores : 1;
    }

    const handleDownloadProgress = (info: any) => {
      if (!info) return;
      if (typeof info.loaded === 'number') {
        const loadedMB = +(info.loaded / (1024 * 1024)).toFixed(1);
        const totalMB =
          typeof info.total === 'number' && info.total > 0
            ? +(info.total / (1024 * 1024)).toFixed(1)
            : undefined;
        const pct =
          typeof info.progress === 'number'
            ? Math.min(84, Math.max(12, Math.round(info.progress * 0.84)))
            : totalMB
              ? Math.min(84, Math.max(12, Math.round((loadedMB / totalMB) * 84)))
              : 35;
        postProgress({
          type: 'progress',
          jobId,
          phase: 'downloading',
          percent: pct,
          loadedMB,
          totalMB,
          fallbackFrom,
        });
      }
    };

    let model: any = null;
    let processor: any = null;

    try {
      [model, processor] = await Promise.all([
        AutoModel.from_pretrained('briaai/RMBG-1.4', {
          device: 'wasm',
          dtype: 'fp16',
          progress_callback: handleDownloadProgress,
        }),
        AutoProcessor.from_pretrained('briaai/RMBG-1.4', {
          progress_callback: handleDownloadProgress,
        }),
      ]);
    } catch {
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

    cachedPipeline = { model, processor, RawImage };
    return cachedPipeline;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

self.onmessage = async (event: MessageEvent<WorkerRunMessage>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'run') return;

  const { jobId, imageBuffer, mimeType, fallbackFrom } = msg;
  try {
    const { model, processor, RawImage } = await ensureWorkerPipeline(jobId, fallbackFrom);

    postProgress({
      type: 'progress',
      jobId,
      phase: 'processing',
      percent: 88,
      fallbackFrom,
    });

    const sourceBlob = new Blob([imageBuffer], { type: mimeType || 'image/png' });
    let rawImage: any;
    if (typeof RawImage.fromBlob === 'function') {
      rawImage = await RawImage.fromBlob(sourceBlob);
    } else {
      const tempUrl = URL.createObjectURL(sourceBlob);
      try {
        rawImage = await RawImage.fromURL(tempUrl);
      } finally {
        URL.revokeObjectURL(tempUrl);
      }
    }

    const origW = rawImage.width || 512;
    const origH = rawImage.height || 512;

    const { pixel_values } = await processor(rawImage);
    const { output } = await model({ input: pixel_values });

    const maskImage = await RawImage.fromTensor(
      output[0].mul(255).to('uint8'),
    ).resize(origW, origH);

    const maskClamped = new Uint8ClampedArray(maskImage.data);
    const channels = maskImage.channels || 1;

    const resultMsg: WorkerResultMessage = {
      type: 'result',
      jobId,
      maskBuffer: maskClamped.buffer,
      width: origW,
      height: origH,
      channels,
    };

    (self as unknown as Worker).postMessage(resultMsg, [maskClamped.buffer]);
  } catch (err) {
    const errMsg: WorkerErrorMessage = {
      type: 'error',
      jobId,
      message: err instanceof Error ? err.message : String(err || 'WORKER_INFERENCE_FAILED'),
    };
    self.postMessage(errMsg);
  }
};
