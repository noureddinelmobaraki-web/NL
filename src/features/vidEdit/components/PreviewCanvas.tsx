/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Interactive Real-Time Preview Viewport & Transport Bar for NL Vid Edit.
 * Supports 9:16 / 16:9 / 1:1 scaling, live object-track overlays, and click-drag ROI box drawing.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Focus,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { renderProjectFrame, type MediaElementPool } from '../compositorEngine';
import { interpolateTrackPoint } from '../motionMath';
import type { NormalizedBox } from '../objectTracker2d';
import {
  getCanvasDimensions,
  type VidAspectRatio,
  type VidFps,
  type VidProjectState,
} from '../vidEdit.types';

export interface PreviewCanvasProps {
  project: VidProjectState;
  playheadSec: number;
  durationSec: number;
  isPlaying: boolean;
  mediaPool: MediaElementPool;
  isRoiMode: boolean;
  pendingRoi: NormalizedBox | null;
  onRoiChange: (box: NormalizedBox | null) => void;
  onTogglePlay: () => void;
  onStepFrame: (deltaFrames: number) => void;
  onSeek: (sec: number) => void;
  onAspectRatioChange: (ratio: VidAspectRatio) => void;
  onFpsChange: (fps: VidFps) => void;
  onToggleAutoReframe: () => void;
}

export function formatTimecode(sec: number, fps = 30): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(frames).padStart(2, '0')}`;
}

export function PreviewCanvas({
  project,
  playheadSec,
  durationSec,
  isPlaying,
  mediaPool,
  isRoiMode,
  pendingRoi,
  onRoiChange,
  onTogglePlay,
  onStepFrame,
  onSeek,
  onAspectRatioChange,
  onFpsChange,
  onToggleAutoReframe,
}: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<NormalizedBox | null>(null);

  const dims = getCanvasDimensions(project.aspectRatio);

  // Render current frame cleanly whenever project, playhead, or playback ticks
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const paint = () => {
      renderProjectFrame(ctx, dims.width, dims.height, project, playheadSec, mediaPool);

      // Draw live object track reticle(s) while editing (never baked into exported video)
      if (project.objectTracks.length > 0 && !isPlaying) {
        for (const track of project.objectTracks) {
          const pt = interpolateTrackPoint(track, playheadSec);
          if (!pt) continue;
          const bx = (pt.x - track.boxWidth / 2) * dims.width;
          const by = (pt.y - track.boxHeight / 2) * dims.height;
          const bw = track.boxWidth * dims.width;
          const bh = track.boxHeight * dims.height;
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = Math.max(3, Math.round(dims.width * 0.003));
          ctx.setLineDash([10, 6]);
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = '#ffffff';
          ctx.font = `600 ${Math.round(dims.width * 0.02)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(track.label, bx, Math.max(24, by - 10));
          ctx.restore();
        }
      }
    };

    paint();

    if (isPlaying) return undefined;

    // Repaint as soon as any active paused video finishes decoding/seeking
    const videos: HTMLVideoElement[] = [];
    for (const clip of project.mediaClips) {
      if (
        clip.kind === 'video' &&
        playheadSec >= clip.startSec &&
        playheadSec <= clip.startSec + clip.durationSec
      ) {
        const vid = mediaPool.getVideo(clip.sourceUrl);
        vid.addEventListener('seeked', paint);
        vid.addEventListener('loadeddata', paint);
        videos.push(vid);
      }
    }
    return () => {
      for (const vid of videos) {
        vid.removeEventListener('seeked', paint);
        vid.removeEventListener('loadeddata', paint);
      }
    };
  }, [dims.height, dims.width, isPlaying, mediaPool, playheadSec, project]);

  const toNormCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handleRoiPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRoiMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormCoords(e);
    dragStartRef.current = pt;
    setDraftBox({ x: pt.x, y: pt.y, w: 0.05, h: 0.05 });
  };

  const handleRoiPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRoiMode || !dragStartRef.current) return;
    const pt = toNormCoords(e);
    const s = dragStartRef.current;
    const w = Math.max(0.05, Math.abs(pt.x - s.x));
    const h = Math.max(0.05, Math.abs(pt.y - s.y));
    const cx = (pt.x + s.x) / 2;
    const cy = (pt.y + s.y) / 2;
    setDraftBox({ x: cx, y: cy, w, h });
  };

  const handleRoiPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isRoiMode || !dragStartRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragStartRef.current = null;
    if (draftBox) {
      onRoiChange(draftBox);
      setDraftBox(null);
    }
  };

  const activeBox = draftBox ?? pendingRoi;

  const frameBoxClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] h-full max-h-[440px]'
      : project.aspectRatio === '1:1'
        ? 'aspect-square h-full max-h-[440px]'
        : 'aspect-video w-full max-w-[740px]';

  return (
    <div className="flex flex-col flex-1 min-w-0 min-h-0 bg-[#000000]">
      {/* Canvas Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden">
        <div
          className={`relative ${frameBoxClass} bg-[#09090b] border border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.95)] flex items-center justify-center overflow-hidden rounded-lg`}
          onPointerDown={handleRoiPointerDown}
          onPointerMove={handleRoiPointerMove}
          onPointerUp={handleRoiPointerUp}
          style={{ cursor: isRoiMode ? 'crosshair' : 'default' }}
        >
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className="w-full h-full object-contain block select-none"
          />

          {project.mediaClips.length === 0 && project.overlayClips.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6">
              <p className="text-sm font-medium text-white/75">
                أضف فيديو أو صورة أو صوتاً من المكتبة للبدء
              </p>
              <p className="text-xs text-white/40">
                كل الوسائط تعالج محلياً داخل المتصفح دون رفع أي ملف
              </p>
            </div>
          )}

          {isRoiMode && (
            <div className="pointer-events-none absolute inset-0 bg-black/25">
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-black/85 border border-white/25 text-[11px] text-white flex items-center gap-1.5 whitespace-nowrap">
                <Crosshair size={13} />
                <span>اسحب مستطيلاً حول الجسم المراد تتبّعه</span>
              </div>
              {activeBox && (
                <div
                  className="absolute border-2 border-white bg-white/10 shadow-[0_0_0_1px_rgba(0,0,0,0.8)]"
                  style={{
                    left: `${(activeBox.x - activeBox.w / 2) * 100}%`,
                    top: `${(activeBox.y - activeBox.h / 2) * 100}%`,
                    width: `${activeBox.w * 100}%`,
                    height: `${activeBox.h * 100}%`,
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Transport & Format Bar */}
      <div className="shrink-0 h-12 px-4 border-t border-white/10 bg-[#09090b] flex items-center justify-between gap-3">
        {/* Aspect Ratio & FPS */}
        <div className="flex items-center gap-1.5">
          {(['9:16', '16:9', '1:1'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => onAspectRatioChange(ratio)}
              className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors border ${
                project.aspectRatio === ratio
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#111113] text-white/65 border-white/10 hover:text-white'
              }`}
            >
              {ratio}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onFpsChange(project.fps === 30 ? 60 : 30)}
            className="px-2 py-1 rounded text-[11px] font-mono tabular-nums bg-[#111113] text-white/75 border border-white/10 hover:border-white/25"
            title="تبديل معدل الإطارات"
          >
            {project.fps}fps
          </button>
        </div>

        {/* Play Controls & Timecode */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSeek(0)}
            className="p-1.5 rounded text-white/65 hover:text-white hover:bg-white/10 transition-colors"
            title="العودة للبداية"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            className="p-1.5 rounded text-white/65 hover:text-white hover:bg-white/10 transition-colors"
            title="إطار للخلف"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center hover:bg-white/90 transition-colors shadow"
            title="تشغيل / إيقاف (Space)"
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} className="translate-x-[1px]" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            className="p-1.5 rounded text-white/65 hover:text-white hover:bg-white/10 transition-colors"
            title="إطار للأمام"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="ml-2 text-xs font-mono tabular-nums text-white/90 select-none">
            {formatTimecode(playheadSec, project.fps)}
            <span className="text-white/35"> / {formatTimecode(durationSec, project.fps)}</span>
          </span>
        </div>

        {/* Auto-Reframe 9:16 Quick Toggle */}
        <div className="flex items-center gap-2">
          {project.objectTracks.length > 0 && project.aspectRatio === '9:16' && (
            <button
              type="button"
              onClick={onToggleAutoReframe}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] border transition-colors whitespace-nowrap ${
                project.autoReframeTrackId
                  ? 'bg-white text-black border-white font-semibold'
                  : 'bg-[#111113] text-white/75 border-white/10 hover:text-white'
              }`}
            >
              <Focus size={13} />
              <span>توسيط 9:16</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
