import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import { filterBattleCountries } from '../../data/countryRegistry';
import type { BattleCountryEntry, BattleRegion } from '../../types/battleTypes';

export interface CountrySelectorMenuProps {
  countries: readonly BattleCountryEntry[];
  selectedCode: string;
  onSelect: (code: string) => void;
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
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<BattleRegion>('ALL');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm text-slate-100 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
      >
        <Globe className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
        <span className="font-mono font-semibold text-amber-300">
          {selectedCountry.code}
        </span>
        <span className="hidden sm:inline max-w-[110px] truncate text-slate-200">
          {selectedCountry.nameEn}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Select battle market"
          className="nl-mb-popover absolute left-0 sm:right-0 sm:left-auto mt-2 w-[310px] max-w-[calc(100vw-2rem)] rounded-2xl p-3 z-50"
        >
          <div className="relative mb-2.5">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or ISO..."
              className="w-full h-9 pl-8 pr-8 rounded-lg bg-white/[0.06] border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400/60"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear country search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1 mb-2.5">
            {REGION_OPTIONS.map((item) => {
              const active = region === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRegion(item.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                      : 'bg-white/[0.04] text-slate-300 border border-transparent hover:bg-white/[0.08]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            role="listbox"
            className="max-h-64 overflow-y-auto space-y-1 pr-0.5"
          >
            {filteredCountries.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No matching countries found.
              </p>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = country.code === selectedCode;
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
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-400/18 text-white border border-amber-400/40'
                        : 'text-slate-200 hover:bg-white/[0.07] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.08] text-amber-300 shrink-0">
                        {country.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {country.nameEn}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {country.nameAr}
                        </div>
                      </div>
                    </div>
                    {isSelected ? (
                      <Check
                        className="w-4 h-4 text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
