import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  Image as ImageIcon,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ResolvedStyleLabModel } from '../hooks/useStyleLabModels';
import type { StyleLabModelId } from '../types/aiStyleLab.types';

export interface StyleLabModelGridProps {
  models: readonly ResolvedStyleLabModel[];
  selectedModelId: StyleLabModelId;
  onSelectModel: (id: StyleLabModelId) => void;
  isAdminEditMode?: boolean;
  onMoveModel?: (modelId: StyleLabModelId, direction: 'up' | 'down') => void;
  onRenameModel?: (modelId: StyleLabModelId, customName: string, customDescAr: string) => void;
  onHideModel?: (modelId: StyleLabModelId) => void;
}

export const StyleLabModelGrid: React.FC<StyleLabModelGridProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  isAdminEditMode = false,
  onMoveModel,
  onRenameModel,
  onHideModel,
}) => {
  const [editingId, setEditingId] = useState<StyleLabModelId | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [draftDesc, setDraftDesc] = useState<string>('');

  const beginEdit = (m: ResolvedStyleLabModel) => {
    setEditingId(m.id);
    setDraftName(m.displayName);
    setDraftDesc(m.displayDescAr);
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-pink-300" />
          <span>محركات هذه النافذة ({models.length})</span>
        </div>
        <span className="text-[10px] text-white/55">دقة وهوية فوتوغرافية</span>
      </div>

      <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {models.map((m, idx) => {
          const active = m.id === selectedModelId;
          const isEditingThis = isAdminEditMode && editingId === m.id;
          const is3dOutput = m.outputs === 'model/gltf-binary';

          return (
            <div
              key={m.id}
              onClick={() => {
                if (!isEditingThis) onSelectModel(m.id);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isEditingThis) {
                  e.preventDefault();
                  onSelectModel(m.id);
                }
              }}
              className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'border-pink-400/80 bg-gradient-to-l from-pink-500/25 to-amber-500/15 text-white shadow-[0_0_24px_rgba(244,114,182,0.2)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white/10 text-[10px] font-extrabold text-pink-200 shrink-0">
                    #{m.displayRank}
                  </span>
                  <span className="text-xs font-extrabold truncate">{m.displayName}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-pink-500/20 border border-pink-400/30 text-pink-200 font-bold shrink-0">
                  {m.badgeAr}
                </span>
              </div>

              {isEditingThis ? (
                <div
                  className="mt-2.5 space-y-2 rounded-xl border border-white/15 bg-black/60 p-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="الاسم الظاهر للموديل"
                    className="w-full h-8 rounded-lg border border-white/15 bg-black/70 px-2.5 text-xs text-white focus:border-pink-400 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="الوصف العربي المختصر"
                    className="w-full rounded-lg border border-white/15 bg-black/70 p-2 text-[11px] text-white focus:border-pink-400 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRenameModel?.(m.id, draftName, draftDesc);
                        setEditingId(null);
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-bold text-emerald-100 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      حفظ
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-white/10 text-[11px] text-white/75 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-white/65 leading-relaxed">
                  {m.displayDescAr}
                </p>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/55">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5">
                    {is3dOutput ? (
                      <>
                        <Box className="w-2.5 h-2.5 text-amber-300" />
                        مجسم 3D GLB
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-2.5 h-2.5 text-pink-300" />
                        صورة عالية الدقة
                      </>
                    )}
                  </span>
                  {m.requiresSecondaryImage && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-400/25">
                      صورتان مرجعيتان
                    </span>
                  )}
                </div>

                {isAdminEditMode && !isEditingThis && (
                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveModel?.(m.id, 'up')}
                      title="تحريك للأعلى"
                      className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === models.length - 1}
                      onClick={() => onMoveModel?.(m.id, 'down')}
                      title="تحريك للأسفل"
                      className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => beginEdit(m)}
                      title="إعادة تسمية"
                      className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-amber-200 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onHideModel?.(m.id)}
                      title="نقل إلى سلة المحذوفات"
                      className="p-1 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
