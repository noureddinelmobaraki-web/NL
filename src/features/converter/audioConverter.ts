/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hybrid Browser Audio Converter:
 * Fast-path Web Audio API + OfflineAudioContext + `@breezystack/lamejs` strictly for
 * lightweight (<= 20 MB), 1x-speed MP3/WAV conversions without DSP filters,
 * routing all large files, pitch-preserving speed (`atempo`), gain, fade, loudness
 * normalization (`-14 LUFS`), metadata stripping, and advanced codecs through
 * FFmpeg.wasm with full WORKERFS streaming & telemetry.
 */

import { Mp3Encoder } from '@breezystack/lamejs';
import { buildWavBlobFromPcm } from '../txtToAudio/ttsAudioUtils';
import {
  type AudioConversionOptions,
  type AudioTargetFormat,
  type ConverterStageUpdate,
  parseTimecodeToSec,
} from './converter.types';
import { convertAudioViaFfmpeg, getOutputExtForAudioTarget } from './ffmpegEngine';

const MP3_FRAME_SAMPLES = 1152;
const WEB_AUDIO_FAST_PATH_MAX_BYTES = 20 * 1024 * 1024;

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

export function canUseWebAudioFastPath(file: File, options: AudioConversionOptions): boolean {
  if (file.size > WEB_AUDIO_FAST_PATH_MAX_BYTES) return false;
  if (options.target !== 'mp3' && options.target !== 'wav') return false;
  if (Math.abs((options.speed ?? 1) - 1) >= 0.01) return false;
  if (options.normalizeLoudness) return false;
  if (typeof options.volumeDb === 'number' && Math.abs(options.volumeDb) >= 0.5) return false;
  if (typeof options.fadeInSec === 'number' && options.fadeInSec > 0) return false;
  if (typeof options.fadeOutSec === 'number' && options.fadeOutSec > 0) return false;
  if (options.stripMetadata) return false;
  return true;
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

  const parsedStart = parseTimecodeToSec(options.trimStartSec);
  const parsedEnd = parseTimecodeToSec(options.trimEndSec);
  const startSec =
    parsedStart !== null && parsedStart > 0 ? Math.min(decoded.duration, parsedStart) : 0;
  const endSec =
    parsedEnd !== null && parsedEnd > startSec
      ? Math.min(decoded.duration, parsedEnd)
      : decoded.duration;
  const clipDuration = Math.max(0.1, endSec - startSec);
  const targetChannels =
    options.channels === 'mono'
      ? 1
      : options.channels === 'stereo'
        ? 2
        : Math.min(2, Math.max(1, decoded.numberOfChannels));
  const targetSampleRate =
    options.sampleRate === 'original' ? decoded.sampleRate || 44100 : options.sampleRate || 44100;
  const totalFrames = Math.max(1, Math.ceil(clipDuration * targetSampleRate));

  const offline = new OfflineCtx(targetChannels, totalFrames, targetSampleRate);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = decoded;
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
  knownDurationSec?: number,
): Promise<{ blob: Blob; ext: string; noticeMessage?: string }> {
  if (canUseWebAudioFastPath(file, options)) {
    const startedAt = Date.now();
    try {
      onStageProgress?.({
        stage: 'reading',
        percent: 20,
        detail: 'معالجة صوتية فورية عبر محرك المتصفح السريع...',
        telemetry: {
          percent: 20,
          elapsedSec: 0,
          etaSec: 2,
          processedSec: null,
          totalDurationSec: knownDurationSec ?? null,
          speedX: null,
          fps: null,
          engineMode: 'webaudio',
        },
      });
      const fastRes = await tryFastWebAudioConvert(file, options, (pct) => {
        onProgress?.(pct);
        onStageProgress?.({
          stage: pct >= 100 ? 'done' : pct <= 25 ? 'reading' : 'converting',
          percent: pct,
          detail: pct >= 100 ? 'اكتمل التحويل الفوري' : 'جاري ترميز الصوت...',
          telemetry: {
            percent: pct,
            elapsedSec: (Date.now() - startedAt) / 1000,
            etaSec: pct >= 100 ? 0 : 1,
            processedSec: null,
            totalDurationSec: knownDurationSec ?? null,
            speedX: null,
            fps: null,
            engineMode: 'webaudio',
          },
        });
      });
      return fastRes;
    } catch {
      // Fall through cleanly to FFmpeg.wasm if browser cannot decode container natively
    }
  }

  const result = await convertAudioViaFfmpeg(
    file,
    options,
    (update) => {
      onProgress?.(update.percent);
      onStageProgress?.(update);
    },
    knownDurationSec,
  );
  const resolvedExt = result.filename.split('.').pop()?.toLowerCase() || getOutputExtForAudioTarget(options.target);
  return {
    blob: result.blob,
    ext: resolvedExt,
    noticeMessage: result.notice,
  };
}
