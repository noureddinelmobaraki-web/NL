import { useMemo } from 'react';
import type { ProfileDeepLinkCategory } from '../../../context/profileDeepLinkBus';
import type { PinnedFavoriteEntry } from '../useProfileShowcase';
import type { LibraryCategory } from '../useUserLibrary';

export interface ShowcaseCardModel {
  key: string;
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
  useCuratedOnly: boolean;
  isOwner: boolean;
  isAdminViewer: boolean;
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
  useCuratedOnly,
  isOwner,
  isAdminViewer,
  activeTab,
  mediaSub,
  diaryCount,
  visibleListsCount,
  reviewsCount,
}: FilterOptions) {
  const hiddenSet = useMemo(() => new Set(hiddenCategories), [hiddenCategories]);

  const pinnedKeys = useMemo(
    () => new Set(pinned.map((p) => `${p.category}::${p.item_id}`)),
    [pinned],
  );

  const filteredCards = useMemo(() => {
    if (isOwner || isAdminViewer) return items;
    return items.filter((card) => {
      if (hiddenSet.has(card.tabGroup)) return false;
      if (useCuratedOnly) {
        return Boolean(card.isFeatured || pinnedKeys.has(`${card.category}::${card.itemId}`));
      }
      return true;
    });
  }, [items, isOwner, isAdminViewer, hiddenSet, useCuratedOnly, pinnedKeys]);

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
      audio: 0,
      arcade: 0,
      reviews: !isOwner && !isAdminViewer && hiddenSet.has('reviews') ? 0 : reviewsCount,
    };
    for (const c of filteredCards) {
      map[c.tabGroup] = (map[c.tabGroup] || 0) + 1;
    }
    return map;
  }, [filteredCards, diaryCount, visibleListsCount, reviewsCount, isOwner, isAdminViewer, hiddenSet]);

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

  return { hiddenSet, pinnedKeys, filteredCards, counts, subFilterCounts, activeGroupCards };
}
