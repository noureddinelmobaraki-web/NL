/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Local Browser Auto Silence Removal Engine.
 * Computes 20ms RMS energy in dBFS via Web Audio API, identifies silent spans above
 * minimum duration, and emits ripple-delete timeline segments with natural speech padding.
 */

import { computeRmsEnvelope } from '../sub/audioChunker';
import type { AudioTrackClip, MediaClip, VidEditOperation } from './vidEdit.types';

export interface SilenceDetectionOptions {
  thresholdDb: number; // -45 to -20 dB (default -32)
  minSilenceDurationSec: number; // 0.35 to 2.0 s (default 0.5)
  paddingSec?: number; // speech boundary cushion (default 0.06s)
  rangeStartSec?: number; // clip inSec
  rangeEndSec?: number; // clip outSec
}

export interface SilenceSpan {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface SilenceAnalysisResult {
  silentSpans: SilenceSpan[];
  keepSegments: Array<{ inSec: number; outSec: number }>;
  removedDurationSec: number;
  originalDurationSec: number;
}

const RMS_FRAME_SEC = 0.02; // 20ms windows

export function amplitudeToDb(rms: number): number {
  return 20 * Math.log10(Math.max(1e-7, rms));
}

export function analyzeSilenceSpans(
  samples: Float32Array,
  sampleRate: number,
  options: SilenceDetectionOptions,
): SilenceAnalysisResult {
  const totalSec = samples.length / Math.max(1, sampleRate);
  const startBound = Math.max(0, options.rangeStartSec ?? 0);
  const endBound = Math.min(totalSec, options.rangeEndSec ?? totalSec);
  const originalDurationSec = Math.max(0, endBound - startBound);

  if (originalDurationSec <= 0.1) {
    return {
      silentSpans: [],
      keepSegments: [{ inSec: startBound, outSec: endBound }],
      removedDurationSec: 0,
      originalDurationSec,
    };
  }

  const envelope = computeRmsEnvelope(samples, sampleRate);
  const startFrame = Math.max(0, Math.floor(startBound / RMS_FRAME_SEC));
  const endFrame = Math.min(envelope.length - 1, Math.ceil(endBound / RMS_FRAME_SEC));

  const thresholdDb = Math.max(-60, Math.min(-5, options.thresholdDb));
  const minDur = Math.max(0.15, options.minSilenceDurationSec);
  const padding = Math.max(0, Math.min(0.2, options.paddingSec ?? 0.06));

  const rawSilentSpans: SilenceSpan[] = [];
  let silentRunStart: number | null = null;

  for (let f = startFrame; f <= endFrame; f++) {
    const db = amplitudeToDb(envelope[f]);
    const frameTime = f * RMS_FRAME_SEC;
    if (db < thresholdDb) {
      if (silentRunStart === null) {
        silentRunStart = Math.max(startBound, frameTime);
      }
    } else if (silentRunStart !== null) {
      const spanEnd = Math.min(endBound, frameTime);
      const rawDur = spanEnd - silentRunStart;
      if (rawDur >= minDur) {
        const paddedStart = Math.min(spanEnd, silentRunStart + padding);
        const paddedEnd = Math.max(paddedStart, spanEnd - padding);
        if (paddedEnd - paddedStart >= 0.12) {
          rawSilentSpans.push({
            startSec: Math.round(paddedStart * 1000) / 1000,
            endSec: Math.round(paddedEnd * 1000) / 1000,
            durationSec: Math.round((paddedEnd - paddedStart) * 1000) / 1000,
          });
        }
      }
      silentRunStart = null;
    }
  }

  if (silentRunStart !== null) {
    const spanEnd = endBound;
    if (spanEnd - silentRunStart >= minDur) {
      const paddedStart = Math.min(spanEnd, silentRunStart + padding);
      if (spanEnd - paddedStart >= 0.12) {
        rawSilentSpans.push({
          startSec: Math.round(paddedStart * 1000) / 1000,
          endSec: Math.round(spanEnd * 1000) / 1000,
          durationSec: Math.round((spanEnd - paddedStart) * 1000) / 1000,
        });
      }
    }
  }

  // Invert silent spans into speech/keep segments
  const keepSegments: Array<{ inSec: number; outSec: number }> = [];
  let cursor = startBound;

  for (const sil of rawSilentSpans) {
    if (sil.startSec - cursor >= 0.08) {
      keepSegments.push({
        inSec: Math.round(cursor * 1000) / 1000,
        outSec: sil.startSec,
      });
    }
    cursor = Math.max(cursor, sil.endSec);
  }

  if (endBound - cursor >= 0.08) {
    keepSegments.push({
      inSec: Math.round(cursor * 1000) / 1000,
      outSec: Math.round(endBound * 1000) / 1000,
    });
  }

  if (keepSegments.length === 0) {
    keepSegments.push({
      inSec: Math.round(startBound * 1000) / 1000,
      outSec: Math.round(endBound * 1000) / 1000,
    });
    return {
      silentSpans: [],
      keepSegments,
      removedDurationSec: 0,
      originalDurationSec,
    };
  }

  const keptTotal = keepSegments.reduce((acc, s) => acc + (s.outSec - s.inSec), 0);
  const removedDurationSec = Math.max(0, Math.round((originalDurationSec - keptTotal) * 1000) / 1000);

  return {
    silentSpans: rawSilentSpans,
    keepSegments,
    removedDurationSec,
    originalDurationSec,
  };
}

export async function decodeMediaClipAudioAndAnalyzeSilence(
  clip: Pick<MediaClip | AudioTrackClip, 'sourceUrl' | 'inSec' | 'outSec'>,
  options: Omit<SilenceDetectionOptions, 'rangeStartSec' | 'rangeEndSec'>,
): Promise<SilenceAnalysisResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('المتصفح لا يدعم Web Audio API لتحليل الصوت.');
  }

  const res = await fetch(clip.sourceUrl);
  if (!res.ok) {
    throw new Error('تعذّر قراءة الصوت من المقطع المحلي.');
  }
  const arrayBuffer = await res.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const length = decoded.length;
    const mono = new Float32Array(length);
    const channels = decoded.numberOfChannels;
    if (channels === 1) {
      mono.set(decoded.getChannelData(0));
    } else {
      for (let ch = 0; ch < channels; ch++) {
        const data = decoded.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          mono[i] += data[i] / channels;
        }
      }
    }
    return analyzeSilenceSpans(mono, decoded.sampleRate, {
      ...options,
      rangeStartSec: clip.inSec,
      rangeEndSec: clip.outSec,
    });
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function buildSilenceRemovalOperations(
  clipId: string,
  analysis: SilenceAnalysisResult,
): VidEditOperation[] {
  if (analysis.silentSpans.length === 0 || analysis.removedDurationSec <= 0.05) {
    return [];
  }
  return [
    {
      type: 'rippleRemoveTimeSpans',
      clipId,
      keepSegments: analysis.keepSegments,
      rippleFollowingClips: true,
    },
  ];
}
