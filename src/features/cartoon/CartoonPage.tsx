/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * CartoonPage — Spacetoon, Space Power, MBC 3, Jeem/Baraem, CN/Nick & Classic Arabic Cartoon Universe
 * - Clean Arabic RTL Header (Only Search Input & Close Button)
 * - 8 Lazy-Loaded Virtualized Shelves across 6 modular catalog chunks
 * - Direct MP4 & .Torrent download support per episode
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/components/cinema.css';
import { createPortal } from 'react-dom';
import { Bookmark, Search, X } from 'lucide-react';

import { CinemaHeroBanner } from '../../components/Movies/components/CinemaHeroBanner';
import { CinemaDetailModal } from '../../components/Movies/components/CinemaDetailModal';
import { CinemaLibraryPanel } from '../../components/Movies/components/CinemaLibraryPanel';
import { MovieRow, MoviePosterCard } from '../../components/Movies/MovieGridComponents';
import { ActorProfileModal } from '../../components/Movies/ActorProfileModal';
import type { CinemaItem } from '../../components/Movies/moviesDataClient';
import { useContinueWatching } from '../cinema/progress/progressStore';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { useVirtualizedShelves } from '../../hooks/useVirtualizedShelves';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';

import type { CartoonSeriesItem } from './types/cartoon.types';
import {
  useCartoonCatalogView,
  useCartoonCinemaBridge,
} from './hooks';
import { createCartoonLazyShelves } from './services/cartoonCatalogLoader';
import { searchOpenArchiveCartoons } from './services/archiveOrgStreamResolver';
import {
  adaptCartoonToCinemaItem,
  getCartoonNumericId,
} from './adapters/cartoonToCinemaAdapter';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  RecentSearchDropdown,
  recordSearchQuerySilently,
} from '../universalVault/components/RecentSearchDropdown';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';

export interface CartoonPageProps {
  onClose?: () => void;
}

type CartoonBrandId =
  | 'spacetoon'
  | 'spacepower'
  | 'mbc3'
  | 'jeem'
  | 'cn'
  | 'nick';

const CARTOON_BRAND_TILES: ReadonlyArray<{
  id: CartoonBrandId;
  labelAr: string;
  sublabel: string;
  accent: string;
  shelfIds: string[];
}> = [
  {
    id: 'spacetoon',
    labelAr: 'سبيستون',
    sublabel: 'SPACETOON',
    accent: 'from-amber-400/25 via-sky-500/20 to-indigo-600/25 border-amber-300/35',
    shelfIds: ['cartoon-spacetoon-action-adventure', 'cartoon-spacetoon-sports-zomoroda'],
  },
  {
    id: 'spacepower',
    labelAr: 'سبيس باور',
    sublabel: 'SPACE POWER',
    accent: 'from-violet-500/25 via-fuchsia-500/20 to-slate-900/35 border-violet-300/35',
    shelfIds: ['cartoon-space-power'],
  },
  {
    id: 'mbc3',
    labelAr: 'إم بي سي 3',
    sublabel: 'MBC 3',
    accent: 'from-emerald-400/25 via-cyan-500/20 to-slate-900/35 border-emerald-300/35',
    shelfIds: ['cartoon-mbc3-action'],
  },
  {
    id: 'jeem',
    labelAr: 'تلفزيون جيم',
    sublabel: 'JEEM · براعم',
    accent: 'from-rose-400/25 via-amber-400/20 to-slate-900/35 border-rose-300/35',
    shelfIds: ['cartoon-jeem-baraem-semsem'],
  },
  {
    id: 'cn',
    labelAr: 'كرتون نتورك',
    sublabel: 'CN ARABIC',
    accent: 'from-sky-400/25 via-cyan-400/20 to-slate-900/35 border-sky-300/35',
    shelfIds: ['cartoon-nick-cn-arabic'],
  },
  {
    id: 'nick',
    labelAr: 'نيكلوديون',
    sublabel: 'NICK ARABIC',
    accent: 'from-orange-400/25 via-amber-500/20 to-slate-900/35 border-orange-300/35',
    shelfIds: ['cartoon-nick-cn-arabic'],
  },
];

export const CartoonPage: React.FC<CartoonPageProps> = ({ onClose }) => {
  const auth = useAuthSessionOptional();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchRefreshKey, setSearchRefreshKey] = useState(0);
  const lastRecordedSearchRef = useRef('');
  const [showWatchlist, setShowWatchlist] = useState(false);

  const cartoonRef = useRef({ searchQuery, showWatchlist, setSearchQuery, setShowWatchlist });
  cartoonRef.current = { searchQuery, showWatchlist, setSearchQuery, setShowWatchlist };

  useEffect(() => {
    const readCartoonState = () => ({
      searchQuery: cartoonRef.current.searchQuery,
      showWatchlist: cartoonRef.current.showWatchlist,
    });
    const unregHandler = registerPageCommandHandler('cartoon', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const c = cartoonRef.current;
      if (cmd === 'read_state') return { ok: true, message: 'Read Cartoon state.', data: readCartoonState() };
      if (cmd === 'search') {
        const q = params.clear === true ? '' : String(params.query ?? params.text ?? '').trim();
        c.setSearchQuery(q);
        return { ok: true, message: q ? `Searching Cartoon for "${q}".` : 'Cleared Cartoon search.', data: { query: q } };
      }
      if (cmd === 'library') {
        const action = String(params.action || '').toLowerCase();
        if (action === 'open_panel') { c.setShowWatchlist(true); return { ok: true, message: 'Opened Cartoon library.' }; }
        if (action === 'close_panel') { c.setShowWatchlist(false); return { ok: true, message: 'Closed Cartoon library.' }; }
      }
      return { ok: false, message: `Unsupported cartoon command "${cmd}".` };
    });
    const unregReader = registerPageStateReader('cartoon', readCartoonState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2 || clean === lastRecordedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      lastRecordedSearchRef.current = clean;
      recordSearchQuerySilently({ user: auth?.user, tool: 'cinema', query: clean });
      setSearchRefreshKey((k) => k + 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [searchQuery, auth?.user]);
  const [selectedBrand, setSelectedBrand] = useState<CartoonBrandId | null>(null);
  const [brandItemsCache, setBrandItemsCache] = useState<
    Partial<Record<CartoonBrandId, CinemaItem[]>>
  >({});
  const [loadingBrand, setLoadingBrand] = useState(false);
  const [liveArchiveHits, setLiveArchiveHits] = useState<CartoonSeriesItem[]>([]);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dynamicSeriesMapRef = useRef<Map<number, CartoonSeriesItem>>(new Map());

  const registerSeries = useCallback((numId: number, item: CartoonSeriesItem) => {
    dynamicSeriesMapRef.current.set(numId, item);
  }, []);

  const shelfDefs = useMemo(
    () => createCartoonLazyShelves(registerSeries),
    [registerSeries],
  );

  const {
    visibleShelves,
    hasMoreShelves,
    sentinelRef,
    fetchNextShelfPage,
  } = useVirtualizedShelves<CinemaItem>({
    shelves: shelfDefs,
    getItemKey: (it) => it.archiveIds?.[0] || `cartoon:${it.id}`,
    initialShelfCount: 4,
    batchShelfCount: 3,
  });

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setLiveArchiveHits([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchOpenArchiveCartoons(q).then((hits) => {
        if (!cancelled) setLiveArchiveHits(hits);
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const { seriesByNumericId: baseSeriesMap, cinemaItems: baseCinemaItems } =
    useCartoonCatalogView('all', searchQuery);

  const mergedSeriesAndItems = useMemo(() => {
    const map = new Map<number, CartoonSeriesItem>(dynamicSeriesMapRef.current);
    baseSeriesMap.forEach((v, k) => map.set(k, v));

    const itemMap = new Map<number, CinemaItem>();
    for (const it of baseCinemaItems) itemMap.set(it.id, it);
    for (const s of visibleShelves) {
      for (const it of s.items) {
        if (!itemMap.has(it.id)) itemMap.set(it.id, it);
      }
    }
    if (selectedBrand && brandItemsCache[selectedBrand]) {
      for (const it of brandItemsCache[selectedBrand] || []) {
        if (!itemMap.has(it.id)) itemMap.set(it.id, it);
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      for (const [numId, series] of dynamicSeriesMapRef.current.entries()) {
        if (
          series.titleAr.toLowerCase().includes(q) ||
          series.titleEn.toLowerCase().includes(q) ||
          series.synopsisAr.toLowerCase().includes(q) ||
          series.studio.toLowerCase().includes(q)
        ) {
          if (!itemMap.has(numId)) {
            itemMap.set(numId, adaptCartoonToCinemaItem(series, numId % 1000));
          }
        }
      }
      liveArchiveHits.forEach((hit, idx) => {
        const numId = getCartoonNumericId(hit, 900 + idx);
        map.set(numId, hit);
        if (!itemMap.has(numId)) {
          itemMap.set(numId, adaptCartoonToCinemaItem(hit, 900 + idx));
        }
      });
    }

    return {
      seriesByNumericId: map,
      allCinemaItems: Array.from(itemMap.values()),
    };
  }, [
    baseSeriesMap,
    baseCinemaItems,
    visibleShelves,
    searchQuery,
    liveArchiveHits,
    selectedBrand,
    brandItemsCache,
  ]);

  const handleSelectBrand = useCallback(
    async (brandId: CartoonBrandId) => {
      if (selectedBrand === brandId) {
        setSelectedBrand(null);
        return;
      }
      setSelectedBrand(brandId);
      if (brandItemsCache[brandId]) return;
      const meta = CARTOON_BRAND_TILES.find((b) => b.id === brandId);
      if (!meta) return;
      setLoadingBrand(true);
      try {
        const matchedDefs = shelfDefs.filter((s) => meta.shelfIds.includes(s.id));
        const batches = await Promise.all(
          matchedDefs.map(async (s) => {
            if (!s.fetcher) return [] as CinemaItem[];
            const res = await s.fetcher(1);
            return Array.isArray(res) ? res : res.items;
          }),
        );
        const flat: CinemaItem[] = batches.flat();
        const filtered =
          brandId === 'cn'
            ? flat.filter((it) => {
                const hay = `${it.title} ${it.overview} ${it.genreNames.join(' ')}`.toLowerCase();
                return (
                  hay.includes('cn') ||
                  hay.includes('كرتون نتورك') ||
                  hay.includes('بن 10') ||
                  hay.includes('ben 10') ||
                  hay.includes('غامبول') ||
                  hay.includes('وقت المغامرة') ||
                  hay.includes('فتيات القوة') ||
                  hay.includes('دكستر') ||
                  hay.includes('ساموراي') ||
                  hay.includes('شجاع')
                );
              })
            : brandId === 'nick'
              ? flat.filter((it) => {
                  const hay = `${it.title} ${it.overview} ${it.genreNames.join(' ')}`.toLowerCase();
                  return (
                    hay.includes('نيكلوديون') ||
                    hay.includes('nick') ||
                    hay.includes('سبونج') ||
                    hay.includes('أفاتار') ||
                    hay.includes('avatar') ||
                    hay.includes('داني') ||
                    hay.includes('جيمي') ||
                    hay.includes('راغراتس') ||
                    hay.includes('سلاحف') ||
                    hay.includes('ديزني') ||
                    hay.includes('تيمون')
                  );
                })
              : flat;
        const resolvedItems = filtered.length > 0 ? filtered : flat;
        setBrandItemsCache((prev) => ({ ...prev, [brandId]: resolvedItems }));
      } finally {
        setLoadingBrand(false);
      }
    },
    [selectedBrand, brandItemsCache, shelfDefs],
  );

  const activeBrandMeta = selectedBrand
    ? CARTOON_BRAND_TILES.find((b) => b.id === selectedBrand) || null
    : null;
  const activeBrandItems = selectedBrand ? brandItemsCache[selectedBrand] || [] : [];

  const { controller, activeHeroItem } = useCartoonCinemaBridge(
    mergedSeriesAndItems.seriesByNumericId,
    mergedSeriesAndItems.allCinemaItems,
  );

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

  const handleToggleCartoonWatchlist = useCallback(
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

  const continueWatchingProgress = useContinueWatching('cartoon');

  const continueWatchingItems = useMemo<CinemaItem[]>(() => {
    const byId = new Map(
      mergedSeriesAndItems.allCinemaItems.map((i) => [i.id, i]),
    );
    return continueWatchingProgress.map((p) => {
      const existing = byId.get(p.id);
      if (existing) return existing;
      return {
        id: p.id,
        hub: 'cartoon',
        mediaType: p.mediaType,
        title: p.title,
        overview: '',
        posterPath: p.posterPath || '',
        backdropPath: p.backdropPath || p.posterPath || '',
        rating: 9.2,
        year: '',
        genreIds: [16],
        genreNames: ['سبيستون'],
        seasons: 1,
        episodes: 26,
        trailerKey: '',
        productionCompanies: [],
        cast: [],
        similar: [],
      };
    });
  }, [mergedSeriesAndItems.allCinemaItems, continueWatchingProgress]);

  const searchDisplayItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return mergedSeriesAndItems.allCinemaItems.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.overview.toLowerCase().includes(q) ||
        it.genreNames.some((g) => g.toLowerCase().includes(q)),
    );
  }, [searchQuery, mergedSeriesAndItems.allCinemaItems]);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () =>
      controller.selectedItemId !== null ||
      controller.selectedActor !== null ||
      showWatchlist,
  });

  const content = (
    <div
      className="nl-cinema-root fixed inset-0 z-[10050] w-full h-[100dvh] text-white select-none overflow-hidden pointer-events-auto bg-transparent"
      dir="rtl"
    >
      <LiquidGlassBooksBackdrop dimmerOpacity={0.52} />

      <div
        className="nl-cinema-scroll absolute inset-0 z-20 h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain pb-24 pointer-events-auto"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >
        {/* Clean Top Floating Liquid Glass Header — Only Search Input & Close Button */}
        <header
          className="sticky top-0 z-40 px-4 sm:px-8 py-3 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] bg-slate-950/75 border-b border-white/15 flex items-center justify-end gap-2.5"
          style={{
            backdropFilter: 'var(--nl-glass-blur-md)',
            WebkitBackdropFilter: 'var(--nl-glass-blur-md)',
          }}
        >
          <div className="relative flex-1 min-w-0 sm:flex-initial sm:w-80">
            <Search
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none"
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
              placeholder="ابحث (كونان، القناص، يوغي يو، سبونج بوب، افتح يا سمسم)..."
              className="w-full pr-9 pl-7 py-2 rounded-2xl bg-white/12 border border-white/25 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:border-sky-400"
            />
            {searchQuery && (
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={13} />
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
              aria-label="مكتبتي"
              title="مكتبتي"
              className={`relative px-3 py-2 rounded-2xl text-xs font-extrabold border transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                showWatchlist
                  ? 'bg-amber-500/35 border-amber-300/60 text-amber-100 shadow-md'
                  : 'bg-white/12 hover:bg-white/22 border-white/25 text-slate-200 hover:text-white'
              }`}
            >
              <Bookmark size={14} fill={showWatchlist ? 'currentColor' : 'none'} />
              <span className="hidden sm:inline">مكتبتي</span>
              {totalSavedCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 border border-white/35 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                  {totalSavedCount}
                </span>
              )}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-2 rounded-2xl bg-white/12 hover:bg-white/22 border border-white/25 text-slate-200 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          )}
        </header>

        {activeHeroItem && !searchQuery && !selectedBrand && !showWatchlist && (
          <CinemaHeroBanner
            activeHeroItem={activeHeroItem}
            isMobile={controller.isMobile}
            heroIndex={controller.heroTrailer.heroIndex}
            setHeroIndex={controller.heroTrailer.setHeroIndex}
            currentLang="ar"
            localizedHeroTitle={activeHeroItem.title}
            heroServersOpen={controller.heroTrailer.heroServersOpen}
            setHeroServersOpen={controller.heroTrailer.setHeroServersOpen}
            slideshowSlides={controller.slideshowSlides}
            setSelectedItemId={controller.setSelectedItemId}
            handleQuickWatch={controller.handleQuickWatch}
            t={controller.t}
            mobileVariant="portrait"
          />
        )}

        {/* Mobile-Only Disney+ x Spacetoon 3x2 Frosted Glass Channel Brand Hub */}
        {!searchQuery && !showWatchlist && (
          <section
            aria-label="قنوات الكرتون"
            className="md:hidden relative z-20 px-4 pt-2 pb-1"
          >
            <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2">
              {CARTOON_BRAND_TILES.map((brand) => {
                const isActive = selectedBrand === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    onClick={() => void handleSelectBrand(brand.id)}
                    className={`relative rounded-2xl px-2 py-2.5 text-center bg-gradient-to-br border transition-transform cursor-pointer active:scale-[0.97] shadow-[0_8px_22px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.28)] ${
                      brand.accent
                    } ${
                      isActive
                        ? 'ring-2 ring-white/85 scale-[1.02] brightness-125'
                        : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="text-[12px] font-black text-white leading-tight truncate">
                      {brand.labelAr}
                    </div>
                    <div className="text-[9px] font-extrabold tracking-wider text-white/70 mt-0.5 truncate">
                      {brand.sublabel}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeBrandMeta && (
              <div className="mt-3 flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-extrabold text-white/90 truncate">
                  {`عروض ${activeBrandMeta.labelAr}`}
                </span>
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setSelectedBrand(null)}
                  className="px-3 py-1.5 rounded-full text-[11px] font-black bg-white/15 hover:bg-white/25 border border-white/30 text-white flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <X size={12} />
                  <span>عرض الكل</span>
                </button>
              </div>
            )}
          </section>
        )}

        <div className="relative z-20 px-4 sm:px-10 pt-6 space-y-6">
          {!searchQuery && !selectedBrand && !showWatchlist && continueWatchingItems.length > 0 && (
            <MovieRow
              title="متابعة المشاهدة"
              items={continueWatchingItems}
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
                controller.user ? handleToggleCartoonWatchlist : undefined
              }
            />
          )}

          {!searchQuery && showWatchlist ? (
            <CinemaLibraryPanel
              hub="cartoon"
              currentLang="ar"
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
          ) : !searchQuery && selectedBrand ? (
            <section className="pt-1">
              {loadingBrand && activeBrandItems.length === 0 ? (
                <div className="grid grid-cols-2 gap-3.5 px-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[2/3] rounded-2xl bg-white/10 border border-white/15 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3.5 justify-items-center px-1">
                  {activeBrandItems.map((item) => (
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
                        controller.user ? handleToggleCartoonWatchlist : undefined
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          ) : !searchQuery ? (
            <>
              {visibleShelves.map((shelf) => (
                <MovieRow
                  key={shelf.id}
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
                    controller.user ? handleToggleCartoonWatchlist : undefined
                  }
                />
              ))}
              {hasMoreShelves && (
                <div
                  ref={sentinelRef}
                  className="w-full h-16 flex items-center justify-center text-xs text-slate-300/60 font-semibold"
                >
                  جاري تحميل المزيد من الرفوف الكرتونية...
                </div>
              )}
            </>
          ) : (
            <section className="pt-2">
              <h2 className="text-lg sm:text-xl font-black text-white mb-4 px-2 drop-shadow">
                {`نتائج البحث عن "${searchQuery}"`}
              </h2>
              <div className="flex flex-wrap gap-4 px-2">
                {searchDisplayItems.map((item) => (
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
                      controller.user ? handleToggleCartoonWatchlist : undefined
                    }
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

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
        currentLang="ar"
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
        currentLang="ar"
        onClose={() => controller.setSelectedActor(null)}
        onSelectWork={(id, mediaType) => controller.setSelectedItemId(id, mediaType)}
      />
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default CartoonPage;
