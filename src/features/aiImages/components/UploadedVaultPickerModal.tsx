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
      setError(err instanceof Error ? err.message : 'Failed to load uploaded reference images.');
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
      aria-label="Uploaded Reference Vault"
      dir="ltr"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:p-4 sm:backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="nl-prism-surface flex max-h-full sm:max-h-[calc(100dvh-5.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-900/10 bg-white/55 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
              <FolderOpen className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Uploaded References</h3>
          </div>
          <div className="flex items-center gap-2">
            {userId && (
              <button
                type="button"
                onClick={() => void loadUploads()}
                disabled={loading}
                className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
                aria-label="Refresh uploaded references"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-slate-700 hover:text-slate-900 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="nl-prism-scroll flex-1 overflow-y-auto overscroll-contain p-5">
          {!userId ? (
            <div className="nl-prism-well flex flex-col items-center justify-center rounded-xl border-dashed p-8 text-center">
              <ImagePlus className="mb-3 h-8 w-8 text-slate-400" />
              <p className="text-xs font-semibold text-slate-900">
                Sign in to save and reuse reference images across devices
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                You can also upload images directly from your device anytime without signing in.
              </p>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              <span>Loading uploaded references...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-300 bg-rose-50/90 p-4 text-xs text-rose-800">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="nl-prism-well flex flex-col items-center justify-center rounded-xl border-dashed p-8 text-center">
              <FolderOpen className="mb-3 h-8 w-8 text-slate-400" />
              <p className="text-xs font-semibold text-slate-900">No saved reference images yet</p>
              <p className="mt-1 text-[11px] text-slate-600">
                Upload reference images in My Vault or pick one from your device for instant reuse.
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
                          err instanceof Error ? err.message : 'Failed to load selected image.',
                        );
                      } finally {
                        setPickingId(null);
                      }
                    }}
                    className="nl-prism-card group relative overflow-hidden rounded-xl text-left cursor-pointer disabled:opacity-60"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <div className="flex items-center justify-between gap-2 bg-white/85 px-2.5 py-2 text-[11px] font-medium text-slate-800">
                      <span className="truncate">{item.name}</span>
                      {isPicking && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-600" />}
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
