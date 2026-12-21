/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useState } from 'react';
import { Bookmark, BookmarkCheck, Play, Star, Sparkles } from 'lucide-react';
import type { AnimeItem } from '../../types/anime.types';
import { buildNlUrl } from '../../../../utils/nlRouter';
import { SmartLink } from '../../../../components/common/SmartLink';

interface AnimeCardProps {
  item: AnimeItem;
  onSelect: (item: AnimeItem) => void;
  onQuickPlay?: (item: AnimeItem) => void;
  isWatchlisted?: boolean;
  onToggleWatchlist?: (item: AnimeItem) => void;
  compact?: boolean;
}

export const AnimeCard: React.FC<AnimeCardProps> = ({
  item,
  onSelect,
  onQuickPlay,
  isWatchlisted = false,
  onToggleWatchlist,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const displayTitle = item.titleAr || item.title;
  const routeItemId = String(item.malId || item.anilistId || item.id);
  const cardHref = buildNlUrl({ page: 'anime', itemId: routeItemId });
  const watchHref = buildNlUrl({ page: 'anime', itemId: routeItemId, watching: true });

  return (
    <div className="group relative flex flex-col rounded-2xl overflow-hidden bg-slate-900/65 border border-white/10 hover:border-red-500/45 transition-all duration-200 cursor-pointer focus-within:ring-2 focus-within:ring-red-500">
      <SmartLink
        href={cardHref}
        aria-label={displayTitle}
        onNavigate={() => onSelect(item)}
        className="absolute inset-0 z-10 rounded-2xl"
      />
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950">
        {!imgFailed && item.posterUrl ? (
          <img
            src={item.posterUrl}
            alt={displayTitle}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-slate-900 via-red-950/40 to-slate-950">
            <Sparkles size={28} className="text-red-400/70 mb-2" />
            <span className="text-xs font-semibold text-white/80 line-clamp-2">
              {displayTitle}
            </span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />

        {onToggleWatchlist && (
          <button
            type="button"
            data-compact-touch="true"
            data-no-min="true"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onToggleWatchlist(item);
            }}
            aria-pressed={isWatchlisted}
            aria-label={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
            className={`absolute top-2 right-2 z-30 w-7 h-7 rounded-full backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer shadow after:content-[''] after:absolute after:-inset-2 ${
              isWatchlisted
                ? 'bg-amber-500/80 border-amber-300/75 text-white opacity-100'
                : 'bg-black/60 hover:bg-black/80 border-white/25 text-white/85 hover:text-amber-200 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100'
            }`}
          >
            {isWatchlisted ? (
              <BookmarkCheck size={13} strokeWidth={2.3} />
            ) : (
              <Bookmark size={13} strokeWidth={2.1} />
            )}
          </button>
        )}

        {/* Hover Quick Play Button */}
        {onQuickPlay && (
          <SmartLink
            href={watchHref}
            onClick={(e) => e.stopPropagation()}
            onNavigate={() => onQuickPlay(item)}
            aria-label={`تشغيل ${displayTitle}`}
            className="absolute inset-0 z-20 m-auto w-12 h-12 rounded-full bg-red-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 [@media(hover:none)]:opacity-100 [@media(hover:none)]:scale-100 [@media(hover:none)]:inset-auto [@media(hover:none)]:top-2 [@media(hover:none)]:left-2 [@media(hover:none)]:m-0 [@media(hover:none)]:w-8 [@media(hover:none)]:h-8 after:content-[''] after:absolute after:-inset-2 transition-all duration-200 shadow-lg hover:bg-red-500 no-underline"
          >
            <Play size={18} className="fill-current ml-0.5" />
          </SmartLink>
        )}

        {/* Bottom Scrim Info */}
        <div className="absolute bottom-0 inset-x-0 p-3 flex flex-col gap-1">
          <h3
            className={`font-bold text-white leading-snug line-clamp-1 ${
              compact ? 'text-xs' : 'text-sm'
            }`}
          >
            {displayTitle}
          </h3>

          {/* Clean unboxed metadata with typographic separators */}
          <div className="flex items-center gap-1.5 text-[11px] text-slate-300/90 tabular-nums whitespace-nowrap overflow-hidden">
            <span className="inline-flex items-center gap-0.5 text-amber-400 font-semibold">
              <Star size={11} className="fill-current" />
              {item.score.toFixed(1)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{item.year}</span>
            <span aria-hidden="true">·</span>
            <span>
              {item.format === 'MOVIE'
                ? 'فيلم'
                : `${item.episodesCount || 12} حلقة`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-red-300 font-medium">
              {item.hasArabicDub ? 'مترجم / مدبلج' : 'Sub / Dub'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
