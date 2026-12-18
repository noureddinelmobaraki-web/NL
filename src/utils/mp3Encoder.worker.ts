/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated ES module Web Worker for off-main-thread MP3 encoding
 * (both 1-channel mono and 2-channel stereo) using `@breezystack/lamejs`.
 */

import { Mp3Encoder } from '@breezystack/lamejs';

export interface Mp3WorkerEncodeRequest {
  id: number;
  channels: 1 | 2;
  sampleRate: number;
  kbps: number;
  left: Float32Array;
  right?: Float32Array;
}

export type Mp3WorkerResponse =
  | { id: number; type: 'progress'; percent: number }
  | { id: number; type: 'done'; bytes: ArrayBuffer }
  | { id: number; type: 'error'; message: string };

const MP3_BLOCK_SAMPLES = 1152 * 16; // 18,432 samples per block

function floatToInt16Slice(input: Float32Array, offset: number, length: number): Int16Array {
  const out = new Int16Array(length);
  for (let i = 0; i < length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[offset + i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    total += chunks[i].byteLength;
  }
  const merged = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    merged.set(chunks[i], offset);
    offset += chunks[i].byteLength;
  }
  return merged;
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<Mp3WorkerEncodeRequest>) => void) | null;
  postMessage: (message: Mp3WorkerResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = (event: MessageEvent<Mp3WorkerEncodeRequest>) => {
  const { id, channels, sampleRate, kbps, left, right } = event.data;

  try {
    const totalSamples = left.length;
    const encoder = new Mp3Encoder(channels, sampleRate, kbps);
    const mp3Chunks: Uint8Array[] = [];
    let blocksSinceProgress = 0;

    if (channels === 1) {
      for (let offset = 0; offset < totalSamples; offset += MP3_BLOCK_SAMPLES) {
        const len = Math.min(MP3_BLOCK_SAMPLES, totalSamples - offset);
        const pcm16 = floatToInt16Slice(left, offset, len);
        const encoded = encoder.encodeBuffer(pcm16);
        if (encoded.length > 0) {
          mp3Chunks.push(new Uint8Array(encoded));
        }
        blocksSinceProgress += 1;
        if (blocksSinceProgress >= 4 && totalSamples > 0) {
          blocksSinceProgress = 0;
          const pct = Math.min(96, Math.round(10 + ((offset + len) / totalSamples) * 86));
          workerScope.postMessage({ id, type: 'progress', percent: pct });
        }
      }
    } else {
      const rightChannel = right ?? left;
      for (let offset = 0; offset < totalSamples; offset += MP3_BLOCK_SAMPLES) {
        const len = Math.min(MP3_BLOCK_SAMPLES, totalSamples - offset);
        const leftI16 = floatToInt16Slice(left, offset, len);
        const rightI16 = floatToInt16Slice(rightChannel, offset, len);
        const encoded = encoder.encodeBuffer(leftI16, rightI16);
        if (encoded.length > 0) {
          mp3Chunks.push(new Uint8Array(encoded));
        }
        blocksSinceProgress += 1;
        if (blocksSinceProgress >= 4 && totalSamples > 0) {
          blocksSinceProgress = 0;
          const pct = Math.min(96, Math.round(10 + ((offset + len) / totalSamples) * 86));
          workerScope.postMessage({ id, type: 'progress', percent: pct });
        }
      }
    }

    const tail = encoder.flush();
    if (tail.length > 0) {
      mp3Chunks.push(new Uint8Array(tail));
    }

    const merged = concatChunks(mp3Chunks);
    if (merged.byteLength === 0) {
      workerScope.postMessage({
        id,
        type: 'error',
        message: 'MP3 encoder produced empty output',
      });
      return;
    }

    workerScope.postMessage(
      { id, type: 'done', bytes: merged.buffer },
      [merged.buffer],
    );
  } catch (err) {
    workerScope.postMessage({
      id,
      type: 'error',
      message: err instanceof Error ? err.message : 'MP3 encoding failed in worker',
    });
  }
};
