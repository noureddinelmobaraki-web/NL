import React from 'react';
import { Sliders, Gauge, Flame, Sparkles, Smile } from 'lucide-react';
import type {
  EmotionVectorValues,
  VoiceCloningModelSpec,
} from '../types/voiceCloning.types';

export interface VoiceControlsPanelProps {
  selectedModel: VoiceCloningModelSpec;
  speed: number;
  onChangeSpeed: (v: number) => void;
  exaggeration: number;
  onChangeExaggeration: (v: number) => void;
  cfgWeight: number;
  onChangeCfgWeight: (v: number) => void;
  temperature: number;
  onChangeTemperature: (v: number) => void;
  instructPrompt: string;
  onChangeInstructPrompt: (v: string) => void;
  emotionVectors: EmotionVectorValues;
  onChangeEmotionVectors: (patch: Partial<EmotionVectorValues>) => void;
}

export const VoiceControlsPanel: React.FC<VoiceControlsPanelProps> = ({
  selectedModel,
  speed,
  onChangeSpeed,
  exaggeration,
  onChangeExaggeration,
  cfgWeight,
  onChangeCfgWeight,
  temperature,
  onChangeTemperature,
  instructPrompt,
  onChangeInstructPrompt,
  emotionVectors,
  onChangeEmotionVectors,
}) => {
  const hasSpeed = selectedModel.controls.includes('speed');
  const hasExaggeration = selectedModel.controls.includes('exaggeration');
  const hasCfg = selectedModel.controls.includes('cfgWeight');
  const hasTemp = selectedModel.controls.includes('temperature');
  const hasInstruct = selectedModel.controls.includes('instructPrompt');
  const hasEmotions = selectedModel.controls.includes('emotionVectors');

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-rose-500/20 space-y-4 text-xs">
      <div className="flex items-center gap-2 font-extrabold text-white">
        <Sliders className="w-4 h-4 text-rose-400" />
        <span>خصائص الأداء الصوتي والتنغيم العاطفي ({selectedModel.titleAr.split('—')[0].trim()})</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {hasExaggeration && (
          <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5">
            <div className="flex justify-between font-bold text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-rose-400" />
                <span>قوة التعبير والانفعال (Exaggeration):</span>
              </span>
              <span className="text-rose-300">{exaggeration.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.2}
              step={0.05}
              value={exaggeration}
              onChange={(e) => onChangeExaggeration(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>
        )}

        {hasCfg && (
          <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5">
            <div className="flex justify-between font-bold text-white/85">
              <span>صرامة مطابقة البصمة (CFG / Pace):</span>
              <span className="text-rose-300">{cfgWeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.0}
              step={0.05}
              value={cfgWeight}
              onChange={(e) => onChangeCfgWeight(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>
        )}

        {hasSpeed && (
          <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5">
            <div className="flex justify-between font-bold text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-rose-400" />
                <span>سرعة الإلقاء (Speed):</span>
              </span>
              <span className="text-rose-300">{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={speed}
              onChange={(e) => onChangeSpeed(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>
        )}

        {hasTemp && (
          <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5">
            <div className="flex justify-between font-bold text-white/85">
              <span>التنوع الحيوي للنبرة (Temperature):</span>
              <span className="text-rose-300">{temperature.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.2}
              step={0.05}
              value={temperature}
              onChange={(e) => onChangeTemperature(Number(e.target.value))}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>
        )}
      </div>

      {hasInstruct && (
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-white/85">
            <Sparkles className="w-3.5 h-3.5 inline ml-1 text-rose-400" />
            توجيه الأسلوب والانفعال نصياً (Voice Style Instruction):
          </label>
          <input
            type="text"
            value={instructPrompt}
            onChange={(e) => onChangeInstructPrompt(e.target.value)}
            placeholder="مثال: تحدث بنبرة وثائقية عميقة وهادئة مع وقفات متزنة..."
            className="w-full h-11 sm:h-10 px-3.5 rounded-xl border border-white/12 bg-black/45 text-base sm:text-xs text-white placeholder:text-white/40 focus:border-rose-400 focus:outline-none"
          />
        </div>
      )}

      {hasEmotions && (
        <div className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-950/15 space-y-2.5">
          <div className="flex items-center gap-1.5 font-bold text-rose-200">
            <Smile className="w-3.5 h-3.5" />
            <span>متجهات المشاعر المستقلة (Emotion Vectors):</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(
              [
                ['calm', 'هدوء ووقار'],
                ['happy', 'فرح وحيوية'],
                ['sad', 'حزن وشجن'],
                ['angry', 'حزم وقوة'],
                ['surprised', 'دهشة وحماس'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>{label}</span>
                  <span className="text-rose-300">{Math.round(emotionVectors[key] * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={emotionVectors[key]}
                  onChange={(e) =>
                    onChangeEmotionVectors({ [key]: Number(e.target.value) })
                  }
                  className="w-full accent-rose-500 cursor-pointer"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
