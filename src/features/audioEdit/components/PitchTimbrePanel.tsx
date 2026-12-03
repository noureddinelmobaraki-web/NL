/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mode 3: Pitch, Musical Key/Notes, 432Hz Tuning, Formant / Vocal Tract Shaper,
 * Warmth/Air/Sub-Bass/De-Esser & 9 One-Click Voice Character Presets.
 */

import React from 'react';
import { Music2, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import {
  getTotalPitchSemitones,
  semitonesToRatio,
  VOICE_CHARACTER_PRESETS,
  type PitchTimbreSettings,
  type VoiceCharacterPreset,
} from '../audioEdit.types';

export interface PitchTimbrePanelProps {
  pitch: PitchTimbreSettings;
  detectedPitch: {
    frequencyHz: number;
    noteName: string;
    octave: number;
    centsOff: number;
  } | null;
  onPatchPitch: (patch: Partial<PitchTimbreSettings>) => void;
  onApplyVoicePreset: (preset: VoiceCharacterPreset) => void;
}

const MUSICAL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const PitchTimbrePanel: React.FC<PitchTimbrePanelProps> = ({
  pitch,
  detectedPitch,
  onPatchPitch,
  onApplyVoicePreset,
}) => {
  const totalSemitones = getTotalPitchSemitones(pitch);
  const ratio = semitonesToRatio(totalSemitones);

  // Compute transposed note display when source note is detected
  const baseNoteIdx = detectedPitch ? MUSICAL_NOTES.indexOf(detectedPitch.noteName as (typeof MUSICAL_NOTES)[number]) : -1;
  const shiftedNoteName =
    baseNoteIdx >= 0
      ? MUSICAL_NOTES[((baseNoteIdx + Math.round(totalSemitones)) % 12 + 12) % 12]
      : null;

  const is432Active = Math.abs(pitch.cents - -31.77) < 0.25 && pitch.semitones === 0 && pitch.octave === 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
      {/* Column 1: Pitch / Semitones / Fine Cents / 432Hz / Musical Key Strip */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white flex items-center gap-1.5">
            <Music2 className="w-4 h-4 text-lime-300" />
            <span>النوطات وطبقة الصوت (Pitch)</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              onPatchPitch({
                semitones: 0,
                cents: 0,
                octave: 0,
                activeVoicePresetId: null,
              })
            }
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-white/15 bg-white/[0.04] text-[10px] text-neutral-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>تصفير</span>
          </button>
        </div>

        {/* Detected Key & Shifted Ratio Summary */}
        <div className="rounded-lg border border-white/10 bg-black/45 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <div>
            <div className="text-neutral-400 text-[10px]">المفتاح التقديري</div>
            <div className="font-mono font-bold text-white tabular-nums" dir="ltr">
              {detectedPitch
                ? `${detectedPitch.noteName}${detectedPitch.octave} (${detectedPitch.frequencyHz} Hz)${shiftedNoteName && Math.abs(totalSemitones) >= 0.5 ? ` → ${shiftedNoteName}` : ''}`
                : 'تحليل طيفي تلقائي'}
            </div>
          </div>
          <div className="text-left font-mono tabular-nums" dir="ltr">
            <div className="text-[10px] text-neutral-400">نسبة التردد</div>
            <div className="text-lime-300 font-bold">{ratio.toFixed(3)}×</div>
          </div>
        </div>

        {/* Semitone Slider (-12..+12) */}
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-300">نصف النغمة (Semitones)</span>
            <span className="font-mono text-lime-300 font-bold tabular-nums" dir="ltr">
              {pitch.semitones > 0 ? `+${pitch.semitones}` : pitch.semitones} st
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={pitch.semitones}
            onChange={(e) =>
              onPatchPitch({ semitones: Number(e.target.value), activeVoicePresetId: null })
            }
            className="w-full accent-lime-400 cursor-pointer"
          />
        </label>

        {/* 12-Key Chromatic Quick Step Strip */}
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1" dir="ltr">
          {MUSICAL_NOTES.map((note, idx) => {
            const isBase = detectedPitch?.noteName === note;
            const isTarget = shiftedNoteName === note && Math.abs(totalSemitones) >= 0.5;
            return (
              <button
                key={note}
                type="button"
                onClick={() => {
                  if (baseNoteIdx >= 0) {
                    let delta = idx - baseNoteIdx;
                    if (delta > 6) delta -= 12;
                    if (delta < -6) delta += 12;
                    onPatchPitch({ semitones: delta, activeVoicePresetId: null });
                  } else {
                    onPatchPitch({ semitones: idx - 6, activeVoicePresetId: null });
                  }
                }}
                className={`h-7 rounded border font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                  isTarget
                    ? 'border-lime-300 bg-lime-400/25 text-lime-100'
                    : isBase
                      ? 'border-cyan-300/60 bg-cyan-400/20 text-cyan-100'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                }`}
              >
                {note}
              </button>
            );
          })}
        </div>

        {/* Fine Tune Cents + 440Hz -> 432Hz Button */}
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-300">ضبط دقيق (Fine Cents)</span>
            <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
              {pitch.cents > 0 ? `+${pitch.cents.toFixed(1)}` : pitch.cents.toFixed(1)} ¢
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={pitch.cents}
            onChange={(e) =>
              onPatchPitch({ cents: Number(e.target.value), activeVoicePresetId: null })
            }
            className="w-full accent-cyan-400 cursor-pointer"
          />
        </label>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Octave Buttons */}
          <div className="flex items-center gap-1" dir="ltr">
            {([-1, 0, 1] as const).map((oct) => (
              <button
                key={oct}
                type="button"
                onClick={() => onPatchPitch({ octave: oct, activeVoicePresetId: null })}
                className={`h-8 px-2.5 rounded-lg border font-mono text-[11px] font-semibold cursor-pointer ${
                  pitch.octave === oct
                    ? 'border-lime-300/60 bg-lime-400/20 text-lime-100'
                    : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                }`}
              >
                {oct === 0 ? '0 Oct' : `${oct > 0 ? '+' : ''}${oct} Oct`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onPatchPitch(
                is432Active
                  ? { cents: 0, semitones: 0, octave: 0 }
                  : { cents: -31.77, semitones: 0, octave: 0, activeVoicePresetId: null },
              )
            }
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
              is432Active
                ? 'border-cyan-300 bg-cyan-400/25 text-cyan-100'
                : 'border-white/15 bg-white/[0.05] text-neutral-200 hover:bg-white/10'
            }`}
          >
            440Hz → 432Hz
          </button>
        </div>
      </div>

      {/* Column 2: Formant & Vocal Timbre Shaping */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-white flex items-center gap-1.5">
            <Wand2 className="w-4 h-4 text-cyan-300" />
            <span>خامة الصوت والفورمانت (Timbre)</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              onPatchPitch({
                formantShift: 0,
                warmth: 0,
                airPresence: 0,
                subBass: 0,
                deEsser: 0,
                activeVoicePresetId: null,
              })
            }
            className="text-[10px] text-neutral-400 hover:text-white underline cursor-pointer"
          >
            إعادة الخامة
          </button>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-neutral-300">إزاحة الفورمانت (عميق ↔ ناعم/حاد)</span>
            <span className="font-mono text-lime-300 tabular-nums" dir="ltr">
              {pitch.formantShift > 0 ? `+${pitch.formantShift}%` : `${pitch.formantShift}%`}
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={pitch.formantShift}
            onChange={(e) =>
              onPatchPitch({ formantShift: Number(e.target.value), activeVoicePresetId: null })
            }
            className="w-full accent-lime-400 cursor-pointer"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-300">الدفء (Warmth)</span>
              <span className="font-mono text-white tabular-nums">{pitch.warmth}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={pitch.warmth}
              onChange={(e) =>
                onPatchPitch({ warmth: Number(e.target.value), activeVoicePresetId: null })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-300">البريق (Air)</span>
              <span className="font-mono text-white tabular-nums">{pitch.airPresence}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={pitch.airPresence}
              onChange={(e) =>
                onPatchPitch({ airPresence: Number(e.target.value), activeVoicePresetId: null })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-300">ثقل البيس (Sub-Bass)</span>
              <span className="font-mono text-white tabular-nums">{pitch.subBass}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={pitch.subBass}
              onChange={(e) =>
                onPatchPitch({ subBass: Number(e.target.value), activeVoicePresetId: null })
              }
              className="w-full accent-lime-400 cursor-pointer"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-neutral-300">تنعيم الصفير (De-Esser)</span>
              <span className="font-mono text-white tabular-nums">{pitch.deEsser}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={pitch.deEsser}
              onChange={(e) =>
                onPatchPitch({ deEsser: Number(e.target.value), activeVoicePresetId: null })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Column 3: 9 One-Click Voice Character Presets */}
      <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-2.5">
        <h3 className="font-bold text-white flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-lime-300" />
          <span>قوالب خامات الصوت الجاهزة (9 قوالب)</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-1.5">
          {VOICE_CHARACTER_PRESETS.map((preset) => {
            const active = pitch.activeVoicePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyVoicePreset(preset)}
                className={`rounded-lg border p-2 text-right transition-all cursor-pointer ${
                  active
                    ? 'border-lime-300/70 bg-lime-400/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-neutral-200 hover:bg-white/[0.08]'
                }`}
              >
                <div className="text-[11px] font-bold leading-tight">{preset.label}</div>
                <div className="text-[9.5px] text-neutral-400 mt-0.5 leading-snug">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
