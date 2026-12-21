import React, { useMemo, useRef, useState } from 'react';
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
import { BattleMenuPortal } from './BattleMenuPortal';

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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const activeGenre = useMemo(() => getBattleGenreById(selectedGenreId), [selectedGenreId]);

  return (
    <div className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select battle genre: ${activeGenre.labelEn}`}
        className={`nl-mb-chrome-trigger inline-flex items-center justify-between gap-2 min-h-[44px] md:min-h-[42px] px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0] ${
          fullWidth ? 'w-full' : 'max-w-[186px]'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="text-[#C0C0C0] shrink-0">
            {renderGenreIcon(activeGenre.lucideIcon, 'w-4 h-4')}
          </span>
          <span className="truncate text-[#F5F5F5]">{activeGenre.labelEn}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#C0C0C0] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <BattleMenuPortal
        open={open}
        triggerRef={triggerRef}
        onClose={() => setOpen(false)}
        width={276}
        align="left"
        maxHeightPx={360}
      >
        <div className="nl-mb-popover nl-mb-chrome-popover w-full max-h-full overflow-hidden flex flex-col p-2">
          <div
            role="listbox"
            aria-label="Select battle genre"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1"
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
                  className="nl-mb-chrome-option w-full max-md:min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-md inline-flex items-center justify-center border border-[#C0C0C0]/25 bg-[#101013] text-[#F5F5F5] shrink-0">
                      {renderGenreIcon(genre.lucideIcon, 'w-3.5 h-3.5')}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5F5F5] truncate">{genre.labelEn}</div>
                      <div className="text-[10px] text-[#C0C0C0]/80 truncate">
                        {genre.subGenres.slice(0, 3).join(' · ')}
                      </div>
                    </div>
                  </div>
                  {isSelected ? (
                    <Check className="w-4 h-4 text-[#F5F5F5] shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </BattleMenuPortal>
    </div>
  );
};
