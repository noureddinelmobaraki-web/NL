/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Deterministic Client-Side Audio Decode, Offline Render & Multi-Format Export Engine:
 * - Decodes any browser-supported audio OR extracts audio tracks from MP4/WebM/MOV video files
 * - Runs full WSOLA time-stretch, pitch-shift, fade curves, noise gate, OfflineAudioContext FX rack,
 *   sample-rate conversion, mono/stereo downmix, and loudness normalization
 * - Encodes WAV (16-bit & 24-bit PCM), MP3 (128-320 kbps via @breezystack/lamejs),
 *   M4A/AAC (WebCodecs + mp4-muxer), and WebM/Opus
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  applyFadeCurvesToPcm,
  applySpeedToPcmRegion,
  clonePcm,
  normalizePcm,
  pitchShiftPcm,
  timeStretchPcm,
  trimPcmToRange,
  type PcmBufferData,
} from './audioDspStretch';
import {
  getTotalPitchSemitones,
  semitonesToRatio,
  type AudioEditParams,
  type AudioExportOptions,
  type AudioSelectionRange,
  type AudioSourceMeta,
} from './audioEdit.types';
import { buildStudioAudioGraph } from './audioGraphBuilder';

const MP3_FRAME_SAMPLES = 1152;

function getAudioContextCtor(): typeof AudioContext {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    throw new Error('المتصفح الحالي لا يدعم محرك Web Audio API.');
  }
  return Ctor;
}

function getOfflineAudioContextCtor(): typeof OfflineAudioContext {
  const Ctor =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!Ctor) {
    throw new Error('المتصفح الحالي لا يدعم OfflineAudioContext للتصدير.');
  }
  return Ctor;
}

export function audioBufferToPcm(buffer: AudioBuffer): PcmBufferData {
  const chCount = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const channels: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    channels.push(new Float32Array(buffer.getChannelData(c)));
  }
  return {
    sampleRate: buffer.sampleRate,
    channels,
  };
}

export function pcmToAudioBuffer(ctx: BaseAudioContext, pcm: PcmBufferData): AudioBuffer {
  const chCount = Math.max(1, pcm.channels.length);
  const length = Math.max(1, pcm.channels[0]?.length ?? 1);
  const buf = ctx.createBuffer(chCount, length, pcm.sampleRate);
  for (let c = 0; c < chCount; c++) {
    buf.getChannelData(c).set(pcm.channels[c]);
  }
  return buf;
}

export function isVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|mov|m4v|webm|mkv|avi|ogv)$/i.test(file.name);
}

/**
 * Decodes any audio file OR extracts the audio track from a dropped video file (MP4/WebM/MOV).
 */
export async function decodeAnyMediaToPcm(file: File): Promise<{
  pcm: PcmBufferData;
  meta: AudioSourceMeta;
}> {
  const AudioCtx = getAudioContextCtor();
  const arrayBuf = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const pcm = audioBufferToPcm(decoded);
    return {
      pcm,
      meta: {
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type || 'audio/unknown',
        isVideoSource: isVideoFile(file),
        originalSampleRate: decoded.sampleRate,
        originalChannels: decoded.numberOfChannels,
        originalDurationSec: decoded.duration,
      },
    };
  } catch (err) {
    const videoHint = isVideoFile(file)
      ? 'تأكد أن الفيديو يحتوي على مسار صوتي مدعوم (AAC / MP3 / Opus / PCM) أو استخدم خيار المعالجة السحابية.'
      : 'تعذّر فك ترميز هذا الملف الصوتي داخل المتصفح. جرّب صيغة MP3/WAV/M4A أو استخدم المعالجة السحابية.';
    throw new Error(
      `${videoHint}${err instanceof Error && err.message ? ` (${err.message})` : ''}`,
    );
  } finally {
    void ctx.close().catch(() => undefined);
  }
}

/**
 * Applies a smooth RMS noise gate directly on PCM samples before the FX rack.
 */
function applyNoiseGatePcm(
  pcm: PcmBufferData,
  thresholdDb: number,
): PcmBufferData {
  const out = clonePcm(pcm);
  const threshold = Math.pow(10, Math.max(-80, Math.min(-10, thresholdDb)) / 20);
  const attackCoeff = Math.exp(-1 / Math.max(1, pcm.sampleRate * 0.004));
  const releaseCoeff = Math.exp(-1 / Math.max(1, pcm.sampleRate * 0.08));
  const total = out.channels[0]?.length ?? 0;
  const chCount = out.channels.length;

  let env = 0;
  let gateGain = 0;

  for (let i = 0; i < total; i++) {
    let peak = 0;
    for (let c = 0; c < chCount; c++) {
      const a = Math.abs(out.channels[c][i]);
      if (a > peak) peak = a;
    }
    env = peak > env ? attackCoeff * env + (1 - attackCoeff) * peak : releaseCoeff * env + (1 - releaseCoeff) * peak;
    const target = env >= threshold ? 1.0 : 0.04;
    gateGain = target > gateGain
      ? attackCoeff * gateGain + (1 - attackCoeff) * target
      : releaseCoeff * gateGain + (1 - releaseCoeff) * target;
    for (let c = 0; c < chCount; c++) {
      out.channels[c][i] *= gateGain;
    }
  }
  return out;
}

/**
 * Downmixes stereo PCM to mono cleanly when mono export is selected.
 */
function downmixToMono(pcm: PcmBufferData): PcmBufferData {
  if (pcm.channels.length <= 1) return clonePcm(pcm);
  const len = pcm.channels[0].length;
  const mono = new Float32Array(len);
  const left = pcm.channels[0];
  const right = pcm.channels[1];
  for (let i = 0; i < len; i++) {
    mono[i] = 0.5 * (left[i] + right[i]);
  }
  return { sampleRate: pcm.sampleRate, channels: [mono] };
}

/**
 * Encodes PCM into standard RIFF/WAVE binary ArrayBuffer (16-bit or 24-bit signed little-endian).
 */
export function encodeWavBuffer(pcm: PcmBufferData, bitDepth: 16 | 24 = 16): ArrayBuffer {
  const numChannels = Math.min(2, Math.max(1, pcm.channels.length));
  const sampleRate = Math.max(8000, Math.round(pcm.sampleRate));
  const numSamples = pcm.channels[0]?.length ?? 0;
  const bytesPerSample = bitDepth === 24 ? 3 : 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM linear format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = Math.max(-1, Math.min(1, pcm.channels[c][i]));
        const intVal = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
        view.setInt16(offset, intVal, true);
        offset += 2;
      }
    }
  } else {
    for (let i = 0; i < numSamples; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = Math.max(-1, Math.min(1, pcm.channels[c][i]));
        const intVal = Math.max(-0x800000, Math.min(0x7fffff, Math.round(s * 0x7fffff)));
        view.setUint8(offset, intVal & 0xff);
        view.setUint8(offset + 1, (intVal >> 8) & 0xff);
        view.setUint8(offset + 2, (intVal >> 16) & 0xff);
        offset += 3;
      }
    }
  }

  return buffer;
}

function floatToInt16(channelData: Float32Array): Int16Array {
  const out = new Int16Array(channelData.length);
  for (let i = 0; i < channelData.length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/**
 * Encodes PCM to MP3 using `@breezystack/lamejs` with periodic event-loop yields for smooth UI progress.
 */
export async function encodeMp3Blob(
  pcm: PcmBufferData,
  kbps: 128 | 192 | 256 | 320 = 320,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const channels = Math.min(2, Math.max(1, pcm.channels.length));
  const encoder = new Mp3Encoder(channels, pcm.sampleRate, kbps);
  const parts: Uint8Array<ArrayBuffer>[] = [];

  const left = floatToInt16(pcm.channels[0]);
  const right = channels > 1 ? floatToInt16(pcm.channels[1]) : null;
  const total = left.length;
  let chunkCounter = 0;

  for (let offset = 0; offset < total; offset += MP3_FRAME_SAMPLES) {
    if (signal?.aborted) {
      throw new DOMException('تم إلغاء التصدير.', 'AbortError');
    }
    const end = Math.min(total, offset + MP3_FRAME_SAMPLES);
    const enc =
      channels === 1 || !right
        ? encoder.encodeBuffer(left.subarray(offset, end))
        : encoder.encodeBuffer(left.subarray(offset, end), right.subarray(offset, end));
    if (enc.length > 0) {
      parts.push(new Uint8Array(enc));
    }
    chunkCounter++;
    if (chunkCounter % 64 === 0) {
      onProgress?.(Math.min(99, Math.round((offset / Math.max(1, total)) * 100)));
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    parts.push(new Uint8Array(tail));
  }
  onProgress?.(100);
  return new Blob(parts, { type: 'audio/mpeg' });
}

/**
 * Encodes PCM to M4A (AAC-LC in MP4 container) via WebCodecs `AudioEncoder` + `mp4-muxer`.
 */
export async function encodeM4aBlob(
  pcm: PcmBufferData,
  kbps = 256,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    throw new Error('المتصفح الحالي لا يدعم ترميز M4A/AAC عبر WebCodecs. استخدم MP3 أو WAV.');
  }

  const numChannels = Math.min(2, Math.max(1, pcm.channels.length));
  const sampleRate = pcm.sampleRate;
  const config: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    numberOfChannels: numChannels,
    sampleRate,
    bitrate: kbps * 1000,
  };
  const support = await AudioEncoder.isConfigSupported(config);
  if (!support.supported) {
    throw new Error('ترميز AAC غير مدعوم في هذا المتصفح. جرّب MP3 (320 kbps) أو WAV.');
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    audio: {
      codec: 'aac',
      numberOfChannels: numChannels,
      sampleRate,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });
  encoder.configure(config);

  const totalFrames = pcm.channels[0].length;
  const blockSize = 4096;

  for (let offset = 0; offset < totalFrames; offset += blockSize) {
    if (signal?.aborted) {
      encoder.close();
      throw new DOMException('تم إلغاء التصدير.', 'AbortError');
    }
    if (encodeError) throw encodeError;
    const frames = Math.min(blockSize, totalFrames - offset);
    const planar = new Float32Array(frames * numChannels);
    for (let c = 0; c < numChannels; c++) {
      planar.set(pcm.channels[c].subarray(offset, offset + frames), c * frames);
    }
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels: numChannels,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();

    if ((offset / blockSize) % 32 === 0) {
      onProgress?.(Math.min(96, Math.round((offset / Math.max(1, totalFrames)) * 100)));
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw encodeError;
  muxer.finalize();
  onProgress?.(100);
  return new Blob([target.buffer], { type: 'audio/mp4' });
}

/**
 * Encodes PCM to WebM/Opus via MediaRecorder offline realtime capture (with fast fallback).
 */
export async function encodeWebmOpusBlob(
  pcm: PcmBufferData,
  kbps = 192,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const mime =
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : null;

  if (!mime) {
    throw new Error('المتصفح الحالي لا يدعم تصدير WebM/Opus. اختر MP3 أو WAV.');
  }

  const AudioCtx = getAudioContextCtor();
  const ctx = new AudioCtx({ sampleRate: pcm.sampleRate });
  const dest = ctx.createMediaStreamDestination();
  const buf = pcmToAudioBuffer(ctx, pcm);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(dest);

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(dest.stream, {
    mimeType: mime,
    audioBitsPerSecond: kbps * 1000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const totalSec = buf.duration;
  const startedAt = performance.now();

  return await new Promise<Blob>((resolve, reject) => {
    const progressTimer = window.setInterval(() => {
      const elapsed = (performance.now() - startedAt) / 1000;
      onProgress?.(Math.min(98, Math.round((elapsed / Math.max(0.1, totalSec)) * 100)));
    }, 180);

    const cleanup = () => {
      window.clearInterval(progressTimer);
      try {
        src.stop();
      } catch {
        // ignore
      }
      void ctx.close().catch(() => undefined);
    };

    const onAbort = () => {
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new DOMException('تم إلغاء التصدير.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      cleanup();
      reject(new Error('تعذّر ترميز WebM/Opus.'));
    };

    recorder.onstop = () => {
      cleanup();
      onProgress?.(100);
      resolve(new Blob(chunks, { type: 'audio/webm' }));
    };

    src.onended = () => {
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 120);
    };

    recorder.start(250);
    src.start(0);
  });
}

export interface OfflineRenderResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  durationSec: number;
  sizeMb: number;
  actualFormat: string;
}

/**
 * Runs the complete deterministic Studio DSP & Export pipeline offline.
 */
export async function renderEditedAudioOffline(args: {
  sourcePcm: PcmBufferData;
  params: AudioEditParams;
  selection: AudioSelectionRange | null;
  exportOptions: AudioExportOptions;
  onProgress?: (pct: number, stage: string) => void;
  signal?: AbortSignal;
}): Promise<OfflineRenderResult> {
  const { sourcePcm, params, selection, exportOptions, onProgress, signal } = args;
  const checkAbort = () => {
    if (signal?.aborted) {
      throw new DOMException('تم إلغاء التصدير.', 'AbortError');
    }
  };

  onProgress?.(6, 'تجهيز نطاق الصوت...');
  checkAbort();

  // 1. Range slicing (full track vs selection)
  let working: PcmBufferData;
  const hasValidSelection =
    selection !== null && selection.endSec - selection.startSec > 0.05;
  if (exportOptions.range === 'selection' && hasValidSelection && selection) {
    working = trimPcmToRange(
      sourcePcm,
      selection.startSec,
      selection.endSec,
      params.trim.snapToZeroCrossing,
    );
  } else {
    working = clonePcm(sourcePcm);
  }

  // 2. Noise Gate (if enabled)
  if (params.fx.noiseGateEnabled) {
    onProgress?.(14, 'تطبيق بوابة الضوضاء (Noise Gate)...');
    working = applyNoiseGatePcm(working, params.fx.noiseGateThresholdDb);
    checkAbort();
  }

  // 3. Speed / Time-Stretch
  if (Math.abs(params.speed.rate - 1) > 0.004) {
    onProgress?.(24, 'معالجة السرعة والتمديد الزمني (WSOLA)...');
    await new Promise((r) => window.setTimeout(r, 0));
    if (
      params.speed.applyToSelectionOnly &&
      exportOptions.range === 'full' &&
      hasValidSelection &&
      selection
    ) {
      working = applySpeedToPcmRegion(
        working,
        selection,
        params.speed.rate,
        params.speed.preservePitch,
      );
    } else {
      working = timeStretchPcm(working, params.speed.rate, params.speed.preservePitch);
    }
    checkAbort();
  }

  // 4. Pitch Shift (Semitones + Octave + Fine Cents)
  const totalSemitones = getTotalPitchSemitones(params.pitch);
  if (Math.abs(totalSemitones) > 0.01) {
    onProgress?.(38, 'معالجة طبقة الصوت والنوطات (Pitch Shift)...');
    await new Promise((r) => window.setTimeout(r, 0));
    working = pitchShiftPcm(working, semitonesToRatio(totalSemitones));
    checkAbort();
  }

  // 5. Fade In / Fade Out Curves
  if (params.trim.fadeInSec > 0.001 || params.trim.fadeOutSec > 0.001) {
    onProgress?.(46, 'تطبيق منحنيات الدخول والخروج (Fades)...');
    working = applyFadeCurvesToPcm(
      working,
      params.trim.fadeInSec,
      params.trim.fadeOutSec,
      params.trim.fadeCurve,
    );
  }

  // 6. OfflineAudioContext full FX Rack render + Target Sample Rate resampling
  onProgress?.(54, 'رندرة سلسلة التأثيرات الاحترافية (FX Rack)...');
  checkAbort();

  const targetSr = exportOptions.sampleRate;
  const tailSec =
    (params.fx.reverbEnabled ? Math.min(4.0, params.fx.reverbDecaySec * 0.65) : 0) +
    (params.fx.delayEnabled ? Math.min(2.0, (params.fx.delayTimeMs / 1000) * 2.5) : 0);
  const inputDurationSec = working.channels[0].length / working.sampleRate;
  const totalOutSamples = Math.max(
    1,
    Math.ceil((inputDurationSec + tailSec) * targetSr),
  );
  const renderChannels = working.channels.length >= 2 || params.fx.reverbEnabled || params.fx.delayEnabled || params.fx.spatial8dEnabled || params.fx.chorusEnabled ? 2 : 1;

  const OfflineCtx = getOfflineAudioContextCtor();
  const offlineCtx = new OfflineCtx(renderChannels, totalOutSamples, targetSr);
  const srcBuffer = pcmToAudioBuffer(offlineCtx, working);
  const srcNode = offlineCtx.createBufferSource();
  srcNode.buffer = srcBuffer;

  const graph = buildStudioAudioGraph(offlineCtx, params, false);
  srcNode.connect(graph.input);
  graph.output.connect(offlineCtx.destination);
  srcNode.start(0);

  const renderedAudioBuf = await offlineCtx.startRendering();
  graph.dispose();
  checkAbort();

  let finalPcm = audioBufferToPcm(renderedAudioBuf);

  // 7. Mono downmix if requested
  if (exportOptions.channels === 'mono') {
    finalPcm = downmixToMono(finalPcm);
  }

  // 8. Loudness / Peak Normalization
  const normMode =
    params.fx.normalizeTarget !== 'none'
      ? params.fx.normalizeTarget
      : exportOptions.normalize
        ? 'peak'
        : 'none';
  if (normMode !== 'none') {
    onProgress?.(72, normMode === 'lufs' ? 'توحيد مستوى الصوت (-14 LUFS)...' : 'توحيد القمم (-1 dBFS)...');
    finalPcm = normalizePcm(finalPcm, normMode);
    checkAbort();
  }

  // 9. Encode final container
  const safeBase =
    (exportOptions.filename || 'NL_Audio_Master')
      .replace(/[\\/:*?"<>|]+/g, '_')
      .trim() || 'NL_Audio_Master';

  let blob: Blob;
  let ext: string;
  let actualFormat = exportOptions.format;

  onProgress?.(80, 'ترميز الملف الصوتي النهائي...');
  if (exportOptions.format === 'wav16' || exportOptions.format === 'wav24') {
    const bits = exportOptions.format === 'wav24' ? 24 : 16;
    const wavBuf = encodeWavBuffer(finalPcm, bits);
    blob = new Blob([wavBuf], { type: 'audio/wav' });
    ext = 'wav';
  } else if (exportOptions.format === 'm4a') {
    blob = await encodeM4aBlob(
      finalPcm,
      Math.min(320, exportOptions.mp3BitrateKbps),
      (p) => onProgress?.(80 + Math.round(p * 0.19), 'ترميز M4A / AAC...'),
      signal,
    );
    ext = 'm4a';
  } else if (exportOptions.format === 'webm') {
    blob = await encodeWebmOpusBlob(
      finalPcm,
      192,
      (p) => onProgress?.(80 + Math.round(p * 0.19), 'ترميز WebM / Opus...'),
      signal,
    );
    ext = 'webm';
  } else {
    // Default MP3 (also fallback if 'flac' was picked locally without cloud)
    actualFormat = 'mp3';
    blob = await encodeMp3Blob(
      finalPcm,
      exportOptions.mp3BitrateKbps,
      (p) => onProgress?.(80 + Math.round(p * 0.19), `ترميز MP3 (${exportOptions.mp3BitrateKbps} kbps)...`),
      signal,
    );
    ext = 'mp3';
  }

  onProgress?.(100, 'اكتمل التصدير بنجاح!');
  const durationSec = finalPcm.channels[0].length / finalPcm.sampleRate;
  return {
    blob,
    filename: `${safeBase}.${ext}`,
    mimeType: blob.type || 'audio/mpeg',
    durationSec,
    sizeMb: Number((blob.size / (1024 * 1024)).toFixed(2)),
    actualFormat,
  };
}
