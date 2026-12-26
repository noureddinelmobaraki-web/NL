/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * TypeScript domain contracts for the full-screen `/admin` NL Command Center.
 */

import type { StudioConfigId } from '../../studioAdmin/studioAdminTypes';
import type {
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultTool,
  UniversalVaultUserProfile,
} from '../../universalVault/universalVaultTypes';
import type { ProfileCoverPlaylist } from '../../account/utils/coverPlaylistTypes';
import { CRAFT_SUITE_APPS } from '../../craftSuite/craftSuiteRegistry';

export type AdminSectionId =
  | 'overview'
  | 'users'
  | 'archive'
  | 'aiStudios'
  | 'pageBackgrounds'
  | 'broadcast'
  | 'siteControl'
  | 'moderation'
  | 'roomReports'
  | 'musicBattle'
  | 'logs';

export type AdminNavGroupId = 'command' | 'community' | 'content' | 'platform';

export interface AdminNavGroupMeta {
  id: AdminNavGroupId;
  labelAr: string;
  order: number;
}

export interface AdminNavItemMeta {
  id: AdminSectionId;
  groupId: AdminNavGroupId;
  labelAr: string;
  labelEn: string;
  hintAr: string;
  keywords: string[];
}

export interface AdminBadgeCounts {
  totalUsers: number;
  bannedUsers: number;
  restrictedUsers: number;
  activeAnnouncements: number;
  openRoomReports: number;
  errorLogs: number;
  disabledStudios: number;
  maintenanceSections: number;
  hiddenSolarOrbs: number;
  maintenanceGlobal: boolean;
}

export type AnnouncementSeverity = 'info' | 'success' | 'warning' | 'urgent';

export type ArchiveViewerMode = 'byUser' | 'byStudio';

export interface UserRestrictedFeatures {
  aiStudios?: boolean;
  chat?: boolean;
  reviews?: boolean;
  lists?: boolean;
  uploads?: boolean;
  profileEdit?: boolean;
}

export interface FullAdminUser {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  avatar_archive_path?: string | null;
  cover_url?: string | null;
  cover_archive_path?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  bio: string | null;
  frame: string | null;
  role: string | null;
  badge: string | null;
  admin_note: string | null;
  admin_note_updated_at?: string | null;
  theme_song_id?: string | null;
  theme_song_meta?: Record<string, unknown> | null;
  is_banned: boolean;
  ban_reason: string | null;
  banned_until: string | null;
  restricted_features: UserRestrictedFeatures;
  created_at: string;
  last_sign_in_at: string | null;
  song_favorites: number;
  movie_favorites: number;
  watched: number;
  watchlist: number;
  playlists: number;
}

export interface AdminProfileUpdateInput {
  targetUserId: string;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  avatar_archive_path?: string | null;
  clear_avatar?: boolean;
  clear_role?: boolean;
  clear_badge?: boolean;
  clear_bio?: boolean;
  clear_admin_note?: boolean;
  frame?: string | null;
  role?: string | null;
  badge?: string | null;
  admin_note?: string | null;
}

export interface AdminUserRestrictionsInput {
  targetUserId: string;
  is_banned: boolean;
  ban_reason: string | null;
  banned_until: string | null;
  restricted_features: UserRestrictedFeatures;
}

export interface SiteAnnouncement {
  id: string;
  title_ar: string;
  body_ar: string;
  severity: AnnouncementSeverity;
  cta_label_ar: string | null;
  cta_url: string | null;
  target_user_id: string | null;
  is_active: boolean;
  dismissible: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface SiteAnnouncementDraft {
  id?: string;
  title_ar: string;
  body_ar: string;
  severity: AnnouncementSeverity;
  cta_label_ar?: string | null;
  cta_url?: string | null;
  target_user_id?: string | null;
  is_active: boolean;
  dismissible: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface FeaturedSiteItem {
  id: string;
  title_ar: string;
  subtitle_ar?: string;
  section: string;
  route_url: string;
  badge_ar?: string;
  priority: number;
  active: boolean;
}

export type WheelHudStyle = 'transparent' | 'invert';

export const WHEEL_HUD_INVERT_SENTINEL = '__ui:wheel_hud_invert';

export interface SiteControlSettings {
  id: string;
  maintenance_global: boolean;
  maintenance_message_ar: string;
  maintenance_sections: string[];
  hidden_solar_orbs: string[];
  disabled_studios: StudioConfigId[];
  featured_items: FeaturedSiteItem[];
  wheel_hud_style: WheelHudStyle;
  updated_at?: string | null;
  updated_by?: string | null;
}

export interface LiveErrorLog {
  id: string;
  log_type: 'error' | 'audit' | 'warning' | 'security';
  source: string;
  action: string;
  message: string;
  actor_email: string | null;
  target_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface ParsedChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  model?: string;
}

export interface AdminHfArchiveGroupByUser {
  userKey: string;
  displayName: string;
  email: string;
  isGuest: boolean;
  items: UniversalVaultRecord[];
  lastActivityAt: number;
  profile?: UniversalVaultUserProfile;
}

export interface AdminHfArchiveFiltersState {
  mode: ArchiveViewerMode;
  selectedUserKey: string;
  category: UniversalVaultCategory | 'all';
  tool: UniversalVaultTool | 'all';
  status: 'all' | 'active' | 'deleted';
  searchQuery: string;
}

export interface AccountEnforcementState {
  checked: boolean;
  isBanned: boolean;
  banReason: string | null;
  bannedUntil: string | null;
  restrictedFeatures: UserRestrictedFeatures;
}

export const DEFAULT_SITE_CONTROL_SETTINGS: SiteControlSettings = {
  id: 'global',
  maintenance_global: false,
  maintenance_message_ar: 'المنصة تخضع حالياً لتحديث تقني سريع، نعود خلال دقائق.',
  maintenance_sections: [],
  hidden_solar_orbs: [],
  disabled_studios: [],
  featured_items: [],
  wheel_hud_style: 'transparent',
  updated_at: null,
  updated_by: null,
};

export const AI_STUDIO_CATALOG_META: readonly {
  id: StudioConfigId;
  titleAr: string;
  subtitleAr: string;
  orbId: string;
}[] = [
  {
    id: 'aiImages',
    titleAr: 'استوديو الصور الذكي',
    subtitleAr: 'توليد وتعديل الصور والمختبرات الإبداعية',
    orbId: 'ai-images',
  },
  {
    id: 'photoLab',
    titleAr: 'استوديو PhotoLab',
    subtitleAr: 'محرر الصور الاحترافي PhotoCraft وأدوات الذكاء الاصطناعي السبع',
    orbId: 'photo-lab',
  },
  {
    id: 'aiVideo',
    titleAr: 'استوديو الفيديو السينمائي',
    subtitleAr: 'توليد وتحريك الفيديو بالذكاء الاصطناعي',
    orbId: 'ai-video',
  },
  {
    id: 'voiceCloning',
    titleAr: 'استوديو استنساخ الصوت',
    subtitleAr: 'استنساخ الأصوات والشخصيات الصوتية',
    orbId: 'voice-cloning',
  },
  {
    id: 'vocalRemover',
    titleAr: 'استوديو فصل وتنقية الصوت',
    subtitleAr: 'فصل الغناء والمسارات وتنظيف البودكاست والماسترينغ (Win95)',
    orbId: 'vocal-remover',
  },
  {
    id: 'aiMusic',
    titleAr: 'استوديو التأليف الموسيقي',
    subtitleAr: 'توليد الأغاني والألحان والغناء الذكي',
    orbId: 'ai-music',
  },
  {
    id: 'aiStyleLab',
    titleAr: 'مختبر الهوية والأزياء',
    subtitleAr: 'تجربة الملابس والشعر والأساليب البصرية',
    orbId: 'ai-style-lab',
  },
] as const;

export const MAINTENANCE_SECTION_OPTIONS: readonly { id: string; labelAr: string }[] = [
  { id: 'cinema', labelAr: 'السينما (الأفلام والمسلسلات)' },
  { id: 'anime', labelAr: 'الأنمي' },
  { id: 'cartoon', labelAr: 'الكرتون' },
  { id: 'music', labelAr: 'الموسيقى NL Music' },
  { id: 'games', labelAr: 'الألعاب' },
  { id: 'tv', labelAr: 'التلفزيون NL TV' },
  { id: 'quran', labelAr: 'القرآن الكريم' },
  { id: 'manga', labelAr: 'المانجا والويب-تون' },
  { id: 'poetry', labelAr: 'الشعر والقصائد' },
  { id: 'art', labelAr: 'منظومة الفنون' },
  { id: 'room', labelAr: 'الغرفة Room' },
  { id: 'chat', labelAr: 'المحادثة الذكية' },
  { id: 'aiImages', labelAr: 'استوديو الصور AI' },
  { id: 'photoLab', labelAr: 'استوديو PhotoLab' },
  { id: 'aiVideo', labelAr: 'استوديو الفيديو AI' },
  { id: 'voiceCloning', labelAr: 'استنساخ الصوت AI' },
  { id: 'vocalRemover', labelAr: 'فصل وتنقية الصوت AI (Vocal Remover)' },
  { id: 'aiMusic', labelAr: 'الموسيقى الذكية AI' },
  { id: 'aiStyleLab', labelAr: 'مختبر الأزياء AI' },
  ...CRAFT_SUITE_APPS.map((app) => ({
    id: app.pageId,
    labelAr: `${app.labelAr} (${app.label})`,
  })),
] as const;

/** Safe URL validator blocking javascript:, data:, vbscript: schemes. */
export function sanitizeSafeHref(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
