import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  Disc3,
  Flame,
  Globe,
  Guitar,
  Mic2,
  Music,
  Radio,
  Sparkles,
  Tv,
} from 'lucide-react';
import { BATTLE_GENRES, getBattleGenreById } from '../../data/battleGenres';

export interface GenreSelectorMenuProps {
  selectedGenreId: string;
  onSelect: (genreId: string) => void;
  fullWidth?: boolean;
}

function renderGenreIcon(iconName: string, className = 'w-4 h-4 shrink-0') {
  switch (iconName) {
    case 'Flame':
      return <Flame className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Sparkles':
      return <Sparkles className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Guitar':
      return <Guitar className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Mic2':
      return <Mic2 className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Radio':
      return <Radio className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Compass':
      return <Compass className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Globe':
      return <Globe className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Music':
      return <Music className={className} strokeWidth={1.9} aria-hidden="true" />;
    case 'Tv':
      return <Tv className={className} strokeWidth={1.9} aria-hidden="true" />;
    default:
      return <Disc3 className={className} strokeWidth={1.9} aria-hidden="true" />;
  }
}

export const GenreSelectorMenu: React.FC<GenreSelectorMenuProps> = ({
  selectedGenreId,
  onSelect,
  fullWidth = false,
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeGenre = useMemo(() => getBattleGenreById(selectedGenreId), [selectedGenreId]);

  const toggleOpen = (): void => {
    setOpen((prev) => {
      const next = !prev;
      if (next && rootRef.current && typeof window !== 'undefined') {
        const rect = rootRef.current.getBoundingClientRect();
        setOpenUpward(window.innerHeight - rect.bottom < 280);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select battle genre: ${activeGenre.labelEn}`}
        className={`nl-mb-chrome-trigger inline-flex items-center justify-between gap-2 min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a] ${
          fullWidth ? 'w-full' : 'max-w-[186px]'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="text-[#20627a] shrink-0">
            {renderGenreIcon(activeGenre.lucideIcon, 'w-4 h-4')}
          </span>
          <span className="truncate text-[#162736]">{activeGenre.labelEn}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#466178] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Select battle genre"
          className={`nl-mb-popover nl-mb-chrome-popover absolute left-0 ${
            openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
          } w-[268px] max-w-[calc(100vw-1.5rem)] max-h-[min(320px,46dvh)] overflow-y-auto overscroll-contain rounded-2xl p-2 space-y-1 z-[90]`}
        >
          {BATTLE_GENRES.map((genre) => {
            const isSelected = genre.id === activeGenre.id;
            return (
              <button
                key={genre.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? 'true' : 'false'}
                onClick={() => {
                  onSelect(genre.id);
                  setOpen(false);
                }}
                className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center border border-[#9cb0c5]/70 bg-white/80 shrink-0"
                    style={{ color: genre.accentHex }}
                  >
                    {renderGenreIcon(genre.lucideIcon, 'w-3.5 h-3.5')}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{genre.labelEn}</div>
                    <div className="text-[10px] text-[#466178] truncate">
                      {genre.subGenres.slice(0, 3).join(' · ')}
                    </div>
                  </div>
                </div>
                {isSelected ? (
                  <Check className="w-4 h-4 text-[#20627a] shrink-0" strokeWidth={2.2} aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};
