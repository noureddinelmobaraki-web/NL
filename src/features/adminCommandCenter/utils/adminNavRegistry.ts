/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Single source of truth for Admin Command Center sidebar grouping, header
 * breadcrumbs, Ctrl+K quick-jump search, and live badge calculation.
 */

import type {
  AdminBadgeCounts,
  AdminNavGroupId,
  AdminNavGroupMeta,
  AdminNavItemMeta,
  AdminSectionId,
  FullAdminUser,
  LiveErrorLog,
  SiteAnnouncement,
  SiteControlSettings,
} from '../types/adminCommandCenter.types';

export type AdminBadgeTone = 'rose' | 'amber' | 'sky';

export interface AdminNavBadge {
  count: number;
  tone: AdminBadgeTone;
}

export const ADMIN_NAV_GROUPS: readonly AdminNavGroupMeta[] = [
  { id: 'command', labelAr: 'القيادة والمتابعة', order: 1 },
  { id: 'community', labelAr: 'المستخدمون والرقابة', order: 2 },
  { id: 'content', labelAr: 'المحتوى والذكاء الاصطناعي', order: 3 },
  { id: 'platform', labelAr: 'المنصة والبث', order: 4 },
];

export const ADMIN_NAV_ITEMS: readonly AdminNavItemMeta[] = [
  {
    id: 'overview',
    groupId: 'command',
    labelAr: 'نظرة عامة',
    labelEn: 'Overview',
    hintAr: 'المؤشرات الفورية وحالة الأنظمة الحية',
    keywords: ['overview', 'dashboard', 'kpi', 'status', 'نظرة', 'عامة', 'حالة'],
  },
  {
    id: 'logs',
    groupId: 'command',
    labelAr: 'سجل الأخطاء والتدقيق',
    labelEn: 'Error & Audit Logs',
    hintAr: 'الأحداث الحية والعمليات الإدارية والأخطاء',
    keywords: ['logs', 'audit', 'errors', 'security', 'سجل', 'أخطاء', 'تدقيق'],
  },
  {
    id: 'users',
    groupId: 'community',
    labelAr: 'التحكم بالمستخدمين',
    labelEn: 'Users Control',
    hintAr: 'الحسابات، الحظر، القيود، الرتب والصور',
    keywords: ['users', 'accounts', 'ban', 'roles', 'badges', 'مستخدمين', 'حسابات', 'حظر', 'رتب'],
  },
  {
    id: 'roomReports',
    groupId: 'community',
    labelAr: 'بلاغات الغرفة',
    labelEn: 'Room Reports',
    hintAr: 'مراجعة بلاغات الزوار وحذف عناصر الجدار',
    keywords: ['room', 'reports', 'wall', 'flags', 'بلاغات', 'الغرفة', 'جدار'],
  },
  {
    id: 'moderation',
    groupId: 'community',
    labelAr: 'الرقابة والمجتمع',
    labelEn: 'Moderation & Community',
    hintAr: 'المراجعات، القوائم، الخوادم والاقتراحات',
    keywords: ['moderation', 'reviews', 'suggestions', 'community', 'رقابة', 'مجتمع', 'مراجعات'],
  },
  {
    id: 'aiStudios',
    groupId: 'content',
    labelAr: 'استوديوهات الذكاء',
    labelEn: 'AI Studios',
    hintAr: 'إدارة الموديلات والفحص والتعطيل السريع',
    keywords: ['ai', 'studios', 'models', 'photolab', 'video', 'music', 'استوديوهات', 'ذكاء'],
  },
  {
    id: 'archive',
    groupId: 'content',
    labelAr: 'أرشيف Hugging Face',
    labelEn: 'Hugging Face Archive',
    hintAr: 'المحادثات، الصور، الصوتيات والبروفايلات المؤرشفة',
    keywords: ['archive', 'hf', 'vault', 'huggingface', 'files', 'أرشيف', 'ملفات', 'محادثات'],
  },
  {
    id: 'pageBackgrounds',
    groupId: 'content',
    labelAr: 'خلفيات الصفحات',
    labelEn: 'Page Backgrounds',
    hintAr: 'إدارة خلفيات الصفحات وElohim عبر WebP وWebM',
    keywords: ['Page Backgrounds', 'backgrounds', 'elohim', 'backdrop', 'wallpaper', 'خلفيات', 'صفحات'],
  },
  {
    id: 'musicBattle',
    groupId: 'content',
    labelAr: 'بطولات الموسيقى',
    labelEn: 'Music Battle',
    hintAr: 'إدارة الدوريات والمنافسين ونقاط الخبرة XP',
    keywords: ['music', 'battle', 'leagues', 'xp', 'بطولات', 'موسيقى', 'دوريات'],
  },
  {
    id: 'broadcast',
    groupId: 'platform',
    labelAr: 'الإعلانات والتنبيهات',
    labelEn: 'Broadcast & Alerts',
    hintAr: 'بث تنبيهات عامة أو إعلانات موجهة لمستخدم محدد',
    keywords: ['broadcast', 'announcements', 'banner', 'alerts', 'إعلانات', 'تنبيهات', 'بث'],
  },
  {
    id: 'siteControl',
    groupId: 'platform',
    labelAr: 'التحكم بالموقع والواجهة',
    labelEn: 'Site Control',
    hintAr: 'وضع الصيانة الشامل والأقسام والكواكب المدارية',
    keywords: ['site', 'maintenance', 'orbs', 'control', 'صيانة', 'موقع', 'كواكب', 'واجهة'],
  },
];

export function getAdminNavItem(id: AdminSectionId): AdminNavItemMeta {
  return ADMIN_NAV_ITEMS.find((item) => item.id === id) ?? ADMIN_NAV_ITEMS[0];
}

export function getAdminNavGroup(groupId: AdminNavGroupId): AdminNavGroupMeta {
  return ADMIN_NAV_GROUPS.find((group) => group.id === groupId) ?? ADMIN_NAV_GROUPS[0];
}

export function filterAdminNavItems(query: string): AdminNavItemMeta[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...ADMIN_NAV_ITEMS];
  return ADMIN_NAV_ITEMS.filter((item) => {
    if (item.labelAr.toLowerCase().includes(normalized)) return true;
    if (item.labelEn.toLowerCase().includes(normalized)) return true;
    if (item.hintAr.toLowerCase().includes(normalized)) return true;
    return item.keywords.some((kw) => kw.toLowerCase().includes(normalized));
  });
}

export function computeAdminBadges(params: {
  users: readonly FullAdminUser[];
  announcements: readonly SiteAnnouncement[];
  siteControl: SiteControlSettings;
  logs: readonly LiveErrorLog[];
  openRoomReports: number;
}): AdminBadgeCounts {
  let bannedUsers = 0;
  let restrictedUsers = 0;
  for (const u of params.users) {
    if (u.is_banned) bannedUsers += 1;
    if (Object.values(u.restricted_features || {}).some(Boolean)) restrictedUsers += 1;
  }
  const activeAnnouncements = params.announcements.filter((a) => a.is_active).length;
  const errorLogs = params.logs.filter((l) => l.log_type === 'error').length;

  return {
    totalUsers: params.users.length,
    bannedUsers,
    restrictedUsers,
    activeAnnouncements,
    openRoomReports: Math.max(0, params.openRoomReports),
    errorLogs,
    disabledStudios: params.siteControl.disabled_studios.length,
    maintenanceSections: params.siteControl.maintenance_sections.length,
    hiddenSolarOrbs: params.siteControl.hidden_solar_orbs.length,
    maintenanceGlobal: Boolean(params.siteControl.maintenance_global),
  };
}

export function getAdminNavBadge(
  id: AdminSectionId,
  counts: AdminBadgeCounts,
): AdminNavBadge | null {
  switch (id) {
    case 'logs':
      return counts.errorLogs > 0 ? { count: counts.errorLogs, tone: 'rose' } : null;
    case 'users':
      return counts.bannedUsers > 0 ? { count: counts.bannedUsers, tone: 'rose' } : null;
    case 'roomReports':
      return counts.openRoomReports > 0 ? { count: counts.openRoomReports, tone: 'amber' } : null;
    case 'aiStudios':
      return counts.disabledStudios > 0 ? { count: counts.disabledStudios, tone: 'amber' } : null;
    case 'broadcast':
      return counts.activeAnnouncements > 0
        ? { count: counts.activeAnnouncements, tone: 'sky' }
        : null;
    case 'siteControl': {
      const total = counts.maintenanceSections + counts.hiddenSolarOrbs;
      return total > 0 ? { count: total, tone: 'amber' } : null;
    }
    default:
      return null;
  }
}
