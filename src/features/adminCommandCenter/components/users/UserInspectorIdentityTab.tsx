/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Identity & Media Tab inside the 360-Degree User Inspector Drawer.
 * Orchestrates avatar upload/replace/remove, HF avatar history strip,
 * cover/playlist manager, and profile metadata form.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { AvatarFrame } from '../../../account/components/AvatarFrame';
import { parseBadges } from '../../../account/roleBadge';
import {
  deleteAdminAvatarFile,
  deleteOldAvatarIfOwned,
  fetchAdminAvatarHistory,
  uploadAvatarBlob,
  type AvatarHistoryEntry,
} from '../../../account/utils/avatarStorage';
import {
  normalizeCoverPlaylist,
  type ProfileCoverPlaylist,
} from '../../../account/utils/coverPlaylistTypes';
import { centerCropToWebp } from '../../../account/utils/imageResize';
import {
  setAdminUserAvatar,
  updateAdminUserProfile,
} from '../../services/adminCommandService';
import { isR2MediaUrl } from '../../../../services/r2DirectUploadService';
import { evictMediaUrlFromSw } from '../../../../utils/nlBroadcastSync';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';
import { UserAvatarHistoryStrip } from './UserAvatarHistoryStrip';
import { UserCoverManagerCard } from './UserCoverManagerCard';
import { UserIdentityProfileForm } from './UserIdentityProfileForm';

export interface UserInspectorIdentityTabProps {
  user: FullAdminUser;
  adminEmail: string;
  onRefresh: () => void | Promise<void>;
  onFeedback: (notice: string | null, error: string | null) => void;
  onDirtyChange: (dirty: boolean) => void;
}

interface IdentityBaseline {
  displayName: string;
  bio: string;
  frame: string;
  role: string;
  badgesCsv: string;
  adminNote: string;
}

function buildIdentityBaseline(user: FullAdminUser): IdentityBaseline {
  return {
    displayName: user.display_name ?? '',
    bio: user.bio ?? '',
    frame: user.frame || 'none',
    role: user.role ?? '',
    badgesCsv: parseBadges(user.badge).join(','),
    adminNote: user.admin_note ?? '',
  };
}

function useUserAvatarMediaActions(params: {
  user: FullAdminUser;
  adminEmail: string;
  displayName: string;
  onRefresh: () => void | Promise<void>;
  onFeedback: (notice: string | null, error: string | null) => void;
}) {
  const { user, adminEmail, displayName, onRefresh, onFeedback } = params;
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatar_url ?? null);
  const [avatarArchivePath, setAvatarArchivePath] = useState<string | null>(
    user.avatar_archive_path ?? null,
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarHistory, setAvatarHistory] = useState<AvatarHistoryEntry[]>([]);
  const [avatarHistoryLoading, setAvatarHistoryLoading] = useState(false);
  const [avatarHistoryError, setAvatarHistoryError] = useState<string | null>(null);
  const [avatarActionPath, setAvatarActionPath] = useState<string | null>(null);
  const activeObjectUrlsRef = useRef<Set<string>>(new Set());

  const createTrackedPreviewUrl = useCallback((blob: Blob): string | null => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
    try {
      const url = URL.createObjectURL(blob);
      activeObjectUrlsRef.current.add(url);
      return url;
    } catch {
      return null;
    }
  }, []);

  const revokeTrackedPreviewUrl = useCallback((url: string | null) => {
    if (!url) return;
    activeObjectUrlsRef.current.delete(url);
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const registry = activeObjectUrlsRef.current;
    return () => {
      registry.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* ignore */
        }
      });
      registry.clear();
    };
  }, []);

  const loadAvatarHistory = useCallback(async () => {
    if (!adminEmail) return;
    setAvatarHistoryLoading(true);
    setAvatarHistoryError(null);
    try {
      const res = await fetchAdminAvatarHistory(user.id, adminEmail);
      setAvatarHistory(res.history);
    } catch (err) {
      setAvatarHistory([]);
      setAvatarHistoryError(
        err instanceof Error ? err.message : 'تعذر تحميل أرشيف صور البروفايل القديمة.',
      );
    } finally {
      setAvatarHistoryLoading(false);
    }
  }, [adminEmail, user.id]);

  useEffect(() => {
    setAvatarUrl(user.avatar_url ?? null);
    setAvatarArchivePath(user.avatar_archive_path ?? null);
    void loadAvatarHistory();
  }, [loadAvatarHistory, user.avatar_archive_path, user.avatar_url]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onFeedback(null, 'يرجى اختيار ملف صورة صالح.');
      return;
    }
    setUploadingAvatar(true);
    onFeedback(null, null);
    const prevUrl = avatarUrl;
    let optimisticUrl: string | null = null;
    try {
      const resizedBlob = await centerCropToWebp(file);
      optimisticUrl = createTrackedPreviewUrl(resizedBlob);
      if (optimisticUrl) setAvatarUrl(optimisticUrl);
      const { publicUrl, archivePath, thumbhash } = await uploadAvatarBlob(user.id, resizedBlob, {
        adminEmail: adminEmail || null,
        previousArchivePath: avatarArchivePath,
        displayName: displayName || user.display_name || null,
        email: user.email,
      });
      await setAdminUserAvatar({
        targetUserId: user.id,
        avatar_url: publicUrl,
        avatar_archive_path: archivePath,
        avatar_thumbhash: thumbhash ?? null,
        clear_avatar: false,
      });
      if (prevUrl && prevUrl !== publicUrl) {
        evictMediaUrlFromSw(prevUrl);
        await deleteOldAvatarIfOwned(prevUrl, { isAdminPurge: true });
      }
      setAvatarUrl(publicUrl);
      setAvatarArchivePath(archivePath);
      revokeTrackedPreviewUrl(optimisticUrl);
      onFeedback(
        isR2MediaUrl(publicUrl)
          ? 'تم رفع الصورة الجديدة إلى Cloudflare R2 CDN وتحديث البروفايل.'
          : 'تم رفع الصورة الجديدة وحفظ السابقة في أرشيف Hugging Face.',
        null,
      );
      void loadAvatarHistory();
      await onRefresh();
    } catch (err) {
      setAvatarUrl(prevUrl);
      revokeTrackedPreviewUrl(optimisticUrl);
      onFeedback(null, err instanceof Error ? err.message : 'تعذر رفع صورة البروفايل.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    onFeedback(null, null);
    try {
      const prevUrl = avatarUrl;
      await setAdminUserAvatar({
        targetUserId: user.id,
        avatar_url: null,
        avatar_archive_path: null,
        avatar_thumbhash: null,
        clear_avatar: true,
      });
      if (prevUrl) await deleteOldAvatarIfOwned(prevUrl, { isAdminPurge: true });
      setAvatarUrl(null);
      setAvatarArchivePath(null);
      onFeedback('تمت إزالة صورة البروفايل بنجاح.', null);
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حذف الصورة.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRestoreArchivedAvatar = async (entry: AvatarHistoryEntry) => {
    setAvatarActionPath(entry.path);
    onFeedback(null, null);
    try {
      const prevUrl = avatarUrl;
      await setAdminUserAvatar({
        targetUserId: user.id,
        avatar_url: entry.publicUrl,
        avatar_archive_path: entry.path,
        avatar_thumbhash: null,
        clear_avatar: false,
      });
      if (prevUrl && prevUrl !== entry.publicUrl) {
        evictMediaUrlFromSw(prevUrl);
        await deleteOldAvatarIfOwned(prevUrl, { isAdminPurge: true });
      }
      setAvatarUrl(entry.publicUrl);
      setAvatarArchivePath(entry.path);
      onFeedback('تمت استعادة الصورة المؤرشفة وتعيينها كصورة حالية للبروفايل.', null);
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر تعيين الصورة المؤرشفة.');
    } finally {
      setAvatarActionPath(null);
    }
  };

  const handleDeleteArchivedAvatar = async (entry: AvatarHistoryEntry) => {
    if (!adminEmail) return;
    setAvatarActionPath(entry.path);
    onFeedback(null, null);
    try {
      const res = await deleteAdminAvatarFile(user.id, entry.path, adminEmail);
      setAvatarHistory(res.history);
      if (avatarArchivePath === entry.path || avatarUrl === entry.publicUrl) {
        const fallback = res.history[0] ?? null;
        await setAdminUserAvatar({
          targetUserId: user.id,
          avatar_url: fallback ? fallback.publicUrl : null,
          avatar_archive_path: fallback ? fallback.path : null,
          avatar_thumbhash: null,
          clear_avatar: !fallback,
        });
        setAvatarUrl(fallback ? fallback.publicUrl : null);
        setAvatarArchivePath(fallback ? fallback.path : null);
      }
      onFeedback('تم الحذف النهائي للصورة من Hugging Face وتنظيف الكاش.', null);
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حذف الصورة نهائياً من HF.');
    } finally {
      setAvatarActionPath(null);
    }
  };

  return {
    avatarUrl,
    avatarArchivePath,
    uploadingAvatar,
    avatarHistory,
    avatarHistoryLoading,
    avatarHistoryError,
    avatarActionPath,
    createTrackedPreviewUrl,
    revokeTrackedPreviewUrl,
    loadAvatarHistory,
    handleAvatarUpload,
    handleRemoveAvatar,
    handleRestoreArchivedAvatar,
    handleDeleteArchivedAvatar,
  };
}

export const UserInspectorIdentityTab: React.FC<UserInspectorIdentityTabProps> = ({
  user,
  adminEmail,
  onRefresh,
  onFeedback,
  onDirtyChange,
}) => {
  const [baseline, setBaseline] = useState<IdentityBaseline>(() => buildIdentityBaseline(user));
  const [displayName, setDisplayName] = useState(baseline.displayName);
  const [bio, setBio] = useState(baseline.bio);
  const [coverUrl, setCoverUrl] = useState<string | null>(user.cover_url ?? null);
  const [coverPlaylist, setCoverPlaylist] = useState<ProfileCoverPlaylist | null>(
    normalizeCoverPlaylist(user.cover_playlist),
  );
  const [frame, setFrame] = useState(baseline.frame);
  const [role, setRole] = useState(baseline.role);
  const [badgeList, setBadgeList] = useState<string[]>(() => parseBadges(user.badge));
  const [adminNote, setAdminNote] = useState(baseline.adminNote);
  const [savingIdentity, setSavingIdentity] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatar = useUserAvatarMediaActions({
    user,
    adminEmail,
    displayName,
    onRefresh,
    onFeedback,
  });

  useEffect(() => {
    const next = buildIdentityBaseline(user);
    setBaseline(next);
    setDisplayName(next.displayName);
    setBio(next.bio);
    setCoverUrl(user.cover_url ?? null);
    setCoverPlaylist(normalizeCoverPlaylist(user.cover_playlist));
    setFrame(next.frame);
    setRole(next.role);
    setBadgeList(parseBadges(user.badge));
    setAdminNote(next.adminNote);
  }, [user]);

  useEffect(() => {
    const isDirty =
      displayName !== baseline.displayName ||
      bio !== baseline.bio ||
      frame !== baseline.frame ||
      role !== baseline.role ||
      badgeList.join(',') !== baseline.badgesCsv ||
      adminNote !== baseline.adminNote;
    onDirtyChange(isDirty);
  }, [adminNote, badgeList, baseline, bio, displayName, frame, onDirtyChange, role]);

  const handleSaveIdentity = async () => {
    setSavingIdentity(true);
    onFeedback(null, null);
    try {
      await updateAdminUserProfile({
        targetUserId: user.id,
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        frame,
        role: role || null,
        badge: badgeList.length > 0 ? badgeList.join(',') : null,
        admin_note: adminNote.trim() || null,
        clear_role: !role,
        clear_badge: badgeList.length === 0,
        clear_bio: !bio.trim(),
        clear_admin_note: !adminNote.trim(),
      });
      setBaseline({
        displayName,
        bio,
        frame,
        role,
        badgesCsv: badgeList.join(','),
        adminNote,
      });
      onDirtyChange(false);
      await onRefresh();
      onFeedback('تم حفظ بيانات الهوية والإطار والرتب والرسالة الإدارية.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حفظ تعديلات الحساب.');
    } finally {
      setSavingIdentity(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center gap-4">
          <AvatarFrame frame={frame} size={76} withMist>
            {avatar.avatarUrl ? (
              <img src={avatar.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="text-base font-extrabold text-white">
                {(displayName || user.email || 'NL').slice(0, 2).toUpperCase()}
              </span>
            )}
          </AvatarFrame>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={avatar.uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {avatar.uploadingAvatar ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-sky-300" />
              )}
              <span>رفع / استبدال الصورة (HF)</span>
            </button>
            {avatar.avatarUrl && (
              <button
                type="button"
                disabled={avatar.uploadingAvatar}
                onClick={() => void avatar.handleRemoveAvatar()}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف الصورة</span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void avatar.handleAvatarUpload(e)}
            />
          </div>
        </div>

        <UserAvatarHistoryStrip
          history={avatar.avatarHistory}
          loading={avatar.avatarHistoryLoading}
          error={avatar.avatarHistoryError}
          avatarUrl={avatar.avatarUrl}
          avatarArchivePath={avatar.avatarArchivePath}
          actionPath={avatar.avatarActionPath}
          uploadingAvatar={avatar.uploadingAvatar}
          onRefresh={() => void avatar.loadAvatarHistory()}
          onRestore={(entry) => void avatar.handleRestoreArchivedAvatar(entry)}
          onPermanentDelete={(entry) => void avatar.handleDeleteArchivedAvatar(entry)}
        />

        <UserCoverManagerCard
          targetUserId={user.id}
          targetLabel={displayName || user.email}
          adminEmail={adminEmail}
          coverUrl={coverUrl}
          coverPlaylist={coverPlaylist}
          onCoverChange={(nextUrl, nextPlaylist) => {
            setCoverUrl(nextUrl);
            setCoverPlaylist(nextPlaylist);
          }}
          onFeedback={onFeedback}
          onRefresh={onRefresh}
          createTrackedPreviewUrl={avatar.createTrackedPreviewUrl}
          revokeTrackedPreviewUrl={avatar.revokeTrackedPreviewUrl}
        />
      </section>

      <UserIdentityProfileForm
        displayName={displayName}
        bio={bio}
        frame={frame}
        role={role}
        badgeList={badgeList}
        adminNote={adminNote}
        saving={savingIdentity}
        onDisplayNameChange={setDisplayName}
        onBioChange={setBio}
        onFrameChange={setFrame}
        onRoleChange={setRole}
        onToggleBadge={(key) =>
          setBadgeList((prev) =>
            prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
          )
        }
        onAdminNoteChange={setAdminNote}
        onSave={() => void handleSaveIdentity()}
      />
    </div>
  );
};
