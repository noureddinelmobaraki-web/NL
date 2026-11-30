/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client-Side 2D Object Tracker using Normalized Cross-Correlation (NCC) template
 * matching over a local search window with Exponential Moving Average (EMA) smoothing.
 */

import {
  createVidId,
  type MediaClip,
  type ObjectTrackPath,
  type ObjectTrackSample,
} from './vidEdit.types';

export interface PixelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NormalizedBox {
  x: number; // center 0..1
  y: number; // center 0..1
  w: number; // width 0..1
  h: number; // height 0..1
}

export function extractGrayscaleLuminance(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const len = width * height;
  const gray = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const p = i * 4;
    gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }
  return gray;
}

export function computePatchNcc(
  templateGray: Float32Array,
  templateWidth: number,
  frameGray: Float32Array,
  frameWidth: number,
  frameHeight: number,
  box: PixelBox,
  candX: number,
  candY: number,
): number {
  const x0 = Math.max(0, Math.min(frameWidth - box.w, Math.round(candX)));
  const y0 = Math.max(0, Math.min(frameHeight - box.h, Math.round(candY)));
  const tx0 = Math.max(0, Math.min(templateWidth - box.w, Math.round(box.x)));
  const ty0 = Math.max(0, Math.round(box.y));

  let sumT = 0;
  let sumF = 0;
  const count = box.w * box.h;
  if (count <= 0) return 0;

  for (let dy = 0; dy < box.h; dy++) {
    const tRow = (ty0 + dy) * templateWidth + tx0;
    const fRow = (y0 + dy) * frameWidth + x0;
    for (let dx = 0; dx < box.w; dx++) {
      sumT += templateGray[tRow + dx];
      sumF += frameGray[fRow + dx];
    }
  }

  const meanT = sumT / count;
  const meanF = sumF / count;

  let num = 0;
  let denT = 0;
  let denF = 0;
  let sumAbsDiff = 0;

  for (let dy = 0; dy < box.h; dy++) {
    const tRow = (ty0 + dy) * templateWidth + tx0;
    const fRow = (y0 + dy) * frameWidth + x0;
    for (let dx = 0; dx < box.w; dx++) {
      const tVal = templateGray[tRow + dx];
      const fVal = frameGray[fRow + dx];
      const dt = tVal - meanT;
      const df = fVal - meanF;
      num += dt * df;
      denT += dt * dt;
      denF += df * df;
      sumAbsDiff += Math.abs(tVal - fVal);
    }
  }

  const denom = Math.sqrt(denT * denF);
  if (denom < 1e-3) {
    // Fallback for low-texture/solid patches: normalized intensity similarity
    const mad = sumAbsDiff / count;
    return Math.max(-1, 1 - mad / 128);
  }
  return num / denom;
}

export function findBestNccMatch(
  templateGray: Float32Array,
  nextGray: Float32Array,
  width: number,
  height: number,
  prevBox: PixelBox,
  searchRadius = 28,
): { x: number; y: number; confidence: number } {
  const safeW = Math.max(8, Math.min(width, Math.round(prevBox.w)));
  const safeH = Math.max(8, Math.min(height, Math.round(prevBox.h)));
  const clampedBox: PixelBox = {
    x: Math.max(0, Math.min(width - safeW, Math.round(prevBox.x))),
    y: Math.max(0, Math.min(height - safeH, Math.round(prevBox.y))),
    w: safeW,
    h: safeH,
  };

  let bestX = clampedBox.x;
  let bestY = clampedBox.y;
  let bestScore = -1;

  // Coarse 2px pass
  const minX = Math.max(0, clampedBox.x - searchRadius);
  const maxX = Math.min(width - safeW, clampedBox.x + searchRadius);
  const minY = Math.max(0, clampedBox.y - searchRadius);
  const maxY = Math.min(height - safeH, clampedBox.y + searchRadius);

  for (let cy = minY; cy <= maxY; cy += 2) {
    for (let cx = minX; cx <= maxX; cx += 2) {
      const score = computePatchNcc(templateGray, width, nextGray, width, height, clampedBox, cx, cy);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
  }

  // Fine 1px refinement around best coarse location
  const fMinX = Math.max(0, bestX - 2);
  const fMaxX = Math.min(width - safeW, bestX + 2);
  const fMinY = Math.max(0, bestY - 2);
  const fMaxY = Math.min(height - safeH, bestY + 2);

  for (let cy = fMinY; cy <= fMaxY; cy++) {
    for (let cx = fMinX; cx <= fMaxX; cx++) {
      const score = computePatchNcc(templateGray, width, nextGray, width, height, clampedBox, cx, cy);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
  }

  return {
    x: bestX,
    y: bestY,
    confidence: Math.max(0, Math.min(1, (bestScore + 1) * 0.5)),
  };
}

export function smoothTrackSamples(
  samples: ObjectTrackSample[],
  alpha = 0.35,
): ObjectTrackSample[] {
  if (samples.length <= 1) return samples;
  const clampedAlpha = Math.max(0.05, Math.min(1, alpha));
  const out: ObjectTrackSample[] = [{ ...samples[0] }];
  let prevX = samples[0].x;
  let prevY = samples[0].y;
  let prevScale = samples[0].scale;

  for (let i = 1; i < samples.length; i++) {
    const cur = samples[i];
    prevX = prevX + (cur.x - prevX) * clampedAlpha;
    prevY = prevY + (cur.y - prevY) * clampedAlpha;
    prevScale = prevScale + (cur.scale - prevScale) * clampedAlpha;
    out.push({
      tSec: cur.tSec,
      x: Math.round(prevX * 10000) / 10000,
      y: Math.round(prevY * 10000) / 10000,
      scale: Math.round(prevScale * 1000) / 1000,
      confidence: cur.confidence,
    });
  }
  return out;
}

function seekVideoElement(video: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const safeSec = Math.max(0, Math.min(video.duration || targetSec, targetSec));
    if (Math.abs(video.currentTime - safeSec) < 0.015 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('تعذّر الانتقال داخل الفيديو أثناء التتبّع.'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = safeSec;
  });
}

export async function runObjectTrackingOnClip(options: {
  clip: MediaClip;
  initialBoxNorm: NormalizedBox;
  label?: string;
  sampleFps?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<ObjectTrackPath> {
  const { clip, initialBoxNorm, label = 'عنصر متتبّع', sampleFps = 10, onProgress, signal } = options;
  if (clip.kind !== 'video') {
    throw new Error('التتبّع البصري متاح لمقاطع الفيديو فقط.');
  }

  const video = document.createElement('video');
  video.src = clip.sourceUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => resolve();
    const onErr = () => reject(new Error('تعذّر تحميل الفيديو للتتبّع.'));
    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('error', onErr, { once: true });
    video.load();
  });

  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 360;
  const analysisW = Math.min(320, srcW);
  const analysisH = Math.max(64, Math.round((analysisW / srcW) * srcH));

  const canvas = document.createElement('canvas');
  canvas.width = analysisW;
  canvas.height = analysisH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D غير متاح للتتبّع.');

  const boxW = Math.max(12, Math.min(analysisW - 4, Math.round(initialBoxNorm.w * analysisW)));
  const boxH = Math.max(12, Math.min(analysisH - 4, Math.round(initialBoxNorm.h * analysisH)));
  let curBox: PixelBox = {
    x: Math.max(0, Math.min(analysisW - boxW, Math.round(initialBoxNorm.x * analysisW - boxW / 2))),
    y: Math.max(0, Math.min(analysisH - boxH, Math.round(initialBoxNorm.y * analysisH - boxH / 2))),
    w: boxW,
    h: boxH,
  };

  const speed = Math.max(0.25, clip.speed || 1);
  const totalTimelineDur = clip.durationSec;
  const stepTimelineSec = 1 / Math.max(4, Math.min(20, sampleFps));
  const totalSteps = Math.max(2, Math.ceil(totalTimelineDur / stepTimelineSec));

  const rawSamples: ObjectTrackSample[] = [];
  let templateGray: Float32Array | null = null;
  let templateBox: PixelBox = { ...curBox };

  for (let i = 0; i <= totalSteps; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const localTimelineSec = Math.min(totalTimelineDur, i * stepTimelineSec);
    const sourceSec = clip.inSec + localTimelineSec * speed;
    await seekVideoElement(video, sourceSec);

    ctx.drawImage(video, 0, 0, analysisW, analysisH);
    const imgData = ctx.getImageData(0, 0, analysisW, analysisH);
    const frameGray = extractGrayscaleLuminance(imgData.data, analysisW, analysisH);

    let confidence = 1;
    if (templateGray === null) {
      templateGray = frameGray;
      templateBox = { ...curBox };
    } else {
      const match = findBestNccMatch(templateGray, frameGray, analysisW, analysisH, curBox, 26);
      curBox = { ...curBox, x: match.x, y: match.y };
      confidence = match.confidence;
      // Gently refresh template on high-confidence matches so lighting shifts stay locked
      if (confidence > 0.72) {
        templateGray = frameGray;
        templateBox = { ...curBox };
      } else {
        // Keep searching around previous frame box if confidence dips
        templateBox = templateBox;
      }
    }

    const centerNormX = (curBox.x + curBox.w / 2) / analysisW;
    const centerNormY = (curBox.y + curBox.h / 2) / analysisH;
    rawSamples.push({
      tSec: Math.round((clip.startSec + localTimelineSec) * 1000) / 1000,
      x: Math.max(0, Math.min(1, Math.round(centerNormX * 10000) / 10000)),
      y: Math.max(0, Math.min(1, Math.round(centerNormY * 10000) / 10000)),
      scale: 1,
      confidence: Math.round(confidence * 100) / 100,
    });

    onProgress?.(Math.min(100, Math.round(((i + 1) / (totalSteps + 1)) * 100)));
  }

  video.src = '';
  video.load();

  return {
    id: createVidId('objtrack'),
    label,
    clipId: clip.id,
    boxWidth: initialBoxNorm.w,
    boxHeight: initialBoxNorm.h,
    samples: smoothTrackSamples(rawSamples, 0.38),
  };
}
