import React, { useMemo, useState } from 'react';
import { Globe, Mic, Sparkles, Drama } from 'lucide-react';
import type {
  VoiceCloningModelId,
  VoiceCloningModelSpec,
  VoiceCloningTierGroup,
} from '../types/voiceCloning.types';

export interface VoiceModelSelectorProps {
  models: readonly VoiceCloningModelSpec[];
  selectedModelId: VoiceCloningModelId;
  onSelectModel: (id: VoiceCloningModelId) => void;
}

export const VoiceModelSelector: React.FC<VoiceModelSelectorProps> = ({
  models,
  selectedModelId,
  onSelectModel,
}) => {
  const [tierFilter, setTierFilter] = useState<'all' | VoiceCloningTierGroup>('all');

  const filteredModels = useMemo(() => {
    if (tierFilter === 'all') return models;
    return models.filter((m) => m.tierGroup === tierFilter);
  }, [models, tierFilter]);

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-rose-500/25 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-rose-400" />
          <span>محركات الاستنساخ الصوتي ({filteredModels.length})</span>
        </div>
        <span className="text-[10px] text-rose-200/70">العربية الأصيلة أولاً</span>
      </div>

      {/* Tier Group Filter Pills */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10">
        <button
          type="button"
          onClick={() => setTierFilter('all')}
          className={`h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'all'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          الكل ({models.length})
        </button>
        <button
          type="button"
          onClick={() => setTierFilter('arabic_darija')}
          className={`h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'arabic_darija'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          عربي ودارجة
        </button>
        <button
          type="button"
          onClick={() => setTierFilter('fast_global')}
          className={`h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'fast_global'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          سريع / عالمي
        </button>
      </div>

      <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {filteredModels.map((m) => {
          const active = m.id === selectedModelId;
          const hasStageDirections =
            Boolean(m.supportsStageDirections) ||
            m.controls.includes('stageDirections') ||
            m.controls.includes('actionTags') ||
            m.controls.includes('paralinguisticTags');

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectModel(m.id)}
              className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'border-rose-400 bg-gradient-to-l from-rose-600/30 to-rose-900/20 text-white shadow-[0_0_24px_rgba(225,29,72,0.28)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500/20 text-[10px] font-extrabold text-rose-200 shrink-0">
                    #{m.rank}
                  </span>
                  <span className="text-xs font-extrabold truncate">{m.titleAr}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-rose-500/25 border border-rose-400/35 text-rose-100 font-bold shrink-0">
                  {m.badgeAr}
                </span>
              </div>

              <p className="text-[11px] text-white/65 mt-1.5 leading-relaxed">
                {m.descriptionAr}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {m.arabicNative && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold">
                    <Globe className="w-3 h-3" />
                    <span>يدعم العربية</span>
                  </span>
                )}
                {m.dialectFocus === 'moroccan_darija' && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 font-bold">
                    <span>دارجة مغربية</span>
                  </span>
                )}
                {hasStageDirections && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 font-bold">
                    <Drama className="w-3 h-3" />
                    <span>توجيه تمثيلي</span>
                  </span>
                )}
                {m.zeroShotClone && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-200 font-semibold">
                    <Mic className="w-3 h-3" />
                    <span>
                      عينة {m.recommendedSampleSec[0]}–{m.recommendedSampleSec[1]}ث
                    </span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
