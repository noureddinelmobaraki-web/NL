/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Verified Multi-User Bulk Actions Runner with bounded concurrency (2),
 * AbortSignal cancellation, owner-admin self-protection, per-user result ledger,
 * and single summary audit logging. Uses ONLY existing verified service functions.
 */

import { isAdmin } from '../../../../config/admin';
import { BADGE_OPTIONS, parseBadges } from '../../../account/roleBadge';
import {
  clearAdminUserThemeSong,
  logAdminAuditEvent,
  saveAnnouncement,
  setAdminUserRestrictions,
  updateAdminUserProfile,
} from '../../services/adminCommandService';
import type {
  AnnouncementSeverity,
  FullAdminUser,
  UserRestrictedFeatures,
} from '../../types/adminCommandCenter.types';
import { RESTRICTION_FIELDS } from './restrictionFields';

export type BulkActionKind =
  | 'ban'
  | 'unban'
  | 'restrictions'
  | 'profilePatch'
  | 'clearThemeSong'
  | 'targetedAnnouncement';

export type BulkActionPayload =
  | { kind: 'ban'; banReason: string; bannedUntil: string }
  | { kind: 'unban' }
  | {
      kind: 'restrictions';
      mode: 'add' | 'remove' | 'replace';
      features: UserRestrictedFeatures;
    }
  | {
      kind: 'profilePatch';
      roleMode: 'unchanged' | 'set' | 'clear';
      role: string;
      badgeMode: 'unchanged' | 'add' | 'remove' | 'replace';
      badges: string[];
      noteMode: 'unchanged' | 'set' | 'clear';
      adminNote: string;
    }
  | { kind: 'clearThemeSong' }
  | {
      kind: 'targetedAnnouncement';
      titleAr: string;
      bodyAr: string;
      severity: AnnouncementSeverity;
      dismissible: boolean;
    };

export type BulkItemStatus = 'pending' | 'running' | 'success' | 'skipped' | 'error';

export interface BulkLedgerEntry {
  userId: string;
  label: string;
  email: string;
  status: BulkItemStatus;
  message?: string;
}

export interface RunBulkActionOptions {
  users: FullAdminUser[];
  payload: BulkActionPayload;
  currentAdminUserId: string | null;
  adminEmail: string;
  signal?: AbortSignal;
  onUpdate: (entries: BulkLedgerEntry[]) => void;
}

const BULK_CONCURRENCY = 2;

function mergeRestrictedFeatures(
  existing: UserRestrictedFeatures,
  mode: 'add' | 'remove' | 'replace',
  delta: UserRestrictedFeatures,
): UserRestrictedFeatures {
  if (mode === 'replace') {
    return { ...delta };
  }
  const next: UserRestrictedFeatures = { ...existing };
  for (const field of RESTRICTION_FIELDS) {
    if (!delta[field.key]) continue;
    if (mode === 'add') {
      next[field.key] = true;
    } else {
      delete next[field.key];
    }
  }
  return next;
}

function computeNextBadges(
  existingRaw: string | null,
  mode: 'unchanged' | 'add' | 'remove' | 'replace',
  selected: string[],
): string | null {
  if (mode === 'unchanged') return existingRaw;
  const current = parseBadges(existingRaw);
  const nextSet = new Set<string>(mode === 'replace' ? selected : current);
  if (mode === 'add') {
    selected.forEach((b) => nextSet.add(b));
  } else if (mode === 'remove') {
    selected.forEach((b) => nextSet.delete(b));
  }
  const ordered = BADGE_OPTIONS.filter((b) => nextSet.has(b));
  return ordered.length > 0 ? ordered.join(',') : null;
}

async function applyToSingleUser(
  user: FullAdminUser,
  payload: BulkActionPayload,
  currentAdminUserId: string | null,
): Promise<{ status: 'success' | 'skipped'; message?: string }> {
  const isProtected =
    (Boolean(currentAdminUserId) && user.id === currentAdminUserId) || isAdmin(user.email);

  if ((payload.kind === 'ban' || payload.kind === 'restrictions') && isProtected) {
    return {
      status: 'skipped',
      message: 'لا يمكن تطبيق هذا الإجراء على حساب المشرف الرئيسي',
    };
  }

  switch (payload.kind) {
    case 'ban': {
      const isoUntil = payload.bannedUntil ? new Date(payload.bannedUntil).toISOString() : null;
      await setAdminUserRestrictions({
        targetUserId: user.id,
        is_banned: true,
        ban_reason: payload.banReason.trim() || null,
        banned_until: isoUntil,
        restricted_features: { ...(user.restricted_features || {}) },
      });
      return { status: 'success', message: 'تم الحظر' };
    }
    case 'unban': {
      await setAdminUserRestrictions({
        targetUserId: user.id,
        is_banned: false,
        ban_reason: null,
        banned_until: null,
        restricted_features: { ...(user.restricted_features || {}) },
      });
      return { status: 'success', message: 'تم فك الحظر' };
    }
    case 'restrictions': {
      const nextFeatures = mergeRestrictedFeatures(
        user.restricted_features || {},
        payload.mode,
        payload.features,
      );
      await setAdminUserRestrictions({
        targetUserId: user.id,
        is_banned: Boolean(user.is_banned),
        ban_reason: user.is_banned ? user.ban_reason : null,
        banned_until: user.is_banned ? user.banned_until : null,
        restricted_features: nextFeatures,
      });
      return { status: 'success', message: 'تم تحديث القيود' };
    }
    case 'profilePatch': {
      const nextRole =
        payload.roleMode === 'unchanged'
          ? user.role
          : payload.roleMode === 'clear'
            ? null
            : payload.role || null;
      const nextBadge = computeNextBadges(user.badge, payload.badgeMode, payload.badges);
      const nextNote =
        payload.noteMode === 'unchanged'
          ? user.admin_note
          : payload.noteMode === 'clear'
            ? null
            : payload.adminNote.trim() || null;

      await updateAdminUserProfile({
        targetUserId: user.id,
        display_name: user.display_name,
        bio: user.bio,
        frame: user.frame || 'none',
        role: nextRole,
        badge: nextBadge,
        admin_note: nextNote,
        clear_role: nextRole === null,
        clear_badge: nextBadge === null,
        clear_bio: !user.bio,
        clear_admin_note: nextNote === null,
      });
      return { status: 'success', message: 'تم تحديث الملف' };
    }
    case 'clearThemeSong': {
      if (!user.theme_song_id) {
        return { status: 'skipped', message: 'لا توجد أغنية بروفايل معيّنة' };
      }
      await clearAdminUserThemeSong(user.id);
      return { status: 'success', message: 'تمت إزالة الأغنية' };
    }
    case 'targetedAnnouncement': {
      await saveAnnouncement({
        title_ar: payload.titleAr.trim(),
        body_ar: payload.bodyAr.trim(),
        severity: payload.severity,
        target_user_id: user.id,
        is_active: true,
        dismissible: payload.dismissible,
      });
      return { status: 'success', message: 'تم إرسال الإعلان الموجه' };
    }
  }
}

export async function runBulkUserAction(
  options: RunBulkActionOptions,
): Promise<BulkLedgerEntry[]> {
  const { users, payload, currentAdminUserId, adminEmail, signal, onUpdate } = options;
  const ledger: BulkLedgerEntry[] = users.map((u) => ({
    userId: u.id,
    label: u.display_name || u.email,
    email: u.email,
    status: 'pending',
  }));
  onUpdate([...ledger]);

  let cursor = 0;

  const worker = async () => {
    while (cursor < users.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const user = users[idx];
      if (!user) return;
      ledger[idx] = { ...ledger[idx], status: 'running', message: undefined };
      onUpdate([...ledger]);

      try {
        const res = await applyToSingleUser(user, payload, currentAdminUserId);
        ledger[idx] = { ...ledger[idx], status: res.status, message: res.message };
      } catch (err) {
        ledger[idx] = {
          ...ledger[idx],
          status: 'error',
          message: err instanceof Error ? err.message : 'فشل التنفيذ',
        };
      }
      onUpdate([...ledger]);
    }
  };

  const workerCount = Math.min(BULK_CONCURRENCY, Math.max(1, users.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  if (signal?.aborted) {
    for (let i = 0; i < ledger.length; i += 1) {
      if (ledger[i].status === 'pending') {
        ledger[i] = { ...ledger[i], status: 'skipped', message: 'تم الإلغاء' };
      }
    }
    onUpdate([...ledger]);
  }

  const okCount = ledger.filter((e) => e.status === 'success').length;
  const skippedCount = ledger.filter((e) => e.status === 'skipped').length;
  const errorCount = ledger.filter((e) => e.status === 'error').length;

  void logAdminAuditEvent({
    source: 'admin_users',
    action: `bulk_${payload.kind}`,
    actorEmail: adminEmail || null,
    message: `إجراء جماعي (${payload.kind}): الإجمالي ${users.length} · نجح ${okCount} · تخطي ${skippedCount} · فشل ${errorCount}`,
    metadata: {
      total: users.length,
      success: okCount,
      skipped: skippedCount,
      failed: errorCount,
    },
  });

  return ledger;
}
