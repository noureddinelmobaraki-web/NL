/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '../../config/supabase';
import { useAuthActions, useAuthSession } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';
import { useMusicStore } from '../music/store/musicStore';
import { invalidateProfile } from '../accounts/profileCache';
import { useMovieItems } from './useMovieItems';
import {
  uploadAvatarBlob,
  deleteOldAvatarIfOwned,
  uploadProfileCoverFile,
  uploadMyProfileCoverFile,
  clearProfileCover,
  clearMyProfileCover,
  saveProfileCoverPlaylist,
} from './utils/avatarStorage';
import {
  normalizeCoverPlaylist,
  type ProfileCoverPlaylist,
} from './utils/coverPlaylistTypes';
import { normalizeThemeSongMeta, type ThemeSongMeta } from './themeSongTypes';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import {
  isR2MediaUrl,
  purgeEdgeCacheTags,
  releaseR2Media,
} from '../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  evictMediaUrlFromSw,
  evictMediaUrlsFromSw,
} from '../../utils/nlBroadcastSync';

export const BIO_MAX = 280;
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const AVATAR_MAX = 2 * 1024 * 1024;
export const NAME_COOLDOWN_MS = 5 * 60 * 1000;

export interface ProfileRow {
  display_name: string | null;
  avatar_url: string | null;
  avatar_thumbhash?: string | null;
  avatar_archive_path?: string | null;
  cover_url?: string | null;
  cover_thumbhash?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  bio: string | null;
  frame: string | null;
  role: string | null;
  badge: string | null;
  admin_note: string | null;
  admin_note_updated_at: string | null;
  display_name_changed_at: string | null;
  theme_song_id: string | null;
  theme_song_meta?: ThemeSongMeta | null;
  theme_song_autoplay: boolean | null;
  theme_song_start: number | null;
  theme_song_end: number | null;
}

export function useProfilePageState() {
  const { user } = useAuthSession();
  const { closeProfile, signOut } = useAuthActions();
  const admin = isAdmin(user?.email);

  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [displayNameChangedAt, setDisplayNameChangedAt] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarThumbhash, setAvatarThumbhash] = useState<string | null>(null);
  const [avatarArchivePath, setAvatarArchivePath] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverThumbhash, setCoverThumbhash] = useState<string | null>(null);
  const [coverPlaylist, setCoverPlaylist] = useState<ProfileCoverPlaylist | null>(null);
  const [optimisticCoverMediaType, setOptimisticCoverMediaType] = useState<
    'image' | 'gif' | 'video' | null
  >(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [frame, setFrame] = useState<string>('none');
  const [role, setRole] = useState<string | null>(null);
  const [badge, setBadge] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState<string | null>(null);
  const [adminNoteAt, setAdminNoteAt] = useState<string | null>(null);
  const [nameLockUntil, setNameLockUntil] = useState<Date | null>(null);
  const [themeSong, setThemeSong] = useState<string | null>(null);
  const [themeSongMeta, setThemeSongMeta] = useState<ThemeSongMeta | null>(null);
  const [themeSongStart, setThemeSongStart] = useState<number | null>(null);
  const [themeSongEnd, setThemeSongEnd] = useState<number | null>(null);
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [unreadCount, setUnreadCount] = useState(0);
  const [inboxOpen, setInboxOpen] = useState(false);

  const activeObjectUrlsRef = useRef<Set<string>>(new Set());

  const createTrackedObjectUrl = useCallback((blobOrFile: Blob): string | null => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return null;
    }
    try {
      const objUrl = URL.createObjectURL(blobOrFile);
      activeObjectUrlsRef.current.add(objUrl);
      return objUrl;
    } catch {
      return null;
    }
  }, []);

  const revokeTrackedObjectUrl = useCallback(
    (objUrl: string | null, waitForPermanentImageUrl?: string | null) => {
      if (!objUrl) return;
      const doRevoke = () => {
        activeObjectUrlsRef.current.delete(objUrl);
        try {
          URL.revokeObjectURL(objUrl);
        } catch {
          // ignore revoke error
        }
      };

      if (
        !waitForPermanentImageUrl ||
        typeof window === 'undefined' ||
        typeof Image === 'undefined'
      ) {
        doRevoke();
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        doRevoke();
      };
      const guard = window.setTimeout(finish, 8000);
      const probe = new Image();
      probe.onload = () => {
        window.clearTimeout(guard);
        finish();
      };
      probe.onerror = () => {
        window.clearTimeout(guard);
        finish();
      };
      probe.src = waitForPermanentImageUrl;
    },
    [],
  );

  // Guarantee zero object URL memory leaks on unmount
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

  useEffect(() => {
    document.documentElement.classList.add('nl-modal-open');
    return () => {
      document.documentElement.classList.remove('nl-modal-open');
    };
  }, []);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  const [listeningReport, setListeningReport] = useState<any>(null);

  const lastUnreadFetchRef = useRef<number>(0);

  const fetchUnreadCount = useCallback(async () => {
    if (!user || typeof supabase.rpc !== 'function') return;
    lastUnreadFetchRef.current = Date.now();
    try {
      const { data, error } = await supabase.rpc('my_suggestions_unread_count');
      if (!error && data !== null) {
        setUnreadCount(Number(data));
      }
    } catch (e) {
      console.warn('Could not fetch unread count', e);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      void fetchUnreadCount();
    }

    let timerId: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (timerId !== null) return;
      timerId = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        void fetchUnreadCount();
      }, 120_000);
    };
    const stopPolling = () => {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      startPolling();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastUnreadFetchRef.current >= 60_000) {
          void fetchUnreadCount();
        }
        startPolling();
      } else {
        stopPolling();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopPolling();
    };
  }, [user, fetchUnreadCount]);

  useEffect(() => {
    if (!user || !admin || typeof supabase.rpc !== 'function') return;
    let cancelled = false;
    const fetchListeningReport = async () => {
      try {
        const { data, error } = await supabase.rpc('admin_user_report', { p_user_id: user.id });
        if (!cancelled && !error && data) {
          setListeningReport(data);
        }
      } catch (e) {
        console.warn('Could not fetch user report', e);
      }
    };
    void fetchListeningReport();
    return () => {
      cancelled = true;
    };
  }, [user, admin]);

  const musicStorePlaylistsCount = useMusicStore((s) => s.playlists?.length ?? 0);
  const musicStoreFavoritesCount = useMusicStore((s) => s.favorites?.length ?? 0);
  const { favoriteCount: movieFavoritesCount } = useMovieItems();

  const fetchProfile = useCallback(async () => {
    if (!user) return;
    let { data, error } = await supabase
      .from('profiles')
      .select(
        'display_name, avatar_url, avatar_thumbhash, avatar_archive_path, cover_url, cover_thumbhash, cover_playlist, bio, frame, role, badge, admin_note, admin_note_updated_at, display_name_changed_at, theme_song_id, theme_song_meta, theme_song_autoplay, theme_song_start, theme_song_end',
      )
      .eq('id', user.id)
      .single<ProfileRow>();

    if (error) {
      const fallback = await supabase
        .from('profiles')
        .select(
          'display_name, avatar_url, avatar_archive_path, cover_url, cover_playlist, bio, frame, role, badge, admin_note, admin_note_updated_at, display_name_changed_at, theme_song_id, theme_song_meta, theme_song_autoplay, theme_song_start, theme_song_end',
        )
        .eq('id', user.id)
        .single<ProfileRow>();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      setError(error.message);
    } else if (data) {
      setDisplayName(data.display_name ?? '');
      setDisplayNameChangedAt(data.display_name_changed_at ?? null);
      setBio(data.bio ?? '');
      setAvatarUrl(data.avatar_url);
      setAvatarThumbhash(data.avatar_thumbhash ?? null);
      setAvatarArchivePath(data.avatar_archive_path ?? null);
      setCoverUrl(data.cover_url ?? null);
      setCoverThumbhash(data.cover_thumbhash ?? null);
      setCoverPlaylist(normalizeCoverPlaylist(data.cover_playlist));
      setFrame(data.frame ?? 'none');
      setRole(data.role);
      setBadge(data.badge);
      setAdminNote(data.admin_note);
      setAdminNoteAt(data.admin_note_updated_at);
      setThemeSong(data.theme_song_id);
      setThemeSongMeta(normalizeThemeSongMeta(data.theme_song_meta));
      setThemeSongStart(data.theme_song_start);
      setThemeSongEnd(data.theme_song_end);
      if (data.display_name_changed_at) {
        const next = new Date(new Date(data.display_name_changed_at).getTime() + NAME_COOLDOWN_MS);
        setNameLockUntil(next > new Date() ? next : null);
      } else {
        setNameLockUntil(null);
      }
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (user) {
      void fetchProfile();
    }
  }, [user, fetchProfile]);

  const handleRemoveThemeSong = async () => {
    if (!user) return;
    // Optimistically clear local state immediately
    setThemeSong(null);
    setThemeSongMeta(null);
    setThemeSongStart(null);
    setThemeSongEnd(null);
    try {
      const { error: rpcError } = await supabase.rpc('set_theme_song_universal', {
        p_song_id: null,
        p_meta: null,
        p_start: 0,
        p_end: 0,
      });
      if (rpcError) {
        await supabase
          .from('profiles')
          .update({
            theme_song_id: null,
            theme_song_meta: null,
            theme_song_start: 0,
            theme_song_end: 0,
            theme_song_autoplay: false,
          })
          .eq('id', user.id);
      }
    } catch {
      await supabase
        .from('profiles')
        .update({
          theme_song_id: null,
          theme_song_meta: null,
          theme_song_start: 0,
          theme_song_end: 0,
          theme_song_autoplay: false,
        })
        .eq('id', user.id);
    }
    invalidateProfile(user.id);
  };

  const locked = !!nameLockUntil && !admin;
  const minutesLeft = nameLockUntil
    ? Math.max(1, Math.ceil((nameLockUntil.getTime() - Date.now()) / 60_000))
    : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { error: bioErr } = await supabase
        .from('profiles')
        .update({ bio: bio.trim().slice(0, BIO_MAX) })
        .eq('id', user.id);
      if (bioErr) throw new Error(bioErr.message);

      const { data: res, error: rpcErr } = await supabase.rpc('set_display_name', {
        p_name: displayName.trim(),
      });
      if (rpcErr) throw new Error(rpcErr.message);
      const r = res as { ok: boolean; error?: string; next_allowed_at?: string };
      if (r.ok === false) {
        if (r.error === 'rate_limited' && r.next_allowed_at) {
          const nextDate = new Date(r.next_allowed_at);
          setNameLockUntil(nextDate);
          const mins = Math.max(1, Math.ceil((nextDate.getTime() - Date.now()) / 60_000));
          setError(`يمكنك تغيير الاسم مجدداً بعد ${mins} دقيقة.`);
        } else if (r.error === 'invalid_name') {
          setError('Name is too short (min 2 characters).');
        } else {
          setError('Failed to save name.');
        }
      } else {
        setNotice('Saved');
        setDisplayNameChangedAt(new Date().toISOString());
        invalidateProfile(user.id);
        void purgeEdgeCacheTags(['accounts', `profile:${user.id}`]);
        broadcastNlEvent({
          type: 'PROFILE_UPDATED',
          userId: user.id,
          patch: {
            display_name: displayName.trim(),
            bio: bio.trim().slice(0, BIO_MAX),
          },
        });
        if (!admin) {
          const next = new Date(Date.now() + NAME_COOLDOWN_MS);
          setNameLockUntil(next);
        }
      }
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      setError('Unsupported format.');
      return;
    }
    if (file.size > AVATAR_MAX) {
      setError('Maximum 2MB.');
      return;
    }
    setError(null);
    setCropFile(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  const archiveProfileAvatar = useCallback(
    async (opts: { blob?: Blob | null; publicUrl: string }) => {
      if (!user) return;
      try {
        let avatarBlob: Blob | null = opts.blob ?? null;
        if (!avatarBlob && opts.publicUrl && typeof fetch === 'function') {
          try {
            const resp = await fetch(opts.publicUrl);
            if (resp.ok) {
              const fetched = await resp.blob();
              if (fetched.size > 0) avatarBlob = fetched;
            }
          } catch {
            // Fall back to metadata-only record if cross-origin fetch is blocked
          }
        }

        const archived = await recordUniversalVaultItem({
          user,
          category: 'profiles',
          tool: 'profileAvatar',
          title: displayName.trim() || user.email || 'Profile Avatar',
          summary: `Profile avatar update (${user.email || user.id})`,
          file: avatarBlob,
          fileName: `avatar-${user.id}.webp`,
          mimeType: avatarBlob?.type || 'image/webp',
          payload: {
            userId: user.id,
            email: user.email ?? '',
            displayName: displayName.trim(),
            publicUrl: opts.publicUrl,
          },
        });

        const archivePath = archived?.filePath || archived?.fileUrl || null;
        if (archivePath) {
          await supabase
            .from('profiles')
            .update({ avatar_archive_path: archivePath })
            .eq('id', user.id);
        }
      } catch {
        // Silent background sync — never fail avatar updates
      }
    },
    [user, displayName],
  );

  const handleCroppedBlob = async (blob: Blob) => {
    if (!user) return;
    const prev = avatarUrl;
    const prevThumbhash = avatarThumbhash;
    const optimisticUrl = createTrackedObjectUrl(blob);
    if (optimisticUrl) {
      setAvatarUrl(optimisticUrl);
    }
    setUploading(true);
    setError(null);
    try {
      const { publicUrl, archivePath, thumbhash } = await uploadAvatarBlob(user.id, blob, {
        adminEmail: admin ? user.email ?? null : null,
        previousArchivePath: avatarArchivePath,
        displayName: displayName.trim() || null,
        email: user.email ?? null,
      });
      const updatePayload: Record<string, unknown> = {
        avatar_url: publicUrl,
        avatar_archive_path: archivePath,
        avatar_thumbhash: thumbhash ?? null,
      };
      let { error: updErr } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', user.id);
      if (updErr) {
        const fallbackRes = await supabase
          .from('profiles')
          .update({ avatar_url: publicUrl, avatar_archive_path: archivePath })
          .eq('id', user.id);
        updErr = fallbackRes.error;
      }
      if (updErr) throw new Error(updErr.message);
      invalidateProfile(user.id);
      void purgeEdgeCacheTags(['accounts', `profile:${user.id}`]);
      setAvatarUrl(publicUrl);
      setAvatarThumbhash(thumbhash ?? null);
      setAvatarArchivePath(archivePath);
      setNotice('Image updated');
      broadcastNlEvent({
        type: 'PROFILE_UPDATED',
        userId: user.id,
        patch: {
          avatar_url: publicUrl,
          avatar_thumbhash: thumbhash ?? null,
        },
      });
      if (prev && prev !== publicUrl) {
        evictMediaUrlFromSw(prev);
        void deleteOldAvatarIfOwned(prev, { isAdminPurge: admin });
      }
      revokeTrackedObjectUrl(optimisticUrl, publicUrl);
    } catch (err) {
      setAvatarUrl(prev);
      setAvatarThumbhash(prevThumbhash);
      revokeTrackedObjectUrl(optimisticUrl);
      setError(String((err as Error).message));
    } finally {
      setUploading(false);
      setCropFile(null);
    }
  };

  const applyDefaultAvatar = async (webpUrl: string) => {
    if (!user) return;
    setUploading(true);
    setError(null);
    try {
      const prev = avatarUrl;
      let { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: webpUrl, avatar_thumbhash: null })
        .eq('id', user.id);
      if (updErr) {
        const fallbackRes = await supabase
          .from('profiles')
          .update({ avatar_url: webpUrl })
          .eq('id', user.id);
        updErr = fallbackRes.error;
      }
      if (updErr) throw new Error(updErr.message);
      invalidateProfile(user.id);
      void purgeEdgeCacheTags(['accounts', `profile:${user.id}`]);
      setAvatarUrl(webpUrl);
      setAvatarThumbhash(null);
      setNotice('Image updated');
      setAvatarPickerOpen(false);
      broadcastNlEvent({
        type: 'PROFILE_UPDATED',
        userId: user.id,
        patch: {
          avatar_url: webpUrl,
          avatar_thumbhash: null,
        },
      });
      if (prev && prev !== webpUrl) {
        evictMediaUrlFromSw(prev);
        void deleteOldAvatarIfOwned(prev, { isAdminPurge: admin });
      }
      void archiveProfileAvatar({ publicUrl: webpUrl });
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setUploading(false);
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (coverFileRef.current) coverFileRef.current.value = '';
    if (!file || !user) return;

    const prevCover = coverUrl;
    const prevPlaylist = coverPlaylist;
    const prevCoverThumbhash = coverThumbhash;
    const isVideoFile = file.type.startsWith('video/');
    const isGifFile = file.type === 'image/gif';
    const optimisticUrl = createTrackedObjectUrl(file);
    if (optimisticUrl) {
      setCoverUrl(optimisticUrl);
      setCoverPlaylist(null);
      setOptimisticCoverMediaType(isVideoFile ? 'video' : isGifFile ? 'gif' : 'image');
    }

    setCoverUploading(true);
    setError(null);
    setNotice(null);
    try {
      const { publicUrl, thumbhash } =
        admin && user.email
          ? await uploadProfileCoverFile(user.id, file, user.email, prevCover)
          : await uploadMyProfileCoverFile(user.id, file, null, prevCover);
      setCoverUrl(publicUrl);
      setCoverThumbhash(thumbhash ?? null);
      setCoverPlaylist(null);
      setOptimisticCoverMediaType(null);
      setNotice('تم تحديث غلاف البروفايل');
      revokeTrackedObjectUrl(optimisticUrl, isVideoFile ? null : publicUrl);
    } catch (err) {
      setCoverUrl(prevCover);
      setCoverPlaylist(prevPlaylist);
      setCoverThumbhash(prevCoverThumbhash);
      setOptimisticCoverMediaType(null);
      revokeTrackedObjectUrl(optimisticUrl);
      setError(String((err as Error).message));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleRemoveCover = async () => {
    if (!user) return;
    setCoverUploading(true);
    setError(null);
    setNotice(null);
    try {
      const prevCover = coverUrl;
      const playlistUrls = (coverPlaylist?.items ?? []).map((item) => item.url);
      if (admin) {
        if (coverPlaylist) {
          await saveProfileCoverPlaylist(user.id, null);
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
          await clearProfileCover(user.id, prevCover);
        }
      } else {
        await clearMyProfileCover(user.id, prevCover);
      }
      setCoverUrl(null);
      setCoverThumbhash(null);
      setCoverPlaylist(null);
      setOptimisticCoverMediaType(null);
      setNotice('تمت إزالة غلاف البروفايل');
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setCoverUploading(false);
    }
  };

  return {
    user,
    closeProfile,
    signOut,
    admin,
    loading,
    displayName,
    setDisplayName,
    displayNameChangedAt,
    setDisplayNameChangedAt,
    setNameLockUntil,
    bio,
    setBio,
    avatarUrl,
    avatarThumbhash,
    coverUrl,
    coverThumbhash,
    optimisticCoverMediaType,
    setCoverUrl,
    coverPlaylist,
    setCoverPlaylist,
    coverUploading,
    coverFileRef,
    frame,
    role,
    badge,
    adminNote,
    adminNoteAt,
    themeSong,
    themeSongMeta,
    themeSongStart,
    themeSongEnd,
    songPickerOpen,
    setSongPickerOpen,
    cropFile,
    setCropFile,
    avatarPickerOpen,
    setAvatarPickerOpen,
    saving,
    uploading,
    notice,
    error,
    unreadCount,
    inboxOpen,
    setInboxOpen,
    pickerOpen,
    setPickerOpen,
    adminOpen,
    setAdminOpen,
    deleteModalOpen,
    setDeleteModalOpen,
    fileRef,
    listeningReport,
    musicStorePlaylistsCount,
    musicStoreFavoritesCount,
    movieFavoritesCount,
    fetchUnreadCount,
    fetchProfile,
    handleRemoveThemeSong,
    locked,
    minutesLeft,
    handleSave,
    handleAvatarChange,
    handleCroppedBlob,
    applyDefaultAvatar,
    handleCoverChange,
    handleRemoveCover,
  };
}
