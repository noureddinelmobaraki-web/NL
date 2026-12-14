import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronDown } from 'lucide-react';
import {
  BATTLE_ERA_PRESETS,
  getBattleEraPresetById,
  type BattleEraPreset,
} from '../../data/battleEras';

export interface EraSelectorMenuProps {
  selectedEraId?: string | null;
  onSelect: (preset: BattleEraPreset) => void;
  fullWidth?: boolean;
}

export const EraSelectorMenu: React.FC<EraSelectorMenuProps> = ({
  selectedEraId,
  onSelect,
  fullWidth = false,
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeEra = useMemo(() => getBattleEraPresetById(selectedEraId), [selectedEraId]);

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
        aria-label={`Select generation or decade: ${activeEra.labelEn}`}
        className={`nl-mb-chrome-trigger inline-flex items-center justify-between gap-2 min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a] ${
          fullWidth ? 'w-full' : 'max-w-[152px]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <CalendarRange className="w-4 h-4 text-[#20627a] shrink-0" strokeWidth={1.9} aria-hidden="true" />
          <span className="truncate text-[#162736]">{activeEra.shortLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#466178] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Select generation or decade"
          className={`nl-mb-popover nl-mb-chrome-popover absolute left-0 sm:right-0 sm:left-auto ${
            openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
          } w-[244px] max-w-[calc(100vw-1.5rem)] max-h-[min(320px,46dvh)] overflow-y-auto overscroll-contain rounded-2xl p-2 space-y-1 z-[90]`}
        >
          {BATTLE_ERA_PRESETS.map((era) => {
            const isSelected = era.id === activeEra.id;
            const rangeLabel = era.yearFilter
              ? `${era.yearFilter.from}-${era.yearFilter.to}`
              : 'All-Time';
            return (
              <button
                key={era.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? 'true' : 'false'}
                onClick={() => {
                  onSelect(era);
                  setOpen(false);
                }}
                className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{era.labelEn}</div>
                  <div className="font-mono text-[10px] text-[#466178] tabular-nums">
                    {rangeLabel}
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
