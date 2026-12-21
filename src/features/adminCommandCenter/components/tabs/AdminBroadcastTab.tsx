/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Broadcast & Announcements Tab:
 * Create, edit, toggle, target (global or specific user), and delete announcements
 * with a live Liquid Glass banner preview.
 */

import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Info,
  Loader2,
  Megaphone,
  Plus,
  Power,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  sanitizeSafeHref,
  type AnnouncementSeverity,
  type FullAdminUser,
  type SiteAnnouncement,
  type SiteAnnouncementDraft,
} from '../../types/adminCommandCenter.types';

export interface AdminBroadcastTabProps {
  announcements: SiteAnnouncement[];
  users: FullAdminUser[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSave: (draft: SiteAnnouncementDraft) => Promise<boolean>;
  onToggleActive: (id: string, nextActive: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_DRAFT: SiteAnnouncementDraft = {
  title_ar: '',
  body_ar: '',
  severity: 'info',
  cta_label_ar: '',
  cta_url: '',
  target_user_id: '',
  is_active: true,
  dismissible: true,
};

const SEVERITY_META: Record<
  AnnouncementSeverity,
  {
    labelAr: string;
    boxClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  info: {
    labelAr: 'معلومة',
    boxClass: 'border-sky-400/40 bg-sky-950/70 text-sky-50',
    Icon: Info,
  },
  success: {
    labelAr: 'نجاح / ميزة جديدة',
    boxClass: 'border-emerald-400/40 bg-emerald-950/70 text-emerald-50',
    Icon: CheckCircle2,
  },
  warning: {
    labelAr: 'تنبيه',
    boxClass: 'border-amber-400/45 bg-amber-950/75 text-amber-50',
    Icon: AlertTriangle,
  },
  urgent: {
    labelAr: 'عاجل',
    boxClass: 'border-rose-400/50 bg-rose-950/80 text-rose-50',
    Icon: AlertOctagon,
  },
};

export const AdminBroadcastTab: React.FC<AdminBroadcastTabProps> = ({
  announcements,
  users,
  loading,
  error,
  onRefresh,
  onSave,
  onToggleActive,
  onDelete,
}) => {
  const [draft, setDraft] = useState<SiteAnnouncementDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const previewMeta = SEVERITY_META[draft.severity] ?? SEVERITY_META.info;
  const PreviewIcon = previewMeta.Icon;
  const safePreviewHref = sanitizeSafeHref(draft.cta_url);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title_ar.trim() && !draft.body_ar.trim()) {
      setFormError('يرجى إدخال عنوان أو نص للإعلان قبل الحفظ.');
      return;
    }
    if (draft.cta_url?.trim() && !sanitizeSafeHref(draft.cta_url)) {
      setFormError('الرابط يجب أن يبدأ بـ https:// أو http:// أو مسار داخلي /');
      return;
    }
    setSaving(true);
    setFormError(null);
    setNotice(null);
    try {
      const ok = await onSave(draft);
      if (ok) {
        setDraft(EMPTY_DRAFT);
        setNotice('تم حفظ وبث الإعلان بنجاح.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: SiteAnnouncement) => {
    setDraft({
      id: item.id,
      title_ar: item.title_ar,
      body_ar: item.body_ar,
      severity: item.severity,
      cta_label_ar: item.cta_label_ar ?? '',
      cta_url: item.cta_url ?? '',
      target_user_id: item.target_user_id ?? '',
      is_active: item.is_active,
      dismissible: item.dismissible,
      starts_at: item.starts_at,
      ends_at: item.ends_at,
    });
    setNotice(null);
    setFormError(null);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-5 w-5 text-purple-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              مركز الإعلانات والتنبيهات المباشرة
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              إنشاء شريط تنبيه زجاجي يظهر لجميع زوار المنصة أو لمستخدم محدد فورياً.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {(error || formError) && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 m-0">
          {formError || error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-100 m-0">
          {notice}
        </p>
      )}

      {/* Composer + Live Preview */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="nl-studio-glass-panel rounded-3xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-white m-0 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-sky-300" />
            <span>{draft.id ? 'تعديل الإعلان المحدد' : 'إنشاء إعلان جديد'}</span>
          </h3>
          {draft.id && (
            <button
              type="button"
              onClick={() => setDraft(EMPTY_DRAFT)}
              className="text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
            >
              إلغاء التعديل
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">عنوان الإعلان</span>
            <input
              type="text"
              value={draft.title_ar}
              onChange={(e) => setDraft((d) => ({ ...d, title_ar: e.target.value }))}
              maxLength={140}
              placeholder="مثال: إطلاق استوديو الفيديو السينمائي الجديد"
              className="h-11 lg:h-9 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">درجة الأهمية</span>
            <select
              value={draft.severity}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  severity: e.target.value as AnnouncementSeverity,
                }))
              }
              className="h-11 lg:h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-base lg:text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              {(Object.keys(SEVERITY_META) as AnnouncementSeverity[]).map((sev) => (
                <option key={sev} value={sev}>
                  {SEVERITY_META[sev].labelAr}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">نص الإعلان</span>
          <textarea
            rows={2}
            value={draft.body_ar}
            onChange={(e) => setDraft((d) => ({ ...d, body_ar: e.target.value }))}
            maxLength={600}
            placeholder="اكتب الرسالة التي ستظهر في أعلى المنصة..."
            className="w-full rounded-xl border border-white/15 bg-black/50 p-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">نص زر الإجراء (اختياري)</span>
            <input
              type="text"
              value={draft.cta_label_ar ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, cta_label_ar: e.target.value }))}
              placeholder="مثال: جرّبه الآن"
              className="h-9 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">رابط الزر (اختياري)</span>
            <input
              type="text"
              dir="ltr"
              value={draft.cta_url ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, cta_url: e.target.value }))}
              placeholder="/ai-video أو https://..."
              className="h-9 w-full rounded-xl border border-white/15 bg-black/50 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">الجمهور المستهدف</span>
            <select
              value={draft.target_user_id ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, target_user_id: e.target.value }))}
              className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="">الجميع (بث عام للمنصة)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  مستخدم محدد: {u.display_name || u.email}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-200">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.is_active}
              onChange={(e) => setDraft((d) => ({ ...d, is_active: e.target.checked }))}
              className="accent-sky-400"
            />
            <span>تفعيل البث فوراً</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.dismissible}
              onChange={(e) => setDraft((d) => ({ ...d, dismissible: e.target.checked }))}
              className="accent-sky-400"
            />
            <span>السماح للمستخدم بإغلاق الشريط</span>
          </label>
        </div>

        {/* Live Preview */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-zinc-400 block">
            معاينة مباشرة لشريط البث
          </span>
          <div className={`rounded-2xl border px-4 py-3 ${previewMeta.boxClass}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <PreviewIcon className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold m-0 truncate">
                    {draft.title_ar || 'عنوان الإعلان سيظهر هنا'}
                  </p>
                  <p className="text-[11px] opacity-90 m-0">
                    {draft.body_ar || 'نص الإعلان والتفاصيل ستظهر بشكل زجاجي واضح للمستخدمين.'}
                  </p>
                </div>
              </div>
              {safePreviewHref && (
                <span className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-bold shrink-0">
                  <span>{draft.cta_label_ar || 'عرض التفاصيل'}</span>
                  <ExternalLink className="h-3 w-3" />
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>{draft.id ? 'تحديث الإعلان' : 'حفظ ونشر الإعلان'}</span>
        </button>
      </form>

      {/* Saved Announcements List */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-white m-0">
          سجل الإعلانات ({announcements.length})
        </h3>

        {announcements.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400 m-0">
            لا توجد إعلانات منشورة حالياً.
          </p>
        ) : (
          <div className="space-y-2.5">
            {announcements.map((item) => {
              const meta = SEVERITY_META[item.severity] ?? SEVERITY_META.info;
              const ItemIcon = meta.Icon;
              const busy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="nl-studio-glass-surface rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <ItemIcon className="h-4 w-4 mt-0.5 text-sky-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-white">
                          {item.title_ar || 'بدون عنوان'}
                        </span>
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                            item.is_active
                              ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
                              : 'border-zinc-500/40 bg-zinc-500/20 text-zinc-300'
                          }`}
                        >
                          {item.is_active ? 'نشط' : 'متوقف'}
                        </span>
                        <span className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300">
                          {item.target_user_id ? 'مستخدم محدد' : 'عام للمنصة'}
                        </span>
                      </div>
                      {item.body_ar && (
                        <p className="text-[11px] text-zinc-300 m-0 mt-1">{item.body_ar}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setBusyId(item.id);
                        void onToggleActive(item.id, !item.is_active).finally(() =>
                          setBusyId(null),
                        );
                      }}
                      className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{item.is_active ? 'إيقاف' : 'تفعيل'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-sky-300" />
                      <span>تعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setBusyId(item.id);
                        void onDelete(item.id).finally(() => setBusyId(null));
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
