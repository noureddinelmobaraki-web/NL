/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mode 4: Professional Modular Studio FX Rack:
 * - 6 One-Click Master Combo Presets
 * - 10-Band Parametric EQ with interactive curve + 8 presets
 * - Studio Reverb, Stereo/Ping-Pong Delay, Compressor & Limiter
 * - Distortion / Lo-Fi Bitcrusher, Chorus / Phaser / 8D Spatial / Stereo Width / Pan
 * - Cleanup & Loudness (HPF, LPF, Noise Gate, Auto Normalize -1 dBFS / -14 LUFS)
 */

import React, { useState } from 'react';
import { Sliders, Sparkles, Volume2 } from 'lucide-react';
import {
  EQ_BAND_FREQUENCIES,
  EQ_PRESETS,
  MASTER_COMBO_PRESETS,
  type FxRackSettings,
  type MasterComboPreset,
  type ReverbRoomType,
} from '../audioEdit.types';

export interface FxRackPanelProps {
  fx: FxRackSettings;
  masterGainDb: number;
  onPatchFx: (patch: Partial<FxRackSettings>) => void;
  onChangeMasterGainDb: (db: number) => void;
  onApplyComboPreset: (preset: MasterComboPreset) => void;
}

type FxSubTab = 'eq' | 'space' | 'dynamics' | 'mod' | 'cleanup';

const ROOM_OPTIONS: Array<{ id: ReverbRoomType; label: string }> = [
  { id: 'room', label: 'غرفة (Room)' },
  { id: 'studio', label: 'استوديو (Studio)' },
  { id: 'plate', label: 'بليت (Plate)' },
  { id: 'hall', label: 'قاعة (Hall)' },
  { id: 'cathedral', label: 'كاتدرائية' },
];

export const FxRackPanel: React.FC<FxRackPanelProps> = ({
  fx,
  masterGainDb,
  onPatchFx,
  onChangeMasterGainDb,
  onApplyComboPreset,
}) => {
  const [subTab, setSubTab] = useState<FxSubTab>('eq');

  const updateEqBand = (index: number, db: number) => {
    const next = [...fx.eqBands];
    next[index] = db;
    onPatchFx({ eqEnabled: true, eqBands: next, eqPresetId: null, activeComboPresetId: null });
  };

  // Build clean SVG polyline points for the 10-band EQ curve preview
  const eqCurvePoints = fx.eqBands
    .map((db, idx) => {
      const x = (idx / Math.max(1, fx.eqBands.length - 1)) * 100;
      const y = 50 - (Math.max(-12, Math.min(12, db)) / 12) * 42;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-3 text-xs">
      {/* Top Row: 6 One-Click Master Combo Presets */}
      <div className="nl-studio-glass-surface rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-white">
            <Sparkles className="w-4 h-4 text-lime-300" />
            <span>قوالب الماسترينغ الفورية (Master Combos)</span>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
            <span className="text-neutral-300">مستوى الخرج:</span>
            <input
              type="range"
              min={-24}
              max={12}
              step={0.5}
              value={masterGainDb}
              onChange={(e) => onChangeMasterGainDb(Number(e.target.value))}
              className="w-24 accent-lime-400 cursor-pointer"
            />
            <span className="font-mono text-lime-300 w-14 text-left tabular-nums" dir="ltr">
              {masterGainDb > 0 ? `+${masterGainDb.toFixed(1)}` : masterGainDb.toFixed(1)} dB
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
          {MASTER_COMBO_PRESETS.map((preset) => {
            const active = fx.activeComboPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyComboPreset(preset)}
                className={`rounded-lg border px-2.5 py-2 text-right transition-all cursor-pointer ${
                  active
                    ? 'border-lime-300/70 bg-lime-400/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-neutral-200 hover:bg-white/[0.08]'
                }`}
              >
                <div className="font-bold text-[11px]">{preset.label}</div>
                <div className="text-[9.5px] text-neutral-400 truncate mt-0.5">{preset.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modular FX Rack Sub-Navigation (Single-Focus Clean Cards) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'eq', label: 'معادل الصوت (10-Band EQ)', active: fx.eqEnabled },
            { id: 'space', label: 'الصدى والتردّد (Reverb & Delay)', active: fx.reverbEnabled || fx.delayEnabled },
            { id: 'dynamics', label: 'الضغط والتشويه (Comp / Lo-Fi)', active: fx.compressorEnabled || fx.distortionEnabled },
            { id: 'mod', label: 'المكاني و 8D (Spatial / Mod)', active: fx.chorusEnabled || fx.phaserEnabled || fx.spatial8dEnabled || Math.abs(fx.stereoWidth - 100) > 1 || Math.abs(fx.pan) > 1 },
            { id: 'cleanup', label: 'التنقية والتوحيد (Cleanup & LUFS)', active: fx.hpfEnabled || fx.lpfEnabled || fx.noiseGateEnabled || fx.normalizeTarget !== 'none' },
          ] as Array<{ id: FxSubTab; label: string; active: boolean }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              subTab === tab.id
                ? 'border-lime-300/70 bg-lime-400/20 text-white'
                : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.08]'
            }`}
          >
            {tab.active && <span className="w-1.5 h-1.5 rounded-full bg-lime-300" />}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: 10-Band Parametric EQ */}
      {subTab === 'eq' && (
        <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={fx.eqEnabled}
                onChange={(e) => onPatchFx({ eqEnabled: e.target.checked })}
                className="accent-lime-400"
              />
              <Sliders className="w-4 h-4 text-lime-300" />
              <span>تفعيل المعادل الاحترافي (10-Band EQ)</span>
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {EQ_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onPatchFx({
                      eqEnabled: p.id !== 'flat',
                      eqBands: [...p.bands],
                      eqPresetId: p.id,
                    })
                  }
                  className={`h-7 px-2 rounded-md border text-[10px] font-semibold cursor-pointer ${
                    fx.eqPresetId === p.id
                      ? 'border-lime-300/60 bg-lime-400/20 text-lime-100'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Response Curve Preview */}
          <div className="rounded-lg border border-white/10 bg-black/55 px-2 py-1" dir="ltr">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-14">
              <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.14)" strokeWidth="0.7" />
              <polyline
                fill="none"
                stroke={fx.eqEnabled ? '#a3e635' : 'rgba(148,163,184,0.4)'}
                strokeWidth="1.8"
                points={eqCurvePoints}
              />
            </svg>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2" dir="ltr">
            {EQ_BAND_FREQUENCIES.map((freq, idx) => {
              const val = fx.eqBands[idx] ?? 0;
              return (
                <div
                  key={freq}
                  className="rounded-lg border border-white/10 bg-black/40 p-2 flex flex-col items-center gap-1.5"
                >
                  <span className="font-mono text-[10px] text-lime-300 tabular-nums">
                    {val > 0 ? `+${val.toFixed(0)}` : val.toFixed(0)}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => updateEqBand(idx, Number(e.target.value))}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                  <span className="font-mono text-[9.5px] text-neutral-400">
                    {freq >= 1000 ? `${freq / 1000}k` : freq}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Reverb & Stereo/Ping-Pong Delay */}
      {subTab === 'space' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Studio Reverb */}
          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={fx.reverbEnabled}
                onChange={(e) => onPatchFx({ reverbEnabled: e.target.checked })}
                className="accent-lime-400"
              />
              <span>صدى الاستوديو (Studio Reverb)</span>
            </label>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
              {ROOM_OPTIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onPatchFx({ reverbEnabled: true, reverbRoom: r.id })}
                  className={`h-7 rounded-md border text-[10px] font-semibold cursor-pointer ${
                    fx.reverbRoom === r.id
                      ? 'border-lime-300/60 bg-lime-400/20 text-lime-100'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">الزمن (Decay)</span>
                  <span className="font-mono text-white tabular-nums">{fx.reverbDecaySec.toFixed(1)}ث</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={8.0}
                  step={0.1}
                  value={fx.reverbDecaySec}
                  onChange={(e) => onPatchFx({ reverbEnabled: true, reverbDecaySec: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">نسبة الصدى (Mix)</span>
                  <span className="font-mono text-lime-300 tabular-nums">{fx.reverbMix}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fx.reverbMix}
                  onChange={(e) => onPatchFx({ reverbEnabled: true, reverbMix: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">تأخير مسبق (Pre-Delay)</span>
                  <span className="font-mono text-white tabular-nums">{fx.reverbPreDelayMs} ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={2}
                  value={fx.reverbPreDelayMs}
                  onChange={(e) => onPatchFx({ reverbEnabled: true, reverbPreDelayMs: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">التنعيم (Damping)</span>
                  <span className="font-mono text-white tabular-nums">{fx.reverbDamping}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fx.reverbDamping}
                  onChange={(e) => onPatchFx({ reverbEnabled: true, reverbDamping: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Stereo / Ping-Pong Delay */}
          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.delayEnabled}
                  onChange={(e) => onPatchFx({ delayEnabled: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>التردّد المكاني (Stereo / Ping-Pong Delay)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.delayPingPong}
                  onChange={(e) => onPatchFx({ delayPingPong: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>Ping-Pong</span>
              </label>
            </div>

            <div className="space-y-2.5">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">زمن التأخير (Delay Time)</span>
                  <span className="font-mono text-cyan-300 tabular-nums">{fx.delayTimeMs} ms</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={1200}
                  step={10}
                  value={fx.delayTimeMs}
                  onChange={(e) => onPatchFx({ delayEnabled: true, delayTimeMs: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">التكرار (Feedback)</span>
                  <span className="font-mono text-white tabular-nums">{fx.delayFeedback}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  value={fx.delayFeedback}
                  onChange={(e) => onPatchFx({ delayEnabled: true, delayFeedback: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">نسبة الخلط (Mix)</span>
                  <span className="font-mono text-white tabular-nums">{fx.delayMix}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fx.delayMix}
                  onChange={(e) => onPatchFx({ delayEnabled: true, delayMix: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Compressor, Limiter & Distortion / Lo-Fi */}
      {subTab === 'dynamics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.compressorEnabled}
                  onChange={(e) => onPatchFx({ compressorEnabled: e.target.checked })}
                  className="accent-lime-400"
                />
                <span>كومبريسور الاستوديو (Compressor)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-lime-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.limiterEnabled}
                  onChange={(e) => onPatchFx({ limiterEnabled: e.target.checked })}
                  className="accent-lime-400"
                />
                <span>حماية القمم (Brickwall Limiter)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">العتبة (Threshold)</span>
                  <span className="font-mono text-white tabular-nums">{fx.compThresholdDb} dB</span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={0}
                  step={1}
                  value={fx.compThresholdDb}
                  onChange={(e) => onPatchFx({ compressorEnabled: true, compThresholdDb: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">نسبة الضغط (Ratio)</span>
                  <span className="font-mono text-white tabular-nums">{fx.compRatio.toFixed(1)}:1</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={fx.compRatio}
                  onChange={(e) => onPatchFx({ compressorEnabled: true, compRatio: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">الهجوم (Attack)</span>
                  <span className="font-mono text-white tabular-nums">{fx.compAttackMs} ms</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={fx.compAttackMs}
                  onChange={(e) => onPatchFx({ compressorEnabled: true, compAttackMs: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">تعويض الكسب (Makeup)</span>
                  <span className="font-mono text-lime-300 tabular-nums">+{fx.compMakeupDb} dB</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={0.5}
                  value={fx.compMakeupDb}
                  onChange={(e) => onPatchFx({ compressorEnabled: true, compMakeupDb: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.distortionEnabled}
                  onChange={(e) => onPatchFx({ distortionEnabled: e.target.checked })}
                  className="accent-amber-400"
                />
                <span>التشبع واللو-فاي (Overdrive / Bitcrusher)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.lofiFilter}
                  onChange={(e) => onPatchFx({ distortionEnabled: true, lofiFilter: e.target.checked })}
                  className="accent-amber-400"
                />
                <span>فلتر Lo-Fi</span>
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-neutral-300">قوة التشبع (Drive)</span>
                <span className="font-mono text-amber-300 tabular-nums">{fx.distortionDrive}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={fx.distortionDrive}
                onChange={(e) => onPatchFx({ distortionEnabled: true, distortionDrive: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-neutral-300">دقة البت (Bitcrusher Depth)</span>
                <span className="font-mono text-white tabular-nums">{fx.bitcrushDepth}-bit</span>
              </div>
              <input
                type="range"
                min={4}
                max={16}
                step={1}
                value={fx.bitcrushDepth}
                onChange={(e) => onPatchFx({ distortionEnabled: true, bitcrushDepth: Number(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Chorus, Phaser, 8D Spatial, Stereo Width & Pan */}
      {subTab === 'mod' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.chorusEnabled}
                  onChange={(e) => onPatchFx({ chorusEnabled: e.target.checked })}
                  className="accent-cyan-400"
                />
                <span>كورس (Chorus)</span>
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">{fx.chorusDepth}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={fx.chorusDepth}
              onChange={(e) => onPatchFx({ chorusEnabled: true, chorusDepth: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer"
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.phaserEnabled}
                  onChange={(e) => onPatchFx({ phaserEnabled: e.target.checked })}
                  className="accent-lime-400"
                />
                <span>فيزر (Phaser)</span>
              </label>
              <span className="font-mono text-lime-300 tabular-nums">{fx.phaserRateHz.toFixed(1)} Hz</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={fx.phaserRateHz}
              onChange={(e) => onPatchFx({ phaserEnabled: true, phaserRateHz: Number(e.target.value) })}
              className="w-full accent-lime-400 cursor-pointer"
            />
          </div>

          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={fx.spatial8dEnabled}
                  onChange={(e) => onPatchFx({ spatial8dEnabled: e.target.checked })}
                  className="accent-lime-400"
                />
                <span>صوت 8D محيطي تلقائي (Auto-Pan)</span>
              </label>
              <span className="font-mono text-lime-300 tabular-nums">{fx.spatial8dSpeedHz.toFixed(2)} Hz</span>
            </div>
            <input
              type="range"
              min={0.08}
              max={0.6}
              step={0.02}
              value={fx.spatial8dSpeedHz}
              onChange={(e) => onPatchFx({ spatial8dEnabled: true, spatial8dSpeedHz: Number(e.target.value) })}
              className="w-full accent-lime-400 cursor-pointer"
            />

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">اتساع الستيريو</span>
                  <span className="font-mono text-white tabular-nums">{fx.stereoWidth}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={fx.stereoWidth}
                  onChange={(e) => onPatchFx({ stereoWidth: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-neutral-300">توزيع L/R (Pan)</span>
                  <span className="font-mono text-white tabular-nums" dir="ltr">
                    {fx.pan === 0 ? 'Center' : fx.pan < 0 ? `L ${Math.abs(fx.pan)}%` : `R ${fx.pan}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={fx.pan}
                  onChange={(e) => onPatchFx({ pan: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 5: Cleanup & Loudness Normalization */}
      {subTab === 'cleanup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fx.hpfEnabled}
                    onChange={(e) => onPatchFx({ hpfEnabled: e.target.checked })}
                    className="accent-lime-400"
                  />
                  <span>فلتر الهمهمة (HPF)</span>
                </label>
                <input
                  type="range"
                  min={20}
                  max={300}
                  step={5}
                  value={fx.hpfFreqHz}
                  onChange={(e) => onPatchFx({ hpfEnabled: true, hpfFreqHz: Number(e.target.value) })}
                  className="w-full accent-lime-400 cursor-pointer"
                />
                <div className="font-mono text-[10px] text-neutral-300 tabular-nums">{fx.hpfFreqHz} Hz</div>
              </div>

              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fx.lpfEnabled}
                    onChange={(e) => onPatchFx({ lpfEnabled: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <span>فلتر التردد العالي (LPF)</span>
                </label>
                <input
                  type="range"
                  min={2000}
                  max={20000}
                  step={200}
                  value={fx.lpfFreqHz}
                  onChange={(e) => onPatchFx({ lpfEnabled: true, lpfFreqHz: Number(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="font-mono text-[10px] text-neutral-300 tabular-nums">{fx.lpfFreqHz} Hz</div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 font-bold text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fx.noiseGateEnabled}
                    onChange={(e) => onPatchFx({ noiseGateEnabled: e.target.checked })}
                    className="accent-lime-400"
                  />
                  <span>بوابة الضوضاء (Noise Gate)</span>
                </label>
                <span className="font-mono text-lime-300 tabular-nums">{fx.noiseGateThresholdDb} dB</span>
              </div>
              <input
                type="range"
                min={-70}
                max={-20}
                step={1}
                value={fx.noiseGateThresholdDb}
                onChange={(e) => onPatchFx({ noiseGateEnabled: true, noiseGateThresholdDb: Number(e.target.value) })}
                className="w-full accent-lime-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="nl-studio-glass-surface rounded-xl p-3.5 space-y-2.5">
            <h3 className="font-bold text-white">توحيد مستوى الصوت (Auto Normalize)</h3>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              يُطبَّق بدقة أثناء التصدير لضمان صوت متوازن جاهز للمنصات دون أي تشويه.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'none', label: 'بدون توحيد' },
                  { id: 'peak', label: 'Peak (-1 dBFS)' },
                  { id: 'lufs', label: 'البث (-14 LUFS)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPatchFx({ normalizeTarget: opt.id })}
                  className={`h-9 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    fx.normalizeTarget === opt.id
                      ? 'border-lime-300/65 bg-lime-400/20 text-lime-100'
                      : 'border-white/12 bg-white/[0.03] text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
