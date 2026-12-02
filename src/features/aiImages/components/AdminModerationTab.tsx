/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin Moderation Panel (`إدارة`) — visible strictly to `noureddinelmobaraki@gmail.com`.
 * Shows ALL generated images across ALL users (registered + guests, `isPublic: true` and `false`),
 * with filter, search, inline prompt edit, publish/unpublish, feature pin, smart image retry, and delete.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  Globe,
  ImageOff,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Star,
  Trash2,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import type { VaultImageRecord } from '../aiImagesTypes';
import {
  deleteVaultImageItem,
  fetchAdminAllImages,
  updateVaultImageItem,
} from '../aiImagesVaultClient';

interface AdminModerationTabProps {
  adminEmail: string;
  onOpenLightbox: (url: string, prompt: string) => void;
  refreshSignal: number;
}

type AdminFilter = 'all' | 'public' | 'private' | 'guests';

function isGuestRecord(item: VaultImageRecord): boolean {
  return Boolean(item.isGuest || item.userKey?.startsWith('g_'));
}

function appendRetryParam(url: string, retryCount: number): string {
  if (!url || retryCount <= 0) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${retryCount}`;
}

interface AdminImagePreviewProps {
  imageUrl: string;
  prompt: string;
  onOpen: (url: string, prompt: string) => void;
  children?: React.ReactNode;
}

const AdminImagePreview: React.FC<AdminImagePreviewProps> = ({
  imageUrl,
  prompt,
  onOpen,
  children,
}) => {
  const [retryCount, setRetryCount] = useState(0);
  const [retryingAuto, setRetryingAuto] = useState(false);
  const [failed, setFailed] = useState(false);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setRetryCount(0);
    setRetryingAuto(false);
    setFailed(false);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [imageUrl]);

  const effectiveUrl = useMemo(
    () => appendRetryParam(imageUrl, retryCount),
    [imageUrl, retryCount],
  );

  const handleImageError = () => {
    if (retryCount === 0 && !retryingAuto) {
      setRetryingAuto(true);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setRetryingAuto(false);
        setRetryCount(1);
      }, 2000);
      return;
    }
    setFailed(true);
  };

  const handleManualReload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setFailed(false);
    setRetryingAuto(false);
    setRetryCount((c) => c + 1);
  };

  return (
    <div className="group relative aspect-square w-full overflow-hidden bg-black/70">
      {!failed ? (
        <button
          type="button"
          onClick={() => onOpen(effectiveUrl, prompt)}
          className="h-full w-full block cursor-pointer"
        >
          <img
            key={`${imageUrl}_${retryCount}`}
            src={effectiveUrl}
            alt={prompt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => {
              setFailed(false);
              setRetryingAuto(false);
            }}
            onError={handleImageError}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
          {retryingAuto && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 backdrop-blur-sm text-xs text-zinc-200">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
              <span>جاري مزامنة الصورة من السحابة...</span>
            </div>
          )}
        </button>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-zinc-900/90 to-black/90 p-4 text-center">
          <ImageOff className="h-7 w-7 text-zinc-400" />
          <p className="text-[11px] text-zinc-300">تعذّر تحميل معاينة الصورة حالياً</p>
          <button
            type="button"
            onClick={handleManualReload}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>إعادة تحميل الصورة</span>
          </button>
        </div>
      )}
      {children}
    </div>
  );
};

export const AdminModerationTab: React.FC<AdminModerationTabProps> = ({
  adminEmail,
  onOpenLightbox,
  refreshSignal,
}) => {
  const [items, setItems] = useState<VaultImageRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AdminFilter>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminAllImages(adminEmail);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل سجل الصور العام.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEmail, refreshSignal]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'public' && !item.isPublic) return false;
      if (filter === 'private' && item.isPublic) return false;
      if (filter === 'guests' && !isGuestRecord(item)) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.userKey.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const publicCount = useMemo(() => items.filter((i) => i.isPublic).length, [items]);
  const privateCount = items.length - publicCount;
  const guestsCount = useMemo(() => items.filter((i) => isGuestRecord(i)).length, [items]);

  const handlePatch = async (
    item: VaultImageRecord,
    patch: { isPublic?: boolean; featured?: boolean; prompt?: string },
  ) => {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await updateVaultImageItem({
        id: item.id,
        adminEmail,
        ...patch,
      });
      setItems((prev) => prev.map((img) => (img.id === item.id ? updated : img)));
      if (patch.prompt !== undefined) {
        setEditingId(null);
        setEditingPrompt('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ التعديل.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: VaultImageRecord) => {
    setBusyId(item.id);
    setError(null);
    try {
      await deleteVaultImageItem({ id: item.id, adminEmail });
      setItems((prev) => prev.filter((img) => img.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الصورة نهائياً.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div dir="rtl" className="space-y-5">
      {/* Header & Controls */}
      <div className="nl-studio-glass-panel space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-black">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">لوحة إدارة جميع الصور</h2>
              <p className="text-[11px] text-zinc-300 tabular-nums">
                عرض ومراقبة جميع الصور المولّدة ({items.length} صورة · {publicCount} عام في Explore
                · {privateCount} خاص · {guestsCount} من زوار بدون حساب)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث القائمة</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `الكل (${items.length})` },
                { id: 'public', label: `عام (Explore) (${publicCount})` },
                { id: 'private', label: `خاص (${privateCount})` },
                { id: 'guests', label: `زوار بدون حساب (${guestsCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap cursor-pointer tabular-nums ${
                  filter === btn.id
                    ? 'nl-studio-glass-btn-primary'
                    : 'nl-studio-glass-btn text-zinc-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث بالوصف أو اسم المستخدم أو الزائر..."
              className="nl-studio-glass-surface w-full rounded-xl py-2 pl-3 pr-9 text-xs text-white placeholder:text-zinc-400 focus:border-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="nl-studio-glass-panel rounded-xl px-4 py-3 text-xs text-zinc-100">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="nl-studio-glass-panel flex min-h-[260px] items-center justify-center gap-2 rounded-2xl text-xs text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-white" />
          <span>جاري تحميل السجل الشامل...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="nl-studio-glass-panel flex min-h-[240px] flex-col items-center justify-center rounded-2xl p-8 text-center">
          <Shield className="mb-3 h-8 w-8 text-zinc-400" />
          <p className="text-xs font-bold text-white">لا توجد صور مطابقة للفلتر الحالي</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isBusy = busyId === item.id;
            const isEditing = editingId === item.id;
            const itemIsGuest = isGuestRecord(item);

            return (
              <div
                key={item.id}
                className="nl-studio-glass-panel flex flex-col overflow-hidden rounded-2xl"
              >
                <AdminImagePreview
                  imageUrl={item.imageUrl}
                  prompt={item.prompt}
                  onOpen={onOpenLightbox}
                >
                  <div className="pointer-events-none absolute right-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur-md ${
                        item.isPublic
                          ? 'bg-white text-black'
                          : 'border border-white/20 bg-black/80 text-zinc-100'
                      }`}
                    >
                      {item.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      <span>{item.isPublic ? 'عام في Explore' : 'خاص'}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur-md ${
                        itemIsGuest
                          ? 'border border-amber-300/40 bg-amber-500/25 text-amber-100'
                          : 'border border-white/20 bg-black/75 text-zinc-200'
                      }`}
                    >
                      {itemIsGuest ? (
                        <UserRound className="h-3 w-3" />
                      ) : (
                        <UserCheck className="h-3 w-3" />
                      )}
                      <span>{itemIsGuest ? 'زائر بدون حساب' : item.authorName}</span>
                    </span>
                    {item.featured && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-black">
                        <Award className="h-3 w-3" />
                        <span>مميز</span>
                      </span>
                    )}
                  </div>
                </AdminImagePreview>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
                      <span className="truncate font-semibold text-white">
                        {itemIsGuest ? 'زائر بدون حساب' : item.authorName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums">
                        <Star className="h-3 w-3 text-zinc-300" />
                        {item.avgRating > 0 ? item.avgRating.toFixed(1) : '0.0'} ({item.starsCount})
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingPrompt}
                          onChange={(e) => setEditingPrompt(e.target.value)}
                          rows={3}
                          className="nl-studio-glass-surface w-full rounded-xl p-2 text-xs text-white focus:border-white focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || !editingPrompt.trim()}
                            onClick={() => void handlePatch(item, { prompt: editingPrompt.trim() })}
                            className="nl-studio-glass-btn-primary inline-flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            <span>حفظ التعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingPrompt('');
                            }}
                            className="nl-studio-glass-btn rounded-lg p-1.5 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="line-clamp-3 text-xs leading-relaxed text-zinc-100">
                        {item.prompt}
                      </p>
                    )}

                    <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400 tabular-nums">
                      <span>{item.userKey.slice(0, 16)}</span>
                      <span>
                        {item.width}×{item.height}
                      </span>
                    </div>
                  </div>

                  {/* Moderation Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(item, { isPublic: !item.isPublic })}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        item.isPublic
                          ? 'nl-studio-glass-btn text-zinc-100'
                          : 'nl-studio-glass-btn-primary'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : item.isPublic ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Globe className="h-3 w-3" />
                      )}
                      <span>{item.isPublic ? 'تحويل لخاص' : 'نشر في Explore'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(item, { featured: !item.featured })}
                      title={item.featured ? 'إزالة التمييز' : 'تمييز في المعرض'}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        item.featured ? 'nl-studio-glass-btn-primary' : 'nl-studio-glass-btn'
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingPrompt(item.prompt);
                      }}
                      title="تعديل الوصف"
                      className="nl-studio-glass-btn rounded-lg p-1.5 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item)}
                      title="حذف نهائي"
                      className="nl-studio-glass-btn rounded-lg p-1.5 text-zinc-300 hover:text-white disabled:opacity-50 cursor-pointer"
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

export default AdminModerationTab;
