/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client wrapper for off-main-thread MP3 encoding via `mp3Encoder.worker.ts`.
 * - Always clones `.slice()` views before transferring `.buffer` to the Worker
 *   so caller `.subarray()` buffers are never detached.
 * - Falls back to lazy dynamic `import('@breezystack/lamejs')` when `Worker`
 *   is unavailable (e.g. Vitest/JSDOM).
 */

import type { Mp3WorkerEncodeRequest, Mp3WorkerResponse } from './mp3Encoder.worker';

export interface Mp3EncodeOptions {
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

const FALLBACK_BLOCK_SAMPLES = 1152 * 16;
let nextRequestId = 1;

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function floatToInt16Slice(input: Float32Array, offset: number, length: number): Int16Array {
  const out = new Int16Array(length);
  for (let i = 0; i < length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[offset + i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

async function encodeFallbackOnMainThread(
  channels: 1 | 2,
  left: Float32Array,
  right: Float32Array | undefined,
  sampleRate: number,
  kbps: number,
  options?: Mp3EncodeOptions,
): Promise<Blob> {
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (import.meta.env.MODE !== 'test') {
    throw new Error('MP3 encoding requires Web Worker support');
  }

  const { Mp3Encoder } = await import('@breezystack/lamejs');
  if (options?.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const totalSamples = left.length;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const mp3Parts: Uint8Array<ArrayBuffer>[] = [];
  let blocksSinceYield = 0;

  if (channels === 1) {
    for (let offset = 0; offset < totalSamples; offset += FALLBACK_BLOCK_SAMPLES) {
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const len = Math.min(FALLBACK_BLOCK_SAMPLES, totalSamples - offset);
      const pcm16 = floatToInt16Slice(left, offset, len);
      const encoded = encoder.encodeBuffer(pcm16);
      if (encoded.length > 0) {
        mp3Parts.push(new Uint8Array(encoded));
      }
      blocksSinceYield += 1;
      if (blocksSinceYield >= 4) {
        blocksSinceYield = 0;
        if (totalSamples > 0) {
          const pct = Math.min(96, Math.round(10 + ((offset + len) / totalSamples) * 86));
          options?.onProgress?.(pct);
        }
        await yieldToMain();
      }
    }
  } else {
    const rightChannel = right ?? left;
    for (let offset = 0; offset < totalSamples; offset += FALLBACK_BLOCK_SAMPLES) {
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const len = Math.min(FALLBACK_BLOCK_SAMPLES, totalSamples - offset);
      const leftI16 = floatToInt16Slice(left, offset, len);
      const rightI16 = floatToInt16Slice(rightChannel, offset, len);
      const encoded = encoder.encodeBuffer(leftI16, rightI16);
      if (encoded.length > 0) {
        mp3Parts.push(new Uint8Array(encoded));
      }
      blocksSinceYield += 1;
      if (blocksSinceYield >= 4) {
        blocksSinceYield = 0;
        if (totalSamples > 0) {
          const pct = Math.min(96, Math.round(10 + ((offset + len) / totalSamples) * 86));
          options?.onProgress?.(pct);
        }
        await yieldToMain();
      }
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail));
  }

  if (mp3Parts.length === 0) {
    throw new Error('MP3 encoder produced empty output');
  }

  options?.onProgress?.(100);
  return new Blob(mp3Parts, { type: 'audio/mpeg' });
}

function encodeViaWorker(
  channels: 1 | 2,
  left: Float32Array,
  right: Float32Array | undefined,
  sampleRate: number,
  kbps: number,
  options?: Mp3EncodeOptions,
): Promise<Blob> {
  if (options?.signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  if (typeof Worker === 'undefined') {
    return encodeFallbackOnMainThread(channels, left, right, sampleRate, kbps, options);
  }

  let worker: Worker;
  try {
    worker = new Worker(new URL('./mp3Encoder.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    return encodeFallbackOnMainThread(channels, left, right, sampleRate, kbps, options);
  }

  return new Promise<Blob>((resolve, reject) => {
    const id = nextRequestId++;
    let settled = false;

    const cleanup = () => {
      if (options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      worker.onmessage = null;
      worker.onerror = null;
      try {
        worker.terminate();
      } catch {
        /* ignore */
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    worker.onmessage = (event: MessageEvent<Mp3WorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;
      if (msg.type === 'progress') {
        options?.onProgress?.(msg.percent);
        return;
      }
      if (settled) return;
      settled = true;
      cleanup();
      if (msg.type === 'done') {
        options?.onProgress?.(100);
        resolve(new Blob([msg.bytes], { type: 'audio/mpeg' }));
      } else {
        reject(new Error(msg.message || 'MP3 worker encoding failed'));
      }
    };

    worker.onerror = (ev) => {
      if (settled) return;
      settled = true;
      cleanup();
      // Fall back to main-thread dynamic import if worker script fails to load/execute
      encodeFallbackOnMainThread(channels, left, right, sampleRate, kbps, options)
        .then(resolve, () => reject(new Error(ev.message || 'MP3 worker failed')));
    };

    // CRITICAL: Always .slice() before transferring .buffer so caller .subarray()
    // views over a shared song PCM buffer are never detached.
    const leftCopy = left.slice();
    const transfers: Transferable[] = [leftCopy.buffer];
    let rightCopy: Float32Array | undefined;
    if (channels === 2 && right && right !== left) {
      rightCopy = right.slice();
      transfers.push(rightCopy.buffer);
    }

    const req: Mp3WorkerEncodeRequest = {
      id,
      channels,
      sampleRate,
      kbps,
      left: leftCopy,
      right: rightCopy,
    };

    try {
      worker.postMessage(req, transfers);
    } catch {
      if (settled) return;
      settled = true;
      cleanup();
      encodeFallbackOnMainThread(channels, left, right, sampleRate, kbps, options).then(
        resolve,
        reject,
      );
    }
  });
}

export function encodeMonoMp3InWorker(
  samples: Float32Array,
  sampleRate: number,
  kbps: number,
  options?: Mp3EncodeOptions,
): Promise<Blob> {
  return encodeViaWorker(1, samples, undefined, sampleRate, kbps, options);
}

export function encodeStereoMp3InWorker(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  kbps: number,
  options?: Mp3EncodeOptions,
): Promise<Blob> {
  return encodeViaWorker(2, left, right, sampleRate, kbps, options);
}
