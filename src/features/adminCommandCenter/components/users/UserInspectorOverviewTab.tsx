/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Overview Tab inside the 360-Degree User Inspector Drawer.
 * Combines `FullAdminUser` + `admin_user_detail` KPIs, ban/restrictions snapshot,
 * admin note preview, bio, and profile theme song metadata.
 */

import React from 'react';
import {
  Ban,
  Bookmark,
  CheckCircle2,
  Eye,
  Film,
  ListMusic,
  MessageSquareText,
  Music2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import type { AdminUserDetail } from '../../../admin/useAdminUser';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';
import { RESTRICTION_FIELDS } from './restrictionFields';

export interface UserInspectorOverviewTabProps {
  user: FullAdminUser;
  detail: AdminUserDetail | null;
  detailLoading: boolean;
}

export const UserInspectorOverviewTab: React.FC<UserInspectorOverviewTabProps> = ({
  user,
  detail,
  detailLoading,
}) => {
  const activeRestrictions = RESTRICTION_FIELDS.filter((f) =>
    Boolean(user.restricted_features?.[f.key]),
  );

  const kpis = [
    {
      label: 'الأغاني المفضلة',
      value: detail?.stats.song_count ?? user.song_favorites,
      icon: Music2,
      tone: 'text-sky-300',
    },
    {
      label: 'الأفلام المفضلة',
      value: detail?.stats.movie_count ?? user.movie_favorites,
      icon: Film,
      tone: 'text-purple-300',
    },
    {
      label: 'مرات التشغيل',
      value: detailLoading && !detail ? '...' : (detail?.stats.play_count ?? 0),
      icon: Play,
      tone: 'text-emerald-300',
    },
    {
      label: 'تمت مشاهدتها',
      value: user.watched,
      icon: Eye,
      tone: 'text-cyan-300',
    },
    {
      label: 'قائمة المشاهدة',
      value: user.watchlist,
      icon: Bookmark,
      tone: 'text-amber-300',
    },
    {
      label: 'قوائم التشغيل',
      value: user.playlists,
      icon: ListMusic,
      tone: 'text-pink-300',
    },
  ];

  const themeSongTitle =
    (typeof user.theme_song_meta?.title === 'string' && user.theme_song_meta.title) ||
    (typeof detail?.profile.theme_song_meta?.title === 'string' &&
      detail.profile.theme_song_meta.title) ||
    user.theme_song_id ||
    detail?.profile.theme_song_id ||
    null;

  return (
    <div className="space-y-4">
      {/* Combined KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="nl-studio-glass-surface rounded-2xl p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-400 truncate">{item.label}</div>
                <div className="text-lg font-extrabold text-white font-mono tabular-nums mt-0.5">
                  {item.value}
                </div>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/35">
                <Icon className={`h-4 w-4 ${item.tone}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Ban & Restrictions Snapshot */}
      <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {user.is_banned ? (
              <Ban className="h-4 w-4 text-rose-300" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            )}
            <h4 className="text-xs font-extrabold text-white m-0">حالة الحظر والقيود</h4>
          </div>
          <span
            className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
              user.is_banned
                ? 'border-rose-400/45 bg-rose-500/20 text-rose-100'
                : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {user.is_banned ? 'حساب محظور' : 'حساب نشط'}
          </span>
        </div>

        {user.is_banned && (
          <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-2.5 text-xs text-rose-100 space-y-1">
            <div>
              <span className="text-rose-300 font-bold">السبب: </span>
              <span>{user.ban_reason || 'غير محدد'}</span>
            </div>
            {user.banned_until && (
              <div className="font-mono text-[11px] text-rose-200">
                ينتهي في: {new Date(user.banned_until).toLocaleString('ar-MA')}
              </div>
            )}
          </div>
        )}

        {activeRestrictions.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {activeRestrictions.map((field) => (
              <span
                key={field.key}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-100"
              >
                <ShieldAlert className="h-3 w-3" />
                <span>{field.labelAr}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-400 m-0">لا توجد قيود جزئية مفعّلة على ميزات الحساب.</p>
        )}
      </section>

      {/* Bio, Admin Note & Theme Song */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-1.5">
          <div className="text-[11px] font-bold text-zinc-300">النبذة التعريفية (Bio)</div>
          <p className="text-xs text-zinc-200 m-0 leading-relaxed whitespace-pre-wrap">
            {user.bio?.trim() || 'لا توجد نبذة تعريفية مسجلة.'}
          </p>
        </section>

        <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-200">
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>الرسالة الإدارية</span>
          </div>
          <p className="text-xs text-zinc-200 m-0 leading-relaxed whitespace-pre-wrap">
            {user.admin_note?.trim() || 'لا توجد ملاحظة إدارية مسجلة لهذا الحساب.'}
          </p>
        </section>
      </div>

      <section className="nl-studio-glass-surface rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Music2 className="h-4 w-4 shrink-0 text-amber-300" />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-zinc-300">أغنية البروفايل</div>
            <div className="truncate text-xs text-white font-mono">
              {themeSongTitle || 'غير معيّنة'}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
