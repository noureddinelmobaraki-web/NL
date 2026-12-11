import React, { useEffect, useState } from 'react';
import { RotateCcw, Search, Swords, X } from 'lucide-react';
import { BATTLE_ERA_PRESETS, getBattleEraPresetById } from '../../data/battleEras';
import { BATTLE_GENRES } from '../../data/battleGenres';
import type { BattleArenaView } from '../../hooks/useMusicBattleArena';
import type {
  BattleCountryEntry,
  BattleSessionConfig,
  BattleUserStats,
} from '../../types/battleTypes';
import { BattleOptionsMenu } from './BattleOptionsMenu';
import { CountrySelectorMenu } from './CountrySelectorMenu';

export interface BattleTopControlBarProps {
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  searchTerm: string;
  localStats: BattleUserStats;
  activeView: BattleArenaView;
  sfxMuted: boolean;
  autoHandoff: boolean;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onSubmitSearch: (term: string) => void;
  onRestart: () => void;
  onToggleSfxMuted: () => void;
  onToggleAutoHandoff: () => void;
  onSelectView: (view: BattleArenaView) => void;
}

const VIEW_TABS: readonly { id: BattleArenaView; label: string }[] = [
  { id: 'arena', label: 'Arena' },
  { id: 'path', label: 'Path' },
  { id: 'standings', label: 'Standings' },
  { id: 'dashboard', label: 'Dashboard' },
];

const DURATION_TIERS: readonly (5 | 10 | 15)[] = [5, 10, 15];

const BattleEraSelect: React.FC<{
  eraPreset?: BattleSessionConfig['eraPreset'];
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
}> = ({ eraPreset, onUpdateConfig }) => (
  <label className="relative shrink-0">
    <span className="sr-only">Generation / Decade</span>
    <select
      value={eraPreset ?? 'all'}
      onChange={(e) => {
        const preset = getBattleEraPresetById(e.target.value);
        onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter });
      }}
      aria-label="Select generation or decade"
      className="min-h-[38px] max-w-[140px] px-3 pr-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-amber-400/60 cursor-pointer"
    >
      {BATTLE_ERA_PRESETS.map((era) => (
        <option key={era.id} value={era.id} className="bg-slate-950 text-slate-100">
          {era.shortLabel}
        </option>
      ))}
    </select>
  </label>
);

export const BattleTopControlBar: React.FC<BattleTopControlBarProps> = ({
  countries,
  config,
  searchTerm,
  localStats,
  activeView,
  sfxMuted,
  autoHandoff,
  onUpdateConfig,
  onSubmitSearch,
  onRestart,
  onToggleSfxMuted,
  onToggleAutoHandoff,
  onSelectView,
}) => {
  const [draftSearch, setDraftSearch] = useState(searchTerm);

  useEffect(() => {
    setDraftSearch(searchTerm);
  }, [searchTerm]);

  const handleSearchSubmit = (event: React.FormEvent): void => {
    event.preventDefault();
    onSubmitSearch(draftSearch);
  };

  const handleClearSearch = (): void => {
    setDraftSearch('');
    onSubmitSearch('');
  };

  return (
    <header className="mb-topbar mb-glass w-full">
      {/* Row 1: Arena Brand, ISO Badge, Navigation Tabs, Restart */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 w-full">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-300 shrink-0">
            <Swords className="w-4 h-4" aria-hidden="true" />
          </span>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Music Battle
          </h1>
          <span className="mb-iso-badge shrink-0">{config.countryCode}</span>
          <span className="hidden sm:inline text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
            {localStats.rankTier} · {localStats.battleXp} XP
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 max-w-full">
          <nav
            aria-label="Music Battle views"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10 overflow-x-auto max-w-full"
          >
            {VIEW_TABS.map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectView(tab.id)}
                  className={`min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/16 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart championship"
            title="Restart championship"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-slate-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Row 2: Centered Filters (Search, Country, Genre, Era, Gate Duration, Options) */}
      <div className="flex flex-wrap items-center justify-center gap-2 w-full min-w-0">
        <form
          onSubmit={handleSearchSubmit}
          className="relative flex-1 min-w-[165px] max-w-[235px]"
        >
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            placeholder="Battle any artist or track..."
            aria-label="Search artist, track, or vibe"
            className="w-full min-h-[38px] pl-9 pr-8 rounded-xl bg-white/[0.06] border border-white/15 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400/60"
          />
          {draftSearch || searchTerm ? (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </form>

        <CountrySelectorMenu
          countries={countries}
          selectedCode={config.countryCode}
          onSelect={(countryCode) => onUpdateConfig({ countryCode })}
        />

        <label className="relative shrink-0">
          <span className="sr-only">Genre</span>
          <select
            value={config.genreId}
            onChange={(e) => onUpdateConfig({ genreId: e.target.value })}
            aria-label="Select battle genre"
            className="min-h-[38px] max-w-[160px] px-3 pr-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-amber-400/60 cursor-pointer"
          >
            {BATTLE_GENRES.map((genre) => (
              <option
                key={genre.id}
                value={genre.id}
                className="bg-slate-950 text-slate-100"
              >
                {genre.labelEn}
              </option>
            ))}
          </select>
        </label>

        <BattleEraSelect eraPreset={config.eraPreset} onUpdateConfig={onUpdateConfig} />

        <div
          className="mb-segmented inline-flex items-center gap-0.5 p-1 rounded-full bg-slate-950/60 border border-white/15 shrink-0"
          role="group"
          aria-label="Listen gate duration"
        >
          {DURATION_TIERS.map((sec) => {
            const selected = config.durationTierSec === sec;
            return (
              <button
                key={sec}
                type="button"
                aria-pressed={selected}
                onClick={() => onUpdateConfig({ durationTierSec: sec })}
                className={`min-h-[30px] px-2.5 rounded-full font-mono text-xs font-bold transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#f59e0b] text-[#070a12] shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {sec}s
              </button>
            );
          })}
        </div>

        <BattleOptionsMenu
          config={config}
          sfxMuted={sfxMuted}
          autoHandoff={autoHandoff}
          onUpdateConfig={onUpdateConfig}
          onToggleSfxMuted={onToggleSfxMuted}
          onToggleAutoHandoff={onToggleAutoHandoff}
        />
      </div>
    </header>
  );
};
