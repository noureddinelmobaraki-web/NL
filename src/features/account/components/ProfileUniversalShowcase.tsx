/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ProfileUniversalShowcase
 * - Unified interactive showcase mounted in BOTH Own Profile (`ProfilePage`) and Public Profile (`PublicProfilePanel`).
 * - Matches the refined 5-column poster/cover card aesthetic (rounded-xl covers, clean 1-line title + 1-line subtitle underneath):
 *   - Art & Paintings: `aspect-[4/3]` museum frame (`object-cover`, dark translucent backdrop) opening ArtLightboxViewerModal.
 *   - Books, Audiobooks & Magazines: `aspect-[2/3]` book-cover proportions with subtle bottom-left glass badge.
 * - Respects `showcase_config` (`maxPerCategory`, `hiddenCategories`, `useCuratedOnly`) and displays `Showing X of Y` badges.
 * - Native `<a href>` cards supporting Ctrl+Click / middle-click new tab AND instant SPA deep-link.
 * - Strictly ZERO Unicode emojis — crisp `lucide-react` icons only.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Disc,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  Film,
  Gamepad2,
  Headphones,
  Layers,
  Loader2,
  Music2,
  Newspaper,
  Palette,
  Pin,
  Sparkles,
  Star,
  Trash2,
  Tv,
} from 'lucide-react';
import {
  buildProfileItemUrl,
  openProfileItem,
  type PendingDeepLinkTarget,
  type ProfileDeepLinkCategory,
} from '../../../context/profileDeepLinkBus';
import { useMusicStore } from '../../music/store/musicStore';
import {
  DEFAULT_SHOWCASE_CONFIG,
  useProfileShowcase,
  type PinnedFavoriteEntry,
  type ShowcaseReviewItem,
} from '../useProfileShowcase';
import type { LibraryCategory } from '../useUserLibrary';

export interface ProfileUniversalShowcaseProps {
  userId: string;
  isOwner: boolean;
  onCloseParent?: () => void;
  compact?: boolean;
}

type ShowcaseTabId =
  | 'all'
  | 'cinema'
  | 'animation'
  | 'art'
  | 'reading'
  | 'poetry'
  | 'audio'
  | 'arcade'
  | 'reviews';

interface NormalizedShowcaseCard {
  key: string;
  tabGroup: Exclude<ShowcaseTabId, 'all' | 'reviews'>;
  category: ProfileDeepLinkCategory;
  libraryCategory?: LibraryCategory;
  itemId: string;
  title: string;
  subtitle?: string;
  coverUrl?: string;
  badgeLabel: string;
  isFeatured?: boolean;
  metadata?: Record<string, unknown>;
  extraRemove?: { mediaType?: 'movie' | 'tv'; hub?: string; listType?: string };
}

function resolveCoverUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('/')) {
    return `https://image.tmdb.org/t/p/w300${raw}`;
  }
  return raw;
}

function CategoryGlyph({
  category,
  size = 13,
}: {
  category: ProfileDeepLinkCategory;
  size?: number;
}) {
  switch (category) {
    case 'movies':
    case 'series':
    case 'noir':
      return <Film size={size} />;
    case 'anime':
    case 'cartoon':
      return <Sparkles size={size} />;
    case 'art':
      return <Palette size={size} />;
    case 'books':
      return <BookOpen size={size} />;
    case 'audiobooks':
      return <Headphones size={size} />;
    case 'magazines':
      return <Newspaper size={size} />;
    case 'poetry':
      return <Feather size={size} />;
    case 'albums':
      return <Disc size={size} />;
    case 'sharat':
    case 'songs':
      return <Music2 size={size} />;
    case 'games':
      return <Gamepad2 size={size} />;
    case 'tv':
    case 'commercials':
      return <Tv size={size} />;
    default:
      return <Bookmark size={size} />;
  }
}

function categoryBadgeText(category: ProfileDeepLinkCategory): string {
  switch (category) {
    case 'movies':
      return 'Movie';
    case 'series':
      return 'Series';
    case 'anime':
      return 'Anime';
    case 'cartoon':
      return 'Cartoon';
    case 'noir':
      return 'Noir';
    case 'art':
      return 'Art';
    case 'books':
      return 'Book';
    case 'audiobooks':
      return 'Audio';
    case 'magazines':
      return 'Magazine';
    case 'poetry':
      return 'قصيدة';
    case 'albums':
      return 'Album';
    case 'sharat':
      return 'Shara';
    case 'songs':
      return 'Song';
    case 'games':
      return 'Game';
    case 'tv':
      return 'Live TV';
    case 'commercials':
      return 'Retro Ad';
    default:
      return 'Saved';
  }
}

function cardAspectClass(category: ProfileDeepLinkCategory): string {
  if (category === 'art') return 'aspect-[4/3]';
  if (
    category === 'books' ||
    category === 'audiobooks' ||
    category === 'magazines' ||
    category === 'movies' ||
    category === 'series' ||
    category === 'anime' ||
    category === 'cartoon' ||
    category === 'noir'
  ) {
    return 'aspect-[2/3]';
  }
  return 'aspect-square';
}

function reviewToDeepLinkCategory(review: ShowcaseReviewItem): ProfileDeepLinkCategory {
  if (review.hub === 'anime') return 'anime';
  if (review.hub === 'cartoon') return 'cartoon';
  if (review.hub === 'noir') return 'noir';
  return review.media_type === 'tv' ? 'series' : 'movies';
}

export const ProfileUniversalShowcase: React.FC<ProfileUniversalShowcaseProps> = ({
  userId,
  isOwner,
  onCloseParent,
  compact = false,
}) => {
  const {
    data,
    loading,
    updatePinnedFavorites,
    toggleFeaturedShowcaseItem,
    removeShowcaseItem,
  } = useProfileShowcase(userId);
  const allTracks = useMusicStore((s) => s.tracks);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);
  const songFavoritesCount = data?.song_favorites.length ?? 0;

  useEffect(() => {
    if (songFavoritesCount > 0 && allTracks.length === 0) {
      void hydrateTracks();
    }
  }, [songFavoritesCount, allTracks.length, hydrateTracks]);

  const [activeTab, setActiveTab] = useState<ShowcaseTabId>('all');
  const [editingPinned, setEditingPinned] = useState(false);
  const [showAllOwner, setShowAllOwner] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});

  const config = data?.showcase_config ?? DEFAULT_SHOWCASE_CONFIG;
  const hiddenSet = useMemo(
    () => new Set(config.hiddenCategories),
    [config.hiddenCategories],
  );

  const trackMap = useMemo(() => {
    const map = new Map<string, { title: string; artist?: string; coverUrl?: string }>();
    for (const tr of allTracks) {
      map.set(tr.id, {
        title: tr.title,
        artist: tr.artist,
        coverUrl: tr.coverUrl,
      });
    }
    return map;
  }, [allTracks]);

  const pinnedList = useMemo(
    () => data?.pinned_favorites ?? [],
    [data?.pinned_favorites],
  );
  const pinnedKeys = useMemo(
    () => new Set(pinnedList.map((p) => `${p.category}::${p.item_id}`)),
    [pinnedList],
  );

  const rawCards = useMemo<NormalizedShowcaseCard[]>(() => {
    if (!data) return [];
    const out: NormalizedShowcaseCard[] = [];
    const seen = new Set<string>();

    for (const m of data.movie_items) {
      let category: ProfileDeepLinkCategory;
      let tabGroup: NormalizedShowcaseCard['tabGroup'];
      if (m.hub === 'anime') {
        category = 'anime';
        tabGroup = 'animation';
      } else if (m.hub === 'cartoon') {
        category = 'cartoon';
        tabGroup = 'animation';
      } else if (m.hub === 'noir') {
        category = 'noir';
        tabGroup = 'cinema';
      } else {
        category = m.media_type === 'tv' ? 'series' : 'movies';
        tabGroup = 'cinema';
      }
      const key = `${category}::${m.tmdb_id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      out.push({
        key,
        tabGroup,
        category,
        itemId: String(m.tmdb_id),
        title: m.title,
        subtitle:
          m.list_type === 'watchlist'
            ? 'Watchlist'
            : m.list_type === 'watched'
              ? 'Watched'
              : 'Favorite',
        coverUrl: resolveCoverUrl(m.poster_path),
        badgeLabel: categoryBadgeText(category),
        isFeatured: m.list_type === 'favorite',
        metadata: { media_type: m.media_type, hub: m.hub },
        extraRemove: {
          mediaType: m.media_type,
          hub: m.hub,
          listType: m.list_type,
        },
      });
    }

    for (const item of data.library_items) {
      const key = `${item.category}::${item.item_id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let tabGroup: NormalizedShowcaseCard['tabGroup'] = 'art';
      if (item.category === 'art') tabGroup = 'art';
      else if (item.category === 'poetry') tabGroup = 'poetry';
      else if (
        item.category === 'books' ||
        item.category === 'audiobooks' ||
        item.category === 'magazines'
      ) {
        tabGroup = 'reading';
      } else if (item.category === 'albums' || item.category === 'sharat') {
        tabGroup = 'audio';
      } else if (item.category === 'noir') {
        tabGroup = 'cinema';
      } else {
        tabGroup = 'arcade';
      }

      const rawPlatformBadge =
        item.category === 'games' &&
        typeof item.metadata?.platformBadge === 'string' &&
        item.metadata.platformBadge.trim()
          ? item.metadata.platformBadge.trim().toUpperCase()
          : null;

      out.push({
        key,
        tabGroup,
        category: item.category,
        libraryCategory: item.category,
        itemId: item.item_id,
        title: item.title,
        subtitle: item.subtitle,
        coverUrl: resolveCoverUrl(item.cover_url),
        badgeLabel: rawPlatformBadge || categoryBadgeText(item.category),
        isFeatured: Boolean(item.is_featured_on_profile),
        metadata: item.metadata,
      });
    }

    for (const s of data.song_favorites) {
      const key = `songs::${s.song_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const track = trackMap.get(s.song_id);
      out.push({
        key,
        tabGroup: 'audio',
        category: 'songs',
        itemId: s.song_id,
        title: track?.title || s.song_id,
        subtitle: track?.artist || 'NL Music',
        coverUrl: track?.coverUrl,
        badgeLabel: 'Song',
      });
    }

    return out;
  }, [data, trackMap]);

  const filteredCards = useMemo(() => {
    let list = rawCards;
    if (!isOwner) {
      list = list.filter((c) => !hiddenSet.has(c.tabGroup));
      if (config.useCuratedOnly) {
        list = list.filter((c) => c.isFeatured || pinnedKeys.has(c.key));
      }
    }
    return list;
  }, [rawCards, isOwner, hiddenSet, config.useCuratedOnly, pinnedKeys]);

  const counts = useMemo(() => {
    const c = {
      all: filteredCards.length,
      cinema: 0,
      animation: 0,
      art: 0,
      reading: 0,
      poetry: 0,
      audio: 0,
      arcade: 0,
      reviews: !isOwner && hiddenSet.has('reviews') ? 0 : data?.reviews.length ?? 0,
    };
    for (const card of filteredCards) {
      c[card.tabGroup] += 1;
    }
    return c;
  }, [filteredCards, isOwner, hiddenSet, data?.reviews.length]);

  const totalCloudCountForTab = useMemo(() => {
    const lc = data?.library_counts ?? {};
    if (activeTab === 'art') return Math.max(counts.art, lc.art ?? 0);
    if (activeTab === 'reading') {
      return Math.max(
        counts.reading,
        (lc.books ?? 0) + (lc.audiobooks ?? 0) + (lc.magazines ?? 0),
      );
    }
    if (activeTab === 'poetry') {
      return Math.max(counts.poetry, lc.poetry ?? 0);
    }
    if (activeTab === 'audio') {
      return Math.max(counts.audio, (lc.albums ?? 0) + (lc.sharat ?? 0));
    }
    if (activeTab === 'arcade') {
      return Math.max(counts.arcade, (lc.games ?? 0) + (lc.tv ?? 0) + (lc.commercials ?? 0));
    }
    if (activeTab === 'all') {
      const sumLib = Object.values(lc).reduce((acc, v) => acc + v, 0);
      return Math.max(counts.all, sumLib);
    }
    return counts[activeTab] ?? 0;
  }, [activeTab, counts, data?.library_counts]);

  const tabs = useMemo(() => {
    const defs: Array<{
      id: ShowcaseTabId;
      label: string;
      count: number;
      hidden?: boolean;
      icon: React.ReactNode;
    }> = [
      { id: 'all', label: 'All', count: counts.all, icon: <Layers size={13} /> },
      {
        id: 'cinema',
        label: 'Movies & Series',
        count: counts.cinema,
        hidden: hiddenSet.has('cinema'),
        icon: <Film size={13} />,
      },
      {
        id: 'animation',
        label: 'Anime & Cartoon',
        count: counts.animation,
        hidden: hiddenSet.has('animation'),
        icon: <Sparkles size={13} />,
      },
      {
        id: 'art',
        label: 'Art & Paintings',
        count: counts.art,
        hidden: hiddenSet.has('art'),
        icon: <Palette size={13} />,
      },
      {
        id: 'reading',
        label: 'Books & Reading',
        count: counts.reading,
        hidden: hiddenSet.has('reading'),
        icon: <BookOpen size={13} />,
      },
      {
        id: 'poetry',
        label: 'الشعر والقصائد',
        count: counts.poetry,
        hidden: hiddenSet.has('poetry'),
        icon: <Feather size={13} />,
      },
      {
        id: 'audio',
        label: 'Music & Sharat',
        count: counts.audio,
        hidden: hiddenSet.has('audio'),
        icon: <Music2 size={13} />,
      },
      {
        id: 'arcade',
        label: 'Games & TV',
        count: counts.arcade,
        hidden: hiddenSet.has('arcade'),
        icon: <Gamepad2 size={13} />,
      },
      {
        id: 'reviews',
        label: 'Reviews',
        count: counts.reviews,
        hidden: hiddenSet.has('reviews'),
        icon: <Star size={13} />,
      },
    ];
    if (isOwner) return defs;
    return defs.filter((t) => !t.hidden && (t.id === 'all' || t.count > 0));
  }, [counts, isOwner, hiddenSet]);

  const { visibleCards, isCapped } = useMemo(() => {
    if (activeTab === 'reviews') return { visibleCards: [], isCapped: false };
    const limit = config.maxPerCategory;

    if (activeTab === 'all') {
      if (isOwner && showAllOwner) {
        return { visibleCards: filteredCards, isCapped: false };
      }
      const perGroup = new Map<string, number>();
      const capped: NormalizedShowcaseCard[] = [];
      for (const card of filteredCards) {
        const cur = perGroup.get(card.tabGroup) ?? 0;
        if (cur < limit) {
          capped.push(card);
          perGroup.set(card.tabGroup, cur + 1);
        }
      }
      return {
        visibleCards: capped,
        isCapped: capped.length < Math.max(filteredCards.length, totalCloudCountForTab),
      };
    }

    const groupList = filteredCards.filter((c) => c.tabGroup === activeTab);
    if (isOwner && showAllOwner) {
      return { visibleCards: groupList, isCapped: false };
    }
    const sliced = groupList.slice(0, limit);
    return {
      visibleCards: sliced,
      isCapped: sliced.length < Math.max(groupList.length, totalCloudCountForTab),
    };
  }, [activeTab, filteredCards, config.maxPerCategory, isOwner, showAllOwner, totalCloudCountForTab]);

  const handleNavigateCard = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: PendingDeepLinkTarget,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onCloseParent?.();
    openProfileItem(target);
  };

  const handleTogglePin = (e: React.MouseEvent, entry: PinnedFavoriteEntry) => {
    e.preventDefault();
    e.stopPropagation();
    const key = `${entry.category}::${entry.item_id}`;
    if (pinnedKeys.has(key)) {
      void updatePinnedFavorites(
        pinnedList.filter((p) => `${p.category}::${p.item_id}` !== key),
      );
      return;
    }
    const next = [...pinnedList, entry].slice(-4);
    void updatePinnedFavorites(next);
  };

  if (loading && !data) {
    return (
      <div
        dir="ltr"
        className="w-full py-8 flex items-center justify-center gap-2 text-xs text-zinc-400"
      >
        <Loader2 size={15} className="animate-spin" />
        <span>Loading library showcase...</span>
      </div>
    );
  }

  const hasAnyContent =
    pinnedList.length > 0 || filteredCards.length > 0 || counts.reviews > 0;

  return (
    <div dir="ltr" className="w-full space-y-5 text-left">
      {/* Pinned Top 4 Strip */}
      {(pinnedList.length > 0 || isOwner) && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300/95">
              <Pin size={13} />
              <span>Pinned Top 4</span>
              <span className="text-[11px] font-bold text-white/45 tabular-nums">
                {pinnedList.length}/4
              </span>
            </div>
            {isOwner && filteredCards.length > 0 && (
              <button
                type="button"
                onClick={() => setEditingPinned((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                  editingPinned
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white/80'
                }`}
              >
                {editingPinned ? <Check size={12} /> : <Pin size={12} />}
                <span>{editingPinned ? 'Done' : 'Edit Top 4'}</span>
              </button>
            )}
          </div>

          {pinnedList.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {pinnedList.map((pin) => {
                const target: PendingDeepLinkTarget = {
                  category: pin.category,
                  itemId: pin.item_id,
                  title: pin.title,
                  coverUrl: resolveCoverUrl(pin.cover_url),
                  metadata: pin.metadata,
                };
                const href = buildProfileItemUrl(target);
                const cover = resolveCoverUrl(pin.cover_url);
                const isPoetryPin = pin.category === 'poetry';
                const pinExcerpt =
                  typeof pin.metadata?.excerpt === 'string' ? pin.metadata.excerpt : '';
                const pinPoet =
                  (typeof pin.metadata?.poetName === 'string' && pin.metadata.poetName) ||
                  pin.subtitle ||
                  '';
                return (
                  <a
                    key={`pin-${pin.category}-${pin.item_id}`}
                    href={href}
                    onClick={(e) => handleNavigateCard(e, target)}
                    className="group flex flex-col gap-1.5 transition-transform hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-black/40 border border-amber-300/35 group-hover:border-amber-300/75 transition shadow-md">
                      {isPoetryPin ? (
                        <div
                          dir="rtl"
                          lang="ar"
                          className="w-full h-full flex flex-col justify-between p-3.5 text-right bg-gradient-to-br from-[#23190f] via-[#15110c] to-[#0b0907]"
                          style={{
                            fontFamily:
                              "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif",
                          }}
                        >
                          <div className="flex items-center justify-between text-amber-300/80 border-b border-amber-200/15 pb-1.5">
                            <Feather size={13} />
                            <span className="text-[10px] tracking-wide text-amber-200/75 truncate">
                              {pinPoet || 'قصيدة'}
                            </span>
                          </div>
                          <div className="my-auto space-y-1.5 py-2">
                            <p className="text-sm font-bold text-amber-50 line-clamp-2 leading-relaxed">
                              {pin.title}
                            </p>
                            {pinExcerpt && (
                              <p className="text-[11px] text-amber-100/70 line-clamp-3 leading-relaxed">
                                « {pinExcerpt} »
                              </p>
                            )}
                          </div>
                          <div className="h-4" />
                        </div>
                      ) : cover ? (
                        <img
                          src={cover}
                          alt={pin.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-amber-300/70">
                          <CategoryGlyph category={pin.category} size={24} />
                        </div>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/15 text-[9.5px] font-bold text-amber-200">
                        <CategoryGlyph category={pin.category} size={9} />
                        <span>{categoryBadgeText(pin.category)}</span>
                      </span>
                      {isOwner && editingPinned && (
                        <button
                          type="button"
                          onClick={(e) => handleTogglePin(e, pin)}
                          aria-label={`Unpin ${pin.title}`}
                          title="Unpin from Top 4"
                          className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/80 hover:bg-rose-600 border border-white/25 text-white flex items-center justify-center cursor-pointer transition z-20"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                    <p
                      dir={isPoetryPin ? 'rtl' : undefined}
                      className="text-xs font-semibold text-white truncate px-0.5"
                    >
                      {pin.title}
                    </p>
                  </a>
                );
              })}
            </div>
          ) : (
            isOwner && (
              <p className="text-xs text-zinc-400 bg-white/[0.03] border border-dashed border-white/15 rounded-xl px-3.5 py-2.5">
                {filteredCards.length > 0
                  ? 'Pin up to 4 favorite items from your library below to showcase them at the top of your profile.'
                  : 'Save movies, art, books, albums, games, or live channels anywhere across NL to build your personal showcase.'}
              </p>
            )
          )}
        </div>
      )}

      {/* Scrollable Category Tabs */}
      {hasAnyContent && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowAllOwner(false);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer inline-flex items-center gap-1.5 border ${
                  active
                    ? 'bg-white text-slate-950 border-white shadow-sm'
                    : tab.hidden
                      ? 'bg-white/[0.03] border-white/10 text-zinc-500 hover:text-zinc-300'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-white/80'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] tabular-nums px-1.5 rounded-full ${
                    active ? 'bg-slate-900/15 text-slate-900' : 'bg-white/10 text-white/70'
                  }`}
                >
                  {tab.count}
                </span>
                {isOwner && tab.hidden && (
                  <EyeOff size={10} className="opacity-70" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Count summary pill when capped */}
      {activeTab !== 'reviews' && visibleCards.length > 0 && (isCapped || showAllOwner) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
          <span className="tabular-nums">
            Showing {visibleCards.length} of {Math.max(visibleCards.length, totalCloudCountForTab)} saved
          </span>
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowAllOwner((v) => !v)}
              className="text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
            >
              {showAllOwner ? `Show top ${config.maxPerCategory}` : 'Show all'}
            </button>
          )}
        </div>
      )}

      {/* Content Area: Reviews Tab OR Unified 5-Column Card Grid */}
      {activeTab === 'reviews' ? (
        <div className="space-y-3">
          {(data?.reviews ?? []).length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-400 bg-white/[0.03] border border-white/10 rounded-2xl">
              No reviews written yet.
            </div>
          ) : (
            (data?.reviews ?? []).map((rev) => {
              const cat = reviewToDeepLinkCategory(rev);
              const target: PendingDeepLinkTarget = {
                category: cat,
                itemId: rev.media_id,
                title: rev.media_title || `#${rev.media_id}`,
                coverUrl: resolveCoverUrl(rev.media_poster),
                metadata: { media_type: rev.media_type, hub: rev.hub },
              };
              const href = buildProfileItemUrl(target);
              const poster = resolveCoverUrl(rev.media_poster);
              const isBlurred = rev.is_spoiler && !revealedSpoilers[rev.id];

              return (
                <div
                  key={rev.id}
                  className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/12 flex gap-3 items-start"
                >
                  <a
                    href={href}
                    onClick={(e) => handleNavigateCard(e, target)}
                    className="w-12 h-16 rounded-lg overflow-hidden bg-white/5 border border-white/10 shrink-0 block"
                  >
                    {poster ? (
                      <img
                        src={poster}
                        alt={rev.media_title || ''}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/40">
                        <Film size={16} />
                      </div>
                    )}
                  </a>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={href}
                        onClick={(e) => handleNavigateCard(e, target)}
                        className="text-xs sm:text-sm font-bold text-white hover:text-amber-300 truncate inline-flex items-center gap-1.5 transition"
                      >
                        <span className="truncate">
                          {rev.media_title || `Title #${rev.media_id}`}
                        </span>
                        <ExternalLink size={11} className="shrink-0 opacity-60" />
                      </a>
                      {rev.rating > 0 && (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-300 text-[11px] font-bold tabular-nums">
                          <Star size={11} fill="currentColor" />
                          <span>{rev.rating}/5</span>
                        </span>
                      )}
                    </div>

                    {isBlurred ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2">
                        <span className="text-[11px] text-amber-200/90 font-semibold inline-flex items-center gap-1.5">
                          <EyeOff size={12} />
                          <span>Spoiler hidden</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: true }))
                          }
                          className="text-[11px] font-bold text-white/85 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} />
                          <span>Reveal</span>
                        </button>
                      </div>
                    ) : (
                      rev.body && (
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                          {rev.body}
                        </p>
                      )
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : visibleCards.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-400 bg-white/[0.03] border border-white/10 rounded-2xl">
          {isOwner
            ? 'Nothing saved in this category yet.'
            : 'No public items in this showcase yet.'}
        </div>
      ) : activeTab === 'poetry' ? (
        <div
          dir="rtl"
          lang="ar"
          className={`grid gap-3.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}
        >
          {visibleCards.map((card) => {
            const target: PendingDeepLinkTarget = {
              category: card.category,
              itemId: card.itemId,
              title: card.title,
              coverUrl: card.coverUrl,
              metadata: card.metadata,
            };
            const href = buildProfileItemUrl(target);
            const isPinned = pinnedKeys.has(card.key);
            const excerpt =
              typeof card.metadata?.excerpt === 'string' ? card.metadata.excerpt : '';
            const poetName =
              (typeof card.metadata?.poetName === 'string' && card.metadata.poetName) ||
              card.subtitle ||
              'شاعر عربي';
            const era =
              (typeof card.metadata?.eraName === 'string' && card.metadata.eraName) ||
              (typeof card.metadata?.era === 'string' && card.metadata.era) ||
              '';
            const meter =
              (typeof card.metadata?.meterName === 'string' && card.metadata.meterName) ||
              (typeof card.metadata?.meter === 'string' && card.metadata.meter) ||
              '';

            return (
              <a
                key={card.key}
                href={href}
                onClick={(e) => handleNavigateCard(e, target)}
                className="group relative flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5 text-right bg-gradient-to-br from-[#1f170f]/95 via-[#14100b]/95 to-[#0c0a08]/95 border border-amber-300/20 hover:border-amber-300/50 transition-all duration-200 hover:-translate-y-0.5 shadow-md overflow-hidden"
                style={{
                  fontFamily:
                    "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif",
                }}
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-l from-transparent via-amber-300/45 to-transparent" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300/85">
                      <Feather size={12} />
                      <span className="truncate">{poetName}</span>
                    </div>
                    <h4 className="text-base sm:text-lg font-bold text-amber-50 group-hover:text-amber-200 transition-colors leading-snug line-clamp-2">
                      {card.title}
                    </h4>
                  </div>

                  {isOwner && (
                    <div
                      dir="ltr"
                      className={`shrink-0 flex items-center gap-1 z-20 transition-opacity ${
                        editingPinned || isPinned || card.isFeatured
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {card.libraryCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void toggleFeaturedShowcaseItem(
                              card.libraryCategory!,
                              card.itemId,
                              !card.isFeatured,
                            );
                          }}
                          aria-label={
                            card.isFeatured
                              ? `Unfeature ${card.title}`
                              : `Feature ${card.title} on profile`
                          }
                          title={
                            card.isFeatured
                              ? 'Featured on public profile'
                              : 'Star for curated profile'
                          }
                          className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer transition ${
                            card.isFeatured
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-black/75 hover:bg-amber-400/90 hover:text-slate-950 border-white/20 text-white'
                          }`}
                        >
                          <Star
                            size={11}
                            fill={card.isFeatured ? 'currentColor' : 'none'}
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) =>
                          handleTogglePin(e, {
                            category: card.category,
                            item_id: card.itemId,
                            title: card.title,
                            subtitle: card.subtitle,
                            cover_url: card.coverUrl,
                            metadata: card.metadata,
                          })
                        }
                        aria-label={
                          isPinned
                            ? `Unpin ${card.title}`
                            : `Pin ${card.title} to Top 4`
                        }
                        title={isPinned ? 'Pinned in Top 4' : 'Pin to Top 4'}
                        className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer transition ${
                          isPinned
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-black/75 hover:bg-amber-400/90 hover:text-slate-950 border-white/20 text-white'
                        }`}
                      >
                        <Pin size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void removeShowcaseItem(
                            card.category,
                            card.itemId,
                            card.extraRemove,
                          );
                        }}
                        aria-label={`Remove ${card.title}`}
                        title="Remove from Library"
                        className="h-6 w-6 rounded-full bg-black/75 hover:bg-rose-600 border border-white/20 text-white flex items-center justify-center cursor-pointer transition"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>

                {excerpt && (
                  <p className="text-sm text-amber-100/80 leading-[1.95] line-clamp-2 border-r-2 border-amber-300/30 pr-3">
                    « {excerpt} »
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08] text-[11px] text-amber-200/65">
                  <div className="flex items-center gap-2 truncate">
                    {era && <span className="truncate">{era}</span>}
                    {era && meter && <span aria-hidden="true">·</span>}
                    {meter && <span className="truncate">بحر {meter}</span>}
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 text-amber-300/90 font-semibold">
                    <span>اقرأ القصيدة</span>
                    <ExternalLink size={11} />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            compact
              ? 'grid-cols-2 sm:grid-cols-3'
              : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
          }`}
        >
          {visibleCards.map((card) => {
            const target: PendingDeepLinkTarget = {
              category: card.category,
              itemId: card.itemId,
              title: card.title,
              coverUrl: card.coverUrl,
              metadata: card.metadata,
            };
            const href = buildProfileItemUrl(target);
            const isPinned = pinnedKeys.has(card.key);
            const isReading =
              card.category === 'books' ||
              card.category === 'audiobooks' ||
              card.category === 'magazines';
            const isArt = card.category === 'art';
            const isPoetry = card.category === 'poetry';
            const aspectCls = isPoetry ? 'aspect-[2/3]' : cardAspectClass(card.category);
            const poetryExcerpt =
              isPoetry && typeof card.metadata?.excerpt === 'string'
                ? card.metadata.excerpt
                : '';

            return (
              <a
                key={card.key}
                href={href}
                onClick={(e) => handleNavigateCard(e, target)}
                className="group flex flex-col gap-1.5 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div
                  className={`relative w-full ${aspectCls} rounded-xl overflow-hidden border transition-all shadow-md ${
                    isArt
                      ? 'bg-black/45 border-white/18 group-hover:border-white/40 p-1'
                      : isPoetry
                        ? 'bg-gradient-to-br from-[#23190f] via-[#15110c] to-[#0b0907] border-amber-300/25 group-hover:border-amber-300/60'
                        : 'bg-white/[0.05] border-white/12 group-hover:border-white/35'
                  }`}
                >
                  {isPoetry ? (
                    <div
                      dir="rtl"
                      lang="ar"
                      className="w-full h-full flex flex-col justify-between p-3 text-right"
                      style={{
                        fontFamily:
                          "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif",
                      }}
                    >
                      <div className="flex items-center justify-between text-amber-300/80 border-b border-amber-200/15 pb-1">
                        <Feather size={12} />
                        <span className="text-[10px] text-amber-200/75 truncate">
                          {card.subtitle || 'شعر عربي'}
                        </span>
                      </div>
                      <div className="my-auto space-y-1.5 py-1">
                        <p className="text-xs sm:text-sm font-bold text-amber-50 line-clamp-2 leading-relaxed">
                          {card.title}
                        </p>
                        {poetryExcerpt && (
                          <p className="text-[10.5px] text-amber-100/70 line-clamp-3 leading-relaxed">
                            « {poetryExcerpt} »
                          </p>
                        )}
                      </div>
                      <div className="h-4" />
                    </div>
                  ) : card.coverUrl ? (
                    <img
                      src={card.coverUrl}
                      alt={card.title}
                      loading="lazy"
                      decoding="async"
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                        isArt ? 'rounded-lg' : ''
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800/90 to-slate-950 text-white/55 ${
                        isArt ? 'rounded-lg' : ''
                      }`}
                    >
                      <CategoryGlyph category={card.category} size={22} />
                    </div>
                  )}

                  {/* Bottom-left subtle glass type badge */}
                  <span
                    className={`absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/15 text-[9.5px] font-bold text-white/90 ${
                      isReading || isArt ? 'opacity-95' : 'opacity-90'
                    }`}
                  >
                    <CategoryGlyph category={card.category} size={9} />
                    <span>{card.badgeLabel}</span>
                  </span>

                  {/* Owner quick controls: Star (curated) + Pin + Remove */}
                  {isOwner && (
                    <div
                      className={`absolute top-1.5 right-1.5 flex items-center gap-1 z-20 transition-opacity ${
                        editingPinned || isPinned || card.isFeatured
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {card.libraryCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void toggleFeaturedShowcaseItem(
                              card.libraryCategory!,
                              card.itemId,
                              !card.isFeatured,
                            );
                          }}
                          aria-label={
                            card.isFeatured
                              ? `Unfeature ${card.title}`
                              : `Feature ${card.title} on profile`
                          }
                          title={
                            card.isFeatured
                              ? 'Featured on public profile'
                              : 'Star for curated profile'
                          }
                          className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer transition ${
                            card.isFeatured
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-black/75 hover:bg-amber-400/90 hover:text-slate-950 border-white/20 text-white'
                          }`}
                        >
                          <Star
                            size={11}
                            fill={card.isFeatured ? 'currentColor' : 'none'}
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) =>
                          handleTogglePin(e, {
                            category: card.category,
                            item_id: card.itemId,
                            title: card.title,
                            subtitle: card.subtitle,
                            cover_url: card.coverUrl,
                            metadata: card.metadata,
                          })
                        }
                        aria-label={
                          isPinned
                            ? `Unpin ${card.title}`
                            : `Pin ${card.title} to Top 4`
                        }
                        title={isPinned ? 'Pinned in Top 4' : 'Pin to Top 4'}
                        className={`h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer transition ${
                          isPinned
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-black/75 hover:bg-amber-400/90 hover:text-slate-950 border-white/20 text-white'
                        }`}
                      >
                        <Pin size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void removeShowcaseItem(
                            card.category,
                            card.itemId,
                            card.extraRemove,
                          );
                        }}
                        aria-label={`Remove ${card.title}`}
                        title="Remove from Library"
                        className="h-6 w-6 rounded-full bg-black/75 hover:bg-rose-600 border border-white/20 text-white flex items-center justify-center cursor-pointer transition"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Clean 1-line title + 1-line subtitle underneath cover */}
                <div className="min-w-0 px-0.5" dir={isPoetry ? 'rtl' : undefined}>
                  <p className="text-xs font-semibold text-white truncate leading-snug group-hover:text-amber-200 transition-colors">
                    {card.title}
                  </p>
                  {card.subtitle && (
                    <p className="text-[10.5px] text-zinc-400 truncate leading-tight mt-0.5">
                      {card.subtitle}
                    </p>
                  )}
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
};
