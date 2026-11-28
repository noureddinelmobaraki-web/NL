import type React from "react";
import { useEffect, useRef } from "react";
import type { CinemaItem, Media } from "../moviesDataClient";
import { parseNlLocation, syncCleanUrl } from "../../../utils/nlRouter";

export interface UseCinemaDeepLinkArgs {
  selectedItemId: number | null;
  selectedMediaType: Media | null;
  detailedItem: CinemaItem | null;
  activeTab: "movies" | "series";
  setActiveTab: React.Dispatch<React.SetStateAction<"movies" | "series">>;
  selectedSeason: number;
  selectedEpisode: number;
  isWatchingInGallery: boolean;
  setSelectedItemId: (id: number | null, mediaType?: Media) => void;
  deepLinkSeRef: React.MutableRefObject<{
    itemId: number;
    s?: number;
    e?: number;
  } | null>;
  autoStartWatchRef: React.MutableRefObject<boolean>;
}

export function useCinemaDeepLink({
  selectedItemId,
  selectedMediaType,
  detailedItem,
  activeTab,
  setActiveTab,
  selectedSeason,
  selectedEpisode,
  isWatchingInGallery,
  setSelectedItemId,
  deepLinkSeRef,
  autoStartWatchRef,
}: UseCinemaDeepLinkArgs): void {
  const hydratedRef = useRef(false);

  // Hydrate deep-link route (/NL/movies/:id(/watch) or /NL/series/:id/s/:s/e/:e(/watch) or legacy ?id=&type=)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const parsed = parseNlLocation();
      if (parsed.page === "cinema" && parsed.itemId) {
        const idNum = Number(parsed.itemId);
        if (Number.isFinite(idNum) && idNum > 0) {
          const mediaType: Media = parsed.cinemaTab === "series" ? "tv" : "movie";
          if (mediaType === "tv" && (parsed.season || parsed.episode)) {
            deepLinkSeRef.current = {
              itemId: idNum,
              s: parsed.season && parsed.season > 0 ? parsed.season : 1,
              e: parsed.episode && parsed.episode > 0 ? parsed.episode : 1,
            };
          }
          if (parsed.watching) {
            autoStartWatchRef.current = true;
          }
          setActiveTab(mediaType === "tv" ? "series" : "movies");
          setSelectedItemId(idNum, mediaType);
        }
      }
    } catch {
      // ignore URL errors
    } finally {
      hydratedRef.current = true;
    }
  }, [autoStartWatchRef, deepLinkSeRef, setActiveTab, setSelectedItemId]);

  // Synchronize canonical clean URL while preserving window.history.state sentinel IDs
  useEffect(() => {
    if (typeof window === "undefined" || !hydratedRef.current) return;
    if (selectedItemId !== null) {
      const effType: Media =
        detailedItem?.mediaType ??
        selectedMediaType ??
        (activeTab === "series" ? "tv" : "movie");
      syncCleanUrl(
        {
          page: "cinema",
          cinemaTab: effType === "tv" ? "series" : "movies",
          itemId: String(selectedItemId),
          season: effType === "tv" ? selectedSeason : undefined,
          episode: effType === "tv" ? selectedEpisode : undefined,
          watching: isWatchingInGallery,
        },
        "replace",
      );
    } else {
      syncCleanUrl(
        {
          page: "cinema",
          cinemaTab: activeTab,
        },
        "replace",
      );
    }
  }, [
    selectedItemId,
    selectedMediaType,
    detailedItem?.mediaType,
    activeTab,
    selectedSeason,
    selectedEpisode,
    isWatchingInGallery,
  ]);
}
