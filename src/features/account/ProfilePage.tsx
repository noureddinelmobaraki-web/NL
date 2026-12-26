/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import '../../styles/components/mobile-modals.css';
import '../../styles/components/profile-mobile-fit.css';
import { createPortal } from 'react-dom';
import {
  X,
  Camera,
  Save,
  Loader2,
  Star,
  Clock,
  ShieldCheck,
  Trash2,
  LogOut,
  Music2,
  Bell,
  Bookmark,
  Film,
  Layers,
  ListMusic,
  Eye,
  Sparkles,
} from 'lucide-react';
import { AvatarFrame, SmoothAvatarImg } from './components/AvatarFrame';
import { ProfileBackdrop } from './components/ProfileBackdrop';
import { ProfileCoverMedia } from './components/ProfileCoverMedia';
import { RoleBadgeChips } from './roleBadge';
import { ThemeSongBar } from './components/ThemeSongBar';
import { AvatarCropModal } from './components/AvatarCropModal';
import { ProfileActivityReport } from './components/ProfileActivityReport';
import { useProfileViewport } from './hooks/useProfileViewport';
import { useCoverPlaylistRotator } from './hooks/useCoverPlaylistRotator';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  useProfilePageState,
  BIO_MAX,
  AVATAR_TYPES,
  NAME_COOLDOWN_MS,
} from './useProfilePageState';
import {
  WelcomeDisplayNameModal,
  shouldPromptWelcomeDisplayName,
} from './components/WelcomeDisplayNameModal';
import { acquireProfileFullscreenLock } from './utils/fullscreenLayerLock';
import { openAdminCommandCenter } from '../admin/adminCommandCenterBus';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import '../../styles/components/profile-page.css';

const ProfileUniversalShowcase = lazy(() =>
  import('./components/ProfileUniversalShowcase').then((m) => ({
    default: m.ProfileUniversalShowcase,
  })),
);

const FeaturedPicker = lazy(() =>
  import('./components/FeaturedPicker').then((m) => ({ default: m.FeaturedPicker })),
);

const DeleteAccountModal = lazy(() =>
  import('./DeleteAccountModal').then((m) => ({ default: m.DeleteAccountModal })),
);

const ThemeSongPicker = lazy(() =>
  import('./components/ThemeSongPicker').then((m) => ({ default: m.ThemeSongPicker })),
);

const InboxPanel = lazy(() =>
  import('./components/InboxPanel').then((m) => ({ default: m.InboxPanel })),
);

const AvatarPickerModal = lazy(() =>
  import('./components/AvatarPickerModal').then((m) => ({ default: m.AvatarPickerModal })),
);

const PublicProfilePanel = lazy(() =>
  import('../accounts/PublicProfilePanel').then((m) => ({ default: m.PublicProfilePanel })),
);

const AdminCoverPlaylistModal = lazy(() =>
  import('./components/AdminCoverPlaylistModal').then((m) => ({
    default: m.AdminCoverPlaylistModal,
  })),
);

export default function ProfilePage() {
  const {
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
  } = useProfilePageState();

  const { isMobile } = useProfileViewport();
  const [publicViewOpen, setPublicViewOpen] = useState(false);
  const [coverPlaylistOpen, setCoverPlaylistOpen] = useState(false);
  const [welcomeDismissedInSession, setWelcomeDismissedInSession] = useState(false);
  const [showDisplayNameHint, setShowDisplayNameHint] = useState(false);
  const displayNameInputRef = useRef<HTMLInputElement | null>(null);
  const coverRotator = useCoverPlaylistRotator(coverUrl, coverPlaylist);

  useEffect(() => {
    if (!user) return undefined;
    document.documentElement.classList.add('nl-modal-open');
    const releaseLock = acquireProfileFullscreenLock();
    return () => {
      document.documentElement.classList.remove('nl-modal-open');
      releaseLock();
    };
  }, [user]);

  useEffect(() => {
    if (loading || !user) return undefined;
    let shouldFocus = false;
    try {
      shouldFocus = window.sessionStorage.getItem('nl_focus_display_name') === '1';
      if (shouldFocus) {
        window.sessionStorage.removeItem('nl_focus_display_name');
      }
    } catch {
      shouldFocus = false;
    }
    if (!shouldFocus) return undefined;

    setShowDisplayNameHint(true);
    setWelcomeDismissedInSession(true);

    const frameId = window.requestAnimationFrame(() => {
      const el = displayNameInputRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      el.select();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [loading, user]);

  const profileRef = useRef({
    user,
    loading,
    admin,
    displayName,
    bio,
    locked,
    saving,
    unreadCount,
    inboxOpen,
    pickerOpen,
    publicViewOpen,
    songPickerOpen,
    musicStoreFavoritesCount,
    musicStorePlaylistsCount,
    movieFavoritesCount,
    setInboxOpen,
    setPickerOpen,
    setPublicViewOpen,
    setSongPickerOpen,
    setDisplayName,
    setBio,
    closeProfile,
  });
  profileRef.current = {
    user,
    loading,
    admin,
    displayName,
    bio,
    locked,
    saving,
    unreadCount,
    inboxOpen,
    pickerOpen,
    publicViewOpen,
    songPickerOpen,
    musicStoreFavoritesCount,
    musicStorePlaylistsCount,
    movieFavoritesCount,
    setInboxOpen,
    setPickerOpen,
    setPublicViewOpen,
    setSongPickerOpen,
    setDisplayName,
    setBio,
    closeProfile,
  };

  useEffect(() => {
    const readState = (scope?: string): Record<string, unknown> => {
      const s = profileRef.current;
      const base: Record<string, unknown> = {
        signedIn: Boolean(s.user),
        loading: s.loading,
        activePanel: s.publicViewOpen
          ? 'public_preview'
          : s.inboxOpen
            ? 'inbox'
            : s.pickerOpen
              ? 'featured_picker'
              : s.songPickerOpen
                ? 'song_picker'
                : 'overview',
      };
      if (!s.user) return base;
      const wantAll = !scope || scope === 'all';
      if (wantAll || scope === 'stats') {
        base.displayName = s.displayName;
        base.hasBio = Boolean(s.bio.trim());
        base.nameLocked = s.locked;
        base.favoriteSongs = s.musicStoreFavoritesCount;
        base.playlists = s.musicStorePlaylistsCount;
        base.favoriteMovies = s.movieFavoritesCount;
      }
      if (wantAll || scope === 'inbox') {
        base.unreadCount = s.unreadCount;
      }
      return base;
    };

    const handler = (command: string, params?: Record<string, unknown>) => {
      const s = profileRef.current;
      const cmd = command.trim().toLowerCase();

      if (cmd === 'read_state') {
        return {
          ok: true,
          message: 'Profile state loaded.',
          data: readState(typeof params?.scope === 'string' ? params.scope : undefined),
        };
      }

      if (
        cmd === 'delete_account' ||
        cmd === 'sign_out' ||
        cmd === 'logout' ||
        cmd === 'admin_panel' ||
        cmd === 'open_admin'
      ) {
        return {
          ok: false,
          message: 'This account action is blocked during voice sessions.',
        };
      }

      if (!s.user) {
        return { ok: false, message: 'No signed-in profile is currently open.' };
      }

      if (cmd === 'open_panel') {
        const panel = typeof params?.panel === 'string' ? params.panel.trim().toLowerCase() : 'close';
        if (panel === 'close') {
          s.setPublicViewOpen(false);
          s.setInboxOpen(false);
          s.setPickerOpen(false);
          s.setSongPickerOpen(false);
          return { ok: true, message: 'Closed profile panel.' };
        }
        if (panel === 'public_preview') {
          s.setInboxOpen(false);
          s.setPickerOpen(false);
          s.setSongPickerOpen(false);
          s.setPublicViewOpen(true);
          return { ok: true, message: 'Opened public profile preview.' };
        }
        if (panel === 'inbox') {
          s.setPublicViewOpen(false);
          s.setPickerOpen(false);
          s.setSongPickerOpen(false);
          s.setInboxOpen(true);
          return { ok: true, message: 'Opened suggestion box.' };
        }
        if (panel === 'featured_picker') {
          s.setPublicViewOpen(false);
          s.setInboxOpen(false);
          s.setSongPickerOpen(false);
          s.setPickerOpen(true);
          return { ok: true, message: 'Opened featured showcase picker.' };
        }
        return { ok: false, message: `Unsupported profile panel: ${panel}` };
      }

      if (cmd === 'share_profile') {
        const shareUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/NL/accounts/${encodeURIComponent(s.user.id)}`
            : '';
        if (shareUrl && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(shareUrl).catch(() => {});
        }
        return {
          ok: true,
          message: 'Profile link is ready to share.',
          data: { url: shareUrl },
        };
      }

      if (cmd === 'update_profile') {
        if (params?.confirmed !== true) {
          return {
            ok: false,
            message: 'Please confirm before updating your profile details.',
            data: { requiresConfirmation: true },
          };
        }
        if (typeof params?.displayName === 'string' && !s.locked) {
          s.setDisplayName(params.displayName.slice(0, 48));
        }
        if (typeof params?.bio === 'string') {
          s.setBio(params.bio.slice(0, BIO_MAX));
        }
        return { ok: true, message: 'Updated profile draft. Tap Save to apply changes.' };
      }

      if (
        cmd === 'update_featured' ||
        cmd === 'manage_list' ||
        cmd === 'remove_diary_entry'
      ) {
        if (params?.confirmed !== true) {
          return {
            ok: false,
            message: 'Please confirm before modifying your saved library or showcase.',
            data: { requiresConfirmation: true },
          };
        }
        if (cmd === 'update_featured') {
          s.setPickerOpen(true);
          return { ok: true, message: 'Opened featured showcase picker.' };
        }
        return { ok: false, message: 'Manage lists and diary entries directly inside My Library.' };
      }

      if (cmd === 'set_tab' || cmd === 'set_subfilter' || cmd === 'open_item') {
        return {
          ok: false,
          message: 'This showcase section is managed directly inside the library view.',
        };
      }

      return { ok: false, message: `Unsupported profile command: ${command}` };
    };

    const unregisterHandler = registerPageCommandHandler('profile', handler);
    const unregisterReader = registerPageStateReader('profile', readState);
    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y({
    active: Boolean(user),
    onClose: closeProfile,
    containerRef: dialogRef,
    priority: 20,
    layerId: 'profile-page-modal',
  });

  if (!user) return null;

  const showWelcomeNameModal =
    !loading &&
    !welcomeDismissedInSession &&
    shouldPromptWelcomeDisplayName({
      userId: user.id,
      userEmail: user.email,
      isAdminUser: admin,
      displayName,
      displayNameChangedAt,
    });

  return createPortal(
    <div ref={dialogRef} className="nl-profile-overlay" onMouseDown={closeProfile}>
      <ProfileBackdrop />

      <section
        className="nl-crystal-shell text-white"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Profile"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="nl-sheet-grabber" aria-hidden="true" />

        {/* Sticky Full-Width Top Bar */}
        <header className="nl-win-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              className="icon-btn relative shrink-0"
              onClick={() => setInboxOpen(true)}
              aria-label="Suggestion Box"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 shadow-lg">
                  {unreadCount}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white m-0 truncate">
                My Profile
              </h1>
              <p className="text-[11px] text-white/75 m-0 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles size={13} />
              <span>Showcase</span>
            </button>
            <button
              type="button"
              onClick={() => setPublicViewOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye size={13} />
              <span className={isMobile ? 'sr-only' : ''}>Public View</span>
            </button>
            <button
              type="button"
              className="icon-btn shrink-0"
              onClick={closeProfile}
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="nl-win-body">
          {loading ? (
            <p className="profile-loading">
              <Loader2 className="spin" size={20} /> Loading...…
            </p>
          ) : (
            <div className="nl-owner-grid">
              {/* Sticky Editorial Rail */}
              <aside className="nl-owner-rail">
                {/* Identity & Theme Song Card */}
                <div className="nl-glass-pane relative overflow-hidden p-3.5 sm:p-5 flex flex-col items-center text-center gap-2 sm:gap-3">
                  {coverRotator.activeUrl && (
                    <>
                      <ProfileCoverMedia
                        url={coverRotator.activeUrl}
                        mediaType={
                          coverRotator.activeItem?.mediaType ??
                          optimisticCoverMediaType ??
                          undefined
                        }
                        thumbhash={coverThumbhash}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-black/15"
                      />
                    </>
                  )}
                  <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => coverFileRef.current?.click()}
                      disabled={coverUploading}
                      title="تغيير الغلاف (صورة أو فيديو)"
                      aria-label="تغيير الغلاف (صورة أو فيديو)"
                      className="h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    >
                      {coverUploading ? <Loader2 className="spin" size={14} /> : <Camera size={14} />}
                    </button>
                    {admin && (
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
                    )}
                    {coverRotator.activeUrl && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveCover()}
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
                      onChange={(e) => void handleCoverChange(e)}
                    />
                  </div>
                  <div className="relative z-10 pointer-events-none flex flex-col items-center text-center gap-3 w-full">
                    <div className="profile-avatar-wrap pointer-events-auto">
                      <AvatarFrame frame={frame} size={104} withMist thumbhash={avatarThumbhash}>
                        {avatarUrl ? (
                          <SmoothAvatarImg
                            src={avatarUrl}
                            hasThumbhash={Boolean(avatarThumbhash)}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="profile-noavatar">
                            {(displayName || 'NL').slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </AvatarFrame>
                      <button
                        type="button"
                        className="profile-cam"
                        onClick={() => setAvatarPickerOpen(true)}
                        disabled={uploading}
                        aria-label="Change picture"
                      >
                        {uploading ? <Loader2 className="spin" size={16} /> : <Camera size={16} />}
                      </button>
                      <input
                        ref={fileRef}
                        type="file"
                        accept={AVATAR_TYPES.join(',')}
                        className="profile-avatar__input"
                        hidden
                        onChange={handleAvatarChange}
                      />
                    </div>

                    <div className="space-y-1 min-w-0 w-full">
                      <h2 className="text-lg font-extrabold text-white m-0 truncate">
                        {displayName || 'NL Member'}
                      </h2>
                      <RoleBadgeChips role={role} badge={badge} />
                      <p className="profile-email text-xs text-zinc-300/80 m-0 truncate">
                        {user.email}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="profile-theme-edit !m-0 pointer-events-auto"
                      onClick={() => setSongPickerOpen(true)}
                    >
                      <Music2 size={14} />
                      <span>
                        {themeSong || themeSongMeta?.url
                          ? 'Change profile song'
                          : 'Choose a song for your profile'}
                      </span>
                    </button>

                    {adminNote && (
                      <div className="profile-admin-msg w-full text-left pointer-events-auto">
                        <ShieldCheck size={15} className="shrink-0 mt-0.5" />
                        <div>
                          <strong>Message from Admin</strong>
                          <p>{adminNote}</p>
                          {adminNoteAt && (
                            <time>{new Date(adminNoteAt).toLocaleDateString()}</time>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  {Boolean(themeSong || themeSongMeta) && (
                    <ThemeSongBar
                      variant="dock"
                      songId={themeSong}
                      themeSongMeta={themeSongMeta}
                      start={themeSongStart}
                      end={themeSongEnd}
                      canRemove={true}
                      onRemove={handleRemoveThemeSong}
                    />
                  )}
                </div>

                {/* 3-Stat Soft-Glow Ribbon */}
                <div className="nl-glass-pane p-3.5 grid grid-cols-3 gap-2 text-center">
                  <div className="flex flex-col items-center">
                    <div
                      className="nl-soft-orb"
                      style={{ '--glow': '#85ced1' } as CSSProperties}
                    >
                      <Music2 size={15} className="text-[#85ced1]" />
                    </div>
                    <span className="block text-lg font-extrabold text-white tabular-nums leading-tight">
                      {musicStoreFavoritesCount}
                    </span>
                    <span className="text-[11px] text-zinc-300/80">Favorite Song</span>
                  </div>
                  <div className="flex flex-col items-center border-x border-white/12 px-1">
                    <div
                      className="nl-soft-orb"
                      style={{ '--glow': '#bb2649' } as CSSProperties}
                    >
                      <ListMusic size={15} className="text-rose-300" />
                    </div>
                    <span className="block text-lg font-extrabold text-white tabular-nums leading-tight">
                      {musicStorePlaylistsCount}
                    </span>
                    <span className="text-[11px] text-zinc-300/80">Playlist</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <div
                      className="nl-soft-orb"
                      style={{ '--glow': '#fbbf24' } as CSSProperties}
                    >
                      <Film size={15} className="text-amber-300" />
                    </div>
                    <span className="block text-lg font-extrabold text-white tabular-nums leading-tight">
                      {movieFavoritesCount}
                    </span>
                    <span className="text-[11px] text-zinc-300/80">Favorite Movie</span>
                  </div>
                </div>

                {/* Edit Profile Form */}
                <form className="nl-glass-pane p-4 flex flex-col gap-3" onSubmit={handleSave}>
                  {showDisplayNameHint && !displayNameChangedAt && (
                    <div
                      dir="rtl"
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#85ced1]/45 bg-[#85ced1]/12 px-3 py-2 text-xs text-[#d6f5f6]"
                    >
                      <span className="leading-relaxed">
                        مرحباً بك! اختر اسمك الظاهر على المنصة ثم اضغط حفظ.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowDisplayNameHint(false)}
                        aria-label="إخفاء التنبيه"
                        className="shrink-0 rounded-md p-0.5 text-[#85ced1]/80 hover:bg-white/10 hover:text-white"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                  <label className="profile-field !w-full" htmlFor="nl-profile-display-name">
                    Display Name
                    <input
                      ref={displayNameInputRef}
                      id="nl-profile-display-name"
                      aria-label="Display Name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={48}
                      disabled={locked}
                      placeholder="Your display name"
                    />
                  </label>
                  {locked && (
                    <p className="profile-name-lock m-0" dir="rtl">
                      <Clock size={13} /> يمكنك تغيير الاسم مجدداً بعد {minutesLeft} دقيقة.
                    </p>
                  )}

                  <label className="profile-field !w-full" htmlFor="nl-profile-bio">
                    About
                    <textarea
                      id="nl-profile-bio"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      maxLength={BIO_MAX}
                      rows={3}
                      placeholder="Introduce yourself…"
                    />
                    <span className="profile-counter tabular-nums">
                      {bio.length}/{BIO_MAX}
                    </span>
                  </label>

                  {error && <p className="profile-section-error m-0">{error}</p>}
                  {notice && <p className="profile-notice m-0">{notice}</p>}

                  <div className="profile-actions !mt-1">
                    <button
                      type="submit"
                      className="btn-accent flex-1 justify-center min-h-[44px] lg:min-h-0"
                      disabled={saving}
                    >
                      {saving ? <Loader2 className="spin" size={16} /> : <Save size={16} />} Save
                    </button>
                    <button
                      type="button"
                      className="btn-ghost flex-1 justify-center min-h-[44px] lg:min-h-0"
                      onClick={() => setPickerOpen(true)}
                    >
                      <Star size={16} /> Featured
                    </button>
                  </div>
                </form>

                {/* Activity Report */}
                <ProfileActivityReport listeningReport={listeningReport} />

                {/* Compact Account Controls */}
                <div className="nl-glass-pane p-4 space-y-2.5">
                  {admin && (
                    <button
                      type="button"
                      className="btn-accent w-full justify-center min-h-[44px] lg:min-h-0"
                      onClick={() => {
                        closeProfile();
                        openAdminCommandCenter();
                      }}
                    >
                      <ShieldCheck size={16} /> Admin Panel
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className="btn-ghost justify-center min-h-[44px] lg:min-h-0 text-xs"
                      onClick={() => {
                        void signOut();
                        closeProfile();
                      }}
                    >
                      <LogOut size={15} /> Log Out
                    </button>
                    <button
                      type="button"
                      className="btn-danger justify-center min-h-[44px] lg:min-h-0 text-xs"
                      onClick={() => setDeleteModalOpen(true)}
                    >
                      <Trash2 size={15} /> Delete Account
                    </button>
                  </div>
                </div>
              </aside>

              {/* Wide Main Stage */}
              <div className="nl-owner-main">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-white m-0">
                    <Bookmark size={16} className="text-[#85ced1]" />
                    <span>My Library &amp; Showcase</span>
                  </h2>
                </div>
                <Suspense fallback={null}>
                  <ProfileUniversalShowcase
                    userId={user.id}
                    isOwner={true}
                    onCloseParent={closeProfile}
                  />
                </Suspense>
              </div>
            </div>
          )}
        </div>

        {songPickerOpen && (
          <Suspense fallback={null}>
            <ThemeSongPicker
              open={songPickerOpen}
              onClose={() => setSongPickerOpen(false)}
              onSaved={fetchProfile}
            />
          </Suspense>
        )}

        {inboxOpen && (
          <Suspense fallback={null}>
            <InboxPanel
              onClose={() => setInboxOpen(false)}
              onRefreshCount={fetchUnreadCount}
            />
          </Suspense>
        )}
      </section>

      {pickerOpen && (
        <Suspense fallback={null}>
          <FeaturedPicker userId={user.id} onClose={() => setPickerOpen(false)} />
        </Suspense>
      )}
      {publicViewOpen && (
        <Suspense fallback={null}>
          <PublicProfilePanel
            id={user.id}
            onClose={() => setPublicViewOpen(false)}
            onNavigateAway={closeProfile}
            onChanged={() => {
              void fetchProfile();
            }}
          />
        </Suspense>
      )}
      {deleteModalOpen && (
        <Suspense fallback={null}>
          <DeleteAccountModal
            onClose={() => setDeleteModalOpen(false)}
            onDeleted={() => {
              setDeleteModalOpen(false);
              closeProfile();
            }}
          />
        </Suspense>
      )}

      {cropFile && (
        <AvatarCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={handleCroppedBlob}
        />
      )}

      {avatarPickerOpen && (
        <Suspense fallback={null}>
          <AvatarPickerModal
            onClose={() => setAvatarPickerOpen(false)}
            onPickDefault={applyDefaultAvatar}
            onUploadClick={() => {
              setAvatarPickerOpen(false);
              fileRef.current?.click();
            }}
          />
        </Suspense>
      )}

      {admin && coverPlaylistOpen && user.email && (
        <Suspense fallback={null}>
          <AdminCoverPlaylistModal
            open={coverPlaylistOpen}
            targetUserId={user.id}
            targetLabel={displayName || user.email}
            adminEmail={user.email}
            initialPlaylist={coverPlaylist}
            initialCoverUrl={coverUrl}
            onClose={() => setCoverPlaylistOpen(false)}
            onSaved={(savedPlaylist, activeUrl) => {
              setCoverPlaylist(savedPlaylist);
              setCoverUrl(activeUrl);
            }}
          />
        </Suspense>
      )}

      {showWelcomeNameModal && (
        <WelcomeDisplayNameModal
          userId={user.id}
          onSaved={(savedName) => {
            setDisplayName(savedName);
            setDisplayNameChangedAt(new Date().toISOString());
            if (!admin) {
              setNameLockUntil(new Date(Date.now() + NAME_COOLDOWN_MS));
            }
            setWelcomeDismissedInSession(true);
            void fetchProfile();
          }}
          onDismiss={() => {
            setWelcomeDismissedInSession(true);
          }}
        />
      )}
    </div>,
    document.body,
  );
}
