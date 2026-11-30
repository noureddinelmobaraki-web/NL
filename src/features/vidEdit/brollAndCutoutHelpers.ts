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
      const a = new Audio();
      a.onloadedmetadata = () =>
        resolve(Number.isFinite(a.duration) && a.duration > 0.1 ? a.duration : 4);
      a.onerror = () => resolve(4);
      a.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function generateTimelineBrollImage(options: {
  prompt: string;
  aspectRatio: VidAspectRatio;
  targetTrackId: string;
  startSec: number;
  durationSec?: number;
  enhancePrompt?: boolean;
  signal?: AbortSignal;
}): Promise<{ asset: MediaAssetItem; clip: MediaClip; blob: Blob }> {
  const { width, height } = getAspectDimensionsForImageGen(options.aspectRatio);
  const { blob } = await generateStudioImage({
    prompt: options.prompt,
    tier: 'fast_nextgen',
    width,
    height,
    enhancePrompt: options.enhancePrompt ?? true,
    signal: options.signal,
  });

  const sourceUrl = URL.createObjectURL(blob);
  const dur = Math.max(1, options.durationSec ?? 4);
  const name = `B-Roll: ${options.prompt.slice(0, 28)}`;

  const asset: MediaAssetItem = {
    id: createVidId('asset'),
    kind: 'image',
    name,
    sourceUrl,
    durationSec: dur,
    sizeBytes: blob.size,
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

  return { asset, clip, blob };
}

export async function generateTimelineVoiceover(options: {
  script: string;
  voice: string;
  stylePrompt?: string;
  targetTrackId: string;
  startSec: number;
  signal?: AbortSignal;
}): Promise<{ asset: MediaAssetItem; clip: AudioTrackClip; wavBlob: Blob }> {
  const { wavBlob } = await synthesizeStudioTts({
    mode: 'single',
    model: 'gemini-3.8-flash-tts',
    voice: options.voice || 'Charon',
    stylePrompt: options.stylePrompt || '',
    script: options.script,
    autoInsertTags: true,
    speakers: [],
    turns: [],
    signal: options.signal,
  });

  const dur = Math.round((await probeAudioBlobDuration(wavBlob)) * 1000) / 1000;
  const sourceUrl = URL.createObjectURL(wavBlob);
  const name = `تعليق صوتي (${options.voice || 'Studio'})`;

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

  return { asset, clip, wavBlob };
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
