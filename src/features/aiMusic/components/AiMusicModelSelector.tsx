import React from 'react';
import { Globe, Mic, Music2, Sparkles, Clock } from 'lucide-react';
import { AI_MUSIC_MODE_TABS } from '../constants/aiMusicModels';
import type {
  AiMusicMode,
  AiMusicModelId,
  AiMusicModelSpec,
} from '../types/aiMusic.types';

export interface AiMusicModelSelectorProps {
  models: readonly AiMusicModelSpec[];
  selectedModelId: AiMusicModelId;
  activeModeFilter: 'all' | AiMusicMode;
  onChangeModeFilter: (mode: 'all' | AiMusicMode) => void;
  onSelectModel: (id: AiMusicModelId) => void;
}

export const AiMusicModelSelector: React.FC<AiMusicModelSelectorProps> = ({
  models,
  selectedModelId,
  activeModeFilter,
  onChangeModeFilter,
  onSelectModel,
}) => {
  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-emerald-500/25 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>محركات الغناء والموسيقى ({models.length})</span>
        </div>
        <span className="text-[10px] text-amber-200/80 font-bold">
          مرتبة من الأقوى
        </span>
      </div>

      {/* Mode Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-black/45 border border-white/10">
        {AI_MUSIC_MODE_TABS.map((tab) => {
          const active = activeModeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeModeFilter(tab.id)}
              className={`px-2.5 h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-600/35 text-white border border-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
                  : 'text-white/65 hover:text-white'
              }`}
            >
              {tab.labelAr}
            </button>
          );
        })}
      </div>

      {/* Ranked Models List */}
      <div className="space-y-2 max-h-[610px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {models.map((m) => {
          const active = m.id === selectedModelId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectModel(m.id)}
              className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'border-emerald-400 bg-gradient-to-l from-emerald-600/30 via-emerald-900/20 to-amber-500/15 text-white shadow-[0_0_24px_rgba(16,185,129,0.28)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/20 text-[10px] font-extrabold text-emerald-200 shrink-0">
                    #{m.rank}
                  </span>
                  <span className="text-xs font-extrabold truncate">
                    {m.titleAr}
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-500/25 border border-emerald-400/35 text-emerald-100 font-bold shrink-0">
                  {m.badgeAr}
                </span>
              </div>

              <p className="text-[11px] text-white/65 mt-1.5 leading-relaxed">
                {m.descriptionAr}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {m.arabicLyricsReady && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold">
                    <Globe className="w-3 h-3" />
                    <span>يدعم الكلمات العربية</span>
                  </span>
                )}
                {m.supportsCustomVocalReference && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 font-bold">
                    <Mic className="w-3 h-3" />
                    <span>صوت مرجعي مخصص</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-white/75 font-semibold">
                  <Clock className="w-3 h-3 text-emerald-300" />
                  <span>حتى {m.maxDurationSec} ثانية</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-emerald-950/50 border border-emerald-500/25 text-emerald-200/90">
                  <Music2 className="w-3 h-3" />
                  <span>{m.outputsLabelAr}</span>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
