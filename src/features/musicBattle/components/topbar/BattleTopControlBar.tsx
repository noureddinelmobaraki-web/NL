import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  GitBranch,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import type { BattleArenaView, BattleStageFlow } from '../../hooks/useMusicBattleArena';
import {
  getAvailableBracketSizes,
  getAvailableContenderCount,
  type AtlasManifest,
} from '../../services/musicAtlasClient';
import type {
  BattleChampionshipSession,
  BattleCountryEntry,
  BattleMatchup,
  BattleSessionConfig,
  BattleUserStats,
} from '../../types/battleTypes';
import { BattleMenuPortal } from './BattleMenuPortal';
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
  atlasManifest: AtlasManifest | null;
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

export const BattleTopControlBar: React.FC<BattleTopControlBarProps> = ({
  countries,
  config,
  activeView,
  stageFlow,
  atlasManifest,
  sfxMuted,
  autoHandoff,
  onUpdateConfig,
  onRestart,
  onExitToIntro,
  onToggleSfxMuted,
  onToggleAutoHandoff,
  onSelectView,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersBtnRef = useRef<HTMLButtonElement | null>(null);

  const isIntro = activeView === 'arena' && stageFlow === 'intro';
  const availableBracketSizes = useMemo(() => {
    const count = getAvailableContenderCount(
      atlasManifest,
      config.countryCode,
      config.genreId,
      config.scope,
    );
    return getAvailableBracketSizes(count);
  }, [atlasManifest, config.countryCode, config.genreId, config.scope]);

  return (
    <header
      aria-label="Music Battle Navigation"
      className="mb-topbar gm-top-hud relative z-30 w-full flex flex-wrap items-center justify-between gap-2 px-0.5 py-1 max-md:overflow-x-auto max-md:[scrollbar-width:none]"
    >
      {/* Left Cluster: Lobby = Bracket; Tournament = Exit, Bracket, compact Filters icon */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {!isIntro ? (
          <button
            type="button"
            onClick={onExitToIntro}
            aria-label="Exit to tournament setup"
            className="gm-hud-btn"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'path' ? 'arena' : 'path')}
          data-active={activeView === 'path' ? 'true' : 'false'}
          aria-pressed={activeView === 'path'}
          className="gm-hud-btn"
        >
          <GitBranch className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Bracket</span>
        </button>

        {!isIntro ? (
          <>
            <button
              ref={filtersBtnRef}
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              aria-label="Open arena filters and settings"
              data-active={filtersOpen ? 'true' : 'false'}
              className="gm-hud-btn"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <BattleMenuPortal
              open={filtersOpen}
              triggerRef={filtersBtnRef}
              onClose={() => setFiltersOpen(false)}
              width={344}
              align="left"
              maxHeightPx={460}
              ariaLabel="Arena filters and options"
            >
              <div
                role="dialog"
                aria-label="Arena filters and options"
                className="nl-mb-chrome-popover w-full max-h-[calc(100dvh-5.5rem)] md:max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[#C0C0C0]/20 pb-2">
                  <span className="gm-eyebrow text-[11px] font-bold">Arena Filters</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFiltersOpen(false);
                      onRestart();
                    }}
                    className="inline-flex items-center gap-1.5 max-md:min-h-[44px] max-md:px-2 text-[11px] font-mono font-semibold text-[#C0C0C0] hover:text-[#F5F5F5] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Redraw</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Country
                    </span>
                    <CountrySelectorMenu
                      countries={countries}
                      selectedCode={config.countryCode}
                      onSelect={(code) => onUpdateConfig({ countryCode: code })}
                      atlasManifest={atlasManifest}
                      fullWidth
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Genre
                    </span>
                    <GenreSelectorMenu
                      selectedGenreId={config.genreId}
                      onSelect={(genreId) => onUpdateConfig({ genreId })}
                      fullWidth
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Era
                    </span>
                    <EraSelectorMenu
                      selectedEraId={config.eraPreset}
                      onSelect={(preset) =>
                        onUpdateConfig({
                          eraPreset: preset.id,
                          yearFilter: preset.yearFilter,
                        })
                      }
                      fullWidth
                    />
                  </div>
                  {availableBracketSizes.length > 0 ? (
                    <div className="space-y-1">
                      <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-[#C0C0C0]">
                        Bracket Size
                      </span>
                      <div className="flex items-center gap-1.5" role="group" aria-label="Bracket Size">
                        {availableBracketSizes.map((size) => {
                          const active = config.bracketSize === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() => onUpdateConfig({ bracketSize: size })}
                              aria-pressed={active}
                              className={`flex-1 min-h-[34px] rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer border ${
                                active
                                  ? 'bg-[#8B0000]/55 text-[#F5F5F5] border-[#E8C15A]/70'
                                  : 'bg-[#F5F5F5]/5 text-[#C0C0C0] border-[#C0C0C0]/20 hover:bg-[#F5F5F5]/10 hover:text-[#F5F5F5]'
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                  <div className="pt-1 flex justify-end">
                    <BattleOptionsMenu
                      config={config}
                      sfxMuted={sfxMuted}
                      autoHandoff={autoHandoff}
                      onUpdateConfig={onUpdateConfig}
                      onToggleSfxMuted={onToggleSfxMuted}
                      onToggleAutoHandoff={onToggleAutoHandoff}
                    />
                  </div>
                </div>
              </div>
            </BattleMenuPortal>
          </>
        ) : null}
      </div>

      {/* Center remains completely open so the global NL Dynamic Island breathes */}

      {/* Right Cluster: Standings & Dashboard */}
      <nav
        aria-label="Music Battle views"
        className="flex items-center gap-1.5 sm:gap-2"
      >
        <button
          type="button"
          onClick={() => onSelectView(activeView === 'standings' ? 'arena' : 'standings')}
          data-active={activeView === 'standings' ? 'true' : 'false'}
          aria-pressed={activeView === 'standings'}
          className="gm-hud-btn"
        >
          <Trophy className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Standings</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'dashboard' ? 'arena' : 'dashboard')}
          data-active={activeView === 'dashboard' ? 'true' : 'false'}
          aria-pressed={activeView === 'dashboard'}
          className="gm-hud-btn"
        >
          <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Dashboard</span>
        </button>
      </nav>
    </header>
  );
};
