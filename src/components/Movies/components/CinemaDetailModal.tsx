/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useState } from "react";
import {
  Star,
  Film,
  Heart,
  Eye,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Globe2,
  Award,
  Users,
  User,
  Sparkles,
  Download,
  ExternalLink,
  LogIn,
  ListPlus,
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { useAuthActionsOptional } from "../../../context/AuthContext";
import { useBackToClose } from "../../../hooks/useBackToClose";
import { MediaReviewsSection } from "../../../features/cinema/community/MediaReviewsSection";
import { QuickLogSheet } from "../../../features/cinema/community/QuickLogSheet";
import type { ProfileDeepLinkCategory } from "../../../context/profileDeepLinkBus";
import { GlassVectorIcon } from "../../shared/icons";
import { EyeLoader } from "../EyeLoader";
import { ServerBranchesInline } from "../MovieSourcesModal";
import { CinemaDownloadTriggerButton } from "../../../features/cinemaDownload";
import { buildArchiveTorrentUrl } from "../../../services/archive/archiveUrlBuilder";
import { useFanartClearLogo } from "../../../services/fanartClient";
import { clockReset } from "../../../features/cinema/player/playbackClock";
import {
  TMDB_IMAGE_BASE,
  getPosterSrc_static,
  getBackdropSrc_static,
  MOVIE_ROW_SCROLL_STYLE,
  type Media,
  type CastMember,
  type CinemaItem,
} from "../moviesDataClient";
import { CinemaPlayerStage } from "./CinemaPlayerStage";
import { PinToRoomButton } from "../../../features/room/components/PinToRoomButton";
import { buildNlUrl } from "../../../utils/nlRouter";

interface CinemaDetailModalProps {
  selectedItemId: number | null;
  setSelectedItemId: (id: number | null, mediaType?: Media) => void;
  isWatchingInGallery: boolean;
  setIsWatchingInGallery: (v: boolean) => void;
  isLoadingDetails: boolean;
  detailedItem: CinemaItem | null;
  detailDialogRef: any;
  detailWatchTarget: any;
  detailServersOpen: boolean;
  setDetailServersOpen: (v: boolean) => void;
  startGalleryWatchSession: (idx?: number) => void;
  activeImdbId: string;
  showHeroTrailer: boolean;
  setShowHeroTrailer: (v: boolean) => void;
  setTrailerFallbackToYoutube: (v: boolean) => void;
  persistCurrentProgress: () => void;
  currentLang: string;
  t: any;
  user: any;
  has: (id: number, mediaType: "movie" | "tv", status: "favorite" | "watched" | "watchlist") => boolean;
  toggle: (id: number, mediaType: "movie" | "tv", status: "favorite" | "watched" | "watchlist", title?: string, posterPath?: string) => void | Promise<void>;
  handleSelectActor: (actor: CastMember) => void;
  playerStageProps: Omit<React.ComponentProps<typeof CinemaPlayerStage>, "detailedItem">;
}

export function CinemaDetailModal({
  selectedItemId,
  setSelectedItemId,
  isWatchingInGallery,
  setIsWatchingInGallery,
  isLoadingDetails,
  detailedItem,
  detailDialogRef,
  detailWatchTarget,
  detailServersOpen,
  setDetailServersOpen,
  startGalleryWatchSession,
  activeImdbId,
  showHeroTrailer,
  setShowHeroTrailer,
  setTrailerFallbackToYoutube,
  persistCurrentProgress,
  currentLang,
  t,
  user,
  has,
  toggle,
  handleSelectActor,
  playerStageProps,
}: CinemaDetailModalProps) {
  const auth = useAuthActionsOptional();
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const isStandardCinemaItem = Boolean(
    detailedItem && detailedItem.id > 0 && (!detailedItem.hub || detailedItem.hub === "movies"),
  );
  const { clearLogoUrl } = useFanartClearLogo({
    type: detailedItem?.mediaType === "tv" ? "tv" : "movie",
    id: detailedItem?.id ?? null,
    enabled: isStandardCinemaItem,
  });
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [detailedItem?.id, clearLogoUrl]);

  const activeClearLogo = clearLogoUrl && !logoFailed ? clearLogoUrl : null;

  // Level 2 Back (priority 20): Detail Modal -> Catalog Page
  useBackToClose(
    selectedItemId !== null,
    () => {
      persistCurrentProgress();
      setIsWatchingInGallery(false);
      setSelectedItemId(null);
    },
    { priority: 20, layerId: "nl-cinema-detail-modal" },
  );

  // Level 3 Back (priority 30): Active Player -> Detail Modal (stays on detail card)
  useBackToClose(
    selectedItemId !== null && isWatchingInGallery,
    () => {
      persistCurrentProgress();
      setIsWatchingInGallery(false);
    },
    { priority: 30, layerId: "nl-cinema-player-stage" },
  );

  return (
    <AnimatePresence>
      {selectedItemId !== null && (
        <div
          className={`nl-detail-wrap fixed inset-0 z-[10100] flex items-center justify-center p-2 sm:p-5 overflow-hidden ${
            isWatchingInGallery || showHeroTrailer ? "nl-detail-wrap--watching " : ""
          }${
            isWatchingInGallery
              ? "bg-black"
              : "bg-black/75 backdrop-blur-xl"
          }`}
        >
          <div
            onClick={() => {
              if (isWatchingInGallery) return;
              persistCurrentProgress();
              setSelectedItemId(null);
            }}
            className={`absolute inset-0 z-0 ${
              isWatchingInGallery ? "cursor-default" : "cursor-zoom-out"
            }`}
          />
          {isLoadingDetails || !detailedItem ? (
            <div className="relative z-10 flex items-center justify-center p-8">
              <EyeLoader />
            </div>
          ) : (
            <m.div
              ref={detailDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={detailedItem.title}
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 18 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className={`nl-detail-card lg-cinema-glass-modal relative w-full rounded-3xl z-10 overflow-hidden my-auto max-h-[94dvh] flex flex-col ${
                isWatchingInGallery
                  ? "nl-detail-card--theater"
                  : "max-w-4xl"
              }`}
            >
              <CinemaPlayerStage
                detailedItem={detailedItem}
                {...playerStageProps}
              />

              {!isWatchingInGallery && (
                <div className="p-5 sm:p-7 flex flex-col gap-5 overflow-y-auto overscroll-contain">
                  <div className="flex flex-col gap-3 pb-4 border-b border-white/12">
                    <div className="min-h-[4rem] sm:min-h-[5rem] flex items-center justify-between gap-3">
                      {activeClearLogo ? (
                        <img
                          src={activeClearLogo}
                          alt={detailedItem.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => setLogoFailed(true)}
                          className="max-h-16 sm:max-h-20 object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
                        />
                      ) : (
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                          {detailedItem.title}
                        </h3>
                      )}
                    </div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        {detailWatchTarget && (
                          <ServerBranchesInline
                            item={detailWatchTarget}
                            isOpen={detailServersOpen}
                            onToggle={() => {
                              setDetailServersOpen(true);
                              startGalleryWatchSession();
                            }}
                            onClose={() => setDetailServersOpen(false)}
                            buttonLabel={t("movies.meta.watchNow")}
                          />
                        )}

                        {(!detailedItem.hub || detailedItem.hub === "movies") && (
                          <CinemaDownloadTriggerButton
                            item={detailedItem}
                            imdbId={activeImdbId}
                            season={playerStageProps.selectedSeason}
                            episode={playerStageProps.selectedEpisode}
                            episodeTitle={
                              playerStageProps.seasonEpisodes.find(
                                (ep) => ep.episode_number === playerStageProps.selectedEpisode,
                              )?.name
                            }
                            currentLang={currentLang}
                          />
                        )}

                        {(detailedItem.hub === "cartoon" ||
                          detailedItem.hub === "noir" ||
                          detailedItem.hub === "commercials") &&
                          (() => {
                            const activeStream =
                              playerStageProps.extractedStreams[
                                playerStageProps.activeExtractedIdx
                              ] || playerStageProps.extractedStreams[0];
                            const archiveId = detailedItem.archiveIds?.[0];
                            const directMp4Url =
                              activeStream?.directUrl ||
                              detailedItem.directDownloadUrl ||
                              (archiveId
                                ? `https://archive.org/details/${encodeURIComponent(archiveId)}`
                                : "");
                            const torrentUrl =
                              detailedItem.torrentDownloadUrl ||
                              (archiveId ? buildArchiveTorrentUrl(archiveId) : "");
                            return (
                              <>
                                {directMp4Url && (
                                  <a
                                    href={directMp4Url}
                                    download
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="lg-cinema-action-pill py-2.5 px-4 text-xs sm:text-sm font-bold text-emerald-200 hover:text-white flex items-center gap-2 cursor-pointer"
                                  >
                                    <Download size={14} />
                                    <span>
                                      {currentLang === "ar"
                                        ? "تحميل مباشر MP4"
                                        : "Download MP4"}
                                    </span>
                                  </a>
                                )}
                                {torrentUrl && (
                                  <a
                                    href={torrentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="lg-cinema-action-pill py-2.5 px-3.5 text-xs font-bold text-amber-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Download size={13} />
                                    <span>.Torrent</span>
                                  </a>
                                )}
                              </>
                            );
                          })()}

                        {detailedItem.hub === "anime" &&
                          (() => {
                            const activeStream =
                              playerStageProps.extractedStreams[
                                playerStageProps.activeExtractedIdx
                              ] || playerStageProps.extractedStreams[0];
                            const epUrl =
                              activeStream?.directUrl ||
                              detailedItem.directDownloadUrl ||
                              playerStageProps.activeGallerySource?.url ||
                              "";
                            if (!epUrl) return null;
                            return (
                              <a
                                href={epUrl}
                                download
                                target="_blank"
                                rel="noopener noreferrer"
                                className="lg-cinema-action-pill py-2.5 px-4 text-xs sm:text-sm font-bold text-sky-200 hover:text-white flex items-center gap-2 cursor-pointer"
                              >
                                <Download size={14} />
                                <span>
                                  Download S{playerStageProps.selectedSeason}:E
                                  {playerStageProps.selectedEpisode}
                                </span>
                              </a>
                            );
                          })()}

                        {(activeImdbId || detailedItem.trailerKey) && !detailServersOpen && (
                          <button
                            type="button"
                            data-nl-action="cinema.watch-trailer"
                            onClick={() => {
                              if (showHeroTrailer) {
                                setShowHeroTrailer(false);
                                setTrailerFallbackToYoutube(false);
                              } else {
                                persistCurrentProgress();
                                setIsWatchingInGallery(false);
                                clockReset("manual");
                                setTrailerFallbackToYoutube(!activeImdbId);
                                setShowHeroTrailer(true);
                              }
                            }}
                            className={`lg-cinema-action-pill py-2.5 px-4 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer ${
                              showHeroTrailer
                                ? "!bg-white/25 !border-white/50 text-white"
                                : "text-white/90"
                            }`}
                          >
                            <Film size={14} />
                            <span>
                              {showHeroTrailer
                                ? currentLang === "ar"
                                  ? "عرض الملصق"
                                  : "Show Backdrop"
                                : currentLang === "ar"
                                  ? "التريلر الرسمي"
                                  : "Official Trailer"}
                            </span>
                          </button>
                        )}
                      </div>

                      {detailedItem && (() => {
                        const pinToRoomButton = (
                          <PinToRoomButton
                            variant="cinema"
                            meta={{
                              kind:
                                (detailedItem.hub || playerStageProps.hub) === "anime"
                                  ? "anime"
                                  : detailedItem.mediaType === "tv"
                                    ? "series"
                                    : "movie",
                              sourceId: String(detailedItem.id),
                              title: detailedItem.title,
                              originalTitle:
                                detailedItem.originalTitle &&
                                detailedItem.originalTitle !== detailedItem.title
                                  ? detailedItem.originalTitle
                                  : undefined,
                              posterUrl: getPosterSrc_static(
                                detailedItem.posterPath,
                                detailedItem.trailerKey,
                                detailedItem.backdropPath,
                              ),
                              logoUrl: activeClearLogo || undefined,
                              backdropUrl: getBackdropSrc_static(
                                detailedItem.backdropPath,
                                detailedItem.trailerKey,
                                detailedItem.posterPath,
                              ),
                              rating: detailedItem.rating || undefined,
                              year: detailedItem.year ? String(detailedItem.year) : undefined,
                              overview: detailedItem.overview || undefined,
                              genres: detailedItem.genreNames?.length ? detailedItem.genreNames : undefined,
                              routeUrl:
                                (detailedItem.hub || playerStageProps.hub) === "anime"
                                  ? buildNlUrl({ page: "anime", itemId: String(detailedItem.id) })
                                  : buildNlUrl({
                                      page: "cinema",
                                      cinemaTab: detailedItem.mediaType === "tv" ? "series" : "movies",
                                      itemId: String(detailedItem.id),
                                    }),
                            }}
                          />
                        );

                        return (
                          <div className="flex items-center gap-2 flex-wrap">
                            {user ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggle(
                                      detailedItem.id,
                                      detailedItem.mediaType,
                                      "watchlist",
                                      detailedItem.title,
                                      detailedItem.posterPath,
                                    )
                                  }
                                  aria-pressed={has(detailedItem.id, detailedItem.mediaType, "watchlist")}
                                  aria-label={
                                    has(detailedItem.id, detailedItem.mediaType, "watchlist")
                                      ? currentLang === "ar"
                                        ? "في قائمتي"
                                        : "In Watchlist"
                                      : currentLang === "ar"
                                        ? "للمشاهدة لاحقاً"
                                        : "Watchlist"
                                  }
                                  className={[
                                    "lg-cinema-action-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full",
                                    "text-xs font-extrabold border transition-all duration-200 cursor-pointer backdrop-blur-md",
                                    has(detailedItem.id, detailedItem.mediaType, "watchlist")
                                      ? "!bg-amber-500/35 !border-amber-300/65 text-amber-100 shadow-md"
                                      : "bg-white/8 border-white/20 text-white/85 hover:border-amber-400/55 hover:text-amber-200",
                                  ].join(" ")}
                                >
                                  {has(detailedItem.id, detailedItem.mediaType, "watchlist") ? (
                                    <BookmarkCheck size={14} strokeWidth={2.2} className="text-amber-300" />
                                  ) : (
                                    <Bookmark size={14} strokeWidth={2} />
                                  )}
                                  <span>
                                    {has(detailedItem.id, detailedItem.mediaType, "watchlist")
                                      ? currentLang === "ar"
                                        ? "في قائمتي"
                                        : "In Watchlist"
                                      : currentLang === "ar"
                                        ? "للمشاهدة لاحقاً"
                                        : "Watchlist"}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    toggle(
                                      detailedItem.id,
                                      detailedItem.mediaType,
                                      "favorite",
                                      detailedItem.title,
                                      detailedItem.posterPath,
                                    )
                                  }
                                  aria-pressed={has(detailedItem.id, detailedItem.mediaType, "favorite")}
                                  aria-label="Add to favorites"
                                  className={[
                                    "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full",
                                    "text-xs font-bold border transition-all duration-200 cursor-pointer backdrop-blur-md",
                                    has(detailedItem.id, detailedItem.mediaType, "favorite")
                                      ? "bg-rose-600/40 border-rose-400/60 text-white shadow-md"
                                      : "bg-white/6 border-white/15 text-white/75 hover:border-rose-400/50 hover:text-rose-200",
                                  ].join(" ")}
                                >
                                  <Heart
                                    size={13}
                                    strokeWidth={2}
                                    fill={has(detailedItem.id, detailedItem.mediaType, "favorite") ? "currentColor" : "none"}
                                  />
                                  <span>{currentLang === "ar" ? "مفضل" : "Favorite"}</span>
                                </button>

                                {pinToRoomButton}

                                <button
                                  type="button"
                                  onClick={() =>
                                    toggle(
                                      detailedItem.id,
                                      detailedItem.mediaType,
                                      "watched",
                                      detailedItem.title,
                                      detailedItem.posterPath,
                                    )
                                  }
                                  aria-pressed={has(detailedItem.id, detailedItem.mediaType, "watched")}
                                  aria-label="Mark as watched"
                                  className={[
                                    "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full",
                                    "text-xs font-bold border transition-all duration-200 cursor-pointer backdrop-blur-md",
                                    has(detailedItem.id, detailedItem.mediaType, "watched")
                                      ? "bg-emerald-600/40 border-emerald-400/60 text-white shadow-md"
                                      : "bg-white/6 border-white/15 text-white/75 hover:border-emerald-400/50 hover:text-emerald-200",
                                  ].join(" ")}
                                >
                                  <Eye
                                    size={13}
                                    strokeWidth={2}
                                    fill={has(detailedItem.id, detailedItem.mediaType, "watched") ? "currentColor" : "none"}
                                  />
                                  <span>{currentLang === "ar" ? "تمت مشاهدته" : "Watched"}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setQuickLogOpen(true)}
                                  aria-label="Log to diary or add to custom list"
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition-all duration-200 cursor-pointer backdrop-blur-md bg-amber-400/15 border-amber-300/45 text-amber-100 hover:bg-amber-400/25 hover:border-amber-300/70"
                                >
                                  <ListPlus size={13} strokeWidth={2} />
                                  <span>{currentLang === "ar" ? "+ سجل / قائمة" : "+ Log / List"}</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => auth?.openAuthModal()}
                                  className="lg-cinema-action-pill inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white/85 hover:text-white border border-white/20 cursor-pointer backdrop-blur-md"
                                >
                                  <LogIn size={13} className="text-amber-300" />
                                  <span>
                                    {currentLang === "ar"
                                      ? "سجل الدخول لحفظ في قائمتي"
                                      : "Sign in to save to Watchlist"}
                                  </span>
                                </button>

                                {pinToRoomButton}
                              </>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-6 flex flex-col gap-4">
                      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col gap-2.5">
                        <h4 className="text-[11px] font-bold text-white/60 uppercase tracking-widest">
                          {currentLang === "ar" ? "القصة والملخص" : "Storyline"}
                        </h4>
                        <p className="text-xs sm:text-sm text-white/90 leading-relaxed select-text">
                          {detailedItem.overview}
                        </p>
                      </div>

                      {detailedItem.genreNames.length > 0 && (
                        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col gap-2.5">
                          <h4 className="text-[11px] font-bold text-white/60 uppercase tracking-widest">
                            {t("movies.genres") || (currentLang === "ar" ? "التصنيفات" : "Genres")}
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {detailedItem.genreNames.map((g, i) => (
                              <span
                                key={i}
                                className="text-[11px] font-bold px-3.5 py-1 bg-white/10 border border-white/22 rounded-full text-white/95 shadow-sm"
                              >
                                {g}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        {detailedItem.releaseDate && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold flex items-center gap-1">
                              <Calendar size={11} />
                              {currentLang === "ar" ? "تاريخ الإصدار" : "Release Date"}
                            </span>
                            <span className="font-extrabold text-white/95">{detailedItem.releaseDate}</span>
                          </div>
                        )}

                        {detailedItem.status && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold flex items-center gap-1">
                              <Sparkles size={11} />
                              {currentLang === "ar" ? "الحالة" : "Status"}
                            </span>
                            <span className="font-extrabold text-emerald-300">{detailedItem.status}</span>
                          </div>
                        )}

                        {detailedItem.originalLanguage && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold flex items-center gap-1">
                              <Globe2 size={11} />
                              {currentLang === "ar" ? "اللغة الأصلية" : "Language"}
                            </span>
                            <span className="font-extrabold text-white/95">{detailedItem.originalLanguage}</span>
                          </div>
                        )}

                        {detailedItem.voteCount !== undefined && detailedItem.voteCount > 0 && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold flex items-center gap-1">
                              <Award size={11} />
                              {currentLang === "ar" ? "عدد التقييمات" : "Votes"}
                            </span>
                            <span className="font-extrabold text-amber-300">
                              {detailedItem.voteCount.toLocaleString()}
                            </span>
                          </div>
                        )}

                        {detailedItem.rottenTomatoes && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold">
                              {t("movies.meta.rottenTomatoes", "Rotten Tomatoes")}
                            </span>
                            <span className="font-extrabold text-rose-300">
                              {detailedItem.rottenTomatoes}
                            </span>
                          </div>
                        )}

                        {detailedItem.metascore && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold">
                              {t("movies.meta.metascore", "Metacritic")}
                            </span>
                            <span className="font-extrabold text-emerald-300">
                              {detailedItem.metascore}/100
                            </span>
                          </div>
                        )}

                        {detailedItem.boxOffice && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[10px] text-white/55 font-bold">
                              {t("movies.meta.boxOffice", "Box Office")}
                            </span>
                            <span className="font-extrabold text-amber-200">
                              {detailedItem.boxOffice}
                            </span>
                          </div>
                        )}

                        {detailedItem.awards && (
                          <div className="flex flex-col gap-0.5 col-span-2 sm:col-span-3">
                            <span className="text-[10px] text-white/55 font-bold flex items-center gap-1">
                              <Award size={11} />
                              {t("movies.meta.awards", "Awards")}
                            </span>
                            <span className="font-extrabold text-white/95">
                              {detailedItem.awards}
                            </span>
                          </div>
                        )}

                        {detailedItem.directors && detailedItem.directors.length > 0 && (
                          <div className="flex flex-col gap-0.5 col-span-2">
                            <span className="text-[10px] text-white/55 font-bold">
                              {detailedItem.mediaType === "tv"
                                ? currentLang === "ar"
                                  ? "صناع العمل"
                                  : "Created By"
                                : currentLang === "ar"
                                  ? "الإخراج"
                                  : "Director"}
                            </span>
                            <span className="font-extrabold text-white/95 truncate">
                              {detailedItem.directors.join(" • ")}
                            </span>
                          </div>
                        )}

                         {detailedItem.productionCompanies && detailedItem.productionCompanies.length > 0 && (
                           <div className="flex flex-col gap-1 col-span-2 sm:col-span-3 pt-1 border-t border-white/10">
                             <span className="text-[10px] text-white/55 font-bold">
                               {currentLang === "ar" ? "شركات وشبكات الإنتاج" : "Production & Networks"}
                             </span>
                             <div className="flex flex-wrap items-center gap-1.5">
                               {detailedItem.productionCompanies.map((p) => (
                                 <span
                                   key={p.id || p.name}
                                   className="px-2.5 py-0.5 rounded-full bg-white/8 border border-white/15 text-[10.5px] font-bold text-white/85"
                                 >
                                   {p.name}
                                 </span>
                               ))}
                             </div>
                           </div>
                         )}

                         {(detailedItem.usageRights || detailedItem.licenseUrl) && (
                           <div className="flex flex-col gap-1 col-span-2 sm:col-span-3 pt-1 border-t border-white/10">
                             <span className="text-[10px] text-white/55 font-bold">
                               {currentLang === "ar" ? "الترخيص والحقوق" : "Archival License"}
                             </span>
                             <div className="flex flex-wrap items-center gap-2">
                               {detailedItem.usageRights && (
                                 <span className="text-[11px] font-bold text-emerald-300">
                                   {detailedItem.usageRights}
                                 </span>
                               )}
                               {detailedItem.licenseUrl && (
                                 <a
                                   href={detailedItem.licenseUrl}
                                   target="_blank"
                                   rel="noopener noreferrer"
                                   className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:underline"
                                 >
                                   <span>License Details</span>
                                   <ExternalLink size={11} />
                                 </a>
                               )}
                             </div>
                           </div>
                         )}
                       </div>
                    </div>

                    <div className="lg:col-span-6 p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-bold text-white/70 uppercase tracking-widest flex items-center gap-1.5">
                          <Users size={13} className="text-rose-400" />
                          <span>{t("movies.cast") || (currentLang === "ar" ? "طاقم التمثيل" : "Top Cast")}</span>
                        </h4>
                        <span className="text-[10px] text-sky-300/90 font-semibold">
                          {currentLang === "ar" ? "اضغط على الممثل لعرض بطاقته وأعماله" : "Click any actor for bio & works"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {detailedItem.cast.slice(0, 9).map((actor, idx) => (
                          <button
                            key={actor.id || idx}
                            type="button"
                            onClick={() => handleSelectActor(actor)}
                            className="lg-cinema-cast-pill flex items-center gap-2.5 p-2 rounded-2xl text-start cursor-pointer group"
                          >
                            <div className="w-11 h-11 rounded-full bg-white/10 overflow-hidden border border-white/30 flex-shrink-0 shadow-md group-hover:scale-105 transition-transform">
                              {actor.profilePath ? (
                                <img
                                  src={actor.profilePath.startsWith("http") ? actor.profilePath : `${TMDB_IMAGE_BASE}/w185${actor.profilePath}`}
                                  width={44}
                                  height={44}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover select-none pointer-events-none"
                                  alt={actor.name}
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <GlassVectorIcon icon={User} theme="cosmic" size={16} badge={false} />
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="text-[11px] font-extrabold text-white group-hover:text-rose-200 transition-colors truncate">
                                {actor.name}
                              </span>
                              {actor.character && (
                                <span className="text-[9.5px] text-white/60 truncate">
                                  {actor.character}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {detailedItem.similar && detailedItem.similar.length > 0 && (
                    <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
                      <h4 className="text-xs font-extrabold text-white/80 uppercase tracking-wider">
                        {currentLang === "ar" ? "أعمال مشابهة قد تعجبك" : "Similar Titles You May Like"}
                      </h4>
                      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none" style={MOVIE_ROW_SCROLL_STYLE}>
                        {detailedItem.similar.slice(0, 8).map((sim) => (
                          <button
                            key={sim.id}
                            type="button"
                            data-nl-card="movie"
                            data-nl-title={sim.title}
                            onClick={() => {
                              setShowHeroTrailer(false);
                              setSelectedItemId(sim.id, sim.mediaType);
                            }}
                            className="nl-poster relative w-[110px] sm:w-[126px] aspect-[2/3] flex-shrink-0 overflow-hidden cursor-pointer text-start group"
                          >
                            <img
                              src={getPosterSrc_static(sim.posterPath, sim.trailerKey, sim.backdropPath)}
                              alt={sim.title}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <span className="nl-poster__sheen" />
                            {sim.rating > 0 && (
                              <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full bg-black/65 border border-white/20 text-[9px] font-extrabold text-amber-400 flex items-center gap-0.5">
                                <Star size={8} className="fill-current" />
                                {sim.rating.toFixed(1)}
                              </span>
                            )}
                            <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
                              <p className="text-[10px] font-bold text-white truncate">{sim.title}</p>
                              <p className="text-[8.5px] text-white/65">{sim.year}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <MediaReviewsSection
                    hub={detailedItem.hub || playerStageProps.hub || "movies"}
                    itemId={detailedItem.id}
                    mediaType={detailedItem.mediaType}
                    currentLang={currentLang}
                  />
                  <QuickLogSheet
                    open={quickLogOpen}
                    onClose={() => setQuickLogOpen(false)}
                    item={{
                      category: ((): ProfileDeepLinkCategory => {
                        const h = detailedItem.hub || playerStageProps.hub;
                        if (h === "anime") return "anime";
                        if (h === "cartoon") return "cartoon";
                        if (h === "noir") return "noir";
                        return detailedItem.mediaType === "tv" ? "series" : "movies";
                      })(),
                      itemId: String(detailedItem.id),
                      title: detailedItem.title,
                      subtitle: detailedItem.year ? String(detailedItem.year) : undefined,
                      coverUrl: detailedItem.posterPath || undefined,
                      metadata: {
                        media_type: detailedItem.mediaType,
                        hub: detailedItem.hub || playerStageProps.hub || "movies",
                      },
                    }}
                  />
                </div>
              )}
            </m.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
