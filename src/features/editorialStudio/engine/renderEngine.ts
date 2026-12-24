import type { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type {
  EditorialStudioConfig,
  ExportFormat,
  HardwareProfile,
  RenderStatus,
} from '../types/editorial.types';

export interface PlaybackBridge {
  isPlaying: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (sec: number) => Promise<void> | void;
  play: () => Promise<void>;
  pause: () => void;
  getAudioStream: () => MediaStream | null;
  getDecodedAudioBuffer?: () => AudioBuffer | null;
}

export interface RenderCallbacks {
  renderFrameAt: (
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    timeSec: number,
    width: number,
    height: number
  ) => void;
  onStatus: (status: RenderStatus) => void;
  onLog: (level: 'info' | 'warn' | 'error' | 'success', msg: string) => void;
}

const PLAYBACK_LOCK_MSG = 'المرجو تشغيل الفيديو لتتم الرندرة';

function pickAvcCodecForResolution(width: number, height: number): string {
  const pixels = width * height;
  if (pixels > 2560 * 1440) return 'avc1.640033'; // High Profile Level 5.1 (4K)
  if (pixels > 1920 * 1080) return 'avc1.640032'; // High Profile Level 5.0 (1440p)
  return 'avc1.640028'; // High Profile Level 4.0 (1080p/720p)
}

export class PlaybackLockedRenderEngine {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId: number | null = null;
  private cancelled = false;
  private pausedByPlaybackLock = false;
  private active = false;
  private startedAtPerf = 0;
  private renderedFrames = 0;
  private visibilityHandler: (() => void) | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public cancel(): void {
    this.cancelled = true;
    this.cleanupLoop();
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // noop
      }
    }
    this.active = false;
  }

  public async resumePlaybackAndRender(playback: PlaybackBridge): Promise<void> {
    if (!this.active) return;
    await playback.play();
    if (this.recorder && this.recorder.state === 'paused') {
      try {
        this.recorder.resume();
      } catch {
        // noop
      }
    }
    this.pausedByPlaybackLock = false;
  }

  private resolvePipeline(
    requestedFormat: ExportFormat,
    hw: HardwareProfile
  ): {
    mode: 'mediarecorder' | 'webcodecs-mp4';
    mime: string;
    format: ExportFormat;
    fallbackNote?: string;
  } {
    if (requestedFormat === 'mp4') {
      if (hw.supportedMp4Mime) {
        return { mode: 'mediarecorder', mime: hw.supportedMp4Mime, format: 'mp4' };
      }
      if (hw.hasWebCodecsVideo && hw.supportsHardwareH264) {
        return {
          mode: 'webcodecs-mp4',
          mime: 'video/mp4;codecs=avc1,mp4a.40.2',
          format: 'mp4',
        };
      }
      if (hw.supportedWebmMime) {
        return {
          mode: 'mediarecorder',
          mime: hw.supportedWebmMime,
          format: 'webm',
          fallbackNote:
            'المتصفح الحالي لا يدعم ترميز MP4 مباشرة ولا WebCodecs H.264؛ تم التحويل تلقائياً إلى WebM بأعلى جودة دون المساس بالأبعاد.',
        };
      }
    } else if (hw.supportedWebmMime) {
      return { mode: 'mediarecorder', mime: hw.supportedWebmMime, format: 'webm' };
    } else if (hw.supportedMp4Mime) {
      return { mode: 'mediarecorder', mime: hw.supportedMp4Mime, format: 'mp4' };
    }
    return { mode: 'mediarecorder', mime: '', format: requestedFormat };
  }

  private cleanupLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private async encodeAudioBufferIntoMuxer(
    audioBuffer: AudioBuffer,
    totalDurationSec: number,
    audioBitrateKbps: number,
    muxer: Muxer<ArrayBufferTarget>,
    onLog: RenderCallbacks['onLog']
  ): Promise<void> {
    if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return;
    const sampleRate = audioBuffer.sampleRate;
    const numberOfChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
    const totalFrames = Math.min(audioBuffer.length, Math.ceil(totalDurationSec * sampleRate));
    if (totalFrames <= 0) return;

    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        sampleRate,
        numberOfChannels,
        bitrate: Math.max(128, audioBitrateKbps) * 1000,
      });
      if (!support.supported) {
        onLog('warn', 'ترميز الصوت AAC غير مدعوم عبر WebCodecs في هذا المتصفح — سيتم تصدير الفيديو بدون مسار صوتي إضافي.');
        return;
      }

      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          muxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          onLog('warn', `تعذّر ترميز مقطع صوتي AAC: ${err.message}`);
        },
      });

      audioEncoder.configure({
        codec: 'mp4a.40.2',
        sampleRate,
        numberOfChannels,
        bitrate: Math.max(128, audioBitrateKbps) * 1000,
      });

      const chunkSize = 1024 * 8;
      for (let offset = 0; offset < totalFrames; offset += chunkSize) {
        const frames = Math.min(chunkSize, totalFrames - offset);
        const planar = new Float32Array(frames * numberOfChannels);
        for (let ch = 0; ch < numberOfChannels; ch++) {
          const chData = audioBuffer.getChannelData(ch);
          planar.set(chData.subarray(offset, offset + frames), ch * frames);
        }
        const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels,
          timestamp: timestampUs,
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    } catch (err) {
      onLog('warn', `تعذّر دمج الصوت AAC عبر WebCodecs: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async runWebCodecsMp4Render(
    config: EditorialStudioConfig,
    playback: PlaybackBridge,
    callbacks: RenderCallbacks,
    targetW: number,
    targetH: number,
    totalDuration: number
  ): Promise<{ blob: Blob; filename: string; format: ExportFormat } | null> {
    const { fps, bitrateMbps, audioBitrateKbps } = config.exportConfig;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = targetW;
    exportCanvas.height = targetH;
    const exportCtx = exportCanvas.getContext('2d', {
      alpha: false,
      desynchronized: false,
      willReadFrequently: false,
    });
    if (!exportCtx) {
      this.active = false;
      throw new Error('تعذر إنشاء سياق الرسم 2D بدقة التصدير المطلوبة.');
    }

    const decodedAudio = playback.getDecodedAudioBuffer?.() ?? null;
    const hasAudioTrack = Boolean(decodedAudio && typeof AudioEncoder !== 'undefined');
    const avcCodec = pickAvcCodecForResolution(targetW, targetH);

    const { ArrayBufferTarget, Muxer } = await import('mp4-muxer');
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: targetW,
        height: targetH,
      },
      ...(hasAudioTrack && decodedAudio
        ? {
            audio: {
              codec: 'aac',
              sampleRate: decodedAudio.sampleRate,
              numberOfChannels: Math.min(2, Math.max(1, decodedAudio.numberOfChannels)),
            },
          }
        : {}),
      fastStart: 'in-memory',
    });

    let encoderError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err;
      },
    });

    const videoConfig: VideoEncoderConfig = {
      codec: avcCodec,
      width: targetW,
      height: targetH,
      bitrate: Math.round(Math.max(4, bitrateMbps) * 1_000_000),
      framerate: fps,
      hardwareAcceleration: 'prefer-hardware',
    };

    const support = await VideoEncoder.isConfigSupported(videoConfig);
    if (!support.supported) {
      videoConfig.codec = 'avc1.42E01E';
      videoConfig.hardwareAcceleration = 'no-preference';
    }
    videoEncoder.configure(videoConfig);

    await playback.seekTo(0);
    callbacks.renderFrameAt(exportCtx, exportCanvas, 0, targetW, targetH);

    try {
      await playback.play();
    } catch {
      videoEncoder.close();
      this.active = false;
      callbacks.onStatus({
        phase: 'paused_waiting_playback',
        progress: 0,
        currentTimeSec: 0,
        totalDurationSec: totalDuration,
        renderedFrames: 0,
        measuredFps: 0,
        etaSec: null,
        activeCodec: videoConfig.codec,
        activeFormat: 'mp4',
        outputWidth: targetW,
        outputHeight: targetH,
        message: PLAYBACK_LOCK_MSG,
      });
      throw new Error(PLAYBACK_LOCK_MSG);
    }

    callbacks.onLog(
      'info',
      `بدء الرندرة الفعلية عبر WebCodecs MP4: ${targetW}×${targetH} • ${fps}fps • ${bitrateMbps}Mbps • ${videoConfig.codec}`
    );

    this.startedAtPerf = performance.now();
    this.visibilityHandler = () => {
      if (document.hidden && playback.isPlaying()) {
        playback.pause();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    const frameIntervalMs = 1000 / fps;
    const frameDurationUs = Math.round(1_000_000 / fps);
    let lastDrawPerf = 0;
    let lastTimestampUs = -1;

    return new Promise((resolve, reject) => {
      const tick = (now: number) => {
        if (encoderError) {
          this.cleanupLoop();
          playback.pause();
          this.active = false;
          reject(encoderError);
          return;
        }

        if (this.cancelled) {
          this.cleanupLoop();
          try {
            videoEncoder.close();
          } catch {
            // noop
          }
          callbacks.onStatus({
            phase: 'cancelled',
            progress: 0,
            currentTimeSec: playback.getCurrentTime(),
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: 0,
            etaSec: null,
            activeCodec: videoConfig.codec,
            activeFormat: 'mp4',
            outputWidth: targetW,
            outputHeight: targetH,
            message: 'تم إيقاف الرندرة من قبل المستخدم.',
          });
          resolve(null);
          return;
        }

        const currentSec = playback.getCurrentTime();
        const isPlaying = playback.isPlaying();

        if (!isPlaying && currentSec < totalDuration - 0.05) {
          if (!this.pausedByPlaybackLock) {
            this.pausedByPlaybackLock = true;
            callbacks.onLog('warn', 'تم إيقاف التشغيل — تم تعليق الرندرة مؤقتاً بانتظار تشغيل الفيديو.');
          }
          callbacks.onStatus({
            phase: 'paused_waiting_playback',
            progress: Math.min(99, (currentSec / totalDuration) * 100),
            currentTimeSec: currentSec,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: 0,
            etaSec: null,
            activeCodec: videoConfig.codec,
            activeFormat: 'mp4',
            outputWidth: targetW,
            outputHeight: targetH,
            message: PLAYBACK_LOCK_MSG,
          });
          this.rafId = requestAnimationFrame(tick);
          return;
        }

        if (isPlaying && this.pausedByPlaybackLock) {
          this.pausedByPlaybackLock = false;
          callbacks.onLog('info', 'تم استئناف التشغيل — متابعة الرندرة...');
        }

        if (currentSec >= totalDuration) {
          this.cleanupLoop();
          playback.pause();
          callbacks.onStatus({
            phase: 'finalizing',
            progress: 99,
            currentTimeSec: totalDuration,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: fps,
            etaSec: 0,
            activeCodec: videoConfig.codec,
            activeFormat: 'mp4',
            outputWidth: targetW,
            outputHeight: targetH,
            message: 'جاري تجميع ملف MP4 النهائي ودمج الصوت بالجودة الكاملة...',
          });

          void (async () => {
            try {
              await videoEncoder.flush();
              videoEncoder.close();
              if (hasAudioTrack && decodedAudio) {
                await this.encodeAudioBufferIntoMuxer(
                  decodedAudio,
                  totalDuration,
                  audioBitrateKbps,
                  muxer,
                  callbacks.onLog
                );
              }
              muxer.finalize();
              const blob = new Blob([target.buffer], { type: 'video/mp4' });
              this.active = false;
              const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
              const filename = `nl-editorial-${targetW}x${targetH}-${fps}fps-${stamp}.mp4`;
              callbacks.onLog(
                'success',
                `اكتملت الرندرة بنجاح: ${filename} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`
              );
              callbacks.onStatus({
                phase: 'completed',
                progress: 100,
                currentTimeSec: totalDuration,
                totalDurationSec: totalDuration,
                renderedFrames: this.renderedFrames,
                measuredFps: fps,
                etaSec: 0,
                activeCodec: videoConfig.codec,
                activeFormat: 'mp4',
                outputWidth: targetW,
                outputHeight: targetH,
                message: `تم تصدير الفيديو بنجاح (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`,
              });
              resolve({ blob, filename, format: 'mp4' });
            } catch (err) {
              this.active = false;
              reject(err);
            }
          })();
          return;
        }

        if (now - lastDrawPerf >= frameIntervalMs * 0.85 && videoEncoder.encodeQueueSize < 8) {
          lastDrawPerf = now;
          callbacks.renderFrameAt(exportCtx, exportCanvas, currentSec, targetW, targetH);
          const rawUs = Math.max(0, Math.round(currentSec * 1_000_000));
          const timestampUs = Math.max(rawUs, lastTimestampUs + 1);
          lastTimestampUs = timestampUs;
          const frame = new VideoFrame(exportCanvas, {
            timestamp: timestampUs,
            duration: frameDurationUs,
          });
          const keyFrame = this.renderedFrames % (fps * 2) === 0;
          videoEncoder.encode(frame, { keyFrame });
          frame.close();
          this.renderedFrames += 1;

          const elapsedSec = Math.max(0.1, (now - this.startedAtPerf) / 1000);
          const measuredFps = Math.round((this.renderedFrames / elapsedSec) * 10) / 10;
          const remainingSec = Math.max(0, totalDuration - currentSec);

          callbacks.onStatus({
            phase: 'recording',
            progress: Math.min(99, (currentSec / totalDuration) * 100),
            currentTimeSec: currentSec,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps,
            etaSec: Math.ceil(remainingSec),
            activeCodec: videoConfig.codec,
            activeFormat: 'mp4',
            outputWidth: targetW,
            outputHeight: targetH,
            message: `جاري الرندرة MP4 (${targetW}×${targetH} @ ${fps}fps)...`,
          });
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  public async startRender(
    config: EditorialStudioConfig,
    hw: HardwareProfile,
    playback: PlaybackBridge,
    callbacks: RenderCallbacks
  ): Promise<{ blob: Blob; filename: string; format: ExportFormat } | null> {
    if (this.active) {
      throw new Error('عملية رندرة قيد التنفيذ بالفعل.');
    }

    const { width, height, fps, format, bitrateMbps, audioBitrateKbps, trialMode, trialDurationSec } =
      config.exportConfig;

    const targetW = Math.max(2, Math.floor(width / 2) * 2);
    const targetH = Math.max(2, Math.floor(height / 2) * 2);
    const totalDuration = Math.max(
      1,
      trialMode ? Math.min(playback.getDuration() || trialDurationSec, trialDurationSec) : playback.getDuration() || 30
    );

    const pipeline = this.resolvePipeline(format, hw);
    if (pipeline.fallbackNote) {
      callbacks.onLog('warn', pipeline.fallbackNote);
    }

    this.active = true;
    this.cancelled = false;
    this.pausedByPlaybackLock = false;
    this.chunks = [];
    this.renderedFrames = 0;

    callbacks.onStatus({
      phase: 'preparing',
      progress: 0,
      currentTimeSec: 0,
      totalDurationSec: totalDuration,
      renderedFrames: 0,
      measuredFps: 0,
      etaSec: null,
      activeCodec: pipeline.mime || 'browser-default',
      activeFormat: pipeline.format,
      outputWidth: targetW,
      outputHeight: targetH,
      message: `جاري تهيئة كانفاس الرندرة بدقة ${targetW}×${targetH} @ ${fps}fps...`,
    });

    if (pipeline.mode === 'webcodecs-mp4') {
      return this.runWebCodecsMp4Render(config, playback, callbacks, targetW, targetH, totalDuration);
    }

    const { mime, format: finalFormat } = pipeline;

    // Dedicated full-resolution export canvas (decoupled from preview CSS size)
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = targetW;
    exportCanvas.height = targetH;
    const exportCtx = exportCanvas.getContext('2d', {
      alpha: false,
      desynchronized: false,
      willReadFrequently: false,
    });
    if (!exportCtx) {
      this.active = false;
      throw new Error('تعذر إنشاء سياق الرسم 2D بدقة التصدير المطلوبة.');
    }

    const videoStream = exportCanvas.captureStream(fps);
    const audioStream = playback.getAudioStream();
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      combinedTracks.push(...audioStream.getAudioTracks());
    }
    const combinedStream = new MediaStream(combinedTracks);

    const videoBitsPerSecond = Math.round(Math.max(4, bitrateMbps) * 1_000_000);
    const audioBitsPerSecond = Math.round(Math.max(128, audioBitrateKbps) * 1_000);

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond,
      audioBitsPerSecond,
    };
    if (mime) {
      recorderOptions.mimeType = mime;
    }

    const recorder = new MediaRecorder(combinedStream, recorderOptions);
    this.recorder = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    await playback.seekTo(0);
    callbacks.renderFrameAt(exportCtx, exportCanvas, 0, targetW, targetH);

    try {
      await playback.play();
    } catch {
      this.active = false;
      callbacks.onStatus({
        phase: 'paused_waiting_playback',
        progress: 0,
        currentTimeSec: 0,
        totalDurationSec: totalDuration,
        renderedFrames: 0,
        measuredFps: 0,
        etaSec: null,
        activeCodec: mime || 'browser-default',
        activeFormat: finalFormat,
        outputWidth: targetW,
        outputHeight: targetH,
        message: PLAYBACK_LOCK_MSG,
      });
      throw new Error(PLAYBACK_LOCK_MSG);
    }

    callbacks.onLog(
      'info',
      `بدء الرندرة الفعلية: ${targetW}×${targetH} • ${fps}fps • ${bitrateMbps}Mbps • ${finalFormat.toUpperCase()} (${mime || 'default'})`
    );

    const stopPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = (e) => reject(new Error(`خطأ في المسجّل: ${String(e)}`));
      recorder.onstop = () => {
        const blob = new Blob(this.chunks, {
          type: mime || (finalFormat === 'mp4' ? 'video/mp4' : 'video/webm'),
        });
        resolve(blob);
      };
    });

    recorder.start(250);
    this.startedAtPerf = performance.now();

    this.visibilityHandler = () => {
      if (document.hidden && playback.isPlaying()) {
        playback.pause();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    const frameIntervalMs = 1000 / fps;
    let lastDrawPerf = 0;

    return new Promise((resolve, reject) => {
      const tick = (now: number) => {
        if (this.cancelled) {
          this.cleanupLoop();
          callbacks.onStatus({
            phase: 'cancelled',
            progress: 0,
            currentTimeSec: playback.getCurrentTime(),
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: 0,
            etaSec: null,
            activeCodec: mime || 'default',
            activeFormat: finalFormat,
            outputWidth: targetW,
            outputHeight: targetH,
            message: 'تم إيقاف الرندرة من قبل المستخدم.',
          });
          resolve(null);
          return;
        }

        const currentSec = playback.getCurrentTime();
        const isPlaying = playback.isPlaying();

        if (!isPlaying && currentSec < totalDuration - 0.05) {
          if (!this.pausedByPlaybackLock) {
            this.pausedByPlaybackLock = true;
            if (recorder.state === 'recording') {
              try {
                recorder.pause();
              } catch {
                // noop
              }
            }
            callbacks.onLog('warn', 'تم إيقاف التشغيل — تم تعليق الرندرة مؤقتاً بانتظار تشغيل الفيديو.');
          }
          callbacks.onStatus({
            phase: 'paused_waiting_playback',
            progress: Math.min(99, (currentSec / totalDuration) * 100),
            currentTimeSec: currentSec,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: 0,
            etaSec: null,
            activeCodec: mime || 'default',
            activeFormat: finalFormat,
            outputWidth: targetW,
            outputHeight: targetH,
            message: PLAYBACK_LOCK_MSG,
          });
          this.rafId = requestAnimationFrame(tick);
          return;
        }

        if (isPlaying && this.pausedByPlaybackLock) {
          this.pausedByPlaybackLock = false;
          if (recorder.state === 'paused') {
            try {
              recorder.resume();
            } catch {
              // noop
            }
          }
          callbacks.onLog('info', 'تم استئناف التشغيل — متابعة الرندرة...');
        }

        if (currentSec >= totalDuration) {
          this.cleanupLoop();
          playback.pause();
          callbacks.onStatus({
            phase: 'finalizing',
            progress: 99,
            currentTimeSec: totalDuration,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps: fps,
            etaSec: 0,
            activeCodec: mime || 'default',
            activeFormat: finalFormat,
            outputWidth: targetW,
            outputHeight: targetH,
            message: 'جاري تجميع ملف الفيديو النهائي بالجودة الكاملة...',
          });

          if (recorder.state !== 'inactive') {
            recorder.stop();
          }

          stopPromise
            .then((blob) => {
              this.active = false;
              const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
              const filename = `nl-editorial-${targetW}x${targetH}-${fps}fps-${stamp}.${finalFormat}`;
              callbacks.onLog(
                'success',
                `اكتملت الرندرة بنجاح: ${filename} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`
              );
              callbacks.onStatus({
                phase: 'completed',
                progress: 100,
                currentTimeSec: totalDuration,
                totalDurationSec: totalDuration,
                renderedFrames: this.renderedFrames,
                measuredFps: fps,
                etaSec: 0,
                activeCodec: mime || 'default',
                activeFormat: finalFormat,
                outputWidth: targetW,
                outputHeight: targetH,
                message: `تم تصدير الفيديو بنجاح (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`,
              });
              resolve({ blob, filename, format: finalFormat });
            })
            .catch((err) => {
              this.active = false;
              reject(err);
            });
          return;
        }

        if (now - lastDrawPerf >= frameIntervalMs * 0.85) {
          lastDrawPerf = now;
          callbacks.renderFrameAt(exportCtx, exportCanvas, currentSec, targetW, targetH);
          this.renderedFrames += 1;

          const elapsedSec = Math.max(0.1, (now - this.startedAtPerf) / 1000);
          const measuredFps = Math.round((this.renderedFrames / elapsedSec) * 10) / 10;
          const remainingSec = Math.max(0, totalDuration - currentSec);

          callbacks.onStatus({
            phase: 'recording',
            progress: Math.min(99, (currentSec / totalDuration) * 100),
            currentTimeSec: currentSec,
            totalDurationSec: totalDuration,
            renderedFrames: this.renderedFrames,
            measuredFps,
            etaSec: Math.ceil(remainingSec),
            activeCodec: mime || 'default',
            activeFormat: finalFormat,
            outputWidth: targetW,
            outputHeight: targetH,
            message: `جاري الرندرة (${targetW}×${targetH} @ ${fps}fps)...`,
          });
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }
}
