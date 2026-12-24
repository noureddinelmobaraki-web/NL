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
      aria-label="Hidden Models Bin"
      dir="ltr"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:p-4 sm:backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="nl-prism-surface flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 bg-white/55 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <Trash2 className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Model Bin</h2>
                <span className="rounded-md border border-slate-900/12 bg-white/85 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                  {hiddenModels.length}
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                Hidden models are removed from public rails and can be restored anytime
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close model bin"
            className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="nl-prism-scroll flex-1 overflow-y-auto overscroll-contain p-5">
          {hiddenModels.length === 0 ? (
            <div className="nl-prism-well flex flex-col items-center justify-center rounded-xl border-dashed px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-900/10 bg-white text-slate-500 shadow-sm">
                <Shield className="h-5 w-5" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">Model bin is empty</h3>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-slate-600">
                All models are currently active and visible in the Studio.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {hiddenModels.map((model) => {
                const isRenamed = model.displayName !== model.name;
                return (
                  <div
                    key={model.id}
                    className="nl-prism-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span dir="auto" className="text-xs font-bold text-slate-900">
                          {model.displayName}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            model.tierGroup === 'primary'
                              ? 'border-sky-200 bg-sky-50 text-sky-800'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {model.tierGroup === 'primary' ? 'Core' : 'Experimental'}
                        </span>
                        <span className="rounded border border-slate-900/10 bg-slate-100/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {model.id}
                        </span>
                      </div>

                      {isRenamed && (
                        <div className="text-[11px] text-slate-600">
                          Original:{' '}
                          <span className="font-mono text-slate-800">
                            {model.name}
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => onRestoreModel(model.id)}
                      className="nl-prism-cta inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-900/10 bg-white/55 px-5 py-3.5">
          {confirmingResetAll ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-amber-950">
                Restore all hidden models and reset custom names and order?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    onResetAllToDefault();
                    setConfirmingResetAll(false);
                  }}
                  className="nl-prism-cta rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingResetAll(false)}
                  className="nl-prism-btn rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={isSaving || hiddenModels.length === 0}
                onClick={onRestoreAll}
                className="nl-prism-cta inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore All</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => setConfirmingResetAll(true)}
                className="nl-prism-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All to Defaults</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ModelTrashBinModal;
