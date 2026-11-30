/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Interactive Multi-Track Timeline Panel for NL Vid Edit.
 * Supports zoomable time ruler, draggable scrubbing playhead, snap-to-grid/edges,
 * clip drag-reposition, edge-trimming, split/duplicate/delete, and Mute/Solo/Lock per track.
 */

import React, { useMemo, useRef } from 'react';
import {
  Captions,
  Copy,
  Eye,
  EyeOff,
  Film,
  Lock,
  Magnet,
  Music,
  Plus,
  Scissors,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AudioTrackClip,
  MediaClip,
  OverlayCaptionClip,
  VidEditOperation,
  VidProjectState,
  VidTrack,
} from '../vidEdit.types';
import { createVidId } from '../vidEdit.types';

export interface TimelinePanelProps {
  project: VidProjectState;
  durationSec: number;
  playheadSec: number;
  selectedClipId: string | null;
  snapEnabled: boolean;
  zoomPxPerSec: number;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (sec: number) => void;
  onToggleSnap: () => void;
  onZoomChange: (pxPerSec: number) => void;
  onSplitAtPlayhead: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
}

type ClipDragMode =
  | {
      kind: 'move';
      clipId: string;
      startClientX: number;
      origStartSec: number;
      durationSec: number;
    }
  | {
      kind: 'trim-left';
      clipId: string;
      startClientX: number;
      origStartSec: number;
      origDurationSec: number;
      origInSec: number;
      speed: number;
      isMediaOrAudio: boolean;
    }
  | {
      kind: 'trim-right';
      clipId: string;
      startClientX: number;
      origDurationSec: number;
      origInSec: number;
      maxOutSec: number;
      speed: number;
      isMediaOrAudio: boolean;
    };

function round3(v: number): number {
  return Math.max(0, Math.round(v * 1000) / 1000);
}

export function TimelinePanel({
  project,
  durationSec,
  playheadSec,
  selectedClipId,
  snapEnabled,
  zoomPxPerSec,
  onSelectClip,
  onSeek,
  onToggleSnap,
  onZoomChange,
  onSplitAtPlayhead,
  onDuplicateSelected,
  onDeleteSelected,
  onApplyOps,
}: TimelinePanelProps) {
  const tracksContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<ClipDragMode | null>(null);
  const isScrubbingRef = useRef(false);

  const totalRulerSec = Math.max(durationSec + 6, 15);
  const trackWidthPx = Math.max(760, Math.ceil(totalRulerSec * zoomPxPerSec));

  // Collect snap points (clip boundaries & playhead)
  const snapPoints = useMemo(() => {
    const pts = new Set<number>([0, playheadSec]);
    for (const c of project.mediaClips) {
      pts.add(c.startSec);
      pts.add(c.startSec + c.durationSec);
    }
    for (const c of project.audioClips) {
      pts.add(c.startSec);
      pts.add(c.startSec + c.durationSec);
    }
    for (const c of project.overlayClips) {
      pts.add(c.startSec);
      pts.add(c.startSec + c.durationSec);
    }
    return Array.from(pts);
  }, [playheadSec, project.audioClips, project.mediaClips, project.overlayClips]);

  const snapTime = (rawSec: number, excludeSec?: number): number => {
    const clamped = Math.max(0, rawSec);
    if (!snapEnabled) return round3(clamped);
    const thresholdSec = 10 / Math.max(20, zoomPxPerSec);
    for (const p of snapPoints) {
      if (excludeSec !== undefined && Math.abs(p - excludeSec) < 0.001) continue;
      if (Math.abs(clamped - p) <= thresholdSec) {
        return round3(p);
      }
    }
    // Snap to 0.25s grid if close
    const grid = Math.round(clamped * 4) / 4;
    if (Math.abs(clamped - grid) <= thresholdSec * 0.45) {
      return round3(grid);
    }
    return round3(clamped);
  };

  const clientXToTimelineSec = (clientX: number, el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    return round3(x / zoomPxPerSec);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingRef.current = true;
    onSeek(clientXToTimelineSec(e.clientX, e.currentTarget));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    onSeek(clientXToTimelineSec(e.clientX, e.currentTarget));
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    mode: ClipDragMode,
    locked: boolean,
  ) => {
    e.stopPropagation();
    onSelectClip(mode.clipId);
    if (locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = mode;
  };

  const moveClipDrag = (e: React.PointerEvent) => {
    const d = dragStateRef.current;
    if (!d) return;
    const deltaSec = (e.clientX - d.startClientX) / zoomPxPerSec;

    if (d.kind === 'move') {
      const candidateStart = snapTime(d.origStartSec + deltaSec, d.origStartSec);
      onApplyOps(
        [{ type: 'updateClip', clipId: d.clipId, patch: { startSec: candidateStart } }],
        false,
      );
    } else if (d.kind === 'trim-left') {
      const maxShift = d.origDurationSec - 0.15;
      const minShift = d.isMediaOrAudio ? -(d.origInSec / d.speed) : -d.origStartSec;
      const clampedDelta = Math.max(minShift, Math.min(maxShift, deltaSec));
      const newStart = Math.max(0, round3(d.origStartSec + clampedDelta));
      const actualShift = newStart - d.origStartSec;
      const newDur = Math.max(0.15, round3(d.origDurationSec - actualShift));
      const patch = d.isMediaOrAudio
        ? {
            startSec: newStart,
            durationSec: newDur,
            inSec: Math.max(0, round3(d.origInSec + actualShift * d.speed)),
          }
        : { startSec: newStart, durationSec: newDur };
      onApplyOps([{ type: 'updateClip', clipId: d.clipId, patch }], false);
    } else if (d.kind === 'trim-right') {
      const rawDur = Math.max(0.15, d.origDurationSec + deltaSec);
      const maxDur = d.isMediaOrAudio
        ? Math.max(0.15, (d.maxOutSec - d.origInSec) / d.speed)
        : 600;
      const newDur = round3(Math.min(maxDur, rawDur));
      const patch = d.isMediaOrAudio
        ? {
            durationSec: newDur,
            outSec: round3(d.origInSec + newDur * d.speed),
          }
        : { durationSec: newDur };
      onApplyOps([{ type: 'updateClip', clipId: d.clipId, patch }], false);
    }
  };

  const endClipDrag = (e: React.PointerEvent) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const rulerStepSec = zoomPxPerSec >= 80 ? 1 : zoomPxPerSec >= 40 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= totalRulerSec; t += rulerStepSec) {
    ticks.push(t);
  }

  const addExtraTrack = (kind: VidTrack['kind']) => {
    const count = project.tracks.filter((t) => t.kind === kind).length + 1;
    const baseZ = kind === 'caption' ? 40 : kind === 'overlay' ? 30 : kind === 'video' ? 10 : 5;
    const labelMap: Record<VidTrack['kind'], string> = {
      video: `فيديو ${count}`,
      overlay: `طبقة ${count}`,
      audio: `صوت ${count}`,
      caption: `ترجمة ${count}`,
    };
    onApplyOps([
      {
        type: 'addTrack',
        track: {
          id: createVidId(`trk_${kind}`),
          kind,
          name: labelMap[kind],
          muted: false,
          solo: false,
          locked: false,
          zOrder: baseZ + count,
        },
      },
    ]);
  };

  const renderClipBlock = (
    clip: MediaClip | AudioTrackClip | OverlayCaptionClip,
    track: VidTrack,
    clipType: 'media' | 'audio' | 'overlay',
  ) => {
    const leftPx = clip.startSec * zoomPxPerSec;
    const widthPx = Math.max(24, clip.durationSec * zoomPxPerSec);
    const isSelected = selectedClipId === clip.id;
    const speed = 'speed' in clip ? clip.speed : 1;
    const isMediaOrAudio = clipType === 'media' || clipType === 'audio';
    const inSec = 'inSec' in clip ? clip.inSec : 0;
    const maxOutSec = 'sourceDurationSec' in clip ? clip.sourceDurationSec : 600;
    const title = 'name' in clip ? clip.name : clip.text;

    return (
      <div
        key={clip.id}
        onPointerDown={(e) =>
          startClipDrag(
            e,
            {
              kind: 'move',
              clipId: clip.id,
              startClientX: e.clientX,
              origStartSec: clip.startSec,
              durationSec: clip.durationSec,
            },
            track.locked,
          )
        }
        onPointerMove={moveClipDrag}
        onPointerUp={endClipDrag}
        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
        className={`absolute top-1.5 bottom-1.5 rounded-md border select-none flex items-center px-2.5 overflow-hidden transition-shadow cursor-grab active:cursor-grabbing ${
          isSelected
            ? 'bg-white text-black border-white shadow-[0_0_0_2px_rgba(255,255,255,0.45)] z-10'
            : clipType === 'audio'
              ? 'bg-[#141418] text-white/85 border-white/15 hover:border-white/35'
              : clipType === 'overlay'
                ? 'bg-[#18181b] text-white/90 border-white/20 hover:border-white/40'
                : 'bg-[#1c1c21] text-white border-white/20 hover:border-white/45'
        }`}
      >
        {/* Left Trim Handle */}
        <div
          onPointerDown={(e) =>
            startClipDrag(
              e,
              {
                kind: 'trim-left',
                clipId: clip.id,
                startClientX: e.clientX,
                origStartSec: clip.startSec,
                origDurationSec: clip.durationSec,
                origInSec: inSec,
                speed,
                isMediaOrAudio,
              },
              track.locked,
            )
          }
          onPointerMove={moveClipDrag}
          onPointerUp={endClipDrag}
          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30"
          title="قص البداية"
        />

        <div className="min-w-0 flex-1 flex items-center justify-between gap-1.5 px-1 pointer-events-none">
          <span className="truncate text-[11px] font-medium">{title}</span>
          <span
            className={`shrink-0 text-[10px] font-mono tabular-nums ${
              isSelected ? 'text-black/70' : 'text-white/45'
            }`}
          >
            {speed !== 1 ? `${speed.toFixed(1)}x · ` : ''}
            {clip.durationSec.toFixed(1)}s
          </span>
        </div>

        {/* Right Trim Handle */}
        <div
          onPointerDown={(e) =>
            startClipDrag(
              e,
              {
                kind: 'trim-right',
                clipId: clip.id,
                startClientX: e.clientX,
                origDurationSec: clip.durationSec,
                origInSec: inSec,
                maxOutSec: clipType === 'media' && (clip as MediaClip).kind !== 'video' ? 600 : maxOutSec,
                speed,
                isMediaOrAudio,
              },
              track.locked,
            )
          }
          onPointerMove={moveClipDrag}
          onPointerUp={endClipDrag}
          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30"
          title="قص النهاية"
        />
      </div>
    );
  };

  return (
    <section className="shrink-0 h-[250px] border-t border-white/10 bg-[#09090b] flex flex-col select-none">
      {/* Timeline Action Toolbar */}
      <div className="shrink-0 h-10 px-3 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            disabled={!selectedClipId}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-[#111113] border border-white/10 text-white/85 hover:text-white hover:border-white/25 disabled:opacity-35"
            title="تقسيم عند المؤشر (S)"
          >
            <Scissors size={13} />
            <span>تقسيم</span>
          </button>
          <button
            type="button"
            onClick={onDuplicateSelected}
            disabled={!selectedClipId}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-[#111113] border border-white/10 text-white/85 hover:text-white hover:border-white/25 disabled:opacity-35"
            title="تكرار (D)"
          >
            <Copy size={13} />
            <span>تكرار</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            disabled={!selectedClipId}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-[#111113] border border-white/10 text-white/85 hover:text-red-300 hover:border-red-400/40 disabled:opacity-35"
            title="حذف (Del)"
          >
            <Trash2 size={13} />
            <span>حذف</span>
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <button
            type="button"
            onClick={onToggleSnap}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border transition-colors ${
              snapEnabled
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-[#111113] text-white/70 border-white/10 hover:text-white'
            }`}
            title="محاذاة مغناطيسية (Snap)"
          >
            <Magnet size={13} />
            <span>التقاط</span>
          </button>
        </div>

        {/* Add Track & Zoom Controls */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => addExtraTrack('video')}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#111113] border border-white/10 text-white/75 hover:text-white"
            >
              <Plus size={12} />
              <Film size={12} />
              <span>فيديو</span>
            </button>
            <button
              type="button"
              onClick={() => addExtraTrack('audio')}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#111113] border border-white/10 text-white/75 hover:text-white"
            >
              <Plus size={12} />
              <Music size={12} />
              <span>صوت</span>
            </button>
            <button
              type="button"
              onClick={() => addExtraTrack('overlay')}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#111113] border border-white/10 text-white/75 hover:text-white"
            >
              <Plus size={12} />
              <Type size={12} />
              <span>طبقة</span>
            </button>
          </div>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(24, zoomPxPerSec - 16))}
              className="p-1 rounded text-white/65 hover:text-white hover:bg-white/10"
              title="تصغير التايملاين"
            >
              <ZoomOut size={14} />
            </button>
            <input
              type="range"
              min={24}
              max={180}
              value={zoomPxPerSec}
              onChange={(e) => onZoomChange(Number(e.target.value))}
              className="w-20 accent-white cursor-pointer"
              aria-label="مستوى تكبير التايملاين"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(180, zoomPxPerSec + 16))}
              className="p-1 rounded text-white/65 hover:text-white hover:bg-white/10"
              title="تكبير التايملاين"
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Multi-Track Area (strictly LTR horizontal time axis) */}
      <div
        ref={tracksContainerRef}
        dir="ltr"
        className="relative flex-1 min-h-0 overflow-auto bg-[#050507]"
      >
        <div className="flex min-w-full" style={{ width: `${trackWidthPx + 176}px` }}>
          {/* Sticky Left Track Headers */}
          <div className="sticky left-0 z-20 w-44 shrink-0 bg-[#09090b] border-r border-white/10">
            <div className="h-7 border-b border-white/10 px-3 flex items-center text-[10px] font-mono text-white/45 uppercase tracking-wider">
              Tracks
            </div>
            {project.tracks.map((track) => {
              const Icon =
                track.kind === 'video'
                  ? Film
                  : track.kind === 'audio'
                    ? Music
                    : track.kind === 'caption'
                      ? Captions
                      : Type;
              return (
                <div
                  key={track.id}
                  className="h-12 border-b border-white/10 px-2.5 flex items-center justify-between gap-1 bg-[#09090b]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon size={13} className="shrink-0 text-white/60" />
                    <span className="truncate text-[11px] text-white/85">{track.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {(track.kind === 'video' || track.kind === 'audio') && (
                      <button
                        type="button"
                        onClick={() =>
                          onApplyOps([
                            { type: 'updateTrack', trackId: track.id, patch: { muted: !track.muted } },
                          ])
                        }
                        className={`p-1 rounded text-[10px] ${
                          track.muted ? 'text-white bg-white/15' : 'text-white/45 hover:text-white'
                        }`}
                        title="كتم المسار (Mute)"
                      >
                        {track.muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          { type: 'updateTrack', trackId: track.id, patch: { solo: !track.solo } },
                        ])
                      }
                      className={`px-1 py-0.5 rounded text-[10px] font-mono ${
                        track.solo ? 'bg-white text-black font-bold' : 'text-white/45 hover:text-white'
                      }`}
                      title="عزل المسار (Solo)"
                    >
                      S
                    </button>
                    {track.kind !== 'audio' && (
                      <button
                        type="button"
                        onClick={() =>
                          onApplyOps([
                            { type: 'updateTrack', trackId: track.id, patch: { hidden: !track.hidden } },
                          ])
                        }
                        className={`p-1 rounded ${
                          track.hidden ? 'text-white bg-white/15' : 'text-white/45 hover:text-white'
                        }`}
                        title="إظهار / إخفاء المسار"
                      >
                        {track.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          { type: 'updateTrack', trackId: track.id, patch: { locked: !track.locked } },
                        ])
                      }
                      className={`p-1 rounded ${
                        track.locked ? 'text-white bg-white/15' : 'text-white/45 hover:text-white'
                      }`}
                      title="قفل المسار"
                    >
                      {track.locked ? <Lock size={11} /> : <Unlock size={11} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Time Ruler & Clips Lanes */}
          <div className="relative flex-1" style={{ width: `${trackWidthPx}px` }}>
            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="relative h-7 border-b border-white/10 bg-[#0d0d10] cursor-pointer"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * zoomPxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center text-[10px] font-mono tabular-nums text-white/45 pointer-events-none"
                >
                  {t}s
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            {project.tracks.map((track) => {
              const laneMedia = project.mediaClips.filter((c) => c.trackId === track.id);
              const laneAudio = project.audioClips.filter((c) => c.trackId === track.id);
              const laneOverlay = project.overlayClips.filter((c) => c.trackId === track.id);
              return (
                <div
                  key={track.id}
                  onClick={() => onSelectClip(null)}
                  className={`relative h-12 border-b border-white/10 ${
                    track.hidden ? 'opacity-40' : ''
                  }`}
                >
                  {laneMedia.map((c) => renderClipBlock(c, track, 'media'))}
                  {laneAudio.map((c) => renderClipBlock(c, track, 'audio'))}
                  {laneOverlay.map((c) => renderClipBlock(c, track, 'overlay'))}
                </div>
              );
            })}

            {/* Crisp White Playhead Needle */}
            <div
              style={{ left: `${playheadSec * zoomPxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            >
              <div className="-translate-x-1/2 w-2.5 h-3 bg-white rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
