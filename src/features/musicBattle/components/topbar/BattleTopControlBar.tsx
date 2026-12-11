import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  GitBranch,
  Search,
  SlidersHorizontal,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BATTLE_ERA_PRESETS, getBattleEraPresetById } from '../../data/battleEras';
import { BATTLE_GENRES } from '../../data/battleGenres';
import type { BattleArenaView, BattleStageFlow } from '../../hooks/useMusicBattleArena';
import type {
  BattleChampionshipSession,
  BattleCountryEntry,
  BattleMatchup,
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
  stageFlow: BattleStageFlow;
  session: BattleChampionshipSession | null;
  currentMatchup: BattleMatchup | null;
  sfxMuted: boolean;
  autoHandoff: boolean;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onSubmitSearch: (term: string) => void;
  onRestart: () => void;
  onExitToIntro: () => void;
  onToggleSfxMuted: () => void;
  onToggleAutoHandoff: () => void;
  onSelectView: (view: BattleArenaView) => void;
}

function buildCenterBadge(
  activeView: BattleArenaView,
  stageFlow: BattleStageFlow,
  session: BattleChampionshipSession | null,
  currentMatchup: BattleMatchup | null,
): { title: string; sub?: string } {
  if (activeView === 'path') return { title: 'BRACKET' };
  if (activeView === 'standings') return { title: 'STANDINGS' };
  if (activeView === 'dashboard') return { title: 'CAREER' };

  if (stageFlow === 'bracket_draw') return { title: 'THE DRAW' };
  if (stageFlow === 'champion') return { title: 'CHAMPION' };
  if (stageFlow === 'round_splash' && currentMatchup) {
    return { title: currentMatchup.roundLabel.toUpperCase() };
  }
  if ((stageFlow === 'duel' || stageFlow === 'bracket_advance') && currentMatchup && session) {
    const total = Math.max(1, session.roundMatchups.length);
    const num = Math.min(total, session.currentMatchIndex + 1);
    return {
      title: currentMatchup.roundLabel.toUpperCase(),
      sub: `Duel ${num}/${total}`,
    };
  }
  return { title: 'MUSIC BATTLE' };
}

export const BattleTopControlBar: React.FC<BattleTopControlBarProps> = ({
  countries,
  config,
  searchTerm,
  localStats,
  activeView,
  stageFlow,
  session,
  currentMatchup,
  sfxMuted,
  autoHandoff,
  onUpdateConfig,
  onSubmitSearch,
  onRestart,
  onExitToIntro,
  onToggleSfxMuted,
  onToggleAutoHandoff,
  onSelectView,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState(searchTerm);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftSearch(searchTerm);
  }, [searchTerm]);

  useEffect(() => {
    if (!settingsOpen) return;
    const handlePointerDown = (event: MouseEvent): void => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [settingsOpen]);

  const handleSearchSubmit = (event: React.FormEvent): void => {
    event.preventDefault();
    onSubmitSearch(draftSearch);
    setSettingsOpen(false);
  };

  const badge = buildCenterBadge(activeView, stageFlow, session, currentMatchup);
  const isIntro = activeView === 'arena' && stageFlow === 'intro';

  return (
    <header className="mb-topbar mb-glass w-full">
      {/* Left Cluster: Exit X, Bracket, Settings Popover */}
      <div className="flex items-center gap-2 shrink-0">
        {!isIntro ? (
          <button
            type="button"
            onClick={onExitToIntro}
            aria-label="Exit to tournament setup"
            title="Exit to tournament setup"
            className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5f347]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#f5f347]/15 border border-[#f5f347]/40 text-[#f5f347] shrink-0">
            <Swords className="w-4 h-4" aria-hidden="true" />
          </span>
        )}

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'path' ? 'arena' : 'path')}
          aria-pressed={activeView === 'path'}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeView === 'path'
              ? 'bg-[#f5f347] text-[#09070f] border-[#f5f347]'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-100'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Bracket</span>
        </button>

        <div ref={settingsRef} className="relative">
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-haspopup="dialog"
            aria-label="Open arena filters and settings"
            className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00e5ff]"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>

          {settingsOpen ? (
            <div
              role="dialog"
              aria-label="Arena filters and options"
              className="nl-mb-popover absolute left-0 mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl p-4 space-y-3 z-50"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#f5f347]">
                  Arena Filters & Rules
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {localStats.rankTier} · {localStats.battleXp} XP
                </span>
              </div>

              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder="Battle any artist or track..."
                  aria-label="Search artist, track, or vibe"
                  className="w-full min-h-[38px] pl-9 pr-8 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#f5f347]"
                />
                {draftSearch || searchTerm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSearch('');
                      onSubmitSearch('');
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <CountrySelectorMenu
                  countries={countries}
                  selectedCode={config.countryCode}
                  onSelect={(countryCode) => onUpdateConfig({ countryCode })}
                />

                <label className="relative flex-1 min-w-[125px]">
                  <span className="sr-only">Genre</span>
                  <select
                    value={config.genreId}
                    onChange={(e) => onUpdateConfig({ genreId: e.target.value })}
                    aria-label="Select battle genre"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-[#f5f347] cursor-pointer"
                  >
                    {BATTLE_GENRES.map((genre) => (
                      <option key={genre.id} value={genre.id} className="bg-[#09070f] text-slate-100">
                        {genre.labelEn}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="relative flex-1 min-w-[120px]">
                  <span className="sr-only">Era</span>
                  <select
                    value={config.eraPreset ?? 'all'}
                    onChange={(e) => {
                      const preset = getBattleEraPresetById(e.target.value);
                      onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter });
                    }}
                    aria-label="Select generation or decade"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs text-slate-100 focus:outline-none focus:border-[#f5f347] cursor-pointer"
                  >
                    {BATTLE_ERA_PRESETS.map((era) => (
                      <option key={era.id} value={era.id} className="bg-[#09070f] text-slate-100">
                        {era.shortLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <BattleOptionsMenu
                  config={config}
                  sfxMuted={sfxMuted}
                  autoHandoff={autoHandoff}
                  onUpdateConfig={onUpdateConfig}
                  onToggleSfxMuted={onToggleSfxMuted}
                  onToggleAutoHandoff={onToggleAutoHandoff}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onRestart();
                }}
                className="w-full min-h-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                New Draw / Reset Tournament
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Center Slanted Neon-Yellow Round Badge */}
      <div className="hidden sm:flex items-center justify-center">
        <div className="mb-round-slanted-badge">
          <span className="font-display text-base md:text-lg font-black italic tracking-wider">
            {badge.title}
          </span>
          {badge.sub ? (
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#09070f] text-[#f5f347] tabular-nums">
              {badge.sub}
            </span>
          ) : null}
        </div>
      </div>

      {/* Right Cluster: Audio Toggle + Standings & Dashboard Links */}
      <nav
        aria-label="Music Battle views"
        className="flex items-center gap-1.5 shrink-0"
      >
        <button
          type="button"
          onClick={onToggleSfxMuted}
          aria-label={sfxMuted ? 'Unmute arena SFX' : 'Mute arena SFX'}
          title={sfxMuted ? 'Unmute arena SFX' : 'Mute arena SFX'}
          className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5f347]"
        >
          {sfxMuted ? (
            <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#00e5ff]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'standings' ? 'arena' : 'standings')}
          aria-pressed={activeView === 'standings'}
          aria-label="Standings"
          title="Standings"
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeView === 'standings'
              ? 'bg-[#f5f347] text-[#09070f] border-[#f5f347]'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-200'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Standings</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'dashboard' ? 'arena' : 'dashboard')}
          aria-pressed={activeView === 'dashboard'}
          aria-label="Dashboard"
          title="Dashboard"
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeView === 'dashboard'
              ? 'bg-[#f5f347] text-[#09070f] border-[#f5f347]'
              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-200'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Dashboard</span>
        </button>
      </nav>
    </header>
  );
};
