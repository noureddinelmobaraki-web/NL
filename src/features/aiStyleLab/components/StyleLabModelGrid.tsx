import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Box,
  Check,
  CheckSquare,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Pencil,
  Route,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminActiveTestBanner,
  StudioAdminRouteDrawer,
} from '../../studioAdmin/StudioAdminRouteDrawer';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import type { ResolvedStyleLabModel } from '../hooks/useStyleLabModels';
import type { StyleLabModelId } from '../types/aiStyleLab.types';

export interface StyleLabModelGridProps {
  models: readonly ResolvedStyleLabModel[];
  selectedModelId: StyleLabModelId;
  onSelectModel: (id: StyleLabModelId) => void;
  isAdminEditMode?: boolean;
  adminManager?: StudioModelManagerHandle;
  onMoveModel?: (modelId: StyleLabModelId, direction: 'up' | 'down') => void;
  onRenameModel?: (modelId: StyleLabModelId, customName: string, customDescAr: string) => void;
  onHideModel?: (modelId: StyleLabModelId) => void;
  multiSelectMode?: boolean;
  onToggleMultiSelectMode?: (enabled: boolean) => void;
  selectedModelIds?: readonly StyleLabModelId[];
  onToggleModelSelection?: (id: StyleLabModelId) => void;
  onSelectAllVisible?: () => void;
  onClearSelection?: () => void;
  fanOutAllRoutes?: boolean;
  onToggleFanOutAllRoutes?: (enabled: boolean) => void;
  plannedBatchJobCount?: number;
  adminTempHfKey?: string;
  onChangeAdminTempHfKey?: (value: string) => void;
}

export const StyleLabModelGrid: React.FC<StyleLabModelGridProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  isAdminEditMode = false,
  adminManager,
  onMoveModel,
  onRenameModel,
  onHideModel,
  multiSelectMode = false,
  onToggleMultiSelectMode,
  selectedModelIds = [],
  onToggleModelSelection,
  onSelectAllVisible,
  onClearSelection,
  fanOutAllRoutes = false,
  onToggleFanOutAllRoutes,
  plannedBatchJobCount = 0,
  adminTempHfKey = '',
  onChangeAdminTempHfKey,
}) => {
  const [editingId, setEditingId] = useState<StyleLabModelId | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [draftDesc, setDraftDesc] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [routeDrawerModel, setRouteDrawerModel] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const isAdminBatchAllowed = Boolean(adminManager?.isAdmin && onToggleMultiSelectMode);
  const isAdminBatchActive = Boolean(isAdminBatchAllowed && multiSelectMode);
  const selectedSet = useMemo(() => new Set(selectedModelIds), [selectedModelIds]);

  const showSearch = models.length > 5;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredModels = useMemo(() => {
    if (!showSearch || !normalizedQuery) return models;
    return models.filter(
      (m) =>
        m.displayName.toLowerCase().includes(normalizedQuery) ||
        m.displayDescAr.toLowerCase().includes(normalizedQuery) ||
        m.badgeAr.toLowerCase().includes(normalizedQuery) ||
        m.id.toLowerCase().includes(normalizedQuery),
    );
  }, [models, normalizedQuery, showSearch]);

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

      {isAdminBatchAllowed && (
        <div
          data-testid="admin-batch-launcher-toolbar"
          className="rounded-xl border border-pink-400/25 bg-pink-500/[0.07] p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-pink-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={multiSelectMode}
                onChange={(e) => onToggleMultiSelectMode?.(e.target.checked)}
                className="accent-pink-400 rounded cursor-pointer"
              />
              <Layers className="w-3.5 h-3.5 text-pink-300" />
              <span>تحديد متعدد للموديلات (للأدمن)</span>
            </label>
            {multiSelectMode && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-pink-500/25 border border-pink-400/35 text-pink-100 tabular-nums">
                {selectedModelIds.length} موديل · {plannedBatchJobCount} مهمة
              </span>
            )}
          </div>

          {multiSelectMode && (
            <div className="space-y-2 pt-1 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSelectAllVisible}
                  className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer transition"
                >
                  تحديد الكل ({models.length})
                </button>
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[10px] font-bold text-white/75 cursor-pointer transition"
                >
                  مسح التحديد
                </button>
              </div>

              <label className="flex items-center gap-1.5 text-[10px] font-bold text-amber-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={fanOutAllRoutes}
                  onChange={(e) => onToggleFanOutAllRoutes?.(e.target.checked)}
                  className="accent-amber-400 rounded cursor-pointer"
                />
                <Route className="w-3 h-3 text-amber-300 shrink-0" />
                <span>اختبار كل المسارات لكل موديل (Route Fan-Out)</span>
              </label>
            </div>
          )}

          {onChangeAdminTempHfKey && (
            <div className="pt-1 border-t border-white/10 space-y-1">
              <label className="flex items-center gap-1 text-[10px] font-bold text-white/70">
                <KeyRound className="w-3 h-3 text-amber-300" />
                <span>مفتاح HF / Pollinations احتياطي مؤقت للجلسة (اختياري)</span>
              </label>
              <input
                type="password"
                autoComplete="off"
                value={adminTempHfKey}
                onChange={(e) => onChangeAdminTempHfKey(e.target.value)}
                placeholder="hf_... (يُستخدم في هذه الجلسة فقط ولا يُحفظ)"
                className="w-full h-7 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[11px] font-mono text-white placeholder:text-white/35 focus:border-pink-400/70 focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {showSearch && (
        <div className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/45" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن محرك..."
            aria-label="ابحث عن محرك"
            className="w-full h-11 sm:h-9 rounded-xl border border-white/12 bg-black/45 pr-9 pl-11 sm:pl-8 text-base sm:text-xs text-white placeholder:text-white/40 focus:border-pink-400/70 focus:outline-none transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="absolute left-0 sm:left-2.5 top-1/2 -translate-y-1/2 flex h-11 w-11 sm:h-auto sm:w-auto items-center justify-center rounded-md p-0.5 text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <AdminActiveTestBanner manager={adminManager} />

      <div className="space-y-2 max-h-[50dvh] sm:max-h-[560px] overflow-y-auto pr-1 [scrollbar-width:thin]">
        {filteredModels.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-black/35 px-4 py-8 text-center space-y-2">
            <p className="text-xs text-white/65">
              لا توجد محركات مطابقة لـ &laquo;{searchQuery}&raquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>مسح البحث</span>
            </button>
          </div>
        ) : (
          filteredModels.map((m) => {
            const fullIdx = models.findIndex((item) => item.id === m.id);
            const active = m.id === selectedModelId;
            const isChecked = isAdminBatchActive && selectedSet.has(m.id);
            const isEditingThis = isAdminEditMode && editingId === m.id;
            const is3dOutput = m.outputs === 'model/gltf-binary';

            const handleCardClick = () => {
              if (isEditingThis) return;
              if (isAdminBatchActive && onToggleModelSelection) {
                onToggleModelSelection(m.id);
                if (!selectedSet.has(m.id)) {
                  onSelectModel(m.id);
                }
                return;
              }
              onSelectModel(m.id);
            };

            return (
              <div
                key={m.id}
                onClick={handleCardClick}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isEditingThis) {
                    e.preventDefault();
                    handleCardClick();
                  }
                }}
                className={`relative overflow-hidden w-full text-right p-3 pr-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isChecked
                    ? 'border-amber-400/75 bg-gradient-to-l from-amber-500/20 via-pink-500/10 to-white/[0.04] text-white shadow-[0_8px_24px_rgba(251,191,36,0.14)]'
                    : active
                      ? 'border-pink-400/75 bg-gradient-to-l from-pink-500/20 via-white/[0.06] to-amber-500/10 text-white shadow-[0_8px_28px_rgba(244,114,182,0.18)] before:absolute before:right-0 before:inset-y-2 before:w-1 before:rounded-full before:bg-gradient-to-b before:from-pink-400 before:to-amber-400'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06] text-white/85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isAdminBatchActive && (
                      <span
                        className={`shrink-0 ${
                          isChecked ? 'text-amber-300' : 'text-white/40'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </span>
                    )}
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white/10 font-mono text-[10px] tabular-nums font-extrabold text-pink-200 shrink-0">
                      #{m.displayRank}
                    </span>
                    <span className="text-xs font-extrabold truncate">{m.displayName}</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-lg bg-pink-500/15 border border-pink-400/30 text-pink-200 font-bold shrink-0">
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

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/60">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-white/10 bg-black/35">
                      {is3dOutput ? (
                        <>
                          <Box className="w-2.5 h-2.5 text-amber-300" />
                          <span>مجسم 3D GLB</span>
                        </>
                      ) : (
                        <>
                          <ImageIcon className="w-2.5 h-2.5 text-pink-300" />
                          <span>صورة عالية الدقة</span>
                        </>
                      )}
                    </span>
                    {m.requiresSecondaryImage && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-200 border border-amber-400/25">
                        صورتان مرجعيتان
                      </span>
                    )}
                    {adminManager?.isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRouteDrawerModel({ id: m.id, title: m.displayName });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-pink-400/35 bg-pink-500/15 text-pink-100 hover:bg-pink-500/30 font-bold cursor-pointer transition"
                      >
                        <Route className="w-2.5 h-2.5" />
                        <span>مسارات</span>
                        {adminManager.getPinnedRouteKey(m.id) && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        )}
                      </button>
                    )}
                  </div>

                  {isAdminEditMode && !isEditingThis && (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={fullIdx <= 0}
                        onClick={() => onMoveModel?.(m.id, 'up')}
                        title="تحريك للأعلى"
                        className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={fullIdx < 0 || fullIdx === models.length - 1}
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
          })
        )}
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
