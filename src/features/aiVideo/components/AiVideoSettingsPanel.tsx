import React from 'react';
import { Clock, Sliders, Volume2, Maximize2, Hash } from 'lucide-react';
import type {
  AiVideoAspectRatio,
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
}

const ASPECT_OPTIONS: Array<{ id: AiVideoAspectRatio; label: string }> = [
  { id: '16:9', label: '16:9 سينمائي عريض' },
  { id: '9:16', label: '9:16 ريلز / شورتس' },
  { id: '1:1', label: '1:1 مربع' },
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
}) => {
  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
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
  );
};
