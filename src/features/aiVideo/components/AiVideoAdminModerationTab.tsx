import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Globe,
  Lock,
  Play,
  RefreshCw,
  Search,
  Shield,
  Star,
  Trash2,
  User,
  UserX,
  X,
} from 'lucide-react';
import {
  deleteVaultVideoItem,
  fetchAdminAllVideos,
  updateVaultVideoItem,
} from '../services/aiVideoExploreClient';
import type { VaultVideoRecord } from '../types/aiVideo.types';

export interface AiVideoAdminModerationTabProps {
  adminEmail: string;
  refreshSignal?: number;
}

type ModerationFilter = 'all' | 'public' | 'private' | 'guests';

export const AiVideoAdminModerationTab: React.FC<AiVideoAdminModerationTabProps> = ({
  adminEmail,
  refreshSignal = 0,
}) => {
  const [items, setItems] = useState<VaultVideoRecord[]>([]);
  const [filter, setFilter] = useState<ModerationFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftPrompt, setDraftPrompt] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<VaultVideoRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchAdminAllVideos(adminEmail);
      setItems(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل لوحة إشراف الفيديوهات.',
      );
    } finally {
      setLoading(false);
    }
  }, [adminEmail]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshSignal]);

  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const counts = useMemo(() => {
    let pub = 0;
    let priv = 0;
    let guests = 0;
    for (const item of items) {
      if (item.isPublic) pub += 1;
      else priv += 1;
      if (item.isGuest) guests += 1;
    }
    return { all: items.length, public: pub, private: priv, guests };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'public' && !item.isPublic) return false;
      if (filter === 'private' && item.isPublic) return false;
      if (filter === 'guests' && !item.isGuest) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.modelTitleAr.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [filter, items, searchQuery]);

  const handleTogglePublic = async (item: VaultVideoRecord) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const updated = await updateVaultVideoItem({
        id: item.id,
        adminEmail,
        isPublic: !item.isPublic,
      });
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير حالة النشر.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeatured = async (item: VaultVideoRecord) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const updated = await updateVaultVideoItem({
        id: item.id,
        adminEmail,
        featured: !item.featured,
      });
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير حالة التمييز.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePrompt = async (item: VaultVideoRecord) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const updated = await updateVaultVideoItem({
        id: item.id,
        adminEmail,
        prompt: draftPrompt.trim(),
      });
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      setEditingId(null);
      setDraftPrompt('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ تعديل الوصف.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: VaultVideoRecord) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const ok = await deleteVaultVideoItem({
        id: item.id,
        adminEmail,
      });
      if (ok) {
        setItems((prev) => prev.filter((row) => row.id !== item.id));
        setConfirmDeleteId(null);
        if (lightboxItem?.id === item.id) setLightboxItem(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف الفيديو.');
    } finally {
      setBusyId(null);
    }
  };

  const filterButtons: readonly { id: ModerationFilter; label: string; count: number }[] = [
    { id: 'all', label: 'الكل', count: counts.all },
    { id: 'public', label: 'عام', count: counts.public },
    { id: 'private', label: 'خاص', count: counts.private },
    { id: 'guests', label: 'زوار', count: counts.guests },
  ];

  const lightboxModal =
    lightboxItem && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="معاينة الفيديو في لوحة الإشراف"
            dir="rtl"
            onClick={() => setLightboxItem(null)}
            className="fixed inset-0 z-[9600] bg-black/85 backdrop-blur-md flex items-center justify-center px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(12px,env(safe-area-inset-bottom,0px))] sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="nl-studio-glass-panel w-full max-w-4xl max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-[#0b1020]/95 p-4 sm:p-5 space-y-4 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="text-sm font-extrabold truncate">
                    {lightboxItem.authorName}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white/10 text-indigo-100">
                    {lightboxItem.modelTitleAr}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="إغلاق المعاينة"
                  className="nl-studio-glass-btn inline-flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-xl text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                <video
                  key={lightboxItem.videoUrl}
                  src={lightboxItem.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[50dvh] sm:max-h-[56dvh] object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-white/80 max-w-2xl leading-relaxed">
                  {lightboxItem.prompt || 'بدون وصف'}
                </p>
                <a
                  href={lightboxItem.videoUrl}
                  download={`nl-admin-video-${lightboxItem.id}.mp4`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل MP4</span>
                </a>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <section className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200 ml-1">
            <Shield className="w-4 h-4 text-amber-300" />
            <span>إدارة معرض الفيديو</span>
          </div>

          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                filter === btn.id
                  ? 'nl-studio-glass-btn-primary text-white shadow-md'
                  : 'nl-studio-glass-btn text-white/75 hover:text-white'
              }`}
            >
              <span>{btn.label}</span>
              <span className="text-[10px] opacity-80">({btn.count})</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial sm:min-w-[270px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-white/50 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في كل الفيديوهات..."
              aria-label="البحث في إدارة المعرض"
              className="w-full h-11 sm:h-9 pr-9 pl-3 rounded-xl bg-black/40 border border-white/12 text-base sm:text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-indigo-400/50"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            aria-label="تحديث القائمة"
            className="nl-studio-glass-btn inline-flex items-center justify-center w-9 h-9 rounded-xl text-white cursor-pointer shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
        >
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-white/10 bg-white/[0.04] overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-white/[0.06]" />
              <div className="p-3.5 space-y-2">
                <div className="h-3.5 w-1/2 rounded bg-white/10" />
                <div className="h-3 w-full rounded bg-white/[0.07]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-black/35 p-10 text-center space-y-2">
          <Film className="w-8 h-8 text-indigo-300/70 mx-auto" />
          <div className="text-sm font-bold text-white">
            لا توجد فيديوهات ضمن هذا التصنيف حالياً
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isBusy = busyId === item.id;
            const isEditing = editingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <article
                key={item.id}
                className="nl-studio-glass-surface rounded-2xl border border-white/12 bg-black/45 overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  aria-label={`معاينة فيديو ${item.authorName}`}
                  className="group relative aspect-video w-full bg-black overflow-hidden cursor-pointer block"
                >
                  <video
                    src={item.videoUrl}
                    preload="metadata"
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="w-10 h-10 rounded-full bg-black/60 border border-white/25 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Play className="w-4 h-4 fill-current translate-x-[-1px]" />
                    </span>
                  </div>

                  <div className="pointer-events-none absolute top-2 right-2 left-2 flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        item.isPublic
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-100'
                          : 'bg-slate-600/40 border-white/20 text-white/85'
                      }`}
                    >
                      {item.isPublic ? (
                        <Globe className="w-3 h-3" />
                      ) : (
                        <Lock className="w-3 h-3" />
                      )}
                      <span>{item.isPublic ? 'عام' : 'خاص'}</span>
                    </span>

                    {item.featured && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/25 border border-amber-300/40 text-[10px] font-bold text-amber-100">
                        <Award className="w-3 h-3" />
                        <span>مميز</span>
                      </span>
                    )}
                  </div>
                </button>

                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-white truncate max-w-[165px]">
                        {item.isGuest ? (
                          <UserX className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <User className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                        )}
                        <span className="truncate">{item.authorName}</span>
                      </span>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          item.isGuest
                            ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                            : 'bg-sky-500/15 border-sky-400/30 text-sky-200'
                        }`}
                      >
                        {item.isGuest ? 'زائر' : 'مسجل'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] text-white/65">
                      <span className="truncate">
                        {item.modelTitleAr} · {item.durationSec}s · {item.aspectRatio}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-200 shrink-0">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>
                          {item.avgRating > 0 ? item.avgRating.toFixed(1) : '0.0'} (
                          {item.starsCount})
                        </span>
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={draftPrompt}
                          onChange={(e) => setDraftPrompt(e.target.value)}
                          rows={3}
                          aria-label="تعديل وصف الفيديو"
                          className="w-full rounded-xl bg-black/50 border border-indigo-400/40 p-2 text-xs text-white focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSavePrompt(item)}
                            className="nl-studio-glass-btn-primary inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                            <span>حفظ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setDraftPrompt('');
                            }}
                            className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white/80 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>إلغاء</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-white/75 line-clamp-2 leading-relaxed">
                        {item.prompt || 'بدون وصف'}
                      </p>
                    )}
                  </div>

                  {/* Moderation Actions */}
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePublic(item)}
                        className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        {item.isPublic ? (
                          <EyeOff className="w-3 h-3 text-slate-300" />
                        ) : (
                          <Eye className="w-3 h-3 text-emerald-300" />
                        )}
                        <span>{item.isPublic ? 'إخفاء' : 'نشر'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleFeatured(item)}
                        className={`nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                          item.featured ? 'text-amber-300 border-amber-400/40' : 'text-white/80'
                        }`}
                      >
                        <Award className="w-3 h-3" />
                        <span>{item.featured ? 'إلغاء التمييز' : 'تمييز'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingId(item.id);
                          setDraftPrompt(item.prompt || '');
                        }}
                        className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-indigo-200 cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>تعديل</span>
                      </button>

                      {!isConfirmingDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-rose-300 hover:text-rose-200 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>

                    {isConfirmingDelete && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 px-2.5 py-1.5">
                        <span className="text-[11px] font-bold text-rose-100">
                          حذف الفيديو نهائياً؟
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item)}
                            className="h-6 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                          >
                            تأكيد
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {lightboxModal}
    </section>
  );
};
