/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hybrid Browser Audio Converter:
 * Fast-path Web Audio API + OfflineAudioContext + `@breezystack/lamejs` for instant MP3/WAV
 * without waiting for WASM download, with automatic Single-Thread FFmpeg.wasm fallback
 * for FLAC, OGG, M4A, OPUS, AIFF, or `-14 LUFS` loudness normalization.
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import { buildWavBlobFromPcm } from '../txtToAudio/ttsAudioUtils';
import type {
  AudioConversionOptions,
  AudioTargetFormat,
  ConverterStageUpdate,
} from './converter.types';
import {
  buildAudioFfmpegArgs,
  runFfmpegArgsOnFile,
  type FfmpegFallbackAttempt,
} from './ffmpegEngine';

const MP3_FRAME_SAMPLES = 1152;

function floatToInt16(channelData: Float32Array): Int16Array {
  const out = new Int16Array(channelData.length);
  for (let i = 0; i < channelData.length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const length = buffer.length;
  const interleaved = new Int16Array(length * channels);
  const ch0 = buffer.getChannelData(0);
  const ch1 = channels > 1 ? buffer.getChannelData(1) : ch0;

  for (let i = 0; i < length; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    interleaved[i * channels] = s0 < 0 ? Math.round(s0 * 0x8000) : Math.round(s0 * 0x7fff);
    if (channels === 2) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      interleaved[i * channels + 1] = s1 < 0 ? Math.round(s1 * 0x8000) : Math.round(s1 * 0x7fff);
    }
  }

  return buildWavBlobFromPcm(
    [new Uint8Array(interleaved.buffer, interleaved.byteOffset, interleaved.byteLength)],
    buffer.sampleRate,
    channels,
    16,
  );
}

function encodeAudioBufferToMp3Blob(buffer: AudioBuffer, kbps: number): Blob {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const encoder = new Mp3Encoder(channels, buffer.sampleRate, kbps);
  const parts: Uint8Array<ArrayBuffer>[] = [];

  if (channels === 1) {
    const mono = floatToInt16(buffer.getChannelData(0));
    for (let offset = 0; offset < mono.length; offset += MP3_FRAME_SAMPLES) {
      const slice = mono.subarray(offset, Math.min(mono.length, offset + MP3_FRAME_SAMPLES));
      const enc = encoder.encodeBuffer(slice);
      if (enc.length > 0) parts.push(new Uint8Array(enc));
    }
  } else {
    const left = floatToInt16(buffer.getChannelData(0));
    const right = floatToInt16(buffer.getChannelData(1));
    for (let offset = 0; offset < left.length; offset += MP3_FRAME_SAMPLES) {
      const end = Math.min(left.length, offset + MP3_FRAME_SAMPLES);
      const enc = encoder.encodeBuffer(left.subarray(offset, end), right.subarray(offset, end));
      if (enc.length > 0) parts.push(new Uint8Array(enc));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    parts.push(new Uint8Array(tail));
  }

  return new Blob(parts, { type: 'audio/mpeg' });
}

async function tryFastWebAudioConvert(
  file: File,
  options: AudioConversionOptions,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: AudioTargetFormat }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!AudioCtx || !OfflineCtx) {
    throw new Error('Web Audio API unavailable');
  }

  onProgress?.(20);
  const rawBuffer = await file.arrayBuffer();
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(rawBuffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }

  const startSecRaw = Number(options.trimStartSec);
  const endSecRaw = Number(options.trimEndSec);
  const startSec =
    options.trimStartSec.trim() !== '' && Number.isFinite(startSecRaw) && startSecRaw > 0
      ? Math.min(decoded.duration, startSecRaw)
      : 0;
  const endSec =
    options.trimEndSec.trim() !== '' && Number.isFinite(endSecRaw) && endSecRaw > startSec
      ? Math.min(decoded.duration, endSecRaw)
      : decoded.duration;
  const clipDuration = Math.max(0.1, endSec - startSec);
  const speed = Math.max(0.5, Math.min(2.0, Number(options.speed) || 1));
  const outputDuration = clipDuration / speed;
  const targetChannels = options.channels === 'mono' ? 1 : 2;
  const targetSampleRate = options.sampleRate || 44100;
  const totalFrames = Math.max(1, Math.ceil(outputDuration * targetSampleRate));

  const offline = new OfflineCtx(targetChannels, totalFrames, targetSampleRate);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = decoded;
  srcNode.playbackRate.value = speed;
  srcNode.connect(offline.destination);
  srcNode.start(0, startSec, clipDuration);

  onProgress?.(55);
  const rendered = await offline.startRendering();
  onProgress?.(82);

  if (options.target === 'wav') {
    const wavBlob = encodeAudioBufferToWavBlob(rendered);
    onProgress?.(100);
    return { blob: wavBlob, ext: 'wav' };
  }

  const mp3Blob = encodeAudioBufferToMp3Blob(rendered, options.bitrateKbps);
  onProgress?.(100);
  return { blob: mp3Blob, ext: 'mp3' };
}

export async function convertAudioFile(
  file: File,
  options: AudioConversionOptions,
  onProgress?: (pct: number) => void,
  onStageProgress?: (update: ConverterStageUpdate) => void,
): Promise<{ blob: Blob; ext: AudioTargetFormat; noticeMessage?: string }> {
  const canUseFastPath =
    (options.target === 'mp3' || options.target === 'wav') && !options.normalizeLoudness;

  if (canUseFastPath) {
    try {
      onStageProgress?.({ stage: 'reading', percent: 25 });
      const fastRes = await tryFastWebAudioConvert(file, options, (pct) => {
        onProgress?.(pct);
        onStageProgress?.({
          stage: pct >= 100 ? 'done' : pct <= 25 ? 'reading' : 'converting',
          percent: pct,
        });
      });
      return fastRes;
    } catch {
      // Fall through cleanly to FFmpeg.wasm if browser cannot decode container natively
    }
  }

  const { args, outputExt } = buildAudioFfmpegArgs(options);
  const fallbacks: FfmpegFallbackAttempt[] = [];
  if (options.target === 'opus' || options.target === 'ogg') {
    const aacFallback = buildAudioFfmpegArgs({ ...options, target: 'm4a' });
    const mp3Fallback = buildAudioFfmpegArgs({ ...options, target: 'mp3' });
    fallbacks.push(
      {
        args: aacFallback.args,
        outputExt: 'm4a',
        noticeMessage: `تعذر ترميز ${options.target.toUpperCase()} — تم التحويل تلقائياً إلى M4A (AAC).`,
      },
      {
        args: mp3Fallback.args,
        outputExt: 'mp3',
        noticeMessage: `تعذر ترميز ${options.target.toUpperCase()} — تم التحويل تلقائياً إلى MP3.`,
      },
    );
  }

  const result = await runFfmpegArgsOnFile(
    file,
    args,
    outputExt,
    onProgress,
    onStageProgress,
    fallbacks.length > 0 ? fallbacks : undefined,
  );
  return {
    blob: result.blob,
    ext: result.ext as AudioTargetFormat,
    noticeMessage: result.noticeMessage,
  };
}
