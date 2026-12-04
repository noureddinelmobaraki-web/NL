/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent floating voice call bubble shown while browsing other NL pages.
 * GPU-composited drag + edge snapping, audio-reactive halo, quick Mute/End/Restore,
 * and subtle pre-disconnect silence countdown whisper.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import {
  getCallMeterSnapshot,
  isCallPhaseActive,
  useCallSessionStore,
} from './callSessionStore';

const BUBBLE_W = 228;
const BUBBLE_H = 54;
const EDGE_MARGIN = 12;

function clampPosition(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 16, y: 88 };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUBBLE_W - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUBBLE_H - EDGE_MARGIN);
  return {
    x: Math.min(maxX, Math.max(EDGE_MARGIN, x)),
    y: Math.min(maxY, Math.max(64, y)),
  };
}

function getDefaultPosition(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 16, y: 92 };
  const isNarrow = window.innerWidth < 640;
  return clampPosition(
    isNarrow ? window.innerWidth - BUBBLE_W - EDGE_MARGIN : window.innerWidth - BUBBLE_W - 20,
    isNarrow ? window.innerHeight - BUBBLE_H - 96 : 84,
  );
}

export function FloatingCallBubble() {
  const { isCallOpen } = useAppContext();
  const phase = useCallSessionStore((s) => s.phase);
  const viewMode = useCallSessionStore((s) => s.viewMode);
  const muted = useCallSessionStore((s) => s.muted);
  const silenceWarningSecondsLeft = useCallSessionStore((s) => s.silenceWarningSecondsLeft);
  const toggleMute = useCallSessionStore((s) => s.toggleMute);
  const endCall = useCallSessionStore((s) => s.endCall);
  const restoreFullCall = useCallSessionStore((s) => s.restoreFullCall);
  const keepActive = useCallSessionStore((s) => s.keepActive);

  const visible = isCallPhaseActive(phase) && (viewMode === 'floating' || !isCallOpen);

  const [pos, setPos] = useState<{ x: number; y: number }>(() => getDefaultPosition());
  const [isDragging, setIsDragging] = useState(false);

  const posRef = useRef(pos);
  posRef.current = pos;

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const suppressTapRef = useRef(false);
  const pulseRingRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const clampCurrent = () => {
      setPos((prev) => {
        const next = clampPosition(prev.x, prev.y);
        return next.x === prev.x && next.y === prev.y ? prev : next;
      });
    };
    clampCurrent();
    window.addEventListener('resize', clampCurrent);
    return () => window.removeEventListener('resize', clampCurrent);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    const animate = () => {
      const ring = pulseRingRef.current;
      if (ring) {
        const meter = getCallMeterSnapshot();
        const energy = Math.min(1, Math.max(meter.outputLevel * 1.45, muted ? 0 : meter.inputLevel * 1.2));
        const scale = 1 + energy * 0.42;
        const opacity = 0.25 + energy * 0.65;
        ring.style.transform = `scale(${scale.toFixed(3)})`;
        ring.style.opacity = opacity.toFixed(3);
      }
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visible, muted]);

  const handlePointerDown = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('[data-bubble-action="true"]')) return;

    dragStateRef.current = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      originX: posRef.current.x,
      originY: posRef.current.y,
      moved: false,
    };
    setIsDragging(true);
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch {
      /* ignore pointer capture failure */
    }
  }, []);

  const handlePointerMove = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== ev.pointerId) return;

    const dx = ev.clientX - drag.startX;
    const dy = ev.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= 6) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    setPos(clampPosition(drag.originX + dx, drag.originY + dy));
  }, []);

  const finishDrag = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== ev.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);

    if (drag.moved) {
      suppressTapRef.current = true;
      window.setTimeout(() => {
        suppressTapRef.current = false;
      }, 60);

      // Edge-snap cleanly to nearest horizontal side
      const midX = posRef.current.x + BUBBLE_W / 2;
      const snapLeft = midX < window.innerWidth / 2;
      const targetX = snapLeft ? EDGE_MARGIN : window.innerWidth - BUBBLE_W - EDGE_MARGIN;
      setPos(clampPosition(targetX, posRef.current.y));
    }
  }, []);

  const handleRestoreClick = useCallback(() => {
    if (suppressTapRef.current) return;
    restoreFullCall();
  }, [restoreFullCall]);

  if (!visible || typeof document === 'undefined') return null;

  const statusLabel =
    phase === 'connecting'
      ? 'جاري الاتصال'
      : phase === 'thinking'
        ? 'يفكر...'
        : phase === 'speaking'
          ? 'يتحدث'
          : muted
            ? 'مكتوم'
            : 'يستمع';

  const warningAbove = pos.y > 140;

  return createPortal(
    <div
      dir="rtl"
      data-floating-call-bubble="true"
      className={`fixed top-0 left-0 z-[2147483620] select-none [html[data-island-open="true"]_&]:opacity-0 [html[data-island-open="true"]_&]:pointer-events-none ${
        isDragging ? '' : 'transition-transform duration-200 ease-out'
      }`}
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: `${BUBBLE_W}px`,
      }}
    >
      {/* Gentle Pre-Shutdown Silence Warning Whisper */}
      {silenceWarningSecondsLeft !== null && (
        <div
          className={`absolute inset-x-0 ${
            warningAbove ? 'bottom-full mb-2' : 'top-full mt-2'
          } rounded-2xl bg-neutral-950/92 text-white border border-white/15 px-3 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.42)] backdrop-blur-xl flex items-center justify-between gap-2 text-[11px]`}
        >
          <span className="truncate font-medium">
            {`صمت مطوّل — ستُغلق المكالمة خلال ${silenceWarningSecondsLeft} ث`}
          </span>
          <button
            type="button"
            data-bubble-action="true"
            onClick={(e) => {
              e.stopPropagation();
              keepActive();
            }}
            className="shrink-0 whitespace-nowrap rounded-lg bg-white text-neutral-950 px-2 py-1 text-[10.5px] font-bold hover:bg-neutral-200 transition-colors cursor-pointer"
          >
            إبقاء المكالمة
          </button>
        </div>
      )}

      {/* Draggable Floating Bubble Pill */}
      <div
        role="button"
        tabIndex={0}
        aria-label="العودة إلى نافذة المكالمة"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={handleRestoreClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            restoreFullCall();
          }
        }}
        className="touch-none h-[54px] w-full rounded-full bg-white/92 backdrop-blur-2xl border border-neutral-200/90 shadow-[0_14px_40px_rgba(0,0,0,0.22)] px-2.5 flex items-center justify-between gap-2 text-neutral-900 cursor-grab active:cursor-grabbing"
      >
        {/* Live Reactive Indicator Dot + Status */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative w-9 h-9 rounded-full bg-neutral-900 text-white flex items-center justify-center shrink-0">
            <span
              ref={pulseRingRef}
              aria-hidden="true"
              className={`absolute inset-0 rounded-full pointer-events-none ${
                phase === 'speaking'
                  ? 'bg-emerald-400/55'
                  : phase === 'thinking'
                    ? 'bg-amber-400/50'
                    : 'bg-sky-400/45'
              }`}
            />
            <Maximize2 className="relative z-10 w-4 h-4" aria-hidden="true" />
          </div>

          <div className="min-w-0 text-right">
            <p className="text-[11px] font-bold text-neutral-900 leading-tight truncate">
              مكالمة NL
            </p>
            <p className="text-[10px] font-medium text-neutral-500 leading-tight truncate">
              {statusLabel}
            </p>
          </div>
        </div>

        {/* Quick Mute & Hang-Up Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-bubble-action="true"
            onClick={(e) => {
              e.stopPropagation();
              toggleMute();
            }}
            aria-label={muted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
            aria-pressed={muted}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              muted
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700'
            }`}
          >
            {muted ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-bubble-action="true"
            onClick={(e) => {
              e.stopPropagation();
              void endCall('user');
            }}
            aria-label="إنهاء المكالمة"
            className="w-9 h-9 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
