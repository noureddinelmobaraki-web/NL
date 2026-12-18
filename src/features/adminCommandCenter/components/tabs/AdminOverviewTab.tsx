/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Overview Tab for the `/admin` Command Center:
 * KPI grid, live system health status, recent audit events, and 1-click quick actions.
 */

import React from 'react';
import {
  Activity,
  Archive,
  Ban,
  CheckCircle2,
  Cpu,
  EyeOff,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Terminal,
  Users,
  Wrench,
} from 'lucide-react';
import {
  AI_STUDIO_CATALOG_META,
  type AdminSectionId,
  type FullAdminUser,
  type LiveErrorLog,
  type SiteAnnouncement,
  type SiteControlSettings,
} from '../../types/adminCommandCenter.types';

export interface AdminOverviewTabProps {
  users: FullAdminUser[];
  announcements: SiteAnnouncement[];
  siteControl: SiteControlSettings;
  logs: LiveErrorLog[];
  loading: boolean;
  onRefreshAll: () => void;
  onNavigateSection: (section: AdminSectionId) => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  users,
  announcements,
  siteControl,
  logs,
  loading,
  onRefreshAll,
  onNavigateSection,
}) => {
  const bannedCount = users.filter((u) => u.is_banned).length;
  const restrictedCount = users.filter(
    (u) => Object.values(u.restricted_features || {}).some(Boolean),
  ).length;
  const activeAnnouncementsCount = announcements.filter((a) => a.is_active).length;
  const errorLogsCount = logs.filter((l) => l.log_type === 'error').length;

  const kpis = [
    {
      label: 'إجمالي المستخدمين',
      value: users.length,
      sub: `${bannedCount} محظور · ${restrictedCount} مقيّد`,
      Icon: Users,
      tone: 'text-sky-300 border-sky-400/35 bg-sky-500/15',
      target: 'users' as AdminSectionId,
    },
    {
      label: 'الإعلانات النشطة',
      value: activeAnnouncementsCount,
      sub: `من أصل ${announcements.length} إعلان`,
      Icon: Megaphone,
      tone: 'text-purple-300 border-purple-400/35 bg-purple-500/15',
      target: 'broadcast' as AdminSectionId,
    },
    {
      label: 'كواكب مخفية / صيانة',
      value: siteControl.hidden_solar_orbs.length + siteControl.maintenance_sections.length,
      sub: `${siteControl.hidden_solar_orbs.length} كوكب · ${siteControl.maintenance_sections.length} قسم`,
      Icon: EyeOff,
      tone: 'text-amber-300 border-amber-400/35 bg-amber-500/15',
      target: 'siteControl' as AdminSectionId,
    },
    {
      label: 'تنبيهات الأخطاء',
      value: errorLogsCount,
      sub: `إجمالي السجلات: ${logs.length}`,
      Icon: Terminal,
      tone:
        errorLogsCount > 0
          ? 'text-rose-300 border-rose-400/35 bg-rose-500/15'
          : 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15',
      target: 'logs' as AdminSectionId,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="nl-studio-glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-white m-0">اللوحة التشغيلية الشاملة</h2>
          <p className="text-xs text-zinc-300 m-0 mt-1">
            ملخص فوري لحالة المنصة، المستخدمين، أرشيف Hugging Face، واستوديوهات الذكاء الاصطناعي.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshAll}
          disabled={loading}
          className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث البيانات</span>
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {kpis.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateSection(card.target)}
            className="nl-studio-glass-panel rounded-2xl p-4 text-right transition hover:border-sky-400/50 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-300">{card.label}</span>
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl border ${card.tone}`}
              >
                <card.Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold text-white font-mono tabular-nums">
              {card.value.toLocaleString('en-US')}
            </div>
            <p className="mt-1 text-[11px] text-zinc-400 m-0">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* System Health + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-300" />
            <h3 className="text-sm font-extrabold text-white m-0">حالة الأنظمة الحية</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Wrench className="h-4 w-4 text-amber-300" />
                <span>وضع الصيانة الشامل</span>
              </span>
              <span
                className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${
                  siteControl.maintenance_global
                    ? 'border-amber-400/45 bg-amber-500/20 text-amber-100'
                    : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {siteControl.maintenance_global ? 'مفعّل للزوار' : 'متوقف (العمل طبيعي)'}
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Cpu className="h-4 w-4 text-sky-300" />
                <span>استوديوهات الذكاء الاصطناعي</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-200 font-bold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {Math.max(0, AI_STUDIO_CATALOG_META.length - siteControl.disabled_studios.length)} /{' '}
                  {AI_STUDIO_CATALOG_META.length} نشطة
                </span>
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Ban className="h-4 w-4 text-rose-300" />
                <span>الحسابات الموقوفة حالياً</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">{bannedCount}</span>
            </div>
          </div>
        </section>

        <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-purple-300" />
            <h3 className="text-sm font-extrabold text-white m-0">اختصارات القيادة السريعة</h3>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="nl-studio-glass-btn rounded-2xl p-3.5 text-right flex flex-col gap-1.5 cursor-pointer"
            >
              <Users className="h-4 w-4 text-sky-300" />
              <span className="text-xs font-extrabold text-white">إدارة الحسابات</span>
              <span className="text-[10px] text-zinc-300">حظر، رتب، صور ورسائل</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('archive')}
              className="nl-studio-glass-btn rounded-2xl p-3.5 text-right flex flex-col gap-1.5 cursor-pointer"
            >
              <Archive className="h-4 w-4 text-purple-300" />
              <span className="text-xs font-extrabold text-white">أرشيف Hugging Face</span>
              <span className="text-[10px] text-zinc-300">محادثات، صور، صوتيات</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('broadcast')}
              className="nl-studio-glass-btn rounded-2xl p-3.5 text-right flex flex-col gap-1.5 cursor-pointer"
            >
              <Megaphone className="h-4 w-4 text-amber-300" />
              <span className="text-xs font-extrabold text-white">بث إعلان فوري</span>
              <span className="text-[10px] text-zinc-300">لكل المنصة أو لمستخدم</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('moderation')}
              className="nl-studio-glass-btn rounded-2xl p-3.5 text-right flex flex-col gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="h-4 w-4 text-rose-300" />
              <span className="text-xs font-extrabold text-white">الرقابة والمجتمع</span>
              <span className="text-[10px] text-zinc-300">المراجعات والاقتراحات</span>
            </button>
          </div>
        </section>
      </div>

      {/* Recent Audit Events */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-sky-300" />
            <h3 className="text-sm font-extrabold text-white m-0">أحدث أحداث السجل الإداري</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('logs')}
            className="text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            عرض السجل الكامل
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400 m-0">
            لا توجد أحداث مسجلة مؤخراً.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      log.log_type === 'error'
                        ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                        : log.log_type === 'warning'
                          ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                          : 'border-sky-400/40 bg-sky-500/20 text-sky-200'
                    }`}
                  >
                    {log.log_type}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">{log.source}</span>
                  <span className="text-zinc-100 truncate">{log.message}</span>
                </div>
                <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                  {new Date(log.created_at).toLocaleString('ar-MA')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
