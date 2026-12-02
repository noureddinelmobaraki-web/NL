import { useCallback, useRef, useState } from 'react';
import { PlaybackLockedRenderEngine, type PlaybackBridge } from '../engine/renderEngine';
import type {
  EditorialStudioConfig,
  HardwareProfile,
  RenderStatus,
  StudioLogEntry,
} from '../types/editorial.types';

const INITIAL_RENDER_STATUS: RenderStatus = {
  phase: 'idle',
  progress: 0,
  currentTimeSec: 0,
  totalDurationSec: 0,
  renderedFrames: 0,
  measuredFps: 0,
  etaSec: null,
  activeCodec: '',
  activeFormat: 'mp4',
  outputWidth: 1920,
  outputHeight: 1080,
  message: 'جاهز للرندرة والتصدير بالجودة الكاملة.',
};

function makeLogEntry(level: StudioLogEntry['level'], message: string): StudioLogEntry {
  const now = new Date();
  const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ts,
    level,
    message,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function useRenderController() {
  const engineRef = useRef<PlaybackLockedRenderEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new PlaybackLockedRenderEngine();
  }

  const [status, setStatus] = useState<RenderStatus>(INITIAL_RENDER_STATUS);
  const [logs, setLogs] = useState<StudioLogEntry[]>(() => [
    makeLogEntry('info', 'تمت تهيئة محرك الرندرة المقفل بالتشغيل بنجاح.'),
  ]);
  const [lastExport, setLastExport] = useState<{ filename: string; sizeMb: number; url: string } | null>(
    null
  );

  const appendLog = useCallback((level: StudioLogEntry['level'], message: string) => {
    setLogs((prev) => [...prev.slice(-199), makeLogEntry(level, message)]);
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  const startRender = useCallback(
    async (
      config: EditorialStudioConfig,
      hw: HardwareProfile | null,
      playback: PlaybackBridge,
      renderFrameAt: (
        ctx: CanvasRenderingContext2D,
        canvas: HTMLCanvasElement,
        timeSec: number,
        width: number,
        height: number
      ) => void,
      overrideTrialMode?: boolean
    ) => {
      const engine = engineRef.current;
      if (!engine || engine.isActive()) return;

      const effectiveHw: HardwareProfile = hw ?? {
        cpuCores: 4,
        deviceMemoryGb: null,
        gpuVendor: 'Browser',
        gpuRenderer: 'Default',
        hasWebGL2: false,
        hasWebGL1: true,
        maxTextureSize: 4096,
        hasWebCodecsVideo: false,
        hasWebCodecsAudio: false,
        supportsHardwareH264: false,
        supportedMp4Mime: null,
        supportedWebmMime: 'video/webm;codecs=vp9,opus',
        recommendedPipeline: 'mediarecorder-webm',
        tier: 'medium',
        maxSafeResolution: { width: 1920, height: 1080 },
        browserSummary: 'Browser',
      };

      const effectiveConfig: EditorialStudioConfig =
        overrideTrialMode === undefined
          ? config
          : {
              ...config,
              exportConfig: {
                ...config.exportConfig,
                trialMode: overrideTrialMode,
              },
            };

      try {
        const result = await engine.startRender(effectiveConfig, effectiveHw, playback, {
          renderFrameAt,
          onStatus: (next) => setStatus(next),
          onLog: appendLog,
        });
        if (result) {
          triggerBlobDownload(result.blob, result.filename);
          const url = URL.createObjectURL(result.blob);
          setLastExport((prev) => {
            if (prev?.url) URL.revokeObjectURL(prev.url);
            return {
              filename: result.filename,
              sizeMb: Number((result.blob.size / (1024 * 1024)).toFixed(2)),
              url,
            };
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog('error', `تعذّرت الرندرة: ${msg}`);
        setStatus((prev) => ({
          ...prev,
          phase: msg.includes('المرجو تشغيل الفيديو') ? 'paused_waiting_playback' : 'error',
          message: msg,
          errorDetail: msg,
        }));
      }
    },
    [appendLog]
  );

  const resumeRender = useCallback(
    async (playback: PlaybackBridge) => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        await engine.resumePlaybackAndRender(playback);
      } catch (err) {
        appendLog('error', `تعذّر استئناف التشغيل: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [appendLog]
  );

  const cancelRender = useCallback(() => {
    engineRef.current?.cancel();
    appendLog('warn', 'تم طلب إيقاف الرندرة.');
  }, [appendLog]);

  return {
    status,
    logs,
    lastExport,
    appendLog,
    clearLogs,
    startRender,
    resumeRender,
    cancelRender,
    isRendering:
      status.phase === 'preparing' ||
      status.phase === 'recording' ||
      status.phase === 'paused_waiting_playback' ||
      status.phase === 'finalizing',
  };
}
