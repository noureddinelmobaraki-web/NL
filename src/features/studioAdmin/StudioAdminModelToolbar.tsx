/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Drop-in Admin Studio Model Manager toolbar shared across all 5 NL Studios.
 * Only renders when `manager.isAdmin === true`. Zero Unicode emojis.
 */

import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { StudioModelManagerHandle } from './useStudioModelManager';

export interface StudioAdminModelToolbarProps {
  manager: StudioModelManagerHandle;
  hiddenCount: number;
  activeWindowKey?: string;
  compact?: boolean;
}

export const StudioAdminModelToolbar: React.FC<StudioAdminModelToolbarProps> = ({
  manager,
  hiddenCount,
  activeWindowKey,
  compact = false,
}) => {
  if (!manager.isAdmin) return null;

  return (
    <div className="flex flex-col items-end gap-1.5" dir="rtl">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => manager.setIsEditMode((v) => !v)}
          aria-pressed={manager.isEditMode}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition ${
            manager.isEditMode
              ? 'border-white bg-white text-black shadow-[0_10px_25px_rgba(0,0,0,0.85)]'
              : 'border-white/20 bg-white/[0.06] text-white hover:border-white/40 hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>إدارة وترتيب الموديلات</span>
        </button>

        <button
          type="button"
          onClick={() => manager.setIsTrashBinOpen(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-2 text-xs font-bold text-white transition hover:border-white/40 hover:bg-white/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>
            سلة الموديلات{hiddenCount > 0 ? ` (${hiddenCount})` : ''}
          </span>
        </button>

        {activeWindowKey && manager.isEditMode && !compact && (
          <button
            type="button"
            onClick={() => manager.resetWindowOrder(activeWindowKey)}
            title="إعادة ترتيب هذه النافذة إلى الترتيب الافتراضي"
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-white/15 bg-white/[0.04] px-2.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/35 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>إعادة ضبط النافذة</span>
          </button>
        )}

        <button
          type="button"
          disabled={manager.isSaving}
          onClick={() => {
            void manager.saveChanges();
          }}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 ${
            manager.hasUnsavedChanges
              ? 'border-emerald-400/70 bg-emerald-500 text-black shadow-[0_10px_28px_rgba(16,185,129,0.45)] hover:bg-emerald-400'
              : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
          }`}
        >
          {manager.isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          <span>
            {manager.isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات عالمياً'}
          </span>
        </button>
      </div>

      {manager.lastSuccessToast && (
        <div
          role="status"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-950/90 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 shadow-lg"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>{manager.lastSuccessToast}</span>
        </div>
      )}

      {manager.saveErrorMessage && (
        <div
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/50 bg-red-950/90 px-3 py-1.5 text-[11px] font-semibold text-red-100 shadow-lg"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-300" />
          <span>{manager.saveErrorMessage}</span>
        </div>
      )}
    </div>
  );
};
