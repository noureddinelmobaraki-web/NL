/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hardware-Adaptive In-Browser Video Export Engine for NL Vid Edit.
 * Detects WebGL/CPU capabilities, composites every frame onto an offscreen target canvas
 * at exact 30/60fps, mixes live timeline audio via Web Audio MediaStreamAudioDestinationNode,
 * prefers native MP4/H.264 MediaRecorder codecs with automatic WebM fallback, and downloads locally.
 */

import { MediaElementPool, renderProjectFrame } from './compositorEngine';
import { computeProjectDuration } from './motionMath';
import { getCanvasDimensions, type VidProjectState } from './vidEdit.types';

export interface ExportHardwareProfile {
  cpuCores: number;
  webgl2Supported: boolean;
  preferredMimeType: string;
  containerLabel: 'MP4' | 'WebM';
  tierLabel: string;
}

export interface ExportProgressInfo {
  frame: number;
  totalFrames: number;
  percent: number;
  elapsedMs: number;
  mimeType: string;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  filename: string;
  frameCount: number;
  elapsedMs: number;
}

export function selectSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean,
): { mimeType: string; extension: 'mp4' | 'webm' } {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : () => false);

  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  for (const mime of mp4Candidates) {
    if (checker(mime)) {
      return { mimeType: mime, extension: 'mp4' };
    }
  }

  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  for (const mime of webmCandidates) {
    if (checker(mime)) {
      return { mimeType: mime, extension: 'webm' };
    }
  }

  return { mimeType: 'video/webm', extension: 'webm' };
}

export function detectExportHardwareProfile(): ExportHardwareProfile {
  const cpuCores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;

  let webgl2Supported = false;
  if (typeof document !== 'undefined') {
    try {
      const testCanvas = document.createElement('canvas');
      webgl2Supported = Boolean(testCanvas.getContext('webgl2'));
    } catch {
      webgl2Supported = false;
    }
  }

  const { mimeType, extension } = selectSupportedVideoMimeType();
  const tierLabel =
    webgl2Supported && cpuCores >= 6
      ? 'تسريع عتادي كامل'
      : webgl2Supported
        ? 'تسريع GPU متوازن'
        : 'معالجة معيارية';

  return {
    cpuCores,
    webgl2Supported,
    preferredMimeType: mimeType,
    containerLabel: extension === 'mp4' ? 'MP4' : 'WebM',
    tierLabel,
  };
}

function sleepFrame(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function exportProjectInBrowser(options: {
  project: VidProjectState;
  videoBitrateMbps?: number;
  onProgress?: (info: ExportProgressInfo) => void;
  signal?: AbortSignal;
}): Promise<ExportVideoResult> {
  const { project, videoBitrateMbps = 8, onProgress, signal } = options;
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('المتصفح الحالي لا يدعم تصدير الفيديو المباشر (MediaRecorder).');
  }

  const { width, height } = getCanvasDimensions(project.aspectRatio);
  const fps = project.fps;
  const durationSec = computeProjectDuration(project);
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const { mimeType, extension } = selectSupportedVideoMimeType();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذّر تهيئة لوحة الرسم للتصدير.');
  }

  const exportPool = new MediaElementPool();

  // Prepare Web Audio destination mixing all audible timeline audio/video clips
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const audioSources: AudioBufferSourceNode[] = [];

  if (AudioCtx) {
    try {
      audioCtx = new AudioCtx();
      audioDest = audioCtx.createMediaStreamDestination();
      const hasSolo = project.tracks.some((t) => t.solo);

      const audibleMedia = project.mediaClips.filter((c) => {
        if (c.kind !== 'video' || c.muted || c.volume <= 0) return false;
        const tr = project.tracks.find((t) => t.id === c.trackId);
        return !tr?.muted && (!hasSolo || Boolean(tr?.solo));
      });
      const audibleAudio = project.audioClips.filter((c) => {
        if (c.muted || c.volume <= 0) return false;
        const tr = project.tracks.find((t) => t.id === c.trackId);
        return !tr?.muted && (!hasSolo || Boolean(tr?.solo));
      });

      const decodedMap = new Map<string, AudioBuffer>();
      for (const clip of [...audibleMedia, ...audibleAudio]) {
        if (decodedMap.has(clip.sourceUrl)) continue;
        try {
          const resp = await fetch(clip.sourceUrl);
          if (!resp.ok) continue;
          const arr = await resp.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(arr);
          decodedMap.set(clip.sourceUrl, decoded);
        } catch {
          /* ignore silent/no-audio clip */
        }
      }

      const baseAudioTime = audioCtx.currentTime + 0.08;
      for (const clip of [...audibleMedia, ...audibleAudio]) {
        const buffer = decodedMap.get(clip.sourceUrl);
        if (!buffer) continue;
        const src = audioCtx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = Math.max(0.25, clip.speed || 1);
        const gain = audioCtx.createGain();
        gain.gain.value = Math.max(0, Math.min(1.5, clip.volume));
        src.connect(gain);
        gain.connect(audioDest);
        const dur = Math.max(0.05, clip.outSec - clip.inSec);
        src.start(baseAudioTime + clip.startSec, clip.inSec, dur);
        audioSources.push(src);
      }
    } catch {
      /* fallback video-only export if audio context blocked */
    }
  }

  const canvasStream = canvas.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (audioDest) {
    combinedTracks.push(...audioDest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: Math.max(2, videoBitrateMbps) * 1_000_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('حدث خطأ أثناء ترميز الفيديو النهائي.'));
    };
  });

  const startMs = performance.now();
  recorder.start(250);

  const frameIntervalMs = 1000 / fps;

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const timelineSec = Math.min(durationSec, f / fps);
      exportPool.syncVideoPlayback(project, timelineSec, false);
      renderProjectFrame(ctx, width, height, project, timelineSec, exportPool);

      const elapsedMs = Math.round(performance.now() - startMs);
      onProgress?.({
        frame: f + 1,
        totalFrames,
        percent: Math.min(99, Math.round(((f + 1) / totalFrames) * 100)),
        elapsedMs,
        mimeType,
      });

      // Pace frame captures to respect target FPS & browser paint queue
      const targetElapsed = (f + 1) * frameIntervalMs;
      const waitMs = Math.max(4, Math.min(frameIntervalMs, targetElapsed - (performance.now() - startMs)));
      await sleepFrame(waitMs);
    }
  } finally {
    for (const s of audioSources) {
      try {
        s.stop();
      } catch {
        /* ignore */
      }
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    exportPool.dispose();
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
    for (const t of combinedStream.getTracks()) {
      t.stop();
    }
  }

  const blob = await stopPromise;
  const elapsedMs = Math.round(performance.now() - startMs);
  onProgress?.({
    frame: totalFrames,
    totalFrames,
    percent: 100,
    elapsedMs,
    mimeType,
  });

  const safeTitle = (project.name || 'nl_video')
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '') || 'nl_video';

  return {
    blob,
    mimeType,
    extension,
    filename: `${safeTitle}.${extension}`,
    frameCount: totalFrames,
    elapsedMs,
  };
}
