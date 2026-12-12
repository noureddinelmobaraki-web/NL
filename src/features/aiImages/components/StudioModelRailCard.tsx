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

  const powerScore = Math.max(0, Math.min(100, model.powerScore ?? 80));

  return (
    <div
      data-selected={isSelected ? 'true' : undefined}
      data-dimmed={isDimmed ? 'true' : undefined}
      className="nl-prism-card nl-prism-interactive group rounded-xl"
    >
      {/* Crisp 3px vertical spectral spine on leading edge */}
      <span className="nl-prism-spine" aria-hidden="true" />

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
        className="relative z-10 w-full cursor-pointer py-2.5 pl-3.5 pr-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-inset rounded-xl"
      >
        {/* Row 1: Rank / Checkbox + Clean Model Name + Cooldown Countdown */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {isMultiModelMode ? (
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-400/80 bg-white/90 text-transparent'
                }`}
                aria-hidden="true"
              >
                <Check className="h-3 w-3" />
              </span>
            ) : (
              <span
                className={`flex h-4.5 min-w-[18px] shrink-0 items-center justify-center rounded px-1 font-mono text-[10px] font-bold tabular-nums ${
                  isSelected
                    ? 'bg-slate-900 text-white'
                    : isDimmed
                      ? 'border border-slate-300/80 bg-slate-100/80 text-slate-600'
                      : 'border border-slate-300 bg-white/90 text-slate-700'
                }`}
              >
                {model.displayRank}
              </span>
            )}
            <span
              className="truncate text-[12px] font-bold leading-tight text-slate-900"
              title={model.displayName}
            >
              {model.displayName}
            </span>
          </div>

          {cooldownRemainingSec > 0 && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                isSelected
                  ? 'border-amber-400/70 bg-amber-100/90 text-amber-950'
                  : 'border-amber-300/80 bg-amber-50/90 text-amber-900'
              }`}
            >
              <Clock className="h-2.5 w-2.5 text-amber-700" />
              <span>{cooldownRemainingSec}s</span>
            </span>
          )}
        </div>

        {/* Row 2: Slim Relative Power Bar */}
        <div
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={powerScore}
          aria-label={`Model power: ${powerScore}%`}
          title={`Model power: ${powerScore}%`}
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-900/10"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600 transition-all duration-300"
            style={{ width: `${powerScore}%` }}
          />
        </div>
      </div>

      {/* Admin-Only Inline Reorder / Rename / Hide Toolbar */}
      {isAdminEditMode && !isEditingThis && (
        <div
          className="relative z-10 flex flex-wrap items-center justify-between gap-1 border-t border-slate-900/10 bg-slate-50/80 px-2 py-1.5"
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
              aria-label={`Move ${model.displayName} up`}
              title="Move up"
              className="nl-prism-btn rounded-md p-1 disabled:opacity-30"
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
              aria-label={`Move ${model.displayName} down`}
              title="Move down"
              className="nl-prism-btn rounded-md p-1 disabled:opacity-30"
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
              className="nl-prism-btn inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
            >
              <Pencil className="h-2.5 w-2.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onHide();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-rose-300/80 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-800 transition hover:border-rose-400 hover:bg-rose-100"
            >
              <EyeOff className="h-2.5 w-2.5" />
              <span>Hide</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin-Only Inline Display Name & Description Editor */}
      {isAdminEditMode && isEditingThis && (
        <form
          onSubmit={handleApplyEdit}
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 space-y-2 border-t border-slate-900/10 bg-white/95 p-2.5 text-left text-slate-900"
        >
          <div className="flex items-center justify-between text-[10px] text-slate-600">
            <span>Display override only (ID unchanged)</span>
            <button
              type="button"
              onClick={onCancelEdit}
              aria-label="Close model editor"
              className="rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold text-slate-700">
              Display Name
            </label>
            <input
              type="text"
              dir="auto"
              maxLength={80}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={model.name}
              className="nl-prism-input w-full rounded-lg px-2.5 py-1.5 text-[11px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold text-slate-700">
              Internal Note
            </label>
            <textarea
              rows={2}
              maxLength={220}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder={model.descAr}
              className="nl-prism-input w-full rounded-lg px-2.5 py-1.5 text-[11px] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                onResetOverride();
                onCancelEdit();
              }}
              className="nl-prism-btn inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Reset</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCancelEdit}
                className="nl-prism-btn rounded-md px-2 py-1 text-[10px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="nl-prism-cta rounded-md px-2.5 py-1 text-[10px] font-bold"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default StudioModelRailCard;
