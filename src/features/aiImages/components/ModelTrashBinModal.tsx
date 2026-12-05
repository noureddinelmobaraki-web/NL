/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ModelTrashBinModal — Admin-only "سلة الموديلات" modal for restoring hidden models
 * or resetting all custom names, descriptions, hidden flags, and ordering to defaults.
 */

import React, { useEffect, useState } from 'react';
import { RotateCcw, Shield, Trash2, X } from 'lucide-react';
import type { AiImageModelId } from '../aiImagesTypes';
import type { ResolvedStudioModel } from '../aiImagesAdminConfig';

export interface ModelTrashBinModalProps {
  open: boolean;
  hiddenModels: readonly ResolvedStudioModel[];
  isSaving: boolean;
  onClose: () => void;
  onRestoreModel: (modelId: AiImageModelId) => void;
  onRestoreAll: () => void;
  onResetAllToDefault: () => void;
}

export const ModelTrashBinModal: React.FC<ModelTrashBinModalProps> = ({
  open,
  hiddenModels,
  isSaving,
  onClose,
  onRestoreModel,
  onRestoreAll,
  onResetAllToDefault,
}) => {
  const [confirmingResetAll, setConfirmingResetAll] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmingResetAll(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="سلة الموديلات المخفية"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#09090b] text-white shadow-[0_28px_80px_rgba(0,0,0,0.95)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/75 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]">
              <Trash2 className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white">سلة الموديلات</h2>
                <span className="rounded-md border border-white/15 bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-100">
                  {hiddenModels.length}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                الموديلات المخفية لا تظهر للزوار ويمكن استرجاعها في أي وقت دون فقدان إعداداتها
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق سلة الموديلات"
            className="rounded-xl border border-white/15 bg-black p-2 text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {hiddenModels.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/50 px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-[#09090b]">
                <Shield className="h-5 w-5 text-zinc-400" />
              </div>
              <h3 className="text-xs font-bold text-white">سلة الموديلات فارغة حالياً</h3>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-zinc-400">
                جميع الموديلات الـ 24 نشطة وظاهرة في الاستوديو. عند إخفاء أي موديل من وضع التخصيص سيظهر هنا لاسترجاعه لاحقاً.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {hiddenModels.map((model) => {
                const isRenamed = model.displayName !== model.name;
                return (
                  <div
                    key={model.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-black/70 p-3.5 transition hover:border-white/25"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span dir="auto" className="text-xs font-bold text-white">
                          {model.displayName}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            model.tierGroup === 'primary'
                              ? 'border-white/25 bg-white/10 text-white'
                              : 'border-white/10 bg-white/[0.03] text-zinc-400'
                          }`}
                        >
                          {model.tierGroup === 'primary' ? 'أساسي' : 'إضافي'}
                        </span>
                        <span
                          dir="ltr"
                          className="rounded border border-white/10 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                        >
                          {model.id}
                        </span>
                      </div>

                      {isRenamed && (
                        <div className="text-[11px] text-zinc-400">
                          الاسم الأصلي:{' '}
                          <span dir="ltr" className="font-mono text-zinc-300">
                            {model.name}
                          </span>
                        </div>
                      )}

                      <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-400">
                        {model.displayDescAr}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onRestoreModel(model.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>استرجاع</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 bg-black/80 px-5 py-3.5">
          {confirmingResetAll ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-950/30 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-amber-100">
                سيتم استعادة جميع الموديلات المخفية ومسح كل الأسماء والأوصاف والترتيب المخصص. هل أنت متأكد؟
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    onResetAllToDefault();
                    setConfirmingResetAll(false);
                  }}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                >
                  تأكيد إعادة الضبط
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingResetAll(false)}
                  className="rounded-lg border border-white/20 bg-black px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-white/40 hover:text-white"
                >
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={isSaving || hiddenModels.length === 0}
                onClick={onRestoreAll}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>استرجاع الكل</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => setConfirmingResetAll(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/40 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>إعادة ضبط كل الأسماء والترتيب للافتراضي</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ModelTrashBinModal;
