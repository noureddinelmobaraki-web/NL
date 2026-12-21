import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Drama,
  Globe,
  Mic,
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
import type { ResolvedStudioWindowModel } from '../../studioAdmin/studioAdminTypes';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import type {
  VoiceCloningModelId,
  VoiceCloningModelSpec,
  VoiceCloningTierGroup,
} from '../types/voiceCloning.types';

export type ResolvedVoiceCloningModel = ResolvedStudioWindowModel<
  VoiceCloningModelSpec & { name: string }
>;

export interface VoiceModelSelectorProps {
  models: readonly ResolvedVoiceCloningModel[];
  selectedModelId: VoiceCloningModelId;
  onSelectModel: (id: VoiceCloningModelId) => void;
  tierFilter: 'all' | VoiceCloningTierGroup;
  onChangeTierFilter: (tier: 'all' | VoiceCloningTierGroup) => void;
  isAdminEditMode?: boolean;
  adminManager?: StudioModelManagerHandle;
  multiSelectMode?: boolean;
  onToggleMultiSelectMode?: () => void;
  selectedModelIds?: VoiceCloningModelId[];
  onChangeSelectedModelIds?: (ids: VoiceCloningModelId[]) => void;
  fanOutAllRoutes?: boolean;
  onToggleFanOutAllRoutes?: () => void;
  adminTempHfKey?: string;
  onChangeAdminTempHfKey?: (val: string) => void;
  plannedBatchJobCount?: number;
  onMoveModel?: (modelId: VoiceCloningModelId, direction: 'up' | 'down') => void;
  onRenameModel?: (modelId: VoiceCloningModelId, customName: string, customDescAr: string) => void;
  onHideModel?: (modelId: VoiceCloningModelId) => void;
}

export const VoiceModelSelector: React.FC<VoiceModelSelectorProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  tierFilter,
  onChangeTierFilter,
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
  const [editingId, setEditingId] = useState<VoiceCloningModelId | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [draftDesc, setDraftDesc] = useState<string>('');
  const [routeDrawerModel, setRouteDrawerModel] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const isAdminUser = Boolean(adminManager?.isAdmin);
  const isBatchActive = isAdminUser && multiSelectMode;

  const filteredModels = useMemo(() => {
    if (tierFilter === 'all') return models;
    return models.filter((m) => m.tierGroup === tierFilter);
  }, [models, tierFilter]);

  const beginEdit = (m: ResolvedVoiceCloningModel) => {
    setEditingId(m.id);
    setDraftName(m.displayName);
    setDraftDesc(m.displayDescAr);
  };

  const toggleBatchModelId = (id: VoiceCloningModelId) => {
    if (!onChangeSelectedModelIds) return;
    if (selectedModelIds.includes(id)) {
      onChangeSelectedModelIds(selectedModelIds.filter((item) => item !== id));
    } else {
      onChangeSelectedModelIds([...selectedModelIds, id]);
    }
    onSelectModel(id);
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-rose-500/25 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-rose-400" />
          <span>محركات الاستنساخ الصوتي ({filteredModels.length})</span>
        </div>
        <span className="text-[10px] text-rose-200/70">العربية الأصيلة أولاً</span>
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
              <span>وضع التحديد المتعدد (للأدمن)</span>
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
                  onClick={() => onChangeSelectedModelIds?.(filteredModels.map((m) => m.id))}
                  className="px-2 py-1 rounded-md border border-amber-400/30 bg-black/45 hover:bg-amber-500/20 text-[10px] font-bold text-amber-100 cursor-pointer"
                >
                  تحديد الكل ({filteredModels.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSelectedModelIds?.(
                      models.filter((m) => m.arabicNative).map((m) => m.id),
                    )
                  }
                  className="px-2 py-1 rounded-md border border-emerald-400/30 bg-emerald-500/15 hover:bg-emerald-500/25 text-[10px] font-bold text-emerald-200 cursor-pointer"
                >
                  العربية فقط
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

      {/* Tier Group Filter Pills */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10">
        <button
          type="button"
          onClick={() => onChangeTierFilter('all')}
          className={`h-11 sm:h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'all'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          الكل ({models.length})
        </button>
        <button
          type="button"
          onClick={() => onChangeTierFilter('arabic_darija')}
          className={`h-11 sm:h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'arabic_darija'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          عربي ودارجة
        </button>
        <button
          type="button"
          onClick={() => onChangeTierFilter('fast_global')}
          className={`h-11 sm:h-7 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            tierFilter === 'fast_global'
              ? 'bg-rose-600/35 text-white border border-rose-400/50'
              : 'text-white/65 hover:text-white'
          }`}
        >
          سريع / عالمي
        </button>
      </div>

      <div className="space-y-2 max-h-[50dvh] sm:max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {filteredModels.map((m, idx) => {
          const isBatchChecked = isBatchActive && selectedModelIds.includes(m.id);
          const active = isBatchActive ? isBatchChecked : m.id === selectedModelId;
          const isEditingThis = isAdminEditMode && editingId === m.id;
          const hasStageDirections =
            Boolean(m.supportsStageDirections) ||
            m.controls.includes('stageDirections') ||
            m.controls.includes('actionTags') ||
            m.controls.includes('paralinguisticTags');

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
                  ? 'border-rose-400 bg-gradient-to-l from-rose-600/30 to-rose-900/20 text-white shadow-[0_0_24px_rgba(225,29,72,0.28)]'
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
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-rose-500/20 text-[10px] font-extrabold text-rose-200 shrink-0">
                    #{m.displayRank}
                  </span>
                  <span className="text-xs font-extrabold truncate">{m.displayName}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-lg bg-rose-500/25 border border-rose-400/35 text-rose-100 font-bold shrink-0">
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
                    className="w-full h-11 sm:h-8 rounded-lg border border-white/15 bg-black/75 px-2.5 text-base sm:text-xs text-white focus:border-rose-400 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="الوصف العربي"
                    className="w-full rounded-lg border border-white/15 bg-black/75 p-2 text-base sm:text-[11px] text-white focus:border-rose-400 focus:outline-none"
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
                {adminManager?.isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRouteDrawerModel({ id: m.id, title: m.displayName });
                    }}
                    className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md border border-rose-400/35 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30 font-bold cursor-pointer"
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
                      disabled={idx === filteredModels.length - 1}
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
                      disabled={filteredModels.length <= 1}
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

