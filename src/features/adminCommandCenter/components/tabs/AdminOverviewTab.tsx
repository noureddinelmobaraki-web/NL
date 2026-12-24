/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Overview Tab for `/admin`: conditional Needs Attention triage banner,
 * 12-col split (Recent Audit & Error Events + Live System Health), and
 * compact 6-card workflow shortcuts.
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  Cpu,
  EyeOff,
  Flag,
  Megaphone,
  Sliders,
  Terminal,
  Users,
  Wrench,
} from 'lucide-react';
import {
  AI_STUDIO_CATALOG_META,
  type AdminBadgeCounts,
  type AdminSectionId,
  type LiveErrorLog,
  type SiteControlSettings,
} from '../../types/adminCommandCenter.types';

export interface AdminOverviewTabProps {
  siteControl: SiteControlSettings;
  logs: LiveErrorLog[];
  badgeCounts: AdminBadgeCounts;
  onNavigateSection: (section: AdminSectionId) => void;
}

type LogSeverityFilter = 'all' | 'error' | 'warning' | 'audit';

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({
  siteControl,
  logs,
  badgeCounts,
  onNavigateSection,
}) => {
  const [severityFilter, setSeverityFilter] = useState<LogSeverityFilter>('all');

  const needsAttention =
    badgeCounts.maintenanceGlobal || badgeCounts.openRoomReports > 0 || badgeCounts.errorLogs > 0;

  const filteredLogs = useMemo(() => {
    const matching =
      severityFilter === 'all' ? logs : logs.filter((l) => l.log_type === severityFilter);
    return matching.slice(0, 10);
  }, [logs, severityFilter]);

  const activeStudios = Math.max(0, AI_STUDIO_CATALOG_META.length - badgeCounts.disabledStudios);

  const workflowCards: ReadonlyArray<{
    id: AdminSectionId;
    title: string;
    desc: string;
    Icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { id: 'users', title: 'إدارة الحسابات', desc: 'تفتيش 360 وإجراءات جماعية', Icon: Users, accent: 'text-sky-300' },
    { id: 'roomReports', title: 'بلاغات الغرفة', desc: 'مراجعة البلاغات المفتوحة', Icon: Flag, accent: 'text-amber-300' },
    { id: 'archive', title: 'أرشيف HF', desc: 'المحادثات والوسائط المؤرشفة', Icon: Archive, accent: 'text-purple-300' },
    { id: 'aiStudios', title: 'استوديوهات الذكاء', desc: 'تشغيل وتعطيل الاستوديوهات', Icon: Cpu, accent: 'text-emerald-300' },
    { id: 'broadcast', title: 'بث إعلان فوري', desc: 'تنبيه عام أو لمستخدم محدد', Icon: Megaphone, accent: 'text-sky-200' },
    { id: 'siteControl', title: 'التحكم بالموقع', desc: 'الصيانة والكواكب المدارية', Icon: Sliders, accent: 'text-rose-300' },
  ];

  return (
    <div className="space-y-4">
      {needsAttention && (
        <section className="rounded-3xl border border-amber-400/40 bg-amber-500/12 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="text-sm font-extrabold text-white m-0">عناصر تحتاج انتباهاً فورياً</h2>
              <p className="text-[11px] text-amber-100/80 m-0">
                انتقل مباشرة لحل البلاغات المفتوحة أو الأخطاء المسجلة أو مراجعة وضع الصيانة.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {badgeCounts.maintenanceGlobal && (
              <button
                type="button"
                onClick={() => onNavigateSection('siteControl')}
                className="rounded-xl border border-amber-400/50 bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-amber-500/35 cursor-pointer"
              >
                وضع الصيانة نشط
              </button>
            )}
            {badgeCounts.openRoomReports > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection('roomReports')}
                className="rounded-xl border border-amber-400/45 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
              >
                {badgeCounts.openRoomReports} بلاغ غرفة مفتوح
              </button>
            )}
            {badgeCounts.errorLogs > 0 && (
              <button
                type="button"
                onClick={() => onNavigateSection('logs')}
                className="rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
              >
                {badgeCounts.errorLogs} خطأ في السجل
              </button>
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Audit & Error Events */}
        <section className="lg:col-span-7 nl-studio-glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-sky-300" />
              <h3 className="text-sm font-extrabold text-white m-0">أحدث أحداث السجل الإداري والأخطاء</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('logs')}
              className="text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              عرض السجل الكامل
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'الكل'],
                ['error', 'أخطاء'],
                ['warning', 'تحذيرات'],
                ['audit', 'تدقيق'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSeverityFilter(id)}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  severityFilter === id
                    ? 'border-sky-400/50 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400 m-0">
              لا توجد أحداث مطابقة لهذا التصنيف حالياً.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredLogs.map((log) => (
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
                    <span className="font-mono text-[11px] text-zinc-400 shrink-0">{log.source}</span>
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

        {/* Live System Health */}
        <section className="lg:col-span-5 nl-studio-glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-300" />
            <h3 className="text-sm font-extrabold text-white m-0">حالة الأنظمة الحية</h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Wrench className="h-4 w-4 text-amber-300" />
                <span>الصيانة الشاملة</span>
              </span>
              <span
                className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                  siteControl.maintenance_global
                    ? 'border-amber-400/45 bg-amber-500/20 text-amber-100'
                    : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {siteControl.maintenance_global ? 'مفعّلة' : 'العمل طبيعي'}
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Sliders className="h-4 w-4 text-sky-300" />
                <span>أقسام قيد الصيانة</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {badgeCounts.maintenanceSections}
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <EyeOff className="h-4 w-4 text-purple-300" />
                <span>كواكب مدارية مخفية</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {badgeCounts.hiddenSolarOrbs}
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Cpu className="h-4 w-4 text-emerald-300" />
                <span>استوديوهات الذكاء النشطة</span>
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-200 font-bold font-mono tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {activeStudios} / {AI_STUDIO_CATALOG_META.length}
                </span>
              </span>
            </div>

            <div className="nl-studio-glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-zinc-200 font-bold">
                <Ban className="h-4 w-4 text-rose-300" />
                <span>المحظورون / المقيّدون</span>
              </span>
              <span className="font-mono font-bold text-white tabular-nums">
                {badgeCounts.bannedUsers} / {badgeCounts.restrictedUsers}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Compact 6-card workflow strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {workflowCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onNavigateSection(card.id)}
            className="nl-studio-glass-btn rounded-2xl p-3 text-right flex flex-col gap-1 cursor-pointer"
          >
            <card.Icon className={`h-4 w-4 ${card.accent}`} />
            <span className="text-xs font-extrabold text-white">{card.title}</span>
            <span className="text-[10px] text-zinc-300">{card.desc}</span>
          </button>
        ))}
      </section>
    </div>
  );
};
