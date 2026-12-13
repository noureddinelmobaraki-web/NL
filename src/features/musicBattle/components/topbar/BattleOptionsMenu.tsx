import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  Sliders,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BATTLE_ERA_PRESETS, getBattleEraPresetById } from '../../data/battleEras';
import type {
  BattleBracketSize,
  BattleCompetitorScope,
  BattleDurationTierSec,
  BattleFormat,
  BattleSessionConfig,
} from '../../types/battleTypes';

export interface BattleOptionsMenuProps {
  config: BattleSessionConfig;
  sfxMuted: boolean;
  autoHandoff: boolean;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onToggleSfxMuted: () => void;
  onToggleAutoHandoff: () => void;
}

const DURATION_TIERS: readonly { value: BattleDurationTierSec; label: string }[] = [
  { value: 5, label: '5s Blitz' },
  { value: 10, label: '10s Standard' },
  { value: 15, label: '15s Deep' },
];

const FORMAT_OPTIONS: readonly { value: BattleFormat; label: string; short: string }[] = [
  { value: 'knockout', label: 'Knockout', short: 'KO' },
  { value: 'duel_elo', label: 'Duel Elo', short: 'ELO' },
  { value: 'season_league', label: 'Season League', short: 'LG' },
  { value: 'year_cup', label: 'Year Cup', short: 'YR' },
];

const BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32, 64];

const SCOPE_OPTIONS: readonly { value: BattleCompetitorScope; label: string }[] = [
  { value: 'track', label: 'Tracks' },
  { value: 'artist', label: 'Artists' },
  { value: 'album', label: 'Albums' },
];

function clampYear(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(1980, Math.min(2026, Math.round(value)));
}

const ArenaTogglesSection: React.FC<{
  blindMode: boolean;
  autoHandoff: boolean;
  sfxMuted: boolean;
  onToggleBlindMode: () => void;
  onToggleAutoHandoff: () => void;
  onToggleSfxMuted: () => void;
}> = ({
  blindMode,
  autoHandoff,
  sfxMuted,
  onToggleBlindMode,
  onToggleAutoHandoff,
  onToggleSfxMuted,
}) => (
  <div className="pt-2 border-t border-[#9cb0c5]/60 space-y-2">
    <button
      type="button"
      onClick={onToggleBlindMode}
      data-selected={blindMode ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2">
        {blindMode ? (
          <EyeOff className="w-4 h-4 text-[#20627a]" aria-hidden="true" />
        ) : (
          <Eye className="w-4 h-4 text-[#466178]" aria-hidden="true" />
        )}
        <span>Blind Audio</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#20627a]">
        {blindMode ? 'ON' : 'OFF'}
      </span>
    </button>

    <button
      type="button"
      onClick={onToggleAutoHandoff}
      data-selected={autoHandoff ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2">
        <Zap className={`w-4 h-4 ${autoHandoff ? 'text-[#20627a]' : 'text-[#466178]'}`} aria-hidden="true" />
        <span>Auto-Handoff A to B</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#20627a]">
        {autoHandoff ? 'ON' : 'OFF'}
      </span>
    </button>

    <button
      type="button"
      onClick={onToggleSfxMuted}
      data-selected={!sfxMuted ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2">
        {sfxMuted ? (
          <VolumeX className="w-4 h-4 text-[#466178]" aria-hidden="true" />
        ) : (
          <Volume2 className="w-4 h-4 text-[#20627a]" aria-hidden="true" />
        )}
        <span>Arena SFX</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#20627a]">
        {sfxMuted ? 'MUTED' : 'ON'}
      </span>
    </button>
  </div>
);

const OptionsPopoverContent: React.FC<BattleOptionsMenuProps> = ({
  config,
  sfxMuted,
  autoHandoff,
  onUpdateConfig,
  onToggleSfxMuted,
  onToggleAutoHandoff,
}) => {
  const showBracketSelector = config.format === 'knockout' || config.format === 'year_cup';
  const activeEra = getBattleEraPresetById(config.eraPreset);
  const fromYear = config.yearFilter?.from ?? 2010;
  const toYear = config.yearFilter?.to ?? 2026;
  const activeRangeLabel = config.yearFilter
    ? `${config.yearFilter.from}-${config.yearFilter.to}`
    : 'All Years';

  return (
    <div
      role="dialog"
      aria-label="Arena Options"
      className="nl-mb-popover nl-mb-chrome-popover fixed right-4 top-16 w-[332px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-4 space-y-4 z-[80]"
    >
      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178]">
          Tournament Mode
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {SCOPE_OPTIONS.map((item) => {
            const active = config.scope === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                data-active={active ? 'true' : 'false'}
                onClick={() => onUpdateConfig({ scope: item.value })}
                className="nl-mb-chrome-chip min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178]">
          Listen Duration Gate
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {DURATION_TIERS.map((tier) => {
            const active = config.durationTierSec === tier.value;
            return (
              <button
                key={tier.value}
                type="button"
                aria-pressed={active}
                data-active={active ? 'true' : 'false'}
                onClick={() => onUpdateConfig({ durationTierSec: tier.value })}
                className="nl-mb-chrome-chip min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178]">
          Tournament Format
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {FORMAT_OPTIONS.map((item) => {
            const active = config.format === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                data-active={active ? 'true' : 'false'}
                onClick={() => onUpdateConfig({ format: item.value })}
                className="nl-mb-chrome-chip min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-mono font-bold uppercase tracking-wider text-[#466178]">
            Generation / Decade
          </span>
          <span className="font-mono font-bold tabular-nums text-[#20627a]">{activeRangeLabel}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Era and generation presets">
          {BATTLE_ERA_PRESETS.map((era) => {
            const isSelected = activeEra.id === era.id;
            return (
              <button
                key={era.id}
                type="button"
                aria-pressed={isSelected}
                data-active={isSelected ? 'true' : 'false'}
                title={era.yearFilter ? `${era.labelEn} (${era.yearFilter.from}-${era.yearFilter.to})` : era.labelEn}
                onClick={() =>
                  onUpdateConfig({
                    eraPreset: era.id,
                    yearFilter: era.yearFilter,
                  })
                }
                className="nl-mb-chrome-chip min-h-[34px] px-2 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {era.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {config.format === 'year_cup' ? (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-[#466178]">From Year</span>
            <input
              type="number"
              min={1980}
              max={2026}
              value={fromYear}
              onChange={(e) => {
                const nextFrom = clampYear(Number(e.target.value), 2010);
                onUpdateConfig({ yearFilter: { from: Math.min(nextFrom, toYear), to: toYear } });
              }}
              className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#9cb0c5] text-xs font-mono tabular-nums text-[#162736] focus:outline-none focus:border-[#20627a]"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-[#466178]">To Year</span>
            <input
              type="number"
              min={1980}
              max={2026}
              value={toYear}
              onChange={(e) => {
                const nextTo = clampYear(Number(e.target.value), 2026);
                onUpdateConfig({ yearFilter: { from: fromYear, to: Math.max(nextTo, fromYear) } });
              }}
              className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#9cb0c5] text-xs font-mono tabular-nums text-[#162736] focus:outline-none focus:border-[#20627a]"
            />
          </label>
        </div>
      ) : null}

      {showBracketSelector ? (
        <div className="space-y-1.5">
          <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178]">
            Bracket Size
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {BRACKET_SIZES.map((size) => {
              const active = config.bracketSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={active}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onUpdateConfig({ bracketSize: size })}
                  className="nl-mb-chrome-chip min-h-[34px] rounded-lg text-xs font-mono tabular-nums font-bold transition-colors cursor-pointer"
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <ArenaTogglesSection
        blindMode={config.blindMode}
        autoHandoff={autoHandoff}
        sfxMuted={sfxMuted}
        onToggleBlindMode={() => onUpdateConfig({ blindMode: !config.blindMode })}
        onToggleAutoHandoff={onToggleAutoHandoff}
        onToggleSfxMuted={onToggleSfxMuted}
      />
    </div>
  );
};

export const BattleOptionsMenu: React.FC<BattleOptionsMenuProps> = (props) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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

  const { config } = props;
  const formatMeta = FORMAT_OPTIONS.find((item) => item.value === config.format) ?? FORMAT_OPTIONS[0];
  const summaryText =
    config.format === 'knockout' || config.format === 'year_cup'
      ? `${config.durationTierSec}s · ${formatMeta.short}-${config.bracketSize}`
      : `${config.durationTierSec}s · ${formatMeta.short}`;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="nl-mb-chrome-trigger inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
      >
        <Sliders className="w-4 h-4 text-[#20627a] shrink-0" aria-hidden="true" />
        <span className="font-mono tabular-nums text-[#162736]">{summaryText}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#466178] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? <OptionsPopoverContent {...props} /> : null}
    </div>
  );
};
