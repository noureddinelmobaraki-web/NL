import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Star,
  Loader2,
  SlidersHorizontal,
  Check,
  Film,
  Sparkles,
  Palette,
  BookOpen,
  Feather,
  Music2,
  Gamepad2,
  MessageSquare,
} from 'lucide-react';
import { useMusicStore } from '../../music/store/musicStore';
import { getInitials } from '../../music/utils/cover';
import {
  FEATURED_MAX,
  fetchSongFavorites,
  setSongFeatured,
  type SongFavRow,
} from '../profileFeatured';
import {
  DEFAULT_SHOWCASE_CONFIG,
  invalidateProfileShowcase,
  saveShowcaseConfig,
  useProfileShowcase,
  type ShowcaseConfig,
  type ShowcaseMaxPerCategory,
} from '../useProfileShowcase';
import type { Track } from '../../music/engine/types';

interface Props {
  userId: string;
  onClose: () => void;
  onSaved?: () => void;
}

const MAX_LIMIT_OPTIONS: ShowcaseMaxPerCategory[] = [4, 5, 8, 10];

const CATEGORY_VISIBILITY_OPTIONS: Array<{
  id: string;
  label: string;
  icon: typeof Film;
}> = [
  { id: 'cinema', label: 'Movies & Series', icon: Film },
  { id: 'animation', label: 'Anime & Cartoon', icon: Sparkles },
  { id: 'art', label: 'Art & Paintings', icon: Palette },
  { id: 'reading', label: 'Books, Manga & Reading', icon: BookOpen },
  { id: 'poetry', label: 'الشعر والقصائد', icon: Feather },
  { id: 'audio', label: 'Music & Sharat', icon: Music2 },
  { id: 'arcade', label: 'Games & TV', icon: Gamepad2 },
  { id: 'reviews', label: 'Reviews', icon: MessageSquare },
];

export function FeaturedPicker({ userId, onClose, onSaved }: Props) {
  const { data: showcaseData } = useProfileShowcase(userId);
  const [rows, setRows] = useState<SongFavRow[] | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [config, setConfig] = useState<ShowcaseConfig>(
    () => showcaseData?.showcase_config ?? { ...DEFAULT_SHOWCASE_CONFIG },
  );
  const [configInitialized, setConfigInitialized] = useState(Boolean(showcaseData));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allTracks = useMusicStore((s) => s.tracks);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);

  useEffect(() => {
    void hydrateTracks();
  }, [hydrateTracks]);

  const catalog = useMemo(() => {
    const m = new Map<string, Track>();
    for (const t of allTracks) m.set(t.id, t);
    return m;
  }, [allTracks]);

  useEffect(() => {
    if (!configInitialized && showcaseData?.showcase_config) {
      setConfig(showcaseData.showcase_config);
      setConfigInitialized(true);
    }
  }, [configInitialized, showcaseData]);

  useEffect(() => {
    fetchSongFavorites(userId)
      .then((r) => {
        setRows(r);
        setOrder(
          r
            .filter((x) => x.is_featured && x.featured_rank != null)
            .sort((a, b) => a.featured_rank! - b.featured_rank!)
            .map((x) => x.song_id),
        );
      })
      .catch((e) => setError(String(e?.message ?? e)));
  }, [userId]);

  const toggleSong = (songId: string) => {
    setOrder((prev) => {
      if (prev.includes(songId)) return prev.filter((id) => id !== songId);
      if (prev.length >= FEATURED_MAX) return prev;
      return [...prev, songId];
    });
  };

  const toggleCategoryVisible = (catId: string) => {
    setConfig((prev) => {
      const hidden = prev.hiddenCategories.includes(catId)
        ? prev.hiddenCategories.filter((c) => c !== catId)
        : [...prev.hiddenCategories, catId];
      return { ...prev, hiddenCategories: hidden };
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const mergedConfig: ShowcaseConfig = {
        ...config,
        hiddenItemKeys:
          showcaseData?.showcase_config?.hiddenItemKeys ?? config.hiddenItemKeys ?? [],
      };
      await saveShowcaseConfig(userId, mergedConfig);

      if (rows) {
        for (const r of rows) {
          if (r.is_featured) await setSongFeatured(userId, r.song_id, null);
        }
        for (let i = 0; i < order.length; i++) {
          await setSongFeatured(userId, order[i], i + 1);
        }
      }

      invalidateProfileShowcase(userId);
      onSaved?.();
      onClose();
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  const list = (rows ?? [])
    .map((r) => catalog.get(r.song_id))
    .filter((t): t is Track => !!t);

  return createPortal(
    <div className="picker-overlay" onClick={onClose}>
      <div className="picker-panel" onClick={(e) => e.stopPropagation()}>
        <header className="picker-head">
          <h3>
            <SlidersHorizontal size={17} /> Profile Showcase &amp; Featured
          </h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>

        {error && <p className="profile-section-error">{error}</p>}

        {/* Showcase Display Curation Settings */}
        <div className="space-y-4 pb-4 mb-4 border-b border-white/10 text-left" dir="ltr">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white/90">
                Items shown per category
              </span>
              <span className="text-[11px] text-zinc-400">
                Your full library stays saved in the cloud
              </span>
            </div>
            <div className="flex items-center gap-2">
              {MAX_LIMIT_OPTIONS.map((num) => {
                const active = config.maxPerCategory === num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, maxPerCategory: num }))
                    }
                    className={`flex-1 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer tabular-nums ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white/80'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-white/90">
              Visible profile categories
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_VISIBILITY_OPTIONS.map((cat) => {
                const Icon = cat.icon;
                const isVisible = !config.hiddenCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isVisible}
                    onClick={() => toggleCategoryVisible(cat.id)}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                      isVisible
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                        : 'bg-white/[0.04] border-white/10 text-zinc-500 line-through'
                    }`}
                  >
                    <Icon size={12} />
                    <span>{cat.label}</span>
                    {isVisible && <Check size={11} />}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.useCuratedOnly}
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                useCuratedOnly: !prev.useCuratedOnly,
              }))
            }
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/12 transition cursor-pointer"
          >
            <div className="text-left">
              <span className="block text-xs font-bold text-white">
                Curated Showcase Only
              </span>
              <span className="block text-[11px] text-zinc-400">
                Show only starred &amp; pinned items to profile visitors
              </span>
            </div>
            <span
              className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0 ${
                config.useCuratedOnly ? 'bg-amber-400 justify-end' : 'bg-white/20 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow" />
            </span>
          </button>
        </div>

        {/* Featured Songs Selector */}
        <div className="mb-2 flex items-center justify-between text-xs font-bold text-white/90" dir="ltr">
          <span className="inline-flex items-center gap-1.5">
            <Star size={14} className="text-amber-300" />
            Featured Songs
          </span>
          <span className="text-zinc-400 tabular-nums">
            {order.length}/{FEATURED_MAX}
          </span>
        </div>

        <div className="picker-grid">
          {list.map((t) => {
            const idx = order.indexOf(t.id);
            const on = idx !== -1;
            return (
              <button
                key={t.id}
                type="button"
                className={`picker-card${on ? ' is-on' : ''}`}
                onClick={() => toggleSong(t.id)}
              >
                <span className="fav-cover" style={{ background: t.coverColor }}>
                  {t.coverUrl ? (
                    <img src={t.coverUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="fav-initials">{getInitials(t.title)}</span>
                  )}
                  {on && <span className="picker-rank">{idx + 1}</span>}
                </span>
                <span className="fav-title">{t.title}</span>
              </button>
            );
          })}
        </div>

        <footer className="picker-foot">
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-accent"
            onClick={() => void save()}
            disabled={saving}
          >
            {saving ? <Loader2 className="spin" size={16} /> : <Check size={16} />} Save
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
