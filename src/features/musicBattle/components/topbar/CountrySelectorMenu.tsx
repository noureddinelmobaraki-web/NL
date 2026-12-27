import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search, Star, X } from 'lucide-react';
import { filterBattleCountries } from '../../data/countryRegistry';
import { computeAtlasGlobalTotals, type AtlasManifest } from '../../services/musicAtlasClient';
import type { BattleCountryEntry, BattleRegion } from '../../types/battleTypes';
import { CountryFlagBadge } from '../common/CountryFlagBadge';
import { BattleMenuPortal } from './BattleMenuPortal';

export interface CountrySelectorMenuProps {
  countries: readonly BattleCountryEntry[];
  selectedCode: string;
  onSelect: (code: string) => void;
  atlasManifest?: AtlasManifest | null;
  fullWidth?: boolean;
  variant?: 'chrome' | 'frameless';
  onCountryCommitted?: (code: string) => void;
}

const REGION_OPTIONS: readonly { id: BattleRegion; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'MENA', label: 'MENA' },
  { id: 'EUROPE', label: 'Europe' },
  { id: 'AMERICAS', label: 'Americas' },
  { id: 'AFRICA', label: 'Africa' },
  { id: 'ASIA_OCEANIA', label: 'Asia' },
];

const REGION_LABEL_MAP: Readonly<Record<BattleRegion, string>> = {
  ALL: 'Worldwide',
  MENA: 'MENA',
  EUROPE: 'Europe',
  AMERICAS: 'Americas',
  AFRICA: 'Africa',
  ASIA_OCEANIA: 'Asia & Oceania',
};

const FEATURED_REGIONAL_CODES = new Set<string>([
  'MA',
  'ALL',
  'EG',
  'SA',
  'DZ',
  'TN',
  'LB',
  'AE',
  'US',
  'FR',
  'GB',
  'DE',
  'ES',
  'BR',
  'NG',
  'JP',
  'KR',
]);

export const CountrySelectorMenu: React.FC<CountrySelectorMenuProps> = ({
  countries,
  selectedCode,
  onSelect,
  atlasManifest = null,
  fullWidth = false,
  variant = 'chrome',
  onCountryCommitted,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<BattleRegion>('ALL');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const baseId = useId();
  const listboxId = `${baseId}-country-listbox`;

  const selectedCountry = useMemo<Pick<BattleCountryEntry, 'code' | 'nameEn' | 'nameAr' | 'region'>>(
    () =>
      countries.find((item) => item.code === selectedCode) ?? {
        code: 'ALL',
        nameEn: 'Global Arena',
        nameAr: 'الساحة العالمية',
        region: 'ALL',
      },
    [countries, selectedCode],
  );

  const filteredCountries = useMemo(
    () => filterBattleCountries(countries, query, region),
    [countries, query, region],
  );

  const showTieredSections = !query.trim() && region === 'ALL';

  const featuredCountries = useMemo(
    () =>
      showTieredSections
        ? filteredCountries.filter((c) => FEATURED_REGIONAL_CODES.has(c.code) || c.isPinned)
        : [],
    [filteredCountries, showTieredSections],
  );

  const restCountries = useMemo(() => {
    if (!showTieredSections || featuredCountries.length === 0) {
      return filteredCountries;
    }
    const featuredSet = new Set(featuredCountries.map((c) => c.code));
    return filteredCountries.filter((c) => !featuredSet.has(c.code));
  }, [filteredCountries, featuredCountries, showTieredSections]);

  const orderedCountries = useMemo(
    () => (showTieredSections ? [...featuredCountries, ...restCountries] : filteredCountries),
    [showTieredSections, featuredCountries, restCountries, filteredCountries],
  );

  const getOptionId = useCallback(
    (code: string) => `${listboxId}-option-${code}`,
    [listboxId],
  );

  const commitCountry = useCallback(
    (code: string) => {
      onSelect(code);
      onCountryCommitted?.(code);
      setOpen(false);
    },
    [onSelect, onCountryCommitted],
  );

  useEffect(() => {
    if (!open) return;
    const initialIdx = orderedCountries.findIndex((c) => c.code === selectedCode);
    setHighlightedIndex(initialIdx >= 0 ? initialIdx : 0);

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
    // Intentionally initialize highlight when opening the menu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setHighlightedIndex(0);
  }, [query, region, open]);

  useEffect(() => {
    if (!open || orderedCountries.length === 0) return;
    const clamped = Math.min(highlightedIndex, orderedCountries.length - 1);
    const activeCountry = orderedCountries[clamped];
    if (!activeCountry) return;
    const el = optionRefs.current.get(activeCountry.code);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, open, orderedCountries]);

  const activeCountry =
    orderedCountries.length > 0
      ? orderedCountries[Math.min(highlightedIndex, orderedCountries.length - 1)]
      : undefined;
  const activeDescendantId = activeCountry ? getOptionId(activeCountry.code) : undefined;

  const handleComboboxKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    const count = orderedCountries.length;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (count > 0) {
        setHighlightedIndex((prev) => (prev + 1) % count);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (count > 0) {
        setHighlightedIndex((prev) => (prev - 1 + count) % count);
      }
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      if (count > 0) {
        setHighlightedIndex(0);
      }
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      if (count > 0) {
        setHighlightedIndex(count - 1);
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeCountry) {
        commitCountry(activeCountry.code);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (query.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        setQuery('');
      }
    }
  };

  const renderCountryRow = (country: BattleCountryEntry, flatIndex: number) => {
    const isSelected = country.code === selectedCode;
    const isHighlighted = flatIndex === highlightedIndex;
    const atlasStats =
      country.code === 'ALL'
        ? atlasManifest
          ? computeAtlasGlobalTotals(atlasManifest)
          : undefined
        : atlasManifest?.countries?.[country.code];

    return (
      <button
        key={country.code}
        id={getOptionId(country.code)}
        ref={(node) => {
          if (node) {
            optionRefs.current.set(country.code, node);
          } else {
            optionRefs.current.delete(country.code);
          }
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        onMouseEnter={() => setHighlightedIndex(flatIndex)}
        onClick={() => commitCountry(country.code)}
        className={`nl-mb-chrome-option w-full min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
          isHighlighted ? 'bg-[#F5F5F5]/10 ring-1 ring-[#C0C0C0]/40' : ''
        }`}
        data-selected={isSelected ? 'true' : 'false'}
        data-highlighted={isHighlighted ? 'true' : 'false'}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CountryFlagBadge code={country.code} size="md" label={country.nameEn} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold text-[#F5F5F5] truncate">{country.nameEn}</span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F5F5F5]/10 text-[#C0C0C0] shrink-0">
                {country.code}
              </span>
            </div>
            <div className="text-[11px] text-[#C0C0C0]/80 truncate">
              {country.nameAr}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {atlasStats && atlasStats.artists > 0 ? (
            <span
              title={`${atlasStats.artists} verified artists - ${atlasStats.tracks} tracks`}
              className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#8B0000]/30 text-[#F5F5F5] border border-[#C0C0C0]/25 tabular-nums"
            >
              {atlasStats.artists}A
            </span>
          ) : null}
          {isSelected ? (
            <Check className="w-4 h-4 text-[#F5F5F5] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          ) : null}
        </div>
      </button>
    );
  };

  const regionSubtitle =
    selectedCountry.region && selectedCountry.region !== 'ALL'
      ? `${selectedCountry.nameAr} / ${REGION_LABEL_MAP[selectedCountry.region]}`
      : selectedCountry.nameAr;

  return (
    <div className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      {variant === 'frameless' ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`Select country: ${selectedCountry.nameEn}`}
          className={`gm-setup-country-trigger group relative inline-flex items-center justify-between gap-4 min-h-[56px] px-1 py-2.5 bg-transparent border-0 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0]/70 rounded-sm ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <span className="inline-flex items-center gap-3.5 min-w-0">
            <CountryFlagBadge
              code={selectedCountry.code}
              size="lg"
              label={selectedCountry.nameEn}
              className="scale-110"
            />
            <span className="flex flex-col min-w-0">
              <span className="inline-flex items-baseline gap-2 min-w-0">
                <span className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F5F5] truncate">
                  {selectedCountry.nameEn}
                </span>
                <span className="font-mono text-xs font-semibold text-[#C0C0C0]/75 uppercase shrink-0">
                  {selectedCountry.code}
                </span>
              </span>
              <span className="text-xs sm:text-sm text-[#C0C0C0]/75 truncate">
                {regionSubtitle}
              </span>
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#C0C0C0]/80 group-hover:text-[#F5F5F5] shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#C0C0C0]/55 to-transparent group-hover:via-[#F5F5F5]/85 transition-opacity"
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label={`Select country: ${selectedCountry.nameEn}`}
          className={`nl-mb-chrome-trigger inline-flex items-center justify-between gap-2 min-h-[44px] md:min-h-[42px] px-3 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0] ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <CountryFlagBadge code={selectedCountry.code} size="sm" label={selectedCountry.nameEn} />
            <span className="font-mono font-bold text-[#C0C0C0] text-xs shrink-0">
              {selectedCountry.code}
            </span>
            <span className={`${fullWidth ? 'inline' : 'hidden sm:inline max-w-[118px]'} truncate text-[#F5F5F5]`}>
              {selectedCountry.nameEn}
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#C0C0C0] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}

      <BattleMenuPortal
        open={open}
        triggerRef={triggerRef}
        onClose={() => setOpen(false)}
        width={344}
        align="left"
        maxHeightPx={420}
      >
        <div
          role="dialog"
          aria-label="Select battle market"
          className="nl-mb-popover nl-mb-chrome-popover w-full flex-1 min-h-0 max-h-full overflow-hidden flex flex-col"
        >
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {orderedCountries.length === 1
              ? '1 country available'
              : `${orderedCountries.length} countries available`}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
            <div className="sticky top-0 z-10 bg-[#0B0A0F] pt-3 pb-2.5 mb-1.5 border-b border-[#C0C0C0]/15">
              <div className="relative mb-2">
                <Search
                  className="w-3.5 h-3.5 text-[#C0C0C0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={open}
                  aria-controls={listboxId}
                  aria-activedescendant={activeDescendantId}
                  aria-label="Search country"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleComboboxKeyDown}
                  placeholder="Search country (Morocco, USA, France...)"
                  className="w-full min-h-[44px] pl-8 pr-11 rounded-lg bg-[#101013] border border-[#C0C0C0]/25 text-base md:text-xs text-[#F5F5F5] placeholder:text-[#C0C0C0]/65 focus:outline-none focus:border-[#C0C0C0]"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear country search"
                    className="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#C0C0C0] hover:text-[#F5F5F5] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Filter by region"
              >
                {REGION_OPTIONS.map((item) => {
                  const active = region === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRegion(item.id)}
                      data-active={active ? 'true' : 'false'}
                      aria-pressed={active}
                      className="nl-mb-chrome-chip min-h-[44px] px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center"
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              id={listboxId}
              role="listbox"
              aria-label="Countries"
              className="space-y-1 pr-0.5"
            >
              {orderedCountries.length === 0 ? (
                <div className="text-xs text-[#C0C0C0] text-center py-6 flex flex-col items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#C0C0C0]" aria-hidden="true" />
                  <span>No matching countries found.</span>
                </div>
              ) : showTieredSections ? (
                <>
                  {featuredCountries.length > 0 ? (
                    <div className="space-y-1 pb-2.5 mb-2 border-b border-[#C0C0C0]/20">
                      <div className="flex items-center gap-1.5 px-1 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
                        <Star className="w-3 h-3 text-[#C0C0C0]" aria-hidden="true" />
                        <span>Featured &amp; Regional</span>
                      </div>
                      {featuredCountries.map((country, idx) => renderCountryRow(country, idx))}
                    </div>
                  ) : null}
                  {restCountries.length > 0 ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 px-1 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]/80">
                        <Globe className="w-3 h-3 text-[#C0C0C0]/80" aria-hidden="true" />
                        <span>All Markets</span>
                      </div>
                      {restCountries.map((country, idx) =>
                        renderCountryRow(country, featuredCountries.length + idx),
                      )}
                    </div>
                  ) : null}
                </>
              ) : (
                orderedCountries.map((country, idx) => renderCountryRow(country, idx))
              )}
            </div>
          </div>
        </div>
      </BattleMenuPortal>
    </div>
  );
};
