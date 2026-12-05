/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * StudioModelRailCard — Compact, crisp model card for the 3-column workstation rails
 * and mobile picker. Supports single selection, multi-model checkbox selection,
 * live 30s per-model cooldown pill, and Admin inline reorder/rename/hide controls.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  EyeOff,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import type { ResolvedStudioModel } from '../aiImagesAdminConfig';

export interface StudioModelRailCardProps {
  model: ResolvedStudioModel;
  isSelected: boolean;
  isDimmed: boolean;
  isMultiModelMode: boolean;
  cooldownRemainingSec: number;
  isAdminEditMode: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isEditingThis: boolean;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onStartEdit: () => void;
  onSaveEdit: (customName: string, customDescAr: string) => void;
  onResetOverride: () => void;
  onCancelEdit: () => void;
  onHide: () => void;
}

export const StudioModelRailCard: React.FC<StudioModelRailCardProps> = ({
  model,
  isSelected,
  isDimmed,
  isMultiModelMode,
  cooldownRemainingSec,
  isAdminEditMode,
  canMoveUp,
  canMoveDown,
  isEditingThis,
  onSelect,
  onMoveUp,
  onMoveDown,
  onStartEdit,
  onSaveEdit,
  onResetOverride,
  onCancelEdit,
  onHide,
}) => {
  const [draftName, setDraftName] = useState(model.displayName);
  const [draftDesc, setDraftDesc] = useState(model.displayDescAr);

  useEffect(() => {
    if (isEditingThis) {
      setDraftName(model.displayName);
      setDraftDesc(model.displayDescAr);
    }
  }, [isEditingThis, model.displayName, model.displayDescAr]);

  const handleApplyEdit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmedName = draftName.trim();
    const trimmedDesc = draftDesc.trim();
    onSaveEdit(
      trimmedName === model.name ? '' : trimmedName,
      trimmedDesc === model.descAr ? '' : trimmedDesc,
    );
  };

  return (
    <div
      className={`group rounded-xl border transition ${
        isSelected
          ? 'opacity-100 saturate-100 border-white bg-white text-black shadow-[0_12px_26px_rgba(0,0,0,0.85)]'
          : isDimmed
            ? 'opacity-65 hover:opacity-100 saturate-75 border-white/[0.08] bg-white/[0.02] text-zinc-200 hover:border-white/25 hover:bg-white/[0.05]'
            : 'border-white/10 bg-black/65 text-white hover:border-white/30 hover:bg-white/[0.04]'
      }`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
        aria-pressed={isSelected}
        className="w-full cursor-pointer p-2.5 text-right focus:outline-none"
      >
        {/* Row 1: Rank / Checkbox + Display Name + Badge */}
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            {isMultiModelMode ? (
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                  isSelected
                    ? 'border-black bg-black text-white'
                    : 'border-white/35 bg-black/60 text-transparent'
                }`}
                aria-hidden="true"
              >
                <Check className="h-3 w-3" />
              </span>
            ) : (
              <span
                className={`flex h-4.5 min-w-[18px] shrink-0 items-center justify-center rounded px-1 font-mono text-[10px] font-bold ${
                  isSelected
                    ? 'bg-black text-white'
                    : isDimmed
                      ? 'border border-white/10 bg-white/[0.03] text-zinc-400'
                      : 'border border-white/15 bg-white/[0.06] text-zinc-200'
                }`}
              >
                {model.displayRank}
              </span>
            )}
            <span
              dir="auto"
              className="truncate text-[11.5px] font-bold leading-tight"
              title={model.displayName}
            >
              {model.displayName}
            </span>
          </div>

          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
              isSelected
                ? 'bg-black/15 text-black'
                : isDimmed
                  ? 'border border-white/[0.08] bg-white/[0.03] text-zinc-400'
                  : 'border border-white/10 bg-white/[0.05] text-zinc-300'
            }`}
          >
            {model.badge}
          </span>
        </div>

        {/* Row 2: Compact Description */}
        <p
          className={`mt-1 line-clamp-2 text-[10.5px] leading-relaxed ${
            isSelected
              ? 'text-zinc-800'
              : isDimmed
                ? 'text-zinc-500'
                : 'text-zinc-400'
          }`}
        >
          {model.displayDescAr}
        </p>

        {/* Row 3: Live 30s Cooldown Pill (if active) */}
        {cooldownRemainingSec > 0 && (
          <div className="mt-1.5 flex items-center">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                isSelected
                  ? 'border-black/25 bg-black/10 text-black'
                  : 'border-amber-400/40 bg-amber-950/50 text-amber-200'
              }`}
            >
              <Clock className="h-2.5 w-2.5" />
              <span>جاهز خلال {cooldownRemainingSec} ث</span>
            </span>
          </div>
        )}
      </div>

      {/* Admin-Only Inline Reorder / Rename / Hide Toolbar */}
      {isAdminEditMode && !isEditingThis && (
        <div
          className={`flex flex-wrap items-center justify-between gap-1 border-t px-2 py-1.5 ${
            isSelected
              ? 'border-black/15 bg-black/[0.06]'
              : 'border-white/10 bg-black/50'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={(e) => {
                e.stopPropagation();
                onMoveUp();
              }}
              aria-label={`تحريك ${model.displayName} للأعلى`}
              title="تحريك للأعلى"
              className={`rounded-md border p-1 transition disabled:opacity-30 ${
                isSelected
                  ? 'border-black/20 bg-white text-black hover:bg-zinc-200'
                  : 'border-white/15 bg-black text-zinc-200 hover:border-white/40 hover:text-white'
              }`}
            >
              <ArrowUp className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={(e) => {
                e.stopPropagation();
                onMoveDown();
              }}
              aria-label={`تحريك ${model.displayName} للأسفل`}
              title="تحريك للأسفل"
              className={`rounded-md border p-1 transition disabled:opacity-30 ${
                isSelected
                  ? 'border-black/20 bg-white text-black hover:bg-zinc-200'
                  : 'border-white/15 bg-black text-zinc-200 hover:border-white/40 hover:text-white'
              }`}
            >
              <ArrowDown className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit();
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                isSelected
                  ? 'border-black/20 bg-white text-black hover:bg-zinc-200'
                  : 'border-white/15 bg-black text-zinc-200 hover:border-white/40 hover:text-white'
              }`}
            >
              <Pencil className="h-2.5 w-2.5" />
              <span>تعديل</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHide();
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                isSelected
                  ? 'border-red-600/30 bg-red-50 text-red-700 hover:bg-red-100'
                  : 'border-red-400/30 bg-red-950/40 text-red-200 hover:border-red-400/60 hover:text-white'
              }`}
            >
              <EyeOff className="h-2.5 w-2.5" />
              <span>إخفاء</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin-Only Inline Display Name & Description Editor */}
      {isAdminEditMode && isEditingThis && (
        <form
          onSubmit={handleApplyEdit}
          onClick={(e) => e.stopPropagation()}
          className="space-y-2 border-t border-white/15 bg-[#09090b] p-2.5 text-white"
        >
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>تعديل العرض فقط (المعرّف البرمجي لا يتغير)</span>
            <button
              type="button"
              onClick={onCancelEdit}
              aria-label="إغلاق محرر الموديل"
              className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold text-zinc-300">
              الاسم الظاهر
            </label>
            <input
              type="text"
              dir="auto"
              maxLength={80}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={model.name}
              className="w-full rounded-lg border border-white/20 bg-black px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold text-zinc-300">
              الوصف
            </label>
            <textarea
              rows={2}
              maxLength={220}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder={model.descAr}
              className="w-full rounded-lg border border-white/20 bg-black px-2.5 py-1.5 text-[11px] leading-relaxed text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                onResetOverride();
                onCancelEdit();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:border-white/35 hover:text-white"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>استعادة الاسم الأصلي</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCancelEdit}
                className="rounded-md border border-white/15 bg-black px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-md bg-white px-2.5 py-1 text-[10px] font-bold text-black hover:bg-zinc-200"
              >
                حفظ
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default StudioModelRailCard;
