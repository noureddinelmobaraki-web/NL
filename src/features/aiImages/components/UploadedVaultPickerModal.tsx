/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Drawer/Modal allowing users in the Image-to-Image tab to pick saved
 * reference images directly from their Uploaded Reference Vault.
 */

import React, { useEffect, useState } from 'react';
import { FolderOpen, ImagePlus, Loader2, RefreshCw, X } from 'lucide-react';
import type { VaultUploadRecord } from '../aiImagesTypes';
import { fetchMyUploadedRefs } from '../aiImagesVaultClient';

interface UploadedVaultPickerModalProps {
  open: boolean;
  userId: string | null;
  onClose: () => void;
  onSelectUpload: (item: VaultUploadRecord) => Promise<void>;
}

export const UploadedVaultPickerModal: React.FC<UploadedVaultPickerModalProps> = ({
  open,
  userId,
  onClose,
  onSelectUpload,
}) => {
  const [items, setItems] = useState<VaultUploadRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUploads = async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchMyUploadedRefs(userId);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الصور المرفوعة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && userId) {
      void loadUploads();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-lg"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#09090b] shadow-[0_30px_90px_rgba(0,0,0,0.98)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="h-4 w-4 text-white" />
            <h3 className="text-sm font-bold text-white">خزينة صوري المرفوعة</h3>
          </div>
          <div className="flex items-center gap-2">
            {userId && (
              <button
                type="button"
                onClick={() => void loadUploads()}
                disabled={loading}
                className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white disabled:opacity-50"
                aria-label="تحديث"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {!userId ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black p-8 text-center">
              <ImagePlus className="mb-3 h-8 w-8 text-zinc-500" />
              <p className="text-xs font-semibold text-white">
                سجّل الدخول لحفظ واسترجاع صورك المرجعية عبر جميع أجهزتك
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                يمكنك رفع صور مباشرة من جهازك في أي وقت حتى بدون تسجيل الدخول.
              </p>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-white" />
              <span>جاري تحميل خزينة الصور المرفوعة...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-white/20 bg-black p-4 text-xs text-zinc-300">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black p-8 text-center">
              <FolderOpen className="mb-3 h-8 w-8 text-zinc-500" />
              <p className="text-xs font-semibold text-white">لا توجد صور مرجعية محفوظة بعد</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                ارفع صورك المفضلة من تبويب «خزينتي» أو احفظ أي صورة ترفعها هنا لتستخدمها لاحقاً بنقرة واحدة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => {
                const isPicking = pickingId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={Boolean(pickingId)}
                    onClick={async () => {
                      setPickingId(item.id);
                      try {
                        await onSelectUpload(item);
                        onClose();
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'تعذر تحميل الصورة المختارة.',
                        );
                      } finally {
                        setPickingId(null);
                      }
                    }}
                    className="group relative overflow-hidden rounded-xl border border-white/15 bg-black text-right transition hover:border-white disabled:opacity-60"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-zinc-300">
                      <span className="truncate">{item.name}</span>
                      {isPicking && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UploadedVaultPickerModal;
