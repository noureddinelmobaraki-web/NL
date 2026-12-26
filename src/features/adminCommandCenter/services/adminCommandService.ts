/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Centralized Supabase service layer for the `/admin` NL Command Center.
 * Uses parameterized Supabase RPCs & query builders with graceful fallbacks.
 */

import { supabase } from '../../../config/supabase';
import { invalidateProfile } from '../../accounts/profileCache';
import { normalizeCoverPlaylist } from '../../account/utils/coverPlaylistTypes';
import { purgeEdgeCacheTags } from '../../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  type ProfileBroadcastPatch,
} from '../../../utils/nlBroadcastSync';
import { VALID_STUDIO_IDS, type StudioConfigId } from '../../studioAdmin/studioAdminTypes';
import {
  DEFAULT_SITE_CONTROL_SETTINGS,
  WHEEL_HUD_INVERT_SENTINEL,
  sanitizeSafeHref,
  type AdminProfileUpdateInput,
  type AdminUserRestrictionsInput,
  type AnnouncementSeverity,
  type FeaturedSiteItem,
  type FullAdminUser,
  type LiveErrorLog,
  type SiteAnnouncement,
  type SiteAnnouncementDraft,
  type SiteControlSettings,
  type UserRestrictedFeatures,
  type WheelHudStyle,
} from '../types/adminCommandCenter.types';

const VALID_SEVERITIES: readonly AnnouncementSeverity[] = [
  'info',
  'success',
  'warning',
  'urgent',
];

const ADMIN_QUERY_MAX_LIMIT = 150;

const ANNOUNCEMENT_COLUMNS =
  'id, title_ar, body_ar, severity, cta_label_ar, cta_url, target_user_id, is_active, dismissible, starts_at, ends_at, created_at, updated_at';
const SITE_CONTROL_COLUMNS =
  'id, maintenance_global, maintenance_message_ar, maintenance_sections, hidden_solar_orbs, disabled_studios, featured_items, updated_at, updated_by';
const ERROR_LOG_COLUMNS =
  'id, log_type, source, action, message, actor_email, target_id, metadata, created_at';

const listUsersFullInFlight = new Map<string, Promise<FullAdminUser[]>>();

function clampAdminLimit(limit: number | undefined, fallback: number): number {
  const raw = typeof limit === 'number' && Number.isFinite(limit) ? Math.floor(limit) : fallback;
  return Math.max(1, Math.min(ADMIN_QUERY_MAX_LIMIT, raw));
}

function parseRestrictedFeatures(raw: unknown): UserRestrictedFeatures {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  return {
    ...(obj.aiStudios ? { aiStudios: true } : {}),
    ...(obj.chat ? { chat: true } : {}),
    ...(obj.reviews ? { reviews: true } : {}),
    ...(obj.lists ? { lists: true } : {}),
    ...(obj.uploads ? { uploads: true } : {}),
    ...(obj.profileEdit ? { profileEdit: true } : {}),
  };
}

function normalizeFullUser(row: Record<string, unknown>): FullAdminUser {
  return {
    id: String(row.id ?? ''),
    email: String(row.email ?? ''),
    display_name: typeof row.display_name === 'string' ? row.display_name : null,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    avatar_archive_path:
      typeof row.avatar_archive_path === 'string' ? row.avatar_archive_path : null,
    cover_url: typeof row.cover_url === 'string' ? row.cover_url : null,
    cover_archive_path:
      typeof row.cover_archive_path === 'string' ? row.cover_archive_path : null,
    cover_playlist: normalizeCoverPlaylist(row.cover_playlist),
    bio: typeof row.bio === 'string' ? row.bio : null,
    frame: typeof row.frame === 'string' ? row.frame : 'none',
    role: typeof row.role === 'string' ? row.role : null,
    badge: typeof row.badge === 'string' ? row.badge : null,
    admin_note: typeof row.admin_note === 'string' ? row.admin_note : null,
    admin_note_updated_at:
      typeof row.admin_note_updated_at === 'string' ? row.admin_note_updated_at : null,
    theme_song_id: typeof row.theme_song_id === 'string' ? row.theme_song_id : null,
    theme_song_meta:
      row.theme_song_meta && typeof row.theme_song_meta === 'object'
        ? (row.theme_song_meta as Record<string, unknown>)
        : null,
    is_banned: Boolean(row.is_banned),
    ban_reason: typeof row.ban_reason === 'string' ? row.ban_reason : null,
    banned_until: typeof row.banned_until === 'string' ? row.banned_until : null,
    restricted_features: parseRestrictedFeatures(row.restricted_features),
    created_at: String(row.created_at ?? new Date().toISOString()),
    last_sign_in_at: typeof row.last_sign_in_at === 'string' ? row.last_sign_in_at : null,
    song_favorites: Number(row.song_favorites ?? 0) || 0,
    movie_favorites: Number(row.movie_favorites ?? 0) || 0,
    watched: Number(row.watched ?? 0) || 0,
    watchlist: Number(row.watchlist ?? 0) || 0,
    playlists: Number(row.playlists ?? 0) || 0,
  };
}

function normalizeAnnouncement(row: Record<string, unknown>): SiteAnnouncement {
  const sevRaw = String(row.severity ?? 'info') as AnnouncementSeverity;
  const severity: AnnouncementSeverity = VALID_SEVERITIES.includes(sevRaw) ? sevRaw : 'info';
  return {
    id: String(row.id ?? ''),
    title_ar: String(row.title_ar ?? row.title ?? ''),
    body_ar: String(row.body_ar ?? row.body ?? ''),
    severity,
    cta_label_ar: typeof row.cta_label_ar === 'string' ? row.cta_label_ar : null,
    cta_url: sanitizeSafeHref(typeof row.cta_url === 'string' ? row.cta_url : null),
    target_user_id: typeof row.target_user_id === 'string' ? row.target_user_id : null,
    is_active: row.is_active !== false,
    dismissible: row.dismissible !== false,
    starts_at: typeof row.starts_at === 'string' ? row.starts_at : null,
    ends_at: typeof row.ends_at === 'string' ? row.ends_at : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

function normalizeSiteControl(raw: Record<string, unknown> | null): SiteControlSettings {
  if (!raw) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  const rawSections = Array.isArray(raw.maintenance_sections)
    ? raw.maintenance_sections.map((s) => String(s)).filter(Boolean)
    : [];
  const rawHiddenOrbs = Array.isArray(raw.hidden_solar_orbs)
    ? raw.hidden_solar_orbs.map((s) => String(s)).filter(Boolean)
    : [];
  const wheelHudStyle: WheelHudStyle = rawHiddenOrbs.includes(WHEEL_HUD_INVERT_SENTINEL)
    ? 'invert'
    : 'transparent';
  const cleanHiddenOrbs = rawHiddenOrbs.filter((s) => !s.startsWith('__ui:'));
  const rawDisabledStudios = Array.isArray(raw.disabled_studios)
    ? raw.disabled_studios
        .map((s) => String(s))
        .filter((s): s is StudioConfigId => (VALID_STUDIO_IDS as readonly string[]).includes(s))
    : [];
  const rawFeatured = Array.isArray(raw.featured_items)
    ? (raw.featured_items as Record<string, unknown>[]).map((item, idx): FeaturedSiteItem => ({
        id: String(item.id ?? `feat-${idx + 1}`),
        title_ar: String(item.title_ar ?? ''),
        subtitle_ar: typeof item.subtitle_ar === 'string' ? item.subtitle_ar : '',
        section: String(item.section ?? 'home'),
        route_url: sanitizeSafeHref(typeof item.route_url === 'string' ? item.route_url : '/') ?? '/',
        badge_ar: typeof item.badge_ar === 'string' ? item.badge_ar : '',
        priority: Number(item.priority ?? idx + 1) || idx + 1,
        active: item.active !== false,
      }))
    : [];

  return {
    id: String(raw.id ?? 'global'),
    maintenance_global: Boolean(raw.maintenance_global),
    maintenance_message_ar:
      typeof raw.maintenance_message_ar === 'string' && raw.maintenance_message_ar.trim()
        ? raw.maintenance_message_ar
        : DEFAULT_SITE_CONTROL_SETTINGS.maintenance_message_ar,
    maintenance_sections: rawSections,
    hidden_solar_orbs: cleanHiddenOrbs,
    disabled_studios: rawDisabledStudios,
    featured_items: rawFeatured,
    wheel_hud_style: wheelHudStyle,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null,
    updated_by: typeof raw.updated_by === 'string' ? raw.updated_by : null,
  };
}

function normalizeLogRow(row: Record<string, unknown>): LiveErrorLog {
  const rawType = String(row.log_type ?? row.level ?? 'error').toLowerCase();
  const log_type: LiveErrorLog['log_type'] =
    rawType === 'audit' || rawType === 'warning' || rawType === 'security' ? rawType : 'error';
  return {
    id: String(row.id ?? `${Date.now()}-${Math.random()}`),
    log_type,
    source: String(row.source ?? 'system'),
    action: String(row.action ?? 'event'),
    message: String(row.message ?? row.detail ?? ''),
    actor_email: typeof row.actor_email === 'string' ? row.actor_email : null,
    target_id: typeof row.target_id === 'string' ? row.target_id : null,
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

/* ==================== Users Management RPCs ==================== */

export interface ListUsersFullOptions {
  limit?: number;
  offset?: number;
}

export async function listUsersFull(
  options?: ListUsersFullOptions,
): Promise<FullAdminUser[]> {
  const safeLimit = clampAdminLimit(options?.limit, ADMIN_QUERY_MAX_LIMIT);
  const safeOffset = Math.max(0, Math.floor(options?.offset ?? 0));
  const flightKey = `${safeOffset}:${safeLimit}`;
  const existing = listUsersFullInFlight.get(flightKey);
  if (existing) return existing;

  const task = (async (): Promise<FullAdminUser[]> => {
    const rpcQuery =
      safeOffset > 0
        ? supabase
            .rpc('admin_list_users_full')
            .range(safeOffset, safeOffset + safeLimit - 1)
            .limit(safeLimit)
        : supabase.rpc('admin_list_users_full').limit(safeLimit);

    const { data, error } = await rpcQuery;
    if (!error && Array.isArray(data)) {
      const rawRows = (data as Record<string, unknown>[]).slice(0, safeLimit);
      const missingProfileFields =
        rawRows.length > 0 &&
        rawRows.some(
          (r) =>
            !('cover_url' in r) ||
            !('cover_playlist' in r) ||
            !('avatar_archive_path' in r),
        );
      if (missingProfileFields) {
        const userIds = rawRows
          .map((r) => String(r.id ?? ''))
          .filter(Boolean)
          .slice(0, safeLimit);
        if (userIds.length > 0) {
          try {
            const { data: coverRows } = await supabase
              .from('profiles')
              .select('id, avatar_url, avatar_archive_path, cover_url, cover_archive_path, cover_playlist')
              .in('id', userIds)
              .limit(safeLimit);
            if (Array.isArray(coverRows) && coverRows.length > 0) {
              const coverById = new Map<string, Record<string, unknown>>();
              for (const row of coverRows as Record<string, unknown>[]) {
                coverById.set(String(row.id), row);
              }
              return rawRows.map((r) => {
                const extra = coverById.get(String(r.id ?? ''));
                return normalizeFullUser(extra ? { ...r, ...extra } : r);
              });
            }
          } catch {
            // Non-fatal fallback
          }
        }
      }
      return rawRows.map(normalizeFullUser);
    }

    // Graceful fallback to legacy view + profiles columns if SQL migration is partially applied
    const viewQuery =
      safeOffset > 0
        ? supabase
            .rpc('admin_get_user_list')
            .range(safeOffset, safeOffset + safeLimit - 1)
            .limit(safeLimit)
        : supabase.rpc('admin_get_user_list').limit(safeLimit);

    const profilesQuery =
      safeOffset > 0
        ? supabase
            .from('profiles')
            .select(
              'id,display_name,avatar_url,cover_url,cover_archive_path,cover_playlist,bio,frame,role,badge,admin_note,theme_song_id,is_banned,ban_reason,banned_until,restricted_features,avatar_archive_path',
            )
            .range(safeOffset, safeOffset + safeLimit - 1)
            .limit(safeLimit)
        : supabase
            .from('profiles')
            .select(
              'id,display_name,avatar_url,cover_url,cover_archive_path,cover_playlist,bio,frame,role,badge,admin_note,theme_song_id,is_banned,ban_reason,banned_until,restricted_features,avatar_archive_path',
            )
            .limit(safeLimit);

    const [viewRes, profRes] = await Promise.all([viewQuery, profilesQuery]);

    if (viewRes.error && profRes.error) {
      throw new Error(error?.message || viewRes.error.message || 'تعذر تحميل قائمة المستخدمين.');
    }

    const profileById = new Map<string, Record<string, unknown>>();
    for (const p of (profRes.data ?? []) as Record<string, unknown>[]) {
      profileById.set(String(p.id), p);
    }

    const rows = ((viewRes.data ?? []) as Record<string, unknown>[])
      .slice(0, safeLimit)
      .map((u) => {
        const extra = profileById.get(String(u.id)) ?? {};
        return normalizeFullUser({ ...u, ...extra });
      });

    return rows;
  })().finally(() => {
    listUsersFullInFlight.delete(flightKey);
  });

  listUsersFullInFlight.set(flightKey, task);
  return task;
}

export async function setAdminUserAvatar(input: {
  targetUserId: string;
  avatar_url: string | null;
  avatar_archive_path?: string | null;
  avatar_thumbhash?: string | null;
  clear_avatar?: boolean;
}): Promise<void> {
  const shouldClear = Boolean(input.clear_avatar);
  const { error } = await supabase.rpc('admin_set_profile_avatar', {
    target: input.targetUserId,
    p_avatar_url: shouldClear ? null : input.avatar_url,
    p_avatar_archive_path: shouldClear ? null : (input.avatar_archive_path ?? null),
    p_clear_avatar: shouldClear,
  });

  if (error) {
    throw new Error(error.message);
  }

  try {
    await supabase
      .from('profiles')
      .update({
        avatar_thumbhash: shouldClear ? null : (input.avatar_thumbhash ?? null),
      })
      .eq('id', input.targetUserId);
  } catch {
    // Non-fatal fallback if column is unavailable
  }

  invalidateProfile(input.targetUserId);
  void purgeEdgeCacheTags(['accounts', `profile:${input.targetUserId}`]);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId: input.targetUserId,
    patch: {
      avatar_url: shouldClear ? null : input.avatar_url,
      avatar_thumbhash: shouldClear ? null : (input.avatar_thumbhash ?? null),
    },
  });
  void logAdminAuditEvent({
    source: 'admin_users',
    action: shouldClear ? 'clear_avatar' : 'set_avatar',
    message: shouldClear
      ? `إزالة صورة البروفايل للمستخدم (${input.targetUserId})`
      : `تحديث صورة البروفايل للمستخدم (${input.targetUserId})`,
    targetId: input.targetUserId,
  });
}

export async function updateAdminUserProfile(input: AdminProfileUpdateInput): Promise<void> {
  const shouldClearAvatar = Boolean(input.clear_avatar ?? input.avatar_url === '');
  const { error } = await supabase.rpc('admin_update_profile', {
    target: input.targetUserId,
    p_display_name: input.display_name ?? null,
    p_bio: input.clear_bio ? null : (input.bio ?? null),
    p_avatar_url: shouldClearAvatar ? null : (input.avatar_url ?? null),
    p_frame: input.frame ?? null,
    p_role: input.clear_role ? null : (input.role ?? null),
    p_badge: input.clear_badge ? null : (input.badge ?? null),
    p_admin_note: input.clear_admin_note ? null : (input.admin_note ?? null),
    p_avatar_archive_path: shouldClearAvatar ? null : (input.avatar_archive_path ?? null),
    p_clear_avatar: shouldClearAvatar,
    p_clear_role: Boolean(input.clear_role),
    p_clear_badge: Boolean(input.clear_badge),
    p_clear_bio: Boolean(input.clear_bio),
    p_clear_admin_note: Boolean(input.clear_admin_note),
  });

  if (error) {
    throw new Error(error.message);
  }

  invalidateProfile(input.targetUserId);
  void purgeEdgeCacheTags(['accounts', `profile:${input.targetUserId}`]);
  const patch: ProfileBroadcastPatch = {};
  if (input.display_name !== undefined) patch.display_name = input.display_name;
  if (input.clear_bio) patch.bio = null;
  else if (input.bio !== undefined) patch.bio = input.bio;
  if (shouldClearAvatar) {
    patch.avatar_url = null;
    patch.avatar_thumbhash = null;
  } else if (input.avatar_url !== undefined) {
    patch.avatar_url = input.avatar_url;
  }
  if (input.frame !== undefined) patch.frame = input.frame;
  if (input.clear_role) patch.role = null;
  else if (input.role !== undefined) patch.role = input.role;
  if (input.clear_badge) patch.badge = null;
  else if (input.badge !== undefined) patch.badge = input.badge;
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId: input.targetUserId,
    patch,
  });
  void logAdminAuditEvent({
    source: 'admin_users',
    action: 'update_profile',
    message: `تحديث بيانات الحساب (${input.display_name || input.targetUserId})`,
    targetId: input.targetUserId,
  });
}

export async function setAdminUserRestrictions(input: AdminUserRestrictionsInput): Promise<void> {
  const { error } = await supabase.rpc('admin_set_user_restrictions', {
    p_user_id: input.targetUserId,
    p_is_banned: input.is_banned,
    p_ban_reason: input.ban_reason?.trim() || null,
    p_banned_until: input.banned_until || null,
    p_restricted_features: input.restricted_features,
  });

  if (error) {
    // Fallback to direct update if RPC signature differs
    const { error: updateErr } = await supabase
      .from('profiles')
      .update({
        is_banned: input.is_banned,
        ban_reason: input.ban_reason?.trim() || null,
        banned_until: input.banned_until || null,
        restricted_features: input.restricted_features,
      })
      .eq('id', input.targetUserId);
    if (updateErr) {
      throw new Error(updateErr.message || error.message);
    }
  }

  invalidateProfile(input.targetUserId);
  void logAdminAuditEvent({
    source: 'admin_users',
    action: input.is_banned ? 'ban_user' : 'update_restrictions',
    message: input.is_banned
      ? `حظر المستخدم ${input.targetUserId}${input.ban_reason ? `: ${input.ban_reason}` : ''}`
      : `تحديث قيود الصلاحيات للمستخدم ${input.targetUserId}`,
    targetId: input.targetUserId,
  });
}

export async function clearAdminUserThemeSong(targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_clear_user_theme_song', {
    p_user_id: targetUserId,
  });
  if (error) {
    const { error: fallbackErr } = await supabase.rpc('admin_clear_theme_song', {
      target: targetUserId,
    });
    if (fallbackErr) {
      throw new Error(fallbackErr.message || error.message);
    }
  }
  invalidateProfile(targetUserId);
  void logAdminAuditEvent({
    source: 'admin_users',
    action: 'clear_theme_song',
    message: `إزالة أغنية البروفايل للمستخدم ${targetUserId}`,
    targetId: targetUserId,
  });
}

export async function deleteAdminUserPermanent(targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_user', {
    target: targetUserId,
    p_purge_auth: true,
  });
  if (error) {
    throw new Error(error.message);
  }
  invalidateProfile(targetUserId);
  void purgeEdgeCacheTags(['accounts', `profile:${targetUserId}`]);
  void logAdminAuditEvent({
    source: 'admin_users',
    action: 'delete_user',
    message: `حذف نهائي للمستخدم ${targetUserId}`,
    targetId: targetUserId,
  });
}

/* ==================== Announcements CRUD ==================== */

export async function fetchAllAnnouncements(limit = 50): Promise<SiteAnnouncement[]> {
  const safeLimit = clampAdminLimit(limit, 50);
  const { data, error } = await supabase
    .from('nl_site_announcements')
    .select(ANNOUNCEMENT_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(safeLimit);
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as Record<string, unknown>[]).map(normalizeAnnouncement);
}

export async function fetchActiveAnnouncementsForUser(
  userId?: string | null,
): Promise<SiteAnnouncement[]> {
  try {
    const { data, error } = await supabase
      .from('nl_site_announcements')
      .select(ANNOUNCEMENT_COLUMNS)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(5);
    if (error || !Array.isArray(data)) return [];
    const now = Date.now();
    return (data as Record<string, unknown>[])
      .map(normalizeAnnouncement)
      .filter((row) => {
        if (row.target_user_id && row.target_user_id !== userId) return false;
        if (row.starts_at) {
          const startMs = Date.parse(row.starts_at);
          if (Number.isFinite(startMs) && startMs > now) return false;
        }
        if (row.ends_at) {
          const endMs = Date.parse(row.ends_at);
          if (Number.isFinite(endMs) && endMs < now) return false;
        }
        return Boolean(row.title_ar.trim() || row.body_ar.trim());
      });
  } catch {
    return [];
  }
}

export async function saveAnnouncement(draft: SiteAnnouncementDraft): Promise<SiteAnnouncement> {
  const safeCtaUrl = sanitizeSafeHref(draft.cta_url);
  const payload = {
    title_ar: draft.title_ar.trim().slice(0, 140),
    body_ar: draft.body_ar.trim().slice(0, 600),
    severity: VALID_SEVERITIES.includes(draft.severity) ? draft.severity : 'info',
    cta_label_ar: draft.cta_label_ar?.trim().slice(0, 60) || null,
    cta_url: safeCtaUrl,
    target_user_id: draft.target_user_id?.trim() || null,
    is_active: Boolean(draft.is_active),
    dismissible: draft.dismissible !== false,
    starts_at: draft.starts_at || null,
    ends_at: draft.ends_at || null,
  };

  if (draft.id) {
    const { data, error } = await supabase
      .from('nl_site_announcements')
      .update(payload)
      .eq('id', draft.id)
      .select(ANNOUNCEMENT_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    void logAdminAuditEvent({
      source: 'broadcast',
      action: 'update_announcement',
      message: `تحديث إعلان: ${payload.title_ar}`,
      targetId: draft.id,
    });
    return normalizeAnnouncement(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from('nl_site_announcements')
    .insert(payload)
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  void logAdminAuditEvent({
    source: 'broadcast',
    action: 'create_announcement',
    message: `نشر إعلان جديد: ${payload.title_ar}`,
    targetId: String((data as Record<string, unknown>)?.id ?? ''),
  });
  return normalizeAnnouncement(data as Record<string, unknown>);
}

export async function toggleAnnouncementActive(id: string, nextActive: boolean): Promise<void> {
  const { error } = await supabase
    .from('nl_site_announcements')
    .update({ is_active: nextActive })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const { error } = await supabase.from('nl_site_announcements').delete().eq('id', id);
  if (error) throw new Error(error.message);
  void logAdminAuditEvent({
    source: 'broadcast',
    action: 'delete_announcement',
    message: `حذف إعلان (${id})`,
    targetId: id,
  });
}

/* ==================== Site Control Settings ==================== */

export async function fetchSiteControlSettings(): Promise<SiteControlSettings> {
  try {
    const { data, error } = await supabase
      .from('nl_site_control_settings')
      .select(SITE_CONTROL_COLUMNS)
      .eq('id', 'global')
      .maybeSingle();
    if (error || !data) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
    return normalizeSiteControl(data as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  }
}

export async function saveSiteControlSettings(
  settings: SiteControlSettings,
  actorEmail?: string | null,
): Promise<SiteControlSettings> {
  const sanitizedFeatured = settings.featured_items.map((item, idx) => ({
    ...item,
    title_ar: item.title_ar.trim().slice(0, 120),
    subtitle_ar: (item.subtitle_ar ?? '').trim().slice(0, 180),
    route_url: sanitizeSafeHref(item.route_url) ?? '/',
    priority: Number.isFinite(item.priority) ? item.priority : idx + 1,
  }));

  const cleanHiddenOrbs = Array.from(
    new Set(settings.hidden_solar_orbs.filter((s) => s && !s.startsWith('__ui:'))),
  );
  const wireHiddenOrbs =
    settings.wheel_hud_style === 'invert'
      ? [...cleanHiddenOrbs, WHEEL_HUD_INVERT_SENTINEL]
      : cleanHiddenOrbs;

  const row = {
    id: 'global',
    maintenance_global: Boolean(settings.maintenance_global),
    maintenance_message_ar:
      settings.maintenance_message_ar.trim().slice(0, 360) ||
      DEFAULT_SITE_CONTROL_SETTINGS.maintenance_message_ar,
    maintenance_sections: Array.from(new Set(settings.maintenance_sections)),
    hidden_solar_orbs: wireHiddenOrbs,
    disabled_studios: Array.from(new Set(settings.disabled_studios)),
    featured_items: sanitizedFeatured,
    updated_at: new Date().toISOString(),
    ...(actorEmail ? { updated_by: actorEmail } : {}),
  };

  const { data, error } = await supabase
    .from('nl_site_control_settings')
    .upsert(row, { onConflict: 'id' })
    .select(SITE_CONTROL_COLUMNS)
    .single();
  if (error) throw new Error(error.message);

  void purgeEdgeCacheTags(['site-control']);
  void logAdminAuditEvent({
    source: 'site_control',
    action: 'update_settings',
    message: `حفظ إعدادات التحكم بالموقع (صيانة عامة: ${row.maintenance_global ? 'مفعّلة' : 'متوقفة'} · كواكب مخفية: ${cleanHiddenOrbs.length} · أزرار العجلة: ${settings.wheel_hud_style === 'invert' ? 'عكس بصري' : 'شفاف خفيف'})`,
    actorEmail,
  });

  return normalizeSiteControl((data as Record<string, unknown>) ?? row);
}

/* ==================== Live Error & Audit Logs ==================== */

export async function fetchLiveErrorLogs(limit = 60): Promise<LiveErrorLog[]> {
  const safeLimit = clampAdminLimit(limit, 60);
  const { data, error } = await supabase
    .from('nl_live_error_logs')
    .select(ERROR_LOG_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(safeLimit);
  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as Record<string, unknown>[]).map(normalizeLogRow);
}

export async function logAdminAuditEvent(params: {
  logType?: LiveErrorLog['log_type'];
  source: string;
  action: string;
  message: string;
  actorEmail?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await supabase.from('nl_live_error_logs').insert({
      log_type: params.logType ?? 'audit',
      source: params.source.slice(0, 80),
      action: params.action.slice(0, 80),
      message: params.message.slice(0, 500),
      actor_email: params.actorEmail ?? null,
      target_id: params.targetId ?? null,
      metadata: params.metadata ?? null,
    });
  } catch {
    /* non-fatal audit logging */
  }
}

export async function clearLiveErrorLogs(filterType?: LiveErrorLog['log_type'] | 'all'): Promise<void> {
  let query = supabase.from('nl_live_error_logs').delete();
  if (filterType && filterType !== 'all') {
    query = query.eq('log_type', filterType);
  } else {
    query = query.neq('id', '00000000-0000-0000-0000-000000000000');
  }
  const { error } = await query;
  if (error) throw new Error(error.message);
}
