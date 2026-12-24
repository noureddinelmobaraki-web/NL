/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Full Users Control Tab with searchable/filterable table + Liquid Glass Slide-Over
 * User Control Drawer (identity, bio, HF-archived avatar upload/replace/delete,
 * frame, role, multi-badges, admin note, clear theme song, ban + ban_reason +
 * banned_until + feature restriction checkboxes, 1-click HF Archive jump, and
 * 2-step permanent account deletion).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  Camera,
  CheckCircle2,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuthSession } from '../../../../context/AuthContext';
import { AvatarFrame, FRAME_IDS, FRAME_LABELS, type FrameId } from '../../../account/components/AvatarFrame';
import {
  BADGE_DEFS,
  BADGE_OPTIONS,
  ROLE_DEFS,
  ROLE_OPTIONS,
  RoleBadgeChips,
  parseBadges,
} from '../../../account/roleBadge';
import {
  uploadAvatarBlob,
  uploadProfileCoverFile,
  clearProfileCover,
  saveProfileCoverPlaylist,
  deleteOldAvatarIfOwned,
  fetchAdminAvatarHistory,
  deleteAdminAvatarFile,
  type AvatarHistoryEntry,
} from '../../../account/utils/avatarStorage';
import {
  normalizeCoverPlaylist,
  type ProfileCoverPlaylist,
} from '../../../account/utils/coverPlaylistTypes';
import { useCoverPlaylistRotator } from '../../../account/hooks/useCoverPlaylistRotator';
import { AdminCoverPlaylistModal } from '../../../account/components/AdminCoverPlaylistModal';
import {
  ProfileCoverMedia,
  isVideoCoverUrl,
} from '../../../account/components/ProfileCoverMedia';
import { centerCropToWebp } from '../../../account/utils/imageResize';
import {
  clearAdminUserThemeSong,
  deleteAdminUserPermanent,
  setAdminUserAvatar,
  setAdminUserRestrictions,
  updateAdminUserProfile,
} from '../../services/adminCommandService';
import { isR2MediaUrl, releaseR2Media } from '../../../../services/r2DirectUploadService';
import {
  evictMediaUrlFromSw,
  evictMediaUrlsFromSw,
} from '../../../../utils/nlBroadcastSync';
import type {
  FullAdminUser,
  UserRestrictedFeatures,
} from '../../types/adminCommandCenter.types';

export interface AdminUsersControlTabProps {
  users: FullAdminUser[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void | Promise<void>;
  onOpenUserArchive: (userKey: string) => void;
}

type StatusFilter = 'all' | 'active' | 'banned' | 'restricted';

const RESTRICTION_FIELDS: readonly {
  key: keyof UserRestrictedFeatures;
  labelAr: string;
  descAr: string;
}[] = [
  {
    key: 'aiStudios',
    labelAr: 'تقييد استوديوهات الذكاء الاصطناعي',
    descAr: 'يمنع المستخدم من إرسال طلبات توليد الصور والفيديو والصوت والموسيقى',
  },
  {
    key: 'chat',
    labelAr: 'تقييد المحادثة الذكية',
    descAr: 'يمنع استخدام استوديو المحادثة',
  },
  {
    key: 'reviews',
    labelAr: 'تقييد كتابة المراجعات',
    descAr: 'يمنع نشر أو تعديل المراجعات المجتمعية',
  },
  {
    key: 'lists',
    labelAr: 'تقييد إنشاء القوائم',
    descAr: 'يمنع إنشاء القوائم المخصصة',
  },
  {
    key: 'uploads',
    labelAr: 'تقييد رفع الملفات',
    descAr: 'يمنع رفع الملفات والصور المخصصة',
  },
  {
    key: 'profileEdit',
    labelAr: 'تقييد تعديل البروفايل',
    descAr: 'يمنع تغيير الاسم أو النبذة أو الصورة',
  },
];

export const AdminUsersControlTab: React.FC<AdminUsersControlTabProps> = ({
  users,
  loading,
  error,
  onRefresh,
  onOpenUserArchive,
}) => {
  const { user: authUser } = useAuthSession();
  const adminEmail = authUser?.email?.trim() || '';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Slide-over drawer draft state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarArchivePath, setAvatarArchivePath] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverPlaylist, setCoverPlaylist] = useState<ProfileCoverPlaylist | null>(null);
  const [coverPlaylistModalOpen, setCoverPlaylistModalOpen] = useState(false);
  const [frame, setFrame] = useState('none');
  const [role, setRole] = useState('');
  const [badgeList, setBadgeList] = useState<string[]>([]);
  const [adminNote, setAdminNote] = useState('');

  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [bannedUntil, setBannedUntil] = useState('');
  const [restrictedFeatures, setRestrictedFeatures] = useState<UserRestrictedFeatures>({});

  const [savingIdentity, setSavingIdentity] = useState(false);
  const [savingRestrictions, setSavingRestrictions] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [clearingSong, setClearingSong] = useState(false);
  const [deletingUser, setDeletingUser] = useState(false);
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  // Admin-only old avatar archive state (from Hugging Face)
  const [avatarHistory, setAvatarHistory] = useState<AvatarHistoryEntry[]>([]);
  const [avatarHistoryLoading, setAvatarHistoryLoading] = useState(false);
  const [avatarHistoryError, setAvatarHistoryError] = useState<string | null>(null);
  const [avatarActionPath, setAvatarActionPath] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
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
      // ignore revoke error
    }
  }, []);

  useEffect(() => {
    const registry = activeObjectUrlsRef.current;
    return () => {
      registry.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore revoke error
        }
      });
      registry.clear();
    };
  }, []);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [selectedUserId, users],
  );
  const coverRotator = useCoverPlaylistRotator(coverUrl, coverPlaylist);

  const loadAvatarHistory = useCallback(
    async (userId: string) => {
      if (!adminEmail) return;
      setAvatarHistoryLoading(true);
      setAvatarHistoryError(null);
      try {
        const res = await fetchAdminAvatarHistory(userId, adminEmail);
        setAvatarHistory(res.history);
      } catch (err) {
        setAvatarHistory([]);
        setAvatarHistoryError(
          err instanceof Error ? err.message : 'تعذر تحميل أرشيف صور البروفايل القديمة.',
        );
      } finally {
        setAvatarHistoryLoading(false);
      }
    },
    [adminEmail],
  );

  useEffect(() => {
    if (!selectedUserId) {
      setAvatarHistory([]);
      setAvatarHistoryError(null);
      setAvatarActionPath(null);
      return;
    }
    void loadAvatarHistory(selectedUserId);
  }, [selectedUserId, loadAvatarHistory]);

  const pendingDrawerSyncRef = useRef(false);

  const syncDrawerFromUser = useCallback((u: FullAdminUser) => {
    setDisplayName(u.display_name ?? '');
    setBio(u.bio ?? '');
    setAvatarUrl(u.avatar_url ?? null);
    setAvatarArchivePath(u.avatar_archive_path ?? null);
    setCoverUrl(u.cover_url ?? null);
    setCoverPlaylist(normalizeCoverPlaylist(u.cover_playlist));
    setFrame(u.frame || 'none');
    setRole(u.role ?? '');
    setBadgeList(parseBadges(u.badge));
    setAdminNote(u.admin_note ?? '');
    setIsBanned(Boolean(u.is_banned));
    setBanReason(u.ban_reason ?? '');
    setBannedUntil(u.banned_until ? u.banned_until.slice(0, 16) : '');
    setRestrictedFeatures({ ...(u.restricted_features || {}) });
  }, []);

  useEffect(() => {
    if (!pendingDrawerSyncRef.current || !selectedUser) return;
    pendingDrawerSyncRef.current = false;
    syncDrawerFromUser(selectedUser);
  }, [selectedUser, syncDrawerFromUser]);

  const openEditor = (u: FullAdminUser) => {
    pendingDrawerSyncRef.current = false;
    setSelectedUserId(u.id);
    syncDrawerFromUser(u);
    setCoverPlaylistModalOpen(false);
    setDeleteStep(0);
    setDeleteConfirmEmail('');
    setDrawerNotice(null);
    setDrawerError(null);
  };

  const closeEditor = () => {
    setSelectedUserId(null);
    setDeleteStep(0);
    setDeleteConfirmEmail('');
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'banned' && !u.is_banned) return false;
      if (statusFilter === 'active' && u.is_banned) return false;
      if (
        statusFilter === 'restricted' &&
        !Object.values(u.restricted_features || {}).some(Boolean)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (u.display_name || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, statusFilter, users]);

  const handleToggleBadge = (key: string) => {
    setBadgeList((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedUser) return;
    if (!file.type.startsWith('image/')) {
      setDrawerError('يرجى اختيار ملف صورة صالح.');
      return;
    }

    setUploadingAvatar(true);
    setDrawerError(null);
    setDrawerNotice(null);
    const prevUrl = avatarUrl;
    let optimisticUrl: string | null = null;
    try {
      const resizedBlob = await centerCropToWebp(file);
      optimisticUrl = createTrackedPreviewUrl(resizedBlob);
      if (optimisticUrl) {
        setAvatarUrl(optimisticUrl);
      }
      const { publicUrl, archivePath, thumbhash } = await uploadAvatarBlob(selectedUser.id, resizedBlob, {
        adminEmail: adminEmail || null,
        previousArchivePath: avatarArchivePath,
        displayName: displayName || selectedUser.display_name || null,
        email: selectedUser.email,
      });

      await setAdminUserAvatar({
        targetUserId: selectedUser.id,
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
      setDrawerNotice(
        isR2MediaUrl(publicUrl)
          ? 'تم رفع الصورة الجديدة إلى Cloudflare R2 CDN وتحديث البروفايل.'
          : 'تم رفع الصورة الجديدة وحفظ السابقة في أرشيف Hugging Face (للأدمن فقط).',
      );
      void loadAvatarHistory(selectedUser.id);
      await onRefresh();
    } catch (err) {
      setAvatarUrl(prevUrl);
      revokeTrackedPreviewUrl(optimisticUrl);
      setDrawerError(err instanceof Error ? err.message : 'تعذر رفع صورة البروفايل.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedUser || !adminEmail) return;
    const prevCover = coverUrl;
    const prevPlaylist = coverPlaylist;
    const optimisticUrl = createTrackedPreviewUrl(file);
    if (optimisticUrl) {
      setCoverUrl(optimisticUrl);
      setCoverPlaylist(null);
    }
    setUploadingCover(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const { publicUrl } = await uploadProfileCoverFile(
        selectedUser.id,
        file,
        adminEmail,
        prevCover,
      );
      setCoverUrl(publicUrl);
      setCoverPlaylist(null);
      revokeTrackedPreviewUrl(optimisticUrl);
      setDrawerNotice(
        isR2MediaUrl(publicUrl)
          ? 'تم رفع وتحديث غلاف البروفايل بنجاح (Cloudflare R2 CDN).'
          : 'تم رفع وتحديث غلاف البروفايل بنجاح (Hugging Face).',
      );
      onRefresh();
    } catch (err) {
      setCoverUrl(prevCover);
      setCoverPlaylist(prevPlaylist);
      revokeTrackedPreviewUrl(optimisticUrl);
      setDrawerError(err instanceof Error ? err.message : 'تعذر رفع غلاف البروفايل.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    if (!selectedUser || uploadingCover) return;
    setUploadingCover(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const prevCover = coverUrl;
      const playlistUrls = (coverPlaylist?.items ?? []).map((item) => item.url);
      if (coverPlaylist) {
        await saveProfileCoverPlaylist(selectedUser.id, null);
        const r2Urls = Array.from(
          new Set([prevCover, ...playlistUrls].filter((u): u is string => Boolean(u && isR2MediaUrl(u)))),
        );
        if (r2Urls.length > 0) {
          evictMediaUrlsFromSw(r2Urls);
          void Promise.allSettled(
            r2Urls.map((url) => releaseR2Media({ url, isAdminPurge: true })),
          );
        }
      } else {
        await clearProfileCover(selectedUser.id, prevCover);
      }
      setCoverUrl(null);
      setCoverPlaylist(null);
      setDrawerNotice('تمت إزالة غلاف البروفايل.');
      onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر إزالة غلاف البروفايل.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRestoreArchivedAvatar = async (entry: AvatarHistoryEntry) => {
    if (!selectedUser) return;
    setAvatarActionPath(entry.path);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const prevUrl = avatarUrl;
      await setAdminUserAvatar({
        targetUserId: selectedUser.id,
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
      setDrawerNotice('تمت استعادة الصورة المؤرشفة وتعيينها كصورة حالية للبروفايل.');
      await onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر تعيين الصورة المؤرشفة.');
    } finally {
      setAvatarActionPath(null);
    }
  };

  const handlePermanentDeleteArchivedAvatar = async (entry: AvatarHistoryEntry) => {
    if (!selectedUser || !adminEmail) return;
    setAvatarActionPath(entry.path);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const res = await deleteAdminAvatarFile(selectedUser.id, entry.path, adminEmail);
      setAvatarHistory(res.history);

      const wasActive =
        avatarArchivePath === entry.path || avatarUrl === entry.publicUrl;
      if (wasActive) {
        const fallback = res.history[0] ?? null;
        await setAdminUserAvatar({
          targetUserId: selectedUser.id,
          avatar_url: fallback ? fallback.publicUrl : null,
          avatar_archive_path: fallback ? fallback.path : null,
          avatar_thumbhash: null,
          clear_avatar: !fallback,
        });
        setAvatarUrl(fallback ? fallback.publicUrl : null);
        setAvatarArchivePath(fallback ? fallback.path : null);
      }

      setDrawerNotice('تم الحذف النهائي للصورة من Hugging Face وتنظيف الكاش بنجاح.');
      await onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر حذف الصورة نهائياً من HF.');
    } finally {
      setAvatarActionPath(null);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!selectedUser) return;
    setUploadingAvatar(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const prevUrl = avatarUrl;
      await setAdminUserAvatar({
        targetUserId: selectedUser.id,
        avatar_url: null,
        avatar_archive_path: null,
        avatar_thumbhash: null,
        clear_avatar: true,
      });
      if (prevUrl) {
        await deleteOldAvatarIfOwned(prevUrl, { isAdminPurge: true });
      }
      setAvatarUrl(null);
      setAvatarArchivePath(null);
      setDrawerNotice('تمت إزالة صورة البروفايل بنجاح.');
      await onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر حذف الصورة.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveIdentity = async () => {
    if (!selectedUser) return;
    setSavingIdentity(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      await updateAdminUserProfile({
        targetUserId: selectedUser.id,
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
      pendingDrawerSyncRef.current = true;
      await onRefresh();
      setDrawerNotice('تم حفظ بيانات الهوية والإطار والرتب والرسالة الإدارية.');
    } catch (err) {
      pendingDrawerSyncRef.current = false;
      setDrawerError(err instanceof Error ? err.message : 'تعذر حفظ تعديلات الحساب.');
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleClearThemeSong = async () => {
    if (!selectedUser) return;
    setClearingSong(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      await clearAdminUserThemeSong(selectedUser.id);
      setDrawerNotice('تمت إزالة أغنية البروفايل لهذا المستخدم.');
      onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر إزالة أغنية البروفايل.');
    } finally {
      setClearingSong(false);
    }
  };

  const handleSaveRestrictions = async () => {
    if (!selectedUser) return;
    setSavingRestrictions(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const isoUntil = bannedUntil ? new Date(bannedUntil).toISOString() : null;
      await setAdminUserRestrictions({
        targetUserId: selectedUser.id,
        is_banned: isBanned,
        ban_reason: banReason.trim() || null,
        banned_until: isoUntil,
        restricted_features: restrictedFeatures,
      });
      setDrawerNotice('تم تحديث حالة الحظر والقيود بنجاح.');
      onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر حفظ قيود الحساب.');
    } finally {
      setSavingRestrictions(false);
    }
  };

  const handlePermanentDelete = async () => {
    if (!selectedUser) return;
    if (deleteConfirmEmail.trim().toLowerCase() !== selectedUser.email.toLowerCase()) {
      setDrawerError('يرجى كتابة البريد الإلكتروني للمستخدم بشكل مطابق تماماً للتأكيد.');
      return;
    }
    setDeletingUser(true);
    setDrawerError(null);
    try {
      await deleteAdminUserPermanent(selectedUser.id);
      closeEditor();
      onRefresh();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'تعذر الحذف النهائي للمستخدم.');
    } finally {
      setDeletingUser(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-sky-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              إدارة المستخدمين والصلاحيات ({filteredUsers.length})
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              تحكم كامل بالهوية، الصور المؤرشفة، الإطارات، الرتب، الحظر، وتقييد الميزات.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم، البريد، المعرّف..."
              className="h-11 lg:h-9 w-60 max-w-full rounded-xl border border-white/15 bg-black/45 pr-9 pl-3 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/35 p-1">
            {(
              [
                ['all', 'الكل'],
                ['active', 'نشط'],
                ['banned', 'محظور'],
                ['restricted', 'مقيّد'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  statusFilter === id
                    ? 'bg-sky-500/30 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      {/* Users Table */}
      <div className="nl-studio-glass-panel rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03] text-zinc-400">
                <th className="py-3 px-4 font-bold">المستخدم</th>
                <th className="py-3 px-3 font-bold">الحالة والقيود</th>
                <th className="py-3 px-3 font-bold text-center">النشاط</th>
                <th className="py-3 px-3 font-bold">تاريخ الانضمام</th>
                <th className="py-3 px-4 font-bold text-left">التحكم</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-zinc-400">
                    <Loader2 className="h-5 w-5 animate-spin inline ml-2 text-sky-300" />
                    جاري تحميل قائمة الحسابات...
                  </td>
                </tr>
              )}

              {!loading && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-zinc-400">
                    لا توجد حسابات مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              )}

              {filteredUsers.map((u) => {
                const activeRestrictions = Object.values(u.restricted_features || {}).filter(
                  Boolean,
                ).length;

                return (
                  <tr
                    key={u.id}
                    className="border-b border-white/8 hover:bg-white/[0.04] transition"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <AvatarFrame frame={u.frame} size={42}>
                          {u.avatar_url ? (
                            <img
                              src={u.avatar_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-extrabold text-white">
                              {(u.display_name || u.email || 'NL').slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </AvatarFrame>
                        <div className="min-w-0">
                          <div className="font-extrabold text-white truncate">
                            {u.display_name || 'بدون اسم'}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate font-mono">
                            {u.email}
                          </div>
                          <RoleBadgeChips role={u.role} badge={u.badge} />
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.is_banned ? (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100">
                            <Ban className="h-3 w-3" />
                            <span>محظور</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>نشط</span>
                          </span>
                        )}
                        {activeRestrictions > 0 && (
                          <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            {activeRestrictions} قيد
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 text-center font-mono text-[11px] text-zinc-300 tabular-nums">
                      <span>أغاني {u.song_favorites}</span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span>أفلام {u.movie_favorites}</span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span>قوائم {u.playlists}</span>
                    </td>

                    <td className="py-3 px-3 text-[11px] text-zinc-400 font-mono">
                      {new Date(u.created_at).toLocaleDateString('ar-MA')}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenUserArchive(u.id)}
                          title="فتح أرشيف المستخدم في Hugging Face"
                          className="inline-flex items-center gap-1 rounded-xl border border-purple-400/35 bg-purple-500/15 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/30 cursor-pointer transition"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>أرشيف HF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditor(u)}
                          className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          <UserCog className="h-3.5 w-3.5 text-sky-300" />
                          <span>تحكم</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Liquid Glass Slide-Over User Editor Drawer */}
      {selectedUser && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="محرر حساب المستخدم"
          onClick={closeEditor}
          className="fixed inset-0 z-[9100] flex justify-end bg-black/75 backdrop-blur-md"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="nl-studio-glass-panel flex h-full w-full max-w-2xl flex-col border-r border-white/15"
          >
            {/* Drawer Header */}
            <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-200">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-extrabold text-white m-0">
                    التحكم الكامل بالحساب
                  </h3>
                  <p className="truncate text-[11px] text-zinc-400 m-0 font-mono">
                    {selectedUser.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = selectedUser.id;
                    closeEditor();
                    onOpenUserArchive(targetId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-500/20 px-3 py-1.5 text-xs font-bold text-purple-100 hover:bg-purple-500/35 cursor-pointer transition"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>فتح أرشيف HF</span>
                </button>
                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="إغلاق"
                  className="nl-studio-glass-btn h-11 w-11 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 [scrollbar-width:thin]">
              {drawerError && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 m-0">
                  {drawerError}
                </p>
              )}
              {drawerNotice && (
                <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100 m-0">
                  {drawerNotice}
                </p>
              )}

              {/* Avatar & Identity Card */}
              <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <AvatarFrame frame={frame} size={86} withMist>
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-lg font-extrabold text-white">
                        {(displayName || selectedUser.email || 'NL').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </AvatarFrame>

                  <div className="flex-1 min-w-[200px] space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-zinc-300 font-mono">
                      <Mail className="h-3.5 w-3.5 text-sky-300" />
                      <span className="truncate">{selectedUser.email}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono">{selectedUser.id}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        {uploadingAvatar ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5 text-sky-300" />
                        )}
                        <span>رفع / استبدال الصورة (HF)</span>
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={() => void handleRemoveAvatar()}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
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
                        onChange={(e) => void handleAvatarUpload(e)}
                      />
                    </div>
                  </div>
                </div>

                {/* Admin-Only Old Profile Avatars Archive Strip (Hugging Face) */}
                <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
                      <History className="h-3.5 w-3.5 text-purple-300" />
                      <span>أرشيف صور البروفايل القديمة (للأدمن فقط)</span>
                      {avatarHistory.length > 0 && (
                        <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                          {avatarHistory.length}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={avatarHistoryLoading}
                      onClick={() => void loadAvatarHistory(selectedUser.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-bold text-zinc-300 hover:bg-white/10 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${avatarHistoryLoading ? 'animate-spin' : ''}`}
                      />
                      <span>تحديث</span>
                    </button>
                  </div>

                  {avatarHistoryError && (
                    <p className="text-[11px] text-rose-300 m-0">{avatarHistoryError}</p>
                  )}

                  {avatarHistoryLoading && avatarHistory.length === 0 ? (
                    <div className="flex items-center gap-2 py-2 text-[11px] text-zinc-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
                      <span>جاري تحميل سجل صور البروفايل من Hugging Face...</span>
                    </div>
                  ) : avatarHistory.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 m-0">
                      لا توجد صور مؤرشفة لهذا المستخدم في Hugging Face بعد.
                    </p>
                  ) : (
                    <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
                      {avatarHistory.map((entry) => {
                        const isActive =
                          avatarArchivePath === entry.path ||
                          avatarUrl === entry.publicUrl ||
                          (!avatarArchivePath && !avatarUrl && entry.status === 'active');
                        const isBusy = avatarActionPath === entry.path;

                        return (
                          <div
                            key={entry.path}
                            className={`w-32 shrink-0 rounded-xl border p-2 flex flex-col gap-1.5 transition ${
                              isActive
                                ? 'border-emerald-400/50 bg-emerald-500/10'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <div className="relative h-20 w-full overflow-hidden rounded-lg bg-black/50">
                              <img
                                src={entry.publicUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                              <span
                                className={`absolute top-1 right-1 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${
                                  isActive
                                    ? 'bg-emerald-500/85 text-white'
                                    : 'bg-black/75 text-zinc-200 border border-white/15'
                                }`}
                              >
                                {isActive ? 'نشط' : 'أرشيف'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-[9px] text-zinc-400 font-mono">
                              <span>
                                {new Date(entry.uploadedAt).toLocaleDateString('ar-MA')}
                              </span>
                              <span>{entry.uploadedBy === 'admin' ? 'أدمن' : 'مستخدم'}</span>
                            </div>

                            <div className="flex flex-col gap-1 mt-auto">
                              {!isActive && (
                                <button
                                  type="button"
                                  disabled={isBusy || uploadingAvatar}
                                  onClick={() => void handleRestoreArchivedAvatar(entry)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 cursor-pointer transition"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <RotateCcw className="h-3 w-3" />
                                  )}
                                  <span>تعيين كحالية</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy || uploadingAvatar}
                                onClick={() => void handlePermanentDeleteArchivedAvatar(entry)}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer transition"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                                <span>حذف نهائي من HF</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Admin-Only Profile Cover Manager (Sharp Images, Animated GIF/WebP/APNG & Video MP4/WebM/MOV via HF) */}
                <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
                      {coverRotator.activeUrl &&
                      (coverRotator.activeItem?.mediaType === 'video' ||
                        isVideoCoverUrl(coverRotator.activeUrl)) ? (
                        <Film className="h-3.5 w-3.5 text-[#85ced1]" />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-[#85ced1]" />
                      )}
                      <span>غلاف البروفايل (للأدمن فقط — Hugging Face)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {coverPlaylist && coverPlaylist.items.length > 0 && (
                        <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-zinc-200 tabular-nums">
                          مجموعة: {coverPlaylist.items.length}
                        </span>
                      )}
                      {coverRotator.activeUrl && (
                        <span className="rounded-md border border-[#85ced1]/40 bg-[#85ced1]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#d4f6f7]">
                          {coverRotator.activeItem?.mediaType === 'video' ||
                          isVideoCoverUrl(coverRotator.activeUrl)
                            ? 'فيديو'
                            : 'صورة'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-32 w-full rounded-2xl relative overflow-hidden border border-white/15 bg-slate-950/70">
                    {coverRotator.activeUrl ? (
                      <>
                        <ProfileCoverMedia
                          url={coverRotator.activeUrl}
                          mediaType={coverRotator.activeItem?.mediaType}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15"
                        />
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center px-3">
                        <ImageIcon className="h-5 w-5 text-zinc-500" />
                        <span className="text-[11px] text-zinc-400">
                          لا يوجد غلاف مخصص لهذا المستخدم حالياً
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingCover || !adminEmail}
                      onClick={() => coverInputRef.current?.click()}
                      className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {uploadingCover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5 text-[#85ced1]" />
                      )}
                      <span>رفع / تغيير الغلاف (صورة / GIF / فيديو)</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingCover || !adminEmail}
                      onClick={() => setCoverPlaylistModalOpen(true)}
                      className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl border border-[#85ced1]/40 bg-[#85ced1]/12 px-3 py-1.5 text-xs font-bold text-[#d4f6f7] hover:bg-[#85ced1]/22 cursor-pointer disabled:opacity-50"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#85ced1]" />
                      <span>إدارة مجموعة الأغلفة والمؤقت</span>
                    </button>
                    {coverRotator.activeUrl && (
                      <button
                        type="button"
                        disabled={uploadingCover}
                        onClick={() => void handleRemoveCover()}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>إزالة الغلاف</span>
                      </button>
                    )}
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/webp,image/png,image/jpeg,image/avif,image/gif,video/mp4,video/webm,video/quicktime"
                      hidden
                      onChange={(e) => void handleCoverUpload(e)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-zinc-300">الاسم الظاهر</span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={60}
                      className="h-9 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-zinc-300">إطار الأفاتار</span>
                    <select
                      value={frame}
                      onChange={(e) => setFrame(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                    >
                      {FRAME_IDS.map((f: FrameId) => (
                        <option key={f} value={f}>
                          {FRAME_LABELS[f]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-zinc-300">النبذة التعريفية (Bio)</span>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={240}
                    className="w-full rounded-xl border border-white/15 bg-black/45 p-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-zinc-300">الرتبة (Role)</span>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    <option value="">— بدون رتبة —</option>
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_DEFS[r].label} ({r})
                      </option>
                    ))}
                  </select>
                </label>

                {/* Multi-Badges Grid */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-zinc-300 block">
                    الشارات (يمكن اختيار أكثر من شارة)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl border border-white/10 bg-black/35 [scrollbar-width:thin]">
                    {BADGE_OPTIONS.map((b) => {
                      const checked = badgeList.includes(b);
                      return (
                        <label
                          key={b}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] cursor-pointer transition ${
                            checked
                              ? 'border-sky-400/50 bg-sky-500/20 text-white font-bold'
                              : 'border-white/8 bg-white/[0.02] text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleBadge(b)}
                            className="accent-sky-400"
                          />
                          <span className="truncate">{BADGE_DEFS[b].label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold text-zinc-300">
                    رسالة إدارية تظهر في بروفايل المستخدم
                  </span>
                  <textarea
                    rows={2}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="اكتب ملاحظة أو تنبيه خاص يظهر للمستخدم..."
                    className="w-full rounded-xl border border-white/15 bg-black/45 p-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingIdentity}
                    onClick={() => void handleSaveIdentity()}
                    className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {savingIdentity ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>حفظ بيانات الحساب</span>
                  </button>

                  <button
                    type="button"
                    disabled={clearingSong}
                    onClick={() => void handleClearThemeSong()}
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {clearingSong ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    <span>إزالة أغنية البروفايل</span>
                  </button>
                </div>
              </section>

              {/* Ban & Feature Restrictions Card */}
              <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-4 border-amber-400/25">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ban className="h-4 w-4 text-rose-300" />
                    <h4 className="text-xs font-extrabold text-white m-0">
                      الحظر وتقييد الميزات
                    </h4>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-rose-200">
                    <input
                      type="checkbox"
                      checked={isBanned}
                      onChange={(e) => setIsBanned(e.target.checked)}
                      className="h-4 w-4 accent-rose-500"
                    />
                    <span>حظر الحساب بالكامل</span>
                  </label>
                </div>

                {isBanned && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-rose-400/35 bg-rose-500/10 p-3">
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="text-[11px] font-bold text-rose-200">
                        سبب الحظر (يظهر للمستخدم عند محاولة الدخول)
                      </span>
                      <input
                        type="text"
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="مثال: مخالفة شروط الاستخدام أو إساءة استخدام الاستوديوهات"
                        className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="text-[11px] font-bold text-rose-200">
                        تاريخ انتهاء الحظر (اتركه فارغاً للحظر الدائم)
                      </span>
                      <input
                        type="datetime-local"
                        value={bannedUntil}
                        onChange={(e) => setBannedUntil(e.target.value)}
                        className="h-9 w-full rounded-xl border border-rose-400/35 bg-black/50 px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
                      />
                    </label>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-zinc-300 block">
                    تقييد ميزات محددة بدون حظر كامل
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {RESTRICTION_FIELDS.map((field) => {
                      const active = Boolean(restrictedFeatures[field.key]);
                      return (
                        <label
                          key={field.key}
                          className={`flex items-start gap-2 rounded-xl border p-2.5 cursor-pointer transition ${
                            active
                              ? 'border-amber-400/50 bg-amber-500/15'
                              : 'border-white/10 bg-black/30 hover:border-white/25'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={(e) =>
                              setRestrictedFeatures((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 accent-amber-400"
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white">{field.labelAr}</div>
                            <div className="text-[10px] text-zinc-400">{field.descAr}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingRestrictions}
                  onClick={() => void handleSaveRestrictions()}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-100 hover:bg-amber-500/35 disabled:opacity-50 cursor-pointer transition"
                >
                  {savingRestrictions ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>تطبيق الحظر والقيود</span>
                </button>
              </section>

              {/* 2-Step Permanent Danger Zone */}
              <section className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-4 space-y-3">
                <div className="flex items-center gap-2 text-rose-200">
                  <AlertTriangle className="h-4 w-4" />
                  <h4 className="text-xs font-extrabold m-0">منطقة الخطر — حذف الحساب نهائياً</h4>
                </div>
                <p className="text-[11px] text-rose-200/80 m-0">
                  سيتم مسح الحساب وسجل المصادقة بالكامل من Supabase بشكل لا يمكن التراجع عنه.
                </p>

                {deleteStep === 0 && (
                  <button
                    type="button"
                    onClick={() => setDeleteStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-600/25 px-3.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-600/45 cursor-pointer transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>بدء إجراءات الحذف النهائي</span>
                  </button>
                )}

                {deleteStep === 1 && (
                  <div className="space-y-2.5 rounded-xl border border-rose-400/35 bg-black/45 p-3">
                    <p className="text-xs font-bold text-rose-100 m-0">
                      الخطوة 1 من 2: هل أنت متأكد من رغبتك في حذف حساب {selectedUser.email} نهائياً؟
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteStep(2)}
                        className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        متابعة إلى التأكيد النهائي
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteStep(0)}
                        className="rounded-xl bg-white/10 px-3.5 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/20 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}

                {deleteStep === 2 && (
                  <div className="space-y-2.5 rounded-xl border border-rose-400/50 bg-black/60 p-3">
                    <p className="text-xs font-bold text-rose-100 m-0">
                      الخطوة 2 من 2: اكتب البريد الإلكتروني <span className="font-mono">{selectedUser.email}</span> لتأكيد الحذف:
                    </p>
                    <input
                      type="email"
                      dir="ltr"
                      value={deleteConfirmEmail}
                      onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                      placeholder={selectedUser.email}
                      className="h-9 w-full rounded-xl border border-rose-400/40 bg-black/60 px-3 font-mono text-xs text-white focus:border-rose-400 focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingUser}
                        onClick={() => void handlePermanentDelete()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                      >
                        {deletingUser ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>تأكيد الحذف النهائي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteStep(0);
                          setDeleteConfirmEmail('');
                        }}
                        className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-zinc-200 hover:bg-white/20 cursor-pointer"
                      >
                        تراجع
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </aside>
        </div>
      )}

      {selectedUser && coverPlaylistModalOpen && adminEmail && (
        <AdminCoverPlaylistModal
          open={coverPlaylistModalOpen}
          targetUserId={selectedUser.id}
          targetLabel={displayName || selectedUser.email}
          adminEmail={adminEmail}
          initialPlaylist={coverPlaylist}
          initialCoverUrl={coverUrl}
          onClose={() => setCoverPlaylistModalOpen(false)}
          onSaved={(savedPlaylist, activeUrl) => {
            setCoverPlaylist(savedPlaylist);
            setCoverUrl(activeUrl);
            setDrawerNotice('تم حفظ وتطبيق مجموعة أغلفة البروفايل بنجاح.');
            onRefresh();
          }}
        />
      )}
    </div>
  );
};
