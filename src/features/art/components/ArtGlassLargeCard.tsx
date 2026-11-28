import React, { memo, useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { ArtMuseumPiece } from '../types/art.types';
import { buildNlUrl } from '../../../utils/nlRouter';
import { SmartLink } from '../../../components/common/SmartLink';

export interface ArtGlassLargeCardProps {
  item: ArtMuseumPiece;
  onSelect: (item: ArtMuseumPiece) => void;
  priority?: boolean;
}

/**
 * Lightweight, memoized museum artwork card inside the virtualized 2-column grid.
 * Virtualized row mounting/unmounting handles offscreen memory reclamation with zero
 * per-card IntersectionObservers and zero layout shift.
 */
export const ArtGlassLargeCard: React.FC<ArtGlassLargeCardProps> = memo(
  ({ item, onSelect, priority = false }) => {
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
        </div>

        <div className="art-glass-large-card__caption">
          <h3 className="art-glass-large-card__title">{item.title}</h3>
        </div>
      </SmartLink>
    );
  },
);

ArtGlassLargeCard.displayName = 'ArtGlassLargeCard';
