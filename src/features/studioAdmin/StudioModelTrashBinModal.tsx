/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared Admin Trash Bin modal showing hidden studio models with 1-click restore.
 * Zero Unicode emojis to preserve strict icon discipline across all studios.
 */

import React from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import type { BaseStudioModelLike, ResolvedStudioWindowModel } from './studioAdminTypes';

export interface StudioModelTrashBinModalProps<T extends BaseStudioModelLike> {
  isOpen: boolean;
  onClose: () => void;
  studioLabelAr: string;
  hiddenModels: readonly ResolvedStudioWindowModel<T>[];
  onRestoreModel: (modelId: string) => void;
  onRestoreAll: () => void;
  isSaving?: boolean;
}

export function StudioModelTrashBinModal<T extends BaseStudioModelLike>({
  isOpen,
  onClose,
  studioLabelAr,
  hiddenModels,
  onRestoreModel,
  onRestoreAll,
  isSaving = false,
}: StudioModelTrashBinModalProps<T>): React.ReactElement | null {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`سلة الموديلات - ${studioLabelAr}`}
      dir="rtl"
    >
      <div className="w-full max-w-xl rounded-3xl border border-white/15 bg-zinc-950/95 p-5 text-white shadow-[0_32px_90px_rgba(0,0,0,0.95)]">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white">
              <Trash2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">سلة الموديلات المخفية</h2>
              <p className="text-xs text-zinc-400">
                {studioLabelAr} — الموديلات المخفية عن الزوار قابلة للاستعادة بنقرة واحدة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق سلة الموديلات"
            className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 transition hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 min-h-0 max-h-[55dvh] overscroll-contain lg:flex-none lg:max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
          {hiddenModels.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-zinc-200">
                سلة الموديلات فارغة حالياً
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                عند إخفاء أي موديل أثناء وضع الإدارة سيظهر هنا لإمكانية استعادته لاحقاً.
              </p>
            </div>
          ) : (
            hiddenModels.map((model) => (
              <div
                key={model.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-bold text-white">
                      {model.displayName}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                      {model.id}
                    </span>
                  </div>
                  {model.displayDescAr && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">
                      {model.displayDescAr}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onRestoreModel(model.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>استعادة</span>
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5">
          <span className="text-[11px] text-zinc-400">
            بعد الاستعادة اضغط &quot;حفظ التغييرات عالمياً&quot; لتثبيت الحالة في قاعدة البيانات.
          </span>

          <div className="flex items-center gap-2">
            {hiddenModels.length > 0 && (
              <button
                type="button"
                disabled={isSaving}
                onClick={onRestoreAll}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/15 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>استعادة الكل</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-xl border border-white/15 bg-white px-3.5 py-1.5 text-xs font-bold text-black transition hover:bg-zinc-200"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
