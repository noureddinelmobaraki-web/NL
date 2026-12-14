import React, { useMemo, useRef, useState } from 'react';
import { CalendarRange, Check, ChevronDown } from 'lucide-react';
import {
  BATTLE_ERA_PRESETS,
  getBattleEraPresetById,
  type BattleEraPreset,
} from '../../data/battleEras';
import { BattleMenuPortal } from './BattleMenuPortal';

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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const activeEra = useMemo(() => getBattleEraPresetById(selectedEraId), [selectedEraId]);

  return (
    <div className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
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

      <BattleMenuPortal
        open={open}
        triggerRef={triggerRef}
        onClose={() => setOpen(false)}
        width={252}
        align="right"
        maxHeightPx={360}
      >
        <div
          role="listbox"
          aria-label="Select generation or decade"
          className="nl-mb-popover nl-mb-chrome-popover w-full max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-2 space-y-1"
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
      </BattleMenuPortal>
    </div>
  );
};
