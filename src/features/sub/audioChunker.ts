/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal In-Browser Audio Decoder, Direct High-Quality Pass-Through,
 * 16kHz Mono 128kbps Resampler, Silence-Snapped Chunker, and Stateless Transcription Client.
 * - Never persists audio blobs or PCM buffers to localStorage or IndexedDB.
 * - Immediately releases all temporary buffers once transcription completes.
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import { encodeMonoMp3InWorker } from '../../utils/mp3EncoderClient';
import { normalizeAnyWordForMatch } from './alignmentEngine';
import type {
  SubActiveProvider,
  SubEngineTier,
  SubLanguage,
  SubProviderPreference,
  WhisperStatusResponse,
  WhisperTranscribeResponse,
  WhisperWord,
} from './types';

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
export { WORKER_STUDIO_BASE };
export const DIRECT_UPLOAD_MAX_BYTES = 18 * 1024 * 1024; // 18 MB
export const BYPASS_DIRECT_UPLOAD_MAX_BYTES = 24 * 1024 * 1024; // 24 MB
export const BYPASS_WAV_CHUNK_MAX_BYTES = 23 * 1024 * 1024; // 23 MB
export const MAX_BROWSER_DECODE_BYTES = 250 * 1024 * 1024; // 250 MB safety cap for in-browser decode
const TARGET_SAMPLE_RATE = 16000;
export const MP3_BITRATE_KBPS = 128;
const MP3_FRAME_SAMPLES = 1152;
const RMS_FRAME_SEC = 0.02; // 20ms RMS envelope
const GROQ_MAX_CHUNK_SEC = 8 * 60; // 8 minutes (~7.5 MB at 128 kbps mono MP3)
const WORKERS_AI_MAX_CHUNK_SEC = 24; // 24 seconds (~384 KB at 128 kbps mono MP3)
const BOUNDARY_SNAP_WINDOW_SEC = 2.5;
const CHUNK_OVERLAP_SEC = 0.6;

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function assertBrowserDecodableFileSize(file: Pick<File, 'size'>): void {
  if (file.size > MAX_BROWSER_DECODE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(0);
    throw new Error(
      `حجم الملف (${sizeMb} MB) كبير جداً لفك التشفير المحلي داخل المتصفح (الحد الأقصى 250 MB). يُرجى استخراج الصوت أو ضغطه أولاً عبر أداة Converter.`,
    );
  }
}

export interface DecodedMonoAudio {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export interface ChunkSlicePlan {
  index: number;
  startSec: number;
  endSec: number;
  startSample: number;
  endSample: number;
}

export interface TranscribeProgressEvent {
  stage: 'decode' | 'whisper' | 'done';
  message: string;
  chunkIndex?: number;
  totalChunks?: number;
  percent: number;
}

export interface TranscribeAudioResult {
  words: WhisperWord[];
  duration: number;
  provider: SubActiveProvider;
  chunksProcessed: number;
}

/**
 * Returns true if the uploaded file can be sent directly without re-encoding:
 * - When `bypassCompression === true`: ANY file <= 24 MB is sent as-is in its original format.
 * - Otherwise: high-efficiency containers (.mp3, .m4a, .ogg, .flac) <= 18 MB on `fast`/`accurate` tiers.
 */
export function canDirectUploadAudioFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  tier: SubEngineTier = 'fast',
  groqAvailable = true,
  bypassCompression = false,
): boolean {
  if (!file || file.size <= 0) return false;
  if (bypassCompression) {
    return file.size <= BYPASS_DIRECT_UPLOAD_MAX_BYTES;
  }
  if (tier === 'alt' || !groqAvailable) return false;
  if (file.size > DIRECT_UPLOAD_MAX_BYTES) return false;
  const lowerName = (file.name || '').trim().toLowerCase();
  const lowerType = (file.type || '').trim().toLowerCase();
  if (/\.(mp3|m4a|ogg|flac)$/i.test(lowerName)) return true;
  if (
    lowerType === 'audio/mpeg' ||
    lowerType === 'audio/mp3' ||
    lowerType === 'audio/mp4' ||
    lowerType === 'audio/x-m4a' ||
    lowerType === 'audio/m4a' ||
    lowerType === 'audio/ogg' ||
    lowerType === 'audio/flac' ||
    lowerType === 'audio/x-flac'
  ) {
    return true;
  }
  return false;
}

/**
 * Computes the maximum chunk duration (in seconds) so that a 16-bit mono PCM WAV chunk
 * (including silence-snap window and 0.6s overlap margin) strictly stays <= `maxBytes` (23 MB).
 */
export function planLosslessWavChunkMaxSec(
  sampleRate: number,
  maxBytes = BYPASS_WAV_CHUNK_MAX_BYTES,
): number {
  const safeRate = Math.max(8000, sampleRate || TARGET_SAMPLE_RATE);
  const bytesPerSec = safeRate * 2; // 16-bit mono PCM = 2 bytes/sample
  const maxTotalSec = Math.floor((maxBytes - 44) / bytesPerSec);
  const safetyMarginSec = Math.ceil(BOUNDARY_SNAP_WINDOW_SEC + CHUNK_OVERLAP_SEC + 1);
  return Math.max(10, maxTotalSec - safetyMarginSec);
}

export async function fetchWhisperStatus(
  signal?: AbortSignal,
): Promise<WhisperStatusResponse> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/whisper/status`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`تعذّر التحقق من جاهزية خادم التحليل الصوتي (HTTP ${res.status})`);
  }
  return (await res.json()) as WhisperStatusResponse;
}

/**
 * Decodes any browser-supported audio/video file at its full native sample rate
 * (downmixed losslessly to mono Float32 PCM without lossy compression or 16kHz downsampling),
 * yielding periodically to keep the UI responsive on long files.
 */
export async function decodeMonoAtNativeSampleRate(
  file: File,
  onDecodeProgress?: (percent: number) => void,
): Promise<DecodedMonoAudio> {
  assertBrowserDecodableFileSize(file);
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('المتصفح لا يدعم Web Audio API لفك تشفير الصوت.');
  }

  onDecodeProgress?.(10);
  let arrayBuffer: ArrayBuffer | null = await file.arrayBuffer();
  await yieldToMain();
  onDecodeProgress?.(35);

  const decodeCtx = new AudioCtx();
  let decodedBuffer: AudioBuffer | null = null;

  try {
    decodedBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    arrayBuffer = null;
  } catch {
    await decodeCtx.close().catch(() => {});
    throw new Error(
      'تعذّر فك تشفير الملف الصوتي في المتصفح. جرّب صيغة MP3 أو WAV أو M4A أو OGG أو MP4.',
    );
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  onDecodeProgress?.(65);
  await yieldToMain();

  const sampleRate = decodedBuffer.sampleRate;
  const duration = decodedBuffer.duration;
  const length = decodedBuffer.length;
  const numChannels = decodedBuffer.numberOfChannels;
  const mono = new Float32Array(length);

  if (numChannels === 1) {
    mono.set(decodedBuffer.getChannelData(0));
  } else {
    const YIELD_STEP = 250_000;
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = decodedBuffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / numChannels;
        if (i > 0 && i % YIELD_STEP === 0) {
          await yieldToMain();
        }
      }
      onDecodeProgress?.(65 + Math.round(((ch + 1) / numChannels) * 30));
    }
  }
  decodedBuffer = null;
  onDecodeProgress?.(100);

  return {
    samples: mono,
    sampleRate,
    duration,
  };
}

/**
 * Decodes any browser-supported audio/video file and resamples to 16,000 Hz Mono,
 * reporting staged decode progress and yielding between heavy loops.
 */
export async function decodeAndResampleTo16kMono(
  file: File,
  onDecodeProgress?: (percent: number) => void,
): Promise<DecodedMonoAudio> {
  assertBrowserDecodableFileSize(file);
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('المتصفح لا يدعم Web Audio API لفك تشفير الصوت.');
  }

  onDecodeProgress?.(10);
  let arrayBuffer: ArrayBuffer | null = await file.arrayBuffer();
  await yieldToMain();
  onDecodeProgress?.(35);

  const decodeCtx = new AudioCtx();
  let decodedBuffer: AudioBuffer | null = null;

  try {
    decodedBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    arrayBuffer = null;
  } catch {
    await decodeCtx.close().catch(() => {});
    throw new Error(
      'تعذّر فك تشفير الملف الصوتي في المتصفح. جرّب صيغة MP3 أو WAV أو M4A أو OGG أو MP4.',
    );
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  onDecodeProgress?.(65);
  await yieldToMain();

  const duration = decodedBuffer.duration;
  const targetLength = Math.max(1, Math.ceil(duration * TARGET_SAMPLE_RATE));

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    // Fallback downmix if OfflineAudioContext unavailable
    const ch0 = decodedBuffer.getChannelData(0);
    const out = new Float32Array(targetLength);
    const ratio = decodedBuffer.sampleRate / TARGET_SAMPLE_RATE;
    for (let i = 0; i < targetLength; i++) {
      const srcIdx = Math.min(ch0.length - 1, Math.floor(i * ratio));
      out[i] = ch0[srcIdx];
      if (i > 0 && i % 250_000 === 0) {
        await yieldToMain();
      }
    }
    decodedBuffer = null;
    onDecodeProgress?.(100);
    return { samples: out, sampleRate: TARGET_SAMPLE_RATE, duration };
  }

  const offline = new OfflineCtx(1, targetLength, TARGET_SAMPLE_RATE);
  const src = offline.createBufferSource();
  src.buffer = decodedBuffer;
  src.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  const monoCopy = new Float32Array(rendered.getChannelData(0));
  decodedBuffer = null;
  onDecodeProgress?.(100);

  return {
    samples: monoCopy,
    sampleRate: TARGET_SAMPLE_RATE,
    duration,
  };
}

/**
 * Computes a 20ms RMS energy envelope from mono PCM samples.
 */
export function computeRmsEnvelope(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
): Float32Array {
  const frameSize = Math.max(1, Math.round(sampleRate * RMS_FRAME_SEC));
  const numFrames = Math.max(1, Math.ceil(samples.length / frameSize));
  const envelope = new Float32Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const start = f * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i];
      sumSq += v * v;
    }
    envelope[f] = Math.sqrt(sumSq / Math.max(1, end - start));
  }
  return envelope;
}

/**
 * Plans silence-snapped chunk slices within ±2.5s of each target boundary,
 * adding a 0.6s overlap for clean word stitching.
 */
export function planSilenceSnappedChunks(
  samples: Float32Array,
  sampleRate: number,
  maxChunkSec: number,
): ChunkSlicePlan[] {
  const totalSec = samples.length / sampleRate;
  if (totalSec <= maxChunkSec) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: totalSec,
        startSample: 0,
        endSample: samples.length,
      },
    ];
  }

  const rms = computeRmsEnvelope(samples, sampleRate);
  const plans: ChunkSlicePlan[] = [];
  let cursorSec = 0;
  let index = 0;

  while (cursorSec < totalSec - 0.05) {
    const rawEnd = Math.min(totalSec, cursorSec + maxChunkSec);
    let splitSec = rawEnd;

    if (rawEnd < totalSec - 1.0) {
      const winStart = Math.max(cursorSec + 4, rawEnd - BOUNDARY_SNAP_WINDOW_SEC);
      const winEnd = Math.min(totalSec - 0.5, rawEnd + BOUNDARY_SNAP_WINDOW_SEC);
      const frameStart = Math.max(0, Math.floor(winStart / RMS_FRAME_SEC));
      const frameEnd = Math.min(rms.length - 1, Math.ceil(winEnd / RMS_FRAME_SEC));

      let minRms = Number.POSITIVE_INFINITY;
      let bestFrame = frameEnd;
      for (let f = frameStart; f <= frameEnd; f++) {
        if (rms[f] < minRms) {
          minRms = rms[f];
          bestFrame = f;
        }
      }
      splitSec = Math.min(totalSec, (bestFrame + 0.5) * RMS_FRAME_SEC);
    }

    const sliceStart = Math.max(0, index === 0 ? 0 : cursorSec - CHUNK_OVERLAP_SEC);
    const sliceEnd = Math.min(totalSec, splitSec);
    const startSample = Math.floor(sliceStart * sampleRate);
    const endSample = Math.min(samples.length, Math.ceil(sliceEnd * sampleRate));

    plans.push({
      index,
      startSec: sliceStart,
      endSec: sliceEnd,
      startSample,
      endSample,
    });

    if (splitSec >= totalSec - 0.05) break;
    cursorSec = splitSec;
    index++;
  }

  return plans;
}

/**
 * Encodes a mono Float32Array slice into a valid 16-bit PCM WAV Blob in memory.
 */
export function encodeMonoPcmWavBlob(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
): Blob {
  const numSamples = samples.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate = SampleRate * 1 * 16/8
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Encodes a mono Float32Array slice into a crisp 128 kbps mono MP3 Blob in-browser
 * using `@breezystack/lamejs`. Preserves full vocal and musical clarity while shrinking
 * large WAV files ~8x for rapid upload.
 */
export function encodeMonoMp3Blob(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  kbps = MP3_BITRATE_KBPS,
): Blob {
  const numSamples = samples.length;
  const pcm16 = new Int16Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }

  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const mp3Parts: Uint8Array<ArrayBuffer>[] = [];

  for (let offset = 0; offset < numSamples; offset += MP3_FRAME_SAMPLES) {
    const frame = pcm16.subarray(offset, Math.min(numSamples, offset + MP3_FRAME_SAMPLES));
    const encoded = encoder.encodeBuffer(frame);
    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail));
  }

  if (mp3Parts.length === 0) {
    throw new Error('MP3 encoder produced empty output');
  }

  return new Blob(mp3Parts, { type: 'audio/mpeg' });
}

/**
 * Non-blocking async MP3 encoder: offloads encoding to a dedicated Web Worker
 * (`mp3Encoder.worker.ts`) first, falling back to yielded main-thread encoding
 * only if the worker is unavailable.
 */
async function encodeMonoMp3BlobAsync(
  samples: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  kbps = MP3_BITRATE_KBPS,
  signal?: AbortSignal,
): Promise<Blob> {
  try {
    return await encodeMonoMp3InWorker(samples, sampleRate, kbps, { signal });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
  }

  const numSamples = samples.length;
  const pcm16 = new Int16Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    if (i > 0 && i % 250_000 === 0) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await yieldToMain();
    }
  }

  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const mp3Parts: Uint8Array<ArrayBuffer>[] = [];
  let frameCount = 0;

  for (let offset = 0; offset < numSamples; offset += MP3_FRAME_SAMPLES) {
    const frame = pcm16.subarray(offset, Math.min(numSamples, offset + MP3_FRAME_SAMPLES));
    const encoded = encoder.encodeBuffer(frame);
    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }
    frameCount++;
    if (frameCount % 40 === 0) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      await yieldToMain();
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail));
  }

  if (mp3Parts.length === 0) {
    throw new Error('MP3 encoder produced empty output');
  }

  return new Blob(mp3Parts, { type: 'audio/mpeg' });
}

/**
 * Deduplicates words falling inside the 0.6s chunk overlap seam cleanly.
 */
export function stitchChunkWords(
  existingWords: WhisperWord[],
  chunkWords: WhisperWord[],
  chunkStartSec: number,
): WhisperWord[] {
  const shifted = chunkWords
    .map((w) => ({
      word: (w.word || '').trim(),
      start: Math.max(0, Math.round((chunkStartSec + (Number(w.start) || 0)) * 1000) / 1000),
      end: Math.max(0, Math.round((chunkStartSec + (Number(w.end) || 0)) * 1000) / 1000),
      probability: Number.isFinite(w.probability) ? w.probability : 0.85,
    }))
    .filter((w) => w.word.length > 0);

  if (existingWords.length === 0) return shifted;

  const merged = [...existingWords];
  for (const cand of shifted) {
    const last = merged[merged.length - 1];
    if (!last) {
      merged.push(cand);
      continue;
    }

    const candNorm = normalizeAnyWordForMatch(cand.word);
    const lastNorm = normalizeAnyWordForMatch(last.word);
    const timeDelta = Math.abs(cand.start - last.start);

    // Drop duplicate word in overlap window
    if (
      (cand.start < last.end - 0.08 && candNorm && candNorm === lastNorm) ||
      (timeDelta < 0.28 && candNorm && candNorm === lastNorm) ||
      cand.end <= last.start + 0.02
    ) {
      continue;
    }

    // Also skip if candidate overlaps deeply with any of the last 4 words with same normalized text
    const recentDup = merged.slice(-4).some((prev) => {
      const pNorm = normalizeAnyWordForMatch(prev.word);
      return pNorm && pNorm === candNorm && Math.abs(prev.start - cand.start) < 0.55;
    });
    if (recentDup) continue;

    merged.push(cand);
  }
  return merged;
}

function buildLyricsHintForChunk(
  lyricsText: string,
  chunkIndex: number,
  totalChunks: number,
): string {
  const clean = lyricsText.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (totalChunks <= 1) return clean.slice(0, 180);
  const approxPos = Math.floor((chunkIndex / totalChunks) * clean.length);
  const start = Math.max(0, approxPos - 20);
  return clean.slice(start, start + 180).trim();
}

async function uploadChunkToWhisper(
  chunkBlob: Blob,
  chunkFilename: string,
  chunkIndex: number,
  language: SubLanguage,
  prompt: string,
  provider: SubProviderPreference,
  tier: SubEngineTier,
  signal?: AbortSignal,
): Promise<WhisperTranscribeResponse> {
  const form = new FormData();
  form.append('file', chunkBlob, chunkFilename);
  form.append('language', language);
  form.append('provider', provider);
  form.append('tier', tier);
  if (prompt) {
    form.append('prompt', prompt.slice(0, 180));
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/whisper`, {
    method: 'POST',
    body: form,
    signal,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const rawText = (await res.text()).trim();
      if (rawText) {
        try {
          const errJson = JSON.parse(rawText) as { error?: string; detail?: string };
          if (errJson.error && errJson.detail && errJson.error !== errJson.detail) {
            detail = `${errJson.error} (${errJson.detail})`;
          } else {
            detail = errJson.detail || errJson.error || detail;
          }
        } catch {
          detail = rawText.slice(0, 240);
        }
      }
    } catch {
      /* ignore */
    }
    throw new Error(`فشل تحليل الصوت للجزء ${chunkIndex + 1}: ${detail}`);
  }

  return (await res.json()) as WhisperTranscribeResponse;
}

/**
 * Full client-side audio pipeline:
 * - When `bypassCompression === true`:
 *   - If `file.size <= 24 MB`, sends the raw original `File` (`file.name`, `file.type`) directly to `POST /studio/whisper` without any re-encoding.
 *   - If `file.size > 24 MB`, decodes at native sample clarity and slices into clean lossless 16-bit PCM WAV chunks (`<= 23 MB` each) with seamless timestamp stitching.
 * - When `bypassCompression === false` (default):
 *   - If the file is already .mp3, .m4a, .ogg, or .flac and <= 18 MB (in `fast`/`accurate` tiers), uploads the original file directly.
 *   - Otherwise decodes & resamples to 16kHz Mono and encodes crisp 128 kbps MP3 chunks.
 * - Immediately discards PCM arrays and temporary Blobs once transcription completes.
 */
export async function transcribeAudioFileInChunks(options: {
  file: File;
  language: SubLanguage;
  lyricsHint: string;
  tier?: SubEngineTier;
  bypassCompression?: boolean;
  providerPreference?: SubProviderPreference;
  statusHint?: WhisperStatusResponse | null;
  knownDuration?: number;
  onProgress?: (ev: TranscribeProgressEvent) => void;
  signal?: AbortSignal;
}): Promise<TranscribeAudioResult> {
  const {
    file,
    language,
    lyricsHint,
    tier = 'fast',
    bypassCompression = false,
    providerPreference = 'auto',
    statusHint,
    knownDuration = 0,
    onProgress,
    signal,
  } = options;

  let status = statusHint ?? null;
  if (!status) {
    try {
      status = await fetchWhisperStatus(signal);
    } catch {
      status = { ok: true, groqConfigured: true, workersAiAvailable: true, maxChunkMb: 19 };
    }
  }

  const effectiveProviderPref: SubProviderPreference =
    tier === 'alt' ? 'workers_ai' : providerPreference;

  const useWorkersAiSizing =
    tier === 'alt' ||
    effectiveProviderPref === 'workers_ai' ||
    (!status.groqConfigured && status.workersAiAvailable);

  // Path A: Bypass Audio Compression ON & file.size <= 24 MB -> Send raw original File directly
  if (
    bypassCompression &&
    canDirectUploadAudioFile(file, tier, status.groqConfigured, true)
  ) {
    onProgress?.({
      stage: 'decode',
      message:
        '1. إرسال الملف الأصلي بجودته وصيغته الكاملة مباشرة دون أي تحويل أو ضغط (<= 24 MB)...',
      percent: 18,
    });

    onProgress?.({
      stage: 'whisper',
      message: '2. جاري التحليل الصوتي للملف الأصلي واستخراج التوقيت الدقيق للكلمات...',
      chunkIndex: 1,
      totalChunks: 1,
      percent: 52,
    });

    const chunkPrompt = buildLyricsHintForChunk(lyricsHint, 0, 1);
    const res = await uploadChunkToWhisper(
      file,
      file.name || 'original_audio.wav',
      0,
      language,
      chunkPrompt,
      effectiveProviderPref,
      tier,
      signal,
    );

    const words = stitchChunkWords([], res.words || [], 0);
    const resolvedDuration =
      (typeof res.duration === 'number' && res.duration > 0 ? res.duration : 0) ||
      knownDuration ||
      (words.length > 0 ? words[words.length - 1].end : 0);

    onProgress?.({
      stage: 'done',
      message: 'اكتمل التحليل الصوتي للملف الأصلي بكامل جودته.',
      percent: 88,
    });

    return {
      words,
      duration: resolvedDuration,
      provider: res.provider || 'groq',
      chunksProcessed: 1,
    };
  }

  // Path B: Bypass Audio Compression ON & file.size > 24 MB -> Lossless 16-bit WAV chunks (<= 23 MB each)
  if (bypassCompression) {
    onProgress?.({
      stage: 'decode',
      message:
        '1. الملف يتجاوز 24 MB مع تفعيل الجودة الكاملة — جاري التقطيع إلى قطع WAV غير مضغوطة (16-bit Lossless <= 23 MB)...',
      percent: 12,
    });

    let decoded: DecodedMonoAudio | null = await decodeMonoAtNativeSampleRate(
      file,
      (decodePct) => {
        onProgress?.({
          stage: 'decode',
          message: `1. فك تشفير الصوت بجودته الأصلية (${decodePct}%)...`,
          percent: Math.min(20, 8 + Math.round((decodePct / 100) * 12)),
        });
      },
    );
    const duration = decoded.duration;
    const maxChunkSec = planLosslessWavChunkMaxSec(
      decoded.sampleRate,
      BYPASS_WAV_CHUNK_MAX_BYTES,
    );

    const plans = planSilenceSnappedChunks(decoded.samples, decoded.sampleRate, maxChunkSec);
    let stitchedWords: WhisperWord[] = [];
    let activeProvider: SubActiveProvider = useWorkersAiSizing ? 'workers_ai' : 'groq';

    try {
      for (let i = 0; i < plans.length; i++) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        await yieldToMain();
        const plan = plans[i];
        onProgress?.({
          stage: 'whisper',
          message: `2. جاري إرسال وتحليل الجزء ${i + 1} من ${plans.length} بجودة WAV الكاملة غير المضغوطة...`,
          chunkIndex: i + 1,
          totalChunks: plans.length,
          percent: Math.min(82, 22 + Math.round(((i + 0.5) / plans.length) * 60)),
        });

        let slice: Float32Array | null = decoded.samples.subarray(
          plan.startSample,
          plan.endSample,
        );
        let chunkBlob: Blob | null = encodeMonoPcmWavBlob(slice, decoded.sampleRate);
        const chunkFilename = `chunk_${i}.wav`;
        const chunkPrompt = buildLyricsHintForChunk(lyricsHint, i, plans.length);

        try {
          const res = await uploadChunkToWhisper(
            chunkBlob,
            chunkFilename,
            i,
            language,
            chunkPrompt,
            effectiveProviderPref,
            tier,
            signal,
          );
          activeProvider = res.provider || activeProvider;
          stitchedWords = stitchChunkWords(stitchedWords, res.words || [], plan.startSec);
        } finally {
          chunkBlob = null;
          slice = null;
        }
      }
    } finally {
      decoded = null;
    }

    onProgress?.({
      stage: 'done',
      message: 'اكتمل تحليل جميع القطع الصوتية بجودة WAV الأصلية غير المضغوطة.',
      percent: 88,
    });

    return {
      words: stitchedWords,
      duration,
      provider: activeProvider,
      chunksProcessed: plans.length,
    };
  }

  // Path C: Standard Fast Path — Direct high-quality upload for .mp3/.m4a/.ogg/.flac <= 18 MB
  if (!useWorkersAiSizing && canDirectUploadAudioFile(file, tier, status.groqConfigured, false)) {
    onProgress?.({
      stage: 'decode',
      message:
        '1. الملف بجودة أصلية مناسبة (<= 18MB) — يتم الإرسال المباشر دون إعادة ضغط للحفاظ على النقاء الكامل...',
      percent: 18,
    });

    onProgress?.({
      stage: 'whisper',
      message: '2. جاري التحليل الصوتي واستخراج التوقيت الدقيق للكلمات...',
      chunkIndex: 1,
      totalChunks: 1,
      percent: 52,
    });

    const chunkPrompt = buildLyricsHintForChunk(lyricsHint, 0, 1);
    const res = await uploadChunkToWhisper(
      file,
      file.name || 'direct_audio.mp3',
      0,
      language,
      chunkPrompt,
      effectiveProviderPref,
      tier,
      signal,
    );

    const words = stitchChunkWords([], res.words || [], 0);
    const resolvedDuration =
      (typeof res.duration === 'number' && res.duration > 0 ? res.duration : 0) ||
      knownDuration ||
      (words.length > 0 ? words[words.length - 1].end : 0);

    onProgress?.({
      stage: 'done',
      message: 'اكتمل التحليل الصوتي بجودة الملف الأصلية.',
      percent: 88,
    });

    return {
      words,
      duration: resolvedDuration,
      provider: res.provider || 'groq',
      chunksProcessed: 1,
    };
  }

  // Path D: Standard 16kHz Mono 128kbps MP3 chunked pipeline
  onProgress?.({
    stage: 'decode',
    message: '1. جاري فك تشفير الصوت وضغطه محلياً بجودة عالية (16kHz / 128kbps MP3)...',
    percent: 12,
  });

  let decoded: DecodedMonoAudio | null = await decodeAndResampleTo16kMono(file, (decodePct) => {
    onProgress?.({
      stage: 'decode',
      message: `1. جاري فك تشفير الصوت وتجهيزه محلياً (${decodePct}%)...`,
      percent: Math.min(20, 8 + Math.round((decodePct / 100) * 12)),
    });
  });
  const duration = decoded.duration;

  const maxChunkSec = useWorkersAiSizing ? WORKERS_AI_MAX_CHUNK_SEC : GROQ_MAX_CHUNK_SEC;

  const plans = planSilenceSnappedChunks(decoded.samples, decoded.sampleRate, maxChunkSec);
  let stitchedWords: WhisperWord[] = [];
  let activeProvider: SubActiveProvider = useWorkersAiSizing ? 'workers_ai' : 'groq';

  try {
    for (let i = 0; i < plans.length; i++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      await yieldToMain();
      const plan = plans[i];
      onProgress?.({
        stage: 'whisper',
        message:
          plans.length === 1
            ? '2. جاري ضغط MP3 (128kbps) وتحليل الصوت واستخراج توقيت الكلمات...'
            : `2. جاري تحليل الجزء ${i + 1} من ${plans.length} (128kbps MP3)...`,
        chunkIndex: i + 1,
        totalChunks: plans.length,
        percent: Math.min(82, 22 + Math.round(((i + 0.5) / plans.length) * 60)),
      });

      let slice: Float32Array | null = decoded.samples.subarray(plan.startSample, plan.endSample);
      let chunkBlob: Blob | null = null;
      let chunkFilename = `chunk_${i}.mp3`;
      try {
        chunkBlob = await encodeMonoMp3BlobAsync(slice, decoded.sampleRate, MP3_BITRATE_KBPS, signal);
      } catch (encErr) {
        if ((encErr as Error)?.name === 'AbortError') throw encErr;
        // Automatic fallback to 16-bit mono WAV if MP3 encoding fails in any environment
        chunkBlob = encodeMonoPcmWavBlob(slice, decoded.sampleRate);
        chunkFilename = `chunk_${i}.wav`;
      }
      const chunkPrompt = buildLyricsHintForChunk(lyricsHint, i, plans.length);

      try {
        const res = await uploadChunkToWhisper(
          chunkBlob,
          chunkFilename,
          i,
          language,
          chunkPrompt,
          effectiveProviderPref,
          tier,
          signal,
        );
        activeProvider = res.provider || activeProvider;
        stitchedWords = stitchChunkWords(stitchedWords, res.words || [], plan.startSec);
      } finally {
        // Explicitly release temporary chunk references immediately after each upload
        chunkBlob = null;
        slice = null;
      }
    }
  } finally {
    // Discard full resampled PCM buffer immediately
    decoded = null;
  }

  onProgress?.({
    stage: 'done',
    message: 'اكتمل تحليل الصوت وتم تحرير مصفوفات PCM المؤقتة.',
    percent: 88,
  });

  return {
    words: stitchedWords,
    duration,
    provider: activeProvider,
    chunksProcessed: plans.length,
  };
}
