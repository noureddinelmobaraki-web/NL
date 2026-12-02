/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hardware-Adaptive In-Browser Video Export Engine for NL Vid Edit.
 * Awaits real video `seeked` events before every frame composite, resumes AudioContext
 * safely, only attaches audio tracks when audible clips exist, starts scheduled audio
 * synchronized with `recorder.start()`, and uses a resilient MediaRecorder codec ladder.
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

interface MimeCandidate {
  mimeType: string;
  extension: 'mp4' | 'webm';
}

export function selectOrderedVideoMimeCandidates(
  hasAudio: boolean,
  isTypeSupported?: (mime: string) => boolean,
): MimeCandidate[] {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : () => false);

  // Ordered for canvas.captureStream() reliability: WebM VP9/VP8 first, MP4/H.264 fallback
  const ordered: MimeCandidate[] = hasAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=h264,aac', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
        { mimeType: 'video/webm', extension: 'webm' },
      ]
    : [
        { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
        { mimeType: 'video/webm', extension: 'webm' },
      ];

  const supported = ordered.filter((cand) => {
    try {
      return checker(cand.mimeType);
    } catch {
      return false;
    }
  });

  if (supported.length > 0) {
    return supported;
  }
  return [{ mimeType: 'video/webm', extension: 'webm' }];
}

export function selectSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean,
): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates = selectOrderedVideoMimeCandidates(true, isTypeSupported);
  return candidates[0];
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

function seekSingleVideoElement(
  video: HTMLVideoElement,
  targetTime: number,
  timeoutMs: number,
): Promise<void> {
  const clampedTarget =
    Number.isFinite(video.duration) && video.duration > 0
      ? Math.max(0, Math.min(video.duration - 0.005, targetTime))
      : Math.max(0, targetTime);

  if (!video.paused) {
    try {
      video.pause();
    } catch {
      /* ignore */
    }
  }

  if (Math.abs(video.currentTime - clampedTarget) < 0.015 && video.readyState >= 2) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', finish);
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('error', finish);
      resolve();
    };

    const onLoadedData = () => {
      if (Math.abs(video.currentTime - clampedTarget) < 0.015) {
        finish();
        return;
      }
      try {
        video.currentTime = clampedTarget;
      } catch {
        finish();
      }
    };

    const timer = window.setTimeout(finish, timeoutMs);
    video.addEventListener('seeked', finish, { once: true });
    video.addEventListener('error', finish, { once: true });

    if (video.readyState < 1) {
      video.addEventListener('loadeddata', onLoadedData, { once: true });
    }

    try {
      video.currentTime = clampedTarget;
    } catch {
      if (video.readyState >= 2) {
        finish();
      }
    }
  });
}

/**
 * Waits for every active video element on the current timeline frame to complete
 * its seek before compositing onto the export canvas (with a 350ms failsafe timeout).
 */
export async function awaitSeekVideoElements(
  exportPool: MediaElementPool,
  project: VidProjectState,
  timelineSec: number,
  timeoutMs = 350,
): Promise<void> {
  const tasks: Promise<void>[] = [];
  const seenUrls = new Set<string>();

  for (const clip of project.mediaClips) {
    if (clip.kind !== 'video') continue;
    const inRange =
      timelineSec >= clip.startSec && timelineSec <= clip.startSec + clip.durationSec;
    if (!inRange || seenUrls.has(clip.sourceUrl)) continue;
    seenUrls.add(clip.sourceUrl);

    const video = exportPool.getVideo(clip.sourceUrl);
    const speed = Math.max(0.25, clip.speed || 1);
    const targetTime = Math.max(0, clip.inSec + (timelineSec - clip.startSec) * speed);
    tasks.push(seekSingleVideoElement(video, targetTime, timeoutMs));
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

interface ScheduledAudioClipJob {
  buffer: AudioBuffer;
  startSec: number;
  inSec: number;
  durationSec: number;
  speed: number;
  volume: number;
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

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذّر تهيئة لوحة الرسم للتصدير.');
  }

  const exportPool = new MediaElementPool();

  // Prepare & decode audible timeline audio/video clips first; schedule playback right when recorder.start() fires
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const audioSources: AudioBufferSourceNode[] = [];
  const scheduledAudioJobs: ScheduledAudioClipJob[] = [];
  let hasAudibleAudio = false;

  if (AudioCtx) {
    try {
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

      if (audibleMedia.length > 0 || audibleAudio.length > 0) {
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        audioDest = audioCtx.createMediaStreamDestination();

        const decodedMap = new Map<string, AudioBuffer>();
        for (const clip of [...audibleMedia, ...audibleAudio]) {
          if (signal?.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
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

        for (const clip of [...audibleMedia, ...audibleAudio]) {
          const buffer = decodedMap.get(clip.sourceUrl);
          if (!buffer) continue;
          scheduledAudioJobs.push({
            buffer,
            startSec: Math.max(0, clip.startSec),
            inSec: Math.max(0, clip.inSec),
            durationSec: Math.max(0.05, clip.outSec - clip.inSec),
            speed: Math.max(0.25, clip.speed || 1),
            volume: Math.max(0, Math.min(1.5, clip.volume)),
          });
        }

        hasAudibleAudio = scheduledAudioJobs.length > 0 && audioCtx.state === 'running';
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        exportPool.dispose();
        if (audioCtx) await audioCtx.close().catch(() => {});
        throw err;
      }
      hasAudibleAudio = false;
    }
  }

  // Paint frame 0 before starting captureStream so the first video frame is immediately populated
  await awaitSeekVideoElements(exportPool, project, 0, 350);
  renderProjectFrame(ctx, width, height, project, 0, exportPool);

  const canvasStream = canvas.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (hasAudibleAudio && audioDest) {
    combinedTracks.push(...audioDest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const mimeCandidates = selectOrderedVideoMimeCandidates(hasAudibleAudio);
  const targetBitrate = Math.max(2, videoBitrateMbps) * 1_000_000;
  const chunks: BlobPart[] = [];

  let recorder: MediaRecorder | null = null;
  let activeMimeType = mimeCandidates[0]?.mimeType || 'video/webm';
  let activeExtension: 'mp4' | 'webm' = mimeCandidates[0]?.extension || 'webm';
  let lastRecorderError: unknown = null;

  const stopPromiseHolder: {
    promise: Promise<Blob> | null;
  } = { promise: null };

  // Try each supported codec in order, falling back cleanly if constructor or start() rejects
  const tryStartWithCandidate = (cand: MimeCandidate | null): boolean => {
    try {
      const rec = cand
        ? new MediaRecorder(combinedStream, {
            mimeType: cand.mimeType,
            videoBitsPerSecond: targetBitrate,
          })
        : new MediaRecorder(combinedStream);

      const resolvedMime = rec.mimeType || cand?.mimeType || 'video/webm';
      const resolvedExt: 'mp4' | 'webm' = resolvedMime.startsWith('video/mp4') ? 'mp4' : 'webm';

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      stopPromiseHolder.promise = new Promise<Blob>((resolve, reject) => {
        rec.onstop = () => {
          resolve(new Blob(chunks, { type: resolvedMime }));
        };
        rec.onerror = () => {
          reject(new Error('حدث خطأ أثناء ترميز الفيديو النهائي.'));
        };
      });

      rec.start(250);
      recorder = rec;
      activeMimeType = resolvedMime;
      activeExtension = resolvedExt;
      return true;
    } catch (err) {
      lastRecorderError = err;
      return false;
    }
  };

  for (const cand of mimeCandidates) {
    if (tryStartWithCandidate(cand)) break;
  }
  if (!recorder) {
    tryStartWithCandidate(null);
  }

  if (!recorder || !stopPromiseHolder.promise) {
    exportPool.dispose();
    if (audioCtx) await audioCtx.close().catch(() => {});
    for (const t of combinedStream.getTracks()) t.stop();
    throw new Error(
      `تعذّر بدء مسجّل الفيديو في المتصفح: ${
        lastRecorderError instanceof Error ? lastRecorderError.message : 'صيغة غير مدعومة'
      }`,
    );
  }

  const activeRecorder: MediaRecorder = recorder;
  const stopPromise: Promise<Blob> = stopPromiseHolder.promise;

  // Start scheduled audio sources RIGHT when recorder.start() begins so audio & video stay in lockstep
  if (hasAudibleAudio && audioCtx && audioDest) {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }
    const baseAudioTime = audioCtx.currentTime + 0.04;
    for (const job of scheduledAudioJobs) {
      try {
        const src = audioCtx.createBufferSource();
        src.buffer = job.buffer;
        src.playbackRate.value = job.speed;
        const gain = audioCtx.createGain();
        gain.gain.value = job.volume;
        src.connect(gain);
        gain.connect(audioDest);
        src.start(baseAudioTime + job.startSec, job.inSec, job.durationSec);
        audioSources.push(src);
      } catch {
        /* ignore individual audio clip failure */
      }
    }
  }

  const startMs = performance.now();
  const frameIntervalMs = 1000 / fps;

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const timelineSec = Math.min(durationSec, f / fps);
      await awaitSeekVideoElements(exportPool, project, timelineSec, 350);
      renderProjectFrame(ctx, width, height, project, timelineSec, exportPool);

      const elapsedMs = Math.round(performance.now() - startMs);
      onProgress?.({
        frame: f + 1,
        totalFrames,
        percent: Math.min(99, Math.round(((f + 1) / totalFrames) * 100)),
        elapsedMs,
        mimeType: activeMimeType,
      });

      // Pace frame captures to respect target FPS & browser paint queue
      const targetElapsed = (f + 1) * frameIntervalMs;
      const waitMs = Math.max(
        4,
        Math.min(frameIntervalMs, targetElapsed - (performance.now() - startMs)),
      );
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
    if (activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch {
        /* ignore */
      }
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
  if (chunks.length === 0 || blob.size === 0) {
    throw new Error('فشل تسجيل إطارات الفيديو النهائي — جرّب متصفحاً آخر أو قلل معدل الإطارات.');
  }

  const elapsedMs = Math.round(performance.now() - startMs);
  onProgress?.({
    frame: totalFrames,
    totalFrames,
    percent: 100,
    elapsedMs,
    mimeType: activeMimeType,
  });

  const safeTitle =
    (project.name || 'nl_video')
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '') || 'nl_video';

  return {
    blob,
    mimeType: activeMimeType,
    extension: activeExtension,
    filename: `${safeTitle}.${activeExtension}`,
    frameCount: totalFrames,
    elapsedMs,
  };
}
