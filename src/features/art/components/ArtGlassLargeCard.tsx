import React, { memo, useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, ImageOff } from 'lucide-react';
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
 * Lightweight, memoized museum artwork card inside the virtualized 2-column grid.
 * Virtualized row mounting/unmounting handles offscreen memory reclamation with zero
 * per-card IntersectionObservers and zero layout shift.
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

    return (
      <SmartLink
        href={buildNlUrl({ page: 'art', itemId: item.id })}
        onNavigate={() => onSelect(item)}
        className="art-glass-large-card group h-full no-underline"
        aria-label={item.title}
      >
        <div className="art-glass-large-card__frame bg-white/[0.04]">
          {hasFailed ? (
            <div
              className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-900/75 to-slate-800/60 text-white/45 px-4 text-center"
              aria-hidden="true"
            >
              <ImageOff className="w-7 h-7 opacity-70" />
              <span className="text-[11px] font-medium tracking-wide line-clamp-1">
                {item.sourceLabel}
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
              className={`art-glass-large-card__img transition-opacity duration-200 ${
                isLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          <span className="lg-main-glass__sheen pointer-events-none" />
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
              className={`absolute top-2.5 right-2.5 z-10 h-8 w-8 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer ${
                isSaved
                  ? 'bg-amber-400/25 border-amber-300/60 text-amber-300 opacity-100 shadow-md'
                  : 'bg-black/45 border-white/25 text-white/85 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/70 hover:text-white'
              }`}
            >
              {isSaved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            </button>
          )}
        </div>

        <div className="art-glass-large-card__caption">
          <h3 className="art-glass-large-card__title">{item.title}</h3>
        </div>
      </SmartLink>
    );
  },
);

ArtGlassLargeCard.displayName = 'ArtGlassLargeCard';
