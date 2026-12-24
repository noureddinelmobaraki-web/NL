import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioEnergyFrame,
  EditorialStudioConfig,
  HardwareProfile,
  RenderStatus,
  TimedLine,
} from '../types/editorial.types';
import { renderStudioFrame } from '../engine/frameOrchestrator';
import { disposeAllStyleCaches } from '../styles/styleRegistry';

export interface LivePreviewCanvasProps {
  config: EditorialStudioConfig;
  lines: TimedLine[];
  coverMedia: HTMLImageElement | HTMLVideoElement | null;
  customBgImage: HTMLImageElement | null;
  overlayImage: HTMLImageElement | null;
  frameImage: HTMLImageElement | null;
  hardwareProfile: HardwareProfile | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  onSetVolume: (v: number) => void;
  getCurrentTimeSync: () => number;
  isPlayingSync: () => boolean;
  sampleAudioEnergy: () => AudioEnergyFrame;
  onTogglePlay: () => Promise<void>;
  onSeekTo: (sec: number) => void;
  renderStatus: RenderStatus;
  onResumePlaybackAndRender: () => Promise<void>;
  onLiveFpsChange?: (fps: number) => void;
  stageContainerRef: React.RefObject<HTMLDivElement | null>;
  onToggleFullscreen: () => void;
  fontReadyVersion: number;
  isVisible?: boolean;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export const LivePreviewCanvas: React.FC<LivePreviewCanvasProps> = ({
  config,
  lines,
  coverMedia,
  customBgImage,
  overlayImage,
  frameImage,
  hardwareProfile,
  isPlaying,
  currentTimeSec,
  durationSec,
  volume,
  onSetVolume,
  getCurrentTimeSync,
  isPlayingSync,
  sampleAudioEnergy,
  onTogglePlay,
  onSeekTo,
  renderStatus,
  onResumePlaybackAndRender,
  onLiveFpsChange,
  stageContainerRef,
  onToggleFullscreen,
  fontReadyVersion,
  isVisible = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeCacheRef = useRef<Map<string, unknown>>(new Map());
  const [hudPhase, setHudPhase] = useState<string>('جاهز للمعاينة');
  const [hudWord, setHudWord] = useState<string>('—');
  const [muted, setMuted] = useState(false);

  // Keep latest reactive refs so the RAF loop runs smoothly without re-binding on every prop tick
  const latestRef = useRef({
    config,
    lines,
    coverMedia,
    customBgImage,
    overlayImage,
    frameImage,
    hardwareProfile,
    durationSec,
    getCurrentTimeSync,
    isPlayingSync,
    sampleAudioEnergy,
    onLiveFpsChange,
  });
  latestRef.current = {
    config,
    lines,
    coverMedia,
    customBgImage,
    overlayImage,
    frameImage,
    hardwareProfile,
    durationSec,
    getCurrentTimeSync,
    isPlayingSync,
    sampleAudioEnergy,
    onLiveFpsChange,
  };

  // Clear cached typography sprites when fonts finish loading
  useEffect(() => {
    if (fontReadyVersion > 0) {
      disposeAllStyleCaches(runtimeCacheRef.current);
    }
  }, [fontReadyVersion]);

  // Clean up GPU/canvas caches on unmount
  useEffect(() => {
    const cache = runtimeCacheRef.current;
    return () => {
      disposeAllStyleCaches(cache);
    };
  }, []);

  // Compute preview backing canvas resolution matching exact export aspect ratio
  const previewDims = useMemo(() => {
    const ew = Math.max(160, config.exportConfig.width || 1920);
    const eh = Math.max(160, config.exportConfig.height || 1080);
    const isCompact =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 767 || Boolean(window.matchMedia?.('(pointer: coarse)').matches));
    const maxEdge = isCompact ? 720 : 1280;
    const scale = Math.min(1, maxEdge / Math.max(ew, eh));
    return {
      width: Math.max(320, Math.round((ew * scale) / 2) * 2),
      height: Math.max(180, Math.round((eh * scale) / 2) * 2),
      aspectRatio: ew / eh,
    };
  }, [config.exportConfig.width, config.exportConfig.height]);

  // Sync HTMLVideoElement cover playback with main playback engine
  useEffect(() => {
    if (!(coverMedia instanceof HTMLVideoElement)) return;
    coverMedia.playbackRate = Math.max(0.25, Math.min(2.5, config.cover.coverVideoSpeed || 1));
    if (isPlaying) {
      if (coverMedia.paused) {
        void coverMedia.play().catch(() => {});
      }
    } else if (!coverMedia.paused) {
      coverMedia.pause();
    }
  }, [coverMedia, isPlaying, config.cover.coverVideoSpeed]);

  // Draw helper
  const drawOnce = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    if (cv.width !== previewDims.width || cv.height !== previewDims.height) {
      cv.width = previewDims.width;
      cv.height = previewDims.height;
    }
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const latest = latestRef.current;
    const t = latest.getCurrentTimeSync();
    const energy = latest.sampleAudioEnergy();

    const res = renderStudioFrame({
      ctx,
      canvas: cv,
      width: cv.width,
      height: cv.height,
      timeSec: t,
      durationSec: latest.durationSec,
      config: latest.config,
      lines: latest.lines,
      coverMedia: latest.coverMedia,
      customBgImage: latest.customBgImage,
      overlayImage: latest.overlayImage,
      frameImage: latest.frameImage,
      hardwareProfile: latest.hardwareProfile,
      audioEnergy: energy,
      runtimeCache: runtimeCacheRef.current,
    });

    setHudPhase((prev) => (prev === res.activePhaseLabel ? prev : res.activePhaseLabel));
    setHudWord((prev) => (prev === res.activeWord ? prev : res.activeWord));
  };

  // Re-render immediately whenever paused settings/time/assets change
  useEffect(() => {
    if (isPlaying || !isVisible || document.hidden) return;
    drawOnce();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config,
    lines,
    coverMedia,
    customBgImage,
    overlayImage,
    frameImage,
    currentTimeSec,
    durationSec,
    previewDims.width,
    previewDims.height,
    fontReadyVersion,
    isPlaying,
    isVisible,
  ]);

  // Continuous RAF loop while playing
  useEffect(() => {
    if (!isPlaying || !isVisible) {
      latestRef.current.onLiveFpsChange?.(0);
      return undefined;
    }
    let rafId = 0;
    let frames = 0;
    let lastReport = performance.now();

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      drawOnce();
      frames++;
      if (now - lastReport >= 500) {
        const fps = Math.round((frames * 1000) / Math.max(1, now - lastReport));
        latestRef.current.onLiveFpsChange?.(fps);
        frames = 0;
        lastReport = now;
      }
      if (latestRef.current.isPlayingSync() && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        latestRef.current.onLiveFpsChange?.(0);
      } else if (!rafId && latestRef.current.isPlayingSync()) {
        lastReport = performance.now();
        frames = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isVisible, previewDims.width, previewDims.height]);

  // Quick Jump timestamps
  const jumpPoints = useMemo(() => {
    const firstStart = lines.length ? Math.max(0, lines[0].start) : config.cover.tVocalEntry || 2.4;
    const vocalEntry = config.cover.autoVocalEntry ? firstStart : config.cover.tVocalEntry || 2.4;
    const shiftDurSec = Math.max(0.2, (config.cover.shiftDurationMs || 800) / 1000);
    const shiftPoint = Math.max(0, vocalEntry - shiftDurSec * 0.6);
    const interruptLine = lines.find((l) => l.mode === 'interrupt');
    const outroStart = Math.max(
      0,
      durationSec - Math.max(1.2, config.fade.fadeOutSec || 2.6) + 0.35
    );
    return {
      shiftPoint,
      interruptPoint: interruptLine ? interruptLine.start + 0.05 : null,
      outroStart,
    };
  }, [lines, config.cover, config.fade.fadeOutSec, durationSec]);

  const isPausedWaitingPlayback = renderStatus.phase === 'paused_waiting_playback';

  return (
    <div
      ref={stageContainerRef}
      className="rounded-2xl border border-white/12 bg-[#070709] overflow-hidden flex flex-col"
    >
      {/* Viewport Stage */}
      <div className="relative w-full bg-black flex items-center justify-center p-2 sm:p-3 min-h-[260px] lg:min-h-[380px]">
        <div
          className="relative max-w-full max-h-[55dvh] lg:max-h-[62dvh] w-full flex items-center justify-center"
          style={{ aspectRatio: String(previewDims.aspectRatio) }}
        >
          <canvas
            ref={canvasRef}
            width={previewDims.width}
            height={previewDims.height}
            onClick={() => void onTogglePlay()}
            className="w-full h-full object-contain rounded-lg border border-white/10 bg-black cursor-pointer"
          />

          {/* Strict Playback-Lock Banner Overlay */}
          {isPausedWaitingPlayback && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/82 backdrop-blur-md rounded-lg p-4">
              <div className="max-w-md w-full rounded-2xl border border-white/25 bg-[#09090b] p-5 text-center space-y-4 shadow-2xl">
                <p className="text-base sm:text-lg font-extrabold text-white leading-relaxed">
                  «المرجو تشغيل الفيديو لتتم الرندرة»
                </p>
                <p className="text-xs text-neutral-400">
                  تم تعليق تسجيل الإطارات تلقائياً عند توقف التشغيل حفاظاً على تزامن الصوت والصورة دون
                  تجميد.
                </p>
                <button
                  type="button"
                  onClick={() => void onResumePlaybackAndRender()}
                  className="inline-flex items-center justify-center gap-2 w-full h-11 lg:h-10 rounded-xl bg-white text-black text-xs sm:text-sm font-bold hover:bg-neutral-200 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>تشغيل الفيديو ومتابعة الرندرة</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Transport Bar + HUD */}
      <div className="border-t border-white/10 bg-[#09090b] px-3 sm:px-4 py-3 space-y-2.5">
        {/* Scrub Slider */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void onTogglePlay()}
            className="inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-xl bg-white text-black hover:bg-neutral-200 transition-colors shrink-0 cursor-pointer"
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0.1, durationSec)}
            step={0.01}
            value={Math.min(durationSec, Math.max(0, currentTimeSec))}
            onChange={(e) => onSeekTo(Number(e.target.value))}
            className="flex-1 accent-white cursor-pointer h-1.5 bg-white/15 rounded-lg"
            aria-label="الشريط الزمني"
          />

          <div className="text-xs font-mono text-neutral-200 tabular-nums shrink-0 dir-ltr">
            {formatTimecode(currentTimeSec)} / {formatTimecode(durationSec)}
          </div>
        </div>

        {/* Quick Jumps + Volume + HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSeekTo(0)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/12 bg-black text-[11px] text-neutral-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              <SkipBack className="w-3 h-3" />
              <span>البداية</span>
            </button>
            <button
              type="button"
              onClick={() => onSeekTo(jumpPoints.shiftPoint)}
              className="px-2.5 py-1 rounded-md border border-white/12 bg-black text-[11px] text-neutral-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              الانزياح Split-Screen
            </button>
            {jumpPoints.interruptPoint !== null && (
              <button
                type="button"
                onClick={() => onSeekTo(jumpPoints.interruptPoint!)}
                className="px-2.5 py-1 rounded-md border border-white/12 bg-black text-[11px] text-neutral-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
              >
                فاصل Interrupt
              </button>
            )}
            <button
              type="button"
              onClick={() => onSeekTo(jumpPoints.outroStart)}
              className="px-2.5 py-1 rounded-md border border-white/12 bg-black text-[11px] text-neutral-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              الخاتمة Outro
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Volume control */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (muted) {
                    setMuted(false);
                    onSetVolume(volume > 0 ? volume : 0.85);
                  } else {
                    setMuted(true);
                    onSetVolume(0);
                  }
                }}
                className="text-neutral-400 hover:text-white cursor-pointer"
                aria-label="كتم الصوت"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setMuted(v === 0);
                  onSetVolume(v);
                }}
                className="w-16 accent-white cursor-pointer h-1"
                aria-label="مستوى الصوت"
              />
            </div>

            <button
              type="button"
              onClick={onToggleFullscreen}
              className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              title="ملء الشاشة"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Active Phase & Word HUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-white/8 pt-2 text-neutral-400">
          <div className="truncate">
            <span className="text-neutral-500 ml-1">الحالة:</span>
            <span className="text-neutral-200">{hudPhase}</span>
          </div>
          <div className="truncate">
            <span className="text-neutral-500 ml-1">الكلمة النشطة:</span>
            <span className="text-white font-semibold">{hudWord}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
