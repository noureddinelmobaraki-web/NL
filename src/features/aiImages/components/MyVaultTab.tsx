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
      setError(err instanceof Error ? err.message : 'تعذر تحميل محتويات الخزينة.');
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
      setError(err instanceof Error ? err.message : 'تعذر تغيير حالة النشر.');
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
      setError(err instanceof Error ? err.message : 'تعذر حذف الصورة.');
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
      setError(err instanceof Error ? err.message : 'تعذر رفع الصورة المرجعية.');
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
      setError(err instanceof Error ? err.message : 'تعذر حذف الصورة المرجعية.');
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
      setError('تعذر تنزيل الصورة حالياً.');
    }
  };

  if (!userId) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center">
        <Lock className="mb-3 h-9 w-9 text-zinc-400" />
        <h2 className="text-sm font-bold text-white">خزينتك السحابية الخاصة</h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400">
          قم بتسجيل الدخول لحفظ جميع الصور التي تولّدها والصور المرجعية التي ترفعها تلقائياً والوصول إليها من أي جهاز، مع إمكانية نشر أعمالك في المعرض العام.
        </p>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-5">
      {/* Sub-tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#09090b] p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('generated')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'generated'
                ? 'bg-white text-black'
                : 'border border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>صوري المولّدة ({images.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('uploads')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subTab === 'uploads'
                ? 'bg-white text-black'
                : 'border border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>صوري المرفوعة ({uploads.length})</span>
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
                className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
              >
                {uploadingRef ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>رفع صورة مرجعية جديدة</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-white hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-white/20 bg-[#09090b] px-4 py-3 text-xs text-zinc-200">
          {error}
        </div>
      )}

      {loading && images.length === 0 && uploads.length === 0 ? (
        <div className="flex min-h-[260px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#09090b] text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-white" />
          <span>جاري تحميل خزينتك...</span>
        </div>
      ) : subTab === 'generated' ? (
        images.length === 0 ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center">
            <Sparkles className="mb-3 h-8 w-8 text-zinc-500" />
            <p className="text-xs font-bold text-white">خزينة صورك المولّدة فارغة حالياً</p>
            <p className="mt-1 text-[11px] text-zinc-400">
              أي صورة تنشئها من تبويب «إنشاء صورة» ستُحفظ هنا تلقائياً مع كامل تفاصيلها.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#09090b]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(item.imageUrl, item.prompt)}
                    className="group relative aspect-square w-full overflow-hidden bg-black"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.prompt}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur-md ${
                          item.isPublic
                            ? 'bg-white text-black'
                            : 'border border-white/20 bg-black/80 text-zinc-200'
                        }`}
                      >
                        {item.isPublic ? (
                          <>
                            <Globe className="h-3 w-3" />
                            <span>منشورة</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" />
                            <span>خاصة</span>
                          </>
                        )}
                      </span>
                      {item.starsCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-black/80 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-md">
                          <Star className="h-3 w-3 fill-white text-white" />
                          <span>{item.avgRating.toFixed(1)}</span>
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div className="space-y-1.5">
                      <p className="line-clamp-2 text-xs leading-relaxed text-zinc-200">
                        {item.prompt}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-zinc-500">
                        <span className="font-mono">
                          {item.width}×{item.height}
                        </span>
                        <span className="font-mono">Seed #{item.seed}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublic(item)}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                          item.isPublic
                            ? 'border border-white/20 bg-black text-zinc-200 hover:border-white'
                            : 'bg-white text-black hover:bg-zinc-200'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : item.isPublic ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Globe className="h-3 w-3" />
                        )}
                        <span>{item.isPublic ? 'إخفاء من المعرض' : 'نشر في المعرض'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onReusePrompt(item.prompt)}
                        title="إعادة استخدام البرومبت"
                        className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white"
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
                        title="نسخ الوصف"
                        className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-white" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadRemote(item.imageUrl, `nl-${item.id}.webp`)}
                        title="تنزيل"
                        className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteImage(item)}
                        title="حذف نهائي"
                        className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-400 transition hover:border-white hover:text-white disabled:opacity-50"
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
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center">
          <Upload className="mb-3 h-8 w-8 text-zinc-500" />
          <p className="text-xs font-bold text-white">لا توجد صور مرفوعة محفوظة بعد</p>
          <p className="mt-1 text-[11px] text-zinc-400">
            ارفع صورك المرجعية هنا لتتمكن من استدعائها فوراً داخل تبويب «تعديل ودمج الصور».
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {uploads.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#09090b]"
              >
                <div className="aspect-square w-full overflow-hidden bg-black">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-2.5 p-3">
                  <p className="truncate text-xs font-medium text-zinc-200">{item.name}</p>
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
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Wand2 className="h-3 w-3" />
                      )}
                      <span>استخدام في التعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteUpload(item)}
                      title="حذف"
                      className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-400 transition hover:border-white hover:text-white disabled:opacity-50"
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
