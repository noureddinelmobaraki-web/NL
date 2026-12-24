/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent unified top header with breadcrumbs, maintenance status, quick
 * controls (Ctrl+K jump, Refresh All, Exit), and clickable triage KPI strip.
 */

import React from 'react';
import {
  Activity,
  Cpu,
  EyeOff,
  Flag,
  Megaphone,
  RefreshCw,
  Search,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import type { AdminBadgeCounts, AdminSectionId } from '../types/adminCommandCenter.types';
import { getAdminNavGroup, getAdminNavItem } from '../utils/adminNavRegistry';

export interface AdminCommandHeaderProps {
  activeSection: AdminSectionId;
  badgeCounts: AdminBadgeCounts;
  refreshing: boolean;
  onSelectSection: (section: AdminSectionId) => void;
  onOpenQuickJump: () => void;
  onRefreshAll: () => void;
  onExit: () => void;
}

export const AdminCommandHeader: React.FC<AdminCommandHeaderProps> = ({
  activeSection,
  badgeCounts,
  refreshing,
  onSelectSection,
  onOpenQuickJump,
  onRefreshAll,
  onExit,
}) => {
  const navItem = getAdminNavItem(activeSection);
  const navGroup = getAdminNavGroup(navItem.groupId);
  const siteControlIssues = badgeCounts.maintenanceSections + badgeCounts.hiddenSolarOrbs;

  const kpiChips = [
    {
      id: 'users' as AdminSectionId,
      label: 'الأعضاء',
      value: badgeCounts.totalUsers,
      sub: `${badgeCounts.bannedUsers} محظور · ${badgeCounts.restrictedUsers} مقيّد`,
      Icon: Users,
      tone: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
    },
    {
      id: 'roomReports' as AdminSectionId,
      label: 'بلاغات مفتوحة',
      value: badgeCounts.openRoomReports,
      sub: null,
      Icon: Flag,
      tone:
        badgeCounts.openRoomReports > 0
          ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
          : 'border-white/12 bg-white/[0.04] text-zinc-300',
    },
    {
      id: 'logs' as AdminSectionId,
      label: 'أخطاء السجل',
      value: badgeCounts.errorLogs,
      sub: null,
      Icon: Terminal,
      tone:
        badgeCounts.errorLogs > 0
          ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
          : 'border-white/12 bg-white/[0.04] text-zinc-300',
    },
    {
      id: 'broadcast' as AdminSectionId,
      label: 'إعلانات نشطة',
      value: badgeCounts.activeAnnouncements,
      sub: null,
      Icon: Megaphone,
      tone: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
    },
    {
      id: 'aiStudios' as AdminSectionId,
      label: 'استوديوهات معطلة',
      value: badgeCounts.disabledStudios,
      sub: null,
      Icon: Cpu,
      tone:
        badgeCounts.disabledStudios > 0
          ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
          : 'border-white/12 bg-white/[0.04] text-zinc-300',
    },
    {
      id: 'siteControl' as AdminSectionId,
      label: 'صيانة / مخفي',
      value: siteControlIssues,
      sub: null,
      Icon: EyeOff,
      tone:
        siteControlIssues > 0
          ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
          : 'border-white/12 bg-white/[0.04] text-zinc-300',
    },
  ];

  return (
    <header className="nl-studio-glass-panel rounded-3xl p-4 space-y-3 mb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-zinc-400">
            <span>مركز القيادة</span>
            <span>/</span>
            <span className="text-sky-300/90">{navGroup.labelAr}</span>
            <span>/</span>
            <span className="text-white font-extrabold">{navItem.labelAr}</span>
          </div>
          <p className="mt-1 text-xs text-zinc-300 m-0 truncate">{navItem.hintAr}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectSection('siteControl')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition ${
              badgeCounts.maintenanceGlobal
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span>{badgeCounts.maintenanceGlobal ? 'وضع الصيانة نشط' : 'المنصة متاحة'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuickJump}
            className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-sky-300" />
            <span>انتقال سريع</span>
            <kbd className="hidden sm:inline rounded border border-white/20 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onRefreshAll}
            disabled={refreshing}
            aria-label="تحديث جميع البيانات"
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">تحديث</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="العودة إلى المنصة"
            className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden md:inline">خروج</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
        {kpiChips.map((chip) => {
          const active = activeSection === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onSelectSection(chip.id)}
              className={`rounded-2xl border px-3 py-2 text-right transition cursor-pointer ${chip.tone} ${
                active ? 'ring-1 ring-sky-400/70' : 'hover:brightness-110'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-[11px] font-bold">{chip.label}</span>
                <chip.Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <span className="font-mono text-lg font-extrabold text-white tabular-nums leading-none">
                  {chip.value.toLocaleString('en-US')}
                </span>
                {chip.sub && (
                  <span className="truncate text-[9.5px] text-zinc-300/85">{chip.sub}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </header>
  );
};
