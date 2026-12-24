/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Personal Cloud Vault Tab (`خزينتي`) with 2 sub-tabs:
 * 1) `صوري المولّدة` (Publish/Unpublish to Explore, Reuse Prompt, Download, Delete)
 * 2) `صوري المرفوعة` (Upload New, Use in Edit Tab, Delete)
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { VaultImageRecord, VaultUploadRecord } from '../aiImagesTypes';
import {
  deleteUploadedRefFromVault,
  deleteVaultImageItem,
  fetchMyUploadedRefs,
  fetchMyVaultImages,
  saveUploadedRefToVault,
  updateVaultImageItem,
} from '../aiImagesVaultClient';

interface MyVaultTabProps {
  userId: string | null;
  onReusePrompt: (prompt: string) => void;
  onUseUploadInEdit: (upload: VaultUploadRecord) => Promise<void>;
  onOpenLightbox: (url: string, prompt: string) => void;
  refreshSignal: number;
}

export const MyVaultTab: React.FC<MyVaultTabProps> = ({
  userId,
  onReusePrompt,
  onUseUploadInEdit,
  onOpenLightbox,
  refreshSignal,
}) => {
  const [subTab, setSubTab] = useState<'generated' | 'uploads'>('generated');
  const [images, setImages] = useState<VaultImageRecord[]>([]);
  const [uploads, setUploads] = useState<VaultUploadRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [imgs, ups] = await Promise.all([
        fetchMyVaultImages(userId),
        fetchMyUploadedRefs(userId),
      ]);
      setImages(imgs);
      setUploads(ups);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vault images.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      void loadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, refreshSignal]);

  const handleTogglePublic = async (item: VaultImageRecord) => {
    if (!userId) return;
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await updateVaultImageItem({
        id: item.id,
        userId,
        isPublic: !item.isPublic,
      });
      setImages((prev) => prev.map((img) => (img.id === item.id ? updated : img)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteImage = async (item: VaultImageRecord) => {
    if (!userId) return;
    setBusyId(item.id);
    setError(null);
    try {
      await deleteVaultImageItem({ id: item.id, userId });
      setImages((prev) => prev.filter((img) => img.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete image.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadNewRef = async (files: FileList | null) => {
    if (!userId || !files || files.length === 0) return;
    const file = files[0];
    if (!file || !file.type.startsWith('image/')) return;
    setUploadingRef(true);
    setError(null);
    try {
      const saved = await saveUploadedRefToVault({ userId, file });
      setUploads((prev) => [saved, ...prev.filter((u) => u.id !== saved.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload reference image.');
    } finally {
      setUploadingRef(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteUpload = async (item: VaultUploadRecord) => {
    if (!userId) return;
    setBusyId(item.id);
    setError(null);
    try {
      await deleteUploadedRefFromVault({ userId, id: item.id });
      setUploads((prev) => prev.filter((u) => u.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete reference image.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadRemote = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    } catch {
      setError('Unable to download image.');
    }
  };

  if (!userId) {
    return (
      <div className="nl-prism-surface flex min-h-[360px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
        <Lock className="mb-3 h-9 w-9 text-sky-700/70" />
        <h2 className="text-sm font-bold text-slate-900">My Vault</h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-600">
          Generated images and uploaded references appear here for reuse and publishing.
        </p>
      </div>
    );
  }

  return (
    <div dir="ltr" className="space-y-5">
      {/* Sub-tab Bar */}
      <div className="nl-prism-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-active={subTab === 'generated' ? 'true' : undefined}
            onClick={() => setSubTab('generated')}
            className="nl-prism-chip inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-bold"
          >
            {subTab === 'generated' && <span className="nl-prism-chip-dot" aria-hidden="true" />}
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Generated ({images.length})</span>
          </button>

          <button
            type="button"
            data-active={subTab === 'uploads' ? 'true' : undefined}
            onClick={() => setSubTab('uploads')}
            className="nl-prism-chip inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-bold"
          >
            {subTab === 'uploads' && <span className="nl-prism-chip-dot" aria-hidden="true" />}
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Uploads ({uploads.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'uploads' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadNewRef(e.target.files)}
              />
              <button
                type="button"
                disabled={uploadingRef}
                onClick={() => fileInputRef.current?.click()}
                className="nl-prism-cta inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                {uploadingRef ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>Upload Reference</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="nl-prism-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-900">
          {error}
        </div>
      )}

      {loading && images.length === 0 && uploads.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[260px] items-center justify-center gap-2 rounded-2xl text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span>Loading your vault...</span>
        </div>
      ) : subTab === 'generated' ? (
        images.length === 0 ? (
          <div className="nl-prism-surface flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
            <Sparkles className="mb-3 h-8 w-8 text-sky-700/70" />
            <p className="text-xs font-bold text-slate-900">No generated images yet</p>
            <p className="mt-1 text-[11px] text-slate-600">
              Images created in the Studio will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="nl-prism-surface nl-prism-interactive flex flex-col overflow-hidden rounded-2xl"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(item.imageUrl, item.prompt)}
                    className="group relative aspect-square w-full overflow-hidden bg-slate-100"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.prompt}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold shadow-sm sm:backdrop-blur-md ${
                          item.isPublic
                            ? 'border border-sky-600/30 bg-white/95 text-sky-900'
                            : 'border border-slate-900/15 bg-white/90 text-slate-800'
                        }`}
                      >
                        {item.isPublic ? (
                          <>
                            <Globe className="h-3 w-3 text-sky-700" />
                            <span>Public</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3 text-slate-600" />
                            <span>Private</span>
                          </>
                        )}
                      </span>
                      {item.starsCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-white/95 px-2 py-1 text-[10px] font-semibold text-amber-950 shadow-sm sm:backdrop-blur-md">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          <span>{item.avgRating.toFixed(1)}</span>
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div className="space-y-1.5">
                      <p dir="auto" className="line-clamp-2 text-xs leading-relaxed text-slate-800">
                        {item.prompt}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span className="font-mono">
                          {item.width}x{item.height}
                        </span>
                        <span className="font-mono">Seed #{item.seed}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-900/10 pt-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublic(item)}
                        className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                          item.isPublic
                            ? 'nl-prism-btn text-slate-800'
                            : 'nl-prism-cta'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : item.isPublic ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Globe className="h-3 w-3" />
                        )}
                        <span>{item.isPublic ? 'Make Private' : 'Publish'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onReusePrompt(item.prompt)}
                        title="Use in Studio"
                        className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg p-1.5 text-slate-700"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(item.prompt).catch(() => {});
                          setCopiedId(item.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        title="Copy Prompt"
                        className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg p-1.5 text-slate-700"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadRemote(item.imageUrl, `nl-${item.id}.webp`)}
                        title="Download"
                        className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg p-1.5 text-slate-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteImage(item)}
                        title="Delete"
                        className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg p-1.5 text-slate-600 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : uploads.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
          <Upload className="mb-3 h-8 w-8 text-sky-700/70" />
          <p className="text-xs font-bold text-slate-900">No uploaded references yet</p>
          <p className="mt-1 text-[11px] text-slate-600">
            Upload reference images here to reuse them in Edit & Merge.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {uploads.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="nl-prism-surface nl-prism-interactive flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="aspect-square w-full overflow-hidden bg-slate-100">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-2.5 p-3">
                  <p className="truncate text-xs font-medium text-slate-800">{item.name}</p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyId(item.id);
                        try {
                          await onUseUploadInEdit(item);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="nl-prism-cta inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Wand2 className="h-3 w-3" />
                      )}
                      <span>Use in Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteUpload(item)}
                      title="Delete"
                      className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg p-1.5 text-slate-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyVaultTab;
