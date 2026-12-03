/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * High-DPI Interactive Waveform, Minimap, Live Spectrum, Stereo VU/LUFS Meter,
 * Selection Handles, Draggable Fade Curves, Right-Edge Time-Stretch Handle, and Pro Transport Bar.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  FastForward,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Rewind,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PcmBufferData } from '../audioDspStretch';
import type { AudioMarker, AudioSelectionRange } from '../audioEdit.types';
import type { LiveMeterSnapshot } from '../useAudioEditStore';

export interface WaveformWorkspaceProps {
  pcm: PcmBufferData;
  durationSec: number;
  effectiveDurationSec: number;
  speedRate: number;
  fadeInSec: number;
  fadeOutSec: number;
  selection: AudioSelectionRange | null;
  markers: AudioMarker[];
  isPlaying: boolean;
  isLooping: boolean;
  playheadSec: number;
  playheadSecRef: React.MutableRefObject<number>;
  vuLevelsRef: React.MutableRefObject<LiveMeterSnapshot>;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  zoom: number;
  scrollOffsetSec: number;
  showSpectrum: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onSeek: (sec: number) => void;
  onToggleLoop: () => void;
  onToggleSpectrum: () => void;
  onChangeSelection: (sel: AudioSelectionRange | null) => void;
  onChangeZoom: (z: number) => void;
  onChangeScrollOffset: (sec: number) => void;
  onChangeSpeedRate: (rate: number) => void;
  onChangeFadeIn: (sec: number) => void;
  onChangeFadeOut: (sec: number) => void;
  onAddMarker: () => void;
  onRemoveMarker: (id: string) => void;
}

export function formatAudioTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

type DragIntent =
  | { kind: 'select'; anchorSec: number }
  | { kind: 'handle-start' }
  | { kind: 'handle-end' }
  | { kind: 'fade-in' }
  | { kind: 'fade-out' }
  | { kind: 'time-stretch'; startClientX: number; initialRate: number }
  | { kind: 'minimap'; startClientX: number; initialScroll: number };

const PEAK_BUCKETS = 2048;

export const WaveformWorkspace: React.FC<WaveformWorkspaceProps> = ({
  pcm,
  durationSec,
  effectiveDurationSec,
  speedRate,
  fadeInSec,
  fadeOutSec,
  selection,
  markers,
  isPlaying,
  isLooping,
  playheadSec,
  playheadSecRef,
  vuLevelsRef,
  analyserRef,
  zoom,
  scrollOffsetSec,
  showSpectrum,
  onTogglePlay,
  onStop,
  onSeek,
  onToggleLoop,
  onToggleSpectrum,
  onChangeSelection,
  onChangeZoom,
  onChangeScrollOffset,
  onChangeSpeedRate,
  onChangeFadeIn,
  onChangeFadeOut,
  onAddMarker,
  onRemoveMarker,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const meterRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragIntent | null>(null);
  const [stretchHint, setStretchHint] = useState<string | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(900);

  // Precompute multi-channel min/max peak envelopes once per PCM buffer for effortless 60fps drawing
  const peaks = useMemo(() => {
    const chCount = Math.min(2, pcm.channels.length);
    const totalSamples = pcm.channels[0]?.length ?? 0;
    const out: Array<{ min: Float32Array; max: Float32Array }> = [];
    for (let c = 0; c < chCount; c++) {
      const src = pcm.channels[c];
      const minArr = new Float32Array(PEAK_BUCKETS);
      const maxArr = new Float32Array(PEAK_BUCKETS);
      if (totalSamples > 0) {
        const samplesPerBucket = Math.max(1, totalSamples / PEAK_BUCKETS);
        for (let b = 0; b < PEAK_BUCKETS; b++) {
          const s = Math.floor(b * samplesPerBucket);
          const e = Math.min(totalSamples, Math.max(s + 1, Math.floor((b + 1) * samplesPerBucket)));
          const step = Math.max(1, Math.floor((e - s) / 64));
          let mn = 0;
          let mx = 0;
          for (let i = s; i < e; i += step) {
            const v = src[i];
            if (v < mn) mn = v;
            if (v > mx) mx = v;
          }
          minArr[b] = mn;
          maxArr[b] = mx;
        }
      }
      out.push({ min: minArr, max: maxArr });
    }
    return out;
  }, [pcm]);

  const visibleSpanSec = Math.max(0.2, durationSec / Math.max(1, zoom));
  const clampedScrollSec = Math.max(0, Math.min(Math.max(0, durationSec - visibleSpanSec), scrollOffsetSec));

  // Responsive container observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 80) {
          setCanvasWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const secToX = useCallback(
    (sec: number, width: number) =>
      ((sec - clampedScrollSec) / Math.max(0.01, visibleSpanSec)) * width,
    [clampedScrollSec, visibleSpanSec],
  );

  const xToSec = useCallback(
    (x: number, width: number) =>
      Math.max(0, Math.min(durationSec, clampedScrollSec + (x / Math.max(1, width)) * visibleSpanSec)),
    [clampedScrollSec, durationSec, visibleSpanSec],
  );

  // Main 60fps waveform + spectrum + VU meter render loop
  useEffect(() => {
    let rafId = 0;
    const freqData = new Uint8Array(256);

    const drawFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cssW = Math.max(240, canvasWidth);
        const cssH = 196;
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
          canvas.width = Math.round(cssW * dpr);
          canvas.height = Math.round(cssH * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, cssW, cssH);

          const rulerH = 24;
          const waveTop = rulerH;
          const waveH = cssH - rulerH;

          // Subtle studio dark-glass canvas grid
          ctx.fillStyle = 'rgba(6, 10, 16, 0.72)';
          ctx.fillRect(0, 0, cssW, cssH);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
          ctx.fillRect(0, 0, cssW, rulerH);

          // Adaptive time ruler ticks
          const rawStep = visibleSpanSec / 8;
          const niceSteps = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
          const stepSec = niceSteps.find((s) => s >= rawStep) ?? 300;
          const firstTick = Math.ceil(clampedScrollSec / stepSec) * stepSec;

          ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textBaseline = 'middle';
          for (let t = firstTick; t <= clampedScrollSec + visibleSpanSec + 0.001; t += stepSec) {
            const x = secToX(t, cssW);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, rulerH);
            ctx.lineTo(x, cssH);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)';
            ctx.beginPath();
            ctx.moveTo(x, rulerH - 6);
            ctx.lineTo(x, rulerH);
            ctx.stroke();

            ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
            ctx.fillText(formatAudioTimecode(t), x + 4, rulerH / 2);
          }

          // Optional Live Frequency Spectrum overlay
          if (showSpectrum && analyserRef.current) {
            analyserRef.current.getByteFrequencyData(freqData);
            const bars = 64;
            const barW = cssW / bars;
            for (let b = 0; b < bars; b++) {
              const mag = freqData[b * 2] / 255;
              const barH = mag * waveH * 0.85;
              ctx.fillStyle = `rgba(6, 182, 212, ${0.12 + mag * 0.28})`;
              ctx.fillRect(b * barW, cssH - barH, Math.max(1, barW - 1), barH);
            }
          }

          // Waveform channels (Mono or Stereo split)
          const chCount = peaks.length;
          const laneH = waveH / Math.max(1, chCount);
          const waveGrad = ctx.createLinearGradient(0, waveTop, 0, cssH);
          waveGrad.addColorStop(0, '#a3e635');
          waveGrad.addColorStop(0.5, '#22d3ee');
          waveGrad.addColorStop(1, '#a3e635');

          for (let c = 0; c < chCount; c++) {
            const centerY = waveTop + laneH * (c + 0.5);
            const ampScale = laneH * 0.44;
            // Center zero line
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, centerY);
            ctx.lineTo(cssW, centerY);
            ctx.stroke();

            const { min, max } = peaks[c];
            ctx.fillStyle = waveGrad;
            for (let px = 0; px < cssW; px += 2) {
              const t0 = xToSec(px, cssW);
              const t1 = xToSec(px + 2, cssW);
              const b0 = Math.max(0, Math.min(PEAK_BUCKETS - 1, Math.floor((t0 / Math.max(0.01, durationSec)) * PEAK_BUCKETS)));
              const b1 = Math.max(b0, Math.min(PEAK_BUCKETS - 1, Math.floor((t1 / Math.max(0.01, durationSec)) * PEAK_BUCKETS)));
              let mn = 0;
              let mx = 0;
              for (let b = b0; b <= b1; b++) {
                if (min[b] < mn) mn = min[b];
                if (max[b] > mx) mx = max[b];
              }
              const yTop = centerY - mx * ampScale;
              const yBot = centerY - mn * ampScale;
              const h = Math.max(1.5, yBot - yTop);
              ctx.fillRect(px, yTop, 1.5, h);
            }
          }

          // Fade-In & Fade-Out shaded curves
          if (fadeInSec > 0.01) {
            const fx = Math.max(0, Math.min(cssW, secToX(fadeInSec, cssW)));
            const x0 = Math.max(0, secToX(0, cssW));
            if (fx > x0) {
              ctx.fillStyle = 'rgba(163, 230, 53, 0.14)';
              ctx.beginPath();
              ctx.moveTo(x0, waveTop);
              ctx.lineTo(fx, waveTop);
              ctx.lineTo(x0, cssH);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = '#a3e635';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(x0, cssH);
              ctx.quadraticCurveTo((x0 + fx) / 2, waveTop + waveH * 0.25, fx, waveTop);
              ctx.stroke();
            }
          }

          if (fadeOutSec > 0.01) {
            const fxStart = secToX(Math.max(0, durationSec - fadeOutSec), cssW);
            const xEnd = secToX(durationSec, cssW);
            if (xEnd > fxStart) {
              ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
              ctx.beginPath();
              ctx.moveTo(fxStart, waveTop);
              ctx.lineTo(xEnd, waveTop);
              ctx.lineTo(xEnd, cssH);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = '#22d3ee';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(fxStart, waveTop);
              ctx.quadraticCurveTo((fxStart + xEnd) / 2, waveTop + waveH * 0.25, xEnd, cssH);
              ctx.stroke();
            }
          }

          // Selection Region + Draggable Start / End Handles
          if (selection && selection.endSec > selection.startSec + 0.01) {
            const sx = secToX(selection.startSec, cssW);
            const ex = secToX(selection.endSec, cssW);
            const drawStart = Math.max(0, sx);
            const drawEnd = Math.min(cssW, ex);
            if (drawEnd > drawStart) {
              ctx.fillStyle = 'rgba(163, 230, 53, 0.16)';
              ctx.fillRect(drawStart, waveTop, drawEnd - drawStart, waveH);
            }
            if (sx >= 0 && sx <= cssW) {
              ctx.strokeStyle = '#a3e635';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(sx, waveTop);
              ctx.lineTo(sx, cssH);
              ctx.stroke();
              ctx.fillStyle = '#a3e635';
              ctx.fillRect(sx - 4, waveTop, 8, 14);
            }
            if (ex >= 0 && ex <= cssW) {
              ctx.strokeStyle = '#22d3ee';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(ex, waveTop);
              ctx.lineTo(ex, cssH);
              ctx.stroke();
              ctx.fillStyle = '#22d3ee';
              ctx.fillRect(ex - 4, waveTop, 8, 14);
            }
          }

          // Markers
          for (const m of markers) {
            const mx = secToX(m.timeSec, cssW);
            if (mx < 0 || mx > cssW) continue;
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(mx, rulerH);
            ctx.lineTo(mx, cssH);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.moveTo(mx, rulerH);
            ctx.lineTo(mx - 5, rulerH - 8);
            ctx.lineTo(mx + 5, rulerH - 8);
            ctx.closePath();
            ctx.fill();
          }

          // 60fps Glowing Playhead
          const phX = secToX(playheadSecRef.current, cssW);
          if (phX >= 0 && phX <= cssW) {
            ctx.save();
            ctx.shadowColor = '#a3e635';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(phX, 0);
            ctx.lineTo(phX, cssH);
            ctx.stroke();
            ctx.fillStyle = '#a3e635';
            ctx.beginPath();
            ctx.arc(phX, rulerH, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // Draw Minimap Overview
      const mm = minimapRef.current;
      if (mm) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const mw = Math.max(240, canvasWidth);
        const mh = 26;
        if (mm.width !== Math.round(mw * dpr) || mm.height !== Math.round(mh * dpr)) {
          mm.width = Math.round(mw * dpr);
          mm.height = Math.round(mh * dpr);
        }
        const mctx = mm.getContext('2d');
        if (mctx && peaks[0]) {
          mctx.save();
          mctx.scale(dpr, dpr);
          mctx.fillStyle = 'rgba(4, 7, 13, 0.85)';
          mctx.fillRect(0, 0, mw, mh);

          const { min, max } = peaks[0];
          mctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
          for (let px = 0; px < mw; px += 2) {
            const b = Math.min(PEAK_BUCKETS - 1, Math.floor((px / mw) * PEAK_BUCKETS));
            const h = Math.max(1, (max[b] - min[b]) * (mh * 0.42));
            mctx.fillRect(px, (mh - h) / 2, 1.5, h);
          }

          // Active zoom viewport rectangle
          const vx = (clampedScrollSec / Math.max(0.01, durationSec)) * mw;
          const vw = Math.max(14, (visibleSpanSec / Math.max(0.01, durationSec)) * mw);
          mctx.fillStyle = 'rgba(163, 230, 53, 0.16)';
          mctx.fillRect(vx, 0, vw, mh);
          mctx.strokeStyle = 'rgba(163, 230, 53, 0.75)';
          mctx.lineWidth = 1.5;
          mctx.strokeRect(vx + 0.75, 0.75, vw - 1.5, mh - 1.5);

          // Playhead tick on minimap
          const mpx = (playheadSecRef.current / Math.max(0.01, durationSec)) * mw;
          mctx.fillStyle = '#ffffff';
          mctx.fillRect(mpx - 0.75, 0, 1.5, mh);
          mctx.restore();
        }
      }

      // Draw Live Stereo VU / Peak Meter
      const meter = meterRef.current;
      if (meter) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = 28;
        const h = 196;
        if (meter.width !== Math.round(w * dpr) || meter.height !== Math.round(h * dpr)) {
          meter.width = Math.round(w * dpr);
          meter.height = Math.round(h * dpr);
        }
        const vctx = meter.getContext('2d');
        if (vctx) {
          vctx.save();
          vctx.scale(dpr, dpr);
          vctx.fillStyle = 'rgba(6, 10, 16, 0.85)';
          vctx.fillRect(0, 0, w, h);

          const lv = vuLevelsRef.current;
          const grad = vctx.createLinearGradient(0, h, 0, 0);
          grad.addColorStop(0, '#06b6d4');
          grad.addColorStop(0.65, '#a3e635');
          grad.addColorStop(0.88, '#facc15');
          grad.addColorStop(1, '#ef4444');

          const lh = Math.max(2, lv.leftPeak * (h - 14));
          const rh = Math.max(2, lv.rightPeak * (h - 14));
          vctx.fillStyle = grad;
          vctx.fillRect(4, h - 6 - lh, 8, lh);
          vctx.fillRect(16, h - 6 - rh, 8, rh);

          vctx.fillStyle = 'rgba(255,255,255,0.45)';
          vctx.font = '8px monospace';
          vctx.fillText('L', 5, 10);
          vctx.fillText('R', 17, 10);
          vctx.restore();
        }
      }

      if (isPlaying || showSpectrum) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    analyserRef,
    canvasWidth,
    clampedScrollSec,
    durationSec,
    fadeInSec,
    fadeOutSec,
    isPlaying,
    markers,
    peaks,
    playheadSec,
    playheadSecRef,
    secToX,
    selection,
    showSpectrum,
    visibleSpanSec,
    vuLevelsRef,
    xToSec,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sec = xToSec(x, rect.width);

    // Check if clicking near Fade-In handle
    if (y < 52 && fadeInSec > 0.05 && Math.abs(x - secToX(fadeInSec, rect.width)) < 12) {
      dragRef.current = { kind: 'fade-in' };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Check if clicking near Fade-Out handle
    if (
      y < 52 &&
      fadeOutSec > 0.05 &&
      Math.abs(x - secToX(Math.max(0, durationSec - fadeOutSec), rect.width)) < 12
    ) {
      dragRef.current = { kind: 'fade-out' };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Check selection start/end handles
    if (selection) {
      const sx = secToX(selection.startSec, rect.width);
      const ex = secToX(selection.endSec, rect.width);
      if (Math.abs(x - sx) < 10) {
        dragRef.current = { kind: 'handle-start' };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      if (Math.abs(x - ex) < 10) {
        dragRef.current = { kind: 'handle-end' };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Clicking top ruler seeks directly; dragging waveform body creates a precision selection
    if (y <= 26) {
      onSeek(sec);
      return;
    }

    onSeek(sec);
    dragRef.current = { kind: 'select', anchorSec: sec };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const sec = xToSec(x, rect.width);

    if (drag.kind === 'select') {
      if (Math.abs(sec - drag.anchorSec) > 0.04) {
        onChangeSelection({
          startSec: Math.min(drag.anchorSec, sec),
          endSec: Math.max(drag.anchorSec, sec),
        });
      }
    } else if (drag.kind === 'handle-start' && selection) {
      onChangeSelection({
        startSec: Math.min(selection.endSec - 0.05, Math.max(0, sec)),
        endSec: selection.endSec,
      });
    } else if (drag.kind === 'handle-end' && selection) {
      onChangeSelection({
        startSec: selection.startSec,
        endSec: Math.max(selection.startSec + 0.05, Math.min(durationSec, sec)),
      });
    } else if (drag.kind === 'fade-in') {
      onChangeFadeIn(Math.max(0, Math.min(Math.min(15, durationSec * 0.5), Number(sec.toFixed(2)))));
    } else if (drag.kind === 'fade-out') {
      onChangeFadeOut(
        Math.max(0, Math.min(Math.min(15, durationSec * 0.5), Number((durationSec - sec).toFixed(2)))),
      );
    }
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const cursorSec = xToSec(e.clientX - rect.left, rect.width);
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      const nextZoom = Math.max(1, Math.min(40, Number((zoom * factor).toFixed(2))));
      const nextSpan = durationSec / nextZoom;
      const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
      const nextScroll = Math.max(0, Math.min(Math.max(0, durationSec - nextSpan), cursorSec - ratio * nextSpan));
      onChangeZoom(nextZoom);
      onChangeScrollOffset(nextScroll);
    } else if (zoom > 1) {
      const deltaSec = ((e.deltaX || e.deltaY) / 400) * visibleSpanSec;
      onChangeScrollOffset(
        Math.max(0, Math.min(Math.max(0, durationSec - visibleSpanSec), clampedScrollSec + deltaSec)),
      );
    }
  };

  // Dedicated Right-Edge Time-Stretch Handle drag
  const handleStretchPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragRef.current = {
      kind: 'time-stretch',
      startClientX: e.clientX,
      initialRate: speedRate,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStretchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'time-stretch') return;
    // Dragging right = stretch longer (slower rate); dragging left = compress shorter (faster rate)
    const dx = e.clientX - drag.startClientX;
    const scaleDelta = Math.pow(2, -dx / 180);
    const nextRate = Math.max(0.25, Math.min(4.0, Number((drag.initialRate * scaleDelta).toFixed(2))));
    onChangeSpeedRate(nextRate);
    const targetDur = durationSec / nextRate;
    setStretchHint(`${nextRate.toFixed(2)}× · ${formatAudioTimecode(targetDur)}`);
  };

  const handleStretchPointerUp = () => {
    dragRef.current = null;
    setStretchHint(null);
  };

  // Minimap click/drag viewport pan
  const handleMinimapPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickSec = ((e.clientX - rect.left) / Math.max(1, rect.width)) * durationSec;
    const nextScroll = Math.max(0, Math.min(Math.max(0, durationSec - visibleSpanSec), clickSec - visibleSpanSec / 2));
    onChangeScrollOffset(nextScroll);
    dragRef.current = { kind: 'minimap', startClientX: e.clientX, initialScroll: nextScroll };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMinimapPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.kind !== 'minimap') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dxSec = ((e.clientX - drag.startClientX) / Math.max(1, rect.width)) * durationSec;
    onChangeScrollOffset(
      Math.max(0, Math.min(Math.max(0, durationSec - visibleSpanSec), drag.initialScroll + dxSec)),
    );
  };

  return (
    <section className="nl-studio-glass-panel rounded-2xl p-3 space-y-2.5 select-none">
      {/* Main Waveform + Right-Edge Time-Stretch Handle + Stereo VU Meter */}
      <div className="flex items-stretch gap-2" dir="ltr">
        <div
          ref={containerRef}
          className="relative flex-1 min-w-0 rounded-xl overflow-hidden border border-white/12 bg-black/50"
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onWheel={handleWheelZoom}
            className="block w-full h-[196px] cursor-crosshair touch-none"
          />

          {/* Right-Edge Time-Stretch Handle */}
          <div
            role="slider"
            aria-label="مقبض التمديد الزمني (Time-Stretch)"
            aria-valuemin={0.25}
            aria-valuemax={4}
            aria-valuenow={speedRate}
            tabIndex={0}
            title="اسحب يميناً أو يساراً لتمديد أو ضغط المدة الزمنية مباشرة"
            onPointerDown={handleStretchPointerDown}
            onPointerMove={handleStretchPointerMove}
            onPointerUp={handleStretchPointerUp}
            className="absolute top-6 bottom-0 right-0 w-3.5 cursor-ew-resize bg-gradient-to-l from-lime-400/35 to-transparent hover:from-lime-400/65 flex items-center justify-center transition-colors group"
          >
            <div className="w-1 h-10 rounded-full bg-lime-300/90 group-hover:scale-y-125 transition-transform" />
          </div>

          {stretchHint && (
            <div className="absolute top-8 right-5 rounded-lg border border-lime-300/50 bg-black/85 px-2.5 py-1 text-[11px] font-mono font-bold text-lime-200 tabular-nums pointer-events-none">
              Time-Stretch: {stretchHint}
            </div>
          )}

          {selection && selection.endSec > selection.startSec + 0.01 && (
            <div className="absolute bottom-2 left-2 rounded-md border border-lime-300/35 bg-black/75 px-2 py-0.5 text-[10px] font-mono text-lime-200 tabular-nums pointer-events-none">
              Selection: {formatAudioTimecode(selection.startSec)} → {formatAudioTimecode(selection.endSec)} (
              {(selection.endSec - selection.startSec).toFixed(2)}s)
            </div>
          )}
        </div>

        {/* Live Stereo VU Meter */}
        <div className="shrink-0 rounded-xl overflow-hidden border border-white/12 bg-black/60 flex flex-col items-center">
          <canvas ref={meterRef} className="block w-[28px] h-[196px]" />
        </div>
      </div>

      {/* Minimap Overview Strip */}
      <div className="rounded-lg overflow-hidden border border-white/10 bg-black/60" dir="ltr">
        <canvas
          ref={minimapRef}
          onPointerDown={handleMinimapPointerDown}
          onPointerMove={handleMinimapPointerMove}
          onPointerUp={handleCanvasPointerUp}
          className="block w-full h-[26px] cursor-grab active:cursor-grabbing touch-none"
        />
      </div>

      {/* Markers Strip (when present) */}
      {markers.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="text-neutral-400">العلامات:</span>
          {markers.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-amber-100"
            >
              <button
                type="button"
                onClick={() => onSeek(m.timeSec)}
                className="font-mono hover:underline cursor-pointer tabular-nums"
              >
                {m.label} ({formatAudioTimecode(m.timeSec)})
              </button>
              <button
                type="button"
                onClick={() => onRemoveMarker(m.id)}
                className="text-amber-300/70 hover:text-white cursor-pointer"
                aria-label="حذف العلامة"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pro Transport & Zoom Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {/* Transport Controls */}
        <div className="flex items-center gap-1.5" dir="ltr">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-lime-300 text-black hover:bg-lime-200 transition-colors cursor-pointer shadow-[0_0_18px_rgba(163,230,53,0.32)]"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              onStop();
              onSeek(0);
            }}
            aria-label="إيقاف والعودة للبداية"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-white hover:bg-white/12 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, playheadSec - 5))}
            title="رجوع 5 ثوانٍ (J)"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/12 cursor-pointer"
          >
            <Rewind className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(durationSec, playheadSec + 5))}
            title="تقديم 5 ثوانٍ (L)"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/12 cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="تكرار التشغيل / التحديد"
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              isLooping
                ? 'border-lime-300/60 bg-lime-400/20 text-lime-200'
                : 'border-white/15 bg-white/[0.04] text-neutral-300 hover:bg-white/10'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>تكرار</span>
          </button>
          <button
            type="button"
            onClick={onAddMarker}
            title="إضافة علامة عند المؤشر (M)"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-white/15 bg-white/[0.04] text-neutral-300 hover:bg-white/10 text-[11px] cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">علامة</span>
          </button>
        </div>

        {/* Center Timecode Readout */}
        <div
          dir="ltr"
          className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/55 px-3 py-1.5 font-mono text-xs tabular-nums"
        >
          <span className="text-lime-300 font-bold">{formatAudioTimecode(playheadSec)}</span>
          <span className="text-neutral-500">/</span>
          <span className="text-neutral-200">{formatAudioTimecode(durationSec)}</span>
          {Math.abs(speedRate - 1) > 0.01 && (
            <span className="text-[10px] text-cyan-300">
              → {formatAudioTimecode(effectiveDurationSec)} ({speedRate.toFixed(2)}×)
            </span>
          )}
        </div>

        {/* Right View & Zoom Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSpectrum}
            title="إظهار / إخفاء الطيف الترددي الحي"
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
              showSpectrum
                ? 'border-cyan-300/60 bg-cyan-400/20 text-cyan-100'
                : 'border-white/15 bg-white/[0.04] text-neutral-300 hover:bg-white/10'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">طيف</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeZoom(Math.max(1, Number((zoom / 1.4).toFixed(2))))}
            aria-label="تصغير"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.04] text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-neutral-300 w-10 text-center tabular-nums" dir="ltr">
            {zoom.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => onChangeZoom(Math.min(40, Number((zoom * 1.4).toFixed(2))))}
            aria-label="تكبير"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.04] text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeZoom(1);
              onChangeScrollOffset(0);
            }}
            title="ملاءمة كامل المسار"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/15 bg-white/[0.04] text-neutral-200 hover:bg-white/10 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
