import { lazy, Suspense, useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Star, Loader2, ShieldCheck, Pencil, Share2, Check, Camera, Trash2, Layers } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { useAuthActions, useAuthSession } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';
import { buildNlUrl } from '../../utils/nlRouter';
import { AvatarFrame, SmoothAvatarImg } from '../account/components/AvatarFrame';
import { ProfileBackdrop } from '../account/components/ProfileBackdrop';
import { RoleBadgeChips } from '../account/roleBadge';
import { useProfileRating } from './useProfileRating';
import { ThemeSongBar } from '../account/components/ThemeSongBar';
import { ProfileUniversalShowcase } from '../account/components/ProfileUniversalShowcase';
import { fetchPublicProfile, invalidateProfile } from './profileCache';
import {
  uploadProfileCoverFile,
  clearProfileCover,
  saveProfileCoverPlaylist,
  deleteOldAvatarIfOwned,
} from '../account/utils/avatarStorage';
import { ProfileCoverMedia } from '../account/components/ProfileCoverMedia';
import { useCoverPlaylistRotator } from '../account/hooks/useCoverPlaylistRotator';
import { acquireProfileFullscreenLock } from '../account/utils/fullscreenLayerLock';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { ProfileCoverPlaylist } from '../account/utils/coverPlaylistTypes';
import type { ThemeSongMeta } from '../account/themeSongTypes';
import {
  isR2MediaUrl,
  purgeEdgeCacheTags,
  releaseR2Media,
} from '../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  evictMediaUrlFromSw,
  evictMediaUrlsFromSw,
  subscribeNlEvents,
} from '../../utils/nlBroadcastSync';
import '../../styles/components/profile-page.css';
import '../../styles/components/mobile-modals.css';
import '../../styles/components/profile-mobile-fit.css';

const AdminCoverPlaylistModal = lazy(() =>
  import('../account/components/AdminCoverPlaylistModal').then((m) => ({
    default: m.AdminCoverPlaylistModal,
  })),
);

interface PubProfile {
  id: string;
  username_slug?: string | null;
  display_name: string | null;
  avatar_url: string | null;
  avatar_thumbhash?: string | null;
  cover_url?: string | null;
  cover_thumbhash?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  bio: string | null;
  frame: string | null;
  role: string | null;
  badge: string | null;
  created_at: string;
  star_count: number;
  starred_by_me: boolean;
  theme_song_id: string | null;
  theme_song_meta?: ThemeSongMeta | null;
  theme_song_autoplay: boolean;
  theme_song_start: number | null;
  theme_song_end: number | null;
}

interface Pub {
  profile: PubProfile | null;
  songs: Array<{ song_id: string }>;
  movies: Array<{ tmdb_id: number; media_type: string; title: string; poster_path: string }>;
}

export function PublicProfilePanel({
  id,
  onClose,
  onNavigateAway,
  onChanged,
  onResolvedSlug,
  initialListSlug,
  onListSlugChange,
}: {
  id: string;
  onClose: () => void;
  onNavigateAway?: () => void;
  onChanged?: () => void;
  onResolvedSlug?: (slug: string) => void;
  initialListSlug?: string | null;
  onListSlugChange?: (slug: string | null) => void;
}) {
  const { user } = useAuthSession();
  const { openProfile } = useAuthActions();
  const admin = isAdmin(user?.email);
  const { toggle, adminSet } = useProfileRating();
  const [data, setData] = useState<Pub | null>(null);
  const [count, setCount] = useState(0);
  const [mine, setMine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bonus, setBonus] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [confirmClearAvatar, setConfirmClearAvatar] = useState(false);
  const [clearingAvatar, setClearingAvatar] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverPlaylistOpen, setCoverPlaylistOpen] = useState(false);
  const [optimisticCoverMediaType, setOptimisticCoverMediaType] = useState<
    'image' | 'gif' | 'video' | null
  >(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);
  const activeObjectUrlsRef = useRef<Set<string>>(new Set());
  const coverRotator = useCoverPlaylistRotator(
    data?.profile?.cover_url,
    data?.profile?.cover_playlist,
  );

  // Guarantee zero object URL memory leaks if panel closes during an in-flight cover upload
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

  // Zero-network cross-tab sync for open public profile
  useEffect(() => {
    return subscribeNlEvents((event) => {
      if (event.type !== 'PROFILE_UPDATED' || event.userId !== id) return;
      const patch = event.patch;
      setData((prev) => {
        if (!prev?.profile) return prev;
        return {
          ...prev,
          profile: {
            ...prev.profile,
            ...(patch.display_name !== undefined ? { display_name: patch.display_name } : {}),
            ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
            ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
            ...(patch.avatar_thumbhash !== undefined
              ? { avatar_thumbhash: patch.avatar_thumbhash }
              : {}),
            ...(patch.cover_url !== undefined ? { cover_url: patch.cover_url } : {}),
            ...(patch.cover_thumbhash !== undefined
              ? { cover_thumbhash: patch.cover_thumbhash }
              : {}),
            ...(patch.cover_playlist !== undefined ? { cover_playlist: patch.cover_playlist } : {}),
            ...(patch.frame !== undefined ? { frame: patch.frame } : {}),
            ...(patch.role !== undefined ? { role: patch.role } : {}),
            ...(patch.badge !== undefined ? { badge: patch.badge } : {}),
            ...(patch.star_count !== undefined ? { star_count: patch.star_count } : {}),
            ...(patch.starred_by_me !== undefined ? { starred_by_me: patch.starred_by_me } : {}),
          },
        };
      });
      if (patch.star_count !== undefined) setCount(patch.star_count);
      if (patch.starred_by_me !== undefined) setMine(patch.starred_by_me);
    });
  }, [id]);

  useEffect(() => {
    document.documentElement.classList.add('nl-modal-open');
    const releaseLock = acquireProfileFullscreenLock();
    return () => {
      document.documentElement.classList.remove('nl-modal-open');
      releaseLock();
    };
  }, []);

  const fetchProfile = useCallback(
    async (force = false, signal?: AbortSignal) => {
      try {
        const d = await fetchPublicProfile(id, { force, signal });
        if (signal?.aborted) return;
        if (d) {
          const parsed = d as Pub;
          setData(parsed);
          setCount(parsed.profile?.star_count ?? 0);
          setMine(parsed.profile?.starred_by_me ?? false);
          if (parsed.profile?.username_slug) {
            onResolvedSlug?.(parsed.profile.username_slug);
          }
        }
      } catch (err) {
        if (
          signal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        console.error('[PublicProfilePanel] fetch failed', err);
      }
    },
    [id, onResolvedSlug],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchProfile(false, controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchProfile]);

  const onStar = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await toggle(id);
      setCount(r.star_count);
      setMine(r.starred_by_me);
      setData((prev) =>
        prev?.profile
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                star_count: r.star_count,
                starred_by_me: r.starred_by_me,
              },
            }
          : prev,
      );
      invalidateProfile(id);
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const onAdminSet = async () => {
    const n = parseInt(bonus, 10);
    if (Number.isNaN(n)) return;
    await adminSet(id, n);
    setBonus('');
    await fetchProfile(true);
    onChanged?.();
  };

  const handleAdminClearThemeSong = async () => {
    const { error } = await supabase.rpc('admin_clear_user_theme_song', { p_user_id: id });
    if (error) {
      await supabase.rpc('admin_clear_theme_song', { target: id });
    }
    invalidateProfile(id);
    await fetchProfile(true);
  };

  const handleAdminClearAvatar = async () => {
    if (clearingAvatar) return;
    setClearingAvatar(true);
    try {
      const prevAvatarUrl = data?.profile?.avatar_url ?? null;
      const { error } = await supabase.rpc('admin_clear_avatar', { target: id });
      if (error) {
        console.error('[admin_clear_avatar] failed', error);
        return;
      }
      setConfirmClearAvatar(false);
      try {
        await supabase
          .from('profiles')
          .update({ avatar_thumbhash: null })
          .eq('id', id);
      } catch {
        // Non-fatal if column is unavailable
      }
      if (prevAvatarUrl) {
        evictMediaUrlFromSw(prevAvatarUrl);
        void deleteOldAvatarIfOwned(prevAvatarUrl, { isAdminPurge: true });
      }
      invalidateProfile(id);
      void purgeEdgeCacheTags(['accounts', `profile:${id}`]);
      broadcastNlEvent({
        type: 'PROFILE_UPDATED',
        userId: id,
        patch: { avatar_url: null, avatar_thumbhash: null },
      });
      await fetchProfile(true);
      onChanged?.();
    } finally {
      setClearingAvatar(false);
    }
  };

  const handleAdminCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (coverFileRef.current) coverFileRef.current.value = '';
    if (!file || !admin || !user?.email) return;

    const prevCoverUrl = data?.profile?.cover_url ?? null;
    const prevCoverThumbhash = data?.profile?.cover_thumbhash ?? null;
    const prevCoverPlaylist = data?.profile?.cover_playlist ?? null;
    const isVideoFile = file.type.startsWith('video/');
    const isGifFile = file.type === 'image/gif';

    let optimisticUrl: string | null = null;
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        optimisticUrl = URL.createObjectURL(file);
        activeObjectUrlsRef.current.add(optimisticUrl);
      } catch {
        optimisticUrl = null;
      }
    }

    const revokePreview = (permanentImgUrl?: string | null) => {
      if (!optimisticUrl) return;
      const target = optimisticUrl;
      const doRevoke = () => {
        activeObjectUrlsRef.current.delete(target);
        try {
          URL.revokeObjectURL(target);
        } catch {
          // ignore revoke error
        }
      };
      if (!permanentImgUrl || typeof window === 'undefined' || typeof Image === 'undefined') {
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
      probe.src = permanentImgUrl;
    };

    if (optimisticUrl) {
      setOptimisticCoverMediaType(isVideoFile ? 'video' : isGifFile ? 'gif' : 'image');
      setData((prev) =>
        prev?.profile
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                cover_url: optimisticUrl,
                cover_playlist: null,
              },
            }
          : prev,
      );
    }

    setCoverUploading(true);
    setCoverError(null);
    try {
      const { publicUrl, thumbhash } = await uploadProfileCoverFile(
        id,
        file,
        user.email,
        prevCoverUrl,
      );
      setOptimisticCoverMediaType(null);
      setData((prev) =>
        prev?.profile
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                cover_url: publicUrl,
                cover_thumbhash: thumbhash ?? null,
                cover_playlist: null,
              },
            }
          : prev,
      );
      revokePreview(isVideoFile ? null : publicUrl);
      onChanged?.();
    } catch (err) {
      setOptimisticCoverMediaType(null);
      setData((prev) =>
        prev?.profile
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                cover_url: prevCoverUrl,
                cover_thumbhash: prevCoverThumbhash,
                cover_playlist: prevCoverPlaylist,
              },
            }
          : prev,
      );
      revokePreview();
      setCoverError(String((err as Error).message));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleAdminRemoveCover = async () => {
    if (!admin || coverUploading) return;
    setCoverUploading(true);
    setCoverError(null);
    try {
      const prevCoverUrl = data?.profile?.cover_url ?? null;
      const playlistUrls = (data?.profile?.cover_playlist?.items ?? []).map((item) => item.url);
      if (data?.profile?.cover_playlist) {
        await saveProfileCoverPlaylist(id, null);
        const r2Urls = Array.from(
          new Set(
            [prevCoverUrl, ...playlistUrls].filter((u): u is string => Boolean(u && isR2MediaUrl(u))),
          ),
        );
        if (r2Urls.length > 0) {
          evictMediaUrlsFromSw(r2Urls);
          void Promise.allSettled(
            r2Urls.map((url) => releaseR2Media({ url, isAdminPurge: true })),
          );
        }
      } else {
        await clearProfileCover(id, prevCoverUrl);
      }
      await fetchProfile(true);
      onChanged?.();
    } catch (err) {
      setCoverError(String((err as Error).message));
    } finally {
      setCoverUploading(false);
    }
  };

  const handleClose = () => {
    onClose();
  };

  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y({
    active: true,
    onClose: handleClose,
    containerRef: dialogRef,
    priority: 20,
    layerId: 'public-profile-panel',
  });

  const handleEditOwnProfile = () => {
    handleClose();
    openProfile();
  };

  const p = data?.profile;
  const isOwner = Boolean(user && p && p.id === user.id);

  const handleShareProfile = () => {
    if (!p) return;
    const slugOrId = p.username_slug?.trim() || p.id;
    const path = buildNlUrl({ page: 'accounts', itemId: slugOrId });
    const fullUrl = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(fullUrl);
    }
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  };

  return createPortal(
    <div ref={dialogRef} className="nl-profile-overlay max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]" onMouseDown={handleClose}>
      <ProfileBackdrop />

      <section
        className="nl-crystal-shell text-white"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="Public Profile"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="nl-sheet-grabber" aria-hidden="true" />

        {/* Sticky Top Bar */}
        <header className="nl-win-topbar" dir="ltr">
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs sm:text-sm font-extrabold text-white/95 truncate">
              {p?.username_slug ? `@${p.username_slug}` : p?.display_name || 'Public Profile'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOwner && (
              <button
                type="button"
                onClick={handleEditOwnProfile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/12 hover:bg-white/22 border border-white/22 text-white transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Pencil size={13} />
                <span>Edit Profile</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleShareProfile}
              disabled={!p}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {copiedShare ? (
                <>
                  <Check size={13} className="text-emerald-300" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 size={13} />
                  <span>Share</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="icon-btn shrink-0"
              onClick={handleClose}
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="nl-win-body space-y-3.5 sm:space-y-5">
          {!p ? (
            <p className="profile-loading">
              <Loader2 className="spin" size={18} /> Loading...
            </p>
          ) : (
            <>
              {/* Wide Cinematic Horizontal Hero */}
              <div className="nl-glass-pane nl-pub-hero-card relative isolate overflow-hidden p-3.5 sm:p-6">
                {coverRotator.activeUrl && (
                  <>
                    <ProfileCoverMedia
                      url={coverRotator.activeUrl}
                      mediaType={
                        coverRotator.activeItem?.mediaType ??
                        optimisticCoverMediaType ??
                        undefined
                      }
                      thumbhash={p.cover_thumbhash ?? null}
                      className="absolute inset-0 z-0 w-full h-full object-cover object-center pointer-events-none select-none"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-black/70 via-black/35 to-black/25"
                    />
                  </>
                )}
                {admin && (
                  <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => coverFileRef.current?.click()}
                      disabled={coverUploading}
                      title="تغيير غلاف البروفايل"
                      aria-label="تغيير غلاف البروفايل"
                      className="h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    >
                      {coverUploading ? <Loader2 className="spin" size={14} /> : <Camera size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverPlaylistOpen(true)}
                      disabled={coverUploading}
                      title="إدارة مجموعة الأغلفة والتوقيت"
                      aria-label="إدارة مجموعة الأغلفة والتوقيت"
                      className="h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 text-[#85ced1] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    >
                      <Layers size={14} />
                    </button>
                    {coverRotator.activeUrl && (
                      <button
                        type="button"
                        onClick={() => void handleAdminRemoveCover()}
                        disabled={coverUploading}
                        title="إزالة الغلاف"
                        aria-label="إزالة الغلاف"
                        className="h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-black/60 hover:bg-rose-600/85 border border-white/25 text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                    <input
                      ref={coverFileRef}
                      type="file"
                      accept="image/webp,image/png,image/jpeg,image/avif,image/gif,video/mp4,video/webm,video/quicktime"
                      hidden
                      onChange={(e) => void handleAdminCoverChange(e)}
                    />
                  </div>
                )}
                <div className="nl-pub-hero-fg relative z-20 pointer-events-none">
                {coverError && (
                  <p className="mb-3 text-xs font-semibold text-rose-200 bg-rose-950/60 border border-rose-400/35 rounded-xl px-3 py-1.5 pointer-events-auto">
                    {coverError}
                  </p>
                )}
                <div className="nl-pub-hero-grid">
                  {/* Identity + Serif Bio Quote */}
                  <div className="nl-pub-identity-row flex items-center gap-3 sm:gap-5 min-w-0 pointer-events-auto">
                    <AvatarFrame
                      frame={p.frame}
                      size={112}
                      withMist
                      thumbhash={p.avatar_thumbhash ?? null}
                    >
                      {p.avatar_url ? (
                        <SmoothAvatarImg
                          src={p.avatar_url}
                          hasThumbhash={Boolean(p.avatar_thumbhash)}
                          alt=""
                          decoding="async"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="nl-pub__ph">
                          {(p.display_name || 'NL').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </AvatarFrame>

                    <div className="min-w-0 flex-1 w-full sm:w-auto space-y-1 sm:space-y-2">
                      <h2 className="text-lg sm:text-2xl font-extrabold text-white m-0 truncate">
                        {p.display_name || 'User'}
                      </h2>
                      <div>
                        <RoleBadgeChips role={p.role} badge={p.badge} />
                      </div>
                      {p.bio && (
                        <blockquote
                          className="m-0 pt-0.5 sm:pt-1 text-xs sm:text-[15px] leading-snug sm:leading-relaxed text-white/90"
                          style={{ fontFamily: 'var(--nl-serif)' }}
                        >
                          &ldquo;{p.bio}&rdquo;
                        </blockquote>
                      )}
                    </div>
                  </div>

                  {/* Star / Share / Admin Actions */}
                  <div className="flex flex-col gap-2.5 sm:gap-3 min-w-0 pointer-events-none" dir="ltr">
                    <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2 sm:gap-2.5 pointer-events-auto">
                      <button
                        type="button"
                        onClick={onStar}
                        disabled={busy}
                        className={`inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-1.5 sm:px-5 sm:py-2.5 rounded-full text-xs sm:text-sm font-extrabold border transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                          mine
                            ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                            : 'bg-white/10 hover:bg-white/18 border-white/20 text-white'
                        }`}
                      >
                        <Star size={15} fill={mine ? 'currentColor' : 'none'} />
                        <span>{count}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShareProfile}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-full text-[11px] sm:text-xs font-bold bg-white/10 hover:bg-white/18 border border-white/20 text-white transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedShare ? (
                          <>
                            <Check size={13} className="text-emerald-300" />
                            <span>Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 size={13} />
                            <span>Share Profile</span>
                          </>
                        )}
                      </button>
                    </div>

                    {admin && (
                      <div className="rounded-2xl bg-rose-500/12 border border-rose-400/30 p-3 flex flex-wrap items-center gap-2 text-xs text-rose-200 pointer-events-auto">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <ShieldCheck size={14} />
                          <span>Manage Stars</span>
                        </span>
                        <input
                          type="number"
                          value={bonus}
                          onChange={(e) => setBonus(e.target.value)}
                          placeholder="0"
                          className="w-16 min-h-[44px] lg:min-h-0 rounded-lg bg-black/40 border border-white/20 px-2 py-1 text-base lg:text-xs text-white text-center outline-none"
                        />
                        <button
                          type="button"
                          onClick={onAdminSet}
                          className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold cursor-pointer"
                        >
                          Apply
                        </button>
                        {confirmClearAvatar ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={clearingAvatar}
                              onClick={() => void handleAdminClearAvatar()}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                            >
                              {clearingAvatar ? 'Clearing...' : 'Confirm Clear'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearAvatar(false)}
                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearAvatar(true)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-100 font-semibold cursor-pointer"
                          >
                            Remove Picture (Censorship)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                </div>
                {Boolean(p.theme_song_id || p.theme_song_meta) && (
                  <ThemeSongBar
                    variant="dock"
                    songId={p.theme_song_id}
                    themeSongMeta={p.theme_song_meta}
                    start={p.theme_song_start}
                    end={p.theme_song_end}
                    canRemove={admin}
                    onRemove={admin ? handleAdminClearThemeSong : undefined}
                  />
                )}
              </div>

              {/* Full-Width Universal Showcase */}
              <div className="w-full">
                <ProfileUniversalShowcase
                  userId={p.id}
                  isOwner={isOwner}
                  isAdminViewer={admin}
                  isPublicView={true}
                  profileSlug={p.username_slug ?? p.id}
                  initialListSlug={initialListSlug}
                  onListSlugChange={onListSlugChange}
                  onCloseParent={() => {
                    handleClose();
                    onNavigateAway?.();
                  }}
                />
              </div>
            </>
          )}
        </div>
      </section>

      {admin && coverPlaylistOpen && p && user?.email && (
        <Suspense fallback={null}>
          <AdminCoverPlaylistModal
            open={coverPlaylistOpen}
            targetUserId={p.id}
            targetLabel={p.display_name || p.username_slug || p.id}
            adminEmail={user.email}
            initialPlaylist={p.cover_playlist}
            initialCoverUrl={p.cover_url}
            onClose={() => setCoverPlaylistOpen(false)}
            onSaved={() => {
              void fetchProfile(true);
              onChanged?.();
            }}
          />
        </Suspense>
      )}
    </div>,
    document.body,
  );
}
