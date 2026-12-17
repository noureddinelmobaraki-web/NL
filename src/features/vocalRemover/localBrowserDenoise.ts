/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 100% Free Local Browser Speech Denoiser (Zero API Cost)
 * - Runs completely client-side via Web Audio OfflineAudioContext + adaptive noise-floor gate
 *   and spectral tilt / high-pass rumble removal + dynamics compressor.
 * - Exports uncompressed 16-bit PCM RIFF WAV directly in browser memory.
 */

export interface LocalDenoiseOptions {
  /** Noise reduction strength: 0.2 (gentle) .. 0.95 (strong), default 0.65 */
  strength?: number;
  /** High-pass cutoff frequency in Hz to remove AC hum / mic rumble, default 85 */
  highPassHz?: number;
  /** Optional presence boost (+2.5 dB around 3.2 kHz for vocal clarity) */
  vocalPresence?: boolean;
  onProgress?: (percent: number, message: string) => void;
  signal?: AbortSignal;
}

export interface LocalDenoiseResult {
  blob: Blob;
  fileName: string;
  durationSec: number;
  mimeType: 'audio/wav';
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
}

/**
 * Encodes a Web Audio AudioBuffer into a standard 16-bit PCM WAV Blob.
 */
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Applies adaptive noise-floor estimation and smooth frame-wise attenuation
 * to suppress stationary hiss, fan hum, and room floor noise without choppy gating.
 */
function applyAdaptiveNoiseGateInPlace(buffer: AudioBuffer, strength: number): void {
  const clampedStrength = Math.max(0.15, Math.min(0.95, strength));
  const frameSize = Math.max(256, Math.round(buffer.sampleRate * 0.02)); // 20ms frames
  const totalFrames = Math.ceil(buffer.length / frameSize);
  const channelCount = buffer.numberOfChannels;

  // 1. Measure RMS energy per 20ms frame across all channels
  const frameRms = new Float32Array(totalFrames);
  for (let f = 0; f < totalFrames; f += 1) {
    const start = f * frameSize;
    const end = Math.min(buffer.length, start + frameSize);
    let sumSq = 0;
    let count = 0;
    for (let ch = 0; ch < channelCount; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (let i = start; i < end; i += 1) {
        const v = data[i];
        sumSq += v * v;
        count += 1;
      }
    }
    frameRms[f] = count > 0 ? Math.sqrt(sumSq / count) : 0;
  }

  // 2. Estimate stationary noise floor as the 18th percentile RMS frame
  const sorted = Float32Array.from(frameRms).sort();
  const floorIdx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.18));
  const noiseFloor = Math.max(0.0015, sorted[floorIdx] || 0.002);
  const threshold = noiseFloor * (1.6 + clampedStrength * 1.4);
  const minGain = 1 - clampedStrength * 0.88; // never mute to digital zero; keeps natural room air

  // 3. Compute smooth attack/release gain envelope per frame
  const frameGain = new Float32Array(totalFrames);
  let prevGain = 1;
  for (let f = 0; f < totalFrames; f += 1) {
    const rms = frameRms[f];
    let targetGain = 1;
    if (rms < threshold) {
      const ratio = rms / Math.max(threshold, 1e-6);
      // Soft knee curve (Wiener-like)
      targetGain = minGain + (1 - minGain) * (ratio * ratio);
    }
    const alpha = targetGain > prevGain ? 0.55 : 0.18; // fast attack, smooth release
    prevGain = prevGain + alpha * (targetGain - prevGain);
    frameGain[f] = prevGain;
  }

  // 4. Interpolate sample-level gain across frame boundaries to prevent clicks
  for (let ch = 0; ch < channelCount; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let f = 0; f < totalFrames; f += 1) {
      const start = f * frameSize;
      const end = Math.min(buffer.length, start + frameSize);
      const gStart = f > 0 ? frameGain[f - 1] : frameGain[0];
      const gEnd = frameGain[f];
      const len = Math.max(1, end - start);
      for (let i = start; i < end; i += 1) {
        const t = (i - start) / len;
        data[i] *= gStart + (gEnd - gStart) * t;
      }
    }
  }
}

export async function runLocalBrowserDenoise(
  file: File,
  options: LocalDenoiseOptions = {},
): Promise<LocalDenoiseResult> {
  const {
    strength = 0.65,
    highPassHz = 85,
    vocalPresence = true,
    onProgress,
    signal,
  } = options;

  throwIfAborted(signal);
  onProgress?.(12, 'جارٍ فك ترميز الملف الصوتي محلياً داخل المتصفح...');

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('المتصفح الحالي لا يدعم Web Audio API.');
  }

  const arrayBuffer = await file.arrayBuffer();
  throwIfAborted(signal);

  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }

  throwIfAborted(signal);
  onProgress?.(40, 'جارٍ تطبيق مرشح إزالة الهمهمة والضوضاء الخلفية...');

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const offline = new OfflineCtx(
    Math.min(2, decoded.numberOfChannels),
    decoded.length,
    decoded.sampleRate,
  );

  const source = offline.createBufferSource();
  source.buffer = decoded;

  // Stage 1: High-pass rumble filter
  const highPass = offline.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = Math.max(40, Math.min(220, highPassHz));
  highPass.Q.value = 0.85;

  // Stage 2: Subtle low-pass hiss tame above 13.5 kHz
  const lowPass = offline.createBiquadFilter();
  lowPass.type = 'lowpass';
  lowPass.frequency.value = Math.max(8500, 15500 - strength * 4500);
  lowPass.Q.value = 0.7;

  // Stage 3: Vocal clarity presence shelf (optional)
  const presence = offline.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3200;
  presence.Q.value = 1.1;
  presence.gain.value = vocalPresence ? 2.4 : 0;

  // Stage 4: Gentle broadcast leveling compressor
  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -20;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  source.connect(highPass);
  highPass.connect(lowPass);
  lowPass.connect(presence);
  presence.connect(compressor);
  compressor.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  throwIfAborted(signal);

  onProgress?.(72, 'جارٍ تنعيم مستوى الضوضاء التكيفي وتصدير WAV 16-bit...');
  applyAdaptiveNoiseGateInPlace(rendered, strength);
  throwIfAborted(signal);

  const wavBlob = encodeAudioBufferToWav(rendered);
  const baseName = (file.name || 'audio').replace(/\.[^.]+$/, '');
  onProgress?.(100, 'تمت التنقية المحلية بنجاح (مجاناً بدون استهلاك رصيد).');

  return {
    blob: wavBlob,
    fileName: `${baseName}_clean_local.wav`,
    durationSec: rendered.duration,
    mimeType: 'audio/wav',
  };
}
