import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Star, Loader2, ShieldCheck, Pencil } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';
import { AvatarFrame } from '../account/components/AvatarFrame';
import { RoleBadgeChips } from '../account/roleBadge';
import { useProfileRating } from './useProfileRating';
import { ThemeSongBar } from '../account/components/ThemeSongBar';
import { ProfileUniversalShowcase } from '../account/components/ProfileUniversalShowcase';
import { fetchPublicProfile, invalidateProfile } from './profileCache';
import type { ThemeSongMeta } from '../account/themeSongTypes';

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
  onChanged,
  onResolvedSlug,
  initialListSlug,
  onListSlugChange,
}: {
  id: string;
  onClose: () => void;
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

  const handleClose = () => {
    onClose();
  };

  const handleEditOwnProfile = () => {
    handleClose();
    openProfile();
  };

  const p = data?.profile;
  const isOwner = Boolean(user && p && p.id === user.id);

  return createPortal(
    <div className="nl-pub-overlay" onMouseDown={handleClose}>
      <div className="nl-pub nl-public-card" dir="rtl" onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className="nl-pub__close" onClick={handleClose} aria-label="Close">
          <X size={20} />
        </button>
        {!p ? (
          <p className="nl-pub__loading">
            <Loader2 className="spin" size={18} /> ...Loading...
          </p>
        ) : (
          <>
            <div className="nl-pub-header">
              <AvatarFrame frame={p.frame} size={110}>
                {p.avatar_url ? (
                  <img src={p.avatar_url} alt="" decoding="async" />
                ) : (
                  <span className="nl-pub__ph">
                    {(p.display_name || 'NL').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </AvatarFrame>
              <h2 className="nl-pub__name">{p.display_name || 'User'}</h2>
              <RoleBadgeChips role={p.role} badge={p.badge} />
            </div>

            {p.bio && (
              <div className="nl-pub__bio-box">
                <span className="nl-pub__quote-open">“</span>
                <p className="nl-pub__bio">{p.bio}</p>
                <span className="nl-pub__quote-close">”</span>
              </div>
            )}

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

            <div className="nl-pub__actions-row">
              <button
                type="button"
                className={`nl-pub__star${mine ? ' is-on' : ''}`}
                onClick={onStar}
                disabled={busy}
              >
                <Star size={20} fill={mine ? 'currentColor' : 'none'} />
                <span>{count}</span>
              </button>
              {isOwner && (
                <button
                  type="button"
                  className="nl-pub__edit-btn"
                  onClick={handleEditOwnProfile}
                >
                  <Pencil size={15} />
                  <span>Edit Profile</span>
                </button>
              )}
            </div>

            {admin && (
              <div className="nl-pub__admin">
                <ShieldCheck size={14} /> <span>Manage Stars (Admin)</span>
                <input
                  type="number"
                  value={bonus}
                  onChange={(e) => setBonus(e.target.value)}
                  placeholder="0"
                />
                <button type="button" onClick={onAdminSet}>
                  Apply
                </button>
                <button
                  type="button"
                  className="nl-pub__admin-clear"
                  onClick={async () => {
                    if (!window.confirm("Clear this user's picture?")) return;
                    const { error } = await supabase.rpc('admin_clear_avatar', { target: id });
                    if (error) {
                      console.error('[admin_clear_avatar] failed', error);
                      return;
                    }
                    invalidateProfile(id);
                    await fetchProfile(true);
                    onChanged?.();
                  }}
                >
                  Remove Picture (Censorship)
                </button>
              </div>
            )}

            <div className="nl-pub__sec">
              <ProfileUniversalShowcase
                userId={p.id}
                isOwner={isOwner}
                isAdminViewer={admin}
                profileSlug={p.username_slug ?? p.id}
                initialListSlug={initialListSlug}
                onListSlugChange={onListSlugChange}
                onCloseParent={handleClose}
              />
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
