import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import type HlsType from "hls.js";
import { useAuthSession } from "../../../context/AuthContext";
import { useMovieItems } from "../../../features/account/useMovieItems";
import { useDeviceType } from "../../../hooks/useDeviceType";
import { useFocusTrap } from "../../../hooks/useFocusTrap";
import { normLang } from "../../../utils/lang";
import { PUBLIC_TMDB_KEY } from "../../../config/publicKeys";
import {
  useResolvedImdbSources,
  type PlaySource,
} from "../MovieSourcesModal";
import type { ExtractedVideoStream } from "../../../services/videoExtractor";
import {
  bindVideoElementToClock,
  useClockState,
} from "../../../features/cinema/player/playbackClock";
import {
  getProgress,
  type CinemaHubId,
} from "../../../features/cinema/progress/progressStore";
import type { Media, CastMember, CinemaItem } from "../moviesDataClient";
import { useCinemaSubtitles } from "./useCinemaSubtitles";
import { useHeroTrailer } from "./useHeroTrailer";
import { useServerFailover } from "./useServerFailover";
import { useStreamExtractor } from "./useStreamExtractor";
import { usePlayerBridgeSync } from "./usePlayerBridgeSync";
import { historyLayerManager } from "../../../context/historyLayerManager";
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from "../../../context/profileDeepLinkBus";
import { parseNlLocation, syncCleanUrl } from "../../../utils/nlRouter";
import { trackVaultActivity } from "../../../features/universalVault/vaultActivityQueue";

export interface UseStandaloneCinemaControllerOptions {
  items: CinemaItem[];
  hub?: CinemaHubId;
  onBeforeStartWatchSession?: (item: CinemaItem) => Promise<void>;
  customSourcesBuilder?: (
    item: CinemaItem,
    season: number,
    episode: number
  ) => PlaySource[];
  customEpisodesBuilder?: (
    item: CinemaItem,
    season: number
  ) => Promise<Array<{ episode_number: number; name: string }>> | Array<{ episode_number: number; name: string }>;
}

export function useStandaloneCinemaController({
  items,
  hub = "movies",
  onBeforeStartWatchSession,
  customSourcesBuilder,
  customEpisodesBuilder,
}: UseStandaloneCinemaControllerOptions) {
  const { t, i18n } = useTranslation();
  const { isMobile, isTablet } = useDeviceType();
  const isTouch = isMobile || isTablet;
  const currentLang = normLang(i18n.resolvedLanguage || i18n.language);
  const tmdbKey = import.meta.env.VITE_TMDB_API_KEY || PUBLIC_TMDB_KEY;
  const { user } = useAuthSession();
  const {
    has,
    toggle,
    items: movieItems,
    watchlistCount,
    favoriteCount,
    watchedCount,
  } = useMovieItems(hub);

  const [detailServersOpen, setDetailServersOpen] = useState(false);
  const [selectedItemId, setSelectedItemIdState] = useState<number | null>(null);
  const [detailedItem, setDetailedItem] = useState<CinemaItem | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isWatchingInGallery, setIsWatchingInGallery] = useState(false);
  const [activeGalleryServerIdx, setActiveGalleryServerIdx] = useState(0);
  const [isPlayerLoading, setIsPlayerLoading] = useState(false);
  const [allServersFailed, setAllServersFailed] = useState(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [extractedStreams, setExtractedStreams] = useState<ExtractedVideoStream[]>([]);
  const [activeExtractedIdx, setActiveExtractedIdx] = useState(0);
  const [useDirectUrlFallback, setUseDirectUrlFallback] = useState(false);
  const [playerRenderMode, setPlayerRenderMode] = useState<
    "extracting" | "direct" | "clean-embed" | "iframe"
  >("extracting");

  const clockState = useClockState();
  const [videoVolume, setVideoVolume] = useState(1);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isControlsVisible, setIsControlsVisible] = useState(true);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [isFullSeasonEmbed, setIsFullSeasonEmbed] = useState(false);
  const [seasonEpisodes, setSeasonEpisodes] = useState<
    Array<{ episode_number: number; name: string }>
  >([]);
  const [loadingSeasonEpisodes, setLoadingSeasonEpisodes] = useState(false);
  const [activeHoverId, setActiveHoverId] = useState<number | null>(null);
  const [selectedActor, setSelectedActor] = useState<CastMember | null>(null);

  const galleryStageRef = useRef<HTMLDivElement | null>(null);
  const playerIframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<HlsType | null>(null);
  const attemptTokenRef = useRef(0);
  const playAttemptStartedAtRef = useRef<number>(0);
  const failoverQueueRef = useRef<number[]>([]);
  const failoverStepRef = useRef(0);
  const loadedCurrentAttemptRef = useRef(false);
  const appliedInitialSeekRef = useRef(false);

  const detailDialogRef = useFocusTrap(selectedItemId !== null && !!detailedItem);

  const pendingDeepLinkRef = useRef<{
    itemId: string;
    episode?: number;
    watching?: boolean;
    fallbackTitle?: string;
    fallbackCover?: string;
    fallbackMediaType?: Media;
  } | null>(null);
  const deepLinkHydratedRef = useRef(false);

  if (!deepLinkHydratedRef.current) {
    deepLinkHydratedRef.current = true;
    if (hub === "anime" || hub === "cartoon" || hub === "noir") {
      const busTarget = consumePendingDeepLink(hub);
      if (busTarget?.itemId) {
        pendingDeepLinkRef.current = {
          itemId: busTarget.itemId,
          fallbackTitle: busTarget.title,
          fallbackCover: busTarget.coverUrl,
          fallbackMediaType:
            busTarget.metadata?.media_type === "movie" ? "movie" : "tv",
        };
      } else {
        const parsed = parseNlLocation();
        if (parsed.page === hub && parsed.itemId) {
          pendingDeepLinkRef.current = {
            itemId: parsed.itemId,
            episode: parsed.episode,
            watching: parsed.watching,
          };
        }
      }
    }
  }

  const setSelectedItemId = useCallback(
    (id: number | null, mediaType?: Media) => {
      if (id === null) {
        setSelectedItemIdState(null);
        setDetailedItem(null);
        setIsWatchingInGallery(false);
        return;
      }
      setSelectedItemIdState(id);
      let found = items.find((it) => it.id === id) || null;
      if (!found) {
        const saved = movieItems.find((m) => m.tmdb_id === id);
        if (saved) {
          found = {
            id: saved.tmdb_id,
            hub,
            mediaType: mediaType || saved.media_type || "tv",
            title: saved.title || "Untitled",
            overview: "",
            posterPath: saved.poster_path || "",
            backdropPath: saved.poster_path || "",
            year: "",
            rating: 0,
            genreIds: [],
            genreNames: [],
            trailerKey: "",
            cast: [],
            similar: [],
          };
        }
      }
      setDetailedItem(found);
      setIsLoadingDetails(false);
      setSelectedSeason(1);
      setSelectedEpisode(1);
    },
    [items, movieItems, hub]
  );

  // Upgrade fallback watchlist item once full catalog metadata loads
  useEffect(() => {
    if (selectedItemId === null || items.length === 0) return;
    const rich = items.find((it) => it.id === selectedItemId);
    if (rich && detailedItem && !detailedItem.overview && rich.overview) {
      setDetailedItem(rich);
    }
  }, [items, selectedItemId, detailedItem]);

  useEffect(() => {
    if (!detailedItem) return;
    const tool =
      hub === "anime"
        ? "anime"
        : hub === "cartoon"
          ? "cartoon"
          : hub === "noir"
            ? "noir"
            : "cinema";
    trackVaultActivity({
      domain: "cinema",
      tool,
      action: isWatchingInGallery ? `watch_${tool}` : `open_${tool}`,
      title: detailedItem.title,
      itemId: `${detailedItem.mediaType}_${detailedItem.id}`,
      meta: {
        hub,
        season: selectedSeason,
        episode: selectedEpisode,
      },
      user,
    });
  }, [
    detailedItem?.id,
    detailedItem?.mediaType,
    detailedItem?.title,
    hub,
    isWatchingInGallery,
    selectedSeason,
    selectedEpisode,
    user,
  ]);

  const applyStandaloneBusTarget = useCallback(
    (target: PendingDeepLinkTarget) => {
      const targetNum = Number(target.itemId);
      const matched =
        items.find(
          (it) =>
            (Number.isFinite(targetNum) && it.id === targetNum) ||
            String(it.id) === target.itemId ||
            String(it.malId || "") === target.itemId ||
            String(it.anilistId || "") === target.itemId ||
            it.archiveIds?.includes(target.itemId),
        ) || null;

      if (matched) {
        pendingDeepLinkRef.current = null;
        setSelectedItemIdState(matched.id);
        setDetailedItem(matched);
        setIsLoadingDetails(false);
        return;
      }

      const fallbackMedia: Media =
        target.metadata?.media_type === "movie" || hub === "noir" ? "movie" : "tv";
      if (Number.isFinite(targetNum) && targetNum > 0 && target.title) {
        pendingDeepLinkRef.current = {
          itemId: target.itemId,
          fallbackTitle: target.title,
          fallbackCover: target.coverUrl,
          fallbackMediaType: fallbackMedia,
        };
        setSelectedItemIdState(targetNum);
        setDetailedItem({
          id: targetNum,
          hub,
          mediaType: fallbackMedia,
          title: target.title,
          overview: "",
          posterPath: target.coverUrl || "",
          backdropPath: target.coverUrl || "",
          year: "",
          rating: 0,
          genreIds: [],
          genreNames: [],
          trailerKey: "",
          cast: [],
          similar: [],
        });
        setIsLoadingDetails(false);
        return;
      }

      pendingDeepLinkRef.current = {
        itemId: target.itemId,
        fallbackTitle: target.title,
        fallbackCover: target.coverUrl,
        fallbackMediaType: fallbackMedia,
      };
    },
    [items, hub],
  );

  useEffect(() => {
    if (hub !== "anime" && hub !== "cartoon" && hub !== "noir") return undefined;
    return subscribeDeepLink((target) => {
      if (target.category !== hub) return;
      consumePendingDeepLink(hub);
      applyStandaloneBusTarget(target);
    });
  }, [hub, applyStandaloneBusTarget]);

  // Hydrate deep-linked item once items arrive (or open immediately with fallback metadata)
  useEffect(() => {
    const pending = pendingDeepLinkRef.current;
    if (!pending) return;
    const targetNum = Number(pending.itemId);
    const matched =
      items.find(
        (it) =>
          (Number.isFinite(targetNum) && it.id === targetNum) ||
          String(it.id) === pending.itemId ||
          String(it.malId || "") === pending.itemId ||
          String(it.anilistId || "") === pending.itemId ||
          it.archiveIds?.includes(pending.itemId),
      ) || null;
    if (matched) {
      pendingDeepLinkRef.current = null;
      setSelectedItemIdState(matched.id);
      setDetailedItem(matched);
      setIsLoadingDetails(false);
      if (pending.episode && pending.episode > 0) {
        setSelectedEpisode(pending.episode);
      }
      if (pending.watching) {
        setIsPlayerLoading(true);
        setIsWatchingInGallery(true);
      }
      return;
    }
    if (
      selectedItemId === null &&
      Number.isFinite(targetNum) &&
      targetNum > 0 &&
      pending.fallbackTitle
    ) {
      setSelectedItemIdState(targetNum);
      setDetailedItem({
        id: targetNum,
        hub,
        mediaType: pending.fallbackMediaType || (hub === "noir" ? "movie" : "tv"),
        title: pending.fallbackTitle,
        overview: "",
        posterPath: pending.fallbackCover || "",
        backdropPath: pending.fallbackCover || "",
        year: "",
        rating: 0,
        genreIds: [],
        genreNames: [],
        trailerKey: "",
        cast: [],
        similar: [],
      });
      setIsLoadingDetails(false);
    }
  }, [items, hub, selectedItemId]);

  // Keep clean canonical URL synchronized (/NL/anime/:id(/e/:ep)(/watch), /NL/cartoon/..., /NL/noir/...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (hub !== "anime" && hub !== "cartoon" && hub !== "noir") return;
    if (pendingDeepLinkRef.current) return; // Don't clobber deep-link before items hydrate
    if (selectedItemId !== null) {
      syncCleanUrl(
        {
          page: hub,
          itemId: String(selectedItemId),
          episode: hub === "noir" ? undefined : selectedEpisode,
          watching: isWatchingInGallery,
        },
        "replace",
      );
    } else {
      syncCleanUrl({ page: hub }, "replace");
    }
  }, [hub, selectedItemId, selectedEpisode, isWatchingInGallery]);

  useEffect(() => {
    if (!detailedItem) {
      setSeasonEpisodes([]);
      return;
    }
    let cancelled = false;
    if (customEpisodesBuilder) {
      setLoadingSeasonEpisodes(true);
      Promise.resolve(customEpisodesBuilder(detailedItem, selectedSeason))
        .then((eps) => {
          if (!cancelled) setSeasonEpisodes(eps);
        })
        .finally(() => {
          if (!cancelled) setLoadingSeasonEpisodes(false);
        });
    } else {
      const count = Math.max(1, Math.min(50, detailedItem.episodes || 12));
      setSeasonEpisodes(
        Array.from({ length: count }, (_, idx) => ({
          episode_number: idx + 1,
          name: `Episode ${idx + 1}`,
        }))
      );
    }
    return () => {
      cancelled = true;
    };
  }, [detailedItem, selectedSeason, customEpisodesBuilder]);

  const resumeStartAtSec = useMemo(() => {
    if (!detailedItem) return undefined;
    const saved = getProgress(
      detailedItem.mediaType,
      detailedItem.id,
      detailedItem.hub || hub,
    );
    return saved && saved.time > 5 ? saved.time : undefined;
  }, [detailedItem, hub]);

  const detailWatchTarget = useMemo(() => {
    if (!detailedItem) return null;
    return {
      id: detailedItem.id,
      mediaType: detailedItem.mediaType,
      title: detailedItem.title,
      imdbId: detailedItem.imdbId,
      backdropPath: detailedItem.backdropPath,
      posterPath: detailedItem.posterPath,
      season: selectedSeason,
      episode: selectedEpisode,
      fullSeason: isFullSeasonEmbed,
      startAt: resumeStartAtSec,
    };
  }, [detailedItem, selectedSeason, selectedEpisode, isFullSeasonEmbed, resumeStartAtSec]);

  const { sources: basePlaySources, resolvedImdbId } = useResolvedImdbSources(
    detailWatchTarget,
    Boolean(detailedItem) && !customSourcesBuilder,
  );

  const detailPlaySources = useMemo(() => {
    if (!detailedItem) return [];
    if (customSourcesBuilder) {
      return customSourcesBuilder(detailedItem, selectedSeason, selectedEpisode);
    }
    return basePlaySources;
  }, [
    detailedItem,
    selectedSeason,
    selectedEpisode,
    customSourcesBuilder,
    basePlaySources,
  ]);

  const activeImdbId = resolvedImdbId || detailedItem?.imdbId || "";
  const slideshowSlides = useMemo(() => items.slice(0, 8), [items]);

  const heroTrailer = useHeroTrailer({
    activeTab: "series",
    slideshowSlidesLength: slideshowSlides.length,
    selectedItemId,
    isWatchingInGallery,
    detailedItem,
    activeImdbId,
  });

  const subtitles = useCinemaSubtitles({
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
  const [embedSeekStartAtSec, setEmbedSeekStartAtSec] = useState<number | null>(null);
  const [workerBridgeRevision, setWorkerBridgeRevision] = useState(0);
  const [seekUnsupportedToast, setSeekUnsupportedToast] = useState(false);

  const detailItemStorageKey = detailedItem
    ? `${hub}_${detailedItem.mediaType}_${detailedItem.id}`
    : "";

  const resolveServerIdForStream = useCallback(
    (_stream?: ExtractedVideoStream | null): string =>
      activeGallerySource?.id || detailPlaySources[0]?.id || "server-1",
    [detailPlaySources, activeGallerySource]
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
    setWorkerBridgeSubtitles: subtitles.setWorkerBridgeSubtitles,
    extractedStreams,
    setExtractedStreams,
    activeExtractedIdx,
    setActiveExtractedIdx,
    hlsInstanceRef,
    videoElementRef,
    setExternalSubtitles: subtitles.setExternalSubtitles,
    externalSubtitlesRef: subtitles.externalSubtitlesRef,
    setIsVideoMuted,
    resolveServerIdForStream,
  });

  const { startGalleryWatchSession: rawStartGalleryWatchSession } = useServerFailover({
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
    setShowHeroTrailer: heroTrailer.setShowHeroTrailer,
    setIsSubtitleMenuOpen: subtitles.setIsSubtitleMenuOpen,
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
    disableSpeedSort: hub !== "movies",
  });

  const startGalleryWatchSession = useCallback(
    (explicitServerIdx?: number) => {
      if (onBeforeStartWatchSession && detailedItem) {
        setIsPlayerLoading(true);
        setIsWatchingInGallery(true);
        void onBeforeStartWatchSession(detailedItem)
          .catch(() => {})
          .finally(() => {
            if (customSourcesBuilder) {
              detailPlaySourcesRef.current = customSourcesBuilder(
                detailedItem,
                selectedSeason,
                selectedEpisode,
              );
            }
            rawStartGalleryWatchSession(explicitServerIdx);
          });
        return;
      }
      rawStartGalleryWatchSession(explicitServerIdx);
    },
    [
      onBeforeStartWatchSession,
      detailedItem,
      customSourcesBuilder,
      selectedSeason,
      selectedEpisode,
      rawStartGalleryWatchSession,
    ],
  );

  const bridge = usePlayerBridgeSync({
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
    setWorkerBridgeSubtitles: subtitles.setWorkerBridgeSubtitles,
    showSeekUnsupportedToast: () => setSeekUnsupportedToast(true),
    hub,
  });

  useEffect(() => {
    const v = videoElementRef.current;
    if (!isWatchingInGallery || playerRenderMode !== "direct" || !v) return undefined;
    return bindVideoElementToClock(v);
  }, [isWatchingInGallery, playerRenderMode, extractedStreams, activeExtractedIdx]);

  const handleQuickWatch = useCallback(
    async (item: CinemaItem) => {
      setSelectedItemId(item.id, item.mediaType);
      setIsPlayerLoading(true);
      setIsWatchingInGallery(true);
      if (onBeforeStartWatchSession) {
        try {
          await onBeforeStartWatchSession(item);
        } catch {
          // continue to start session
        }
      }
      if (customSourcesBuilder) {
        detailPlaySourcesRef.current = customSourcesBuilder(
          item,
          1,
          1,
        );
      }
      setTimeout(() => rawStartGalleryWatchSession(0), 60);
    },
    [
      setSelectedItemId,
      onBeforeStartWatchSession,
      customSourcesBuilder,
      rawStartGalleryWatchSession,
    ]
  );

  // Step-by-step Escape handling for standalone cinema hubs (Anime, Cartoon, Noir)
  useEffect(() => {
    if (selectedItemId === null) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.fullscreenElement) return;
      if (isCssFullscreen) {
        setIsCssFullscreen(false);
      } else if (historyLayerManager.hasActiveLayerAbove(30)) {
        return;
      } else if (isWatchingInGallery) {
        bridge.persistCurrentProgress();
        setIsWatchingInGallery(false);
      } else if (selectedActor) {
        setSelectedActor(null);
      } else {
        bridge.persistCurrentProgress();
        setSelectedItemId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    selectedItemId,
    isCssFullscreen,
    isWatchingInGallery,
    selectedActor,
    bridge,
    setSelectedItemId,
  ]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const fsElem = doc.fullscreenElement || doc.webkitFullscreenElement;
      const active = Boolean(fsElem);
      setIsNativeFullscreen(active);
      if (!active) {
        setIsCssFullscreen(false);
        try {
          const orientation = (screen as Screen & {
            orientation?: { unlock?: () => void };
          })?.orientation;
          orientation?.unlock?.();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  const handleToggleGalleryFullscreen = useCallback(async () => {
    const stage = galleryStageRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
      | null;
    const video = videoElementRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };

    const isCurrentlyNativeFs = Boolean(
      doc.fullscreenElement || doc.webkitFullscreenElement,
    );

    if (isCurrentlyNativeFs || isCssFullscreen) {
      try {
        if (doc.exitFullscreen && doc.fullscreenElement) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen && doc.webkitFullscreenElement) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // ignore
      }
      try {
        const orientation = (screen as Screen & {
          orientation?: { unlock?: () => void };
        })?.orientation;
        orientation?.unlock?.();
      } catch {
        // ignore
      }
      setIsCssFullscreen(false);
      return;
    }

    let enteredNative = false;
    try {
      if (stage?.requestFullscreen) {
        await stage.requestFullscreen();
        enteredNative = true;
      } else if (stage?.webkitRequestFullscreen) {
        await stage.webkitRequestFullscreen();
        enteredNative = true;
      } else if (
        playerRenderMode === "direct" &&
        typeof video?.webkitEnterFullscreen === "function"
      ) {
        video.webkitEnterFullscreen();
        enteredNative = true;
      }
    } catch {
      enteredNative = false;
    }

    if (!enteredNative) {
      setIsCssFullscreen(true);
    }

    try {
      const orientation = (screen as Screen & {
        orientation?: { lock?: (mode: string) => Promise<void> };
      })?.orientation;
      if (orientation?.lock) {
        await orientation.lock("landscape");
      }
    } catch {
      // Orientation lock optional on desktop / iOS Safari
    }
  }, [isCssFullscreen, playerRenderMode]);

  const controlsHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bumpControlsVisibility = useCallback(() => {
    setIsControlsVisible(true);
    if (controlsHideTimerRef.current) {
      clearTimeout(controlsHideTimerRef.current);
      controlsHideTimerRef.current = null;
    }
    if (
      (isWatchingInGallery || heroTrailer.showHeroTrailer) &&
      !subtitles.isSubtitleMenuOpen
    ) {
      controlsHideTimerRef.current = setTimeout(() => {
        setIsControlsVisible(false);
      }, 2500);
    }
  }, [
    isWatchingInGallery,
    heroTrailer.showHeroTrailer,
    subtitles.isSubtitleMenuOpen,
  ]);

  useEffect(() => {
    if (
      (!isWatchingInGallery && !heroTrailer.showHeroTrailer) ||
      subtitles.isSubtitleMenuOpen
    ) {
      setIsControlsVisible(true);
      if (controlsHideTimerRef.current) {
        clearTimeout(controlsHideTimerRef.current);
        controlsHideTimerRef.current = null;
      }
      return undefined;
    }
    bumpControlsVisibility();
    const onGlobalActivity = () => bumpControlsVisibility();
    window.addEventListener("mousemove", onGlobalActivity, { passive: true });
    window.addEventListener("touchstart", onGlobalActivity, { passive: true });
    window.addEventListener("keydown", onGlobalActivity);
    return () => {
      window.removeEventListener("mousemove", onGlobalActivity);
      window.removeEventListener("touchstart", onGlobalActivity);
      window.removeEventListener("keydown", onGlobalActivity);
      if (controlsHideTimerRef.current) {
        clearTimeout(controlsHideTimerRef.current);
        controlsHideTimerRef.current = null;
      }
    };
  }, [
    isWatchingInGallery,
    heroTrailer.showHeroTrailer,
    subtitles.isSubtitleMenuOpen,
    bumpControlsVisibility,
  ]);

  const handleToggleVideoPlay = useCallback(() => {
    const v = videoElementRef.current;
    if (v && playerRenderMode === "direct") {
      if (v.paused) void v.play().catch(() => {});
      else v.pause();
    }
  }, [playerRenderMode]);

  const handleToggleVideoMute = useCallback(() => {
    const v = videoElementRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsVideoMuted(v.muted);
  }, []);

  const handleChangeVideoVolume = useCallback((nextVolume: number) => {
    const v = videoElementRef.current;
    const clamped = Math.max(0, Math.min(1, nextVolume));
    setVideoVolume(clamped);
    if (v) {
      v.volume = clamped;
      v.muted = clamped === 0;
      setIsVideoMuted(v.muted);
    }
  }, []);

  return {
    t,
    currentLang,
    tmdbKey,
    isMobile,
    isTouch,
    user,
    has,
    toggle,
    movieItems,
    watchlistCount,
    favoriteCount,
    watchedCount,
    slideshowSlides,
    heroTrailer,
    selectedItemId,
    setSelectedItemId,
    detailedItem,
    isLoadingDetails,
    detailDialogRef,
    detailWatchTarget,
    detailServersOpen,
    setDetailServersOpen,
    startGalleryWatchSession,
    activeImdbId,
    isWatchingInGallery,
    setIsWatchingInGallery,
    activeHoverId,
    setActiveHoverId,
    selectedActor,
    setSelectedActor,
    handleQuickWatch,
    persistCurrentProgress: bridge.persistCurrentProgress,
    playerStageProps: {
      hub,
      isWatchingInGallery,
      setIsWatchingInGallery,
      activeGallerySource,
      detailPlaySources,
      activeGalleryServerIdx,
      showHeroTrailer: heroTrailer.showHeroTrailer,
      setShowHeroTrailer: heroTrailer.setShowHeroTrailer,
      trailerFallbackToYoutube: heroTrailer.trailerFallbackToYoutube,
      setTrailerFallbackToYoutube: heroTrailer.setTrailerFallbackToYoutube,
      resolvedTrailer: heroTrailer.resolvedTrailer,
      setImdbTrailerLoaded: heroTrailer.setImdbTrailerLoaded,
      activeImdbId,
      bumpControlsVisibility,
      isControlsVisible,
      currentLang,
      t,
      persistCurrentProgress: bridge.persistCurrentProgress,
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
      setWorkerBridgeSubtitles: subtitles.setWorkerBridgeSubtitles,
      playerIframeRef,
      videoElementRef,
      galleryStageRef,
      isCssFullscreen,
      setIsCssFullscreen,
      isAnyFullscreen: isCssFullscreen || isNativeFullscreen,
      handleToggleGalleryFullscreen,
      setSelectedItemId,
      allServersFailed,
      playerRenderMode,
      setPlayerRenderMode,
      handleToggleVideoPlay,
      appliedInitialSeekRef,
      detailWatchTarget,
      syncVideoTextTracks: subtitles.syncVideoTextTracks,
      activeSubtitleIdx: subtitles.activeSubtitleIdx,
      setActiveSubtitleIdx: subtitles.setActiveSubtitleIdx,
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
      activeSubtitlesList: subtitles.activeSubtitlesList,
      activeIframeUrl: bridge.activeIframeUrl,
      gotTimeSinceLoadRef,
      confirmedPlayingSinceLoadRef,
      userPausedIframeRef,
      setIframeLoadStamp,
      seekUnsupportedToast,
      controlMode: bridge.controlMode,
      activeTrackCues: subtitles.activeTrackCues,
      subtitleOffsetSec: subtitles.subtitleOffsetSec,
      setSubtitleOffsetSec: subtitles.setSubtitleOffsetSec,
      handleUserSeek: bridge.handleUserSeek,
      handleUserTogglePlay: bridge.handleUserTogglePlay,
      handleToggleVideoMute,
      handleChangeVideoVolume,
      isSubtitleMenuOpen: subtitles.isSubtitleMenuOpen,
      setIsSubtitleMenuOpen: subtitles.setIsSubtitleMenuOpen,
      isLoadingSubtitles: subtitles.isLoadingSubtitles,
      loadingSubtitleIdx: subtitles.loadingSubtitleIdx,
      handleUploadLocalSubtitle: subtitles.handleUploadLocalSubtitle,
      handleRefreshSubtitlesForLanguages: subtitles.handleRefreshSubtitlesForLanguages,
    },
  };
}
