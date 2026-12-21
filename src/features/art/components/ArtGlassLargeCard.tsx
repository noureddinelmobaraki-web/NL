import React, { memo, useEffect, useRef, useState } from 'react';
import { BookmarkSimple, ImageBroken } from '@phosphor-icons/react';
import type { ArtMuseumPiece } from '../types/art.types';
import { buildNlUrl } from '../../../utils/nlRouter';
import { SmartLink } from '../../../components/common/SmartLink';

export interface ArtGlassLargeCardProps {
  item: ArtMuseumPiece;
  onSelect: (item: ArtMuseumPiece) => void;
  priority?: boolean;
  isSaved?: boolean;
  onToggleSave?: (item: ArtMuseumPiece) => void;
}

/**
 * Gallery Zine Exhibition Poster Card inside the virtualized 2-column grid.
 * Features archival white matting, 3px ink border, crisp framed artwork,
 * tactile corner save action, and museum placard metadata strip.
 */
export const ArtGlassLargeCard: React.FC<ArtGlassLargeCardProps> = memo(
  ({ item, onSelect, priority = false, isSaved = false, onToggleSave }) => {
    const initialSrc = item.thumbnailUrl || item.imageUrl;
    const [currentSrc, setCurrentSrc] = useState(initialSrc);
    const [isLoaded, setIsLoaded] = useState(false);
    const [hasFailed, setHasFailed] = useState(false);
    const imgRef = useRef<HTMLImageElement | null>(null);

    useEffect(() => {
      setCurrentSrc(initialSrc);
      setHasFailed(false);
      setIsLoaded(false);
    }, [item.id, initialSrc]);

    useEffect(() => {
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        setIsLoaded(true);
      }
    }, [currentSrc]);

    const handleError = () => {
      if (currentSrc !== item.imageUrl && item.imageUrl) {
        setIsLoaded(false);
        setCurrentSrc(item.imageUrl);
        return;
      }
      setHasFailed(true);
    };

    const subtitleText = [item.artist, item.dateDisplay]
      .filter((part) => Boolean(part && part.trim()))
      .join(' · ');

    const sourceTag = (item.sourceLabel || item.source || 'Archive').trim();

    return (
      <SmartLink
        href={buildNlUrl({ page: 'art', itemId: item.id })}
        onNavigate={() => onSelect(item)}
        className="art-glass-large-card group h-full no-underline"
        aria-label={item.title}
      >
        <div className="art-glass-large-card__frame">
          {hasFailed ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#ECE6D6] text-[#44403C] px-4 text-center"
              aria-hidden="true"
            >
              <ImageBroken size={28} weight="duotone" className="text-[#111111]" />
              <span className="art-nb-mono text-[11px] font-bold uppercase tracking-wider line-clamp-1">
                {sourceTag}
              </span>
            </div>
          ) : (
            <img
              ref={imgRef}
              src={currentSrc}
              alt={item.title}
              loading={priority ? 'eager' : 'lazy'}
              fetchPriority={priority ? 'high' : 'auto'}
              decoding="async"
              onLoad={() => setIsLoaded(true)}
              onError={handleError}
              className={`art-glass-large-card__img ${
                isLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {onToggleSave && (
            <button
              type="button"
              data-compact-touch="true"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onToggleSave(item);
              }}
              aria-label={isSaved ? 'Remove artwork from saved' : 'Save artwork'}
              aria-pressed={isSaved}
              className={`absolute top-2 right-2 z-10 h-11 w-11 sm:h-9 sm:w-9 rounded-[5px] border-2 border-[#111111] flex items-center justify-center shadow-[2px_2px_0_0_#111111] transition-transform duration-100 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none cursor-pointer ${
                isSaved
                  ? 'bg-[#FFD23F] text-[#111111] opacity-100'
                  : 'bg-white text-[#111111] opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#FFD23F]'
              }`}
            >
              <BookmarkSimple size={17} weight={isSaved ? 'fill' : 'duotone'} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="art-glass-large-card__caption">
          <h3 className="art-glass-large-card__title">{item.title}</h3>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-[#44403C] truncate">
              {subtitleText || 'Public Museum Collection'}
            </span>
            <span
              className={`art-nb-mono shrink-0 max-w-[46%] truncate rounded-[4px] border-[1.5px] border-[#111111] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#111111] ${
                isSaved ? 'bg-[#FFD23F]' : 'bg-[#ECE6D6]'
              }`}
            >
              {sourceTag}
            </span>
          </div>
        </div>
      </SmartLink>
    );
  },
);

ArtGlassLargeCard.displayName = 'ArtGlassLargeCard';
