/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mode 2: Speed & Time-Stretch (0.25x..4.00x, Preserve Pitch WSOLA vs Varispeed,
 * Target Duration Lock, and Region-Only Time-Stretch).
 */

import React from 'react';
import { Clock, Gauge, Lock, RotateCcw, Unlock } from 'lucide-react';
import type { AudioSelectionRange, SpeedStretchSettings } from '../audioEdit.types';
import { formatAudioTimecode } from './WaveformWorkspace';

export interface SpeedStretchPanelProps {
  durationSec: number;
  effectiveDurationSec: number;
  selection: AudioSelectionRange | null;
  speed: SpeedStretchSettings;
  onPatchSpeed: (patch: Partial<SpeedStretchSettings>) => void;
  onBakeSpeedToSelection: () => void;
}

const SPEED_PRESETS = [0.5, 0.75, 0.85, 1.0, 1.15, 1.25, 1.5, 2.0] as const;

export const SpeedStretchPanel: React.FC<SpeedStretchPanelProps> = ({
  durationSec,
  effectiveDurationSec,
  selection,
  speed,
  onPatchSpeed,
  onBakeSpeedToSelection,
}) => {
  const hasSelection = selection !== null && selection.endSec - selection.startSec >= 0.05;

  const handleTargetDurationChange = (targetSec: number) => {
    if (!Number.isFinite(targetSec) || targetSec <= 0.1 || durationSec <= 0.1) return;
    const computedRate = Math.max(0.25, Math.min(4.0, durationSec / targetSec));
    onPatchSpeed({ rate: Number(computedRate.toFixed(3)) });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
      {/* Column 1: Speed Multiplier & Quick Presets */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3 lg:col-span-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-lime-300" />
            <span>السرعة والتمديد الزمني (0.25× – 4.00×)</span>
          </h3>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0.25}
              max={4.0}
              step={0.01}
              value={Number(speed.rate.toFixed(2))}
              onChange={(e) =>
                onPatchSpeed({
                  rate: Math.max(0.25, Math.min(4.0, Number(e.target.value) || 1)),
                })
              }
              className="w-20 h-8 px-2 rounded-lg border border-lime-300/40 bg-black/65 text-lime-200 font-mono font-bold text-center tabular-nums"
            />
            <button
              type="button"
              onClick={() => onPatchSpeed({ rate: 1 })}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-white/15 bg-white/[0.04] text-neutral-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>1.0×</span>
            </button>
          </div>
        </div>

        <input
          type="range"
          min={0.25}
          max={4.0}
          step={0.01}
          value={speed.rate}
          onChange={(e) => onPatchSpeed({ rate: Number(e.target.value) })}
          className="w-full accent-lime-400 cursor-pointer"
        />

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5" dir="ltr">
          {SPEED_PRESETS.map((p) => {
            const active = Math.abs(speed.rate - p) < 0.01;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onPatchSpeed({ rate: p })}
                className={`h-8 rounded-lg border font-mono text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'border-lime-300/65 bg-lime-400/20 text-lime-100'
                    : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                }`}
              >
                {p}×
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onPatchSpeed({ preservePitch: true })}
            className={`rounded-xl border p-2.5 text-right transition-all cursor-pointer ${
              speed.preservePitch
                ? 'border-lime-300/60 bg-lime-400/15 text-white'
                : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Lock className="w-3.5 h-3.5 text-lime-300" />
              <span>حفظ طبقة الصوت (Preserve Pitch · WSOLA)</span>
            </div>
            <p className="text-[10px] text-neutral-300/85 mt-0.5">
              تغيير السرعة والمدة دون تشويه نبرة الصوت الطبيعي — مثالي للبودكاست والـ Reels.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onPatchSpeed({ preservePitch: false })}
            className={`rounded-xl border p-2.5 text-right transition-all cursor-pointer ${
              !speed.preservePitch
                ? 'border-cyan-300/60 bg-cyan-400/15 text-white'
                : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Unlock className="w-3.5 h-3.5 text-cyan-300" />
              <span>وضع الكاسيت الحر (Varispeed)</span>
            </div>
            <p className="text-[10px] text-neutral-300/85 mt-0.5">
              تتغير الطبقة مع السرعة بشكل تناظري دافئ — مثالي لـ Slowed+Reverb و Nightcore.
            </p>
          </button>
        </div>
      </div>

      {/* Column 2: Target Duration Lock & Scope */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <h3 className="font-bold text-white flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-cyan-300" />
          <span>تمديد إلى مدة محددة (Target Duration)</span>
        </h3>

        <div className="rounded-lg border border-white/10 bg-black/45 p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-neutral-400">المدة الأصلية</span>
            <span className="font-mono text-neutral-200 tabular-nums" dir="ltr">
              {formatAudioTimecode(durationSec)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-neutral-400">المدة الناتجة</span>
            <span className="font-mono text-lime-300 font-bold tabular-nums" dir="ltr">
              {formatAudioTimecode(effectiveDurationSec)}
            </span>
          </div>
          <label className="block space-y-1 pt-1 border-t border-white/10">
            <span className="text-[11px] text-neutral-300">أدخل المدة المطلوبة بالثواني</span>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={Number(effectiveDurationSec.toFixed(1))}
              onChange={(e) => handleTargetDurationChange(Number(e.target.value))}
              className="w-full h-9 px-2.5 rounded-lg border border-white/15 bg-black/60 text-white font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between gap-2 text-[11px] text-neutral-200 cursor-pointer">
            <span>تطبيق على النطاق المحدد فقط</span>
            <input
              type="checkbox"
              disabled={!hasSelection}
              checked={speed.applyToSelectionOnly && hasSelection}
              onChange={(e) => onPatchSpeed({ applyToSelectionOnly: e.target.checked })}
              className="accent-lime-400"
            />
          </label>

          {hasSelection && Math.abs(speed.rate - 1) > 0.01 && (
            <button
              type="button"
              onClick={onBakeSpeedToSelection}
              className="w-full h-8 rounded-lg border border-lime-300/50 bg-lime-400/15 text-lime-100 font-bold hover:bg-lime-400/25 cursor-pointer"
            >
              تثبيت التمديد على المحدد فوراً
            </button>
          )}

          <p className="text-[10px] text-neutral-400 leading-relaxed">
            تلميح: يمكنك أيضاً سحب المقبض الأخضر على الحافة اليمنى للموجة للتمديد البصري المباشر.
          </p>
        </div>
      </div>
    </div>
  );
};
