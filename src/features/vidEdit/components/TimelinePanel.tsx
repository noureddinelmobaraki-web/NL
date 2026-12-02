/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Interactive Pro Multi-Track Timeline Panel for NL Vid Edit.
 * Features:
 * - 8px magnetic snapping to playhead and adjacent clip boundaries with live guide line
 * - Crisp left/right trim handles with live duration & time-range tooltip
 * - Track Mute (M), Solo (S), Hide (Eye), and Lock (Lock) controls
 * - Color-coded clip badges (VID / IMG / 2.5D / AUD / SUB / TXT) with filmstrip / waveform / caption previews
 * - Smooth ruler scrubbing, 25%–400% zoom slider, and Fit Timeline button
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  Captions,
  Copy,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Lock,
  Magnet,
  Maximize2,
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
      origStartSec: number;
      origDurationSec: number;
      origInSec: number;
      maxOutSec: number;
      speed: number;
      isMediaOrAudio: boolean;
    };

interface ActiveDragTooltip {
  clipId: string;
  label: string;
  edge: 'left' | 'right' | 'move';
}

const MIN_ZOOM_PX = 16; // 25%
const BASE_ZOOM_PX = 64; // 100%
const MAX_ZOOM_PX = 256; // 400%
const SNAP_THRESHOLD_PX = 8;

function round3(v: number): number {
  return Math.max(0, Math.round(v * 1000) / 1000);
}

function formatShortSec(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return mins > 0
    ? `${mins}:${rem.toFixed(2).padStart(5, '0')}`
    : `${rem.toFixed(2)}s`;
}

function buildDeterministicWaveBars(seedText: string, barCount: number): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    hash ^= (i + 1) * 2654435761;
    hash = Math.imul(hash, 16777619);
    const norm = ((hash >>> 0) % 1000) / 1000;
    bars.push(0.22 + norm * 0.72);
  }
  return bars;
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
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [dragTooltip, setDragTooltip] = useState<ActiveDragTooltip | null>(null);

  const safeZoomPx = Math.max(MIN_ZOOM_PX, Math.min(MAX_ZOOM_PX, zoomPxPerSec));
  const zoomPercent = Math.round((safeZoomPx / BASE_ZOOM_PX) * 100);

  const totalRulerSec = Math.max(durationSec + 6, 15);
  const trackWidthPx = Math.max(760, Math.ceil(totalRulerSec * safeZoomPx));

  // Collect snap points tagged with clipId so a clip never snaps to its own original edge
  const snapCandidates = useMemo(() => {
    const pts: Array<{ sec: number; ownerId: string | null }> = [
      { sec: 0, ownerId: null },
      { sec: playheadSec, ownerId: null },
    ];
    for (const c of project.mediaClips) {
      pts.push({ sec: c.startSec, ownerId: c.id });
      pts.push({ sec: c.startSec + c.durationSec, ownerId: c.id });
    }
    for (const c of project.audioClips) {
      pts.push({ sec: c.startSec, ownerId: c.id });
      pts.push({ sec: c.startSec + c.durationSec, ownerId: c.id });
    }
    for (const c of project.overlayClips) {
      pts.push({ sec: c.startSec, ownerId: c.id });
      pts.push({ sec: c.startSec + c.durationSec, ownerId: c.id });
    }
    return pts;
  }, [playheadSec, project.audioClips, project.mediaClips, project.overlayClips]);

  const snapEdge = (
    rawSec: number,
    clipId: string,
  ): { sec: number; snappedTo: number | null } => {
    const clamped = Math.max(0, rawSec);
    if (!snapEnabled) return { sec: round3(clamped), snappedTo: null };
    const thresholdSec = SNAP_THRESHOLD_PX / Math.max(MIN_ZOOM_PX, safeZoomPx);

    let bestPt: number | null = null;
    let bestDist = thresholdSec + 0.0001;

    for (const cand of snapCandidates) {
      if (cand.ownerId === clipId) continue;
      const dist = Math.abs(clamped - cand.sec);
      if (dist <= thresholdSec && dist < bestDist) {
        bestDist = dist;
        bestPt = cand.sec;
      }
    }

    if (bestPt !== null) {
      const snapped = round3(bestPt);
      return { sec: snapped, snappedTo: snapped };
    }
    return { sec: round3(clamped), snappedTo: null };
  };

  const handleFitTimeline = () => {
    const container = tracksContainerRef.current;
    const viewportWidth = container ? Math.max(360, container.clientWidth - 208) : 800;
    const fitDuration = Math.max(4, durationSec + 2);
    const idealZoom = Math.max(
      MIN_ZOOM_PX,
      Math.min(MAX_ZOOM_PX, Math.floor(viewportWidth / fitDuration)),
    );
    onZoomChange(idealZoom);
    if (container) {
      container.scrollLeft = 0;
    }
  };

  const clientXToTimelineSec = (clientX: number, el: HTMLElement): number => {
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    return round3(x / safeZoomPx);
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
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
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
    const deltaSec = (e.clientX - d.startClientX) / safeZoomPx;

    if (d.kind === 'move') {
      const rawStart = Math.max(0, d.origStartSec + deltaSec);
      const startSnap = snapEdge(rawStart, d.clipId);
      const endSnap = snapEdge(rawStart + d.durationSec, d.clipId);

      let chosenStart = rawStart;
      let guide: number | null = null;
      if (startSnap.snappedTo !== null) {
        chosenStart = startSnap.sec;
        guide = startSnap.snappedTo;
      } else if (endSnap.snappedTo !== null) {
        chosenStart = Math.max(0, round3(endSnap.sec - d.durationSec));
        guide = endSnap.snappedTo;
      } else {
        chosenStart = round3(rawStart);
      }

      setSnapGuideSec(guide);
      setDragTooltip({
        clipId: d.clipId,
        edge: 'move',
        label: `${formatShortSec(chosenStart)} · ${d.durationSec.toFixed(2)}s`,
      });
      onApplyOps(
        [{ type: 'updateClip', clipId: d.clipId, patch: { startSec: chosenStart } }],
        false,
      );
    } else if (d.kind === 'trim-left') {
      const maxShift = d.origDurationSec - 0.15;
      const minShift = d.isMediaOrAudio ? -(d.origInSec / d.speed) : -d.origStartSec;
      const clampedDelta = Math.max(minShift, Math.min(maxShift, deltaSec));
      const rawStart = Math.max(0, d.origStartSec + clampedDelta);
      const snapped = snapEdge(rawStart, d.clipId);
      const newStart = Math.max(
        Math.max(0, d.origStartSec + minShift),
        Math.min(d.origStartSec + maxShift, snapped.sec),
      );
      const actualShift = newStart - d.origStartSec;
      const newDur = Math.max(0.15, round3(d.origDurationSec - actualShift));
      const patch = d.isMediaOrAudio
        ? {
            startSec: round3(newStart),
            durationSec: newDur,
            inSec: Math.max(0, round3(d.origInSec + actualShift * d.speed)),
          }
        : { startSec: round3(newStart), durationSec: newDur };

      setSnapGuideSec(snapped.snappedTo);
      setDragTooltip({
        clipId: d.clipId,
        edge: 'left',
        label: `${newDur.toFixed(2)}s (${formatShortSec(newStart)})`,
      });
      onApplyOps([{ type: 'updateClip', clipId: d.clipId, patch }], false);
    } else if (d.kind === 'trim-right') {
      const rawEnd = d.origStartSec + Math.max(0.15, d.origDurationSec + deltaSec);
      const snapped = snapEdge(rawEnd, d.clipId);
      const rawDur = Math.max(0.15, snapped.sec - d.origStartSec);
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

      setSnapGuideSec(snapped.snappedTo);
      setDragTooltip({
        clipId: d.clipId,
        edge: 'right',
        label: `${newDur.toFixed(2)}s (→ ${formatShortSec(d.origStartSec + newDur)})`,
      });
      onApplyOps([{ type: 'updateClip', clipId: d.clipId, patch }], false);
    }
  };

  const endClipDrag = (e: React.PointerEvent) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    setSnapGuideSec(null);
    setDragTooltip(null);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const rulerStepSec = safeZoomPx >= 120 ? 0.5 : safeZoomPx >= 64 ? 1 : safeZoomPx >= 32 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= totalRulerSec; t = Math.round((t + rulerStepSec) * 100) / 100) {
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
    const leftPx = clip.startSec * safeZoomPx;
    const widthPx = Math.max(28, clip.durationSec * safeZoomPx);
    const isSelected = selectedClipId === clip.id;
    const speed = 'speed' in clip ? clip.speed : 1;
    const isMediaOrAudio = clipType === 'media' || clipType === 'audio';
    const inSec = 'inSec' in clip ? clip.inSec : 0;
    const maxOutSec = 'sourceDurationSec' in clip ? clip.sourceDurationSec : 600;
    const title = 'name' in clip ? clip.name : clip.text;
    const isMedia = clipType === 'media';
    const mediaKind = isMedia ? (clip as MediaClip).kind : null;
    const isCaption = clipType === 'overlay' && (clip as OverlayCaptionClip).kind === 'caption';
    const activeTip = dragTooltip && dragTooltip.clipId === clip.id ? dragTooltip : null;

    // Color-coded clip palette & badge
    const badgeSpec =
      clipType === 'audio'
        ? {
            tag: 'AUD',
            badgeCls: isSelected
              ? 'bg-emerald-700 text-white'
              : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35',
            blockCls: isSelected
              ? 'bg-white text-black border-white shadow-[0_0_0_2px_rgba(52,211,153,0.75)] z-10'
              : 'bg-emerald-950/55 text-white/90 border-emerald-400/30 hover:border-emerald-300/60',
          }
        : clipType === 'overlay'
          ? {
              tag: isCaption ? 'SUB' : 'TXT',
              badgeCls: isSelected
                ? 'bg-amber-600 text-white'
                : 'bg-amber-500/25 text-amber-200 border border-amber-400/35',
              blockCls: isSelected
                ? 'bg-white text-black border-white shadow-[0_0_0_2px_rgba(251,191,36,0.75)] z-10'
                : 'bg-amber-950/45 text-white/90 border-amber-400/30 hover:border-amber-300/60',
            }
          : mediaKind === 'cutout' || mediaKind === 'image'
            ? {
                tag: mediaKind === 'cutout' ? '2.5D' : 'IMG',
                badgeCls: isSelected
                  ? 'bg-violet-700 text-white'
                  : 'bg-violet-500/25 text-violet-200 border border-violet-400/35',
                blockCls: isSelected
                  ? 'bg-white text-black border-white shadow-[0_0_0_2px_rgba(167,139,250,0.75)] z-10'
                  : 'bg-violet-950/45 text-white border-violet-400/30 hover:border-violet-300/60',
              }
            : {
                tag: 'VID',
                badgeCls: isSelected
                  ? 'bg-sky-700 text-white'
                  : 'bg-sky-500/25 text-sky-200 border border-sky-400/35',
                blockCls: isSelected
                  ? 'bg-white text-black border-white shadow-[0_0_0_2px_rgba(56,189,248,0.8)] z-10'
                  : 'bg-sky-950/50 text-white border-sky-400/30 hover:border-sky-300/60',
              };

    const waveBarCount = clipType === 'audio' ? Math.max(8, Math.min(48, Math.floor(widthPx / 6))) : 0;
    const waveBars = clipType === 'audio' ? buildDeterministicWaveBars(clip.id + title, waveBarCount) : [];
    const filmSegmentCount =
      clipType === 'media' && mediaKind === 'video'
        ? Math.max(2, Math.min(18, Math.floor(widthPx / 34)))
        : 0;

    return (
      <div
        key={clip.id}
        onClick={(e) => e.stopPropagation()}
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
        className={`group absolute top-1.5 bottom-1.5 rounded-md border select-none flex items-center px-2.5 transition-shadow ${
          track.locked ? 'cursor-not-allowed opacity-70' : 'cursor-grab active:cursor-grabbing'
        } ${badgeSpec.blockCls}`}
      >
        {/* Live Trim / Move Duration Tooltip */}
        {activeTip && (
          <div
            className={`pointer-events-none absolute -top-7 z-40 px-2 py-0.5 rounded bg-black/95 border border-white/25 text-[10px] font-mono tabular-nums text-white whitespace-nowrap shadow-lg ${
              activeTip.edge === 'left'
                ? 'left-0'
                : activeTip.edge === 'right'
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'
            }`}
          >
            {activeTip.label}
          </div>
        )}

        {/* Background Visual Preview (Filmstrip / Audio Waveform / Image Thumb) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-md">
          {clipType === 'media' && (mediaKind === 'image' || mediaKind === 'cutout') && (
            <div
              className="absolute inset-0 opacity-25 bg-cover bg-center"
              style={{ backgroundImage: `url("${(clip as MediaClip).sourceUrl}")` }}
            />
          )}

          {filmSegmentCount > 0 && (
            <div className="absolute inset-0 flex items-stretch opacity-20">
              {Array.from({ length: filmSegmentCount }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex-1 border-r border-white/20 bg-gradient-to-b from-white/15 to-transparent"
                />
              ))}
            </div>
          )}

          {waveBars.length > 0 && (
            <div className="absolute inset-x-2 inset-y-1.5 flex items-end justify-between gap-[2px] opacity-30">
              {waveBars.map((amp, idx) => (
                <span
                  key={idx}
                  style={{ height: `${Math.round(amp * 100)}%` }}
                  className={`flex-1 rounded-t-sm ${
                    isSelected ? 'bg-emerald-700' : 'bg-emerald-300'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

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
          className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-white/35 rounded-l-md z-10"
          title="قص البداية"
        >
          <span
            className={`w-[2px] h-3.5 rounded-full transition-opacity ${
              isSelected ? 'bg-black/60 opacity-100' : 'bg-white/60 opacity-40 group-hover:opacity-100'
            }`}
          />
        </div>

        {/* Clip Content & Color-Coded Badge */}
        <div className="relative z-[1] min-w-0 flex-1 flex items-center justify-between gap-1.5 px-1 pointer-events-none">
          <div className="min-w-0 flex items-center gap-1.5">
            {widthPx >= 64 && (
              <span
                className={`shrink-0 px-1 py-[1px] rounded text-[9px] font-mono font-bold tracking-tight ${badgeSpec.badgeCls}`}
              >
                {badgeSpec.tag}
              </span>
            )}
            <span className="truncate text-[11px] font-medium">
              {title || (isCaption ? 'نص ترجمة' : 'مقطع')}
            </span>
          </div>
          {widthPx >= 76 && (
            <span
              className={`shrink-0 text-[10px] font-mono tabular-nums ${
                isSelected ? 'text-black/70' : 'text-white/55'
              }`}
            >
              {speed !== 1 ? `${speed.toFixed(1)}x · ` : ''}
              {clip.durationSec.toFixed(1)}s
            </span>
          )}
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
                origStartSec: clip.startSec,
                origDurationSec: clip.durationSec,
                origInSec: inSec,
                maxOutSec:
                  clipType === 'media' && (clip as MediaClip).kind !== 'video' ? 600 : maxOutSec,
                speed,
                isMediaOrAudio,
              },
              track.locked,
            )
          }
          onPointerMove={moveClipDrag}
          onPointerUp={endClipDrag}
          className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-white/35 rounded-r-md z-10"
          title="قص النهاية"
        >
          <span
            className={`w-[2px] h-3.5 rounded-full transition-opacity ${
              isSelected ? 'bg-black/60 opacity-100' : 'bg-white/60 opacity-40 group-hover:opacity-100'
            }`}
          />
        </div>
      </div>
    );
  };

  return (
    <section className="shrink-0 h-[262px] border-t border-white/10 bg-[#09090b] flex flex-col select-none">
      {/* Timeline Action Toolbar */}
      <div className="shrink-0 h-10 px-3 border-b border-white/10 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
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
            title="محاذاة مغناطيسية دقيقة (8px Snap)"
          >
            <Magnet size={13} />
            <span>التقاط</span>
          </button>
        </div>

        {/* Add Track, Fit Timeline & 25%–400% Zoom Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1">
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

          <div className="hidden lg:block h-4 w-px bg-white/10 mx-1" />

          <button
            type="button"
            onClick={handleFitTimeline}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#111113] border border-white/10 text-white/80 hover:text-white hover:border-white/25"
            title="ملاءمة كامل المشروع ضمن الشاشة"
          >
            <Maximize2 size={12} />
            <span>ملاءمة</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(MIN_ZOOM_PX, safeZoomPx - 16))}
              className="p-1 rounded text-white/65 hover:text-white hover:bg-white/10"
              title="تصغير التايملاين"
            >
              <ZoomOut size={14} />
            </button>
            <input
              type="range"
              min={MIN_ZOOM_PX}
              max={MAX_ZOOM_PX}
              step={2}
              value={safeZoomPx}
              onChange={(e) => onZoomChange(Number(e.target.value))}
              className="w-24 accent-white cursor-pointer"
              aria-label="مستوى تكبير التايملاين (25% إلى 400%)"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(MAX_ZOOM_PX, safeZoomPx + 16))}
              className="p-1 rounded text-white/65 hover:text-white hover:bg-white/10"
              title="تكبير التايملاين"
            >
              <ZoomIn size={14} />
            </button>
            <span className="w-9 text-left text-[10px] font-mono tabular-nums text-white/55">
              {zoomPercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Multi-Track Area (strictly LTR horizontal time axis) */}
      <div
        ref={tracksContainerRef}
        dir="ltr"
        className="relative flex-1 min-h-0 overflow-auto bg-[#050507]"
      >
        <div className="flex min-w-full" style={{ width: `${trackWidthPx + 196}px` }}>
          {/* Sticky Left Track Headers */}
          <div className="sticky left-0 z-20 w-[196px] shrink-0 bg-[#09090b] border-r border-white/10">
            <div className="h-7 border-b border-white/10 px-3 flex items-center justify-between text-[10px] font-mono text-white/45 uppercase tracking-wider">
              <span>Tracks</span>
              <span>M · S · V · L</span>
            </div>
            {project.tracks.map((track) => {
              const Icon =
                track.kind === 'video'
                  ? Film
                  : track.kind === 'audio'
                    ? Music
                    : track.kind === 'caption'
                      ? Captions
                      : track.kind === 'overlay'
                        ? ImageIcon
                        : Type;
              const accentDot =
                track.kind === 'video'
                  ? 'bg-sky-400'
                  : track.kind === 'audio'
                    ? 'bg-emerald-400'
                    : track.kind === 'caption'
                      ? 'bg-amber-400'
                      : 'bg-violet-400';
              return (
                <div
                  key={track.id}
                  className="h-12 border-b border-white/10 px-2.5 flex items-center justify-between gap-1 bg-[#09090b]"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${accentDot}`} />
                    <Icon size={12} className="shrink-0 text-white/60" />
                    <span className="truncate text-[11px] text-white/85">{track.name}</span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {/* Mute (M) */}
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          { type: 'updateTrack', trackId: track.id, patch: { muted: !track.muted } },
                        ])
                      }
                      className={`px-1 py-0.5 rounded text-[10px] font-mono flex items-center gap-0.5 ${
                        track.muted
                          ? 'bg-red-500/25 text-red-200 border border-red-400/40 font-bold'
                          : 'text-white/50 hover:text-white'
                      }`}
                      title="كتم المسار (Mute)"
                    >
                      {track.muted ? <VolumeX size={10} /> : <Volume2 size={10} />}
                      <span>M</span>
                    </button>

                    {/* Solo (S) */}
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

                    {/* Hide (Eye) */}
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          { type: 'updateTrack', trackId: track.id, patch: { hidden: !track.hidden } },
                        ])
                      }
                      className={`p-1 rounded ${
                        track.hidden
                          ? 'text-amber-200 bg-amber-500/20'
                          : 'text-white/45 hover:text-white'
                      }`}
                      title="إظهار / إخفاء المسار"
                    >
                      {track.hidden ? <EyeOff size={11} /> : <Eye size={11} />}
                    </button>

                    {/* Lock */}
                    <button
                      type="button"
                      onClick={() =>
                        onApplyOps([
                          { type: 'updateTrack', trackId: track.id, patch: { locked: !track.locked } },
                        ])
                      }
                      className={`p-1 rounded ${
                        track.locked ? 'text-white bg-white/20' : 'text-white/45 hover:text-white'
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
            {/* Interactive Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="relative h-7 border-b border-white/10 bg-[#0d0d10] cursor-ew-resize"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * safeZoomPx}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center text-[10px] font-mono tabular-nums text-white/45 pointer-events-none"
                >
                  {Number.isInteger(t) ? `${t}s` : `${t.toFixed(1)}s`}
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
                    track.hidden ? 'opacity-35' : ''
                  }`}
                >
                  {laneMedia.map((c) => renderClipBlock(c, track, 'media'))}
                  {laneAudio.map((c) => renderClipBlock(c, track, 'audio'))}
                  {laneOverlay.map((c) => renderClipBlock(c, track, 'overlay'))}
                </div>
              );
            })}

            {/* Magnetic Snap Guide Line */}
            {snapGuideSec !== null && (
              <div
                style={{ left: `${snapGuideSec * safeZoomPx}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-25 w-px bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.9)]"
              />
            )}

            {/* Crisp White Playhead Needle with Live Timecode Flag */}
            <div
              style={{ left: `${playheadSec * safeZoomPx}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            >
              <div className="-translate-x-1/2 px-1 py-[1px] bg-white text-black text-[9px] font-mono font-bold tabular-nums rounded-b-sm whitespace-nowrap">
                {playheadSec.toFixed(2)}s
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
