/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Standalone `/manga` Page:
 * - Liquid Glass catalog matching /books & /quran aesthetic
 * - Featured Hero Banner with Anime cross-link (/anime) & Direct Read CTA
 * - Curated horizontal shelves + Continue Reading + Bookmarks Drawer + Favorites Tab
 * - Pro Fullscreen Reader + Supabase User Library & Hugging Face Archive sync
 */

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  BookOpen,
  ExternalLink,
  Film,
  Flame,
  History,
  Pin,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  consumePendingDeepLink,
  setPendingDeepLink,
  subscribeDeepLink,
} from '../../context/profileDeepLinkBus';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { useUserLibrary, type UserLibraryItem } from '../account/useUserLibrary';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import {
  MANGA_GENRE_OPTIONS,
  fetchArchiveMangaAndComicsShelf,
  fetchMangaChapters,
  fetchMangaShelves,
  fetchMangaWorkById,
  resolveAnimeAdaptationForManga,
  searchMangaCatalog,
} from './services/mangaCatalogService';
import {
  removeMangaBookmarkById,
  removeMangaReadingProgress,
  syncMangaProgressFromHfArchive,
  updateMangaReaderSettings,
  useMangaProgressStore,
} from './services/mangaProgressAndArchiveService';
import { MangaCoverArtwork } from './components/MangaCoverArtwork';
import type {
  MangaAnimeAdaptation,
  MangaChapter,
  MangaShelf,
  MangaWork,
} from './types/manga.types';
import './manga.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

const MangaDetailModal = lazyWithRetry(
  () => import('./components/MangaDetailModal').then((m) => ({ default: m.MangaDetailModal })),
  'MangaDetailModal',
);
const MangaFullscreenReader = lazyWithRetry(
  () =>
    import('./components/MangaFullscreenReader').then((m) => ({
      default: m.MangaFullscreenReader,
    })),
  'MangaFullscreenReader',
);

export interface MangaPageProps {
  onClose?: () => void;
}

const LANGUAGE_PILLS: ReadonlyArray<{ id: 'all' | 'ar' | 'en' | 'fr'; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'ar', label: 'عربي' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
];

export const MangaPage: React.FC<MangaPageProps> = ({ onClose }) => {
  const { openAnime } = useAppActions();
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;

  const {
    getByCategory,
    has: hasLibraryItem,
    toggle: toggleLibraryItem,
    toggleFeaturedOnProfile,
  } = useUserLibrary();

  const favoriteMangaItems = getByCategory('manga');
  const {
    progressMap,
    continueReadingList,
    bookmarks,
    readChaptersByManga,
  } = useMangaProgressStore();

  const [shelves, setShelves] = useState<MangaShelf[]>([]);
  const [loadingShelves, setLoadingShelves] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'ar' | 'en' | 'fr'>('all');
  const [genreFilter, setGenreFilter] = useState<string>('all');
  const [searchResults, setSearchResults] = useState<MangaWork[]>([]);
  const [searching, setSearching] = useState(false);

  const [activeView, setActiveView] = useState<'catalog' | 'favorites'>('catalog');
  const [continueDrawerOpen, setContinueDrawerOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedWork, setSelectedWork] = useState<MangaWork | null>(null);
  const [heroAnimeAdaptation, setHeroAnimeAdaptation] =
    useState<MangaAnimeAdaptation | null>(null);

  const [readerState, setReaderState] = useState<{
    work: MangaWork;
    chapter: MangaChapter;
    chapters: MangaChapter[];
    initialPageIndex: number;
  } | null>(null);

  const deepLinkHydratedRef = useRef(false);

  // Sync progress snapshot from Hugging Face Archive once per session/user
  useEffect(() => {
    void syncMangaProgressFromHfArchive(user);
  }, [user]);

  // Debounce live search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 340);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Initial load of curated shelves (plus non-blocking Internet Archive backfill)
  useEffect(() => {
    let active = true;
    setLoadingShelves(true);
    fetchMangaShelves()
      .then((res) => {
        if (!active) return;
        setShelves(res);
        const archiveShelf = res.find((s) => s.id === 'internet-archive-manga');
        if (!archiveShelf || archiveShelf.items.length === 0) {
          void fetchArchiveMangaAndComicsShelf().then((archiveItems) => {
            if (!active || archiveItems.length === 0) return;
            setShelves((prev) =>
              prev.map((s) =>
                s.id === 'internet-archive-manga' ? { ...s, items: archiveItems } : s,
              ),
            );
          });
        }
      })
      .finally(() => {
        if (active) setLoadingShelves(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Build quick lookup map across shelves + search results
  const workLookupMap = useMemo(() => {
    const map = new Map<string, MangaWork>();
    for (const s of shelves) {
      for (const item of s.items) {
        map.set(item.mangadexId, item);
      }
    }
    for (const item of searchResults) {
      map.set(item.mangadexId, item);
    }
    return map;
  }, [shelves, searchResults]);

  // Execute search / filter mode when user searches or picks a language/genre filter
  const isFilterMode =
    Boolean(debouncedQuery) || languageFilter !== 'all' || genreFilter !== 'all';

  useEffect(() => {
    if (!isFilterMode) {
      setSearchResults([]);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    searchMangaCatalog(
      debouncedQuery,
      { language: languageFilter, genre: genreFilter },
      ctrl.signal,
    )
      .then((res) => {
        if (!ctrl.signal.aborted) {
          setSearchResults(res);
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) {
          setSearching(false);
        }
      });

    if (debouncedQuery.length >= 2) {
      trackVaultActivity({
        domain: 'music_books',
        tool: 'manga',
        action: 'search_manga',
        title: debouncedQuery,
        itemId: debouncedQuery.slice(0, 40),
        user,
      });
    }
    return () => ctrl.abort();
  }, [isFilterMode, debouncedQuery, languageFilter, genreFilter, user]);

  // Featured Hero Work: pick trending work with anime adaptation or rich artwork
  const heroWork = useMemo<MangaWork | null>(() => {
    const trending = shelves.find((s) => s.id === 'global-trending')?.items || [];
    const arPopular = shelves.find((s) => s.id === 'arabic-top')?.items || [];
    return (
      trending.find((w) => w.animeAdaptation?.anilistId && w.coverUrl) ||
      arPopular.find((w) => w.coverUrl) ||
      trending[0] ||
      arPopular[0] ||
      null
    );
  }, [shelves]);

  useEffect(() => {
    if (!heroWork) {
      setHeroAnimeAdaptation(null);
      return;
    }
    if (heroWork.animeAdaptation !== undefined) {
      setHeroAnimeAdaptation(heroWork.animeAdaptation);
      return;
    }
    const ctrl = new AbortController();
    resolveAnimeAdaptationForManga(heroWork, ctrl.signal).then((found) => {
      if (!ctrl.signal.aborted) {
        setHeroAnimeAdaptation(found);
      }
    });
    return () => ctrl.abort();
  }, [heroWork]);

  const openMangaDetailById = useCallback(
    async (rawId: string, fallbackTitle?: string, fallbackCover?: string) => {
      const cleanId = rawId.replace(/^mangadex:/, '').trim();
      if (!cleanId) return;
      const existing = workLookupMap.get(cleanId);
      if (existing) {
        setSelectedWork(existing);
        return;
      }
      const isArchiveId = cleanId.startsWith('archive:');
      const archiveIdentifier = isArchiveId ? cleanId.slice('archive:'.length).trim() : null;
      if (fallbackTitle || isArchiveId) {
        setSelectedWork({
          id: cleanId,
          mangadexId: cleanId,
          source: isArchiveId ? 'archive' : 'mangadex',
          archiveIdentifier,
          title: fallbackTitle || archiveIdentifier || cleanId,
          altTitles: [],
          coverUrl:
            fallbackCover ||
            (archiveIdentifier
              ? `https://archive.org/services/img/${encodeURIComponent(archiveIdentifier)}`
              : ''),
          description: isArchiveId
            ? 'نسخة مصورة كاملة من أرشيف المانجا والكوميكس الكلاسيكية على Internet Archive.'
            : 'جاري تحميل تفاصيل المانجا...',
          author: isArchiveId ? 'Internet Archive Classics' : 'NL Manga',
          status: isArchiveId ? 'completed' : 'ongoing',
          genres: isArchiveId ? ['Archive', 'Classic Comics & Manga'] : [],
          availableLanguages: isArchiveId ? ['en'] : ['ar', 'en'],
        });
      }
      const fetched = await fetchMangaWorkById(cleanId);
      if (fetched) {
        setSelectedWork(
          isArchiveId && fallbackTitle ? { ...fetched, title: fallbackTitle } : fetched,
        );
      }
    },
    [workLookupMap],
  );

  // Sync URL `/manga/:mangaId` & Profile Deep Links
  useEffect(() => {
    if (deepLinkHydratedRef.current) return;
    deepLinkHydratedRef.current = true;

    const pending = consumePendingDeepLink('manga');
    if (pending?.itemId) {
      void openMangaDetailById(pending.itemId, pending.title, pending.coverUrl);
      return;
    }
    const parsed = parseNlLocation();
    if (parsed.page === 'manga' && parsed.itemId) {
      void openMangaDetailById(parsed.itemId);
    }
  }, [openMangaDetailById]);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'manga') return;
      consumePendingDeepLink('manga');
      void openMangaDetailById(target.itemId, target.title, target.coverUrl);
    });
  }, [openMangaDetailById]);

  useEffect(() => {
    if (selectedWork) {
      syncCleanUrl({ page: 'manga', itemId: selectedWork.mangadexId });
    }
  }, [selectedWork]);

  const isArchiveReaderOpen = Boolean(
    selectedWork &&
      (selectedWork.source === 'archive' ||
        Boolean(selectedWork.archiveIdentifier) ||
        selectedWork.mangadexId.startsWith('archive:')),
  );

  const continueDrawerRef = useRef<HTMLDivElement | null>(null);
  const archiveReaderRef = useRef<HTMLDivElement | null>(null);

  const closeContinueDrawer = useCallback(() => {
    setContinueDrawerOpen(false);
  }, []);

  const closeArchiveReader = useCallback(() => {
    setSelectedWork(null);
    syncCleanUrl({ page: 'manga' });
  }, []);

  const closeMobileFilters = useCallback(() => {
    setMobileFiltersOpen(false);
  }, []);

  useDialogA11y({
    active: continueDrawerOpen,
    onClose: closeContinueDrawer,
    containerRef: continueDrawerRef,
    priority: 40,
    layerId: 'manga-continue-drawer',
  });

  useDialogA11y({
    active: isArchiveReaderOpen,
    onClose: closeArchiveReader,
    containerRef: archiveReaderRef,
    priority: 20,
    layerId: 'manga-archive-reader',
  });

  useBackToClose(mobileFiltersOpen, closeMobileFilters, {
    priority: 40,
    layerId: 'manga-mobile-filters',
  });

  useEffect(() => {
    if (!mobileFiltersOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        closeMobileFilters();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileFiltersOpen, closeMobileFilters]);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () =>
      Boolean(readerState || selectedWork || continueDrawerOpen || mobileFiltersOpen),
  });

  const handleToggleFavorite = useCallback(
    (work: MangaWork) => {
      void toggleLibraryItem({
        category: 'manga',
        item_id: work.mangadexId,
        title: work.arabicTitle || work.title,
        subtitle: work.author,
        cover_url: work.coverUrl,
        route_url: `/manga/${work.mangadexId}`,
        metadata: {
          rating: work.rating,
          year: work.year,
          genres: work.genres,
          status: work.status,
          anilistId: work.anilistId,
          malId: work.malId,
        },
      });
    },
    [toggleLibraryItem],
  );

  const handleTogglePinToProfile = useCallback(
    async (work: MangaWork) => {
      const existing = favoriteMangaItems.find(
        (i: UserLibraryItem) => i.item_id === work.mangadexId,
      );
      if (!existing) {
        const added = await toggleLibraryItem({
          category: 'manga',
          item_id: work.mangadexId,
          title: work.arabicTitle || work.title,
          subtitle: work.author,
          cover_url: work.coverUrl,
          route_url: `/manga/${work.mangadexId}`,
          is_featured_on_profile: true,
          metadata: {
            rating: work.rating,
            year: work.year,
            genres: work.genres,
            status: work.status,
          },
        });
        if (added) {
          await toggleFeaturedOnProfile('manga', work.mangadexId, true);
        }
        return;
      }
      await toggleFeaturedOnProfile(
        'manga',
        work.mangadexId,
        !existing.is_featured_on_profile,
      );
    },
    [favoriteMangaItems, toggleLibraryItem, toggleFeaturedOnProfile],
  );

  const launchReader = useCallback(
    (
      work: MangaWork,
      chapter: MangaChapter,
      chapters: MangaChapter[],
      initialPageIndex = 0,
    ) => {
      // Auto-select smart default mode on first open if appropriate
      if (work.originalLanguage === 'ko') {
        updateMangaReaderSettings({ mode: 'webtoon' });
      }
      trackVaultActivity({
        domain: 'music_books',
        tool: 'manga',
        action: 'read_manga',
        title: `${work.arabicTitle || work.title} - Ch.${chapter.chapter}`,
        itemId: work.mangadexId,
        meta: { chapterId: chapter.id, language: chapter.language },
        user,
      });
      setReaderState({ work, chapter, chapters, initialPageIndex });
    },
    [user],
  );

  const handleQuickStartWork = useCallback(
    async (work: MangaWork) => {
      const chapters = await fetchMangaChapters(work.mangadexId, 'all');
      if (chapters.length === 0) {
        setSelectedWork(work);
        return;
      }
      const saved = progressMap[work.mangadexId];
      const matchedSaved = saved
        ? chapters.find((c) => c.id === saved.chapterId)
        : undefined;
      const firstAr = chapters.find((c) => c.language === 'ar');
      const targetChap = matchedSaved || firstAr || chapters[0];
      launchReader(work, targetChap, chapters, matchedSaved ? saved.pageIndex : 0);
    },
    [progressMap, launchReader],
  );

  const handleOpenAnimeAdaptation = useCallback(
    (adaptation: MangaAnimeAdaptation) => {
      if (!adaptation.anilistId) return;
      const cinemaNumericId = String(10_000_000 + adaptation.anilistId);
      setSelectedWork(null);
      setPendingDeepLink({
        category: 'anime',
        itemId: cinemaNumericId,
        title: adaptation.title,
        coverUrl: adaptation.coverUrl,
        metadata: { anilistId: adaptation.anilistId, malId: adaptation.malId },
      });
      openAnime();
      syncCleanUrl({ page: 'anime', itemId: cinemaNumericId });
    },
    [openAnime],
  );

  const renderMangaCard = (work: MangaWork) => {
    const title = work.arabicTitle || work.title;
    const prog = progressMap[work.mangadexId];
    const pct =
      prog && prog.totalPages > 0
        ? Math.min(100, Math.round(((prog.pageIndex + 1) / prog.totalPages) * 100))
        : 0;
    const subParts = [
      work.rating ? `★ ${work.rating}` : '',
      work.latestChapter ? `ف ${work.latestChapter}` : '',
      work.availableLanguages.includes('ar') ? 'عربي' : 'EN',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <button
        key={work.mangadexId}
        type="button"
        onClick={() => setSelectedWork(work)}
        className="nl-manga-card group focus:outline-none"
      >
        <div className="nl-manga-card-cover-wrap">
          <MangaCoverArtwork src={work.coverUrl} alt={title} title={title} />
          {pct > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-900/75">
              <div
                className="h-full bg-sky-400"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
        <div className="p-2.5 space-y-1 text-right">
          <h3 className="text-xs sm:text-[13px] font-bold text-white line-clamp-2 leading-snug">
            {title}
          </h3>
          <p className="text-[11px] text-slate-300/80 truncate">{subParts}</p>
        </div>
      </button>
    );
  };

  const mangaRef = useRef({
    activeView,
    languageFilter,
    genreFilter,
    searchQuery,
    selectedWork,
    readerState,
    shelves,
    searchResults,
    continueDrawerOpen,
    openMangaDetailById,
    handleQuickStartWork,
    handleOpenAnimeAdaptation,
    heroAnimeAdaptation,
  });
  mangaRef.current = {
    activeView,
    languageFilter,
    genreFilter,
    searchQuery,
    selectedWork,
    readerState,
    shelves,
    searchResults,
    continueDrawerOpen,
    openMangaDetailById,
    handleQuickStartWork,
    handleOpenAnimeAdaptation,
    heroAnimeAdaptation,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('manga', () => {
      const s = mangaRef.current;
      return {
        view: s.activeView,
        language: s.languageFilter,
        genre: s.genreFilter,
        query: s.searchQuery,
        hasDetail: Boolean(s.selectedWork),
        selectedTitle: s.selectedWork?.arabicTitle || s.selectedWork?.title || null,
        isReading: Boolean(s.readerState),
        currentChapter: s.readerState?.chapter.chapter ?? null,
        resultsCount: s.searchResults.length,
        continueDrawerOpen: s.continueDrawerOpen,
      };
    });

    const unregisterHandler = registerPageCommandHandler('manga', (command, params = {}) => {
      const s = mangaRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Manga state read.',
            data: {
              view: s.activeView,
              language: s.languageFilter,
              genre: s.genreFilter,
              query: s.searchQuery,
              selectedTitle: s.selectedWork?.arabicTitle || s.selectedWork?.title || null,
              isReading: Boolean(s.readerState),
              currentChapter: s.readerState?.chapter.chapter ?? null,
            },
          };
        case 'set_view': {
          const view = params.view === 'favorites' ? 'favorites' : params.view === 'catalog' ? 'catalog' : null;
          if (!view) return { ok: false, message: 'view must be catalog or favorites.' };
          setActiveView(view);
          return { ok: true, message: `Switched manga view to ${view}.` };
        }
        case 'filter': {
          if (params.clear === true) {
            setLanguageFilter('all');
            setGenreFilter('all');
            setSearchQuery('');
            return { ok: true, message: 'Cleared manga filters.' };
          }
          if (
            params.language === 'all' ||
            params.language === 'ar' ||
            params.language === 'en' ||
            params.language === 'fr'
          ) {
            setLanguageFilter(params.language);
          }
          if (typeof params.genre === 'string') setGenreFilter(params.genre);
          if (typeof params.query === 'string') setSearchQuery(params.query);
          return { ok: true, message: 'Updated manga filters.' };
        }
        case 'open_manga': {
          const id = typeof params.mangaId === 'string' ? params.mangaId.trim() : '';
          const query = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
          if (id) {
            void s.openMangaDetailById(id);
            return { ok: true, message: `Opening manga ${id}.` };
          }
          if (query) {
            const pool = [
              ...s.searchResults,
              ...s.shelves.flatMap((sh) => sh.items),
            ];
            const found = pool.find(
              (w) =>
                w.title.toLowerCase().includes(query) ||
                (w.arabicTitle || '').toLowerCase().includes(query),
            );
            if (!found) {
              setSearchQuery(String(params.query || ''));
              return { ok: true, message: `Searching manga for "${params.query}".` };
            }
            if (params.quickStart === true) {
              void s.handleQuickStartWork(found);
            } else {
              setSelectedWork(found);
            }
            return { ok: true, message: `Opened manga: ${found.arabicTitle || found.title}.` };
          }
          return { ok: false, message: 'mangaId or query is required.' };
        }
        case 'chapter': {
          const action = String(params.action || '');
          const rs = s.readerState;
          if (!rs) return { ok: false, message: 'No manga chapter reader is currently open.' };
          const idx = rs.chapters.findIndex((c) => c.id === rs.chapter.id);
          if (action === 'next' && idx >= 0 && idx < rs.chapters.length - 1) {
            setReaderState({ ...rs, chapter: rs.chapters[idx + 1], initialPageIndex: 0 });
            return { ok: true, message: `Moved to chapter ${rs.chapters[idx + 1].chapter}.` };
          }
          if (action === 'prev' && idx > 0) {
            setReaderState({ ...rs, chapter: rs.chapters[idx - 1], initialPageIndex: 0 });
            return { ok: true, message: `Moved to chapter ${rs.chapters[idx - 1].chapter}.` };
          }
          return { ok: false, message: `Cannot execute chapter action: ${action}` };
        }
        case 'toggle_continue_drawer':
          setContinueDrawerOpen(typeof params.open === 'boolean' ? params.open : !s.continueDrawerOpen);
          return { ok: true, message: 'Toggled continue reading drawer.' };
        case 'open_anime_adaptation': {
          const ad = s.selectedWork?.animeAdaptation || s.heroAnimeAdaptation;
          if (!ad?.anilistId) return { ok: false, message: 'No anime adaptation available.' };
          s.handleOpenAnimeAdaptation(ad);
          return { ok: true, message: `Opening anime adaptation: ${ad.title}.` };
        }
        case 'close':
          if (s.readerState) setReaderState(null);
          else if (s.selectedWork) setSelectedWork(null);
          return { ok: true, message: 'Closed manga overlay.' };
        default:
          return { ok: false, message: `Unknown manga command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const pageNode = (
    <div
      className="fixed inset-0 z-[10050] w-full h-[100dvh] text-white overflow-hidden select-none bg-transparent"
      dir="rtl"
    >
      <LiquidGlassBooksBackdrop dimmerOpacity={0.56} />

      <div
        className="relative z-20 w-full h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:pb-24"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* Sticky Liquid Glass Top Bar */}
        <header className="sticky top-0 z-30 px-2.5 sm:px-8 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2 sm:pb-3 lg:py-3 bg-slate-950/80 sm:bg-slate-950/60 nl-manga-glass-window border-b border-white/14">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 md:flex-wrap md:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق المكتبة والمانجا"
                className="w-11 h-11 lg:w-10 lg:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/18 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X size={16} className="md:w-[18px] md:h-[18px]" />
              </button>
              <div>
                <h1 className="text-xs sm:text-base md:text-xl font-black tracking-tight whitespace-nowrap">
                  المكتبة والمانجا
                </h1>
                <p className="text-[11px] text-slate-300 hidden md:block">
                  مانجا، مانهوا، وويب-تون بالعربية والعالمية
                </p>
              </div>
            </div>

            {/* Live Search */}
            <div className="relative flex-1 min-w-0 md:min-w-[200px] md:max-w-md">
              <Search
                size={14}
                className="absolute right-2.5 md:right-3.5 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeView === 'favorites') setActiveView('catalog');
                }}
                placeholder="ابحث عن مانجا أو مؤلف..."
                className="w-full min-h-[44px] md:min-h-0 pr-8 md:pr-10 pl-10 md:pl-9 py-1.5 md:py-2 rounded-full bg-white/10 border border-white/20 text-base md:text-sm text-white placeholder:text-slate-300/75 focus:outline-none focus:border-sky-400/70"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-1 md:left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 md:w-6 md:h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Mobile-only Compact Filter Toggle Button */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="manga-mobile-filters-panel"
              aria-label="تصفية المكتبة"
              className={`md:hidden relative inline-flex items-center gap-1 px-3 py-1.5 min-h-[44px] rounded-full border text-[11px] font-bold shrink-0 cursor-pointer transition ${
                mobileFiltersOpen ||
                languageFilter !== 'all' ||
                genreFilter !== 'all' ||
                activeView === 'favorites'
                  ? 'bg-sky-500/25 border-sky-400/60 text-sky-100'
                  : 'bg-white/10 border-white/18 text-white'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>تصفية</span>
              {(languageFilter !== 'all' ||
                genreFilter !== 'all' ||
                activeView === 'favorites') && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-sky-300"
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Desktop Interactive Controls Cluster (unchanged on md+) */}
            <div className="hidden md:flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/8 border border-white/15">
                {LANGUAGE_PILLS.map((pill) => {
                  const active = languageFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        setLanguageFilter(pill.id);
                        setActiveView('catalog');
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'bg-sky-500 text-slate-950 shadow'
                          : 'text-slate-200 hover:text-white'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setContinueDrawerOpen(true)}
                className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/18 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <History size={14} className="text-sky-300" />
                <span>متابعة القراءة</span>
                {continueReadingList.length > 0 && (
                  <span className="text-sky-300">({continueReadingList.length})</span>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveView((v) => (v === 'favorites' ? 'catalog' : 'favorites'))
                }
                className={`px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  activeView === 'favorites'
                    ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                    : 'bg-white/10 hover:bg-white/18 border-white/18 text-white'
                }`}
              >
                <Star
                  size={14}
                  className={activeView === 'favorites' ? 'fill-amber-300 text-amber-300' : ''}
                />
                <span>المفضلة ({favoriteMangaItems.length})</span>
              </button>
            </div>
          </div>

          {/* Mobile-only Collapsible Filter Panel */}
          {mobileFiltersOpen && (
            <div
              id="manga-mobile-filters-panel"
              role="region"
              aria-label="تصفية المكتبة"
              className="md:hidden mt-2.5 pt-2.5 border-t border-white/12 space-y-2.5 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-white/8 border border-white/15">
                  {LANGUAGE_PILLS.map((pill) => {
                    const active = languageFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => {
                          setLanguageFilter(pill.id);
                          setActiveView('catalog');
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? 'bg-sky-500 text-slate-950 shadow'
                            : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setContinueDrawerOpen(true);
                    setMobileFiltersOpen(false);
                  }}
                  className="px-2.5 py-1.5 rounded-full bg-white/10 border border-white/18 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <History size={13} className="text-sky-300" />
                  <span>متابعة القراءة</span>
                  {continueReadingList.length > 0 && (
                    <span className="text-sky-300">({continueReadingList.length})</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveView((v) => (v === 'favorites' ? 'catalog' : 'favorites'));
                    setMobileFiltersOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition ${
                    activeView === 'favorites'
                      ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                      : 'bg-white/10 border-white/18 text-white'
                  }`}
                >
                  <Star
                    size={13}
                    className={activeView === 'favorites' ? 'fill-amber-300 text-amber-300' : ''}
                  />
                  <span>المفضلة ({favoriteMangaItems.length})</span>
                </button>
              </div>

              {activeView === 'catalog' && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {MANGA_GENRE_OPTIONS.map((g) => {
                    const active = genreFilter === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGenreFilter(g.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                          active
                            ? 'bg-white/22 border-white/45 text-white'
                            : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/12'
                        }`}
                      >
                        {g.labelAr}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Desktop Interactive Genre Strip (unchanged on md+) */}
          {activeView === 'catalog' && (
            <div className="hidden md:flex max-w-7xl mx-auto mt-2.5 items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {MANGA_GENRE_OPTIONS.map((g) => {
                const active = genreFilter === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGenreFilter(g.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                      active
                        ? 'bg-white/22 border-white/45 text-white'
                        : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    {g.labelAr}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        <main className="max-w-7xl mx-auto px-3 sm:px-8 pt-3.5 sm:pt-6 space-y-5 sm:space-y-8">
          {activeView === 'favorites' ? (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-black">قائمة المفضلة</h2>
                <button
                  type="button"
                  onClick={() => setActiveView('catalog')}
                  className="text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  العودة للتصفح
                </button>
              </div>
              {favoriteMangaItems.length === 0 ? (
                <div className="py-16 text-center rounded-3xl bg-white/[0.05] border border-white/12 text-slate-300 text-sm">
                  لم تقم بإضافة أي مانجا إلى المفضلة بعد. استكشف الرفوف واضغط على نجمة الإعجاب.
                </div>
              ) : (
                <div className="nl-manga-grid">
                  {favoriteMangaItems.map((fav) => (
                    <button
                      key={fav.item_id}
                      type="button"
                      onClick={() =>
                        void openMangaDetailById(
                          fav.item_id,
                          fav.title,
                          fav.cover_url || undefined,
                        )
                      }
                      className="nl-manga-card"
                    >
                      <div className="nl-manga-card-cover-wrap">
                        <MangaCoverArtwork
                          src={fav.cover_url || ''}
                          alt={fav.title}
                          title={fav.title}
                        />
                      </div>
                      <div className="p-2.5 space-y-1 text-right">
                        <h3 className="text-xs sm:text-[13px] font-bold text-white line-clamp-2">
                          {fav.title}
                        </h3>
                        <p className="text-[11px] text-slate-300/80 truncate">
                          {fav.subtitle || 'مفضلة محفوظة'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          ) : isFilterMode ? (
            <section className="space-y-4">
              <h2 className="text-lg sm:text-xl font-black">
                {debouncedQuery
                  ? `نتائج البحث عن "${debouncedQuery}"`
                  : 'تصفية مكتبة المانجا'}
              </h2>
              {searching ? (
                <div className="nl-manga-grid">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-[2/3] rounded-2xl bg-white/10 border border-white/15"
                    />
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-14 text-center rounded-3xl bg-white/[0.05] border border-white/12 text-slate-300 text-sm">
                  لم يتم العثور على نتائج مطابقة. جرّب البحث باسم آخر أو اختيار لغة مختلفة.
                </div>
              ) : (
                <div className="nl-manga-grid">{searchResults.map(renderMangaCard)}</div>
              )}
            </section>
          ) : (
            <>
              {/* Hero Showcase Banner */}
              {heroWork && (
                <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-white/20 bg-slate-950/65 nl-manga-glass-sm shadow-2xl p-3.5 sm:p-8">
                  <div className="flex flex-col md:flex-row items-center md:items-stretch gap-3.5 sm:gap-6">
                    <div className="w-28 sm:w-48 shrink-0 aspect-[2/3] rounded-xl sm:rounded-2xl overflow-hidden border border-white/25 shadow-2xl">
                      <MangaCoverArtwork
                        src={heroWork.coverUrl}
                        alt={heroWork.arabicTitle || heroWork.title}
                        title={heroWork.arabicTitle || heroWork.title}
                        priority
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3 sm:gap-4 text-center md:text-right">
                      <div className="space-y-1.5 sm:space-y-2.5">
                        <p className="text-[11px] sm:text-xs font-black tracking-wide text-amber-300 flex items-center justify-center md:justify-start gap-1.5">
                          <Flame size={14} />
                          <span>اختيار اليوم للمانجا</span>
                        </p>
                        <h2 className="text-lg sm:text-3xl font-black leading-tight">
                          {heroWork.arabicTitle || heroWork.title}
                        </h2>
                        <p className="text-[11px] sm:text-sm text-sky-200/90 font-semibold">
                          {[
                            heroWork.author,
                            heroWork.rating ? `★ ${heroWork.rating}` : '',
                            heroWork.year ? String(heroWork.year) : '',
                            heroWork.genres.slice(0, 3).join(' · '),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-2xl">
                          {heroWork.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleQuickStartWork(heroWork)}
                          className="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm flex items-center gap-2 shadow-lg shadow-sky-500/25 cursor-pointer"
                        >
                          <BookOpen size={17} />
                          <span>ابدأ القراءة الآن</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(heroWork)}
                          className={`px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer ${
                            hasLibraryItem('manga', heroWork.mangadexId)
                              ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                              : 'bg-white/10 hover:bg-white/18 border-white/20 text-white'
                          }`}
                        >
                          <Star
                            size={15}
                            className={
                              hasLibraryItem('manga', heroWork.mangadexId)
                                ? 'fill-amber-300 text-amber-300'
                                : ''
                            }
                          />
                          <span>
                            {hasLibraryItem('manga', heroWork.mangadexId)
                              ? 'في المفضلة'
                              : 'إضافة للمفضلة'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedWork(heroWork)}
                          className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/20 text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          قائمة الفصول
                        </button>

                        {heroAnimeAdaptation?.anilistId && (
                          <button
                            type="button"
                            onClick={() => handleOpenAnimeAdaptation(heroAnimeAdaptation)}
                            className="px-4 py-2.5 rounded-2xl bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-300/40 text-indigo-100 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Film size={15} />
                            <span>شاهد الأنمي المقابل</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Continue Reading Horizontal Shelf */}
              {continueReadingList.length > 0 && (
                <section className="nl-manga-shelf-section space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <h2 className="text-lg font-black">متابعة القراءة</h2>
                      <p className="text-xs text-slate-300">
                        استكمل رحلتك من نفس الصفحة والفصل عبر جميع أجهزتك
                      </p>
                    </div>
                  </div>
                  <div className="nl-manga-shelf-track">
                    {continueReadingList.map((prog) => {
                      const pct =
                        prog.totalPages > 0
                          ? Math.min(100, Math.round(((prog.pageIndex + 1) / prog.totalPages) * 100))
                          : 0;
                      return (
                        <div key={prog.mangaId} className="relative group shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void openMangaDetailById(prog.mangaId, prog.title, prog.coverUrl)
                            }
                            className="nl-manga-card"
                          >
                            <div className="nl-manga-card-cover-wrap">
                              <MangaCoverArtwork
                                src={prog.coverUrl}
                                alt={prog.title}
                                title={prog.title}
                              />
                              <div className="absolute bottom-0 inset-x-0 h-1.5 bg-slate-900/80">
                                <div
                                  className="h-full bg-sky-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                            <div className="p-2.5 space-y-1 text-right">
                              <h3 className="text-xs font-bold text-white line-clamp-2">
                                {prog.title}
                              </h3>
                              <p className="text-[11px] text-sky-300 font-semibold">
                                فصل {prog.chapterNumber} · {pct}%
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMangaReadingProgress(prog.mangaId, user)}
                            aria-label="إزالة من متابعة القراءة"
                            className="absolute top-2 left-2 w-7 h-7 rounded-full bg-slate-950/75 hover:bg-rose-600/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 transition cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Curated 4 Horizontal Glass Shelves */}
              {loadingShelves ? (
                <div className="space-y-6">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="space-y-3">
                      <div className="h-6 w-48 rounded-lg bg-white/10" />
                      <div className="flex gap-3.5 overflow-hidden">
                        {Array.from({ length: 6 }).map((__, cIdx) => (
                          <div
                            key={cIdx}
                            className="w-40 shrink-0 aspect-[2/3] rounded-2xl bg-white/10 border border-white/12"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                shelves.map((shelf) => (
                  <section key={shelf.id} className="nl-manga-shelf-section space-y-2.5">
                    <div className="px-1">
                      <h2 className="text-lg sm:text-xl font-black">{shelf.titleAr}</h2>
                      <p className="text-xs text-slate-300/85">{shelf.subtitleAr}</p>
                    </div>
                    <div className="nl-manga-shelf-track">
                      {shelf.items.map(renderMangaCard)}
                    </div>
                  </section>
                ))
              )}
            </>
          )}
        </main>
      </div>

      {/* Continue Reading & Bookmarks Quick Drawer */}
      {continueDrawerOpen && (
        <div
          ref={continueDrawerRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="سجل المتابعة والإشارات"
          className="fixed inset-0 z-[10085] bg-slate-950/65 nl-manga-glass-sm flex justify-end"
          onClick={closeContinueDrawer}
          dir="rtl"
        >
          <aside
            className="w-full max-w-md h-full bg-slate-950/92 nl-manga-glass-window border-r border-white/18 px-5 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 lg:p-5 flex flex-col gap-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <div className="flex items-center gap-2 font-black text-base">
                <History size={18} className="text-sky-300" />
                <span>سجل المتابعة والإشارات</span>
              </div>
              <button
                type="button"
                onClick={() => setContinueDrawerOpen(false)}
                aria-label="إغلاق سجل المتابعة"
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-black text-slate-300 uppercase">
                متابعة القراءة ({continueReadingList.length})
              </h3>
              {continueReadingList.length === 0 ? (
                <p className="text-xs text-slate-400">لا يوجد تقدم قراءة محفوظ بعد.</p>
              ) : (
                continueReadingList.map((p) => (
                  <div
                    key={p.mangaId}
                    className="p-3 rounded-2xl bg-white/6 border border-white/12 flex items-center gap-3"
                  >
                    <div className="w-12 h-16 rounded-xl overflow-hidden shrink-0">
                      <MangaCoverArtwork src={p.coverUrl} alt={p.title} title={p.title} />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setContinueDrawerOpen(false);
                        void openMangaDetailById(p.mangaId, p.title, p.coverUrl);
                      }}
                      className="flex-1 min-w-0 text-right cursor-pointer"
                    >
                      <p className="text-sm font-bold truncate">{p.title}</p>
                      <p className="text-xs text-sky-300">
                        الفصل {p.chapterNumber} · صفحة {p.pageIndex + 1} / {p.totalPages}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMangaReadingProgress(p.mangaId, user)}
                      aria-label="حذف"
                      className="w-8 h-8 rounded-full bg-white/8 hover:bg-rose-500/30 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 border-t border-white/12 pt-4">
              <h3 className="text-xs font-black text-slate-300 flex items-center gap-1.5">
                <Bookmark size={14} className="text-amber-300" />
                <span>الصفحات المثبتة ({bookmarks.length})</span>
              </h3>
              {bookmarks.length === 0 ? (
                <p className="text-xs text-slate-400">
                  يمكنك تثبيت أي صفحة داخل القارئ للوصول السريع إليها.
                </p>
              ) : (
                bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3 rounded-2xl bg-white/6 border border-white/12 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        setContinueDrawerOpen(false);
                        const w =
                          workLookupMap.get(bm.mangaId) ||
                          (await fetchMangaWorkById(bm.mangaId));
                        if (!w) return;
                        const chaps = await fetchMangaChapters(w.mangadexId, 'all');
                        const targetChap =
                          chaps.find((c) => c.id === bm.chapterId) || chaps[0];
                        if (targetChap) {
                          launchReader(w, targetChap, chaps, bm.pageIndex);
                        } else {
                          setSelectedWork(w);
                        }
                      }}
                      className="flex-1 min-w-0 text-right cursor-pointer"
                    >
                      <p className="text-sm font-bold truncate">{bm.title}</p>
                      <p className="text-xs text-amber-200">
                        فصل {bm.chapterNumber} · صفحة {bm.pageIndex + 1}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMangaBookmarkById(bm.id, user)}
                      aria-label="إزالة الإشارة"
                      className="w-8 h-8 rounded-full bg-white/8 hover:bg-rose-500/30 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Detail Modal or Internet Archive Embedded BookReader Modal */}
      {selectedWork &&
        (selectedWork.source === 'archive' ||
        Boolean(selectedWork.archiveIdentifier) ||
        selectedWork.mangadexId.startsWith('archive:') ? (
          (() => {
            const archiveId =
              selectedWork.archiveIdentifier ||
              selectedWork.mangadexId.replace(/^archive:/, '').trim();
            const isFav = hasLibraryItem('manga', selectedWork.mangadexId);
            const isPinned = Boolean(
              favoriteMangaItems.find((i) => i.item_id === selectedWork.mangadexId)
                ?.is_featured_on_profile,
            );
            const embedUrl = `https://archive.org/embed/${encodeURIComponent(archiveId)}?ui=full`;
            const detailsUrl = `https://archive.org/details/${encodeURIComponent(archiveId)}`;

            return (
              <div
                ref={archiveReaderRef}
                tabIndex={-1}
                className="fixed inset-0 z-[10095] bg-slate-950/90 nl-manga-glass-window flex flex-col"
                dir="rtl"
                role="dialog"
                aria-modal="true"
                aria-label={selectedWork.arabicTitle || selectedWork.title}
              >
                <header className="px-4 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-3 lg:py-3 bg-slate-950/85 border-b border-white/15 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={closeArchiveReader}
                      aria-label="إغلاق قارئ الأرشيف"
                      className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/18 flex items-center justify-center transition cursor-pointer shrink-0"
                    >
                      <X size={16} />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-black text-white truncate">
                        {selectedWork.arabicTitle || selectedWork.title}
                      </h2>
                      <p className="text-[11px] text-slate-300 truncate">
                        {selectedWork.author} · أرشيف المانجا والكوميكس الكلاسيكية (Internet Archive)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(selectedWork)}
                      className={`px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        isFav
                          ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                          : 'bg-white/10 hover:bg-white/18 border-white/20 text-white'
                      }`}
                    >
                      <Star
                        size={14}
                        className={isFav ? 'fill-amber-300 text-amber-300' : ''}
                      />
                      <span>{isFav ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleTogglePinToProfile(selectedWork)}
                      className={`px-3.5 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        isPinned
                          ? 'bg-sky-500/25 border-sky-300/60 text-sky-100'
                          : 'bg-white/10 hover:bg-white/18 border-white/20 text-white'
                      }`}
                    >
                      <Pin size={13} className={isPinned ? 'text-sky-300' : ''} />
                      <span>{isPinned ? 'مثبّت في البروفايل' : 'تثبيت في البروفايل'}</span>
                    </button>

                    <a
                      href={detailsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/20 text-xs font-bold text-white flex items-center gap-1.5"
                    >
                      <ExternalLink size={13} />
                      <span>فتح في الأرشيف</span>
                    </a>
                  </div>
                </header>

                <div className="flex-1 w-full h-full bg-black relative pb-[env(safe-area-inset-bottom,0px)]">
                  <iframe
                    src={embedUrl}
                    title={selectedWork.arabicTitle || selectedWork.title}
                    className="w-full h-full border-0"
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            );
          })()
        ) : (
          <Suspense fallback={null}>
            <MangaDetailModal
              work={selectedWork}
              progress={progressMap[selectedWork.mangadexId] || null}
              readChapterIds={readChaptersByManga[selectedWork.mangadexId] || []}
              isFavorited={hasLibraryItem('manga', selectedWork.mangadexId)}
              isPinnedToProfile={Boolean(
                favoriteMangaItems.find((i) => i.item_id === selectedWork.mangadexId)
                  ?.is_featured_on_profile,
              )}
              onClose={() => {
                setSelectedWork(null);
                syncCleanUrl({ page: 'manga' });
              }}
              onToggleFavorite={handleToggleFavorite}
              onTogglePinToProfile={(w) => void handleTogglePinToProfile(w)}
              onStartReading={(w, ch, list, idx = 0) => launchReader(w, ch, list, idx)}
              onOpenAnimeAdaptation={handleOpenAnimeAdaptation}
            />
          </Suspense>
        ))}

      {/* Fullscreen Reader */}
      {readerState && (
        <Suspense fallback={null}>
          <MangaFullscreenReader
            work={readerState.work}
            initialChapter={readerState.chapter}
            chapters={readerState.chapters}
            initialPageIndex={readerState.initialPageIndex}
            user={user}
            onClose={() => setReaderState(null)}
          />
        </Suspense>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(pageNode, document.body) : pageNode;
};

export default MangaPage;
