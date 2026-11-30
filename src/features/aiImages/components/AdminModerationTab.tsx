/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin Moderation Panel (`إدارة`) — visible strictly to `noureddinelmobaraki@gmail.com`.
 * Shows ALL generated images across ALL users (`isPublic: true` and `false`),
 * with filter, search, inline prompt edit, publish/unpublish, feature pin, and delete.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Star,
  Trash2,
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

type AdminFilter = 'all' | 'public' | 'private';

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
      <div className="space-y-3 rounded-2xl border border-white/15 bg-[#09090b] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-black">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">لوحة إدارة جميع الصور</h2>
              <p className="text-[11px] text-zinc-400">
                عرض ومراقبة جميع الصور المولّدة عبر كافة المستخدمين ({items.length} صورة ·{' '}
                {publicCount} منشورة · {privateCount} خاصة)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث القائمة</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2">
            {(
              [
                { id: 'all', label: `الكل (${items.length})` },
                { id: 'public', label: `منشور (${publicCount})` },
                { id: 'private', label: `خاص (${privateCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  filter === btn.id
                    ? 'bg-white text-black'
                    : 'border border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث بالوصف أو اسم المستخدم..."
              className="w-full rounded-xl border border-white/15 bg-black py-2 pl-3 pr-9 text-xs text-white placeholder:text-zinc-500 focus:border-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-white/20 bg-[#09090b] px-4 py-3 text-xs text-zinc-200">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex min-h-[260px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#09090b] text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-white" />
          <span>جاري تحميل السجل الشامل...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center">
          <Shield className="mb-3 h-8 w-8 text-zinc-500" />
          <p className="text-xs font-bold text-white">لا توجد صور مطابقة للفلتر الحالي</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isBusy = busyId === item.id;
            const isEditing = editingId === item.id;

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
                  <div className="absolute right-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur-md ${
                        item.isPublic
                          ? 'bg-white text-black'
                          : 'border border-white/20 bg-black/80 text-zinc-200'
                      }`}
                    >
                      {item.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      <span>{item.isPublic ? 'منشور' : 'خاص'}</span>
                    </span>
                    {item.featured && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-black">
                        <Award className="h-3 w-3" />
                        <span>مميز</span>
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                      <span className="truncate font-semibold text-zinc-200">
                        {item.authorName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                        <Star className="h-3 w-3 text-zinc-400" />
                        {item.avgRating > 0 ? item.avgRating.toFixed(1) : '0.0'} ({item.starsCount})
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingPrompt}
                          onChange={(e) => setEditingPrompt(e.target.value)}
                          rows={3}
                          className="w-full rounded-xl border border-white/25 bg-black p-2 text-xs text-white focus:border-white focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || !editingPrompt.trim()}
                            onClick={() => void handlePatch(item, { prompt: editingPrompt.trim() })}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white py-1.5 text-[11px] font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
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
                            className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 hover:border-white hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="line-clamp-3 text-xs leading-relaxed text-zinc-200">
                        {item.prompt}
                      </p>
                    )}

                    <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500">
                      <span>{item.userKey.slice(0, 14)}</span>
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
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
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
                      <span>{item.isPublic ? 'إلغاء النشر' : 'نشر'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(item, { featured: !item.featured })}
                      title={item.featured ? 'إزالة التمييز' : 'تمييز في المعرض'}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        item.featured
                          ? 'border-white bg-white text-black'
                          : 'border-white/15 bg-black text-zinc-300 hover:border-white hover:text-white'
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
                      className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-300 transition hover:border-white hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item)}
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
      )}
    </div>
  );
};

export default AdminModerationTab;
