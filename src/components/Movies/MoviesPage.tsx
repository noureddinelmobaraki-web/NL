/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import '../../styles/components/cinema.css';
import { createPortal } from "react-dom";
import {
  X,
  Search,
  Volume2,
  VolumeX,
  ChevronLeft,
  Film,
  Tv,
  Bookmark,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { m } from "framer-motion";
import { useAppActions } from "../../context/AppContext";
import {
  consumePendingDeepLink,
  subscribeDeepLink,
} from "../../context/profileDeepLinkBus";
import { useMovieItems } from "../../features/account/useMovieItems";
import { useAuthSession } from "../../context/AuthContext";
import { useDeviceType } from "../../hooks/useDeviceType";
import { useMoviesMusic } from "./useMoviesMusic";
import { useDocumentMeta } from "../../hooks/useDocumentMeta";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { usePreconnect } from "../../hooks/usePreconnect";
import { PUBLIC_TMDB_KEY, PUBLIC_OMDB_KEY } from "../../config/publicKeys";
import { trackVaultActivity } from "../../features/universalVault/vaultActivityQueue";
import {
  useResolvedImdbSources,
  type PlaySource,
} from "./MovieSourcesModal";
import type { ExtractedVideoStream } from "../../services/videoExtractor";
import { probeAllServersSpeed } from "../../services/serverSpeedMonitor";
import {
  removeProgress,
  useContinueWatching,
} from "../../features/cinema/progress/progressStore";
import {
  fetchWithCache,
  normalizeItem,
  getBackdropSrc_static,
  MOVIE_ROW_SCROLL_STYLE,
  type CastMember,
  type ActorDetails,
  type CinemaItem,
} from "./moviesDataClient";
import {
  MoviePosterCard,
  MovieRow,
} from "./MovieGridComponents";
import { ActorProfileModal } from "./ActorProfileModal";
import {
  useCinemaSubtitles,
  useCinemaCatalog,
  useHeroTrailer,
  useServerFailover,
  useStreamExtractor,
  usePlayerBridgeSync,
  useCinemaDetailSelection,
  useGalleryPlayerState,
  useSeasonEpisodesState,
  useCinemaResumeTarget,
  useSeekUnsupportedToast,
  useGalleryPlayerControls,
  useCinemaWatchlistPanel,
  useCinemaScrollHeader,
} from "./hooks";
import { CinemaHeroBanner } from "./components/CinemaHeroBanner";
import { CinemaDetailModal } from "./components/CinemaDetailModal";
import { CinemaLibraryPanel } from "./components/CinemaLibraryPanel";
import { CinemaHeaderDownloadButton } from "../../features/cinemaDownload";
import { useVirtualizedShelves } from "../../hooks/useVirtualizedShelves";
import {
  createTmdbMovieShelves,
  createTmdbSeriesShelves,
} from "./catalog/tmdbShelvesConfig";
import {
  RecentSearchDropdown,
  recordSearchQuerySilently,
} from "../../features/universalVault/components/RecentSearchDropdown";
import {
  AGENT_SWITCH_TAB_EVENT,
  CINEMA_AGENT_COMMAND_EVENT,
  ackPageCommand,
  awaitPageCommandAck,
  createPageCommandId,
  registerPageCommandHandler,
  registerPageStateReader,
  type AgentPageCommandAck,
  type AgentPageCommandDetail,
  type CinemaAgentCommandDetail,
  type DispatchAgentEventDetail,
} from "../../features/agentControl";
import { normalizeSearchText } from "../../features/agentControl/domObserver";

export { fetchWithCache, normalizeItem };
export type { CastMember, ActorDetails, CinemaItem };

const CINEMA_PRECONNECT_ORIGINS = [
  "https://image.tmdb.org",
  "https://api.themoviedb.org",
  "https://movies-api.accel.li",
  "https://vidlink.pro",
];

export function MoviesPage({
  onClose,
  initialTab = "movies",
}: {
  onClose: () => void;
  initialTab?: "movies" | "series";
}) {
  usePreconnect(CINEMA_PRECONNECT_ORIGINS);

  const { t } = useTranslation();
  const { isMobile, isTablet } = useDeviceType();
  const { setMovieActive, registerMovieBack } = useAppActions();
  const isTouch = isMobile || isTablet;
  const currentLang: string = "en";
  const tmdbKey = import.meta.env.VITE_TMDB_API_KEY || PUBLIC_TMDB_KEY;
  const omdbKey = import.meta.env.VITE_OMDB_API_KEY || PUBLIC_OMDB_KEY;

  const { user } = useAuthSession();
  const { has, toggle, items: movieItems } = useMovieItems();

  const movieShelfDefs = useMemo(
    () => createTmdbMovieShelves(tmdbKey),
    [tmdbKey],
  );
  const seriesShelfDefs = useMemo(
    () => createTmdbSeriesShelves(tmdbKey),
    [tmdbKey],
  );

  const {
    visibleShelves: movieShelves,
    hasMoreShelves: hasMoreMovieShelves,
    sentinelRef: movieSentinelRef,
    fetchNextShelfPage: fetchNextMovieShelfPage,
  } = useVirtualizedShelves<CinemaItem>({
    shelves: movieShelfDefs,
    getItemKey: (it) => `movie:${it.id}`,
    initialShelfCount: 4,
    batchShelfCount: 3,
  });

  const {
    visibleShelves: seriesShelves,
    hasMoreShelves: hasMoreSeriesShelves,
    sentinelRef: seriesSentinelRef,
    fetchNextShelfPage: fetchNextSeriesShelfPage,
  } = useVirtualizedShelves<CinemaItem>({
    shelves: seriesShelfDefs,
    getItemKey: (it) => `tv:${it.id}`,
    initialShelfCount: 4,
    batchShelfCount: 3,
  });

  const {
    topMovies,
    topSeries,
    activeTab,
    setActiveTab,
    moviesLoading,
    seriesLoading,
    globalError,
    trendingMovies,
    trendingSeries,
    selectedGenreId,
    setSelectedGenreId,
    searchQuery,
    setSearchQuery,
    searchResults,
    isSearching,
    searchOpen,
    setSearchOpen,
    showWatchlist,
    setShowWatchlist,
    findPreloadedCinemaItem: baseFindPreloaded,
    activeGenres,
    slideshowSlides,
    filteredList,
  } = useCinemaCatalog({ initialTab, tmdbKey, currentLang });

  const [cinemaSearchFocused, setCinemaSearchFocused] = useState(false);
  const [cinemaSearchRefreshKey, setCinemaSearchRefreshKey] = useState(0);
  const lastRecordedCinemaSearchRef = useRef("");

  useEffect(() => {
    const onAgentTab = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page === "cinema" && (detail.tab === "movies" || detail.tab === "series")) {
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
  }, [setActiveTab]);

  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2 || clean === lastRecordedCinemaSearchRef.current) return;
    const timer = window.setTimeout(() => {
      lastRecordedCinemaSearchRef.current = clean;
      recordSearchQuerySilently({ user, tool: "cinema", query: clean });
      setCinemaSearchRefreshKey((k) => k + 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [searchQuery, user]);

  const findPreloadedCinemaItem = useCallback(
    (id: number, mediaType?: "movie" | "tv" | null): CinemaItem | null => {
      const base = baseFindPreloaded(id, mediaType);
      if (base) return base;
      const targetType = mediaType ?? (activeTab === "series" ? "tv" : "movie");
      const shelvesToScan = targetType === "tv" ? seriesShelves : movieShelves;
      for (const s of shelvesToScan) {
        const match = s.items.find(
          (it) => it.id === id && it.mediaType === targetType,
        );
        if (match) return match;
      }
      return null;
    },
    [baseFindPreloaded, activeTab, seriesShelves, movieShelves],
  );

  useDocumentMeta("movies.title", "movies.description");

  const {
    detailServersOpen,
    setDetailServersOpen,
    selectedItemId,
    selectedMediaType,
    detailedItem,
    setDetailedItem,
    isLoadingDetails,
    setIsLoadingDetails,
    setSelectedItemId,
  } = useCinemaDetailSelection({ activeTab, findPreloadedCinemaItem });

  useEffect(() => {
    const applyTarget = (
      category: "movies" | "series",
      itemIdStr: string,
    ) => {
      const numericId = Number(itemIdStr);
      if (!Number.isFinite(numericId) || numericId <= 0) return;
      const nextTab = category === "series" ? "series" : "movies";
      const mediaType = category === "series" ? "tv" : "movie";
      setShowWatchlist(false);
      setActiveTab(nextTab);
      setSelectedItemId(numericId, mediaType);
    };

    const pendingMovie = consumePendingDeepLink("movies");
    if (pendingMovie?.itemId) {
      applyTarget("movies", pendingMovie.itemId);
    } else {
      const pendingSeries = consumePendingDeepLink("series");
      if (pendingSeries?.itemId) {
        applyTarget("series", pendingSeries.itemId);
      }
    }

    return subscribeDeepLink((target) => {
      if (target.category !== "movies" && target.category !== "series") return;
      consumePendingDeepLink(target.category);
      applyTarget(target.category, target.itemId);
    });
  }, [setActiveTab, setSelectedItemId, setShowWatchlist]);

  const {
    isWatchingInGallery,
    setIsWatchingInGallery,
    activeGalleryServerIdx,
    setActiveGalleryServerIdx,
    isPlayerLoading,
    setIsPlayerLoading,
    allServersFailed,
    setAllServersFailed,
    isCssFullscreen,
    setIsCssFullscreen,
    isNativeFullscreen,
    setIsNativeFullscreen,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    setActiveExtractedIdx,
    useDirectUrlFallback,
    setUseDirectUrlFallback,
    playerRenderMode,
    setPlayerRenderMode,
    clockState,
    isVideoPaused,
    videoVolume,
    setVideoVolume,
    isVideoMuted,
    setIsVideoMuted,
    isControlsVisible,
    setIsControlsVisible,
    controlsHideTimerRef,
    galleryStageRef,
    playerIframeRef,
    videoElementRef,
    hlsInstanceRef,
    attemptTokenRef,
    playAttemptStartedAtRef,
    failoverQueueRef,
    failoverStepRef,
    loadedCurrentAttemptRef,
    autoStartWatchRef,
    appliedInitialSeekRef,
    deepLinkSeRef,
    preselectedProgressItemIdRef,
  } = useGalleryPlayerState();

  const {
    selectedSeason,
    setSelectedSeason,
    selectedEpisode,
    setSelectedEpisode,
    isFullSeasonEmbed,
    setIsFullSeasonEmbed,
    seasonEpisodes,
    setSeasonEpisodes,
    loadingSeasonEpisodes,
    setLoadingSeasonEpisodes,
  } = useSeasonEpisodesState();

  const continueWatchingItems = useContinueWatching("movies");
  const [activeHoverId, setActiveHoverId] = useState<number | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedActor, setSelectedActor] = useState<CastMember | null>(null);

  const detailDialogRef = useFocusTrap(selectedItemId !== null && !!detailedItem);

  const { resumeStartAtSec, detailWatchTarget } = useCinemaResumeTarget({
    detailedItem,
    selectedSeason,
    selectedEpisode,
    isFullSeasonEmbed,
    hub: "movies",
  });

  const { sources: detailPlaySources, resolvedImdbId } = useResolvedImdbSources(
    detailWatchTarget,
    Boolean(detailedItem),
  );
  const activeImdbId = resolvedImdbId || detailedItem?.imdbId || "";

  const {
    heroIndex,
    setHeroIndex,
    heroServersOpen,
    setHeroServersOpen,
    showHeroTrailer,
    setShowHeroTrailer,
    trailerFallbackToYoutube,
    setTrailerFallbackToYoutube,
    resolvedTrailer,
    setResolvedTrailer,
    setImdbTrailerLoaded,
  } = useHeroTrailer({
    activeTab,
    slideshowSlidesLength: slideshowSlides.length,
    selectedItemId,
    isWatchingInGallery,
    detailedItem,
    activeImdbId,
  });

  const {
    setExternalSubtitles,
    externalSubtitlesRef,
    setWorkerBridgeSubtitles,
    isLoadingSubtitles,
    loadingSubtitleIdx,
    setLoadingSubtitleIdx,
    subtitleOffsetSec,
    setSubtitleOffsetSec,
    activeTrackCues,
    setActiveTrackCues,
    activeSubtitleIdx,
    setActiveSubtitleIdx,
    isSubtitleMenuOpen,
    setIsSubtitleMenuOpen,
    activeSubtitlesList,
    clearExternalSubtitleBlobs,
    handleRefreshSubtitlesForLanguages,
    handleUploadLocalSubtitle,
    syncVideoTextTracks,
  } = useCinemaSubtitles({
    isWatchingInGallery,
    detailedItem,
    activeImdbId,
    selectedSeason,
    selectedEpisode,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    playerRenderMode,
    playerIframeRef,
    videoElementRef,
    attemptTokenRef,
    clockState,
  });

  const activeGallerySource =
    detailPlaySources[activeGalleryServerIdx] || detailPlaySources[0] || null;

  const {
    embedSeekStartAtSec,
    setEmbedSeekStartAtSec,
    workerBridgeRevision,
    setWorkerBridgeRevision,
    seekUnsupportedToast,
    showSeekUnsupportedToast,
  } = useSeekUnsupportedToast();

  const detailItemStorageKey = detailedItem
    ? `movies_${detailedItem.mediaType}_${detailedItem.id}`
    : "";

  const resolveServerIdForStream = useCallback(
    (stream?: ExtractedVideoStream | null): string => {
      if (stream?.sourcePage) {
        const matched = detailPlaySources.find(
          (s) =>
            s.url === stream.sourcePage ||
            stream.sourcePage.includes(s.host),
        );
        if (matched) return matched.id;
      }
      return activeGallerySource?.id || detailPlaySources[0]?.id || "server-7";
    },
    [detailPlaySources, activeGallerySource],
  );

  const checkedExtractionKeyRef = useRef<string>("");
  const detailPlaySourcesRef = useRef<PlaySource[]>(detailPlaySources);
  detailPlaySourcesRef.current = detailPlaySources;
  const gotTimeSinceLoadRef = useRef(false);
  const confirmedPlayingSinceLoadRef = useRef(false);
  const userPausedIframeRef = useRef(false);
  const [iframeLoadStamp, setIframeLoadStamp] = useState(0);

  const { cleanupDirectVideoPlayer } = useStreamExtractor({
    isWatchingInGallery,
    activeGallerySource,
    allServersFailed,
    detailItemStorageKey,
    selectedSeason,
    selectedEpisode,
    playAttemptStartedAtRef,
    loadedCurrentAttemptRef,
    setIsPlayerLoading,
    useDirectUrlFallback,
    setUseDirectUrlFallback,
    playerRenderMode,
    setPlayerRenderMode,
    checkedExtractionKeyRef,
    attemptTokenRef,
    detailPlaySourcesRef,
    setWorkerBridgeSubtitles,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    setActiveExtractedIdx,
    hlsInstanceRef,
    videoElementRef,
    setExternalSubtitles,
    externalSubtitlesRef,
    setIsVideoMuted,
    resolveServerIdForStream,
  });

  const { startGalleryWatchSession } = useServerFailover({
    detailPlaySources,
    detailPlaySourcesRef,
    detailItemStorageKey,
    resumeStartAtSec,
    detailedItem,
    cleanupDirectVideoPlayer,
    setEmbedSeekStartAtSec,
    appliedInitialSeekRef,
    checkedExtractionKeyRef,
    failoverQueueRef,
    failoverStepRef,
    attemptTokenRef,
    playAttemptStartedAtRef,
    loadedCurrentAttemptRef,
    gotTimeSinceLoadRef,
    confirmedPlayingSinceLoadRef,
    userPausedIframeRef,
    setAllServersFailed,
    setIsPlayerLoading,
    activeGalleryServerIdx,
    setActiveGalleryServerIdx,
    setSelectedActor,
    setShowHeroTrailer,
    setIsSubtitleMenuOpen,
    isWatchingInGallery,
    setIsWatchingInGallery,
    playerRenderMode,
    setPlayerRenderMode,
    activeGallerySource,
    allServersFailed,
    activeExtractedIdx,
    setActiveExtractedIdx,
    extractedStreams,
    resolveServerIdForStream,
  });

  const {
    activeIframeUrl,
    persistCurrentProgress,
    controlMode,
    handleUserSeek,
    handleUserTogglePlay,
  } = usePlayerBridgeSync({
    isWatchingInGallery,
    playerRenderMode,
    setPlayerRenderMode,
    activeGallerySource,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    setActiveExtractedIdx,
    setUseDirectUrlFallback,
    embedSeekStartAtSec,
    setEmbedSeekStartAtSec,
    workerBridgeRevision,
    setWorkerBridgeRevision,
    detailedItem,
    selectedSeason,
    selectedEpisode,
    detailItemStorageKey,
    playerIframeRef,
    playAttemptStartedAtRef,
    gotTimeSinceLoadRef,
    confirmedPlayingSinceLoadRef,
    userPausedIframeRef,
    iframeLoadStamp,
    setWorkerBridgeSubtitles,
    showSeekUnsupportedToast,
    hub: "movies",
  });

  const {
    isAnyFullscreen,
    bumpControlsVisibility,
    handleToggleVideoPlay,
    handleToggleVideoMute,
    handleChangeVideoVolume,
    handleToggleGalleryFullscreen,
  } = useGalleryPlayerControls({
    isWatchingInGallery,
    setIsWatchingInGallery,
    showHeroTrailer,
    setShowHeroTrailer,
    setTrailerFallbackToYoutube,
    setResolvedTrailer,
    setImdbTrailerLoaded,
    cleanupDirectVideoPlayer,
    clearExternalSubtitleBlobs,
    playerIframeRef,
    videoElementRef,
    galleryStageRef,
    playerRenderMode,
    setPlayerRenderMode,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    setActiveExtractedIdx,
    isCssFullscreen,
    setIsCssFullscreen,
    isNativeFullscreen,
    setIsNativeFullscreen,
    isSubtitleMenuOpen,
    setIsSubtitleMenuOpen,
    isVideoPaused,
    setIsControlsVisible,
    controlsHideTimerRef,
    selectedItemId,
    setSelectedItemId,
    deepLinkSeRef,
    selectedSeason,
    setSelectedSeason,
    setSelectedEpisode,
    checkedExtractionKeyRef,
    setAllServersFailed,
    setUseDirectUrlFallback,
    setIsPlayerLoading,
    setVideoVolume,
    setIsVideoMuted,
    setEmbedSeekStartAtSec,
    appliedInitialSeekRef,
    attemptTokenRef,
    autoStartWatchRef,
    setSubtitleOffsetSec,
    setActiveTrackCues,
    setLoadingSubtitleIdx,
    setActiveGalleryServerIdx,
    setIsFullSeasonEmbed,
    setSeasonEpisodes,
    setLoadingSeasonEpisodes,
    setDetailServersOpen,
    selectedActor,
    setSelectedActor,
    persistCurrentProgress,
    detailedItem,
    tmdbKey,
    currentLang,
  });

  const handleSelectActor = useCallback((actor: CastMember) => {
    setSelectedActor(actor);
  }, []);

  const handleQuickWatch = useCallback(
    (item: CinemaItem) => {
      void probeAllServersSpeed(undefined, `${item.mediaType}_${item.id}`);
      autoStartWatchRef.current = true;
      setDetailServersOpen(true);
      setShowHeroTrailer(false);
      setIsWatchingInGallery(true);
      setIsPlayerLoading(true);
      setSelectedItemId(item.id, item.mediaType);
      if (selectedItemId === item.id && detailedItem?.id === item.id) {
        autoStartWatchRef.current = false;
        startGalleryWatchSession();
      }
    },
    [
      autoStartWatchRef,
      setDetailServersOpen,
      setShowHeroTrailer,
      setIsWatchingInGallery,
      setIsPlayerLoading,
      setSelectedItemId,
      selectedItemId,
      detailedItem?.id,
      startGalleryWatchSession,
    ],
  );

  const rowProps = useMemo(
    () => ({
      isTouch,
      setActiveHoverId,
      hoverTimer,
      setSelectedItemId,
      onQuickWatch: handleQuickWatch,
      t,
      isFavoriteFn: (id: number, mediaType: "movie" | "tv") =>
        has(id, mediaType, "favorite"),
      isWatchlistedFn: user
        ? (id: number, mediaType: "movie" | "tv") =>
            has(id, mediaType, "watchlist")
        : undefined,
      onToggleWatchlist: user
        ? (item: CinemaItem) => {
            void toggle(
              item.id,
              item.mediaType,
              "watchlist",
              item.title,
              item.posterPath,
            );
          }
        : undefined,
    }),
    [
      isTouch,
      setActiveHoverId,
      hoverTimer,
      setSelectedItemId,
      handleQuickWatch,
      t,
      has,
      user,
      toggle,
    ],
  );

  const {
    watchlistItems,
    favoriteItems,
    watchedItems,
    totalSavedCount,
    openWatchlistItem,
  } = useCinemaWatchlistPanel({
    movieItems,
    setActiveTab,
    setShowWatchlist,
    setSelectedItemId,
  });

  const isOpenForAudio = Boolean(detailedItem || selectedItemId);
  const { isMuted, toggleMute } = useMoviesMusic(isOpenForAudio, activeTab);

  const { scrolled, mainScrollRef, handleScrollEvent } = useCinemaScrollHeader({
    detailedItem,
    setDetailedItem,
    selectedItemId,
    selectedMediaType,
    setSelectedItemId,
    setIsLoadingDetails,
    setMovieActive,
    registerMovieBack,
    persistCurrentProgress,
    activeTab,
    setActiveTab,
    selectedSeason,
    setSelectedSeason,
    selectedEpisode,
    setSelectedEpisode,
    isWatchingInGallery,
    deepLinkSeRef,
    preselectedProgressItemIdRef,
    autoStartWatchRef,
    setSelectedGenreId,
    setSearchQuery,
    setHeroIndex,
    tmdbKey,
    omdbKey,
    currentLang,
    findPreloadedCinemaItem,
    detailPlaySources,
    setDetailServersOpen,
    startGalleryWatchSession,
  });

  const activeHeroItem = slideshowSlides[heroIndex];
  const localizedHeroTitle = activeHeroItem ? activeHeroItem.title : "";
  const ambientBackdropItem = detailedItem || activeHeroItem;
  const ambientBackdropUrl = ambientBackdropItem
    ? getBackdropSrc_static(
        ambientBackdropItem.backdropPath,
        ambientBackdropItem.trailerKey,
        ambientBackdropItem.posterPath,
      )
    : "";

  const pendingAgentServerNumberRef = useRef<number | null>(null);
  const pendingAgentTrailerRef = useRef<boolean>(false);
  const pendingAgentSearchCmdRef = useRef<{
    command: "open_movie" | "play_movie" | "play_trailer";
    query: string;
    serverNumber?: number;
  } | null>(null);

  const resolveCinemaServerIndex = useCallback(
    (sources: PlaySource[], serverNumber?: number): number => {
      if (sources.length === 0) return 0;
      if (serverNumber === undefined || serverNumber === 7) {
        const server7Idx = sources.findIndex(
          (src) =>
            src.id === "server-7" ||
            /server\s*7\b/i.test(src.label) ||
            src.host.includes("streamimdb"),
        );
        if (server7Idx >= 0) return server7Idx;
        if (serverNumber === 7) return Math.min(6, sources.length - 1);
        return 0;
      }
      return Math.max(0, Math.min(sources.length - 1, Math.round(serverNumber) - 1));
    },
    [],
  );

  const findCinemaItemByQuery = useCallback(
    (query?: string): CinemaItem | null => {
      const pools: CinemaItem[] = [
        ...searchResults,
        ...filteredList,
        ...topMovies,
        ...topSeries,
        ...trendingMovies,
        ...trendingSeries,
        ...movieShelves.flatMap((s) => s.items),
        ...seriesShelves.flatMap((s) => s.items),
      ];
      if (!query || !query.trim()) {
        return searchResults[0] || filteredList[0] || slideshowSlides[heroIndex] || topMovies[0] || null;
      }
      const queryNorm = normalizeSearchText(query);
      if (!queryNorm) return searchResults[0] || filteredList[0] || null;

      let best: CinemaItem | null = null;
      let bestScore = -1;
      const seen = new Set<string>();

      for (const item of pools) {
        const key = `${item.mediaType}_${item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const titles = [item.title, item.originalTitle].filter(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        );
        for (const rawTitle of titles) {
          const titleNorm = normalizeSearchText(rawTitle);
          if (!titleNorm) continue;
          let score = 0;
          if (titleNorm === queryNorm) score = 300;
          else if (titleNorm.startsWith(queryNorm)) score = 200;
          else if (titleNorm.includes(queryNorm)) score = 120;
          else if (queryNorm.includes(titleNorm) && titleNorm.length >= 3) score = 80;

          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
      }

      return best;
    },
    [
      searchResults,
      filteredList,
      topMovies,
      topSeries,
      trendingMovies,
      trendingSeries,
      movieShelves,
      seriesShelves,
      slideshowSlides,
      heroIndex,
    ],
  );

  const executeCinemaAgentCommand = useCallback(
    (detail: CinemaAgentCommandDetail) => {
      const cmd = detail?.command;
      if (!cmd) return;

      if (cmd === "close_detail") {
        pendingAgentServerNumberRef.current = null;
        pendingAgentTrailerRef.current = false;
        pendingAgentSearchCmdRef.current = null;
        persistCurrentProgress();
        setIsWatchingInGallery(false);
        setShowHeroTrailer(false);
        setTrailerFallbackToYoutube(false);
        setSelectedItemId(null);
        return;
      }

      if (cmd === "select_server") {
        const sources = detailPlaySourcesRef.current;
        if (sources.length > 0 && detailedItem) {
          const idx = resolveCinemaServerIndex(sources, detail.serverNumber ?? 7);
          setDetailServersOpen(true);
          setShowHeroTrailer(false);
          setWorkerBridgeSubtitles([]);
          startGalleryWatchSession(idx);
        } else {
          pendingAgentServerNumberRef.current = detail.serverNumber ?? 7;
        }
        return;
      }

      if (cmd === "play_trailer") {
        const query = detail.query?.trim();
        if (!query && detailedItem) {
          pendingAgentTrailerRef.current = false;
          persistCurrentProgress();
          setIsWatchingInGallery(false);
          setTrailerFallbackToYoutube(!activeImdbId);
          setShowHeroTrailer(true);
          return;
        }
        const matched = findCinemaItemByQuery(query);
        if (matched) {
          pendingAgentSearchCmdRef.current = null;
          setShowWatchlist(false);
          if (detailedItem && detailedItem.id === matched.id) {
            persistCurrentProgress();
            setIsWatchingInGallery(false);
            setTrailerFallbackToYoutube(!activeImdbId);
            setShowHeroTrailer(true);
          } else {
            pendingAgentTrailerRef.current = true;
            setIsWatchingInGallery(false);
            setSelectedItemId(matched.id, matched.mediaType);
          }
        } else if (query) {
          pendingAgentSearchCmdRef.current = { command: "play_trailer", query };
          persistCurrentProgress();
          setIsWatchingInGallery(false);
          setShowHeroTrailer(false);
          setTrailerFallbackToYoutube(false);
          setSelectedItemId(null);
          setShowWatchlist(false);
          setSearchOpen(true);
          setSearchQuery(query);
        }
        return;
      }

      if (cmd === "open_movie") {
        const query = detail.query?.trim();
        const matched = findCinemaItemByQuery(query);
        if (matched) {
          pendingAgentSearchCmdRef.current = null;
          setShowWatchlist(false);
          if (selectedItemId !== matched.id) {
            setSelectedItemId(matched.id, matched.mediaType);
          }
        } else if (query) {
          pendingAgentSearchCmdRef.current = { command: "open_movie", query };
          persistCurrentProgress();
          setIsWatchingInGallery(false);
          setShowHeroTrailer(false);
          setTrailerFallbackToYoutube(false);
          setSelectedItemId(null);
          setShowWatchlist(false);
          setSearchOpen(true);
          setSearchQuery(query);
        }
        return;
      }

      if (cmd === "play_movie") {
        const requestedServer = detail.serverNumber ?? 7;
        const query = detail.query?.trim();

        if (!query && detailedItem) {
          const sources = detailPlaySourcesRef.current;
          if (sources.length > 0) {
            const idx = resolveCinemaServerIndex(sources, requestedServer);
            pendingAgentServerNumberRef.current = null;
            setDetailServersOpen(true);
            setShowHeroTrailer(false);
            setWorkerBridgeSubtitles([]);
            startGalleryWatchSession(idx);
          } else {
            pendingAgentServerNumberRef.current = requestedServer;
            setDetailServersOpen(true);
          }
          return;
        }

        const matched = findCinemaItemByQuery(query);
        if (matched) {
          pendingAgentSearchCmdRef.current = null;
          setShowWatchlist(false);
          if (detailedItem && detailedItem.id === matched.id && detailPlaySourcesRef.current.length > 0) {
            const idx = resolveCinemaServerIndex(detailPlaySourcesRef.current, requestedServer);
            pendingAgentServerNumberRef.current = null;
            setDetailServersOpen(true);
            setShowHeroTrailer(false);
            setWorkerBridgeSubtitles([]);
            startGalleryWatchSession(idx);
          } else {
            pendingAgentServerNumberRef.current = requestedServer;
            setDetailServersOpen(true);
            setShowHeroTrailer(false);
            setSelectedItemId(matched.id, matched.mediaType);
          }
        } else if (query) {
          pendingAgentSearchCmdRef.current = {
            command: "play_movie",
            query,
            serverNumber: requestedServer,
          };
          persistCurrentProgress();
          setIsWatchingInGallery(false);
          setShowHeroTrailer(false);
          setTrailerFallbackToYoutube(false);
          setSelectedItemId(null);
          setShowWatchlist(false);
          setSearchOpen(true);
          setSearchQuery(query);
        }
      }
    },
    [
      activeImdbId,
      detailedItem,
      findCinemaItemByQuery,
      persistCurrentProgress,
      resolveCinemaServerIndex,
      selectedItemId,
      setDetailServersOpen,
      setIsWatchingInGallery,
      setSearchOpen,
      setSearchQuery,
      setSelectedItemId,
      setShowHeroTrailer,
      setShowWatchlist,
      setTrailerFallbackToYoutube,
      setWorkerBridgeSubtitles,
      startGalleryWatchSession,
    ],
  );

  const pendingSearchListAckRef = useRef<{
    id: string;
    query: string;
    timerId: number | null;
  } | null>(null);

  const serializeCinemaItem = useCallback((item: CinemaItem) => ({
    title: item.title,
    year: item.year,
    rating: item.rating,
    overview: (item.overview || "").slice(0, 200),
    genres: item.genreNames || [],
    mediaType: item.mediaType,
  }), []);

  const handleCinemaPageCommand = useCallback(
    (detail: AgentPageCommandDetail) => {
      if (!detail || detail.page !== "cinema") return;
      const cmd = (detail.command || "").trim().toLowerCase();
      const params = detail.params || {};
      const query =
        typeof params.query === "string"
          ? params.query.trim()
          : typeof params.text === "string"
            ? params.text.trim()
            : "";
      const serverNumber =
        typeof params.serverNumber === "number" && Number.isFinite(params.serverNumber)
          ? Math.max(1, Math.round(params.serverNumber))
          : undefined;

      if (cmd === "search_and_list") {
        if (pendingSearchListAckRef.current?.timerId !== null && pendingSearchListAckRef.current?.timerId !== undefined) {
          window.clearTimeout(pendingSearchListAckRef.current.timerId);
        }
        pendingAgentSearchCmdRef.current = null;
        persistCurrentProgress();
        setIsWatchingInGallery(false);
        setShowHeroTrailer(false);
        setTrailerFallbackToYoutube(false);
        setSelectedItemId(null);
        setShowWatchlist(false);
        setSearchOpen(true);
        setSearchQuery(query);

        if (!query) {
          const fallbackItems = (filteredList.length > 0 ? filteredList : topMovies).slice(0, 5);
          ackPageCommand(detail.id, {
            ok: true,
            message: `Showing ${fallbackItems.length} featured Cinema titles.`,
            data: { query: "", results: fallbackItems.map(serializeCinemaItem) },
          });
          return;
        }

        const timerId = window.setTimeout(() => {
          const cur = pendingSearchListAckRef.current;
          if (!cur || cur.id !== detail.id) return;
          pendingSearchListAckRef.current = null;
          const localMatch = findCinemaItemByQuery(query);
          const fallback = localMatch ? [serializeCinemaItem(localMatch)] : [];
          ackPageCommand(detail.id, {
            ok: true,
            message:
              fallback.length > 0
                ? `Found "${fallback[0].title}" for "${query}". Discuss with the caller before playing.`
                : `Opened Cinema search for "${query}".`,
            data: { query, results: fallback },
          });
        }, 1800);

        pendingSearchListAckRef.current = { id: detail.id, query, timerId };
        return;
      }

      if (cmd === "open_movie") {
        const matched = findCinemaItemByQuery(query) || detailedItem;
        executeCinemaAgentCommand({ command: "open_movie", query });
        if (matched) {
          ackPageCommand(detail.id, {
            ok: true,
            message: `Opened details for "${matched.title}".`,
            data: serializeCinemaItem(matched),
          });
        } else {
          ackPageCommand(detail.id, {
            ok: true,
            message: query
              ? `Searching and opening "${query}" in Cinema.`
              : "Opened Cinema detail view.",
          });
        }
        return;
      }

      if (cmd === "play_movie") {
        const srv = serverNumber ?? 7;
        executeCinemaAgentCommand({ command: "play_movie", query, serverNumber: srv });
        ackPageCommand(detail.id, {
          ok: true,
          message: `Started Cinema playback${query ? ` for "${query}"` : ""} on Server #${srv}.`,
          data: { query: query || detailedItem?.title || "", serverNumber: srv },
        });
        return;
      }

      if (cmd === "play_trailer") {
        executeCinemaAgentCommand({ command: "play_trailer", query });
        ackPageCommand(detail.id, {
          ok: true,
          message: `Playing Official Trailer${query ? ` for "${query}"` : ""} (voice call stays active).`,
          data: { query: query || detailedItem?.title || "" },
        });
        return;
      }

      if (cmd === "select_server") {
        const srv = serverNumber ?? 7;
        executeCinemaAgentCommand({ command: "select_server", serverNumber: srv });
        ackPageCommand(detail.id, {
          ok: true,
          message: `Switched Cinema server to #${srv}.`,
          data: { serverNumber: srv },
        });
        return;
      }

      if (cmd === "close_detail") {
        executeCinemaAgentCommand({ command: "close_detail" });
        ackPageCommand(detail.id, {
          ok: true,
          message: "Closed Cinema detail modal.",
        });
        return;
      }

      ackPageCommand(detail.id, {
        ok: false,
        message: `Unsupported cinema command "${cmd}".`,
      });
    },
    [
      detailedItem,
      executeCinemaAgentCommand,
      filteredList,
      findCinemaItemByQuery,
      persistCurrentProgress,
      serializeCinemaItem,
      setIsWatchingInGallery,
      setSearchOpen,
      setSearchQuery,
      setSelectedItemId,
      setShowHeroTrailer,
      setShowWatchlist,
      setTrailerFallbackToYoutube,
      topMovies,
    ],
  );

  const handleCinemaPageCommandRef = useRef(handleCinemaPageCommand);
  handleCinemaPageCommandRef.current = handleCinemaPageCommand;

  useEffect(() => {
    const onCinemaAgentCommand = (ev: Event) => {
      const detail = (ev as CustomEvent<CinemaAgentCommandDetail>).detail;
      if (!detail) return;
      executeCinemaAgentCommand(detail);
    };
    window.addEventListener(CINEMA_AGENT_COMMAND_EVENT, onCinemaAgentCommand);
    return () => window.removeEventListener(CINEMA_AGENT_COMMAND_EVENT, onCinemaAgentCommand);
  }, [executeCinemaAgentCommand]);

  const cinemaStateRef = useRef({
    activeTab,
    searchQuery,
    resultsCount: searchResults.length,
    selectedGenreId,
    hasDetail: Boolean(detailedItem),
    selectedTitle: detailedItem?.title || null,
    isPlaying: Boolean(isWatchingInGallery),
  });
  cinemaStateRef.current = {
    activeTab,
    searchQuery,
    resultsCount: searchResults.length,
    selectedGenreId,
    hasDetail: Boolean(detailedItem),
    selectedTitle: detailedItem?.title || null,
    isPlaying: Boolean(isWatchingInGallery),
  };

  useEffect(() => {
    const unregHandler = registerPageCommandHandler(
      "cinema",
      (command, params = {}, ctx): Promise<AgentPageCommandAck> => {
        if ((command || "").trim().toLowerCase() === "read_state") {
          return Promise.resolve({ ok: true, message: "Read Cinema state.", data: cinemaStateRef.current });
        }
        const id = ctx?.id || createPageCommandId("cinema", command);
        const ackPromise = awaitPageCommandAck(id, 4800);
        handleCinemaPageCommandRef.current({
          id,
          page: "cinema",
          command,
          params,
          createdAt: Date.now(),
        });
        return ackPromise;
      },
    );
    const unregReader = registerPageStateReader("cinema", () => cinemaStateRef.current);
    return () => {
      unregHandler();
      unregReader();
      if (pendingSearchListAckRef.current?.timerId !== null && pendingSearchListAckRef.current?.timerId !== undefined) {
        window.clearTimeout(pendingSearchListAckRef.current.timerId);
        pendingSearchListAckRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const pendingSearchAck = pendingSearchListAckRef.current;
    if (!pendingSearchAck || searchResults.length === 0) return;
    if (pendingSearchAck.timerId !== null) {
      window.clearTimeout(pendingSearchAck.timerId);
    }
    pendingSearchListAckRef.current = null;
    const topMatches = searchResults.slice(0, 5).map(serializeCinemaItem);
    ackPageCommand(pendingSearchAck.id, {
      ok: true,
      message: `Found ${topMatches.length} Cinema results for "${pendingSearchAck.query}". Present options and confirm with the caller before playing.`,
      data: { query: pendingSearchAck.query, results: topMatches },
    });
  }, [searchResults, serializeCinemaItem]);

  useEffect(() => {
    const pending = pendingAgentSearchCmdRef.current;
    if (!pending || searchResults.length === 0) return;
    const matched = findCinemaItemByQuery(pending.query);
    if (!matched) return;
    const timer = window.setTimeout(() => {
      if (pendingAgentSearchCmdRef.current !== pending) return;
      pendingAgentSearchCmdRef.current = null;
      executeCinemaAgentCommand({
        command: pending.command,
        query: matched.title,
        serverNumber: pending.serverNumber,
      });
    }, 360);
    return () => window.clearTimeout(timer);
  }, [searchResults, findCinemaItemByQuery, executeCinemaAgentCommand]);

  useEffect(() => {
    const requestedServer = pendingAgentServerNumberRef.current;
    if (
      requestedServer === null ||
      !detailedItem ||
      selectedItemId === null ||
      detailedItem.id !== selectedItemId ||
      detailPlaySources.length === 0
    ) {
      return;
    }
    pendingAgentServerNumberRef.current = null;
    autoStartWatchRef.current = false;
    const targetIdx = resolveCinemaServerIndex(detailPlaySources, requestedServer);
    setDetailServersOpen(true);
    setShowHeroTrailer(false);
    setWorkerBridgeSubtitles([]);
    startGalleryWatchSession(targetIdx);
  }, [
    detailedItem,
    selectedItemId,
    detailPlaySources,
    resolveCinemaServerIndex,
    autoStartWatchRef,
    setDetailServersOpen,
    setShowHeroTrailer,
    setWorkerBridgeSubtitles,
    startGalleryWatchSession,
  ]);

  useEffect(() => {
    if (
      !pendingAgentTrailerRef.current ||
      !detailedItem ||
      selectedItemId === null ||
      detailedItem.id !== selectedItemId
    ) {
      return;
    }
    pendingAgentTrailerRef.current = false;
    persistCurrentProgress();
    setIsWatchingInGallery(false);
    setTrailerFallbackToYoutube(!activeImdbId);
    setShowHeroTrailer(true);
  }, [
    detailedItem,
    selectedItemId,
    activeImdbId,
    persistCurrentProgress,
    setIsWatchingInGallery,
    setTrailerFallbackToYoutube,
    setShowHeroTrailer,
  ]);

  const isCinemaFocusActive =
    isWatchingInGallery && selectedItemId !== null && Boolean(detailedItem);

  useEffect(() => {
    if (!detailedItem) return;
    trackVaultActivity({
      domain: "cinema",
      tool: "cinema",
      action: isWatchingInGallery ? "watch_cinema" : "open_cinema",
      title: detailedItem.title,
      itemId: `${detailedItem.mediaType}_${detailedItem.id}`,
      meta: {
        mediaType: detailedItem.mediaType,
        year: detailedItem.year || null,
      },
      user,
    });
  }, [
    detailedItem?.id,
    detailedItem?.mediaType,
    detailedItem?.title,
    detailedItem?.year,
    isWatchingInGallery,
    user,
  ]);

  return createPortal(
    <div
      dir={currentLang === "ar" ? "rtl" : "ltr"}
      className="nl-cinema-root fixed inset-0 z-[10050] w-full h-[100dvh] text-zinc-100 font-sans overflow-hidden select-none pointer-events-auto bg-black"
    >
      {!isCinemaFocusActive && selectedItemId === null && ambientBackdropUrl && (
        <div
          className="lg-cinema-ambient-bg"
          style={{ backgroundImage: `url(${ambientBackdropUrl})` }}
          aria-hidden="true"
        />
      )}
      {!isCinemaFocusActive && (
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 50% 15%, rgba(16, 24, 42, 0.32) 0%, rgba(6, 9, 17, 0.86) 68%, rgba(5, 7, 14, 0.96) 100%)",
          }}
        />
      )}

      {!isCinemaFocusActive && (
        <div
          ref={mainScrollRef}
          onScroll={handleScrollEvent}
          className="nl-cinema-scroll absolute inset-0 z-20 overflow-y-auto h-full w-full scrollbar-none"
          style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
        >
          <header
            className={`nl-cinema-header fixed top-0 inset-x-0 z-50 flex items-center justify-between gap-2 px-3 sm:px-8 py-3 transition-all duration-300 ${
              scrolled
                ? "nl-cinema-header--scrolled"
                : "bg-gradient-to-b from-black/75 via-black/30 to-transparent"
            }`}
          >
            <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
              {(selectedItemId !== null ||
                showWatchlist ||
                searchQuery.trim() !== "" ||
                selectedGenreId !== null) && (
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => {
                    if (selectedItemId !== null) setSelectedItemId(null);
                    else if (showWatchlist) setShowWatchlist(false);
                    else if (searchQuery.trim() !== "" || selectedGenreId !== null) {
                      setSearchQuery("");
                      setSelectedGenreId(null);
                    }
                  }}
                  className="lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px] flex-shrink-0"
                  aria-label={currentLang === "ar" ? "رجوع" : "Back"}
                  title={currentLang === "ar" ? "رجوع" : "Back"}
                >
                  <ChevronLeft size={17} className={currentLang === "ar" ? "rotate-180" : ""} />
                </button>
              )}

              <div className="lg-cinema-pill-group scale-95 sm:scale-100 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("movies")}
                  className={`px-3.5 py-1.5 max-lg:min-h-[44px] text-[11px] sm:text-xs font-black rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "movies"
                      ? "lg-cinema-pill-btn--active"
                      : "text-white/75 hover:text-white"
                  }`}
                >
                  <Film size={12} />
                  <span>{currentLang === "ar" ? "أفلام" : "Movies"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("series")}
                  className={`px-3.5 py-1.5 max-lg:min-h-[44px] text-[11px] sm:text-xs font-black rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "series"
                      ? "lg-cinema-pill-btn--active"
                      : "text-white/75 hover:text-white"
                  }`}
                >
                  <Tv size={12} />
                  <span>{currentLang === "ar" ? "مسلسلات" : "Series"}</span>
                </button>
              </div>

              {!isMobile && (
                <nav className="hidden lg:flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setSelectedGenreId(null)}
                    className={`text-[11px] font-bold px-3.5 py-1 rounded-full transition-all cursor-pointer border backdrop-blur-md ${
                      selectedGenreId === null
                        ? "text-white bg-white/20 border-white/40 shadow-[0_4px_14px_rgba(255,255,255,0.14)]"
                        : "text-white/70 bg-white/6 border-white/14 hover:text-white hover:bg-white/12"
                    }`}
                  >
                    {t("movies.all") || (currentLang === "ar" ? "الكل" : "All")}
                  </button>
                  {activeGenres.slice(0, 6).map((g) => (
                    <button
                      type="button"
                      key={g.id}
                      onClick={() => setSelectedGenreId(g.id)}
                      className={`text-[11px] font-bold px-3.5 py-1 rounded-full transition-all cursor-pointer border whitespace-nowrap backdrop-blur-md ${
                        selectedGenreId === g.id
                          ? "text-white bg-white/20 border-white/40 shadow-[0_4px_14px_rgba(255,255,255,0.14)]"
                          : "text-white/70 bg-white/6 border-white/14 hover:text-white hover:bg-white/12"
                      }`}
                    >
                      {g.name}
                    </button>
                  ))}
                </nav>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
              <div className="relative flex items-center">
                {isTouch ? (
                  <div className="flex items-center">
                    {!isMobile && (
                      <m.div
                        animate={{
                          width: searchOpen ? "190px" : "0px",
                          opacity: searchOpen ? 1 : 0,
                        }}
                        transition={{ ease: "easeOut", duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <input
                          type="search"
                          data-nl-input="cinema-search"
                          placeholder={
                            activeTab === "movies"
                              ? t("movies.search") || "Search..."
                              : t("series.search") || "Search..."
                          }
                          value={searchQuery}
                          onFocus={() => setCinemaSearchFocused(true)}
                          onBlur={() => setCinemaSearchFocused(false)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const clean = searchQuery.trim();
                              if (clean.length >= 2 && clean !== lastRecordedCinemaSearchRef.current) {
                                lastRecordedCinemaSearchRef.current = clean;
                                recordSearchQuerySilently({ user, tool: "cinema", query: clean });
                                setCinemaSearchRefreshKey((k) => k + 1);
                              }
                              setCinemaSearchFocused(false);
                            }
                          }}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          dir="auto"
                          className="w-full px-3 py-1.5 bg-white/10 border border-white/20 text-white placeholder-white/45 rounded-full text-base lg:text-xs focus:outline-none focus:border-white/45 backdrop-blur-md me-1.5"
                        />
                      </m.div>
                    )}
                    <button
                      type="button"
                      data-compact-touch="true"
                      data-nl-action={isMobile && searchOpen ? undefined : "cinema.toggle-search"}
                      aria-hidden={isMobile && searchOpen ? true : undefined}
                      tabIndex={isMobile && searchOpen ? -1 : undefined}
                      onClick={() => setSearchOpen(!searchOpen)}
                      className={`lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px] ${
                        searchOpen || searchQuery ? "border-white/40 bg-white/15" : ""
                      } ${isMobile && searchOpen ? "invisible pointer-events-none" : ""}`}
                      aria-label={currentLang === "ar" ? "بحث" : "Search"}
                    >
                      <Search size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {!isMobile && (
                      <m.div
                        animate={{
                          width: searchOpen ? "210px" : "0px",
                          opacity: searchOpen ? 1 : 0,
                        }}
                        transition={{ ease: "easeOut", duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <input
                          type="search"
                          data-nl-input="cinema-search"
                          placeholder={
                            activeTab === "movies"
                              ? t("movies.search") || "Search..."
                              : t("series.search") || "Search..."
                          }
                          value={searchQuery}
                          onFocus={() => setCinemaSearchFocused(true)}
                          onBlur={() => setCinemaSearchFocused(false)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const clean = searchQuery.trim();
                              if (clean.length >= 2 && clean !== lastRecordedCinemaSearchRef.current) {
                                lastRecordedCinemaSearchRef.current = clean;
                                recordSearchQuerySilently({ user, tool: "cinema", query: clean });
                                setCinemaSearchRefreshKey((k) => k + 1);
                              }
                              setCinemaSearchFocused(false);
                            }
                          }}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full px-3.5 py-1.5 bg-white/10 border border-white/25 text-white placeholder-white/50 rounded-full text-base lg:text-xs outline-none focus:border-white/50 backdrop-blur-md tracking-tight"
                        />
                      </m.div>
                    )}
                    <button
                      type="button"
                      data-nl-action={isMobile && searchOpen ? undefined : "cinema.toggle-search"}
                      aria-hidden={isMobile && searchOpen ? true : undefined}
                      tabIndex={isMobile && searchOpen ? -1 : undefined}
                      onClick={() => setSearchOpen(!searchOpen)}
                      className={`lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px] ${
                        searchOpen || searchQuery ? "border-white/40 bg-white/15" : ""
                      } ${isMobile && searchOpen ? "invisible pointer-events-none" : ""}`}
                      aria-label={currentLang === "ar" ? "بحث" : "Search"}
                    >
                      <Search size={15} />
                    </button>
                  </div>
                )}
                {!isMobile && (
                  <RecentSearchDropdown
                    open={searchOpen && cinemaSearchFocused}
                    tool="cinema"
                    currentQuery={searchQuery}
                    refreshKey={cinemaSearchRefreshKey}
                    className="min-w-[230px]"
                    onSelectQuery={(val) => {
                      setSearchQuery(val);
                      setCinemaSearchFocused(false);
                    }}
                  />
                )}
              </div>

              {user && (
                <button
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setShowWatchlist((v) => !v)}
                  aria-pressed={showWatchlist}
                  aria-label={currentLang === "ar" ? "مكتبتي" : "My Library"}
                  title={currentLang === "ar" ? "مكتبتي" : "My Library"}
                  className={`lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px] relative ${
                    showWatchlist ? "!bg-amber-500/35 !border-amber-300/60 text-amber-200" : ""
                  }`}
                >
                  <Bookmark size={15} fill={showWatchlist ? "currentColor" : "none"} />
                  {totalSavedCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 border border-white/40 text-white text-[9px] font-black flex items-center justify-center shadow tabular-nums">
                      {totalSavedCount}
                    </span>
                  )}
                </button>
              )}

              <CinemaHeaderDownloadButton currentLang={currentLang} />

              <button
                type="button"
                data-compact-touch="true"
                onClick={toggleMute}
                className="lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px]"
                aria-label={
                  isMuted
                    ? currentLang === "ar"
                      ? "تشغيل الصوت"
                      : "Unmute"
                    : currentLang === "ar"
                      ? "كتم الصوت"
                      : "Mute"
                }
                title={
                  isMuted
                    ? currentLang === "ar"
                      ? "تشغيل الصوت"
                      : "Unmute"
                    : currentLang === "ar"
                      ? "كتم الصوت"
                      : "Mute"
                }
              >
                {isMuted ? (
                  <VolumeX size={15} className="text-white/65" />
                ) : (
                  <Volume2 size={15} className="text-emerald-300" />
                )}
              </button>

              <button
                type="button"
                data-compact-touch="true"
                onClick={onClose}
                className="lg-cinema-icon-pill max-lg:!w-11 max-lg:!h-11 max-lg:!min-w-[44px] max-lg:!min-h-[44px] hover:!bg-rose-600/40 hover:!border-rose-400/60"
                aria-label={currentLang === "ar" ? "إغلاق" : "Close"}
                title={currentLang === "ar" ? "إغلاق" : "Close"}
              >
                <X size={16} />
              </button>
            </div>
          </header>

          {isMobile && searchOpen && (
            <div className="fixed inset-x-3 top-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] z-[60] flex items-center gap-2 rounded-2xl bg-slate-950/95 border border-white/20 px-3 py-2 shadow-2xl backdrop-blur-2xl">
              <Search size={16} className="text-white/60 shrink-0" />
              <input
                type="search"
                data-nl-input="cinema-search"
                autoFocus
                placeholder={
                  activeTab === "movies"
                    ? t("movies.search") || "Search..."
                    : t("series.search") || "Search..."
                }
                value={searchQuery}
                onFocus={() => setCinemaSearchFocused(true)}
                onBlur={() => setCinemaSearchFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const clean = searchQuery.trim();
                    if (clean.length >= 2 && clean !== lastRecordedCinemaSearchRef.current) {
                      lastRecordedCinemaSearchRef.current = clean;
                      recordSearchQuerySilently({ user, tool: "cinema", query: clean });
                      setCinemaSearchRefreshKey((k) => k + 1);
                    }
                    setCinemaSearchFocused(false);
                  }
                }}
                onChange={(e) => setSearchQuery(e.target.value)}
                dir="auto"
                className="flex-1 min-w-0 bg-transparent text-white placeholder-white/50 text-base focus:outline-none"
              />
              <button
                type="button"
                data-nl-action="cinema.toggle-search"
                onClick={() => {
                  setSearchOpen(false);
                  setCinemaSearchFocused(false);
                }}
                aria-label={currentLang === "ar" ? "إغلاق البحث" : "Close search"}
                className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
              <RecentSearchDropdown
                open={cinemaSearchFocused}
                tool="cinema"
                currentQuery={searchQuery}
                refreshKey={cinemaSearchRefreshKey}
                className="w-full"
                onSelectQuery={(val) => {
                  setSearchQuery(val);
                  setCinemaSearchFocused(false);
                }}
              />
            </div>
          )}

          {isMobile && activeGenres.length > 0 && (
            <div
              className="px-4 overflow-x-auto select-none overflow-y-hidden flex gap-2 scrollbar-none py-1.5 relative z-30"
              style={{
                marginTop:
                  "calc(var(--cinema-header-h, 64px) + env(safe-area-inset-top) + 6px)",
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedGenreId(null)}
                className={`min-h-[44px] text-[11px] font-bold px-3.5 py-2 inline-flex items-center justify-center flex-shrink-0 rounded-full transition-colors cursor-pointer border ${
                  selectedGenreId === null
                    ? "text-white bg-white/20 border-white/40 shadow-[0_4px_12px_rgba(255,255,255,0.12)]"
                    : "text-white/70 bg-white/10 border-white/15"
                }`}
              >
                {t("movies.all") || (currentLang === "ar" ? "الكل" : "All")}
              </button>
              {activeGenres.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  onClick={() => setSelectedGenreId(g.id)}
                  className={`min-h-[44px] text-[11px] font-bold px-3.5 py-2 inline-flex items-center justify-center flex-shrink-0 rounded-full transition-colors cursor-pointer border ${
                    selectedGenreId === g.id
                      ? "text-white bg-white/20 border-white/40 shadow-[0_4px_12px_rgba(255,255,255,0.12)]"
                      : "text-white/70 bg-white/10 border-white/15"
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          )}

          {showWatchlist ? (
            <CinemaLibraryPanel
              hub="movies"
              currentLang={currentLang}
              watchlistItems={watchlistItems}
              favoriteItems={favoriteItems}
              watchedItems={watchedItems}
              onOpenItem={openWatchlistItem}
              onRemoveItem={(rec, status) => {
                void toggle(
                  rec.tmdb_id,
                  rec.media_type,
                  status,
                  rec.title,
                  rec.poster_path,
                );
              }}
              onBack={() => setShowWatchlist(false)}
            />
          ) : searchQuery.trim() !== "" || selectedGenreId !== null ? (
            <main className="pt-24 px-4 sm:px-10 pb-24 relative z-20">
              <div className="flex items-center gap-3 mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedGenreId(null);
                  }}
                  className="lg-cinema-action-pill px-4 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>←</span>
                  <span>{t("movies.back") || (currentLang === "ar" ? "رجوع" : "Back")}</span>
                </button>
                <div className="text-base sm:text-xl font-black text-white">
                  {selectedGenreId
                    ? `${
                        t("movies.genres") || (currentLang === "ar" ? "التصنيف" : "Category")
                      }: ${activeGenres.find((g) => g.id === selectedGenreId)?.name || ""}`
                    : `${
                        t("movies.search") || (currentLang === "ar" ? "نتائج البحث" : "Search results")
                      }: "${searchQuery}"`}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
                {(searchQuery ? searchResults : filteredList).map((item) => (
                  <div key={item.id} className="flex justify-center py-2">
                    <MoviePosterCard
                      item={item}
                      {...rowProps}
                      activeHoverId={activeHoverId === item.id ? activeHoverId : null}
                      isFavorite={rowProps.isFavoriteFn?.(item.id, item.mediaType)}
                      isWatchlisted={rowProps.isWatchlistedFn?.(item.id, item.mediaType)}
                    />
                  </div>
                ))}
              </div>

              {(searchQuery ? searchResults : filteredList).length === 0 && !isSearching && (
                <div className="w-full py-20 text-center text-white/55 font-medium lg-cinema-glass-modal rounded-3xl max-w-md mx-auto">
                  {t("movies.noResults") ||
                    (currentLang === "ar"
                      ? "لا توجد نتائج مطابقة."
                      : "No matching titles found.")}
                </div>
              )}
            </main>
          ) : (
            <>
              {activeHeroItem && (
                <CinemaHeroBanner
                  activeHeroItem={activeHeroItem}
                  isMobile={isMobile}
                  heroIndex={heroIndex}
                  setHeroIndex={setHeroIndex}
                  currentLang={currentLang}
                  localizedHeroTitle={localizedHeroTitle}
                  heroServersOpen={heroServersOpen}
                  setHeroServersOpen={setHeroServersOpen}
                  slideshowSlides={slideshowSlides}
                  setSelectedItemId={setSelectedItemId}
                  handleQuickWatch={handleQuickWatch}
                  t={t}
                  mobileVariant="portrait"
                />
              )}

              {continueWatchingItems.length > 0 && (
                <div className="relative z-20 flex flex-col gap-1.5 py-2.5 px-4 sm:px-10 -mt-2">
                  <div className="flex items-center justify-between px-2">
                    <h2 className="text-sm sm:text-lg font-extrabold text-white tracking-tight drop-shadow">
                      {t("movies.rows.continueWatching", "Continue watching")}
                    </h2>
                  </div>
                  <div
                    className="nl-cinema-row flex gap-4 overflow-x-auto select-none px-3 scroll-smooth scrollbar-none snap-x snap-mandatory"
                    style={MOVIE_ROW_SCROLL_STYLE}
                  >
                    {continueWatchingItems.map((entry) => {
                      const cwItem: CinemaItem = {
                        id: entry.id,
                        mediaType: entry.mediaType,
                        title: entry.title,
                        overview: "",
                        posterPath: entry.posterPath || "",
                        backdropPath: entry.backdropPath || "",
                        year: "",
                        rating: 0,
                        genreIds: [],
                        genreNames: [],
                        trailerKey: "",
                        cast: [],
                        similar: [],
                      };
                      const ratio =
                        entry.duration > 0 ? entry.time / entry.duration : 0;
                      const epBadge =
                        entry.mediaType === "tv" && entry.season && entry.episode
                          ? `S${entry.season}:E${entry.episode}`
                          : undefined;
                      return (
                        <div key={entry.key} className="flex-shrink-0 snap-start">
                          <MoviePosterCard
                            item={cwItem}
                            isTouch={isTouch}
                            activeHoverId={activeHoverId}
                            setActiveHoverId={setActiveHoverId}
                            hoverTimer={hoverTimer}
                            setSelectedItemId={(id, mt) => {
                              if (id !== null && entry.mediaType === "tv") {
                                deepLinkSeRef.current = {
                                  itemId: id,
                                  s: entry.season || 1,
                                  e: entry.episode || 1,
                                };
                              }
                              setSelectedItemId(id, mt);
                            }}
                            onQuickWatch={(it) => {
                              if (entry.mediaType === "tv") {
                                deepLinkSeRef.current = {
                                  itemId: it.id,
                                  s: entry.season || 1,
                                  e: entry.episode || 1,
                                };
                              }
                              handleQuickWatch(it);
                            }}
                            t={t}
                            progressRatio={ratio}
                            episodeBadge={epBadge}
                            onRemoveProgress={() =>
                              removeProgress(entry.mediaType, entry.id, "movies")
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === "movies" ? (
                globalError && trendingMovies.length === 0 ? (
                  <div className="w-full py-20 flex flex-col items-center gap-4 text-center relative z-20">
                    <p className="text-white/60 font-medium">{t("movies.meta.errorLoad")}</p>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="lg-cinema-action-pill px-5 py-2 text-white font-bold text-sm cursor-pointer"
                    >
                      ↻
                    </button>
                  </div>
                ) : moviesLoading ? (
                  <div className="relative z-20 pb-24 -mt-4 sm:-mt-6">
                    {[1, 2, 3, 4].map((idx) => (
                      <div
                        key={idx}
                        className="relative z-10 flex flex-col gap-2 py-3 px-4 sm:px-10 overflow-hidden"
                      >
                        <div className="h-5 w-36 bg-white/10 animate-pulse rounded-full px-2" />
                        <div className="flex gap-4 overflow-x-hidden py-4 px-2">
                          {[1, 2, 3, 4, 5, 6].map((idx2) => (
                            <div
                              key={idx2}
                              className="relative w-[135px] sm:w-[160px] md:w-[175px] aspect-[2/3] rounded-2xl overflow-hidden bg-white/5 border border-white/10 animate-pulse flex-shrink-0 nl-skeleton-card"
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="relative z-20 pb-24 -mt-4 sm:-mt-6">
                    {topMovies.length > 0 && (
                      <MovieRow
                        title="Top Movies"
                        items={topMovies}
                        {...rowProps}
                        activeHoverId={
                          activeHoverId !== null &&
                          topMovies.some((m) => m.id === activeHoverId)
                            ? activeHoverId
                            : null
                        }
                      />
                    )}
                    {movieShelves.map((shelf) => (
                      <MovieRow
                        key={shelf.id}
                        title={shelf.title}
                        items={shelf.items}
                        onReachEnd={() => void fetchNextMovieShelfPage(shelf.id)}
                        {...rowProps}
                        activeHoverId={
                          activeHoverId !== null &&
                          shelf.items.some((m) => m.id === activeHoverId)
                            ? activeHoverId
                            : null
                        }
                      />
                    ))}
                    {hasMoreMovieShelves && (
                      <div
                        ref={movieSentinelRef}
                        className="w-full h-16 flex items-center justify-center text-xs text-white/40 font-semibold"
                      >
                        Loading more shelves...
                      </div>
                    )}
                  </div>
                )
              ) : globalError && trendingSeries.length === 0 ? (
                <div className="w-full py-20 flex flex-col items-center gap-4 text-center relative z-20">
                  <p className="text-white/60 font-medium">{t("movies.meta.errorLoad")}</p>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="lg-cinema-action-pill px-5 py-2 text-white font-bold text-sm cursor-pointer"
                  >
                    ↻
                  </button>
                </div>
              ) : seriesLoading ? (
                <div className="relative z-20 pb-24 -mt-4 sm:-mt-6">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className="relative z-10 flex flex-col gap-2 py-3 px-4 sm:px-10 overflow-hidden"
                    >
                      <div className="h-5 w-36 bg-white/10 animate-pulse rounded-full px-2" />
                      <div className="flex gap-4 overflow-x-hidden py-4 px-2">
                        {[1, 2, 3, 4, 5, 6].map((idx2) => (
                          <div
                            key={idx2}
                            className="relative w-[135px] sm:w-[160px] md:w-[175px] aspect-[2/3] rounded-2xl overflow-hidden bg-white/5 border border-white/10 animate-pulse flex-shrink-0 nl-skeleton-card"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="relative z-20 pb-24 -mt-4 sm:-mt-6">
                  {topSeries.length > 0 && (
                    <MovieRow
                      title="Top Series"
                      items={topSeries}
                      {...rowProps}
                      activeHoverId={
                        activeHoverId !== null &&
                        topSeries.some((m) => m.id === activeHoverId)
                          ? activeHoverId
                          : null
                      }
                    />
                  )}
                  {seriesShelves.map((shelf) => (
                    <MovieRow
                      key={shelf.id}
                      title={shelf.title}
                      items={shelf.items}
                      onReachEnd={() => void fetchNextSeriesShelfPage(shelf.id)}
                      {...rowProps}
                      activeHoverId={
                        activeHoverId !== null &&
                        shelf.items.some((m) => m.id === activeHoverId)
                          ? activeHoverId
                          : null
                      }
                    />
                  ))}
                  {hasMoreSeriesShelves && (
                    <div
                      ref={seriesSentinelRef}
                      className="w-full h-16 flex items-center justify-center text-xs text-white/40 font-semibold"
                    >
                      Loading more shelves...
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <CinemaDetailModal
        selectedItemId={selectedItemId}
        setSelectedItemId={setSelectedItemId}
        isWatchingInGallery={isWatchingInGallery}
        setIsWatchingInGallery={setIsWatchingInGallery}
        isLoadingDetails={isLoadingDetails}
        detailedItem={detailedItem}
        detailDialogRef={detailDialogRef}
        detailWatchTarget={detailWatchTarget}
        detailServersOpen={detailServersOpen}
        setDetailServersOpen={setDetailServersOpen}
        startGalleryWatchSession={startGalleryWatchSession}
        activeImdbId={activeImdbId}
        showHeroTrailer={showHeroTrailer}
        setShowHeroTrailer={setShowHeroTrailer}
        setTrailerFallbackToYoutube={setTrailerFallbackToYoutube}
        persistCurrentProgress={persistCurrentProgress}
        currentLang={currentLang}
        t={t}
        user={user}
        has={has}
        toggle={toggle}
        handleSelectActor={handleSelectActor}
        playerStageProps={{
          hub: "movies",
          isWatchingInGallery,
          setIsWatchingInGallery,
          activeGallerySource,
          detailPlaySources,
          activeGalleryServerIdx,
          showHeroTrailer,
          setShowHeroTrailer,
          trailerFallbackToYoutube,
          setTrailerFallbackToYoutube,
          resolvedTrailer,
          setImdbTrailerLoaded,
          activeImdbId,
          bumpControlsVisibility,
          isControlsVisible,
          currentLang,
          t,
          persistCurrentProgress,
          setDetailServersOpen,
          startGalleryWatchSession,
          isFullSeasonEmbed,
          setIsFullSeasonEmbed,
          selectedSeason,
          setSelectedSeason,
          selectedEpisode,
          setSelectedEpisode,
          loadingSeasonEpisodes,
          seasonEpisodes,
          setWorkerBridgeSubtitles,
          playerIframeRef,
          videoElementRef,
          galleryStageRef,
          isCssFullscreen,
          setIsCssFullscreen,
          isAnyFullscreen,
          handleToggleGalleryFullscreen,
          setSelectedItemId,
          allServersFailed,
          playerRenderMode,
          setPlayerRenderMode,
          handleToggleVideoPlay,
          appliedInitialSeekRef,
          detailWatchTarget,
          syncVideoTextTracks,
          activeSubtitleIdx,
          setActiveSubtitleIdx,
          videoVolume,
          setVideoVolume,
          isVideoMuted,
          setIsVideoMuted,
          loadedCurrentAttemptRef,
          extractedStreams,
          activeExtractedIdx,
          setActiveExtractedIdx,
          playAttemptStartedAtRef,
          resolveServerIdForStream,
          detailItemStorageKey,
          isPlayerLoading,
          setIsPlayerLoading,
          useDirectUrlFallback,
          setUseDirectUrlFallback,
          cleanupDirectVideoPlayer,
          activeSubtitlesList,
          activeIframeUrl,
          gotTimeSinceLoadRef,
          confirmedPlayingSinceLoadRef,
          userPausedIframeRef,
          setIframeLoadStamp,
          seekUnsupportedToast,
          controlMode,
          activeTrackCues,
          subtitleOffsetSec,
          setSubtitleOffsetSec,
          handleUserSeek,
          handleUserTogglePlay,
          handleToggleVideoMute,
          handleChangeVideoVolume,
          isSubtitleMenuOpen,
          setIsSubtitleMenuOpen,
          isLoadingSubtitles,
          loadingSubtitleIdx,
          handleUploadLocalSubtitle,
          handleRefreshSubtitlesForLanguages,
        }}
      />

      <ActorProfileModal
        selectedActor={selectedActor}
        isWatchingInGallery={isWatchingInGallery}
        tmdbKey={tmdbKey}
        currentLang={currentLang}
        onClose={() => setSelectedActor(null)}
        onSelectWork={(workId, mediaType) => {
          setSelectedActor(null);
          setActiveTab(mediaType === "tv" ? "series" : "movies");
          setSelectedItemId(workId, mediaType);
        }}
      />
    </div>,
    document.body,
  );
}
