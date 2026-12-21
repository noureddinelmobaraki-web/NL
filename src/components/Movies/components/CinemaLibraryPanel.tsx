/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared 3-Tab Liquid Glass `My Library` Panel (`Watchlist` · `Favorites` · `Watched`)
 * used across Movies, Series, Anime, and Cartoon hubs.
 */

import { useMemo, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Heart,
  Tv,
  X,
} from "lucide-react";
import { useBackToClose } from "../../../hooks/useBackToClose";
import { getPosterSrc_static } from "../moviesDataClient";

export type CinemaLibraryTabId = "watchlist" | "favorite" | "watched";

export interface CinemaLibraryRecord {
  tmdb_id: number;
  media_type: "movie" | "tv";
  hub?: string;
  status: string;
  title?: string;
  poster_path?: string;
}

export interface CinemaLibraryPanelProps<T extends CinemaLibraryRecord> {
  hub: "movies" | "anime" | "cartoon";
  currentLang: string;
  watchlistItems: T[];
  favoriteItems: T[];
  watchedItems: T[];
  onOpenItem: (rec: T) => void;
  onRemoveItem: (rec: T, status: CinemaLibraryTabId) => void;
  onBack: () => void;
  containerClassName?: string;
}

export function CinemaLibraryPanel<T extends CinemaLibraryRecord>({
  hub,
  currentLang,
  watchlistItems,
  favoriteItems,
  watchedItems,
  onOpenItem,
  onRemoveItem,
  onBack,
  containerClassName = "pt-24 px-4 sm:px-10 pb-24 relative z-20",
}: CinemaLibraryPanelProps<T>) {
  const isAr = currentLang === "ar";
  const [activeTab, setActiveTab] = useState<CinemaLibraryTabId>(() => {
    if (watchlistItems.length > 0) return "watchlist";
    if (favoriteItems.length > 0) return "favorite";
    if (watchedItems.length > 0) return "watched";
    return "watchlist";
  });

  useBackToClose(true, onBack, {
    priority: 22,
    layerId: `cinema-library-${hub}`,
  });

  const tabs = useMemo(
    () => [
      {
        id: "watchlist" as const,
        label: isAr ? "قائمة المشاهدة" : "Watchlist",
        count: watchlistItems.length,
        icon: <Bookmark size={14} className="shrink-0" />,
        activeClass:
          "bg-amber-400/20 border-amber-300/60 text-amber-100 shadow-[0_6px_18px_rgba(251,191,36,0.18)]",
      },
      {
        id: "favorite" as const,
        label: isAr ? "المفضلة" : "Favorites",
        count: favoriteItems.length,
        icon: <Heart size={14} className="shrink-0" />,
        activeClass:
          "bg-rose-500/22 border-rose-300/60 text-rose-100 shadow-[0_6px_18px_rgba(244,63,94,0.2)]",
      },
      {
        id: "watched" as const,
        label: isAr ? "تمت مشاهدتها" : "Watched",
        count: watchedItems.length,
        icon: <Eye size={14} className="shrink-0" />,
        activeClass:
          "bg-emerald-500/22 border-emerald-300/60 text-emerald-100 shadow-[0_6px_18px_rgba(16,185,129,0.2)]",
      },
    ],
    [isAr, watchlistItems.length, favoriteItems.length, watchedItems.length],
  );

  const activeItems = useMemo(() => {
    if (activeTab === "favorite") return favoriteItems;
    if (activeTab === "watched") return watchedItems;
    return watchlistItems;
  }, [activeTab, watchlistItems, favoriteItems, watchedItems]);

  const titleText =
    hub === "anime"
      ? isAr
        ? "مكتبة الأنمي"
        : "My Anime Library"
      : hub === "cartoon"
        ? isAr
          ? "مكتبة الكرتون"
          : "My Cartoon Library"
        : isAr
          ? "مكتبتي"
          : "My Library";

  const emptyMessage = useMemo(() => {
    if (activeTab === "favorite") {
      return isAr
        ? "لا توجد أعمال مفضلة محفوظة حتى الآن."
        : "No favorites saved yet.";
    }
    if (activeTab === "watched") {
      return isAr
        ? "لم تقم بتمييز أي أعمال كمشاهدة بعد."
        : "No titles marked as watched yet.";
    }
    return isAr
      ? "لا توجد أعمال في قائمة المشاهدة حتى الآن."
      : "Your watchlist is empty.";
  }, [activeTab, isAr]);

  const resolveBadgeLabel = (rec: T): string => {
    if (hub === "anime") return isAr ? "أنمي" : "Anime";
    if (hub === "cartoon") return isAr ? "كرتون" : "Cartoon";
    return rec.media_type === "tv"
      ? isAr
        ? "مسلسل"
        : "Series"
      : isAr
        ? "فيلم"
        : "Movie";
  };

  return (
    <main className={containerClassName}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="lg-cinema-action-pill px-4 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isAr ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            <span>{isAr ? "رجوع" : "Back"}</span>
          </button>
          <div className="text-base sm:text-xl font-black text-white flex items-center gap-2">
            <Bookmark size={18} className="text-amber-400 fill-current shrink-0" />
            <span>{titleText}</span>
          </div>
        </div>

        {/* 3-Tab Liquid Glass Segmented Switcher */}
        <div
          role="tablist"
          aria-label={titleText}
          className="inline-flex items-center gap-1.5 p-1 rounded-full bg-white/[0.06] border border-white/15 backdrop-blur-xl overflow-x-auto max-w-full scrollbar-none"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-compact-touch="true"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? tab.activeClass
                    : "bg-transparent border-transparent text-white/70 hover:text-white hover:bg-white/[0.08]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-black tabular-nums inline-flex items-center justify-center ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-white/10 text-white/65"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Poster Grid or Empty State */}
      {activeItems.length === 0 ? (
        <div className="w-full py-20 flex flex-col items-center gap-3 text-center text-white/55 lg-cinema-glass-modal rounded-3xl p-10 max-w-md mx-auto">
          {activeTab === "favorite" ? (
            <Heart size={30} className="text-rose-300/75" />
          ) : activeTab === "watched" ? (
            <Eye size={30} className="text-emerald-300/75" />
          ) : (
            <Bookmark size={30} className="text-amber-300/75" />
          )}
          <span className="font-semibold text-sm">{emptyMessage}</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
          {activeItems.map((rec) => {
            const title = rec.title || `#${rec.tmdb_id}`;
            return (
              <div
                key={`${activeTab}-${rec.tmdb_id}-${rec.media_type}`}
                className="relative group flex justify-center"
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={title}
                  onClick={() => onOpenItem(rec)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenItem(rec);
                    }
                  }}
                  className="nl-poster relative w-[135px] sm:w-[160px] md:w-[175px] aspect-[2/3] cursor-pointer select-none flex-shrink-0"
                >
                  <div className="nl-poster__sheen" />
                  {rec.poster_path ? (
                    <img
                      src={getPosterSrc_static(rec.poster_path)}
                      alt={title}
                      loading="lazy"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/40">
                      {hub === "cartoon" ? <Tv size={28} /> : <Film size={28} />}
                    </div>
                  )}

                  <span className="absolute top-2 inset-inline-start-2 text-[9px] font-black px-2 py-0.5 rounded-full bg-black/65 border border-white/20 backdrop-blur-md text-white">
                    {resolveBadgeLabel(rec)}
                  </span>

                  <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
                    <p className="text-[11px] font-bold text-white truncate">
                      {title}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-compact-touch="true"
                  data-no-min="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(rec, activeTab);
                  }}
                  aria-label={
                    isAr ? "إزالة من القائمة" : `Remove ${title}`
                  }
                  title={isAr ? "إزالة" : "Remove"}
                  className="absolute top-2 inset-inline-end-4 w-7 h-7 grid place-items-center rounded-full bg-black/75 border border-white/25 text-white opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 transition hover:bg-rose-600 cursor-pointer z-20 after:content-[''] after:absolute after:-inset-2"
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
