/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Sticky synchronized audio playback transport + Global Timing Shift toolbar
 * for the interactive Sub Timing Inspector.
 */

import { useState } from 'react';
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
  playhead: number;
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

export function SubSyncedPlayerBar({
  hasAudio,
  isPlaying,
  playhead,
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
    <div className="sticky top-16 z-10 border-b border-white/10 bg-slate-950/95 backdrop-blur-xl px-4 sm:px-5 py-3.5 flex flex-col gap-3">
      {/* Row 1: Synchronized Audio Player Transport */}
      {hasAudio && (
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الصوت'}
            className="w-9 h-9 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          {/* Scrubbable Timeline */}
          <div className="flex-1 min-w-[180px] flex items-center gap-2.5" dir="ltr">
            <span className="text-xs font-mono tabular-nums text-sky-300 shrink-0 w-[64px]">
              {fmtClock(playhead)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0.5, duration)}
              step={0.01}
              value={Math.min(playhead, Math.max(0.5, duration))}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="شريط تقديم الصوت المتزامن"
              className="flex-1 accent-sky-400 cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0 w-[64px] text-right">
              {fmtClock(duration)}
            </span>
          </div>

          {/* Speed Selector */}
          <div
            className="inline-flex items-center rounded-lg border border-white/10 bg-slate-900 p-0.5"
            role="group"
            aria-label="سرعة التشغيل"
            dir="ltr"
          >
            {SPEED_OPTIONS.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onChangeSpeed(rate)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                  playbackRate === rate
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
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
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              autoScroll
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-slate-200'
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
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/10 bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 text-xs font-medium text-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5 text-sky-400" />
            <span>الاستماع للسطر المحدد</span>
          </button>

          <button
            type="button"
            disabled={!hasSelectedLine}
            onClick={onToggleLoopSelectedLine}
            aria-pressed={loopSelectedLine}
            className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              loopSelectedLine
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
            title="تكرار تشغيل السطر المحدد باستمرار لضبط التوقيت بالأذن"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>تكرار السطر</span>
          </button>
        </div>
      )}

      {/* Row 2: Global Timing Shift Bar + Undo + Re-normalize + Rebuild Exports */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 ml-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span>إزاحة شاملة:</span>
          </span>

          {([-200, -50, 50, 200] as const).map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => onGlobalShift(delta)}
              dir="ltr"
              className="h-7 px-2 rounded-md border border-white/10 bg-slate-900 hover:bg-slate-800 hover:border-sky-400/40 text-[11px] font-mono tabular-nums text-slate-200 transition-colors cursor-pointer"
            >
              {delta > 0 ? `+${delta}ms` : `${delta}ms`}
            </button>
          ))}

          <div className="inline-flex items-center gap-1 mr-1" dir="ltr">
            <input
              type="number"
              step={10}
              min={-30000}
              max={30000}
              value={customShiftMs}
              onChange={(e) => setCustomShiftMs(e.target.value)}
              aria-label="إزاحة مخصصة بالميلي ثانية"
              className="w-20 h-7 px-2 rounded-md bg-slate-900 border border-white/15 text-[11px] font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleApplyCustomShift}
              className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-slate-100 cursor-pointer"
            >
              تطبيق (ms)
            </button>
          </div>

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 text-[11px] font-medium text-slate-200 cursor-pointer disabled:cursor-not-allowed"
            title="التراجع عن آخر تعديل في التوقيت"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>تراجع</span>
          </button>

          <button
            type="button"
            onClick={onRenormalize}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-medium text-slate-200 cursor-pointer"
            title="تصحيح أي تداخل بين الكلمات والأسطر تلقائياً"
          >
            <Wand2 className="w-3.5 h-3.5 text-sky-400" />
            <span>منع التداخل</span>
          </button>
        </div>

        {/* Instant Rebuild All Exports & ZIP button */}
        <button
          type="button"
          onClick={onRebuildExports}
          className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
            isDirty
              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
              : 'bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200'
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
