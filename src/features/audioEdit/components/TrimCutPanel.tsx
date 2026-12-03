/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mode 1: Trim, Cut, Silence Removal, Fade Curves & Structural Audio Editing.
 */

import React, { useState } from 'react';
import {
  CopyPlus,
  Crop,
  PlusCircle,
  RotateCcw,
  Scissors,
  Sparkles,
  SplitSquareHorizontal,
  VolumeX,
} from 'lucide-react';
import type { AudioSelectionRange, FadeCurveType, TrimFadeSettings } from '../audioEdit.types';

export interface TrimCutPanelProps {
  durationSec: number;
  selection: AudioSelectionRange | null;
  trim: TrimFadeSettings;
  onChangeSelection: (sel: AudioSelectionRange | null) => void;
  onPatchTrim: (patch: Partial<TrimFadeSettings>) => void;
  onTrimToSelection: () => void;
  onCutSelection: () => void;
  onSilenceSelection: () => void;
  onSplitAtPlayhead: () => void;
  onDuplicateSelection: (repeats: number) => void;
  onInsertSilence: (sec: number) => void;
  onAutoRemoveSilence: () => void;
  onReverseAudio: () => void;
}

export const TrimCutPanel: React.FC<TrimCutPanelProps> = ({
  durationSec,
  selection,
  trim,
  onChangeSelection,
  onPatchTrim,
  onTrimToSelection,
  onCutSelection,
  onSilenceSelection,
  onSplitAtPlayhead,
  onDuplicateSelection,
  onInsertSilence,
  onAutoRemoveSilence,
  onReverseAudio,
}) => {
  const [silenceInsertSec, setSilenceInsertSec] = useState(1.0);
  const [duplicateRepeats, setDuplicateRepeats] = useState(1);

  const hasSelection = selection !== null && selection.endSec - selection.startSec >= 0.05;
  const selStart = selection?.startSec ?? 0;
  const selEnd = selection?.endSec ?? durationSec;

  const updateStart = (val: number) => {
    const clamped = Math.max(0, Math.min(selEnd - 0.05, Number.isFinite(val) ? val : 0));
    onChangeSelection({ startSec: Number(clamped.toFixed(2)), endSec: Number(selEnd.toFixed(2)) });
  };

  const updateEnd = (val: number) => {
    const clamped = Math.max(selStart + 0.05, Math.min(durationSec, Number.isFinite(val) ? val : durationSec));
    onChangeSelection({ startSec: Number(selStart.toFixed(2)), endSec: Number(clamped.toFixed(2)) });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
      {/* Column 1: Precision Selection & Core Cut Operations */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white flex items-center gap-1.5">
            <Scissors className="w-4 h-4 text-lime-300" />
            <span>القص والتقطيع الدقيق</span>
          </h3>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={trim.snapToZeroCrossing}
              onChange={(e) => onPatchTrim({ snapToZeroCrossing: e.target.checked })}
              className="accent-lime-400"
            />
            <span>التقاطع الصفري (Zero-Cross)</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[11px] text-neutral-400">بداية التحديد (ثانية)</span>
            <input
              type="number"
              step={0.01}
              min={0}
              max={durationSec}
              value={Number(selStart.toFixed(2))}
              onChange={(e) => updateStart(Number(e.target.value))}
              className="w-full h-9 px-2.5 rounded-lg border border-white/15 bg-black/60 text-white font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-neutral-400">نهاية التحديد (ثانية)</span>
            <input
              type="number"
              step={0.01}
              min={0}
              max={durationSec}
              value={Number(selEnd.toFixed(2))}
              onChange={(e) => updateEnd(Number(e.target.value))}
              className="w-full h-9 px-2.5 rounded-lg border border-white/15 bg-black/60 text-white font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onTrimToSelection}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-lime-300 text-black font-bold hover:bg-lime-200 disabled:opacity-40 cursor-pointer"
          >
            <Crop className="w-3.5 h-3.5" />
            <span>إبقاء المحدد فقط</span>
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onCutSelection}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-red-400/35 bg-red-500/15 text-red-100 font-semibold hover:bg-red-500/25 disabled:opacity-40 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>حذف المحدد (Crossfade)</span>
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onSilenceSelection}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-100 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            <VolumeX className="w-3.5 h-3.5 text-cyan-300" />
            <span>كتم الجزء المحدد</span>
          </button>
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-100 hover:bg-white/10 cursor-pointer"
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5 text-amber-300" />
            <span>تقسيم عند المؤشر</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={onReverseAudio}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-100 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-lime-300" />
            <span>{hasSelection ? 'عكس المحدد (Reverse)' : 'عكس المسار بالكامل'}</span>
          </button>
          {hasSelection && (
            <button
              type="button"
              onClick={() => onChangeSelection(null)}
              className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer"
            >
              إلغاء التحديد
            </button>
          )}
        </div>
      </div>

      {/* Column 2: Fade In / Fade Out Curves */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white">تلاشي الدخول والخروج (Fades)</h3>
          <span className="text-[10px] text-neutral-400">قابل للسحب على الموجة</span>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-300">دخول تدريجي (Fade In)</span>
            <span className="font-mono text-lime-300 tabular-nums">{trim.fadeInSec.toFixed(2)} ث</span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            step={0.05}
            value={trim.fadeInSec}
            onChange={(e) => onPatchTrim({ fadeInSec: Number(e.target.value) })}
            className="w-full accent-lime-400 cursor-pointer"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-300">خروج تدريجي (Fade Out)</span>
            <span className="font-mono text-cyan-300 tabular-nums">{trim.fadeOutSec.toFixed(2)} ث</span>
          </div>
          <input
            type="range"
            min={0}
            max={15}
            step={0.05}
            value={trim.fadeOutSec}
            onChange={(e) => onPatchTrim({ fadeOutSec: Number(e.target.value) })}
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-[11px] text-neutral-400 block">منحنى التلاشي</span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'linear', label: 'خطي' },
                { id: 'exponential', label: 'أُسّي' },
                { id: 'scurve', label: 'S-Curve ناعم' },
              ] as Array<{ id: FadeCurveType; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPatchTrim({ fadeCurve: opt.id })}
                className={`h-8 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  trim.fadeCurve === opt.id
                    ? 'border-lime-300/60 bg-lime-400/20 text-lime-100'
                    : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/8'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Column 3: Auto Silence Removal, Duplicate & Insert Silence */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <h3 className="font-bold text-white flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-cyan-300" />
          <span>إزالة الصمت التلقائي والتكرار</span>
        </h3>

        <div className="space-y-2 rounded-lg border border-white/10 bg-black/40 p-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-neutral-400">حد الصمت</span>
                <span className="font-mono text-white tabular-nums">{trim.autoSilenceThresholdDb} dB</span>
              </div>
              <input
                type="range"
                min={-60}
                max={-15}
                step={1}
                value={trim.autoSilenceThresholdDb}
                onChange={(e) => onPatchTrim({ autoSilenceThresholdDb: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-neutral-400">أقل مدة</span>
                <span className="font-mono text-white tabular-nums">{trim.autoSilenceMinDurationSec.toFixed(2)}ث</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={3.0}
                step={0.05}
                value={trim.autoSilenceMinDurationSec}
                onChange={(e) => onPatchTrim({ autoSilenceMinDurationSec: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={onAutoRemoveSilence}
            className="w-full h-8 rounded-lg border border-cyan-300/40 bg-cyan-400/15 text-cyan-100 font-semibold hover:bg-cyan-400/25 cursor-pointer"
          >
            حذف فراغات الصمت تلقائياً (Auto Trim Silence)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={8}
              value={duplicateRepeats}
              onChange={(e) => setDuplicateRepeats(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
              className="w-12 h-8 px-1.5 rounded-lg border border-white/15 bg-black/60 text-white text-center font-mono tabular-nums"
            />
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => onDuplicateSelection(duplicateRepeats)}
              className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-100 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5 text-lime-300" />
              <span>تكرار المحدد</span>
            </button>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0.1}
              max={30}
              step={0.1}
              value={silenceInsertSec}
              onChange={(e) => setSilenceInsertSec(Math.max(0.1, Math.min(30, Number(e.target.value) || 1)))}
              className="w-14 h-8 px-1.5 rounded-lg border border-white/15 bg-black/60 text-white text-center font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={() => onInsertSilence(silenceInsertSec)}
              className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2 rounded-lg border border-white/15 bg-white/[0.05] text-neutral-100 hover:bg-white/10 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-cyan-300" />
              <span>إدراج صمت</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
