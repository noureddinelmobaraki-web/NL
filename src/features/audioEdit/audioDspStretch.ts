/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure TypeScript Studio DSP Primitives:
 * - Zero-crossing snapping & anti-click crossfading
 * - WSOLA (Waveform Similarity Overlap-Add) pitch-preserving time-stretching
 * - Cubic Hermite resampling & pitch-shifting (varispeed & pitch-preserving)
 * - Silence detection & automatic dead-air removal
 * - Non-destructive PCM buffer transforms (trim, cut, silence, reverse, duplicate, insert silence)
 * - Peak (-1 dBFS) & approximate integrated LUFS (-14 LUFS) normalization
 * - Fundamental pitch / musical note detector
 */

import type { FadeCurveType } from './audioEdit.types';

export interface PcmBufferData {
  sampleRate: number;
  channels: Float32Array[];
}

export interface TimeRegion {
  startSec: number;
  endSec: number;
}

/**
 * Finds the nearest sample index where the waveform crosses zero,
 * preventing audible clicks/pops at trim, cut, and split boundaries.
 */
export function findNearestZeroCrossing(
  samples: Float32Array,
  targetIdx: number,
  maxRadius = 256,
): number {
  const len = samples.length;
  if (len < 2) return Math.max(0, Math.min(len - 1, Math.round(targetIdx)));
  const clamped = Math.max(1, Math.min(len - 1, Math.round(targetIdx)));
  if (samples[clamped] === 0) return clamped;

  for (let offset = 0; offset <= maxRadius; offset++) {
    const right = clamped + offset;
    if (right < len && ((samples[right - 1] <= 0 && samples[right] >= 0) || (samples[right - 1] >= 0 && samples[right] <= 0))) {
      return right;
    }
    const left = clamped - offset;
    if (left > 0 && ((samples[left - 1] <= 0 && samples[left] >= 0) || (samples[left - 1] >= 0 && samples[left] <= 0))) {
      return left;
    }
  }
  return clamped;
}

/**
 * Pure TypeScript WSOLA (Waveform Similarity Overlap-Add) time-stretching.
 * speedRate: 0.25..4.0 (>1 = faster/shorter, <1 = slower/longer).
 * Preserves original pitch with smooth Hann windowing and normalized cross-correlation alignment.
 */
export function wsolaTimeStretchChannel(
  input: Float32Array,
  sampleRate: number,
  speedRate: number,
): Float32Array {
  const clampedRate = Math.max(0.25, Math.min(4.0, Number.isFinite(speedRate) ? speedRate : 1));
  if (Math.abs(clampedRate - 1) < 0.002 || input.length < 512) {
    return new Float32Array(input);
  }

  const winSize = Math.max(512, Math.min(4096, Math.round(sampleRate * 0.04))); // ~40ms window
  const synHop = Math.floor(winSize / 2); // 50% Hann overlap -> constant unity sum
  const searchRadius = Math.floor(sampleRate * 0.012); // ±12ms similarity search
  const outLength = Math.max(1, Math.round(input.length / clampedRate));

  const out = new Float32Array(outLength);
  const weightSum = new Float32Array(outLength);
  const hann = new Float32Array(winSize);
  const denom = Math.max(1, winSize - 1);
  for (let i = 0; i < winSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }

  let outPos = 0;
  let prevAnalysisPos = 0;

  while (outPos < outLength) {
    const nominalAnalysisPos = Math.round(outPos * clampedRate);
    let bestPos = Math.max(0, Math.min(input.length - 1, nominalAnalysisPos));

    // Waveform similarity search against natural continuation of previous grain
    const naturalPos = prevAnalysisPos + synHop;
    if (
      outPos > 0 &&
      naturalPos + synHop < input.length &&
      nominalAnalysisPos > searchRadius &&
      nominalAnalysisPos + winSize + searchRadius < input.length
    ) {
      let bestScore = -Infinity;
      const compareLen = Math.min(synHop, 256);
      const step = Math.max(1, Math.floor(searchRadius / 32));
      for (let delta = -searchRadius; delta <= searchRadius; delta += step) {
        const cand = nominalAnalysisPos + delta;
        if (cand < 0 || cand + compareLen >= input.length) continue;
        let dot = 0;
        let normA = 1e-9;
        let normB = 1e-9;
        for (let k = 0; k < compareLen; k += 2) {
          const a = input[naturalPos + k];
          const b = input[cand + k];
          dot += a * b;
          normA += a * a;
          normB += b * b;
        }
        const score = dot / Math.sqrt(normA * normB);
        if (score > bestScore) {
          bestScore = score;
          bestPos = cand;
        }
      }
    }

    const grainLen = Math.min(winSize, input.length - bestPos, outLength - outPos);
    for (let i = 0; i < grainLen; i++) {
      const w = hann[i];
      out[outPos + i] += input[bestPos + i] * w;
      weightSum[outPos + i] += w;
    }

    prevAnalysisPos = bestPos;
    outPos += synHop;
  }

  for (let i = 0; i < outLength; i++) {
    if (weightSum[i] > 1e-4) {
      out[i] /= weightSum[i];
    }
  }
  return out;
}

/**
 * High-quality 4-point Cubic Hermite resampler.
 * ratio > 1 produces shorter/higher-pitched audio; ratio < 1 produces longer/lower-pitched audio.
 */
export function resampleChannelCubic(input: Float32Array, ratio: number): Float32Array {
  const safeRatio = Math.max(0.125, Math.min(8.0, Number.isFinite(ratio) ? ratio : 1));
  if (Math.abs(safeRatio - 1) < 0.0005 || input.length < 4) {
    return new Float32Array(input);
  }
  const outLen = Math.max(1, Math.round(input.length / safeRatio));
  const out = new Float32Array(outLen);
  const lastIdx = input.length - 1;

  for (let i = 0; i < outLen; i++) {
    const srcPos = i * safeRatio;
    const i1 = Math.floor(srcPos);
    const t = srcPos - i1;
    const i0 = Math.max(0, i1 - 1);
    const i2 = Math.min(lastIdx, i1 + 1);
    const i3 = Math.min(lastIdx, i1 + 2);
    const y0 = input[i0];
    const y1 = input[Math.min(lastIdx, i1)];
    const y2 = input[i2];
    const y3 = input[i3];

    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    out[i] = ((c3 * t + c2) * t + c1) * t + c0;
  }
  return out;
}

/**
 * Multi-channel time-stretch:
 * - preservePitch = true: WSOLA keeps pitch constant while changing duration by 1 / speedRate.
 * - preservePitch = false: Varispeed cubic resampling changes both speed and pitch together.
 */
export function timeStretchPcm(
  pcm: PcmBufferData,
  speedRate: number,
  preservePitch: boolean,
): PcmBufferData {
  const safeRate = Math.max(0.25, Math.min(4.0, speedRate));
  if (Math.abs(safeRate - 1) < 0.002) {
    return clonePcm(pcm);
  }
  const channels = pcm.channels.map((ch) =>
    preservePitch
      ? wsolaTimeStretchChannel(ch, pcm.sampleRate, safeRate)
      : resampleChannelCubic(ch, safeRate),
  );
  return { sampleRate: pcm.sampleRate, channels };
}

/**
 * Pitch-shifts audio by `pitchRatio` (2^(semitones/12)) while preserving original duration!
 * Combines WSOLA time-stretch (by 1 / pitchRatio) followed by cubic resampling (by pitchRatio).
 */
export function pitchShiftPcm(pcm: PcmBufferData, pitchRatio: number): PcmBufferData {
  const safeRatio = Math.max(0.25, Math.min(4.0, pitchRatio));
  if (Math.abs(safeRatio - 1) < 0.001) {
    return clonePcm(pcm);
  }
  const channels = pcm.channels.map((ch) => {
    // First stretch duration by safeRatio (so WSOLA rate = 1 / safeRatio), then resample at safeRatio
    const stretched = wsolaTimeStretchChannel(ch, pcm.sampleRate, 1 / safeRatio);
    const shifted = resampleChannelCubic(stretched, safeRatio);
    // Match original length closely
    if (shifted.length === ch.length) return shifted;
    const exact = new Float32Array(ch.length);
    exact.set(shifted.subarray(0, Math.min(shifted.length, ch.length)));
    return exact;
  });
  return { sampleRate: pcm.sampleRate, channels };
}

export function clonePcm(pcm: PcmBufferData): PcmBufferData {
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => new Float32Array(ch)),
  };
}

export function getPcmDurationSec(pcm: PcmBufferData | null): number {
  if (!pcm || pcm.channels.length === 0 || pcm.sampleRate <= 0) return 0;
  return pcm.channels[0].length / pcm.sampleRate;
}

/**
 * Trims PCM strictly to [startSec, endSec], with optional zero-crossing snap.
 */
export function trimPcmToRange(
  pcm: PcmBufferData,
  startSec: number,
  endSec: number,
  snapZeroCrossing = true,
): PcmBufferData {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  if (totalSamples === 0) return clonePcm(pcm);
  let sIdx = Math.max(0, Math.min(totalSamples - 1, Math.round(startSec * pcm.sampleRate)));
  let eIdx = Math.max(sIdx + 1, Math.min(totalSamples, Math.round(endSec * pcm.sampleRate)));
  if (snapZeroCrossing) {
    sIdx = findNearestZeroCrossing(pcm.channels[0], sIdx);
    eIdx = Math.max(sIdx + 1, findNearestZeroCrossing(pcm.channels[0], eIdx));
  }
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => ch.slice(sIdx, eIdx)),
  };
}

/**
 * Deletes [startSec, endSec] and joins left & right halves with a 5ms equal-power anti-click crossfade.
 */
export function cutPcmRange(
  pcm: PcmBufferData,
  startSec: number,
  endSec: number,
  snapZeroCrossing = true,
): PcmBufferData {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  if (totalSamples === 0) return clonePcm(pcm);
  let sIdx = Math.max(0, Math.min(totalSamples, Math.round(startSec * pcm.sampleRate)));
  let eIdx = Math.max(sIdx, Math.min(totalSamples, Math.round(endSec * pcm.sampleRate)));
  if (snapZeroCrossing && sIdx > 0 && eIdx < totalSamples) {
    sIdx = findNearestZeroCrossing(pcm.channels[0], sIdx);
    eIdx = Math.max(sIdx, findNearestZeroCrossing(pcm.channels[0], eIdx));
  }
  const removed = eIdx - sIdx;
  if (removed <= 0 || removed >= totalSamples - 16) return clonePcm(pcm);

  const crossfadeSamples = Math.min(
    Math.round(pcm.sampleRate * 0.005), // 5ms
    sIdx,
    totalSamples - eIdx,
  );
  const newLen = totalSamples - removed - crossfadeSamples;

  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(Math.max(1, newLen));
      const headLen = sIdx - crossfadeSamples;
      if (headLen > 0) out.set(ch.subarray(0, headLen), 0);
      for (let i = 0; i < crossfadeSamples; i++) {
        const t = i / Math.max(1, crossfadeSamples);
        const fadeOut = Math.cos(t * Math.PI * 0.5);
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        out[headLen + i] = ch[headLen + i] * fadeOut + ch[eIdx + i] * fadeIn;
      }
      const tailStart = eIdx + crossfadeSamples;
      if (tailStart < totalSamples) {
        out.set(ch.subarray(tailStart), headLen + crossfadeSamples);
      }
      return out;
    }),
  };
}

/**
 * Silences [startSec, endSec] smoothly with 4ms ramps at both edges.
 */
export function silencePcmRange(
  pcm: PcmBufferData,
  startSec: number,
  endSec: number,
): PcmBufferData {
  const out = clonePcm(pcm);
  const totalSamples = out.channels[0]?.length ?? 0;
  const sIdx = Math.max(0, Math.min(totalSamples, Math.round(startSec * pcm.sampleRate)));
  const eIdx = Math.max(sIdx, Math.min(totalSamples, Math.round(endSec * pcm.sampleRate)));
  if (eIdx <= sIdx) return out;
  const ramp = Math.min(Math.round(pcm.sampleRate * 0.004), Math.floor((eIdx - sIdx) / 2));

  for (const ch of out.channels) {
    for (let i = 0; i < ramp; i++) {
      const factor = 1 - i / Math.max(1, ramp);
      ch[sIdx + i] *= factor;
      ch[eIdx - 1 - i] *= factor;
    }
    ch.fill(0, sIdx + ramp, eIdx - ramp);
  }
  return out;
}

/**
 * Duplicates [startSec, endSec] immediately after `endSec` (`repeatCount` extra times).
 */
export function duplicatePcmRange(
  pcm: PcmBufferData,
  startSec: number,
  endSec: number,
  repeatCount = 1,
): PcmBufferData {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  const sIdx = Math.max(0, Math.min(totalSamples, Math.round(startSec * pcm.sampleRate)));
  const eIdx = Math.max(sIdx, Math.min(totalSamples, Math.round(endSec * pcm.sampleRate)));
  const segLen = eIdx - sIdx;
  const repeats = Math.max(1, Math.min(8, Math.round(repeatCount)));
  if (segLen <= 0) return clonePcm(pcm);

  const newLen = totalSamples + segLen * repeats;
  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(newLen);
      out.set(ch.subarray(0, eIdx), 0);
      const seg = ch.subarray(sIdx, eIdx);
      for (let r = 0; r < repeats; r++) {
        out.set(seg, eIdx + r * segLen);
      }
      out.set(ch.subarray(eIdx), eIdx + repeats * segLen);
      return out;
    }),
  };
}

/**
 * Inserts `durationSec` of silence at `atSec`.
 */
export function insertSilenceInPcm(
  pcm: PcmBufferData,
  atSec: number,
  durationSec: number,
): PcmBufferData {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  const insertIdx = Math.max(0, Math.min(totalSamples, Math.round(atSec * pcm.sampleRate)));
  const silenceSamples = Math.max(1, Math.round(Math.max(0.05, Math.min(30, durationSec)) * pcm.sampleRate));
  const newLen = totalSamples + silenceSamples;

  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => {
      const out = new Float32Array(newLen);
      out.set(ch.subarray(0, insertIdx), 0);
      out.set(ch.subarray(insertIdx), insertIdx + silenceSamples);
      return out;
    }),
  };
}

/**
 * Reverses either the selected range or the entire track.
 */
export function reversePcm(pcm: PcmBufferData, range?: TimeRegion | null): PcmBufferData {
  const out = clonePcm(pcm);
  const totalSamples = out.channels[0]?.length ?? 0;
  const sIdx = range
    ? Math.max(0, Math.min(totalSamples - 1, Math.round(range.startSec * pcm.sampleRate)))
    : 0;
  const eIdx = range
    ? Math.max(sIdx + 1, Math.min(totalSamples, Math.round(range.endSec * pcm.sampleRate)))
    : totalSamples;

  for (const ch of out.channels) {
    let left = sIdx;
    let right = eIdx - 1;
    while (left < right) {
      const tmp = ch[left];
      ch[left] = ch[right];
      ch[right] = tmp;
      left++;
      right--;
    }
  }
  return out;
}

/**
 * Applies speed stretch strictly to a selected sub-region while leaving surrounding audio untouched.
 */
export function applySpeedToPcmRegion(
  pcm: PcmBufferData,
  range: TimeRegion,
  speedRate: number,
  preservePitch: boolean,
): PcmBufferData {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  const sIdx = Math.max(0, Math.min(totalSamples, Math.round(range.startSec * pcm.sampleRate)));
  const eIdx = Math.max(sIdx, Math.min(totalSamples, Math.round(range.endSec * pcm.sampleRate)));
  if (eIdx - sIdx < 64 || Math.abs(speedRate - 1) < 0.002) {
    return clonePcm(pcm);
  }
  const regionPcm: PcmBufferData = {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch) => ch.slice(sIdx, eIdx)),
  };
  const stretched = timeStretchPcm(regionPcm, speedRate, preservePitch);
  const stretchedLen = stretched.channels[0].length;
  const newLen = sIdx + stretchedLen + (totalSamples - eIdx);

  return {
    sampleRate: pcm.sampleRate,
    channels: pcm.channels.map((ch, cIdx) => {
      const out = new Float32Array(newLen);
      out.set(ch.subarray(0, sIdx), 0);
      out.set(stretched.channels[cIdx], sIdx);
      out.set(ch.subarray(eIdx), sIdx + stretchedLen);
      return out;
    }),
  };
}

/**
 * Detects silent segments whose RMS level stays below `thresholdDb` for at least `minDurationSec`.
 */
export function detectSilenceRegions(
  pcm: PcmBufferData,
  thresholdDb = -40,
  minDurationSec = 0.45,
): TimeRegion[] {
  const totalSamples = pcm.channels[0]?.length ?? 0;
  if (totalSamples === 0 || pcm.sampleRate <= 0) return [];

  const thresholdLinear = Math.pow(10, Math.max(-80, Math.min(-5, thresholdDb)) / 20);
  const frameSize = Math.max(128, Math.round(pcm.sampleRate * 0.02)); // 20ms analysis frames
  const minFrames = Math.max(1, Math.round(minDurationSec / 0.02));
  const regions: TimeRegion[] = [];

  let silentStartFrame = -1;
  const totalFrames = Math.floor(totalSamples / frameSize);
  const chCount = pcm.channels.length;

  for (let f = 0; f < totalFrames; f++) {
    const start = f * frameSize;
    const end = Math.min(totalSamples, start + frameSize);
    let sumSq = 0;
    let count = 0;
    for (let c = 0; c < chCount; c++) {
      const ch = pcm.channels[c];
      for (let i = start; i < end; i++) {
        const v = ch[i];
        sumSq += v * v;
        count++;
      }
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    if (rms < thresholdLinear) {
      if (silentStartFrame === -1) silentStartFrame = f;
    } else if (silentStartFrame !== -1) {
      const span = f - silentStartFrame;
      if (span >= minFrames) {
        regions.push({
          startSec: (silentStartFrame * frameSize) / pcm.sampleRate,
          endSec: (f * frameSize) / pcm.sampleRate,
        });
      }
      silentStartFrame = -1;
    }
  }

  if (silentStartFrame !== -1 && totalFrames - silentStartFrame >= minFrames) {
    regions.push({
      startSec: (silentStartFrame * frameSize) / pcm.sampleRate,
      endSec: totalSamples / pcm.sampleRate,
    });
  }

  return regions;
}

/**
 * Automatically removes detected silence regions while leaving a natural `padSec` breathing cushion.
 */
export function removeSilenceRegionsFromPcm(
  pcm: PcmBufferData,
  thresholdDb = -40,
  minDurationSec = 0.45,
  padSec = 0.04,
): { pcm: PcmBufferData; removedRegions: number; removedSec: number } {
  const regions = detectSilenceRegions(pcm, thresholdDb, minDurationSec);
  if (regions.length === 0) {
    return { pcm: clonePcm(pcm), removedRegions: 0, removedSec: 0 };
  }

  const totalSamples = pcm.channels[0].length;
  const padSamples = Math.round(padSec * pcm.sampleRate);
  const keepSpans: Array<[number, number]> = [];
  let cursor = 0;
  let removedSamples = 0;

  for (const r of regions) {
    const cutStart = Math.min(totalSamples, Math.round(r.startSec * pcm.sampleRate) + padSamples);
    const cutEnd = Math.max(cutStart, Math.round(r.endSec * pcm.sampleRate) - padSamples);
    if (cutEnd > cutStart) {
      if (cutStart > cursor) {
        keepSpans.push([cursor, cutStart]);
      }
      removedSamples += cutEnd - cutStart;
      cursor = cutEnd;
    }
  }
  if (cursor < totalSamples) {
    keepSpans.push([cursor, totalSamples]);
  }

  const keptTotal = keepSpans.reduce((acc, [a, b]) => acc + (b - a), 0);
  if (keptTotal < 64) {
    return { pcm: clonePcm(pcm), removedRegions: 0, removedSec: 0 };
  }

  const fadeSamples = Math.min(Math.round(pcm.sampleRate * 0.004), 192);
  const channels = pcm.channels.map((ch) => {
    const out = new Float32Array(keptTotal);
    let writePos = 0;
    for (let s = 0; s < keepSpans.length; s++) {
      const [a, b] = keepSpans[s];
      const len = b - a;
      out.set(ch.subarray(a, b), writePos);
      // Anti-click ramps at internal splice points
      if (s > 0) {
        const ramp = Math.min(fadeSamples, Math.floor(len / 2));
        for (let i = 0; i < ramp; i++) {
          out[writePos + i] *= i / Math.max(1, ramp);
        }
      }
      if (s < keepSpans.length - 1) {
        const ramp = Math.min(fadeSamples, Math.floor(len / 2));
        for (let i = 0; i < ramp; i++) {
          out[writePos + len - 1 - i] *= i / Math.max(1, ramp);
        }
      }
      writePos += len;
    }
    return out;
  });

  return {
    pcm: { sampleRate: pcm.sampleRate, channels },
    removedRegions: regions.length,
    removedSec: removedSamples / pcm.sampleRate,
  };
}

/**
 * Applies fade-in & fade-out curves directly to PCM channels.
 */
export function applyFadeCurvesToPcm(
  pcm: PcmBufferData,
  fadeInSec: number,
  fadeOutSec: number,
  curve: FadeCurveType = 'scurve',
): PcmBufferData {
  const out = clonePcm(pcm);
  const totalSamples = out.channels[0]?.length ?? 0;
  if (totalSamples === 0) return out;

  const evalCurve = (t: number): number => {
    const x = Math.max(0, Math.min(1, t));
    if (curve === 'linear') return x;
    if (curve === 'exponential') return x * x * x;
    // S-Curve (cosine ease-in-out)
    return 0.5 - 0.5 * Math.cos(Math.PI * x);
  };

  const inSamples = Math.min(totalSamples, Math.max(0, Math.round(fadeInSec * pcm.sampleRate)));
  const outSamples = Math.min(totalSamples, Math.max(0, Math.round(fadeOutSec * pcm.sampleRate)));

  for (const ch of out.channels) {
    for (let i = 0; i < inSamples; i++) {
      ch[i] *= evalCurve(i / Math.max(1, inSamples));
    }
    for (let i = 0; i < outSamples; i++) {
      const idx = totalSamples - 1 - i;
      ch[idx] *= evalCurve(i / Math.max(1, outSamples));
    }
  }
  return out;
}

/**
 * Measures Peak (linear & dBFS) and approximate Integrated Loudness (LUFS).
 */
export function measurePcmLoudness(pcm: PcmBufferData): {
  peakLinear: number;
  peakDb: number;
  rmsDb: number;
  approxLufs: number;
} {
  let peak = 0;
  let sumSq = 0;
  let count = 0;
  for (const ch of pcm.channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
      sumSq += ch[i] * ch[i];
      count++;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : -100;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -100;
  // Approximate integrated LUFS from stereo/mono RMS (-0.691 ITU-R BS.1770 offset)
  const approxLufs = rms > 1e-6 ? rmsDb - 0.691 : -70;
  return { peakLinear: peak, peakDb, rmsDb, approxLufs };
}

/**
 * Normalizes PCM either to Peak (-1.0 dBFS) or Target Loudness (-14 LUFS) with soft peak protection.
 */
export function normalizePcm(
  pcm: PcmBufferData,
  mode: 'peak' | 'lufs',
  targetDb?: number,
): PcmBufferData {
  const out = clonePcm(pcm);
  const stats = measurePcmLoudness(out);
  if (stats.peakLinear < 1e-6) return out;

  let gainLinear = 1;
  if (mode === 'peak') {
    const goalLinear = Math.pow(10, (targetDb ?? -1.0) / 20);
    gainLinear = goalLinear / stats.peakLinear;
  } else {
    const targetLufs = targetDb ?? -14.0;
    const deltaDb = Math.max(-24, Math.min(24, targetLufs - stats.approxLufs));
    gainLinear = Math.pow(10, deltaDb / 20);
  }

  const ceiling = Math.pow(10, -0.5 / 20); // -0.5 dBFS soft brickwall ceiling
  for (const ch of out.channels) {
    for (let i = 0; i < ch.length; i++) {
      let v = ch[i] * gainLinear;
      if (Math.abs(v) > ceiling) {
        // Soft tanh saturation above ceiling to prevent harsh digital clipping
        v = Math.sign(v) * (ceiling + (1 - ceiling) * Math.tanh((Math.abs(v) - ceiling) / (1 - ceiling)));
      }
      ch[i] = Math.max(-1, Math.min(1, v));
    }
  }
  return out;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/**
 * Estimates fundamental frequency & closest musical key/note from a mid-track voiced window
 * using normalized autocorrelation.
 */
export function estimateFundamentalNote(
  pcm: PcmBufferData,
): { frequencyHz: number; noteName: string; octave: number; centsOff: number } | null {
  const ch = pcm.channels[0];
  if (!ch || ch.length < 2048 || pcm.sampleRate < 8000) return null;

  const winLen = Math.min(4096, ch.length);
  // Find the loudest window among 5 sampled offsets so leading silence doesn't fool detection
  let bestStart = 0;
  let bestEnergy = 0;
  for (let p = 0; p < 5; p++) {
    const start = Math.floor(((ch.length - winLen) * (p + 0.5)) / 5);
    let e = 0;
    for (let i = 0; i < winLen; i += 4) {
      const s = ch[start + i];
      e += s * s;
    }
    if (e > bestEnergy) {
      bestEnergy = e;
      bestStart = start;
    }
  }
  if (bestEnergy < 1e-4) return null;

  const minLag = Math.max(16, Math.floor(pcm.sampleRate / 650)); // up to 650 Hz
  const maxLag = Math.min(Math.floor(winLen / 2), Math.floor(pcm.sampleRate / 65)); // down to 65 Hz
  let bestLag = -1;
  let bestCorr = 0.25;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let dot = 0;
    let normA = 1e-9;
    let normB = 1e-9;
    for (let i = 0; i < winLen - lag; i += 2) {
      const a = ch[bestStart + i];
      const b = ch[bestStart + i + lag];
      dot += a * b;
      normA += a * a;
      normB += b * b;
    }
    const corr = dot / Math.sqrt(normA * normB);
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestLag <= 0) return null;
  const freq = pcm.sampleRate / bestLag;
  const midiFloat = 69 + 12 * Math.log2(freq / 440);
  const midiRound = Math.round(midiFloat);
  const noteName = NOTE_NAMES[((midiRound % 12) + 12) % 12];
  const octave = Math.floor(midiRound / 12) - 1;
  const centsOff = Math.round((midiFloat - midiRound) * 100);
  return {
    frequencyHz: Math.round(freq * 10) / 10,
    noteName,
    octave,
    centsOff,
  };
}
