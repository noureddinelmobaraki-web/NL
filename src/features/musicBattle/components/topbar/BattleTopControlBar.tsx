import React, { useEffect, useRef, useState } from 'react';
import {
  ChartBar,
  GitBranch as PhosphorGitBranch,
  SlidersHorizontal as PhosphorSliders,
  SpeakerHigh,
  SpeakerSlash,
  Sword,
  Trophy as PhosphorTrophy,
} from '@phosphor-icons/react';
import { Search, X } from 'lucide-react';
import type { BattleArenaView, BattleStageFlow } from '../../hooks/useMusicBattleArena';
import type { AtlasManifest } from '../../services/musicAtlasClient';
import type {
  BattleChampionshipSession,
  BattleCountryEntry,
  BattleMatchup,
  BattleSessionConfig,
  BattleUserStats,
} from '../../types/battleTypes';
import { BattleOptionsMenu } from './BattleOptionsMenu';
import { CountrySelectorMenu } from './CountrySelectorMenu';
import { EraSelectorMenu } from './EraSelectorMenu';
import { GenreSelectorMenu } from './GenreSelectorMenu';

export interface BattleTopControlBarProps {
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  searchTerm: string;
  localStats: BattleUserStats;
  activeView: BattleArenaView;
  stageFlow: BattleStageFlow;
  session: BattleChampionshipSession | null;
  currentMatchup: BattleMatchup | null;
  atlasManifest?: AtlasManifest | null;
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
  atlasManifest = null,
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
            className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#21394e] border border-[#66c5e0] text-[#e5f4fa] shrink-0 shadow-sm">
            <Sword size={17} weight="duotone" aria-hidden="true" />
          </span>
        )}

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'path' ? 'arena' : 'path')}
          aria-pressed={activeView === 'path'}
          data-active={activeView === 'path' ? 'true' : 'false'}
          className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <PhosphorGitBranch size={15} weight="duotone" aria-hidden="true" />
          <span>Bracket</span>
        </button>

        <div ref={settingsRef} className="relative">
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-haspopup="dialog"
            aria-label="Open arena filters and settings"
            className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
          >
            <PhosphorSliders size={16} weight="duotone" aria-hidden="true" />
          </button>

          {settingsOpen ? (
            <div
              role="dialog"
              aria-label="Arena filters and options"
              className="nl-mb-popover nl-mb-chrome-popover absolute left-0 mt-2 w-[348px] max-w-[calc(100vw-2rem)] rounded-2xl p-4 space-y-3 z-50"
            >
              <div className="flex items-center justify-between border-b border-[#9cb0c5]/60 pb-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#20627a]">
                  Arena Filters & Rules
                </span>
                <span className="font-mono text-[11px] text-[#466178] tabular-nums">
                  {localStats.rankTier} · {localStats.battleXp} XP
                </span>
              </div>

              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#466178] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder="Battle any artist, album, or track..."
                  aria-label="Search artist, track, or vibe"
                  className="w-full min-h-[38px] pl-9 pr-8 rounded-xl bg-white border border-[#9cb0c5] text-xs text-[#162736] placeholder:text-[#5d778f] focus:outline-none focus:border-[#20627a]"
                />
                {draftSearch || searchTerm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSearch('');
                      onSubmitSearch('');
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#466178] hover:text-[#162736] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </form>

              <div className="flex flex-wrap items-center gap-2">
                <CountrySelectorMenu
                  countries={countries}
                  selectedCode={config.countryCode}
                  atlasManifest={atlasManifest}
                  onSelect={(countryCode) => onUpdateConfig({ countryCode })}
                />

                <div className="flex-1 min-w-[132px]">
                  <GenreSelectorMenu
                    selectedGenreId={config.genreId}
                    onSelect={(genreId) => onUpdateConfig({ genreId })}
                    fullWidth
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[124px]">
                  <EraSelectorMenu
                    selectedEraId={config.eraPreset}
                    onSelect={(preset) =>
                      onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter })
                    }
                    fullWidth
                  />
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

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onRestart();
                }}
                className="mb-topbar-pill w-full min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer"
              >
                New Draw / Reset Tournament
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Center Slanted Hardware LCD Round Badge */}
      <div className="hidden sm:flex items-center justify-center">
        <div className="mb-round-slanted-badge mb-lcd-surface">
          <span className="font-display text-base md:text-lg font-bold italic tracking-wider">
            {badge.title}
          </span>
          {badge.sub ? (
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#142636] border border-[#66c5e0]/60 text-[#7cd3e8] tabular-nums">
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
          className="mb-icon-circle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
        >
          {sfxMuted ? (
            <SpeakerSlash size={16} weight="duotone" className="text-[#466178]" aria-hidden="true" />
          ) : (
            <SpeakerHigh size={16} weight="duotone" className="text-[#20627a]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'standings' ? 'arena' : 'standings')}
          aria-pressed={activeView === 'standings'}
          aria-label="Standings"
          title="Standings"
          data-active={activeView === 'standings' ? 'true' : 'false'}
          className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ChartBar size={15} weight="duotone" aria-hidden="true" />
          <span className="hidden md:inline">Standings</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'dashboard' ? 'arena' : 'dashboard')}
          aria-pressed={activeView === 'dashboard'}
          aria-label="Dashboard"
          title="Dashboard"
          data-active={activeView === 'dashboard' ? 'true' : 'false'}
          className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <PhosphorTrophy size={15} weight="duotone" aria-hidden="true" />
          <span className="hidden md:inline">Dashboard</span>
        </button>
      </nav>
    </header>
  );
};
