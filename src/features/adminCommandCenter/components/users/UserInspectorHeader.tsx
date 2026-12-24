/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent Header for the 360-Degree User Inspector Drawer:
 * compact cover backdrop, avatar frame, copyable email & UUID, status pills,
 * timestamps, quick actions, and 5-tab switcher.
 */

import React, { useState } from 'react';
import {
  Archive,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Library,
  Loader2,
  RefreshCw,
  Shield,
  UserCog,
  UserRound,
  VolumeX,
  X,
} from 'lucide-react';
import type { AdminUserDetail } from '../../../admin/useAdminUser';
import { AvatarFrame } from '../../../account/components/AvatarFrame';
import { RoleBadgeChips } from '../../../account/roleBadge';
import { ProfileCoverMedia } from '../../../account/components/ProfileCoverMedia';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';

export type InspectorTabId = 'overview' | 'identity' | 'library' | 'archive' | 'security';

const INSPECTOR_TABS: readonly {
  id: InspectorTabId;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', labelAr: 'نظرة عامة', icon: UserRound },
  { id: 'identity', labelAr: 'الهوية والوسائط', icon: UserCog },
  { id: 'library', labelAr: 'المكتبة والنشاط', icon: Library },
  { id: 'archive', labelAr: 'أرشيف HF', icon: Archive },
  { id: 'security', labelAr: 'الأمان والقيود', icon: Shield },
];

export interface UserInspectorHeaderProps {
  user: FullAdminUser;
  detail: AdminUserDetail | null;
  detailLoading: boolean;
  activeTab: InspectorTabId;
  isProtectedAdmin: boolean;
  quickBusy: 'ban' | 'song' | null;
  onSelectTab: (tab: InspectorTabId) => void;
  onQuickBanToggle: () => void;
  onQuickClearSong: () => void;
  onReload: () => void;
  onRequestClose: () => void;
}

export const UserInspectorHeader: React.FC<UserInspectorHeaderProps> = ({
  user,
  detail,
  detailLoading,
  activeTab,
  isProtectedAdmin,
  quickBusy,
  onSelectTab,
  onQuickBanToggle,
  onQuickClearSong,
  onReload,
  onRequestClose,
}) => {
  const [copiedKey, setCopiedKey] = useState<'email' | 'id' | null>(null);

  const handleCopy = (key: 'email' | 'id', value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const activeRestrictionsCount = Object.values(user.restricted_features || {}).filter(
    Boolean,
  ).length;
  const noteUpdatedAt = user.admin_note_updated_at || detail?.profile.admin_note_updated_at || null;

  return (
    <header className="relative border-b border-white/10">
      {user.cover_url && (
        <div className="pointer-events-none absolute inset-0 opacity-25 overflow-hidden">
          <ProfileCoverMedia url={user.cover_url} />
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/75 to-black/95" />
        </div>
      )}

      <div className="relative z-10 px-5 pt-4 pb-3 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarFrame frame={user.frame} size={56}>
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-sm font-extrabold text-white">
                  {(user.display_name || user.email || 'NL').slice(0, 2).toUpperCase()}
                </span>
              )}
            </AvatarFrame>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold text-white m-0">
                  {user.display_name || 'بدون اسم'}
                </h2>
                {user.is_banned ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100">
                    <Ban className="h-3 w-3" />
                    <span>محظور</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>نشط</span>
                  </span>
                )}
                {activeRestrictionsCount > 0 && (
                  <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                    {activeRestrictionsCount} قيد
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-300">
                <button
                  type="button"
                  onClick={() => handleCopy('email', user.email)}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  title="نسخ البريد الإلكتروني"
                >
                  <span>{user.email}</span>
                  {copiedKey === 'email' ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Copy className="h-3 w-3 text-zinc-400" />
                  )}
                </button>
                <span className="text-zinc-600">·</span>
                <button
                  type="button"
                  onClick={() => handleCopy('id', user.id)}
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-white cursor-pointer"
                  title="نسخ المعرّف UUID"
                >
                  <span className="truncate max-w-[160px]">{user.id}</span>
                  {copiedKey === 'id' ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Copy className="h-3 w-3 text-zinc-500" />
                  )}
                </button>
              </div>

              <RoleBadgeChips role={user.role} badge={user.badge} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isProtectedAdmin && (
              <button
                type="button"
                disabled={quickBusy === 'ban'}
                onClick={onQuickBanToggle}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition disabled:opacity-50 ${
                  user.is_banned
                    ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35'
                    : 'border-rose-400/45 bg-rose-500/20 text-rose-100 hover:bg-rose-500/35'
                }`}
              >
                {quickBusy === 'ban' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Ban className="h-3.5 w-3.5" />
                )}
                <span>{user.is_banned ? 'فك الحظر' : 'حظر'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={quickBusy === 'song'}
              onClick={onQuickClearSong}
              title="إزالة أغنية البروفايل"
              className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              {quickBusy === 'song' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span className="hidden sm:inline">إزالة الأغنية</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('archive')}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-400/40 bg-purple-500/20 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/35 cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">أرشيف HF</span>
            </button>

            <button
              type="button"
              onClick={onReload}
              aria-label="تحديث بيانات المستخدم"
              className="nl-studio-glass-btn h-8 w-8 inline-flex items-center justify-center rounded-xl cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${detailLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onRequestClose}
              aria-label="إغلاق"
              className="nl-studio-glass-btn h-10 w-10 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Timestamps Bar */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-mono text-zinc-400">
          <span>الانضمام: {new Date(user.created_at).toLocaleDateString('ar-MA')}</span>
          <span>
            آخر دخول:{' '}
            {user.last_sign_in_at
              ? new Date(user.last_sign_in_at).toLocaleString('ar-MA')
              : 'غير مسجل'}
          </span>
          {detail?.profile.display_name_changed_at && (
            <span>
              تعديل الاسم:{' '}
              {new Date(detail.profile.display_name_changed_at).toLocaleDateString('ar-MA')}
            </span>
          )}
          {noteUpdatedAt && (
            <span>تحديث الملاحظة: {new Date(noteUpdatedAt).toLocaleDateString('ar-MA')}</span>
          )}
        </div>

        {/* 5-Tab Bar */}
        <div role="tablist" aria-label="أقسام فحص المستخدم" className="flex flex-wrap gap-1.5 pt-1">
          {INSPECTOR_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  selected
                    ? 'border-sky-400/55 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
