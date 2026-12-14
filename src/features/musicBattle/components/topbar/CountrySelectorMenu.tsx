import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search, Star, X } from 'lucide-react';
import { filterBattleCountries } from '../../data/countryRegistry';
import type { AtlasManifest } from '../../services/musicAtlasClient';
import type { BattleCountryEntry, BattleRegion } from '../../types/battleTypes';
import { CountryFlagBadge } from '../common/CountryFlagBadge';

export interface CountrySelectorMenuProps {
  countries: readonly BattleCountryEntry[];
  selectedCode: string;
  onSelect: (code: string) => void;
  atlasManifest?: AtlasManifest | null;
}

const REGION_OPTIONS: readonly { id: BattleRegion; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'MENA', label: 'MENA' },
  { id: 'EUROPE', label: 'Europe' },
  { id: 'AMERICAS', label: 'Americas' },
  { id: 'AFRICA', label: 'Africa' },
  { id: 'ASIA_OCEANIA', label: 'Asia' },
];

export const CountrySelectorMenu: React.FC<CountrySelectorMenuProps> = ({
  countries,
  selectedCode,
  onSelect,
  atlasManifest = null,
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<BattleRegion>('ALL');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  const selectedCountry = useMemo(
    () =>
      countries.find((item) => item.code === selectedCode) ?? {
        code: 'ALL',
        nameEn: 'Global Arena',
        nameAr: 'الساحة العالمية',
      },
    [countries, selectedCode],
  );

  const filteredCountries = useMemo(
    () => filterBattleCountries(countries, query, region),
    [countries, query, region],
  );

  const pinnedCountries = useMemo(
    () =>
      !query.trim() && region === 'ALL'
        ? filteredCountries.filter((c) => c.isPinned)
        : [],
    [filteredCountries, query, region],
  );

  const restCountries = useMemo(() => {
    if (pinnedCountries.length === 0) return filteredCountries;
    const pinnedSet = new Set(pinnedCountries.map((c) => c.code));
    return filteredCountries.filter((c) => !pinnedSet.has(c.code));
  }, [filteredCountries, pinnedCountries]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const handlePointerDown = (event: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const renderCountryRow = (country: BattleCountryEntry) => {
    const isSelected = country.code === selectedCode;
    const atlasStats =
      country.code === 'ALL'
        ? atlasManifest?.global
        : atlasManifest?.countries?.[country.code];

    return (
      <button
        key={country.code}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          onSelect(country.code);
          setOpen(false);
        }}
        className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer"
        data-selected={isSelected ? 'true' : 'false'}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CountryFlagBadge code={country.code} size="md" label={country.nameEn} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold truncate">{country.nameEn}</span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#21394e]/10 text-[#20627a] shrink-0">
                {country.code}
              </span>
            </div>
            <div className="text-[11px] text-[#466178] truncate">
              {country.nameAr}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {atlasStats && atlasStats.artists > 0 ? (
            <span
              title={`${atlasStats.artists} verified artists · ${atlasStats.tracks} tracks`}
              className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#20627a]/12 text-[#20627a] border border-[#20627a]/25 tabular-nums"
            >
              {atlasStats.artists}A
            </span>
          ) : null}
          {isSelected ? (
            <Check className="w-4 h-4 text-[#20627a] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          ) : null}
        </div>
      </button>
    );
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Select country: ${selectedCountry.nameEn}`}
        className="nl-mb-chrome-trigger inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
      >
        <CountryFlagBadge code={selectedCountry.code} size="sm" label={selectedCountry.nameEn} />
        <span className="font-mono font-bold text-[#20627a] text-xs">
          {selectedCountry.code}
        </span>
        <span className="hidden sm:inline max-w-[118px] truncate text-[#162736]">
          {selectedCountry.nameEn}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#466178] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Select battle market"
          className={`nl-mb-popover nl-mb-chrome-popover absolute left-0 sm:right-0 sm:left-auto ${
            openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
          } w-[320px] max-w-[calc(100vw-1.5rem)] max-h-[min(320px,46dvh)] overflow-y-auto overscroll-contain rounded-2xl p-3 z-[90]`}
        >
          <div className="relative mb-2.5">
            <Search
              className="w-3.5 h-3.5 text-[#466178] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country, Arabic name, or ISO..."
              className="w-full h-9 pl-8 pr-8 rounded-xl bg-white border border-[#9cb0c5] text-xs text-[#162736] placeholder:text-[#5d778f] focus:outline-none focus:border-[#20627a]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear country search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#466178] hover:text-[#162736] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1 mb-2.5" role="group" aria-label="Filter by region">
            {REGION_OPTIONS.map((item) => {
              const active = region === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRegion(item.id)}
                  data-active={active ? 'true' : 'false'}
                  className="nl-mb-chrome-chip px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            role="listbox"
            aria-label="Countries"
            className="max-h-[min(196px,28dvh)] overflow-y-auto overscroll-contain space-y-1 pr-0.5"
          >
            {filteredCountries.length === 0 ? (
              <div className="text-xs text-[#466178] text-center py-6 flex flex-col items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#20627a]" aria-hidden="true" />
                <span>No matching countries found.</span>
              </div>
            ) : (
              <>
                {pinnedCountries.length > 0 ? (
                  <div className="space-y-1 pb-2 mb-1.5 border-b border-[#9cb0c5]/60">
                    <div className="flex items-center gap-1 px-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#466178]">
                      <Star className="w-3 h-3 text-[#20627a]" aria-hidden="true" />
                      <span>Featured Arenas</span>
                    </div>
                    {pinnedCountries.map(renderCountryRow)}
                  </div>
                ) : null}
                {restCountries.map(renderCountryRow)}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
