import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Star, Loader2, ShieldCheck, Pencil, Share2, Check } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';
import { buildNlUrl } from '../../utils/nlRouter';
import { AvatarFrame } from '../account/components/AvatarFrame';
import { ProfileBackdrop } from '../account/components/ProfileBackdrop';
import { RoleBadgeChips } from '../account/roleBadge';
import { useProfileRating } from './useProfileRating';
import { ThemeSongBar } from '../account/components/ThemeSongBar';
import { ProfileUniversalShowcase } from '../account/components/ProfileUniversalShowcase';
import { fetchPublicProfile, invalidateProfile } from './profileCache';
import type { ThemeSongMeta } from '../account/themeSongTypes';
import '../../styles/components/profile-page.css';

interface PubProfile {
  id: string;
  username_slug?: string | null;
  display_name: string | null;
  avatar_url: string | null;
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
  const { user, openProfile } = useAuth();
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

  useEffect(() => {
    document.documentElement.classList.add('nl-modal-open');
    return () => {
      document.documentElement.classList.remove('nl-modal-open');
    };
  }, []);

  const fetchProfile = useCallback(
    async (force = false) => {
      try {
        const d = await fetchPublicProfile(id, { force });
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
        console.error('[PublicProfilePanel] fetch failed', err);
      }
    },
    [id, onResolvedSlug],
  );

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const onStar = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await toggle(id);
      setCount(r.star_count);
      setMine(r.starred_by_me);
      await fetchProfile(true);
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
      const { error } = await supabase.rpc('admin_clear_avatar', { target: id });
      if (error) {
        console.error('[admin_clear_avatar] failed', error);
        return;
      }
      setConfirmClearAvatar(false);
      invalidateProfile(id);
      await fetchProfile(true);
      onChanged?.();
    } finally {
      setClearingAvatar(false);
    }
  };

  const handleClose = () => {
    onClose();
  };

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
    <div className="nl-profile-overlay" onMouseDown={handleClose}>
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

        <div className="nl-win-body space-y-5">
          {!p ? (
            <p className="profile-loading">
              <Loader2 className="spin" size={18} /> Loading...
            </p>
          ) : (
            <>
              {/* Wide Cinematic Horizontal Hero */}
              <div className="nl-glass-pane p-5 sm:p-6">
                <div className="nl-pub-hero-grid">
                  {/* Identity + Serif Bio Quote */}
                  <div className="nl-pub-identity-row flex items-center gap-5 min-w-0">
                    <AvatarFrame frame={p.frame} size={112} withMist>
                      {p.avatar_url ? (
                        <img
                          src={p.avatar_url}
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

                    <div className="min-w-0 flex-1 space-y-2">
                      <h2 className="text-xl sm:text-2xl font-extrabold text-white m-0 truncate">
                        {p.display_name || 'User'}
                      </h2>
                      <div>
                        <RoleBadgeChips role={p.role} badge={p.badge} />
                      </div>
                      {p.bio && (
                        <blockquote
                          className="m-0 pt-1 text-sm sm:text-[15px] leading-relaxed text-white/90"
                          style={{ fontFamily: 'var(--nl-serif)' }}
                        >
                          &ldquo;{p.bio}&rdquo;
                        </blockquote>
                      )}
                    </div>
                  </div>

                  {/* Theme Song + Star / Share / Admin Actions */}
                  <div className="flex flex-col gap-3 min-w-0" dir="ltr">
                    {(p.theme_song_id || p.theme_song_meta?.url) && (
                      <ThemeSongBar
                        songId={p.theme_song_id}
                        themeSongMeta={p.theme_song_meta}
                        start={p.theme_song_start}
                        end={p.theme_song_end}
                        canRemove={admin}
                        onRemove={admin ? handleAdminClearThemeSong : undefined}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={onStar}
                        disabled={busy}
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold border transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                          mine
                            ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                            : 'bg-white/10 hover:bg-white/18 border-white/20 text-white'
                        }`}
                      >
                        <Star size={17} fill={mine ? 'currentColor' : 'none'} />
                        <span>{count}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShareProfile}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold bg-white/10 hover:bg-white/18 border border-white/20 text-white transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedShare ? (
                          <>
                            <Check size={14} className="text-emerald-300" />
                            <span>Link Copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 size={14} />
                            <span>Share Profile</span>
                          </>
                        )}
                      </button>
                    </div>

                    {admin && (
                      <div className="rounded-2xl bg-rose-500/12 border border-rose-400/30 p-3 flex flex-wrap items-center gap-2 text-xs text-rose-200">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <ShieldCheck size={14} />
                          <span>Manage Stars</span>
                        </span>
                        <input
                          type="number"
                          value={bonus}
                          onChange={(e) => setBonus(e.target.value)}
                          placeholder="0"
                          className="w-16 rounded-lg bg-black/40 border border-white/20 px-2 py-1 text-white text-center outline-none"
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

              {/* Full-Width Universal Showcase */}
              <div className="w-full">
                <ProfileUniversalShowcase
                  userId={p.id}
                  isOwner={isOwner}
                  isAdminViewer={admin}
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
    </div>,
    document.body,
  );
}
