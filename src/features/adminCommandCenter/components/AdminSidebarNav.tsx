/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Collapsible Liquid Glass RTL Sidebar Navigation for the `/admin` Command Center.
 */

import React from 'react';
import {
  Activity,
  Archive,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Flag,
  Image as ImageIcon,
  LayoutDashboard,
  Megaphone,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Swords,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import type { AdminSectionId } from '../types/adminCommandCenter.types';

interface NavItemDef {
  id: AdminSectionId;
  labelAr: string;
  hintAr: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV_ITEMS: readonly NavItemDef[] = [
  {
    id: 'overview',
    labelAr: 'نظرة عامة',
    hintAr: 'المؤشرات والحالة الفورية',
    Icon: LayoutDashboard,
  },
  {
    id: 'users',
    labelAr: 'التحكم بالمستخدمين',
    hintAr: 'الحسابات، الحظر، الرتب والصور',
    Icon: Users,
  },
  {
    id: 'archive',
    labelAr: 'أرشيف Hugging Face',
    hintAr: 'المحادثات، الصور، الصوت والبروفايلات',
    Icon: Archive,
  },
  {
    id: 'aiStudios',
    labelAr: 'استوديوهات الذكاء الاصطناعي',
    hintAr: 'الموديلات، الفحص والتثبيت',
    Icon: Cpu,
  },
  {
    id: 'pageBackgrounds',
    labelAr: 'Page Backgrounds',
    hintAr: 'خلفيات الصفحات (WebP / WebM عبر HF)',
    Icon: ImageIcon,
  },
  {
    id: 'broadcast',
    labelAr: 'الإعلانات والتنبيهات',
    hintAr: 'بث عام أو لمستخدم محدد',
    Icon: Megaphone,
  },
  {
    id: 'siteControl',
    labelAr: 'التحكم بالموقع والواجهة',
    hintAr: 'وضع الصيانة والكواكب المدارية',
    Icon: Sliders,
  },
  {
    id: 'moderation',
    labelAr: 'الرقابة والمجتمع',
    hintAr: 'المراجعات، القوائم، الخوادم والاقتراحات',
    Icon: ShieldAlert,
  },
  {
    id: 'roomReports',
    labelAr: 'بلاغات الغرفة',
    hintAr: 'مراجعة البلاغات وحذف عناصر الجدار',
    Icon: Flag,
  },
  {
    id: 'musicBattle',
    labelAr: 'بطولات الموسيقى',
    hintAr: 'إدارة الدوريات، المنافسين ونقاط XP',
    Icon: Swords,
  },
  {
    id: 'logs',
    labelAr: 'سجل الأخطاء والتدقيق',
    hintAr: 'الأحداث الحية والعمليات الإدارية',
    Icon: Terminal,
  },
];

export interface AdminSidebarNavProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  maintenanceGlobal: boolean;
  activeAnnouncementsCount: number;
  bannedUsersCount: number;
  openRoomReportsCount?: number;
  totalUsersCount: number;
  onExit: () => void;
}

export const AdminSidebarNav: React.FC<AdminSidebarNavProps> = ({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  maintenanceGlobal,
  activeAnnouncementsCount,
  bannedUsersCount,
  openRoomReportsCount = 0,
  totalUsersCount,
  onExit,
}) => {
  return (
    <aside
      aria-label="قائمة مركز القيادة"
      className={`nl-studio-glass-panel flex flex-col shrink-0 rounded-3xl transition-all duration-200 ${
        collapsed ? 'w-full p-3 lg:w-[76px] lg:p-2.5' : 'w-full lg:w-[272px] p-4'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        {!collapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-200">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-white m-0">
                مركز قيادة NL
              </h1>
              <p className="truncate text-[11px] text-sky-200/75 m-0">
                لوحة التحكم السيادية
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
          className="nl-studio-glass-btn hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer shrink-0"
        >
          {collapsed ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Live Status Indicators */}
      {!collapsed && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div
            className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold flex items-center gap-1.5 ${
              maintenanceGlobal
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-100'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {maintenanceGlobal ? 'وضع الصيانة نشط' : 'المنصة متاحة'}
            </span>
          </div>
          <div className="rounded-xl border border-sky-400/30 bg-sky-500/12 px-2.5 py-2 text-[11px] font-bold text-sky-100 flex items-center justify-between gap-1">
            <span className="truncate">الأعضاء</span>
            <span className="font-mono tabular-nums text-white">{totalUsersCount}</span>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <nav className="mt-3 flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0">
        {ADMIN_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          const badgeCount =
            item.id === 'broadcast' && activeAnnouncementsCount > 0
              ? activeAnnouncementsCount
              : item.id === 'users' && bannedUsersCount > 0
                ? bannedUsersCount
                : item.id === 'roomReports' && openRoomReportsCount > 0
                  ? openRoomReportsCount
                  : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={collapsed ? item.labelAr : undefined}
              className={`group flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-right transition cursor-pointer shrink-0 ${
                collapsed ? 'justify-center px-2' : 'w-auto lg:w-full'
              } ${
                isActive
                  ? 'border-sky-400/55 bg-sky-500/20 text-white shadow-[0_0_24px_rgba(56,189,248,0.18)]'
                  : 'border-transparent bg-white/[0.03] text-zinc-300 hover:border-white/15 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <item.Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-sky-300' : 'text-zinc-400 group-hover:text-sky-200'
                }`}
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold">
                      {item.labelAr}
                    </span>
                    {badgeCount !== null && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                          item.id === 'users' || item.id === 'roomReports'
                            ? 'bg-rose-500/25 text-rose-200 border border-rose-400/35'
                            : 'bg-sky-500/25 text-sky-100 border border-sky-400/35'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </div>
                  <p className="hidden lg:block truncate text-[10px] text-zinc-400 m-0 mt-0.5">
                    {item.hintAr}
                  </p>
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Exit */}
      <div className="mt-3 lg:mt-auto pt-3 border-t border-white/10">
        <button
          type="button"
          onClick={onExit}
          className={`nl-studio-glass-btn w-full flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold cursor-pointer`}
        >
          <X className="h-4 w-4" />
          {!collapsed && <span>العودة إلى المنصة</span>}
        </button>
      </div>
    </aside>
  );
};
