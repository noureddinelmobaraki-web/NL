import React from 'react';
import { Volume2, Sparkles, Film, Scissors, Camera, KeyRound } from 'lucide-react';
import type { AiVideoModelId, AiVideoModelSpec } from '../types/aiVideo.types';

export interface AiVideoModelListProps {
  models: readonly AiVideoModelSpec[];
  selectedModelId: AiVideoModelId;
  onSelectModel: (id: AiVideoModelId) => void;
  isAdminUser?: boolean;
  unconfiguredExternalIds?: ReadonlySet<AiVideoModelId>;
}

export const AiVideoModelList: React.FC<AiVideoModelListProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  isAdminUser = false,
  unconfiguredExternalIds,
}) => {
  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-indigo-300" />
          <span>محركات الفيديو والتحريك السينمائي ({models.length})</span>
        </div>
        <span className="text-[10px] text-white/55">مرتبة من الأقوى للأسرع</span>
      </div>

      <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {models.map((m) => {
          const active = m.id === selectedModelId;
          const isUnconfiguredForAdmin =
            isAdminUser && Boolean(unconfiguredExternalIds?.has(m.id));
          const supportsVideoEdit = m.supportedModes.includes('video_edit');
          const supportsCameraControl = m.supportedModes.includes('camera_control');

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectModel(m.id)}
              className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'border-indigo-400/80 bg-gradient-to-l from-indigo-500/25 to-rose-500/15 text-white shadow-[0_0_24px_rgba(129,140,248,0.2)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white/10 text-[10px] font-extrabold text-indigo-200 shrink-0">
                    #{m.rank}
                  </span>
                  <span className="text-xs font-extrabold truncate">{m.titleAr}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-bold shrink-0">
                  {m.badgeAr}
                </span>
              </div>

              <p className="text-[11px] text-white/65 mt-1.5 leading-relaxed">
                {m.descriptionAr}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {m.syncAudio && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-semibold">
                    <Volume2 className="w-3 h-3" />
                    <span>صوت متزامن</span>
                  </span>
                )}
                {supportsVideoEdit && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-200 font-semibold">
                    <Scissors className="w-3 h-3" />
                    <span>تحرير فيديو</span>
                  </span>
                )}
                {supportsCameraControl && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-200 font-semibold">
                    <Camera className="w-3 h-3" />
                    <span>تحكم بالكاميرا</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-white/75">
                  <Film className="w-3 h-3" />
                  <span>حتى {m.maxDurationSec} ثانية</span>
                </span>
                {isUnconfiguredForAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/35 text-amber-200 font-bold">
                    <KeyRound className="w-3 h-3" />
                    <span>يتطلب تفعيل المفتاح في Worker</span>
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
