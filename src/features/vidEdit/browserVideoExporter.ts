/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Playback-Locked Full-Resolution In-Browser Video Export Engine for NL Vid Edit.
 * - MP4-first (H.264 / AAC) with automatic WebM (VP9 / Opus) fallback.
 * - Resolution presets up to 4K (720p, 1080p, 1440p, 4K, 9:16, 1:1) & 24/30/60 FPS.
 * - Silent full-audio mixing (embedded video audio + timeline audio tracks with fades)
 *   routed exclusively into MediaStreamAudioDestinationNode (speakers remain muted).
 * - Playback-Locked synchronization: pauses cleanly if tab becomes hidden or paused,
 *   showing «المرجو تشغيل الفيديو لتتم الرندرة» until resumed.
 */

import { MediaElementPool, renderProjectFrame } from './compositorEngine';
import { computeProjectDuration } from './motionMath';
import { getCanvasDimensions, type VidAspectRatio, type VidProjectState } from './vidEdit.types';

export type ExportResolutionPreset = 'project' | '720p' | '1080p' | '1440p' | '4k' | '9:16' | '1:1';
export type ExportFormatPreference = 'mp4' | 'webm';
export type ExportFpsOption = 24 | 30 | 60;
export type ExportQualityTierId = 'balanced' | 'high' | 'studio' | 'master';

export const PLAYBACK_LOCK_MESSAGE = 'المرجو تشغيل الفيديو لتتم الرندرة';

export interface ExportQualityTierSpec {
  id: ExportQualityTierId;
  labelAr: string;
  videoBitrateMbps: number;
  audioBitrateKbps: number;
}

export const EXPORT_QUALITY_TIERS: readonly ExportQualityTierSpec[] = [
  { id: 'balanced', labelAr: 'متوازن (8M)', videoBitrateMbps: 8, audioBitrateKbps: 192 },
  { id: 'high', labelAr: 'عالي (16M)', videoBitrateMbps: 16, audioBitrateKbps: 192 },
  { id: 'studio', labelAr: 'استوديو (28M)', videoBitrateMbps: 28, audioBitrateKbps: 192 },
  { id: 'master', labelAr: 'ماستر (45M)', videoBitrateMbps: 45, audioBitrateKbps: 192 },
];

export const EXPORT_RESOLUTION_OPTIONS: ReadonlyArray<{
  id: ExportResolutionPreset;
  labelAr: string;
  dimsLabel: string;
}> = [
  { id: '720p', labelAr: '720p HD', dimsLabel: '1280×720' },
  { id: '1080p', labelAr: '1080p Full HD', dimsLabel: '1920×1080' },
  { id: '1440p', labelAr: '1440p 2K', dimsLabel: '2560×1440' },
  { id: '4k', labelAr: '4K UHD', dimsLabel: '3840×2160' },
  { id: '9:16', labelAr: '9:16 عمودي', dimsLabel: '1080×1920' },
  { id: '1:1', labelAr: '1:1 مربع', dimsLabel: '1080×1080' },
];

export function resolveExportDimensions(
  preset: ExportResolutionPreset,
  projectAspectRatio: VidAspectRatio,
): { width: number; height: number } {
  switch (preset) {
    case '720p':
      return { width: 1280, height: 720 };
    case '1080p':
      return { width: 1920, height: 1080 };
    case '1440p':
      return { width: 2560, height: 1440 };
    case '4k':
      return { width: 3840, height: 2160 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case 'project':
    default:
      return getCanvasDimensions(projectAspectRatio);
  }
}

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
  currentFps: number;
  etaSec: number;
  mimeType: string;
  width: number;
  height: number;
  pausedByLock?: boolean;
  lockMessage?: string;
}

export interface ExportControllerHandle {
  pause: () => void;
  resume: () => void;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  filename: string;
  frameCount: number;
  elapsedMs: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
}

interface MimeCandidate {
  mimeType: string;
  extension: 'mp4' | 'webm';
}

export function selectOrderedVideoMimeCandidates(
  hasAudio: boolean,
  isTypeSupported?: (mime: string) => boolean,
  preferredFormat: ExportFormatPreference = 'mp4',
): MimeCandidate[] {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : () => false);

  const mp4Candidates: MimeCandidate[] = hasAudio
    ? [
        { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=h264,aac', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.640028', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.640028,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
        { mimeType: 'video/mp4', extension: 'mp4' },
      ];

  const webmCandidates: MimeCandidate[] = hasAudio
    ? [
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
      ]
    : [
        { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
      ];

  const ordered =
    preferredFormat === 'webm'
      ? [...webmCandidates, ...mp4Candidates]
      : [...mp4Candidates, ...webmCandidates];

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
  return preferredFormat === 'mp4'
    ? [{ mimeType: 'video/mp4', extension: 'mp4' }, { mimeType: 'video/webm', extension: 'webm' }]
    : [{ mimeType: 'video/webm', extension: 'webm' }];
}

export function selectSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean,
  preferredFormat: ExportFormatPreference = 'mp4',
): { mimeType: string; extension: 'mp4' | 'webm' } {
  const candidates = selectOrderedVideoMimeCandidates(true, isTypeSupported, preferredFormat);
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

  const { mimeType, extension } = selectSupportedVideoMimeType(undefined, 'mp4');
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
 * Waits for every active video element on the given timeline timestamp to complete
 * its seek before compositing onto the export canvas.
 */
export async function awaitSeekVideoElements(
  exportPool: MediaElementPool,
  project: VidProjectState,
  timelineSec: number,
  timeoutMs = 450,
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
  fadeInSec: number;
  fadeOutSec: number;
}

export interface ExportProjectOptions {
  project: VidProjectState;
  resolutionPreset?: ExportResolutionPreset;
  fps?: ExportFpsOption;
  format?: ExportFormatPreference;
  videoBitrateMbps?: number;
  audioBitrateKbps?: number;
  onProgress?: (info: ExportProgressInfo) => void;
  onPlaybackLockChange?: (paused: boolean, message: string) => void;
  onControllerReady?: (ctrl: ExportControllerHandle) => void;
  signal?: AbortSignal;
}

export async function exportProjectInBrowser(
  options: ExportProjectOptions,
): Promise<ExportVideoResult> {
  const {
    project,
    resolutionPreset = 'project',
    fps = project.fps as ExportFpsOption,
    format = 'mp4',
    videoBitrateMbps = 16,
    audioBitrateKbps = 192,
    onProgress,
    onPlaybackLockChange,
    onControllerReady,
    signal,
  } = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('المتصفح الحالي لا يدعم تصدير الفيديو المباشر (MediaRecorder).');
  }

  const { width, height } = resolveExportDimensions(resolutionPreset, project.aspectRatio);
  const safeFps = fps === 24 || fps === 60 ? fps : 30;
  const durationSec = Math.max(0.2, computeProjectDuration(project));
  const totalFrames = Math.max(1, Math.ceil(durationSec * safeFps));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('تعذّر تهيئة لوحة الرسم للتصدير.');
  }

  const exportPool = new MediaElementPool();

  // Silent full-audio mixing graph: routes exclusively to MediaStreamAudioDestinationNode
  // (NEVER connected to audioCtx.destination so speakers stay completely quiet during export)
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let activeAudioSources: AudioBufferSourceNode[] = [];
  const scheduledAudioJobs: ScheduledAudioClipJob[] = [];
  const fallbackLiveVideoAudioUrls = new Set<string>();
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
        const failedDecodeUrls = new Set<string>();

        for (const clip of [...audibleMedia, ...audibleAudio]) {
          if (signal?.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          if (decodedMap.has(clip.sourceUrl) || failedDecodeUrls.has(clip.sourceUrl)) continue;
          try {
            const resp = await fetch(clip.sourceUrl);
            if (!resp.ok) {
              failedDecodeUrls.add(clip.sourceUrl);
              continue;
            }
            const arr = await resp.arrayBuffer();
            const decoded = await audioCtx.decodeAudioData(arr.slice(0));
            decodedMap.set(clip.sourceUrl, decoded);
          } catch {
            failedDecodeUrls.add(clip.sourceUrl);
          }
        }

        for (const clip of audibleMedia) {
          const buffer = decodedMap.get(clip.sourceUrl);
          if (buffer) {
            scheduledAudioJobs.push({
              buffer,
              startSec: Math.max(0, clip.startSec),
              inSec: Math.max(0, clip.inSec),
              durationSec: Math.max(0.05, clip.durationSec),
              speed: Math.max(0.25, clip.speed || 1),
              volume: Math.max(0, Math.min(1.5, clip.volume)),
              fadeInSec: 0,
              fadeOutSec: 0,
            });
          } else if (!fallbackLiveVideoAudioUrls.has(clip.sourceUrl)) {
            // Fallback for container codecs decodeAudioData cannot decode:
            // route HTMLVideoElement silently into audioDest (NOT speakers)
            try {
              const vid = exportPool.getVideo(clip.sourceUrl);
              const node = audioCtx.createMediaElementSource(vid);
              const gain = audioCtx.createGain();
              gain.gain.value = Math.max(0, Math.min(1.5, clip.volume));
              node.connect(gain);
              gain.connect(audioDest);
              fallbackLiveVideoAudioUrls.add(clip.sourceUrl);
            } catch {
              /* ignore silent/no-audio video */
            }
          }
        }

        for (const aClip of audibleAudio) {
          const buffer = decodedMap.get(aClip.sourceUrl);
          if (!buffer) continue;
          scheduledAudioJobs.push({
            buffer,
            startSec: Math.max(0, aClip.startSec),
            inSec: Math.max(0, aClip.inSec),
            durationSec: Math.max(0.05, aClip.durationSec),
            speed: Math.max(0.25, aClip.speed || 1),
            volume: Math.max(0, Math.min(1.5, aClip.volume)),
            fadeInSec: Math.max(0, aClip.fadeInSec || 0),
            fadeOutSec: Math.max(0, aClip.fadeOutSec || 0),
          });
        }

        hasAudibleAudio =
          (scheduledAudioJobs.length > 0 || fallbackLiveVideoAudioUrls.size > 0) &&
          audioCtx.state === 'running';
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

  const stopScheduledAudio = () => {
    for (const src of activeAudioSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        /* ignore */
      }
    }
    activeAudioSources = [];
  };

  const scheduleRemainingAudioFrom = (timelineOffsetSec: number) => {
    stopScheduledAudio();
    if (!hasAudibleAudio || !audioCtx || !audioDest || scheduledAudioJobs.length === 0) return;

    const baseCtxTime = audioCtx.currentTime + 0.02;
    for (const job of scheduledAudioJobs) {
      const clipEndSec = job.startSec + job.durationSec;
      if (clipEndSec <= timelineOffsetSec + 0.01) continue;

      try {
        const src = audioCtx.createBufferSource();
        src.buffer = job.buffer;
        src.playbackRate.value = job.speed;

        const gain = audioCtx.createGain();
        const playedInClip = Math.max(0, timelineOffsetSec - job.startSec);
        const startDelay = Math.max(0, job.startSec - timelineOffsetSec);
        const remainingTimelineDur = Math.max(0.02, job.durationSec - playedInClip);
        const bufferOffset = Math.max(
          0,
          Math.min(job.buffer.duration - 0.02, job.inSec + playedInClip * job.speed),
        );
        const bufferPlayDur = Math.max(
          0.02,
          Math.min(job.buffer.duration - bufferOffset, remainingTimelineDur * job.speed),
        );

        const whenStart = baseCtxTime + startDelay;
        const whenEnd = whenStart + remainingTimelineDur;

        // Apply fade-in / fade-out envelopes accurately
        if (job.fadeInSec > 0 && playedInClip < job.fadeInSec) {
          const initRatio = Math.max(0.001, playedInClip / job.fadeInSec);
          const fadeInEnd = whenStart + (job.fadeInSec - playedInClip);
          gain.gain.setValueAtTime(job.volume * initRatio, whenStart);
          gain.gain.linearRampToValueAtTime(job.volume, Math.min(whenEnd, fadeInEnd));
        } else {
          gain.gain.setValueAtTime(job.volume, whenStart);
        }

        if (job.fadeOutSec > 0) {
          const fadeOutStartTimeline = job.durationSec - job.fadeOutSec;
          if (playedInClip < job.durationSec) {
            const fadeOutStartCtx =
              whenStart + Math.max(0, fadeOutStartTimeline - playedInClip);
            if (fadeOutStartCtx > whenStart) {
              gain.gain.setValueAtTime(job.volume, fadeOutStartCtx);
            }
            gain.gain.linearRampToValueAtTime(0.0001, whenEnd);
          }
        }

        src.connect(gain);
        gain.connect(audioDest);
        src.start(whenStart, bufferOffset, bufferPlayDur);
        activeAudioSources.push(src);
      } catch {
        /* ignore individual audio clip failure */
      }
    }
  };

  // Paint frame 0 before starting captureStream so the first frame is crisp and non-black
  await awaitSeekVideoElements(exportPool, project, 0, 500);
  renderProjectFrame(ctx, width, height, project, 0, exportPool);

  const canvasStream = canvas.captureStream(safeFps);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (hasAudibleAudio && audioDest) {
    combinedTracks.push(...audioDest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);

  const mimeCandidates = selectOrderedVideoMimeCandidates(hasAudibleAudio, undefined, format);
  const targetVideoBitrate = Math.max(4, videoBitrateMbps) * 1_000_000;
  const targetAudioBitrate = Math.max(96, audioBitrateKbps) * 1_000;
  const chunks: BlobPart[] = [];

  let recorder: MediaRecorder | null = null;
  let activeMimeType = mimeCandidates[0]?.mimeType || 'video/mp4';
  let activeExtension: 'mp4' | 'webm' = mimeCandidates[0]?.extension || 'mp4';
  let lastRecorderError: unknown = null;

  const stopPromiseHolder: { promise: Promise<Blob> | null } = { promise: null };

  const tryStartWithCandidate = (cand: MimeCandidate | null): boolean => {
    try {
      const recOpts: MediaRecorderOptions = cand
        ? {
            mimeType: cand.mimeType,
            videoBitsPerSecond: targetVideoBitrate,
            ...(hasAudibleAudio ? { audioBitsPerSecond: targetAudioBitrate } : {}),
          }
        : {
            videoBitsPerSecond: targetVideoBitrate,
          };
      const rec = new MediaRecorder(combinedStream, recOpts);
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

  // Playback-Lock state management (pauses on tab hidden or manual pause)
  let pausedByLock = false;
  let resumeResolver: (() => void) | null = null;
  let timelineSec = 0;

  const enterPlaybackLock = () => {
    if (pausedByLock) return;
    pausedByLock = true;
    exportPool.pauseAll();
    stopScheduledAudio();
    if (activeRecorder.state === 'recording') {
      try {
        activeRecorder.pause();
      } catch {
        /* ignore if browser does not support pause */
      }
    }
    onPlaybackLockChange?.(true, PLAYBACK_LOCK_MESSAGE);
  };

  const exitPlaybackLock = () => {
    if (!pausedByLock) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    pausedByLock = false;
    if (activeRecorder.state === 'paused') {
      try {
        activeRecorder.resume();
      } catch {
        /* ignore */
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    scheduleRemainingAudioFrom(timelineSec);
    exportPool.syncVideoPlayback(project, timelineSec, true, {
      forceMute: true,
      unmutedVideoUrls: fallbackLiveVideoAudioUrls,
    });
    onPlaybackLockChange?.(false, '');
    if (resumeResolver) {
      const fn = resumeResolver;
      resumeResolver = null;
      fn();
    }
  };

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) {
      enterPlaybackLock();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  onControllerReady?.({
    pause: enterPlaybackLock,
    resume: exitPlaybackLock,
  });

  // Start synchronized silent audio & live playback-locked videos right with recorder.start()
  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  scheduleRemainingAudioFrom(0);
  exportPool.syncVideoPlayback(project, 0, true, {
    forceMute: true,
    unmutedVideoUrls: fallbackLiveVideoAudioUrls,
  });

  const exportStartWallMs = performance.now();
  let accumulatedActiveMs = 0;
  let lastTickMs = exportStartWallMs;
  let renderedFrames = 0;
  let fpsWindowStart = exportStartWallMs;
  let fpsWindowFrames = 0;
  let currentFps = safeFps;
  const frameIntervalMs = 1000 / safeFps;

  const waitUntilResumedOrAborted = () =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const onAbort = () => {
        resumeResolver = null;
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      resumeResolver = () => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      };
    });

  const waitNextFrameTick = () =>
    new Promise<void>((resolve) => {
      const delay = Math.max(4, Math.min(frameIntervalMs, Math.round(frameIntervalMs * 0.92)));
      window.setTimeout(resolve, delay);
    });

  try {
    while (timelineSec < durationSec) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      if (typeof document !== 'undefined' && document.hidden && !pausedByLock) {
        enterPlaybackLock();
      }

      if (pausedByLock) {
        onProgress?.({
          frame: Math.min(totalFrames, Math.max(1, renderedFrames)),
          totalFrames,
          percent: Math.min(99, Math.round((timelineSec / durationSec) * 100)),
          elapsedMs: Math.round(accumulatedActiveMs),
          currentFps: 0,
          etaSec: Math.max(0, Math.round(durationSec - timelineSec)),
          mimeType: activeMimeType,
          width,
          height,
          pausedByLock: true,
          lockMessage: PLAYBACK_LOCK_MESSAGE,
        });
        await waitUntilResumedOrAborted();
        lastTickMs = performance.now();
        fpsWindowStart = lastTickMs;
        fpsWindowFrames = 0;
        continue;
      }

      const now = performance.now();
      const dtMs = Math.min(80, Math.max(0, now - lastTickMs));
      lastTickMs = now;
      accumulatedActiveMs += dtMs;
      timelineSec = Math.min(durationSec, accumulatedActiveMs / 1000);

      exportPool.syncVideoPlayback(project, timelineSec, true, {
        forceMute: true,
        unmutedVideoUrls: fallbackLiveVideoAudioUrls,
      });
      renderProjectFrame(ctx, width, height, project, timelineSec, exportPool);
      renderedFrames += 1;
      fpsWindowFrames += 1;

      const fpsElapsed = now - fpsWindowStart;
      if (fpsElapsed >= 500) {
        currentFps = Math.round((fpsWindowFrames * 1000) / fpsElapsed);
        fpsWindowStart = now;
        fpsWindowFrames = 0;
      }

      const remainingSec = Math.max(0, durationSec - timelineSec);
      const frameIndex = Math.min(totalFrames, Math.max(1, Math.round(timelineSec * safeFps)));

      onProgress?.({
        frame: frameIndex,
        totalFrames,
        percent: Math.min(99, Math.round((timelineSec / durationSec) * 100)),
        elapsedMs: Math.round(accumulatedActiveMs),
        currentFps,
        etaSec: Math.ceil(remainingSec),
        mimeType: activeMimeType,
        width,
        height,
        pausedByLock: false,
      });

      if (timelineSec >= durationSec) break;
      await waitNextFrameTick();
    }

    // Paint final closing frame cleanly
    renderProjectFrame(ctx, width, height, project, durationSec, exportPool);
  } finally {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    stopScheduledAudio();
    exportPool.pauseAll();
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
    throw new Error('فشل تسجيل إطارات الفيديو النهائي — جرّب متصفحاً آخر أو دقة أقل.');
  }

  const elapsedMs = Math.round(accumulatedActiveMs);
  onProgress?.({
    frame: totalFrames,
    totalFrames,
    percent: 100,
    elapsedMs,
    currentFps: safeFps,
    etaSec: 0,
    mimeType: activeMimeType,
    width,
    height,
    pausedByLock: false,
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
    filename: `${safeTitle}_${width}x${height}_${safeFps}fps.${activeExtension}`,
    frameCount: totalFrames,
    elapsedMs,
    width,
    height,
    fps: safeFps,
    hasAudio: hasAudibleAudio,
  };
}
