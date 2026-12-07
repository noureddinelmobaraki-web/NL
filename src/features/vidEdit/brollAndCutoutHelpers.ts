/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * B-Roll Image Generation, AI Voiceover Synthesis, and 2.5D BG RE Parallax Split helpers.
 * All generated assets stay 100% browser-local as Blob ObjectURLs.
 */

import { generateStudioImage } from '../aiImages/aiImagesClient';
import { decodeImageToRgba, removeImageBackground } from '../bgRe/aiBgEngine';
import { synthesizeStudioTts } from '../txtToAudio/ttsClient';
import {
  DEFAULT_FILTER_RECIPE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createVidId,
  type AudioTrackClip,
  type MediaAssetItem,
  type MediaClip,
  type VidAspectRatio,
  type VidEditOperation,
  type VidProjectState,
} from './vidEdit.types';

export function getAspectDimensionsForImageGen(aspectRatio: VidAspectRatio): {
  width: number;
  height: number;
} {
  if (aspectRatio === '16:9') return { width: 1344, height: 768 };
  if (aspectRatio === '1:1') return { width: 1024, height: 1024 };
  return { width: 768, height: 1344 };
}

export async function probeAudioBlobDuration(blob: Blob): Promise<number> {
  if (typeof Audio === 'undefined' || typeof URL === 'undefined') return 4;
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<number>((resolve) => {
      let settled = false;
      const a = new Audio();
      const finish = (dur: number) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        a.onloadedmetadata = null;
        a.onerror = null;
        resolve(dur);
      };
      const timer = window.setTimeout(() => finish(4), 1200);
      a.onloadedmetadata = () =>
        finish(Number.isFinite(a.duration) && a.duration > 0.1 ? a.duration : 4);
      a.onerror = () => finish(4);
      a.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const MINIMAL_NOIR_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0x60, 0x60, 0x60, 0x00,
  0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27, 0x0a, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

export async function createCinematicFallbackSlideBlob(
  headline: string,
  width: number,
  height: number,
): Promise<Blob> {
  const fallbackBlob = () => new Blob([MINIMAL_NOIR_PNG_BYTES], { type: 'image/png' });
  if (typeof document === 'undefined') return fallbackBlob();

  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(320, Math.round(width));
    canvas.height = Math.max(320, Math.round(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallbackBlob();

    const grad = ctx.createRadialGradient(
      canvas.width * 0.5,
      canvas.height * 0.42,
      canvas.width * 0.06,
      canvas.width * 0.5,
      canvas.height * 0.5,
      Math.max(canvas.width, canvas.height) * 0.78,
    );
    grad.addColorStop(0, '#1e1e24');
    grad.addColorStop(0.55, '#0b0b0e');
    grad.addColorStop(1, '#020203');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle cinema frame border
    const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.055);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);

    // Center accent rule
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    const ruleW = Math.round(canvas.width * 0.14);
    ctx.fillRect(Math.round((canvas.width - ruleW) / 2), Math.round(canvas.height * 0.42), ruleW, 2);

    // Wrapped Arabic/multilingual headline
    const cleanText = String(headline || 'مشهد سينمائي').trim().slice(0, 110);
    const fontSize = Math.max(26, Math.round(Math.min(canvas.width, canvas.height) * 0.056));
    ctx.font = `700 ${fontSize}px "Cairo", "Readex Pro", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxTextWidth = canvas.width * 0.78;
    const words = cleanText.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width > maxTextWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    const visibleLines = lines.slice(0, 3);
    const lineHeight = Math.round(fontSize * 1.42);
    const startY = Math.round(canvas.height * 0.52 - ((visibleLines.length - 1) * lineHeight) / 2);
    visibleLines.forEach((line, idx) => {
      ctx.fillText(line, canvas.width / 2, startY + idx * lineHeight);
    });

    if (typeof canvas.toBlob !== 'function') return fallbackBlob();
    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b && b.size > 0 ? b : fallbackBlob()), 'image/png', 0.92);
    });
  } catch {
    return fallbackBlob();
  }
}

export async function generateTimelineBrollImage(options: {
  prompt: string;
  aspectRatio: VidAspectRatio;
  targetTrackId: string;
  startSec: number;
  durationSec?: number;
  tier?: 'fast_nextgen' | 'instant';
  enhancePrompt?: boolean;
  fallbackHeadline?: string;
  allowCinematicFallback?: boolean;
  signal?: AbortSignal;
}): Promise<{ asset: MediaAssetItem; clip: MediaClip; blob: Blob; usedFallback?: boolean }> {
  const { width, height } = getAspectDimensionsForImageGen(options.aspectRatio);
  const primaryTier = options.tier ?? 'fast_nextgen';
  const enhancePrompt = options.enhancePrompt ?? false;
  let blob: Blob | null = null;
  let usedFallback = false;

  const isAbort = (err: unknown) =>
    (err instanceof DOMException && err.name === 'AbortError') || Boolean(options.signal?.aborted);

  try {
    const primaryRes = await generateStudioImage({
      prompt: options.prompt,
      tier: primaryTier,
      width,
      height,
      enhancePrompt,
      signal: options.signal,
    });
    blob = primaryRes.blob;
  } catch (err) {
    if (isAbort(err)) throw err;
    if (primaryTier !== 'instant') {
      try {
        const retryRes = await generateStudioImage({
          prompt: options.prompt,
          tier: 'instant',
          width,
          height,
          enhancePrompt: false,
          signal: options.signal,
        });
        blob = retryRes.blob;
      } catch (retryErr) {
        if (isAbort(retryErr)) throw retryErr;
        if (options.allowCinematicFallback) {
          blob = await createCinematicFallbackSlideBlob(
            options.fallbackHeadline || options.prompt.slice(0, 60),
            width,
            height,
          );
          usedFallback = true;
        } else {
          throw retryErr;
        }
      }
    } else if (options.allowCinematicFallback) {
      blob = await createCinematicFallbackSlideBlob(
        options.fallbackHeadline || options.prompt.slice(0, 60),
        width,
        height,
      );
      usedFallback = true;
    } else {
      throw err;
    }
  }

  const finalBlob =
    blob ??
    (await createCinematicFallbackSlideBlob(
      options.fallbackHeadline || options.prompt.slice(0, 60),
      width,
      height,
    ));

  const sourceUrl = URL.createObjectURL(finalBlob);
  const dur = Math.max(1, options.durationSec ?? 4);
  const name = `B-Roll: ${options.prompt.slice(0, 28)}`;

  const asset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'image',
    name,
    sourceUrl,
    durationSec: dur,
    sizeBytes: finalBlob.size,
    width,
    height,
  };

  const clip: MediaClip = {
    id: createVidId('mclip'),
    trackId: options.targetTrackId,
    kind: 'image',
    name,
    sourceUrl,
    sourceDurationSec: dur,
    startSec: Math.round(options.startSec * 1000) / 1000,
    durationSec: dur,
    inSec: 0,
    outSec: dur,
    speed: 1,
    volume: 1,
    muted: false,
    intrinsicWidth: width,
    intrinsicHeight: height,
    transform: { ...DEFAULT_TRANSFORM },
    filter: { ...DEFAULT_FILTER_RECIPE },
    keyframes: [
      { tSec: 0, tNorm: 0, scale: 1, x: 0, y: 0, easing: 'easeInOut' },
      { tSec: dur, tNorm: 1, scale: 1.12, x: 0, y: -0.02, easing: 'easeInOut' },
    ],
    transitionIn: { type: 'fade', durationSec: 0.4 },
    transitionOut: { ...DEFAULT_TRANSITION },
  };

  return { asset, clip, blob: finalBlob, usedFallback };
}

export async function generateTimelineVoiceover(options: {
  script: string;
  voice: string;
  stylePrompt?: string;
  targetTrackId: string;
  startSec: number;
  signal?: AbortSignal;
}): Promise<{ asset: MediaAssetItem; clip: AudioTrackClip; wavBlob: Blob; usedVoice: string }> {
  const preferredVoice = (options.voice || 'Charon').trim();
  const voiceCandidates = Array.from(new Set([preferredVoice, 'Charon', 'Aoede']));

  let wavBlob: Blob | null = null;
  let usedVoice = preferredVoice;
  let lastErr: unknown = null;

  for (const candidateVoice of voiceCandidates) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const res = await synthesizeStudioTts({
        mode: 'single',
        model: 'gemini-3.8-flash-tts',
        voice: candidateVoice,
        stylePrompt: options.stylePrompt || '',
        script: options.script,
        autoInsertTags: true,
        speakers: [],
        turns: [],
        signal: options.signal,
      });
      wavBlob = res.wavBlob;
      usedVoice = candidateVoice;
      break;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastErr = err;
    }
  }

  if (!wavBlob) {
    throw lastErr instanceof Error
      ? lastErr
      : new Error('تعذر توليد التعليق الصوتي حالياً.');
  }

  const dur = Math.round((await probeAudioBlobDuration(wavBlob)) * 1000) / 1000;
  const sourceUrl = URL.createObjectURL(wavBlob);
  const name = `تعليق صوتي (${usedVoice || 'Studio'})`;

  const asset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'audio',
    name,
    sourceUrl,
    durationSec: dur,
    sizeBytes: wavBlob.size,
  };

  const clip: AudioTrackClip = {
    id: createVidId('aclip'),
    trackId: options.targetTrackId,
    name,
    sourceUrl,
    sourceDurationSec: dur,
    startSec: Math.round(options.startSec * 1000) / 1000,
    durationSec: dur,
    inSec: 0,
    outSec: dur,
    speed: 1,
    volume: 1,
    muted: false,
    fadeInSec: 0.05,
    fadeOutSec: 0.08,
  };

  return { asset, clip, wavBlob, usedVoice };
}

async function createSoftBlurredBackdropBlob(sourceBlob: Blob, width: number, height: number): Promise<Blob> {
  if (typeof document === 'undefined') return sourceBlob;
  const { canvas: srcCanvas } = await decodeImageToRgba(sourceBlob);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceBlob;
  ctx.filter = 'blur(8px) brightness(0.76)';
  ctx.drawImage(srcCanvas, -12, -12, width + 24, height + 24);
  return await new Promise<Blob>((resolve) => {
    out.toBlob((b) => resolve(b ?? sourceBlob), 'image/png', 0.92);
  });
}

export async function splitImageBlobTo25dParallax(options: {
  sourceBlob: Blob;
  baseName: string;
  videoTrackId: string;
  overlayTrackId: string;
  startSec: number;
  durationSec: number;
  filter?: MediaClip['filter'];
  transitionIn?: MediaClip['transitionIn'];
}): Promise<{
  backgroundAsset: MediaAssetItem;
  foregroundAsset: MediaAssetItem;
  backgroundClip: MediaClip;
  foregroundClip: MediaClip;
}> {
  const bgRemoved = await removeImageBackground(options.sourceBlob, 'smart_local');
  const backdropBlob = await createSoftBlurredBackdropBlob(
    options.sourceBlob,
    bgRemoved.width,
    bgRemoved.height,
  );

  const bgUrl = URL.createObjectURL(backdropBlob);
  const fgUrl = URL.createObjectURL(bgRemoved.cutoutBlob);

  const backgroundAsset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'image',
    name: `${options.baseName} (خلفية 2.5D)`,
    sourceUrl: bgUrl,
    durationSec: options.durationSec,
    sizeBytes: backdropBlob.size,
    width: bgRemoved.width,
    height: bgRemoved.height,
  };

  const foregroundAsset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'cutout',
    name: `${options.baseName} (عنصر 2.5D)`,
    sourceUrl: fgUrl,
    durationSec: options.durationSec,
    sizeBytes: bgRemoved.cutoutBlob.size,
    width: bgRemoved.width,
    height: bgRemoved.height,
  };

  const backgroundClip: MediaClip = {
    id: createVidId('mclip'),
    trackId: options.videoTrackId,
    kind: 'image',
    name: backgroundAsset.name,
    sourceUrl: bgUrl,
    sourceDurationSec: options.durationSec,
    startSec: options.startSec,
    durationSec: options.durationSec,
    inSec: 0,
    outSec: options.durationSec,
    speed: 1,
    volume: 1,
    muted: false,
    intrinsicWidth: bgRemoved.width,
    intrinsicHeight: bgRemoved.height,
    transform: { ...DEFAULT_TRANSFORM, parallaxDepth: 0.2 },
    filter: options.filter ? { ...options.filter } : { ...DEFAULT_FILTER_RECIPE },
    keyframes: [],
    transitionIn: options.transitionIn ? { ...options.transitionIn } : { ...DEFAULT_TRANSITION },
    transitionOut: { ...DEFAULT_TRANSITION },
  };

  const foregroundClip: MediaClip = {
    id: createVidId('mclip'),
    trackId: options.overlayTrackId,
    kind: 'cutout',
    name: foregroundAsset.name,
    sourceUrl: fgUrl,
    sourceDurationSec: options.durationSec,
    startSec: options.startSec,
    durationSec: options.durationSec,
    inSec: 0,
    outSec: options.durationSec,
    speed: 1,
    volume: 1,
    muted: false,
    intrinsicWidth: bgRemoved.width,
    intrinsicHeight: bgRemoved.height,
    transform: { ...DEFAULT_TRANSFORM, parallaxDepth: 0.78 },
    filter: { ...DEFAULT_FILTER_RECIPE },
    keyframes: [],
    transitionIn: options.transitionIn ? { ...options.transitionIn } : { ...DEFAULT_TRANSITION },
    transitionOut: { ...DEFAULT_TRANSITION },
  };

  return { backgroundAsset, foregroundAsset, backgroundClip, foregroundClip };
}

export async function splitExistingClipTo25dParallax(
  project: VidProjectState,
  clip: MediaClip,
): Promise<{
  assets: MediaAssetItem[];
  operations: VidEditOperation[];
}> {
  const resp = await fetch(clip.sourceUrl);
  if (!resp.ok) {
    throw new Error('تعذّر قراءة الصورة لفصل الخلفية.');
  }
  const sourceBlob = await resp.blob();
  const videoTrack = project.tracks.find((t) => t.kind === 'video') ?? project.tracks[0];
  const overlayTrack = project.tracks.find((t) => t.kind === 'overlay') ?? project.tracks[0];

  const split = await splitImageBlobTo25dParallax({
    sourceBlob,
    baseName: clip.name,
    videoTrackId: videoTrack.id,
    overlayTrackId: overlayTrack.id,
    startSec: clip.startSec,
    durationSec: clip.durationSec,
    filter: clip.filter,
    transitionIn: clip.transitionIn,
  });

  return {
    assets: [split.backgroundAsset, split.foregroundAsset],
    operations: [
      { type: 'deleteClip', clipId: clip.id },
      { type: 'addMediaClip', clip: split.backgroundClip },
      { type: 'addMediaClip', clip: split.foregroundClip },
    ],
  };
}

async function probeVideoSourceDuration(url: string): Promise<number> {
  if (typeof document === 'undefined') return 6;
  return await new Promise<number>((resolve) => {
    let settled = false;
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute('src');
      resolve(dur);
    };
    const timer = window.setTimeout(() => finish(6), 3000);
    video.onloadedmetadata = () =>
      finish(Number.isFinite(video.duration) && video.duration > 0.4 ? Math.min(20, video.duration) : 6);
    video.onerror = () => finish(6);
    video.src = url;
  });
}

export async function importStockBrollVideoClip(options: {
  title: string;
  videoUrl: string;
  width: number;
  height: number;
  targetTrackId: string;
  startSec: number;
  signal?: AbortSignal;
}): Promise<{ asset: MediaAssetItem; clip: MediaClip }> {
  let sourceUrl = options.videoUrl;
  let sizeBytes = 0;

  // Prefer fetching as a local Blob ObjectURL so canvas export stays taint-free
  try {
    const res = await fetch(options.videoUrl, { signal: options.signal });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 1000) {
        sizeBytes = blob.size;
        sourceUrl = URL.createObjectURL(blob);
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    // Fallback cleanly to direct HTTPS media URL
  }

  const dur = Math.round((await probeVideoSourceDuration(sourceUrl)) * 1000) / 1000;
  const clipDur = Math.max(1.5, Math.min(dur, 12));
  const cleanName = `B-Roll: ${String(options.title || 'Stock Clip').slice(0, 32)}`;
  const width = Math.max(320, options.width || 1920);
  const height = Math.max(240, options.height || 1080);

  const asset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'video',
    name: cleanName,
    sourceUrl,
    durationSec: dur,
    sizeBytes,
    width,
    height,
  };

  const clip: MediaClip = {
    id: createVidId('mclip'),
    trackId: options.targetTrackId,
    kind: 'video',
    name: cleanName,
    sourceUrl,
    sourceDurationSec: dur,
    startSec: Math.round(options.startSec * 1000) / 1000,
    durationSec: clipDur,
    inSec: 0,
    outSec: clipDur,
    speed: 1,
    volume: 0,
    muted: true,
    intrinsicWidth: width,
    intrinsicHeight: height,
    transform: { ...DEFAULT_TRANSFORM },
    filter: { ...DEFAULT_FILTER_RECIPE },
    keyframes: [],
    transitionIn: { type: 'fade', durationSec: 0.3 },
    transitionOut: { ...DEFAULT_TRANSITION },
  };

  return { asset, clip };
}

