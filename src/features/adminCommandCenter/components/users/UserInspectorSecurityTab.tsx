/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Security, Ban & Restrictions Tab inside the 360-Degree User Inspector Drawer.
 * Enforces owner-admin self-protection, clears stale `ban_reason`/`banned_until`
 * on unban, manages all 6 feature restrictions, and provides 2-step permanent deletion.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { isAdmin } from '../../../../config/admin';
import {
  deleteAdminUserPermanent,
  setAdminUserRestrictions,
} from '../../services/adminCommandService';
import type {
  FullAdminUser,
  UserRestrictedFeatures,
} from '../../types/adminCommandCenter.types';
import { RESTRICTION_FIELDS } from './restrictionFields';

export interface UserInspectorSecurityTabProps {
  user: FullAdminUser;
  currentAdminUserId: string | null;
  onRefresh: () => void | Promise<void>;
  onUserDeleted: () => void;
  onFeedback: (notice: string | null, error: string | null) => void;
  onDirtyChange: (dirty: boolean) => void;
}

interface SecurityBaseline {
  isBanned: boolean;
  banReason: string;
  bannedUntil: string;
  restrictedFeatures: UserRestrictedFeatures;
}

function buildBaseline(user: FullAdminUser): SecurityBaseline {
  return {
    isBanned: Boolean(user.is_banned),
    banReason: user.ban_reason ?? '',
    bannedUntil: user.banned_until ? user.banned_until.slice(0, 16) : '',
    restrictedFeatures: { ...(user.restricted_features || {}) },
  };
}

interface DangerDeleteSectionProps {
  user: FullAdminUser;
  isProtectedAdmin: boolean;
  onDeleted: () => void;
  onFeedback: (notice: string | null, error: string | null) => void;
}

const DangerDeleteSection: React.FC<DangerDeleteSectionProps> = ({
  user,
  isProtectedAdmin,
  onDeleted,
  onFeedback,
}) => {
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDeleteStep(0);
    setConfirmEmail('');
  }, [user.id]);

  const handlePermanentDelete = async () => {
    if (isProtectedAdmin) {
      onFeedback(null, 'لا يمكن حذف حساب المشرف الرئيسي.');
      return;
    }
    if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
      onFeedback(null, 'يرجى كتابة البريد الإلكتروني للمستخدم بشكل مطابق تماماً للتأكيد.');
      return;
    }
    setDeleting(true);
    onFeedback(null, null);
    try {
      await deleteAdminUserPermanent(user.id);
      onDeleted();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر الحذف النهائي للمستخدم.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 space-y-3">
      <div className="flex items-center gap-2 text-rose-200">
        <AlertTriangle className="h-4 w-4" />
        <h4 className="text-xs font-extrabold m-0">منطقة الخطر — حذف الحساب نهائياً</h4>
      </div>
      <p className="text-[11px] text-rose-200/80 m-0">
        سيتم مسح الحساب وسجل المصادقة بالكامل من Supabase بشكل لا يمكن التراجع عنه.
      </p>

      {deleteStep === 0 && (
        <button
          type="button"
          disabled={isProtectedAdmin}
          onClick={() => setDeleteStep(1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-600/25 px-3.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-600/45 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>بدء إجراءات الحذف النهائي</span>
        </button>
      )}

      {deleteStep === 1 && (
        <div className="space-y-2.5 rounded-xl border border-rose-400/35 bg-black/45 p-3">
          <p className="text-xs font-bold text-rose-100 m-0">
            الخطوة 1 من 2: هل أنت متأكد من رغبتك في حذف حساب {user.email} نهائياً؟
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDeleteStep(2)}
              className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              متابعة إلى التأكيد النهائي
            </button>
            <button
              type="button"
              onClick={() => setDeleteStep(0)}
              className="rounded-xl bg-white/10 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/20 cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {deleteStep === 2 && (
        <div className="space-y-2.5 rounded-xl border border-rose-400/50 bg-black/60 p-3">
          <p className="text-xs font-bold text-rose-100 m-0">
            الخطوة 2 من 2: اكتب البريد الإلكتروني{' '}
            <span className="font-mono">{user.email}</span> لتأكيد الحذف:
          </p>
          <input
            type="email"
            dir="ltr"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            placeholder={user.email}
            className="h-9 w-full rounded-xl border border-rose-400/40 bg-black/60 px-3 font-mono text-xs text-white focus:border-rose-400 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={deleting || isProtectedAdmin}
              onClick={() => void handlePermanentDelete()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>تأكيد الحذف النهائي</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteStep(0);
                setConfirmEmail('');
              }}
              className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-white/20 cursor-pointer"
            >
              تراجع
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export const UserInspectorSecurityTab: React.FC<UserInspectorSecurityTabProps> = ({
  user,
  currentAdminUserId,
  onRefresh,
  onUserDeleted,
  onFeedback,
  onDirtyChange,
}) => {
  const isProtectedAdmin =
    (Boolean(currentAdminUserId) && user.id === currentAdminUserId) || isAdmin(user.email);

  const [baseline, setBaseline] = useState<SecurityBaseline>(() => buildBaseline(user));
  const [isBanned, setIsBanned] = useState(baseline.isBanned);
  const [banReason, setBanReason] = useState(baseline.banReason);
  const [bannedUntil, setBannedUntil] = useState(baseline.bannedUntil);
  const [restrictedFeatures, setRestrictedFeatures] = useState<UserRestrictedFeatures>(
    baseline.restrictedFeatures,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const next = buildBaseline(user);
    setBaseline(next);
    setIsBanned(next.isBanned);
    setBanReason(next.banReason);
    setBannedUntil(next.bannedUntil);
    setRestrictedFeatures(next.restrictedFeatures);
  }, [user]);

  useEffect(() => {
    const restrictionsChanged = RESTRICTION_FIELDS.some(
      (f) => Boolean(restrictedFeatures[f.key]) !== Boolean(baseline.restrictedFeatures[f.key]),
    );
    const isDirty =
      isBanned !== baseline.isBanned ||
      (isBanned && (banReason !== baseline.banReason || bannedUntil !== baseline.bannedUntil)) ||
      restrictionsChanged;
    onDirtyChange(isDirty);
  }, [banReason, bannedUntil, baseline, isBanned, onDirtyChange, restrictedFeatures]);

  const handleSaveRestrictions = async (override?: {
    nextBanned?: boolean;
    nextFeatures?: UserRestrictedFeatures;
  }) => {
    const targetBanned = override?.nextBanned ?? isBanned;
    if (isProtectedAdmin && targetBanned) {
      onFeedback(null, 'لا يمكن حظر حساب المشرف الرئيسي.');
      return;
    }
    const targetFeatures = override?.nextFeatures ?? restrictedFeatures;
    setSaving(true);
    onFeedback(null, null);
    try {
      const isoUntil =
        targetBanned && bannedUntil ? new Date(bannedUntil).toISOString() : null;
      await setAdminUserRestrictions({
        targetUserId: user.id,
        is_banned: targetBanned,
        ban_reason: targetBanned ? banReason.trim() || null : null,
        banned_until: targetBanned ? isoUntil : null,
        restricted_features: targetFeatures,
      });
      const nextBaseline: SecurityBaseline = {
        isBanned: targetBanned,
        banReason: targetBanned ? banReason : '',
        bannedUntil: targetBanned ? bannedUntil : '',
        restrictedFeatures: { ...targetFeatures },
      };
      setBaseline(nextBaseline);
      setIsBanned(nextBaseline.isBanned);
      setBanReason(nextBaseline.banReason);
      setBannedUntil(nextBaseline.bannedUntil);
      setRestrictedFeatures(nextBaseline.restrictedFeatures);
      onDirtyChange(false);
      onFeedback(
        targetBanned
          ? 'تم تطبيق الحظر والقيود على الحساب بنجاح.'
          : 'تم تحديث الصلاحيات وفك الحظر وتنظيف بيانات الحظر بنجاح.',
        null,
      );
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حفظ قيود الحساب.');
    } finally {
      setSaving(false);
    }
  };

  const hasAnyRestriction = Object.values(restrictedFeatures).some(Boolean);

  return (
    <div className="space-y-4">
      {isProtectedAdmin && (
        <div className="flex items-center gap-2 rounded-2xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-xs font-bold text-sky-100">
          <ShieldAlert className="h-4 w-4 shrink-0 text-sky-300" />
          <span>حساب محمي (المشرف الرئيسي): تم تعطيل الحظر والحذف النهائي لمنع القفل الذاتي.</span>
        </div>
      )}

      <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-4 border-amber-400/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-rose-300" />
            <h4 className="text-xs font-extrabold text-white m-0">الحظر وتقييد الميزات</h4>
          </div>
          <label
            className={`inline-flex items-center gap-2 text-xs font-bold text-rose-200 ${
              isProtectedAdmin ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={isBanned}
              disabled={isProtectedAdmin}
              onChange={(e) => setIsBanned(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            <span>حظر الحساب بالكامل</span>
          </label>
        </div>

        {isBanned && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-rose-400/35 bg-rose-500/10 p-3">
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-[11px] font-bold text-rose-200">
                سبب الحظر (يظهر للمستخدم عند محاولة الدخول)
              </span>
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="مثال: مخالفة شروط الاستخدام أو إساءة استخدام الاستوديوهات"
                className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-[11px] font-bold text-rose-200">
                تاريخ انتهاء الحظر (اتركه فارغاً للحظر الدائم)
              </span>
              <input
                type="datetime-local"
                value={bannedUntil}
                onChange={(e) => setBannedUntil(e.target.value)}
                className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
              />
            </label>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-zinc-300">
              تقييد ميزات محددة بدون حظر كامل
            </span>
            {hasAnyRestriction && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRestrictions({ nextFeatures: {} })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-zinc-200 hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                <span>إزالة جميع القيود</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {RESTRICTION_FIELDS.map((field) => {
              const active = Boolean(restrictedFeatures[field.key]);
              return (
                <label
                  key={field.key}
                  className={`flex items-start gap-2 rounded-xl border p-2.5 cursor-pointer transition ${
                    active
                      ? 'border-amber-400/50 bg-amber-500/15'
                      : 'border-white/10 bg-black/30 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) =>
                      setRestrictedFeatures((prev) => ({
                        ...prev,
                        [field.key]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 accent-amber-400"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white">{field.labelAr}</div>
                    <div className="text-[10px] text-zinc-400">{field.descAr}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving || (isProtectedAdmin && isBanned)}
            onClick={() => void handleSaveRestrictions()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-100 hover:bg-amber-500/35 disabled:opacity-50 cursor-pointer transition"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>تطبيق الحظر والقيود</span>
          </button>

          {user.is_banned && !isProtectedAdmin && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveRestrictions({ nextBanned: false })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-50 cursor-pointer transition"
            >
              <span>فك الحظر الآن</span>
            </button>
          )}
        </div>
      </section>

      <DangerDeleteSection
        user={user}
        isProtectedAdmin={isProtectedAdmin}
        onDeleted={() => {
          onDirtyChange(false);
          onUserDeleted();
          void onRefresh();
        }}
        onFeedback={onFeedback}
      />
    </div>
  );
};
