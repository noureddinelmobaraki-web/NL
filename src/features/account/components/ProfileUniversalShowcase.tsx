/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * ProfileUniversalShowcase
 * Slim orchestrator composing memoized filtering hooks, PinnedTopFourGrid,
 * TasteStatsCard, bespoke per-section physical ArtifactCards, PoetryManuscriptCards,
 * and Letterboxd Diary/Lists/Reviews with direct deep-link navigation on every click.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  Film,
  Gamepad2,
  Heart,
  Layers,
  List as ListIcon,
  Loader2,
  Music2,
  Palette,
  Radio,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../../config/supabase';
import {
  buildProfileItemUrl,
  openProfileItem,
  type PendingDeepLinkTarget,
  type ProfileDeepLinkCategory,
} from '../../../context/profileDeepLinkBus';
import { useMusicStore } from '../../music/store/musicStore';
import {
  buildShowcaseItemKey,
  DEFAULT_SHOWCASE_CONFIG,
  invalidateProfileShowcase,
  useProfileShowcase,
  type PinnedFavoriteEntry,
  type ShowcaseReviewItem,
} from '../useProfileShowcase';
import { useLetterboxdProfile } from '../useLetterboxdProfile';
import { useShowcaseFiltering, type ShowcaseCardModel } from '../hooks/useShowcaseFiltering';
import { ProfileDiaryTab, ProfileListsTab } from './ProfileLetterboxdViews';
import { PinnedTopFourGrid } from './showcase/PinnedTopFourGrid';
import { SectionAquaBackdrop } from './showcase/SectionAquaBackdrop';
import { TasteStatsCard, type TasteMediaBreakdownItem } from './showcase/TasteStatsCard';
import { ArtifactCard } from './artifacts/ArtifactCard';
import { PoetryManuscriptCard } from './artifacts/PoetryManuscriptCard';

export interface ProfileUniversalShowcaseProps {
  userId: string;
  isOwner: boolean;
  isAdminViewer?: boolean;
  isPublicView?: boolean;
  profileSlug?: string | null;
  initialListSlug?: string | null;
  onListSlugChange?: (slug: string | null) => void;
  onCloseParent?: () => void;
  compact?: boolean;
}

type ShowcaseTabId =
  | 'overview'
  | 'diary'
  | 'lists'
  | 'cinema'
  | 'animation'
  | 'art'
  | 'reading'
  | 'manga'
  | 'poetry'
  | 'audio'
  | 'radio'
  | 'arcade'
  | 'reviews';

type MediaListFilter = 'favorite' | 'watchlist' | 'watched';

function resolveCoverUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('/')) {
    return `https://image.tmdb.org/t/p/w300${raw}`;
  }
  return raw;
}

function categoryBadgeText(category: ProfileDeepLinkCategory): string {
  switch (category) {
    case 'movies': return 'Movie';
    case 'series': return 'Series';
    case 'anime': return 'Anime';
    case 'cartoon': return 'Cartoon';
    case 'noir': return 'Noir';
    case 'art': return 'Art';
    case 'books': return 'Book';
    case 'manga': return 'Manga';
    case 'audiobooks': return 'Audio';
    case 'magazines': return 'Magazine';
    case 'poetry': return 'قصيدة';
    case 'albums': return 'Album';
    case 'sharat': return 'Shara';
    case 'songs': return 'Song';
    case 'games': return 'Game';
    case 'tv': return 'Live TV';
    case 'commercials': return 'Retro Ad';
    case 'radio': return 'Radio';
    case 'music_battle': return 'Battle';
    default: return 'Saved';
  }
}

function reviewToDeepLinkCategory(review: ShowcaseReviewItem): ProfileDeepLinkCategory {
  if (review.hub === 'anime') return 'anime';
  if (review.hub === 'cartoon') return 'cartoon';
  if (review.hub === 'noir') return 'noir';
  return review.media_type === 'tv' ? 'series' : 'movies';
}

function gridClassForGroup(tabGroup: string, isOverviewShelf: boolean): string {
  if (tabGroup === 'art') return 'nl-art-grid';
  if (tabGroup === 'audio' || tabGroup === 'radio' || tabGroup === 'arcade') return 'nl-jewel-grid';
  if (tabGroup === 'poetry') return 'nl-poetry-grid';
  return isOverviewShelf ? 'nl-shelf-row' : 'nl-poster-grid';
}

export const ProfileUniversalShowcase: React.FC<ProfileUniversalShowcaseProps> = ({
  userId,
  isOwner,
  isAdminViewer = false,
  isPublicView = false,
  profileSlug,
  initialListSlug,
  onListSlugChange,
  onCloseParent,
}) => {
  const {
    data,
    loading,
    updatePinnedFavorites,
    toggleFeaturedShowcaseItem,
    toggleItemPublicVisibility,
    removeShowcaseItem,
  } = useProfileShowcase(userId);
  const { data: letterboxd, loading: letterboxdLoading } = useLetterboxdProfile(userId);

  const isOwnerEditMode = isOwner && !isPublicView;
  const canModerate = isOwnerEditMode || (isAdminViewer && !isOwner);

  const rawTracks = useMusicStore((s) => s?.tracks);
  const allTracks = useMemo(() => rawTracks ?? [], [rawTracks]);
  const hydrateTracks = useMusicStore((s) => s?.hydrateTracks);
  const songFavoritesCount = data?.song_favorites?.length ?? 0;

  useEffect(() => {
    if (songFavoritesCount > 0 && allTracks.length === 0 && typeof hydrateTracks === 'function') {
      void hydrateTracks();
    }
  }, [songFavoritesCount, allTracks.length, hydrateTracks]);

  const [activeTab, setActiveTab] = useState<ShowcaseTabId>(
    initialListSlug ? 'lists' : 'overview',
  );
  const [mediaSubFilter, setMediaSubFilter] = useState<MediaListFilter>('favorite');
  const [editingPinned, setEditingPinned] = useState(false);
  const [showAllOwner, setShowAllOwner] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  useEffect(() => {
    if (initialListSlug) {
      setActiveTab('lists');
    }
  }, [initialListSlug]);

  const config = data?.showcase_config ?? DEFAULT_SHOWCASE_CONFIG;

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

  const rawCards = useMemo<ShowcaseCardModel[]>(() => {
    if (!data) return [];
    const out: ShowcaseCardModel[] = [];
    const seen = new Set<string>();

    for (const m of data.movie_items) {
      let category: ProfileDeepLinkCategory;
      let tabGroup: string;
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
      const key = `${category}::${m.tmdb_id}::${m.list_type}`;
      if (seen.has(key)) continue;
      seen.add(key);

      out.push({
        key,
        visibilityKey: buildShowcaseItemKey(category, String(m.tmdb_id), m.media_type),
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
        listType: m.list_type,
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

      let tabGroup = 'art';
      if (item.category === 'art') tabGroup = 'art';
      else if (item.category === 'poetry') tabGroup = 'poetry';
      else if (item.category === 'manga') tabGroup = 'manga';
      else if (item.category === 'radio') tabGroup = 'radio';
      else if (
        item.category === 'books' ||
        item.category === 'audiobooks' ||
        item.category === 'magazines'
      ) {
        tabGroup = 'reading';
      } else if (
        item.category === 'albums' ||
        item.category === 'sharat' ||
        item.category === 'music_battle'
      ) {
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
        visibilityKey: buildShowcaseItemKey(item.category, item.item_id),
        tabGroup,
        category: item.category,
        libraryCategory: item.category,
        itemId: item.item_id,
        title: item.title,
        subtitle: item.subtitle,
        coverUrl: resolveCoverUrl(item.cover_url),
        routeUrl: item.route_url,
        badgeLabel: rawPlatformBadge || categoryBadgeText(item.category),
        listType: item.category === 'noir' ? 'favorite' : undefined,
        isFeatured: Boolean(item.is_featured_on_profile),
        metadata: item.metadata as ShowcaseCardModel['metadata'],
      });
    }

    for (const s of data.song_favorites) {
      const key = `songs::${s.song_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const track = trackMap.get(s.song_id);
      out.push({
        key,
        visibilityKey: buildShowcaseItemKey('songs', s.song_id),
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

  const diaryCount = letterboxd?.diary.length ?? 0;
  const visibleListsCount = useMemo(() => {
    const allLists = letterboxd?.lists ?? [];
    return canModerate ? allLists.length : allLists.filter((l) => l.is_public).length;
  }, [letterboxd?.lists, canModerate]);

  const watchedMoviesCount = useMemo(
    () => (data?.movie_items ?? []).filter((m) => m.list_type === 'watched').length,
    [data?.movie_items],
  );

  const {
    hiddenSet,
    hiddenItemKeySet,
    pinnedKeys,
    visiblePublicCards,
    filteredCards,
    counts,
    publicCounts,
    subFilterCounts,
    activeGroupCards,
  } = useShowcaseFiltering({
    items: rawCards,
    pinned: pinnedList,
    hiddenCategories: config.hiddenCategories,
    hiddenItemKeys: config.hiddenItemKeys,
    useCuratedOnly: config.useCuratedOnly,
    isOwner,
    isAdminViewer,
    isPublicView,
    activeTab,
    mediaSub: mediaSubFilter,
    diaryCount,
    visibleListsCount,
    reviewsCount: data?.reviews.length ?? 0,
  });

  useEffect(() => {
    if (activeTab !== 'cinema' && activeTab !== 'animation') return;
    if (subFilterCounts[mediaSubFilter] === 0) {
      if (subFilterCounts.favorite > 0) setMediaSubFilter('favorite');
      else if (subFilterCounts.watchlist > 0) setMediaSubFilter('watchlist');
      else if (subFilterCounts.watched > 0) setMediaSubFilter('watched');
    }
  }, [activeTab, subFilterCounts, mediaSubFilter]);

  const tabs = useMemo(() => {
    const defs: Array<{
      id: ShowcaseTabId;
      label: string;
      count: number;
      hidden?: boolean;
      icon: React.ReactNode;
    }> = [
      { id: 'overview', label: 'Overview', count: counts.overview, icon: <Layers size={13} /> },
      { id: 'diary', label: 'Diary', count: counts.diary, icon: <Calendar size={13} /> },
      { id: 'lists', label: 'Lists', count: counts.lists, icon: <ListIcon size={13} /> },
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
        id: 'poetry',
        label: 'الشعر والقصائد',
        count: counts.poetry,
        hidden: hiddenSet.has('poetry'),
        icon: <Feather size={13} />,
      },
      {
        id: 'reading',
        label: 'Books',
        count: counts.reading,
        hidden: hiddenSet.has('reading'),
        icon: <BookOpen size={13} />,
      },
      {
        id: 'manga',
        label: 'المانغا',
        count: counts.manga,
        hidden: hiddenSet.has('manga'),
        icon: <BookOpen size={13} />,
      },
      {
        id: 'audio',
        label: 'Music & Sharat',
        count: counts.audio,
        hidden: hiddenSet.has('audio'),
        icon: <Music2 size={13} />,
      },
      {
        id: 'radio',
        label: 'الراديو',
        count: counts.radio,
        hidden: hiddenSet.has('radio'),
        icon: <Radio size={13} />,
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
    if (isOwnerEditMode) return defs;
    return defs.filter(
      (t) =>
        !t.hidden &&
        (t.id === 'overview' ||
          t.count > 0 ||
          (t.id === 'lists' && Boolean(initialListSlug))),
    );
  }, [counts, isOwnerEditMode, hiddenSet, initialListSlug]);

  const overviewShelves = useMemo(() => {
    const limit = config.maxPerCategory;
    const isCinemaFav = (c: ShowcaseCardModel) =>
      c.tabGroup === 'cinema' && (!c.listType || c.listType === 'favorite');
    const cinemaFavs = filteredCards.filter(isCinemaFav);
    const cinemaFavsPublic = visiblePublicCards.filter(isCinemaFav);

    const isAnimFav = (c: ShowcaseCardModel) =>
      c.tabGroup === 'animation' && (!c.listType || c.listType === 'favorite');
    const animationFavs = filteredCards.filter(isAnimFav);
    const animationFallback =
      animationFavs.length > 0
        ? animationFavs
        : filteredCards.filter((c) => c.tabGroup === 'animation');
    const animationPublicAll = visiblePublicCards.filter((c) => c.tabGroup === 'animation');
    const animationPublicFavs = visiblePublicCards.filter(isAnimFav);
    const animationPublicFallback =
      animationFavs.length > 0 ? animationPublicFavs : animationPublicAll;

    const artAll = filteredCards.filter((c) => c.tabGroup === 'art');
    const poetryAll = filteredCards.filter((c) => c.tabGroup === 'poetry');
    const readingAll = filteredCards.filter((c) => c.tabGroup === 'reading');
    const mangaAll = filteredCards.filter((c) => c.tabGroup === 'manga');
    const audioAll = filteredCards.filter((c) => c.tabGroup === 'audio');
    const radioAll = filteredCards.filter((c) => c.tabGroup === 'radio');
    const arcadeAll = filteredCards.filter((c) => c.tabGroup === 'arcade');

    const shelves: Array<{
      id: Exclude<ShowcaseTabId, 'overview' | 'diary' | 'lists' | 'reviews'>;
      title: string;
      icon: React.ReactNode;
      items: ShowcaseCardModel[];
      visiblePublicCount: number;
      totalCount: number;
      isPoetry?: boolean;
    }> = [
      {
        id: 'cinema',
        title: 'Favorite Movies & Series',
        icon: <Film size={14} className="text-amber-300" />,
        items: cinemaFavs.slice(0, limit),
        visiblePublicCount: cinemaFavsPublic.length,
        totalCount: cinemaFavs.length,
      },
      {
        id: 'animation',
        title: 'Anime & Cartoon',
        icon: <Sparkles size={14} className="text-sky-300" />,
        items: animationFallback.slice(0, limit),
        visiblePublicCount: animationPublicFallback.length,
        totalCount: animationFallback.length,
      },
      {
        id: 'art',
        title: 'Art & Paintings',
        icon: <Palette size={14} className="text-emerald-300" />,
        items: artAll.slice(0, limit),
        visiblePublicCount: publicCounts.art ?? artAll.length,
        totalCount: artAll.length,
      },
      {
        id: 'poetry',
        title: 'الشعر والقصائد',
        icon: <Feather size={14} className="text-amber-300" />,
        items: poetryAll.slice(0, Math.min(4, limit)),
        visiblePublicCount: publicCounts.poetry ?? poetryAll.length,
        totalCount: poetryAll.length,
        isPoetry: true,
      },
      {
        id: 'reading',
        title: 'Books',
        icon: <BookOpen size={14} className="text-indigo-300" />,
        items: readingAll.slice(0, limit),
        visiblePublicCount: publicCounts.reading ?? readingAll.length,
        totalCount: readingAll.length,
      },
      {
        id: 'manga',
        title: 'المانغا',
        icon: <BookOpen size={14} className="text-sky-300" />,
        items: mangaAll.slice(0, limit),
        visiblePublicCount: publicCounts.manga ?? mangaAll.length,
        totalCount: mangaAll.length,
      },
      {
        id: 'audio',
        title: 'Music & Sharat',
        icon: <Music2 size={14} className="text-orange-300" />,
        items: audioAll.slice(0, limit),
        visiblePublicCount: publicCounts.audio ?? audioAll.length,
        totalCount: audioAll.length,
      },
      {
        id: 'radio',
        title: 'الراديو',
        icon: <Radio size={14} className="text-emerald-300" />,
        items: radioAll.slice(0, limit),
        visiblePublicCount: publicCounts.radio ?? radioAll.length,
        totalCount: radioAll.length,
      },
      {
        id: 'arcade',
        title: 'Games & TV',
        icon: <Gamepad2 size={14} className="text-purple-300" />,
        items: arcadeAll.slice(0, limit),
        visiblePublicCount: publicCounts.arcade ?? arcadeAll.length,
        totalCount: arcadeAll.length,
      },
    ];

    return shelves.filter(
      (s) => s.items.length > 0 && (isOwnerEditMode || !hiddenSet.has(s.id)),
    );
  }, [filteredCards, visiblePublicCards, config.maxPerCategory, publicCounts, isOwnerEditMode, hiddenSet]);

  const { visibleCards, isCapped, totalTabCount, activePublicCount } = useMemo(() => {
    if (
      activeTab === 'overview' ||
      activeTab === 'diary' ||
      activeTab === 'lists' ||
      activeTab === 'reviews'
    ) {
      return { visibleCards: [], isCapped: false, totalTabCount: 0, activePublicCount: 0 };
    }
    const pubGroup = visiblePublicCards.filter((c) => c.tabGroup === activeTab);
    const pubMatchingCount =
      activeTab === 'cinema' || activeTab === 'animation'
        ? pubGroup.filter((c) =>
            mediaSubFilter === 'favorite'
              ? !c.listType || c.listType === 'favorite'
              : c.listType === mediaSubFilter,
          ).length
        : pubGroup.length;

    const limit = config.maxPerCategory;
    if (isOwnerEditMode && showAllOwner) {
      return {
        visibleCards: activeGroupCards,
        isCapped: false,
        totalTabCount: activeGroupCards.length,
        activePublicCount: pubMatchingCount,
      };
    }
    const sliced = activeGroupCards.slice(0, limit);
    return {
      visibleCards: sliced,
      isCapped: sliced.length < activeGroupCards.length,
      totalTabCount: activeGroupCards.length,
      activePublicCount: pubMatchingCount,
    };
  }, [
    activeTab,
    activeGroupCards,
    visiblePublicCards,
    mediaSubFilter,
    config.maxPerCategory,
    isOwnerEditMode,
    showAllOwner,
  ]);

  const handleOpenDeepLink = useCallback(
    (item: ShowcaseCardModel) => {
      onCloseParent?.();
      openProfileItem({
        category: item.category,
        itemId: item.itemId,
        title: item.title,
        coverUrl: item.coverUrl,
        metadata: item.metadata,
      });
    },
    [onCloseParent],
  );

  const handleNavigateReview = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, target: PendingDeepLinkTarget) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      onCloseParent?.();
      openProfileItem(target);
    },
    [onCloseParent],
  );

  const handleTogglePinCard = useCallback(
    (card: ShowcaseCardModel) => {
      const key = `${card.category}::${card.itemId}`;
      if (pinnedKeys.has(key)) {
        void updatePinnedFavorites(
          pinnedList.filter((p) => `${p.category}::${p.item_id}` !== key),
        );
        return;
      }
      const entry: PinnedFavoriteEntry = {
        category: card.category,
        item_id: card.itemId,
        title: card.title,
        subtitle: card.subtitle,
        cover_url: card.coverUrl,
        metadata: card.metadata,
      };
      void updatePinnedFavorites([...pinnedList, entry].slice(-4));
    },
    [pinnedKeys, pinnedList, updatePinnedFavorites],
  );

  const handleUnpinEntry = useCallback(
    (entry: PinnedFavoriteEntry) => {
      const key = `${entry.category}::${entry.item_id}`;
      void updatePinnedFavorites(
        pinnedList.filter((p) => `${p.category}::${p.item_id}` !== key),
      );
    },
    [pinnedList, updatePinnedFavorites],
  );

  const handleToggleFeatureCard = useCallback(
    (card: ShowcaseCardModel) => {
      if (!card.libraryCategory) return;
      void toggleFeaturedShowcaseItem(card.libraryCategory, card.itemId, !card.isFeatured);
    },
    [toggleFeaturedShowcaseItem],
  );

  const handleToggleVisibilityCard = useCallback(
    (card: ShowcaseCardModel) => {
      const vKey = card.visibilityKey ?? card.key;
      void toggleItemPublicVisibility(vKey);
    },
    [toggleItemPublicVisibility],
  );

  const handleRemoveCard = useCallback(
    (card: ShowcaseCardModel) => {
      void removeShowcaseItem(card.category, card.itemId, card.extraRemove);
    },
    [removeShowcaseItem],
  );

  const handleDeleteReview = async (reviewId: string) => {
    if (deletingReviewId) return;
    setDeletingReviewId(reviewId);
    try {
      await supabase.from('media_reviews').delete().eq('id', reviewId);
      invalidateProfileShowcase(userId);
    } catch (err) {
      console.error('[ProfileUniversalShowcase] delete review failed', err);
    } finally {
      setDeletingReviewId(null);
    }
  };

  const renderCardCollection = (
    cards: ShowcaseCardModel[],
    tabGroup: string,
    isOverviewShelf: boolean,
  ) => {
    if (tabGroup === 'poetry') {
      return (
        <div dir="rtl" lang="ar" className="nl-poetry-grid">
          {cards.map((card) => {
            const vKey = card.visibilityKey ?? card.key;
            const isHiddenFromPublic = isOwnerEditMode && hiddenItemKeySet.has(vKey);
            return (
              <PoetryManuscriptCard
                key={card.key}
                card={card}
                isPinned={pinnedKeys.has(`${card.category}::${card.itemId}`)}
                isOwner={isOwnerEditMode}
                canModerate={canModerate}
                editingPinned={editingPinned}
                isHiddenFromPublic={isHiddenFromPublic}
                onInspect={handleOpenDeepLink}
                onToggleFeature={handleToggleFeatureCard}
                onTogglePin={handleTogglePinCard}
                onToggleVisibility={isOwnerEditMode ? handleToggleVisibilityCard : undefined}
                onRemove={canModerate ? handleRemoveCard : undefined}
              />
            );
          })}
        </div>
      );
    }

    return (
      <div className={gridClassForGroup(tabGroup, isOverviewShelf)}>
        {cards.map((card) => {
          const vKey = card.visibilityKey ?? card.key;
          const isHiddenFromPublic = isOwnerEditMode && hiddenItemKeySet.has(vKey);
          return (
            <ArtifactCard
              key={card.key}
              card={card}
              isPinned={pinnedKeys.has(`${card.category}::${card.itemId}`)}
              isOwner={isOwnerEditMode}
              canModerate={canModerate}
              editingPinned={editingPinned}
              isHiddenFromPublic={isHiddenFromPublic}
              onInspect={handleOpenDeepLink}
              onToggleFeature={handleToggleFeatureCard}
              onTogglePin={handleTogglePinCard}
              onToggleVisibility={isOwnerEditMode ? handleToggleVisibilityCard : undefined}
              onRemove={canModerate ? handleRemoveCard : undefined}
            />
          );
        })}
      </div>
    );
  };

  const visiblePinnedList = useMemo(() => {
    if (isOwnerEditMode) return pinnedList;
    return pinnedList.filter((pin) => {
      const mediaType =
        pin.metadata?.media_type === 'movie' || pin.metadata?.media_type === 'tv'
          ? pin.metadata.media_type
          : undefined;
      return !hiddenItemKeySet.has(buildShowcaseItemKey(pin.category, pin.item_id, mediaType));
    });
  }, [pinnedList, isOwnerEditMode, hiddenItemKeySet]);

  // MUST stay ABOVE `if (loading && !data)` to satisfy React Rules of Hooks
  const tasteBreakdown: TasteMediaBreakdownItem[] = useMemo(
    () =>
      [
        { id: 'cinema', label: 'Movies & Series', count: counts.cinema },
        { id: 'audio', label: 'Music & Sharat', count: counts.audio },
        { id: 'radio', label: 'الراديو', count: counts.radio },
        { id: 'animation', label: 'Anime & Cartoon', count: counts.animation },
        { id: 'manga', label: 'المانغا', count: counts.manga },
        { id: 'art', label: 'Art & Paintings', count: counts.art },
        { id: 'reading', label: 'Books', count: counts.reading },
        { id: 'poetry', label: 'Poetry', count: counts.poetry },
        { id: 'arcade', label: 'Games & TV', count: counts.arcade },
      ]
        .filter((item) => item.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 4),
    [counts],
  );

  if (loading && !data) {
    return (
      <div
        dir="ltr"
        className="w-full py-10 flex items-center justify-center gap-2 text-xs text-zinc-200/80"
      >
        <Loader2 size={15} className="animate-spin" />
        <span>Loading library showcase...</span>
      </div>
    );
  }

  const hasAnyContent =
    visiblePinnedList.length > 0 ||
    filteredCards.length > 0 ||
    counts.reviews > 0 ||
    diaryCount > 0 ||
    visibleListsCount > 0 ||
    Boolean(initialListSlug);

  const showPinned = visiblePinnedList.length > 0 || isOwnerEditMode;
  const stats = letterboxd?.stats;
  const resolvedStats = stats ?? {
    total_diary: 0,
    total_lists: 0,
    total_reviews: 0,
    avg_rating: 0,
    histogram: {},
  };

  const totalVisibleShowcaseCount =
    counts.cinema +
    counts.audio +
    counts.radio +
    counts.animation +
    counts.manga +
    counts.art +
    counts.reading +
    counts.poetry +
    counts.arcade;

  const statsBackdropUrl =
    visiblePinnedList.map((p) => resolveCoverUrl(p.cover_url)).find(Boolean) ||
    filteredCards.map((c) => c.coverUrl).find(Boolean) ||
    null;

  const hasStats = Boolean(
    totalVisibleShowcaseCount > 0 ||
      resolvedStats.total_diary > 0 ||
      resolvedStats.total_lists > 0 ||
      Math.max(resolvedStats.total_reviews, data?.reviews.length ?? 0) > 0 ||
      Object.keys(resolvedStats.histogram).length > 0 ||
      watchedMoviesCount > 0,
  );

  return (
    <div dir="ltr" className="w-full space-y-5 text-left">
      {/* Side-by-Side Pinned Top 4 & Taste Stats */}
      {(showPinned || hasStats) && (
        <div className={showPinned && hasStats ? 'nl-pub-top-row' : 'space-y-4'}>
          {showPinned && (
            <PinnedTopFourGrid
              pinned={pinnedList}
              hiddenItemKeys={config.hiddenItemKeys}
              isOwner={isOwner}
              isAdminViewer={isAdminViewer}
              isPublicView={isPublicView}
              hasLibraryItems={filteredCards.length > 0}
              editingPinned={editingPinned}
              onToggleEditPinned={() => setEditingPinned((v) => !v)}
              onInspect={handleOpenDeepLink}
              onUnpin={handleUnpinEntry}
            />
          )}
          {hasStats && (
            <TasteStatsCard
              stats={resolvedStats}
              reviewCountFallback={data?.reviews.length ?? 0}
              watchedCount={watchedMoviesCount}
              totalSavedItems={totalVisibleShowcaseCount}
              mediaBreakdown={tasteBreakdown}
              backdropUrl={statsBackdropUrl}
            />
          )}
        </div>
      )}

      {/* Scrollable Category Tabs */}
      {(hasAnyContent || isOwnerEditMode) && (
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
                      ? 'bg-black/25 border-white/10 text-zinc-400 hover:text-zinc-200'
                      : 'bg-black/35 hover:bg-black/50 border-white/18 text-white/90'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] tabular-nums px-1.5 rounded-full ${
                    active ? 'bg-slate-900/15 text-slate-900' : 'bg-white/12 text-white/80'
                  }`}
                >
                  {tab.count}
                </span>
                {isOwnerEditMode && tab.hidden && <EyeOff size={10} className="opacity-70" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Sub-filter buttons for Movies & Series and Anime & Cartoon */}
      {(activeTab === 'cinema' || activeTab === 'animation') && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'favorite', label: 'Favorites', icon: Heart, count: subFilterCounts.favorite },
              { id: 'watchlist', label: 'Watchlist', icon: Clock, count: subFilterCounts.watchlist },
              { id: 'watched', label: 'Watched', icon: Check, count: subFilterCounts.watched },
            ] as const
          ).map((pill) => {
            const Icon = pill.icon;
            const active = mediaSubFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setMediaSubFilter(pill.id);
                  setShowAllOwner(false);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#85ced1]/20 border-[#85ced1]/65 text-[#d7f7f8]'
                    : 'bg-black/30 hover:bg-black/45 border-white/15 text-zinc-200'
                }`}
              >
                <Icon size={11} />
                <span>{pill.label}</span>
                <span className="tabular-nums opacity-80">{pill.count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Count summary when capped or when owner has hidden items */}
      {activeTab !== 'overview' &&
        activeTab !== 'diary' &&
        activeTab !== 'lists' &&
        activeTab !== 'reviews' &&
        visibleCards.length > 0 &&
        (isCapped || showAllOwner || (isOwnerEditMode && activePublicCount !== totalTabCount)) && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-200/80">
            <span className="tabular-nums">
              {isOwnerEditMode && activePublicCount !== totalTabCount
                ? `${activePublicCount} ظاهر · ${totalTabCount} إجمالي`
                : `Showing ${visibleCards.length} of ${totalTabCount} saved`}
            </span>
            {isOwnerEditMode && (isCapped || showAllOwner) && (
              <button
                type="button"
                onClick={() => setShowAllOwner((v) => !v)}
                className="text-[#85ced1] hover:text-white font-bold cursor-pointer"
              >
                {showAllOwner ? `Show top ${config.maxPerCategory}` : 'Show all'}
              </button>
            )}
          </div>
        )}

      {/* Tab Body */}
      {activeTab === 'overview' ? (
        overviewShelves.length === 0 ? (
          <div className="nl-glass-pane py-10 px-4 text-center text-xs text-zinc-200/80">
            {isOwnerEditMode
              ? 'Save favorites across Movies, Anime, Art, Poetry, Books, Music, or Games to populate your categorized shelves.'
              : 'No public items in this showcase yet.'}
          </div>
        ) : (
          <div className="space-y-3.5 sm:space-y-6">
            {overviewShelves.map((shelf) => {
              const sectionBackdropUrl =
                shelf.items.map((item) => item.coverUrl).find(Boolean) || null;
              const showOwnerSplitCount =
                isOwnerEditMode && shelf.visiblePublicCount !== shelf.totalCount;
              return (
                <section
                  key={shelf.id}
                  className="nl-aqua-glass-pane p-2.5 sm:p-4"
                >
                  <SectionAquaBackdrop imageUrl={sectionBackdropUrl} />
                  <div className="relative z-10 space-y-2 sm:space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white/95">
                        {shelf.icon}
                        <span>{shelf.title}</span>
                        <span className="text-[11px] font-bold text-zinc-300/75 tabular-nums">
                          {showOwnerSplitCount
                            ? `(${shelf.visiblePublicCount} ظاهر · ${shelf.totalCount} إجمالي)`
                            : `(${shelf.visiblePublicCount})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(shelf.id);
                          setShowAllOwner(false);
                        }}
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#85ced1] hover:text-white cursor-pointer transition whitespace-nowrap shrink-0"
                      >
                        <span>View all</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                    {renderCardCollection(shelf.items, shelf.id, true)}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : activeTab === 'diary' ? (
        <ProfileDiaryTab
          userId={userId}
          entries={letterboxd?.diary ?? []}
          loading={letterboxdLoading}
          canModerate={canModerate}
          onCloseParent={onCloseParent}
        />
      ) : activeTab === 'lists' ? (
        <ProfileListsTab
          userId={userId}
          lists={letterboxd?.lists ?? []}
          loading={letterboxdLoading}
          isOwner={isOwnerEditMode}
          canModerate={canModerate}
          profileSlug={profileSlug}
          initialListSlug={initialListSlug}
          onListSlugChange={onListSlugChange}
          onCloseParent={onCloseParent}
        />
      ) : activeTab === 'reviews' ? (
        <div className="space-y-3">
          {(data?.reviews ?? []).length === 0 ? (
            <div className="nl-glass-pane py-8 text-center text-xs text-zinc-300/80">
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
                <article
                  key={rev.id}
                  className="nl-glass-pane p-4 flex gap-3.5 items-start"
                >
                  <a
                    href={href}
                    onClick={(e) => handleNavigateReview(e, target)}
                    className="nl-art-cinema w-12 h-16 shrink-0 block"
                  >
                    {poster ? (
                      <img
                        src={poster}
                        alt={rev.media_title || ''}
                        loading="lazy"
                        referrerPolicy="no-referrer"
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
                        onClick={(e) => handleNavigateReview(e, target)}
                        className="text-xs sm:text-sm font-bold text-white hover:text-[#85ced1] truncate inline-flex items-center gap-1.5 transition"
                      >
                        <span className="truncate">
                          {rev.media_title || `Title #${rev.media_id}`}
                        </span>
                        <ExternalLink size={11} className="shrink-0 opacity-60" />
                      </a>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {rev.rating > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-300 text-[11px] font-bold tabular-nums">
                            <Star size={11} fill="currentColor" />
                            <span>{rev.rating}/5</span>
                          </span>
                        )}
                        {canModerate && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev.id)}
                            disabled={deletingReviewId === rev.id}
                            title={isAdminViewer && !isOwner ? 'Admin delete review' : 'Delete review'}
                            aria-label="Delete review"
                            className="h-6 w-6 rounded-lg bg-white/[0.06] hover:bg-rose-600/85 border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
                          >
                            {deletingReviewId === rev.id ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              <Trash2 size={11} />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isBlurred ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-white/12 px-3 py-2">
                        <span className="text-[11px] text-amber-200/90 font-semibold inline-flex items-center gap-1.5">
                          <EyeOff size={12} />
                          <span>Spoiler hidden</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSpoilers((prev) => ({ ...prev, [rev.id]: true }))
                          }
                          className="text-[11px] font-bold text-white/90 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} />
                          <span>Reveal</span>
                        </button>
                      </div>
                    ) : (
                      rev.body && (
                        <p className="text-xs text-zinc-200/90 leading-relaxed whitespace-pre-line m-0">
                          {rev.body}
                        </p>
                      )
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : visibleCards.length === 0 ? (
        <div className="nl-glass-pane py-8 text-center text-xs text-zinc-300/80">
          {isOwnerEditMode
            ? 'Nothing saved in this category yet.'
            : 'No public items in this showcase yet.'}
        </div>
      ) : (
        (() => {
          const activeBackdropUrl =
            visibleCards.map((item) => item.coverUrl).find(Boolean) || null;
          return (
            <section className="nl-aqua-glass-pane p-2.5 sm:p-4">
              <SectionAquaBackdrop imageUrl={activeBackdropUrl} />
              <div className="relative z-10">
                {renderCardCollection(visibleCards, activeTab, false)}
              </div>
            </section>
          );
        })()
      )}
    </div>
  );
};
