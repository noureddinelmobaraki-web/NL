import { useMemo } from 'react';
import type { ProfileDeepLinkCategory } from '../../../context/profileDeepLinkBus';
import type { PinnedFavoriteEntry } from '../useProfileShowcase';
import type { LibraryCategory } from '../useUserLibrary';

export interface ShowcaseCardModel {
  key: string;
  visibilityKey?: string;
  tabGroup: string;
  category: ProfileDeepLinkCategory;
  libraryCategory?: LibraryCategory;
  itemId: string;
  title: string;
  subtitle?: string;
  badgeLabel: string;
  listType?: 'favorite' | 'watchlist' | 'watched';
  isFeatured?: boolean;
  coverUrl?: string;
  routeUrl?: string;
  metadata?: {
    poetName?: string;
    eraName?: string;
    meterName?: string;
    excerpt?: string;
    [k: string]: unknown;
  };
  extraRemove?: { mediaType?: 'movie' | 'tv'; hub?: string; listType?: string };
}

interface FilterOptions {
  items: ShowcaseCardModel[];
  pinned: PinnedFavoriteEntry[];
  hiddenCategories: string[];
  hiddenItemKeys?: string[];
  useCuratedOnly: boolean;
  isOwner: boolean;
  isAdminViewer: boolean;
  isPublicView?: boolean;
  activeTab: string;
  mediaSub: 'favorite' | 'watchlist' | 'watched';
  diaryCount: number;
  visibleListsCount: number;
  reviewsCount: number;
}

export function useShowcaseFiltering({
  items,
  pinned,
  hiddenCategories,
  hiddenItemKeys = [],
  useCuratedOnly,
  isOwner,
  isAdminViewer: _isAdminViewer,
  isPublicView = false,
  activeTab,
  mediaSub,
  diaryCount,
  visibleListsCount,
  reviewsCount,
}: FilterOptions) {
  const hiddenSet = useMemo(() => new Set(hiddenCategories), [hiddenCategories]);
  const hiddenItemKeySet = useMemo(() => new Set(hiddenItemKeys), [hiddenItemKeys]);
  const isOwnerEditMode = isOwner && !isPublicView;

  const pinnedKeys = useMemo(
    () => new Set(pinned.map((p) => `${p.category}::${p.item_id}`)),
    [pinned],
  );

  const visiblePublicCards = useMemo(() => {
    return items.filter((card) => {
      if (hiddenSet.has(card.tabGroup)) return false;
      const vKey = card.visibilityKey ?? card.key;
      if (hiddenItemKeySet.has(vKey)) return false;
      if (useCuratedOnly) {
        return Boolean(card.isFeatured || pinnedKeys.has(`${card.category}::${card.itemId}`));
      }
      return true;
    });
  }, [items, hiddenSet, hiddenItemKeySet, useCuratedOnly, pinnedKeys]);

  const filteredCards = useMemo(() => {
    if (isOwnerEditMode) return items;
    return visiblePublicCards;
  }, [items, isOwnerEditMode, visiblePublicCards]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      overview: filteredCards.length,
      diary: diaryCount,
      lists: visibleListsCount,
      cinema: 0,
      animation: 0,
      art: 0,
      poetry: 0,
      reading: 0,
      manga: 0,
      audio: 0,
      radio: 0,
      arcade: 0,
      reviews: !isOwnerEditMode && hiddenSet.has('reviews') ? 0 : reviewsCount,
    };
    for (const c of filteredCards) {
      map[c.tabGroup] = (map[c.tabGroup] || 0) + 1;
    }
    return map;
  }, [filteredCards, diaryCount, visibleListsCount, reviewsCount, isOwnerEditMode, hiddenSet]);

  const publicCounts = useMemo(() => {
    const map: Record<string, number> = {
      overview: visiblePublicCards.length,
      diary: diaryCount,
      lists: visibleListsCount,
      cinema: 0,
      animation: 0,
      art: 0,
      poetry: 0,
      reading: 0,
      manga: 0,
      audio: 0,
      radio: 0,
      arcade: 0,
      reviews: hiddenSet.has('reviews') ? 0 : reviewsCount,
    };
    for (const c of visiblePublicCards) {
      map[c.tabGroup] = (map[c.tabGroup] || 0) + 1;
    }
    return map;
  }, [visiblePublicCards, diaryCount, visibleListsCount, reviewsCount, hiddenSet]);

  const subFilterCounts = useMemo(() => {
    if (activeTab !== 'cinema' && activeTab !== 'animation') {
      return { favorite: 0, watchlist: 0, watched: 0 };
    }
    const group = filteredCards.filter((c) => c.tabGroup === activeTab);
    return {
      favorite: group.filter((c) => !c.listType || c.listType === 'favorite').length,
      watchlist: group.filter((c) => c.listType === 'watchlist').length,
      watched: group.filter((c) => c.listType === 'watched').length,
    };
  }, [activeTab, filteredCards]);

  const activeGroupCards = useMemo(() => {
    if (['overview', 'diary', 'lists', 'reviews'].includes(activeTab)) return [];
    const group = filteredCards.filter((c) => c.tabGroup === activeTab);
    if (activeTab === 'cinema' || activeTab === 'animation') {
      return group.filter((c) =>
        mediaSub === 'favorite' ? !c.listType || c.listType === 'favorite' : c.listType === mediaSub,
      );
    }
    return group;
  }, [filteredCards, activeTab, mediaSub]);

  return {
    hiddenSet,
    hiddenItemKeySet,
    pinnedKeys,
    visiblePublicCards,
    filteredCards,
    counts,
    publicCounts,
    subFilterCounts,
    activeGroupCards,
  };
}
