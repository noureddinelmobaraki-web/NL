import React from 'react';
import { Clock, Sliders, Volume2, Maximize2, Hash, Camera } from 'lucide-react';
import type {
  AiVideoAspectRatio,
  AiVideoCameraPreset,
  AiVideoModelSpec,
} from '../types/aiVideo.types';

export interface AiVideoSettingsPanelProps {
  selectedModel: AiVideoModelSpec;
  aspectRatio: AiVideoAspectRatio;
  onChangeAspectRatio: (ar: AiVideoAspectRatio) => void;
  durationSec: number;
  onChangeDurationSec: (sec: number) => void;
  steps: number;
  onChangeSteps: (s: number) => void;
  syncAudio: boolean;
  onChangeSyncAudio: (v: boolean) => void;
  seedInput: string;
  onChangeSeedInput: (v: string) => void;
  cameraLoraPreset?: AiVideoCameraPreset;
  onChangeCameraLoraPreset?: (preset: AiVideoCameraPreset) => void;
}

const ASPECT_OPTIONS: Array<{ id: AiVideoAspectRatio; label: string }> = [
  { id: '16:9', label: '16:9 سينمائي عريض' },
  { id: '9:16', label: '9:16 ريلز / شورتس' },
  { id: '1:1', label: '1:1 مربع' },
];

export const CAMERA_MOVEMENT_PRESETS: readonly {
  id: AiVideoCameraPreset;
  labelAr: string;
}[] = [
  { id: 'Dolly In', labelAr: 'Dolly In (اقتراب)' },
  { id: 'Dolly Out', labelAr: 'Dolly Out (ابتعاد)' },
  { id: 'Pan Left', labelAr: 'Pan Left (مسح يسار)' },
  { id: 'Pan Right', labelAr: 'Pan Right (مسح يمين)' },
  { id: 'Tilt Up', labelAr: 'Tilt Up (إمالة للأعلى)' },
  { id: 'Orbit', labelAr: 'Orbit (التفاف 360°)' },
];

export const AiVideoSettingsPanel: React.FC<AiVideoSettingsPanelProps> = ({
  selectedModel,
  aspectRatio,
  onChangeAspectRatio,
  durationSec,
  onChangeDurationSec,
  steps,
  onChangeSteps,
  syncAudio,
  onChangeSyncAudio,
  seedInput,
  onChangeSeedInput,
  cameraLoraPreset = 'Dolly In',
  onChangeCameraLoraPreset,
}) => {
  const showCameraControlPresets =
    selectedModel.id === 'ltx_2_camera_dolly' ||
    selectedModel.supportedModes.includes('camera_control');

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3.5 text-xs">
      {/* Camera Control Preset Pills when ltx_2_camera_dolly is selected */}
      {showCameraControlPresets && (
        <div className="p-3 rounded-xl border border-amber-400/30 bg-amber-950/20 space-y-2">
          <div className="flex items-center justify-between gap-2 font-bold text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span>حركة الكاميرا السينمائية (Camera Control LoRA Presets):</span>
            </span>
            <span className="text-[11px] text-amber-300/80" dir="ltr">
              {cameraLoraPreset}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {CAMERA_MOVEMENT_PRESETS.map((preset) => {
              const active = cameraLoraPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeCameraLoraPreset?.(preset.id)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/30 text-white shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                      : 'border-white/10 bg-black/40 text-white/70 hover:text-white'
                  }`}
                >
                  {preset.labelAr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Aspect Ratio */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-white/85">
            <Maximize2 className="w-3.5 h-3.5 text-indigo-300" />
            <span>أبعاد الكادر (Aspect Ratio):</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {ASPECT_OPTIONS.map((ar) => (
              <button
                key={ar.id}
                type="button"
                onClick={() => onChangeAspectRatio(ar.id)}
                className={`h-8 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                  aspectRatio === ar.id
                    ? 'border-indigo-400 bg-indigo-500/25 text-white'
                    : 'border-white/10 bg-black/30 text-white/65 hover:text-white'
                }`}
              >
                {ar.id}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Slider */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center justify-between font-bold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-300" />
              <span>مدة الفيديو:</span>
            </span>
            <span className="text-indigo-200">{durationSec} ثوانٍ</span>
          </div>
          <input
            type="range"
            min={3}
            max={selectedModel.maxDurationSec}
            step={1}
            value={Math.min(durationSec, selectedModel.maxDurationSec)}
            onChange={(e) => onChangeDurationSec(Number(e.target.value))}
            className="w-full accent-indigo-400 cursor-pointer"
          />
        </div>

        {/* Steps Slider */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center justify-between font-bold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-rose-300" />
              <span>خطوات الرندرة (Steps):</span>
            </span>
            <span className="text-rose-200">{steps}</span>
          </div>
          <input
            type="range"
            min={selectedModel.minSteps}
            max={selectedModel.maxSteps}
            step={1}
            value={steps}
            onChange={(e) => onChangeSteps(Number(e.target.value))}
            className="w-full accent-rose-400 cursor-pointer"
          />
        </div>

        {/* Sync Audio & Seed */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] flex flex-col justify-between gap-2">
          {selectedModel.syncAudio && (
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-1.5 font-bold text-white/85">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>توليد صوت متزامن:</span>
              </span>
              <input
                type="checkbox"
                checked={syncAudio}
                onChange={(e) => onChangeSyncAudio(e.target.checked)}
                className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
              />
            </label>
          )}

          <div className="flex items-center gap-2">
            <Hash className="w-3.5 h-3.5 text-white/50 shrink-0" />
            <input
              type="text"
              value={seedInput}
              onChange={(e) => onChangeSeedInput(e.target.value)}
              placeholder="البذرة (Seed عشوائي)"
              className="w-full h-7 px-2.5 rounded-lg border border-white/10 bg-black/40 text-[11px] text-white placeholder:text-white/40 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
