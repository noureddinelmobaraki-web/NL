import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Globe,
  Mic,
  Music2,
  Pencil,
  Route,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminActiveTestBanner,
  StudioAdminRouteDrawer,
} from '../../studioAdmin/StudioAdminRouteDrawer';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import type { ResolvedAiMusicModel } from '../hooks/useAiMusicModels';
import type { AiMusicModelId } from '../types/aiMusic.types';

export interface AiMusicModelSelectorProps {
  models: readonly ResolvedAiMusicModel[];
  selectedModelId: AiMusicModelId;
  onSelectModel: (id: AiMusicModelId) => void;
  isAdminEditMode?: boolean;
  adminManager?: StudioModelManagerHandle;
  multiSelectMode?: boolean;
  onToggleMultiSelectMode?: () => void;
  selectedModelIds?: AiMusicModelId[];
  onChangeSelectedModelIds?: (ids: AiMusicModelId[]) => void;
  fanOutAllRoutes?: boolean;
  onToggleFanOutAllRoutes?: () => void;
  adminTempHfKey?: string;
  onChangeAdminTempHfKey?: (val: string) => void;
  plannedBatchJobCount?: number;
  onMoveModel?: (modelId: AiMusicModelId, direction: 'up' | 'down') => void;
  onRenameModel?: (modelId: AiMusicModelId, customName: string, customDescAr: string) => void;
  onHideModel?: (modelId: AiMusicModelId) => void;
}

export const AiMusicModelSelector: React.FC<AiMusicModelSelectorProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  isAdminEditMode = false,
  adminManager,
  multiSelectMode = false,
  onToggleMultiSelectMode,
  selectedModelIds = [],
  onChangeSelectedModelIds,
  fanOutAllRoutes = false,
  onToggleFanOutAllRoutes,
  adminTempHfKey = '',
  onChangeAdminTempHfKey,
  plannedBatchJobCount = 0,
  onMoveModel,
  onRenameModel,
  onHideModel,
}) => {
  const [editingId, setEditingId] = useState<AiMusicModelId | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [draftDesc, setDraftDesc] = useState<string>('');
  const [routeDrawerModel, setRouteDrawerModel] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const isAdminUser = Boolean(adminManager?.isAdmin);
  const isBatchActive = isAdminUser && multiSelectMode;

  const beginEdit = (m: ResolvedAiMusicModel) => {
    setEditingId(m.id);
    setDraftName(m.displayName);
    setDraftDesc(m.displayDescAr);
  };

  const toggleBatchModelId = (id: AiMusicModelId) => {
    if (!onChangeSelectedModelIds) return;
    if (selectedModelIds.includes(id)) {
      onChangeSelectedModelIds(selectedModelIds.filter((item) => item !== id));
    } else {
      onChangeSelectedModelIds([...selectedModelIds, id]);
    }
    onSelectModel(id);
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-emerald-500/25 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>محركات هذه النافذة ({models.length})</span>
        </div>
        <span className="text-[10px] text-amber-200/80 font-bold">
          مرتبة من الأقوى
        </span>
      </div>

      <AdminActiveTestBanner manager={adminManager} />

      {/* Admin-Only Multi-Model & Multi-Route Batch Launcher + Backup HF Token */}
      {isAdminUser && (
        <div
          data-testid="admin-batch-launcher-toolbar"
          className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-2.5 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={onToggleMultiSelectMode}
              className={`inline-flex items-center gap-1.5 h-11 sm:h-7 px-2.5 rounded-lg text-[11px] font-extrabold border transition-all cursor-pointer ${
                multiSelectMode
                  ? 'border-amber-300 bg-amber-500/30 text-amber-100'
                  : 'border-white/15 bg-black/45 text-amber-200/85 hover:text-white'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>تحديد متعدد للموديلات (للأدمن)</span>
            </button>

            {multiSelectMode && (
              <span className="text-[10px] font-bold text-amber-200">
                {selectedModelIds.length} موديل · {plannedBatchJobCount} مهمة
              </span>
            )}
          </div>

          {multiSelectMode && (
            <div className="space-y-2 pt-1 border-t border-amber-400/20">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeSelectedModelIds?.(models.map((m) => m.id))}
                  className="px-2 py-1 rounded-md border border-amber-400/30 bg-black/45 hover:bg-amber-500/20 text-[10px] font-bold text-amber-100 cursor-pointer"
                >
                  تحديد الكل ({models.length})
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSelectedModelIds?.([])}
                  className="px-2 py-1 rounded-md border border-white/15 bg-black/45 hover:bg-white/10 text-[10px] font-bold text-white/75 cursor-pointer"
                >
                  مسح التحديد
                </button>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[11px] font-bold text-amber-100 select-none">
                <input
                  type="checkbox"
                  checked={fanOutAllRoutes}
                  onChange={onToggleFanOutAllRoutes}
                  className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
                />
                <Route className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>اختبار كل المسارات لكل موديل (Route Fan-Out)</span>
              </label>

              <div className="flex items-center gap-1.5" dir="ltr">
                <input
                  type="password"
                  value={adminTempHfKey}
                  onChange={(e) => onChangeAdminTempHfKey?.(e.target.value)}
                  placeholder="Optional Admin Backup HF Token (session-only)"
                  autoComplete="off"
                  className="flex-1 min-w-0 h-11 sm:h-7 rounded-lg border border-amber-400/30 bg-black/60 px-2 text-base sm:text-[10px] text-amber-100 placeholder:text-amber-200/40 focus:border-amber-300 focus:outline-none"
                />
                {adminTempHfKey && (
                  <button
                    type="button"
                    onClick={() => onChangeAdminTempHfKey?.('')}
                    className="h-11 sm:h-7 px-2 rounded-lg border border-white/15 bg-black/50 hover:bg-white/15 text-[10px] font-bold text-amber-200 cursor-pointer shrink-0"
                  >
                    مسح
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ranked Models List */}
      <div className="space-y-2 max-h-[50dvh] sm:max-h-[640px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {models.map((m, idx) => {
          const isBatchChecked = isBatchActive && selectedModelIds.includes(m.id);
          const active = isBatchActive ? isBatchChecked : m.id === selectedModelId;
          const isEditingThis = isAdminEditMode && editingId === m.id;
          return (
            <div
              key={m.id}
              onClick={() => {
                if (isEditingThis) return;
                if (isBatchActive) {
                  toggleBatchModelId(m.id);
                } else {
                  onSelectModel(m.id);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isEditingThis) {
                  e.preventDefault();
                  if (isBatchActive) {
                    toggleBatchModelId(m.id);
                  } else {
                    onSelectModel(m.id);
                  }
                }
              }}
              className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'border-emerald-400 bg-gradient-to-l from-emerald-600/30 via-emerald-900/20 to-amber-500/15 text-white shadow-[0_0_24px_rgba(16,185,129,0.28)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isBatchActive && (
                    <input
                      type="checkbox"
                      checked={isBatchChecked}
                      onChange={() => toggleBatchModelId(m.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`تحديد ${m.displayName}`}
                      className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer shrink-0"
                    />
                  )}
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/20 text-[10px] font-extrabold text-emerald-200 shrink-0">
                    #{m.displayRank}
                  </span>
                  <span className="text-xs font-extrabold truncate">
                    {m.displayName}
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-500/25 border border-emerald-400/35 text-emerald-100 font-bold shrink-0">
                  {m.badgeAr}
                </span>
              </div>

              {isEditingThis ? (
                <div
                  className="mt-2.5 space-y-2 rounded-xl border border-white/15 bg-black/65 p-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="الاسم الظاهر للموديل"
                    className="w-full h-8 rounded-lg border border-white/15 bg-black/75 px-2.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="الوصف العربي"
                    className="w-full rounded-lg border border-white/15 bg-black/75 p-2 text-[11px] text-white focus:border-emerald-400 focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                      <span>إلغاء</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRenameModel?.(m.id, draftName, draftDesc);
                        setEditingId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-emerald-400"
                    >
                      <Check className="w-3 h-3" />
                      <span>تطبيق</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-white/65 mt-1.5 leading-relaxed">
                  {m.displayDescAr}
                </p>
              )}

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
                {adminManager?.isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRouteDrawerModel({ id: m.id, title: m.displayName });
                    }}
                    className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/30 font-bold cursor-pointer"
                  >
                    <Route className="w-3 h-3" />
                    <span>مسارات</span>
                    {adminManager.getPinnedRouteKey(m.id) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>
                )}
              </div>

              {isAdminEditMode && !isEditingThis && (
                <div
                  className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveModel?.(m.id, 'up')}
                      title="تحريك للأعلى"
                      className="p-1.5 rounded-lg border border-white/15 bg-black/50 text-white/80 hover:text-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === models.length - 1}
                      onClick={() => onMoveModel?.(m.id, 'down')}
                      title="تحريك للأسفل"
                      className="p-1.5 rounded-lg border border-white/15 bg-black/50 text-white/80 hover:text-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => beginEdit(m)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 bg-black/50 text-[10px] font-bold text-zinc-200 hover:text-white"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>تعديل الاسم</span>
                    </button>
                    <button
                      type="button"
                      disabled={models.length <= 1}
                      onClick={() => onHideModel?.(m.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-400/30 bg-rose-500/15 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-35"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>سلة</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {adminManager?.isAdmin && (
        <StudioAdminRouteDrawer
          isOpen={Boolean(routeDrawerModel)}
          onClose={() => setRouteDrawerModel(null)}
          manager={adminManager}
          modelId={routeDrawerModel?.id ?? null}
          modelTitleAr={routeDrawerModel?.title}
        />
      )}
    </div>
  );
};

