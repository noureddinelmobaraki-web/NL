/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Grouped collapsible Liquid Glass RTL Sidebar Navigation for `/admin`.
 */

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Flag,
  Image as ImageIcon,
  LayoutDashboard,
  Megaphone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Swords,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import type { AdminBadgeCounts, AdminSectionId } from '../types/adminCommandCenter.types';
import {
  ADMIN_NAV_GROUPS,
  filterAdminNavItems,
  getAdminNavBadge,
  type AdminBadgeTone,
} from '../utils/adminNavRegistry';

const SECTION_ICONS: Record<AdminSectionId, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  users: Users,
  archive: Archive,
  aiStudios: Cpu,
  pageBackgrounds: ImageIcon,
  broadcast: Megaphone,
  siteControl: Sliders,
  moderation: ShieldAlert,
  roomReports: Flag,
  musicBattle: Swords,
  logs: Terminal,
};

function getBadgeToneClasses(tone: AdminBadgeTone): string {
  if (tone === 'rose') return 'bg-rose-500/25 text-rose-200 border border-rose-400/35';
  if (tone === 'amber') return 'bg-amber-500/25 text-amber-100 border border-amber-400/40';
  return 'bg-sky-500/25 text-sky-100 border border-sky-400/35';
}

function getDotToneClass(tone: AdminBadgeTone): string {
  if (tone === 'rose') return 'bg-rose-400';
  if (tone === 'amber') return 'bg-amber-400';
  return 'bg-sky-400';
}

export interface AdminSidebarNavProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  badgeCounts: AdminBadgeCounts;
  onExit: () => void;
}

export const AdminSidebarNav: React.FC<AdminSidebarNavProps> = ({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  badgeCounts,
  onExit,
}) => {
  const [navSearch, setNavSearch] = useState('');

  const groupedItems = useMemo(() => {
    const visible = filterAdminNavItems(navSearch);
    return ADMIN_NAV_GROUPS.map((group) => ({
      group,
      items: visible.filter((item) => item.groupId === group.id),
    })).filter((entry) => entry.items.length > 0);
  }, [navSearch]);

  const flatVisible = useMemo(() => filterAdminNavItems(navSearch), [navSearch]);

  return (
    <aside
      aria-label="قائمة مركز القيادة"
      className={`nl-studio-glass-panel flex flex-col shrink-0 rounded-3xl transition-all duration-200 ${
        collapsed ? 'w-full p-3 lg:w-[76px] lg:p-2.5' : 'w-full lg:w-[264px] p-3.5'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-200">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white m-0">مركز قيادة NL</h1>
              <p className="truncate text-[10.5px] text-sky-200/75 m-0">لوحة التحكم السيادية</p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
          className="nl-studio-glass-btn hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer shrink-0"
        >
          {collapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      </div>

      {/* Compact inline sidebar filter (expanded desktop) */}
      {!collapsed && (
        <div className="relative mt-3 hidden lg:block">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="تصفية الأقسام..."
            aria-label="تصفية أقسام القائمة الجانبية"
            className="h-8 w-full rounded-xl border border-white/12 bg-black/40 pr-8 pl-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
          />
        </div>
      )}

      {/* Mobile horizontal touch-friendly strip (< lg) */}
      <nav className="mt-2.5 flex lg:hidden gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {flatVisible.map((item) => {
          const Icon = SECTION_ICONS[item.id];
          const isActive = activeSection === item.id;
          const badge = getAdminNavBadge(item.id, badgeCounts);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={item.hintAr}
              className={`min-h-[44px] inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer shrink-0 ${
                isActive
                  ? 'border-sky-400/55 bg-sky-500/20 text-white'
                  : 'border-transparent bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-sky-300' : 'text-zinc-400'}`} />
              <span>{item.labelAr}</span>
              {badge && (
                <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${getBadgeToneClasses(badge.tone)}`}>
                  {badge.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Desktop Grouped Navigation (>= lg) */}
      <nav className="mt-3 hidden lg:flex flex-col gap-3">
        {groupedItems.map(({ group, items }) => (
          <div key={group.id} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 text-[10px] font-bold tracking-wide text-zinc-400/90">
                {group.labelAr}
              </div>
            )}
            <div className="space-y-1">
              {items.map((item) => {
                const Icon = SECTION_ICONS[item.id];
                const isActive = activeSection === item.id;
                const badge = getAdminNavBadge(item.id, badgeCounts);
                const showAlertDot =
                  collapsed &&
                  ((item.id === 'logs' && badgeCounts.errorLogs > 0) ||
                    (item.id === 'roomReports' && badgeCounts.openRoomReports > 0) ||
                    (item.id === 'users' && badgeCounts.bannedUsers > 0) ||
                    (item.id === 'siteControl' && badgeCounts.maintenanceGlobal));
                const dotTone: AdminBadgeTone =
                  item.id === 'logs' || item.id === 'users' ? 'rose' : 'amber';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    title={collapsed ? `${item.labelAr} — ${item.hintAr}` : item.hintAr}
                    className={`group relative flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-right transition cursor-pointer ${
                      collapsed ? 'justify-center px-2 w-full' : 'w-full'
                    } ${
                      isActive
                        ? 'border-sky-400/55 bg-sky-500/20 text-white shadow-[0_0_20px_rgba(56,189,248,0.16)]'
                        : 'border-transparent bg-white/[0.03] text-zinc-300 hover:border-white/15 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-sky-300' : 'text-zinc-400 group-hover:text-sky-200'
                      }`}
                    />
                    {showAlertDot && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ${getDotToneClass(dotTone)}`}
                      />
                    )}
                    {!collapsed && (
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold">{item.labelAr}</span>
                        {badge && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${getBadgeToneClasses(badge.tone)}`}
                          >
                            {badge.count}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Exit */}
      <div className="mt-3 lg:mt-auto pt-3 border-t border-white/10">
        <button
          type="button"
          onClick={onExit}
          className="nl-studio-glass-btn w-full flex items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xs font-bold cursor-pointer"
        >
          <X className="h-4 w-4" />
          {!collapsed && <span>العودة إلى المنصة</span>}
        </button>
      </div>
    </aside>
  );
};
