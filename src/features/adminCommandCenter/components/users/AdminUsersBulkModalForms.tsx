/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Action-specific form fields rendered inside `AdminUsersBulkModal`.
 */

import React from 'react';
import {
  BADGE_DEFS,
  BADGE_OPTIONS,
  ROLE_DEFS,
  ROLE_OPTIONS,
} from '../../../account/roleBadge';
import type {
  AnnouncementSeverity,
  UserRestrictedFeatures,
} from '../../types/adminCommandCenter.types';
import type { BulkActionKind } from './adminBulkActionsRunner';
import { RESTRICTION_FIELDS } from './restrictionFields';

export interface BulkFormDraft {
  banReason: string;
  bannedUntil: string;
  restrictionMode: 'add' | 'remove' | 'replace';
  restrictionFeatures: UserRestrictedFeatures;
  roleMode: 'unchanged' | 'set' | 'clear';
  role: string;
  badgeMode: 'unchanged' | 'add' | 'remove' | 'replace';
  badges: string[];
  noteMode: 'unchanged' | 'set' | 'clear';
  adminNote: string;
  titleAr: string;
  bodyAr: string;
  severity: AnnouncementSeverity;
  dismissible: boolean;
}

export const INITIAL_BULK_DRAFT: BulkFormDraft = {
  banReason: '',
  bannedUntil: '',
  restrictionMode: 'add',
  restrictionFeatures: {},
  roleMode: 'unchanged',
  role: '',
  badgeMode: 'unchanged',
  badges: [],
  noteMode: 'unchanged',
  adminNote: '',
  titleAr: '',
  bodyAr: '',
  severity: 'info',
  dismissible: true,
};

export interface AdminUsersBulkModalFormsProps {
  kind: BulkActionKind;
  draft: BulkFormDraft;
  disabled: boolean;
  onChange: (patch: Partial<BulkFormDraft>) => void;
}

const ProfilePatchFormFields: React.FC<{
  draft: BulkFormDraft;
  disabled: boolean;
  onChange: (patch: Partial<BulkFormDraft>) => void;
}> = ({ draft, disabled, onChange }) => {
  const toggleBadge = (b: string) => {
    const next = draft.badges.includes(b)
      ? draft.badges.filter((item) => item !== b)
      : [...draft.badges, b];
    onChange({ badges: next });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">إجراء الرتبة</span>
          <select
            disabled={disabled}
            value={draft.roleMode}
            onChange={(e) => onChange({ roleMode: e.target.value as BulkFormDraft['roleMode'] })}
            className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white"
          >
            <option value="unchanged">بدون تغيير</option>
            <option value="set">تعيين رتبة</option>
            <option value="clear">مسح الرتبة</option>
          </select>
        </label>
        {draft.roleMode === 'set' && (
          <label className="space-y-1 block">
            <span className="text-[11px] font-bold text-zinc-300">الرتبة الجديدة</span>
            <select
              disabled={disabled}
              value={draft.role}
              onChange={(e) => onChange({ role: e.target.value })}
              className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white"
            >
              <option value="">— اختر رتبة —</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {ROLE_DEFS[r].label} ({r})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="space-y-2">
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">إجراء الشارات</span>
          <select
            disabled={disabled}
            value={draft.badgeMode}
            onChange={(e) => onChange({ badgeMode: e.target.value as BulkFormDraft['badgeMode'] })}
            className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white"
          >
            <option value="unchanged">بدون تغيير</option>
            <option value="add">إضافة شارات</option>
            <option value="remove">إزالة شارات</option>
            <option value="replace">استبدال الشارات بالكامل</option>
          </select>
        </label>
        {draft.badgeMode !== 'unchanged' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-32 overflow-y-auto p-2 rounded-xl border border-white/10 bg-black/35">
            {BADGE_OPTIONS.map((b) => (
              <label
                key={b}
                className="flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={draft.badges.includes(b)}
                  onChange={() => toggleBadge(b)}
                  className="accent-sky-400"
                />
                <span className="truncate">{BADGE_DEFS[b].label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">الملاحظة الإدارية</span>
          <select
            disabled={disabled}
            value={draft.noteMode}
            onChange={(e) => onChange({ noteMode: e.target.value as BulkFormDraft['noteMode'] })}
            className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white"
          >
            <option value="unchanged">بدون تغيير</option>
            <option value="set">تعيين ملاحظة جديدة</option>
            <option value="clear">مسح الملاحظة</option>
          </select>
        </label>
        {draft.noteMode === 'set' && (
          <textarea
            rows={2}
            disabled={disabled}
            value={draft.adminNote}
            onChange={(e) => onChange({ adminNote: e.target.value })}
            placeholder="اكتب الرسالة الإدارية الموحدة..."
            className="w-full rounded-xl border border-white/15 bg-black/45 p-2.5 text-xs text-white"
          />
        )}
      </div>
    </div>
  );
};

export const AdminUsersBulkModalForms: React.FC<AdminUsersBulkModalFormsProps> = ({
  kind,
  draft,
  disabled,
  onChange,
}) => {
  if (kind === 'ban') {
    return (
      <div className="space-y-3">
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-rose-200">سبب الحظر الجماعي</span>
          <input
            type="text"
            disabled={disabled}
            value={draft.banReason}
            onChange={(e) => onChange({ banReason: e.target.value })}
            placeholder="مثال: مخالفة شروط الاستخدام"
            className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-rose-200">
            تاريخ انتهاء الحظر (اختياري — اتركه فارغاً للحظر الدائم)
          </span>
          <input
            type="datetime-local"
            disabled={disabled}
            value={draft.bannedUntil}
            onChange={(e) => onChange({ bannedUntil: e.target.value })}
            className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
          />
        </label>
      </div>
    );
  }

  if (kind === 'unban') {
    return (
      <p className="text-xs text-emerald-200 m-0">
        سيتم فك الحظر عن جميع الحسابات المحددة ومسح سبب وتاريخ الحظر مع الإبقاء على القيود الجزئية كما هي.
      </p>
    );
  }

  if (kind === 'clearThemeSong') {
    return (
      <p className="text-xs text-zinc-300 m-0">
        سيتم مسح أغنية البروفايل للحسابات التي تملك أغنية معيّنة، وتخطي الحسابات الأخرى تلقائياً.
      </p>
    );
  }

  if (kind === 'restrictions') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['add', 'إضافة قيود'],
              ['remove', 'إزالة قيود'],
              ['replace', 'استبدال بالكامل'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ restrictionMode: mode })}
              className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                draft.restrictionMode === mode
                  ? 'border-amber-400/55 bg-amber-500/25 text-white'
                  : 'border-white/12 bg-white/[0.04] text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {RESTRICTION_FIELDS.map((field) => {
            const active = Boolean(draft.restrictionFeatures[field.key]);
            return (
              <label
                key={field.key}
                className={`flex items-start gap-2 rounded-xl border p-2.5 cursor-pointer ${
                  active ? 'border-amber-400/50 bg-amber-500/15' : 'border-white/10 bg-black/30'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={active}
                  onChange={(e) =>
                    onChange({
                      restrictionFeatures: {
                        ...draft.restrictionFeatures,
                        [field.key]: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 accent-amber-400"
                />
                <span className="text-[11px] font-bold text-white">{field.labelAr}</span>
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  if (kind === 'profilePatch') {
    return <ProfilePatchFormFields draft={draft} disabled={disabled} onChange={onChange} />;
  }

  return (
    <div className="space-y-3">
      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-zinc-300">عنوان الإعلان الموجه</span>
        <input
          type="text"
          disabled={disabled}
          value={draft.titleAr}
          onChange={(e) => onChange({ titleAr: e.target.value })}
          placeholder="مثال: تنبيه مهم لحسابك"
          className="h-9 w-full rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white"
        />
      </label>
      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-zinc-300">نص الإعلان</span>
        <textarea
          rows={3}
          disabled={disabled}
          value={draft.bodyAr}
          onChange={(e) => onChange({ bodyAr: e.target.value })}
          placeholder="اكتب محتوى الإعلان الذي سيظهر لكل مستخدم محدد..."
          className="w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-xs text-white"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          disabled={disabled}
          value={draft.severity}
          onChange={(e) => onChange({ severity: e.target.value as AnnouncementSeverity })}
          className="h-9 rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white"
        >
          <option value="info">معلومة (Info)</option>
          <option value="success">نجاح (Success)</option>
          <option value="warning">تحذير (Warning)</option>
          <option value="urgent">عاجل (Urgent)</option>
        </select>

        <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
          <input
            type="checkbox"
            disabled={disabled}
            checked={draft.dismissible}
            onChange={(e) => onChange({ dismissible: e.target.checked })}
            className="accent-sky-400"
          />
          <span>قابل للإغلاق من المستخدم</span>
        </label>
      </div>
    </div>
  );
};
