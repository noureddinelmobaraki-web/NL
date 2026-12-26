/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AnimePage — Unified Liquid Glass Cinema Experience
 * - Clean English UI (dir="ltr")
 * - 14 Orthogonal Virtualized Shelves powered by AniList GraphQL v2, Jikan v4 & Early Japanese Animation Archive
 * - Zero top-bar icon clutter or duplicate bottom catalog grid
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/components/cinema.css';
import { createPortal } from 'react-dom';
import {
  Award,
  Bookmark,
  Disc3,
  Film,
  Mic,
  Radio,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

import { CinemaHeroBanner } from '../../components/Movies/components/CinemaHeroBanner';
import { CinemaDetailModal } from '../../components/Movies/components/CinemaDetailModal';
import { CinemaLibraryPanel } from '../../components/Movies/components/CinemaLibraryPanel';
import { MovieRow, MoviePosterCard } from '../../components/Movies/MovieGridComponents';
import {
  MOVIE_ROW_SCROLL_STYLE,
  type CinemaItem,
} from '../../components/Movies/moviesDataClient';
import { ActorProfileModal } from '../../components/Movies/ActorProfileModal';
import {
  removeProgress,
  useContinueWatching,
} from '../cinema/progress/progressStore';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { useVirtualizedShelves } from '../../hooks/useVirtualizedShelves';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';

import { ANIME_TABS } from './constants/animeTabs';
import type { AnimeItem } from './types/anime.types';
import {
  useAnimeBrowseState,
  useAnimeCategoryFeed,
  useAnimeCinemaBridge,
} from './hooks';
import { createAnimeOrthogonalShelves } from './catalog/animeShelvesConfig';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  RecentSearchDropdown,
  recordSearchQuerySilently,
} from '../universalVault/components/RecentSearchDropdown';
import {
  BossaAcousticDivider,
  CopacabanaSunEmblem,
} from './components/bossa/BossaNovaMotifs';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';
import './styles/bossaNovaAnime.css';

const BOSSA_WOOD_TRIM_URL =
  'https://images.pexels.com/photos/218535/pexels-photo-218535.jpeg?auto=compress&cs=tinysrgb&w=640';
const BOSSA_LINEN_WEAVE_URL =
  'https://images.pexels.com/photos/5908241/pexels-photo-5908241.jpeg?cs=tinysrgb&dpr=1&w=500';
const BOSSA_VINYL_STACK_URL =
  'https://images.pexels.com/photos/38744166/pexels-photo-38744166.jpeg?auto=compress&cs=tinysrgb&w=640';

function renderBossaTabIcon(tabId: (typeof ANIME_TABS)[number]['id']): React.ReactNode {
  switch (tabId) {
    case 'trending':
      return <Sparkles size={14} strokeWidth={1.5} aria-hidden="true" />;
    case 'seasonal':
      return <Radio size={14} strokeWidth={1.5} aria-hidden="true" />;
    case 'top_rated':
      return <Award size={14} strokeWidth={1.5} aria-hidden="true" />;
    case 'arabic_dub':
      return <Mic size={14} strokeWidth={1.5} aria-hidden="true" />;
    case 'movies':
    default:
      return <Film size={14} strokeWidth={1.5} aria-hidden="true" />;
  }
}

export interface AnimePageProps {
  onClose?: () => void;
}

export const AnimePage: React.FC<AnimePageProps> = ({ onClose }) => {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.editorialSerif.id, GOOGLE_FONT_PRESETS.editorialSerif.href);
  }, []);

  const {
    activeTab,
    setActiveTab,
    audioMode,
    setAudioMode,
    searchQuery,
    setSearchQuery,
    debouncedQuery,
  } = useAnimeBrowseState();

  const auth = useAuthSessionOptional();
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchRefreshKey, setSearchRefreshKey] = useState(0);
  const lastRecordedSearchRef = useRef('');

  const animeRef = useRef({
    activeTab,
    audioMode,
    searchQuery,
    setActiveTab,
    setAudioMode,
    setSearchQuery,
  });
  animeRef.current = {
    activeTab,
    audioMode,
    searchQuery,
    setActiveTab,
    setAudioMode,
    setSearchQuery,
  };

  useEffect(() => {
    const readAnimeState = () => ({
      activeTab: animeRef.current.activeTab,
      audioMode: animeRef.current.audioMode,
      searchQuery: animeRef.current.searchQuery,
    });
    const unregHandler = registerPageCommandHandler('anime', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const a = animeRef.current;
      if (cmd === 'read_state') return { ok: true, message: 'Read Anime state.', data: readAnimeState() };
      if (cmd === 'set_tab') {
        const tab = String(params.tab || params.query || '').toLowerCase();
        if (ANIME_TABS.some((t) => t.id === tab)) {
          a.setActiveTab(tab as typeof a.activeTab);
          return { ok: true, message: `Switched Anime tab to ${tab}.`, data: { tab } };
        }
        return { ok: false, message: `Unknown Anime tab "${tab}".` };
      }
      if (cmd === 'set_audio_mode') {
        const mode = String(params.mode || params.query || '').toLowerCase();
        if (mode === 'sub' || mode === 'dub') {
          a.setAudioMode(mode);
          return { ok: true, message: `Switched Anime audio mode to ${mode}.`, data: { mode } };
        }
      }
      if (cmd === 'search') {
        const q = params.clear === true ? '' : String(params.query ?? params.text ?? '').trim();
        a.setSearchQuery(q);
        return { ok: true, message: q ? `Searching Anime for "${q}".` : 'Cleared Anime search.', data: { query: q } };
      }
      return { ok: false, message: `Unsupported anime command "${cmd}".` };
    });
    const unregReader = registerPageStateReader('anime', readAnimeState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  useEffect(() => {
    const clean = debouncedQuery.trim();
    if (clean.length < 2 || clean === lastRecordedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      lastRecordedSearchRef.current = clean;
      recordSearchQuerySilently({ user: auth?.user, tool: 'cinema', query: clean });
      setSearchRefreshKey((k) => k + 1);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [debouncedQuery, auth?.user]);

  const extraAnimeMapRef = useRef<Map<number, AnimeItem>>(new Map());
  const registerAnimeItem = useCallback((numId: number, item: AnimeItem) => {
    extraAnimeMapRef.current.set(numId, item);
  }, []);

  const shelfDefs = useMemo(
    () => createAnimeOrthogonalShelves(registerAnimeItem),
    [registerAnimeItem],
  );

  const {
    visibleShelves,
    hasMoreShelves,
    sentinelRef,
    fetchNextShelfPage,
  } = useVirtualizedShelves<CinemaItem>({
    shelves: shelfDefs,
    getItemKey: (it) =>
      String(it.anilistId || it.malId || it.archiveIds?.[0] || it.id),
    initialShelfCount: 4,
    batchShelfCount: 3,
  });

  const extraCinemaItems = useMemo(
    () => visibleShelves.flatMap((s) => s.items),
    [visibleShelves],
  );

  const { animeList, loading } = useAnimeCategoryFeed(activeTab, debouncedQuery);
  const { controller, cinemaItems, activeHeroItem } = useAnimeCinemaBridge(
    animeList,
    audioMode,
    setAudioMode,
    extraAnimeMapRef,
    extraCinemaItems,
  );

  const [showWatchlist, setShowWatchlist] = useState(false);
  const [woodTexFailed, setWoodTexFailed] = useState(false);
  const [linenTexFailed, setLinenTexFailed] = useState(false);
  const [vinylTexFailed, setVinylTexFailed] = useState(false);
  const continueWatchingAnime = useContinueWatching('anime');
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const watchlistRecords = useMemo(
    () => controller.movieItems.filter((i) => i.status === 'watchlist'),
    [controller.movieItems],
  );
  const favoriteRecords = useMemo(
    () => controller.movieItems.filter((i) => i.status === 'favorite'),
    [controller.movieItems],
  );
  const watchedRecords = useMemo(
    () => controller.movieItems.filter((i) => i.status === 'watched'),
    [controller.movieItems],
  );
  const totalSavedCount = useMemo(() => {
    const unique = new Set<string>();
    for (const item of controller.movieItems) {
      if (
        item.status === 'watchlist' ||
        item.status === 'favorite' ||
        item.status === 'watched'
      ) {
        unique.add(`${item.tmdb_id}:${item.media_type}`);
      }
    }
    return unique.size;
  }, [controller.movieItems]);

  const handleToggleAnimeWatchlist = useCallback(
    (item: CinemaItem) => {
      void controller.toggle(
        item.id,
        item.mediaType,
        'watchlist',
        item.title,
        item.posterPath,
      );
    },
    [controller],
  );

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () =>
      controller.selectedItemId !== null ||
      controller.selectedActor !== null ||
      showWatchlist,
  });

  const showShelvesView = !debouncedQuery && !showWatchlist && activeTab === 'trending';

  const content = (
    <div
      data-nl-skin="bossa-nova-lounge"
      className="nl-cinema-root fixed inset-0 z-[10050] w-full h-[100dvh] text-[#FFF8E7] select-none overflow-hidden pointer-events-auto"
      dir="ltr"
    >
      <PageSkinBackdrop pageId="anime" variant="bossa-nova-lounge" />

      <div
        className={`nl-cinema-scroll absolute inset-x-0 top-0 z-20 w-full overflow-y-auto overflow-x-hidden overscroll-contain pb-24 pointer-events-auto ${
          controller.selectedItemId === null
            ? 'bottom-0 h-full max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] max-md:h-auto max-md:pb-6'
            : 'bottom-0 h-full max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]'
        }`}
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >
        {/* Top Bossa Nova Lounge Bar */}
        <header className="bn-lounge-header relative overflow-hidden px-4 sm:px-8 py-3 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] flex flex-wrap items-center justify-between gap-3">
          {!woodTexFailed ? (
            <img
              src={BOSSA_WOOD_TRIM_URL}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setWoodTexFailed(true)}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.07]"
            />
          ) : null}

          <div className="relative z-10 hidden md:flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 w-full sm:w-auto">
            <span className="inline-flex items-center gap-2 pr-2 mr-1 border-r border-[#D4A574]/25">
              <CopacabanaSunEmblem size={24} />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D4A574]">
                Lounge
              </span>
            </span>

            {ANIME_TABS.map((tab) => {
              const active = !showWatchlist && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  onClick={() => {
                    setShowWatchlist(false);
                    setActiveTab(tab.id);
                  }}
                  className="bn-nav-tab max-lg:!min-h-[44px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {renderBossaTabIcon(tab.id)}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative z-10 flex items-center gap-2.5 flex-1 sm:flex-initial justify-end w-full sm:w-auto">
            {/* Vinyl LP Side A / Side B Audio Switcher */}
            <div
              className="bn-vinyl-toggle inline-flex items-center shrink-0"
              role="group"
              aria-label="Audio track mode"
            >
              <button
                type="button"
                data-compact-touch="true"
                data-side="sub"
                data-active={audioMode === 'sub' ? 'true' : 'false'}
                onClick={() => setAudioMode('sub')}
                className="bn-vinyl-btn max-lg:!min-h-[44px] max-lg:!min-w-[44px] justify-center cursor-pointer inline-flex items-center gap-1.5"
              >
                <Disc3 size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>SUB</span>
              </button>
              <button
                type="button"
                data-compact-touch="true"
                data-side="dub"
                data-active={audioMode === 'dub' ? 'true' : 'false'}
                onClick={() => setAudioMode('dub')}
                className="bn-vinyl-btn max-lg:!min-h-[44px] max-lg:!min-w-[44px] justify-center cursor-pointer inline-flex items-center"
              >
                <span>DUB</span>
              </button>
            </div>

            <div className="relative flex-1 min-w-0 sm:flex-initial sm:w-64">
              <Search
                size={14}
                strokeWidth={1.5}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#D4A574] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const clean = searchQuery.trim();
                    if (clean.length >= 2 && clean !== lastRecordedSearchRef.current) {
                      lastRecordedSearchRef.current = clean;
                      recordSearchQuerySilently({ user: auth?.user, tool: 'cinema', query: clean });
                      setSearchRefreshKey((k) => k + 1);
                    }
                    setSearchFocused(false);
                  }
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-nl-input="anime-search"
                placeholder="Search anime (One Piece, Attack on Titan)..."
                className="bn-search-input w-full pl-9 pr-8 py-2"
              />
              {searchQuery && (
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#C8D6E5] hover:text-[#FFF8E7] cursor-pointer"
                >
                  <X size={13} strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
              <RecentSearchDropdown
                open={searchFocused}
                tool="cinema"
                currentQuery={searchQuery}
                refreshKey={searchRefreshKey}
                onSelectQuery={(val) => {
                  setSearchQuery(val);
                  setSearchFocused(false);
                }}
              />
            </div>

            {controller.user && (
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => setShowWatchlist((v) => !v)}
                aria-pressed={showWatchlist}
                aria-label="My Anime Library"
                title="My Library"
                className="bn-library-btn max-lg:!min-h-[44px] max-lg:!min-w-[44px] relative px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                <Bookmark
                  size={14}
                  strokeWidth={1.5}
                  fill={showWatchlist ? 'currentColor' : 'none'}
                  className="text-[#D4A574]"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">My Library</span>
                {totalSavedCount > 0 && (
                  <span className="bn-coral-chip min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalSavedCount}
                  </span>
                )}
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="bn-library-btn max-lg:!min-h-[44px] max-lg:!min-w-[44px] p-2.5 cursor-pointer shrink-0 inline-flex items-center justify-center"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {activeHeroItem && !debouncedQuery && !showWatchlist && (
          <div className="bn-hero-stage">
            <CinemaHeroBanner
              activeHeroItem={activeHeroItem}
              isMobile={controller.isMobile}
              heroIndex={controller.heroTrailer.heroIndex}
              setHeroIndex={controller.heroTrailer.setHeroIndex}
              currentLang="en"
              localizedHeroTitle={activeHeroItem.title}
              heroServersOpen={controller.heroTrailer.heroServersOpen}
              setHeroServersOpen={controller.heroTrailer.setHeroServersOpen}
              slideshowSlides={controller.slideshowSlides}
              setSelectedItemId={controller.setSelectedItemId}
              handleQuickWatch={controller.handleQuickWatch}
              t={controller.t}
            />
          </div>
        )}

        <div className="relative z-20 px-4 sm:px-10 pt-6 space-y-6">
          {!debouncedQuery && !showWatchlist && continueWatchingAnime.length > 0 && (
            <div className="relative z-20 flex flex-col gap-2 py-2.5">
              <div className="flex items-center gap-3 px-2">
                <CopacabanaSunEmblem size={22} />
                <h2 className="bn-section-title">
                  Continue Watching
                </h2>
                <BossaAcousticDivider className="hidden sm:block" />
              </div>
              <div
                className="nl-cinema-row flex gap-4 overflow-x-auto select-none px-3 scroll-smooth scrollbar-none snap-x snap-mandatory"
                style={MOVIE_ROW_SCROLL_STYLE}
              >
                {continueWatchingAnime.map((entry) => {
                  const cwItem: CinemaItem =
                    cinemaItems.find((it) => it.id === entry.id) || {
                      id: entry.id,
                      hub: 'anime',
                      mediaType: entry.mediaType,
                      title: entry.title,
                      overview: '',
                      posterPath: entry.posterPath || '',
                      backdropPath: entry.backdropPath || '',
                      year: '',
                      rating: 0,
                      genreIds: [16],
                      genreNames: ['Anime'],
                      trailerKey: '',
                      cast: [],
                      similar: [],
                    };
                  const ratio =
                    entry.duration > 0 ? entry.time / entry.duration : 0;
                  const epBadge =
                    entry.mediaType === 'tv' && entry.season && entry.episode
                      ? `S${entry.season}:E${entry.episode}`
                      : undefined;
                  return (
                    <div key={entry.key} className="flex-shrink-0 snap-start">
                      <MoviePosterCard
                        item={cwItem}
                        isTouch={controller.isTouch}
                        activeHoverId={controller.activeHoverId}
                        setActiveHoverId={controller.setActiveHoverId}
                        hoverTimer={hoverTimerRef}
                        setSelectedItemId={controller.setSelectedItemId}
                        onQuickWatch={controller.handleQuickWatch}
                        t={controller.t}
                        progressRatio={ratio}
                        episodeBadge={epBadge}
                        onRemoveProgress={() =>
                          removeProgress(entry.mediaType, entry.id, 'anime')
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {showWatchlist && !debouncedQuery ? (
            <div className="bn-library-shell relative overflow-hidden">
              {!linenTexFailed ? (
                <img
                  src={BOSSA_LINEN_WEAVE_URL}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setLinenTexFailed(true)}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.05]"
                />
              ) : null}
              {totalSavedCount === 0 && !vinylTexFailed ? (
                <img
                  src={BOSSA_VINYL_STACK_URL}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setVinylTexFailed(true)}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 bottom-4 w-56 h-56 rounded-2xl object-cover opacity-[0.14]"
                />
              ) : null}
              <div className="relative z-10">
                <CinemaLibraryPanel
                  hub="anime"
                  currentLang="en"
                  watchlistItems={watchlistRecords}
                  favoriteItems={favoriteRecords}
                  watchedItems={watchedRecords}
                  onOpenItem={(rec) => {
                    setShowWatchlist(false);
                    controller.setSelectedItemId(rec.tmdb_id, rec.media_type);
                  }}
                  onRemoveItem={(rec, status) => {
                    void controller.toggle(
                      rec.tmdb_id,
                      rec.media_type,
                      status,
                      rec.title,
                      rec.poster_path,
                    );
                  }}
                  onBack={() => setShowWatchlist(false)}
                  containerClassName="pt-2 pb-10"
                />
              </div>
            </div>
          ) : showShelvesView ? (
            <>
              {visibleShelves.map((shelf, idx) => (
                <div key={shelf.id} className="bn-shelf-block space-y-1.5">
                  {idx > 0 && (
                    <div className="px-2 pt-1 flex items-center gap-3">
                      <BossaAcousticDivider />
                    </div>
                  )}
                  <MovieRow
                    title={shelf.title}
                    items={shelf.items}
                    onReachEnd={() => void fetchNextShelfPage(shelf.id)}
                    setSelectedItemId={controller.setSelectedItemId}
                    onQuickWatch={controller.handleQuickWatch}
                    isTouch={controller.isTouch}
                    activeHoverId={controller.activeHoverId}
                    setActiveHoverId={controller.setActiveHoverId}
                    hoverTimer={hoverTimerRef}
                    t={controller.t}
                    isFavoriteFn={(id: number, mediaType: 'movie' | 'tv') =>
                      controller.has(id, mediaType, 'favorite')
                    }
                    isWatchlistedFn={
                      controller.user
                        ? (id: number, mediaType: 'movie' | 'tv') =>
                            controller.has(id, mediaType, 'watchlist')
                        : undefined
                    }
                    onToggleWatchlist={
                      controller.user ? handleToggleAnimeWatchlist : undefined
                    }
                  />
                </div>
              ))}
              {hasMoreShelves && (
                <div
                  ref={sentinelRef}
                  className="w-full h-16 flex items-center justify-center gap-2 text-xs font-mono text-[#D4A574]/85"
                >
                  <CopacabanaSunEmblem size={18} />
                  <span>Loading more anime shelves...</span>
                </div>
              )}
            </>
          ) : (
            <section className="pt-2">
              <div className="flex items-center gap-3 mb-4 px-2">
                <CopacabanaSunEmblem size={24} />
                <h2 className="bn-section-title">
                  {debouncedQuery
                    ? `Search Results for "${debouncedQuery}"`
                    : ANIME_TABS.find((t) => t.id === activeTab)?.label || 'Anime Catalog'}
                </h2>
                <BossaAcousticDivider className="hidden sm:block" />
              </div>
              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] rounded-2xl bg-[#223246]/80 border border-[#D4A574]/20 animate-pulse"
                    />
                  ))}
                </div>
              ) : cinemaItems.length === 0 ? (
                <div
                  role="status"
                  className="mx-2 my-6 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#D4A574]/25 bg-[#1B2838]/75 px-6 py-12 text-center"
                >
                  <p className="text-base font-bold text-[#FFF8E7]">
                    {debouncedQuery
                      ? `No results found for "${debouncedQuery}"`
                      : 'No anime titles available right now.'}
                  </p>
                  <p className="text-sm text-[#D4A574]/90" dir="rtl">
                    {debouncedQuery
                      ? `لا توجد نتائج للبحث عن "${debouncedQuery}"`
                      : 'لا تتوفر عناوين أنمي حالياً.'}
                  </p>
                  <p className="text-xs text-[#C8D6E5]/80">
                    Check your connection or try another category.
                  </p>
                  {debouncedQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-1 min-h-[44px] rounded-full border border-[#D4A574]/40 bg-[#D4A574]/15 px-5 py-2 text-xs font-bold text-[#FFF8E7] hover:bg-[#D4A574]/25 cursor-pointer transition-colors"
                    >
                      Clear Search / مسح البحث
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="bn-catalog-grid flex flex-wrap gap-4 px-2">
                  {cinemaItems.map((item) => (
                    <MoviePosterCard
                      key={item.id}
                      item={item}
                      setSelectedItemId={controller.setSelectedItemId}
                      onQuickWatch={controller.handleQuickWatch}
                      isTouch={controller.isTouch}
                      activeHoverId={controller.activeHoverId}
                      setActiveHoverId={controller.setActiveHoverId}
                      hoverTimer={hoverTimerRef}
                      t={controller.t}
                      isFavorite={controller.has(item.id, item.mediaType, 'favorite')}
                      isWatchlisted={
                        controller.user
                          ? controller.has(item.id, item.mediaType, 'watchlist')
                          : undefined
                      }
                      onToggleWatchlist={
                        controller.user ? handleToggleAnimeWatchlist : undefined
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Mobile-Only Bossa Nova Lounge Floating Bottom Tab Bar */}
      {controller.selectedItemId === null && (
        <nav
          aria-label="Anime categories"
          data-mobile-bottom-bar="true"
          className="bn-mobile-bottom-bar md:hidden fixed bottom-3 inset-x-3 z-40 rounded-full px-1.5 py-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar"
          style={{
            bottom: 'max(12px, env(safe-area-inset-bottom, 12px))',
          }}
        >
          {ANIME_TABS.map((tab) => {
            const active = !showWatchlist && activeTab === tab.id;
            const shortLabel =
              tab.id === 'trending'
                ? 'Trending'
                : tab.id === 'seasonal'
                  ? 'Seasonal'
                  : tab.id === 'top_rated'
                    ? 'Top Rated'
                    : tab.id === 'arabic_dub'
                      ? 'Dubs'
                      : 'Movies';
            return (
              <button
                key={`mobile-tab-${tab.id}`}
                type="button"
                data-compact-touch="true"
                data-active={active ? 'true' : 'false'}
                aria-pressed={active}
                onClick={() => {
                  setShowWatchlist(false);
                  setActiveTab(tab.id);
                  if (searchQuery) setSearchQuery('');
                }}
                className="bn-mobile-tab !min-h-[44px] flex-1 min-w-fit px-3 py-2 rounded-full border border-transparent whitespace-nowrap shrink-0 transition-all cursor-pointer"
              >
                {shortLabel}
              </button>
            );
          })}
        </nav>
      )}

      <CinemaDetailModal
        selectedItemId={controller.selectedItemId}
        setSelectedItemId={controller.setSelectedItemId}
        isWatchingInGallery={controller.isWatchingInGallery}
        setIsWatchingInGallery={controller.setIsWatchingInGallery}
        isLoadingDetails={controller.isLoadingDetails}
        detailedItem={controller.detailedItem}
        detailDialogRef={controller.detailDialogRef}
        detailWatchTarget={controller.detailWatchTarget}
        detailServersOpen={controller.detailServersOpen}
        setDetailServersOpen={controller.setDetailServersOpen}
        startGalleryWatchSession={controller.startGalleryWatchSession}
        activeImdbId={controller.activeImdbId}
        showHeroTrailer={controller.heroTrailer.showHeroTrailer}
        setShowHeroTrailer={controller.heroTrailer.setShowHeroTrailer}
        setTrailerFallbackToYoutube={controller.heroTrailer.setTrailerFallbackToYoutube}
        persistCurrentProgress={controller.persistCurrentProgress}
        currentLang="en"
        t={controller.t}
        user={controller.user}
        has={controller.has}
        toggle={controller.toggle}
        handleSelectActor={controller.setSelectedActor}
        playerStageProps={controller.playerStageProps}
      />

      <ActorProfileModal
        selectedActor={controller.selectedActor}
        isWatchingInGallery={controller.isWatchingInGallery}
        tmdbKey={controller.tmdbKey}
        currentLang="en"
        onClose={() => controller.setSelectedActor(null)}
        onSelectWork={(id, mediaType) => controller.setSelectedItemId(id, mediaType)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default AnimePage;
