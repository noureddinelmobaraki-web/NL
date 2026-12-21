/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Compact Frosted-Glass Admin Command Pill shared across all 5 NL Studios.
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
  X,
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
    <div className="relative flex flex-col items-end gap-1.5" dir="rtl">
      {/* Compact Frosted-Glass Admin Command Dock */}
      <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-black/45 p-1 backdrop-blur-xl shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          onClick={() => manager.setIsEditMode((v) => !v)}
          aria-pressed={manager.isEditMode}
          title="إدارة وترتيب الموديلات"
          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
            manager.isEditMode
              ? 'bg-white text-black shadow-[0_6px_18px_rgba(255,255,255,0.25)]'
              : 'text-zinc-200 hover:bg-white/10 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>ترتيب</span>
        </button>

        <span aria-hidden="true" className="h-4 w-px bg-white/10" />

        <button
          type="button"
          onClick={() => manager.setIsTrashBinOpen(true)}
          title="سلة الموديلات المخفية"
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-zinc-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>السلة</span>
          {hiddenCount > 0 && (
            <span className="inline-flex min-w-[18px] items-center justify-center rounded-md bg-rose-500/25 border border-rose-400/35 px-1 font-mono text-[10px] tabular-nums text-rose-200">
              {hiddenCount}
            </span>
          )}
        </button>

        {activeWindowKey && manager.isEditMode && !compact && (
          <>
            <span aria-hidden="true" className="h-4 w-px bg-white/10" />
            <button
              type="button"
              onClick={() => manager.resetWindowOrder(activeWindowKey)}
              title="إعادة ترتيب هذه النافذة إلى الترتيب الافتراضي"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-xl px-2 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>ضبط</span>
            </button>
          </>
        )}

        <span aria-hidden="true" className="h-4 w-px bg-white/10" />

        <button
          type="button"
          disabled={manager.isSaving}
          onClick={() => {
            void manager.saveChanges();
          }}
          title="حفظ التغييرات عالمياً في قاعدة البيانات"
          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition disabled:opacity-60 cursor-pointer ${
            manager.hasUnsavedChanges
              ? 'bg-emerald-400 text-black shadow-[0_6px_20px_rgba(16,185,129,0.45)] hover:bg-emerald-300'
              : 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/25'
          }`}
        >
          {manager.isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          <span>{manager.isSaving ? 'حفظ...' : 'حفظ'}</span>
          {manager.hasUnsavedChanges && !manager.isSaving && (
            <span className="h-1.5 w-1.5 rounded-full bg-black/80" />
          )}
        </button>
      </div>

      {/* Floating Feedback Toast Pill Below Dock */}
      {manager.lastSuccessToast && (
        <div
          role="status"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-950/90 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 backdrop-blur-xl shadow-lg"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span>{manager.lastSuccessToast}</span>
          <button
            type="button"
            onClick={manager.dismissFeedback}
            aria-label="إغلاق الإشعار"
            className="mr-1 text-emerald-300/70 hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {manager.saveErrorMessage && (
        <div
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-950/90 px-3 py-1.5 text-[11px] font-semibold text-rose-100 backdrop-blur-xl shadow-lg"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" />
          <span>{manager.saveErrorMessage}</span>
          <button
            type="button"
            onClick={manager.dismissFeedback}
            aria-label="إغلاق التنبيه"
            className="mr-1 text-rose-300/70 hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
};
