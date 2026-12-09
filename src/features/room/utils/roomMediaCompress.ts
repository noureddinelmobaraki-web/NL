import { compressCoverImageToWebp } from '../../account/utils/coverImageCompress';

const VIDEO_PASSTHROUGH_BYTES = 3 * 1024 * 1024;
const AUDIO_PASSTHROUGH_BYTES = 1.5 * 1024 * 1024;
const MAX_VIDEO_WIDTH = 720;

interface CaptureableVideoElement extends HTMLVideoElement {
  captureStream?: (frameRate?: number) => MediaStream;
  mozCaptureStream?: (frameRate?: number) => MediaStream;
}

export async function compressRoomImage(file: File): Promise<File> {
  const result = await compressCoverImageToWebp(file);
  return result.file;
}

function getPreferredVideoMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
    return 'video/webm;codecs=vp9,opus';
  }
  if (MediaRecorder.isTypeSupported('video/webm')) {
    return 'video/webm';
  }
  return '';
}

export async function compressRoomVideo(file: File): Promise<File> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    file.size <= VIDEO_PASSTHROUGH_BYTES
  ) {
    return file;
  }

  const mimeType = getPreferredVideoMime();
  if (!mimeType) return file;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video') as CaptureableVideoElement;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  let rafId = 0;
  let timeoutId: number | null = null;
  let outStream: MediaStream | null = null;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => resolve();
      const onError = () => reject(new Error('video_decode_failed'));
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
    });

    const origW = video.videoWidth || MAX_VIDEO_WIDTH;
    const origH = video.videoHeight || 405;
    const scale = origW > MAX_VIDEO_WIDTH ? MAX_VIDEO_WIDTH / origW : 1;
    const targetW = Math.max(2, Math.round((origW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((origH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof (canvas as Partial<HTMLCanvasElement>).captureStream !== 'function') {
      return file;
    }

    const canvasStream = canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    const videoStream =
      typeof video.captureStream === 'function'
        ? video.captureStream()
        : typeof video.mozCaptureStream === 'function'
          ? video.mozCaptureStream()
          : null;
    if (videoStream) {
      tracks.push(...videoStream.getAudioTracks());
    }
    outStream = new MediaStream(tracks);

    const recorder = new MediaRecorder(outStream, {
      mimeType,
      videoBitsPerSecond: 1_100_000,
      audioBitsPerSecond: 64_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const durationMs =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration * 1000
        : 15_000;
    const guardMs = Math.min(90_000, Math.max(15_000, Math.round(durationMs * 2)));

    const blob = await new Promise<Blob>((resolve, reject) => {
      let settled = false;
      const finishStop = () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };

      timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          finishStop();
          reject(new Error('video_compress_timeout'));
        }
      }, guardMs);

      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(chunks, { type: mimeType }));
      };

      recorder.onerror = () => {
        if (settled) return;
        settled = true;
        reject(new Error('video_recorder_error'));
      };

      const drawFrame = () => {
        if (video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        rafId = window.requestAnimationFrame(drawFrame);
      };

      video.addEventListener('ended', finishStop, { once: true });
      recorder.start(250);
      void video
        .play()
        .then(() => {
          drawFrame();
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            reject(new Error('video_play_blocked'));
          }
        });
    });

    if (blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'video';
    return new File([blob], `${baseName}.webm`, {
      type: 'video/webm',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (rafId) window.cancelAnimationFrame(rafId);
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    outStream?.getTracks().forEach((t) => t.stop());
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressRoomAudio(file: File): Promise<File> {
  if (
    typeof window === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    file.size <= AUDIO_PASSTHROUGH_BYTES ||
    file.type.includes('opus') ||
    file.type === 'audio/webm'
  ) {
    return file;
  }

  if (!MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
    return file;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return file;

  const audioCtx = new AudioCtx();
  let timeoutId: number | null = null;
  let source: AudioBufferSourceNode | null = null;

  try {
    const buffer = await audioCtx.decodeAudioData(await file.arrayBuffer());
    const dest = audioCtx.createMediaStreamDestination();
    source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(dest);

    const recorder = new MediaRecorder(dest.stream, {
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 64_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const guardMs = Math.min(90_000, Math.max(12_000, Math.round(buffer.duration * 1500)));

    const blob = await new Promise<Blob>((resolve, reject) => {
      let settled = false;
      timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          if (recorder.state !== 'inactive') recorder.stop();
          reject(new Error('audio_compress_timeout'));
        }
      }, guardMs);

      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(chunks, { type: 'audio/webm;codecs=opus' }));
      };

      recorder.onerror = () => {
        if (settled) return;
        settled = true;
        reject(new Error('audio_recorder_error'));
      };

      source!.onended = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };

      recorder.start(250);
      source!.start(0);
    });

    if (blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'audio';
    return new File([blob], `${baseName}.webm`, {
      type: 'audio/webm',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    try {
      source?.stop();
    } catch {
      // ignore stop error
    }
    try {
      await audioCtx.close();
    } catch {
      // ignore close error
    }
  }
}
