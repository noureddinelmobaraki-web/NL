/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Sticky synchronized audio playback transport + Global Timing Shift toolbar
 * for the interactive Sub Timing Inspector.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  SlidersHorizontal,
  Undo2,
  Wand2,
} from 'lucide-react';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5] as const;

export interface SubSyncedPlayerBarProps {
  hasAudio: boolean;
  isPlaying: boolean;
  playhead?: number;
  audioElRef?: React.RefObject<HTMLAudioElement | null>;
  playheadRef?: React.RefObject<number>;
  seekVersion?: number;
  duration: number;
  playbackRate: number;
  autoScroll: boolean;
  loopSelectedLine: boolean;
  hasSelectedLine: boolean;
  canUndo: boolean;
  isDirty: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onChangeSpeed: (rate: number) => void;
  onToggleAutoScroll: () => void;
  onPlaySelectedLine: () => void;
  onToggleLoopSelectedLine: () => void;
  onGlobalShift: (offsetMs: number) => void;
  onUndo: () => void;
  onRenormalize: () => void;
  onRebuildExports: () => void;
}

function fmtClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.00';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

interface SubPlayheadScrubberProps {
  isPlaying: boolean;
  duration: number;
  playhead?: number;
  audioElRef?: React.RefObject<HTMLAudioElement | null>;
  playheadRef?: React.RefObject<number>;
  seekVersion?: number;
  onSeek: (sec: number) => void;
}

function SubPlayheadScrubber({
  isPlaying,
  duration,
  playhead,
  audioElRef,
  playheadRef,
  seekVersion,
  onSeek,
}: SubPlayheadScrubberProps) {
  const readTime = (): number => {
    if (typeof playhead === 'number') return playhead;
    const elTime = audioElRef?.current?.currentTime;
    if (typeof elTime === 'number' && Number.isFinite(elTime)) return elTime;
    return playheadRef?.current ?? 0;
  };

  const [displayTime, setDisplayTime] = useState<number>(readTime);

  useEffect(() => {
    setDisplayTime(readTime());
    if (!isPlaying || typeof playhead === 'number') return;

    let rafId = 0;
    let lastUpdate = 0;
    const tick = (now: number) => {
      if (now - lastUpdate >= 55) {
        lastUpdate = now;
        const next = readTime();
        setDisplayTime((prev) => (Math.abs(prev - next) >= 0.005 ? next : prev));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, playhead, audioElRef, playheadRef, seekVersion]);

  const maxDur = Math.max(0.5, duration);

  return (
    <div className="flex-1 min-w-[140px] flex items-center gap-2" dir="ltr">
      <span className="text-xs sw-font-mono font-mono tabular-nums text-[#00FFFF] shrink-0 w-[62px]">
        {fmtClock(displayTime)}
      </span>
      <input
        type="range"
        min={0}
        max={maxDur}
        step={0.01}
        value={Math.min(displayTime, maxDur)}
        onChange={(e) => {
          const val = Number(e.target.value);
          setDisplayTime(val);
          onSeek(val);
        }}
        aria-label="شريط تقديم الصوت المتزامن"
        className="flex-1 min-w-0 cursor-pointer"
      />
      <span className="text-xs sw-font-mono font-mono tabular-nums text-[#C0C0C0] shrink-0 w-[62px] text-right">
        {fmtClock(duration)}
      </span>
    </div>
  );
}

export function SubSyncedPlayerBar({
  hasAudio,
  isPlaying,
  playhead,
  audioElRef,
  playheadRef,
  seekVersion,
  duration,
  playbackRate,
  autoScroll,
  loopSelectedLine,
  hasSelectedLine,
  canUndo,
  isDirty,
  onTogglePlay,
  onSeek,
  onChangeSpeed,
  onToggleAutoScroll,
  onPlaySelectedLine,
  onToggleLoopSelectedLine,
  onGlobalShift,
  onUndo,
  onRenormalize,
  onRebuildExports,
}: SubSyncedPlayerBarProps) {
  const [customShiftMs, setCustomShiftMs] = useState<string>('0');

  const handleApplyCustomShift = () => {
    const val = Number.parseInt(customShiftMs, 10);
    if (!Number.isFinite(val) || val === 0) return;
    onGlobalShift(Math.max(-30000, Math.min(30000, val)));
    setCustomShiftMs('0');
  };

  return (
    <div className="sw-sticky-player px-3 sm:px-5 py-2 md:py-3 flex flex-col gap-1.5 md:gap-2.5">
      {/* Row 1: Compact 44px Play Button + Scrubbable Timeline (Desktop includes transport pills inline) */}
      {hasAudio && (
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الصوت'}
            className="sw-btn-primary w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          {/* Scrubbable Timeline */}
          <SubPlayheadScrubber
            isPlaying={isPlaying}
            duration={duration}
            playhead={playhead}
            audioElRef={audioElRef}
            playheadRef={playheadRef}
            seekVersion={seekVersion}
            onSeek={onSeek}
          />
        </div>
      )}

      {/* Row 2: Mobile Horizontal Pill Rail (<= 112px total sticky height) / Desktop Wrapped Controls */}
      <div className="sw-mobile-pill-rail md:justify-between md:pt-2 md:border-t md:border-[#00FFFF]/15">
        {hasAudio && (
          <>
            {/* Speed Selector */}
            <div
              className="inline-flex items-center rounded-lg border border-[#00FFFF]/25 bg-[#080824] p-0.5 shrink-0"
              role="group"
              aria-label="سرعة التشغيل"
              dir="ltr"
            >
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onChangeSpeed(rate)}
                  className={`min-h-[44px] md:min-h-[28px] px-2 rounded-md text-[11px] sw-font-mono font-mono tabular-nums transition-colors cursor-pointer shrink-0 ${
                    playbackRate === rate
                      ? 'bg-[#00FFFF] text-[#0A0A2E] font-bold'
                      : 'text-[#C0C0C0] hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            {/* Auto-Scroll & Play/Loop Selected Line */}
            <button
              type="button"
              onClick={onToggleAutoScroll}
              aria-pressed={autoScroll}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                autoScroll ? 'sw-btn-primary' : 'sw-btn-secondary'
              }`}
              title="تمرير تلقائي إلى السطر النشط أثناء التشغيل"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>تمرير تلقائي</span>
            </button>

            <button
              type="button"
              disabled={!hasSelectedLine}
              onClick={onPlaySelectedLine}
              className="sw-btn-secondary inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[32px] px-2.5 disabled:opacity-40 text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-3.5 h-3.5 text-[#00FFFF]" />
              <span>الاستماع للسطر المحدد</span>
            </button>

            <button
              type="button"
              disabled={!hasSelectedLine}
              onClick={onToggleLoopSelectedLine}
              aria-pressed={loopSelectedLine}
              className={`inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                loopSelectedLine ? 'sw-btn-primary' : 'sw-btn-secondary'
              }`}
              title="تكرار تشغيل السطر المحدد باستمرار لضبط التوقيت بالأذن"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>تكرار السطر</span>
            </button>
          </>
        )}

        {/* Global Timing Shift Controls */}
        <span className="inline-flex items-center gap-1.5 text-xs text-[#C0C0C0] shrink-0 whitespace-nowrap">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#00FFFF]" />
          <span>إزاحة شاملة:</span>
        </span>

        {([-200, -50, 50, 200] as const).map((delta) => (
          <button
            key={delta}
            type="button"
            onClick={() => onGlobalShift(delta)}
            dir="ltr"
            className="sw-btn-secondary min-h-[44px] md:min-h-[30px] px-2.5 text-[11px] sw-font-mono font-mono tabular-nums cursor-pointer shrink-0 whitespace-nowrap"
          >
            {delta > 0 ? `+${delta}ms` : `${delta}ms`}
          </button>
        ))}

        <div className="inline-flex items-center gap-1 shrink-0" dir="ltr">
          <input
            type="number"
            step={10}
            min={-30000}
            max={30000}
            value={customShiftMs}
            onChange={(e) => setCustomShiftMs(e.target.value)}
            aria-label="إزاحة مخصصة بالميلي ثانية"
            className="sw-input w-20 min-h-[44px] md:min-h-[30px] px-2 text-base lg:text-[11px] sw-font-mono font-mono tabular-nums"
          />
          <button
            type="button"
            onClick={handleApplyCustomShift}
            className="sw-btn-secondary min-h-[44px] md:min-h-[30px] px-2.5 text-[11px] cursor-pointer whitespace-nowrap"
          >
            تطبيق (ms)
          </button>
        </div>

        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          className="sw-btn-ghost inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 disabled:opacity-35 text-[11px] font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          title="التراجع عن آخر تعديل في التوقيت"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>تراجع</span>
        </button>

        <button
          type="button"
          onClick={onRenormalize}
          className="sw-btn-ghost inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[30px] px-2.5 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0"
          title="تصحيح أي تداخل بين الكلمات والأسطر تلقائياً"
        >
          <Wand2 className="w-3.5 h-3.5 text-[#00FFFF]" />
          <span>منع التداخل</span>
        </button>

        {/* Instant Rebuild All Exports & ZIP button */}
        <button
          type="button"
          onClick={onRebuildExports}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[32px] px-3.5 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap ${
            isDirty ? 'sw-btn-primary' : 'sw-btn-secondary'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>
            {isDirty
              ? 'إعادة توليد كل ملفات الترجمة و ZIP من التعديلات'
              : 'تحديث حزمة الترجمة و ZIP'}
          </span>
        </button>
      </div>
    </div>
  );
}
