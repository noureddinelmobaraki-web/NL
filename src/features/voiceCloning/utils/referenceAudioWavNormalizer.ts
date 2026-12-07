const TARGET_SAMPLE_RATE = 24000;
const SILENCE_THRESHOLD = 0.008;
const MIN_DURATION_SEC = 3;
const MAX_DURATION_SEC = 15;
const TARGET_PEAK_LINEAR = 0.89; // ~ -1 dBFS

function fallbackToFile(input: File | Blob): File {
  if (input instanceof File) return input;
  return new File([input], 'reference_voice.wav', {
    type: input.type || 'audio/wav',
  });
}

function encodePcm16MonoWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numSamples = samples.length;
  const dataByteLength = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');

  // fmt sub-chunk
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM sub-chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, 1, true); // NumChannels = 1 (Mono)
  view.setUint32(24, sampleRate, true); // SampleRate
  view.setUint32(28, sampleRate * 2, true); // ByteRate = SampleRate * NumChannels * BitsPerSample/8
  view.setUint16(32, 2, true); // BlockAlign = NumChannels * BitsPerSample/8
  view.setUint16(34, 16, true); // BitsPerSample = 16

  // data sub-chunk
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    const int16 = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    view.setInt16(offset, Math.max(-32768, Math.min(32767, int16)), true);
    offset += 2;
  }

  return buffer;
}

/**
 * Decodes any browser-supported reference audio (WebM/Opus, OGG, MP3, M4A, WAV, etc.),
 * mixes down to Mono, resamples to 24kHz via OfflineAudioContext, trims leading/trailing
 * silence, clamps duration cleanly to 3s–15s, peak-normalizes to -1 dBFS (0.89),
 * and encodes a standard 16-bit PCM RIFF WAV File (`reference_clean.wav`).
 *
 * Falls back gracefully to the original File/Blob if decoding is unsupported.
 */
export async function normalizeReferenceAudioToWav(input: File | Blob): Promise<File> {
  if (!input || input.size < 64) {
    return fallbackToFile(input);
  }

  if (typeof window === 'undefined') {
    return fallbackToFile(input);
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!AudioCtx || !OfflineCtx) {
    return fallbackToFile(input);
  }

  let audioCtx: AudioContext | null = null;
  try {
    const rawBuffer = await input.arrayBuffer();
    if (!rawBuffer || rawBuffer.byteLength < 64) {
      return fallbackToFile(input);
    }

    audioCtx = new AudioCtx();
    // Copy arrayBuffer before decodeAudioData in case implementations detach it
    const decoded = await audioCtx.decodeAudioData(rawBuffer.slice(0));
    if (!decoded || decoded.length === 0 || decoded.duration <= 0) {
      return fallbackToFile(input);
    }

    // Step 1: Explicitly mix all channels into a clean mono AudioBuffer at decoded sampleRate
    const monoInputBuffer = audioCtx.createBuffer(1, decoded.length, decoded.sampleRate);
    const monoDest = monoInputBuffer.getChannelData(0);
    const channelCount = Math.max(1, decoded.numberOfChannels);
    for (let ch = 0; ch < channelCount; ch++) {
      const chData = decoded.getChannelData(ch);
      const weight = 1 / channelCount;
      for (let i = 0; i < decoded.length; i++) {
        monoDest[i] += chData[i] * weight;
      }
    }

    // Step 2: Resample to Mono 24kHz via OfflineAudioContext
    const targetLength = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offlineCtx = new OfflineCtx(1, targetLength, TARGET_SAMPLE_RATE);
    const srcNode = offlineCtx.createBufferSource();
    srcNode.buffer = monoInputBuffer;
    srcNode.connect(offlineCtx.destination);
    srcNode.start(0);

    const rendered = await offlineCtx.startRendering();
    const resampled = rendered.getChannelData(0);
    if (!resampled || resampled.length === 0) {
      return fallbackToFile(input);
    }

    // Step 3: Trim leading/trailing near-silence (abs(sample) < 0.008)
    let startIdx = 0;
    while (startIdx < resampled.length && Math.abs(resampled[startIdx]) < SILENCE_THRESHOLD) {
      startIdx++;
    }
    let endIdx = resampled.length - 1;
    while (endIdx > startIdx && Math.abs(resampled[endIdx]) < SILENCE_THRESHOLD) {
      endIdx--;
    }

    if (startIdx >= endIdx) {
      startIdx = 0;
      endIdx = resampled.length - 1;
    } else {
      // Keep a tiny 40ms edge margin so consonant attacks/decays are never clipped
      const edgePad = Math.round(TARGET_SAMPLE_RATE * 0.04);
      startIdx = Math.max(0, startIdx - edgePad);
      endIdx = Math.min(resampled.length - 1, endIdx + edgePad);
    }

    const minSamples = MIN_DURATION_SEC * TARGET_SAMPLE_RATE;
    const maxSamples = MAX_DURATION_SEC * TARGET_SAMPLE_RATE;

    // Expand back into original audio if trimming shortened a >=3s clip below 3s
    let trimmedLen = endIdx - startIdx + 1;
    if (trimmedLen < minSamples && resampled.length > trimmedLen) {
      const deficit = minSamples - trimmedLen;
      const expandBack = Math.min(startIdx, Math.floor(deficit / 2));
      startIdx -= expandBack;
      const remainingDeficit = minSamples - (endIdx - startIdx + 1);
      endIdx = Math.min(resampled.length - 1, endIdx + remainingDeficit);
      if (endIdx - startIdx + 1 < minSamples && startIdx > 0) {
        startIdx = Math.max(0, endIdx - minSamples + 1);
      }
      trimmedLen = endIdx - startIdx + 1;
    }

    // Clamp cleanly to 3s–15s
    const clampedSliceLen = Math.min(trimmedLen, maxSamples);
    const finalLen = Math.max(minSamples, clampedSliceLen);
    const processed = new Float32Array(finalLen);
    processed.set(resampled.subarray(startIdx, startIdx + clampedSliceLen), 0);

    // Step 4: Normalize peak amplitude to -1 dBFS (0.89)
    let peak = 0;
    for (let i = 0; i < clampedSliceLen; i++) {
      const a = Math.abs(processed[i]);
      if (a > peak) peak = a;
    }
    if (peak > 1e-5) {
      const gain = Math.min(TARGET_PEAK_LINEAR / peak, 20);
      for (let i = 0; i < clampedSliceLen; i++) {
        processed[i] = Math.max(-0.99, Math.min(0.99, processed[i] * gain));
      }
    }

    // Step 5: Encode standard 16-bit PCM RIFF WAV File
    const wavArrayBuffer = encodePcm16MonoWav(processed, TARGET_SAMPLE_RATE);
    return new File([wavArrayBuffer], 'reference_clean.wav', {
      type: 'audio/wav',
      lastModified: Date.now(),
    });
  } catch {
    return fallbackToFile(input);
  } finally {
    if (audioCtx && typeof audioCtx.close === 'function') {
      await audioCtx.close().catch(() => undefined);
    }
  }
}
