import React, { useRef, useState } from 'react';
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
import { BattleMenuPortal } from './BattleMenuPortal';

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

const BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32, 64, 128];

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
  <div className="pt-2 border-t border-[#C0C0C0]/20 space-y-2">
    <button
      type="button"
      onClick={onToggleBlindMode}
      data-selected={blindMode ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full max-md:min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2 text-[#F5F5F5]">
        {blindMode ? (
          <EyeOff className="w-4 h-4 text-[#F5F5F5]" aria-hidden="true" />
        ) : (
          <Eye className="w-4 h-4 text-[#C0C0C0]" aria-hidden="true" />
        )}
        <span>Blind Audio</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#C0C0C0]">
        {blindMode ? 'ON' : 'OFF'}
      </span>
    </button>

    <button
      type="button"
      onClick={onToggleAutoHandoff}
      data-selected={autoHandoff ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full max-md:min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2 text-[#F5F5F5]">
        <Zap className={`w-4 h-4 ${autoHandoff ? 'text-[#F5F5F5]' : 'text-[#C0C0C0]'}`} aria-hidden="true" />
        <span>Auto-Handoff A to B</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#C0C0C0]">
        {autoHandoff ? 'ON' : 'OFF'}
      </span>
    </button>

    <button
      type="button"
      onClick={onToggleSfxMuted}
      data-selected={!sfxMuted ? 'true' : 'false'}
      className="nl-mb-chrome-option w-full max-md:min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
    >
      <span className="inline-flex items-center gap-2 text-[#F5F5F5]">
        {sfxMuted ? (
          <VolumeX className="w-4 h-4 text-[#C0C0C0]" aria-hidden="true" />
        ) : (
          <Volume2 className="w-4 h-4 text-[#F5F5F5]" aria-hidden="true" />
        )}
        <span>Arena SFX</span>
      </span>
      <span className="font-mono text-[11px] font-bold text-[#C0C0C0]">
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
      className="nl-mb-popover nl-mb-chrome-popover w-full max-h-[calc(100dvh-5.5rem)] md:max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain p-4 space-y-4"
    >
      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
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
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[36px] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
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
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[36px] px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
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
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[36px] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
            Generation / Decade
          </span>
          <span className="font-mono font-bold tabular-nums text-[#F5F5F5]">{activeRangeLabel}</span>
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
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[34px] px-2 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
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
            <span className="block text-[11px] font-medium text-[#C0C0C0]">From Year</span>
            <input
              type="number"
              min={1980}
              max={2026}
              value={fromYear}
              onChange={(e) => {
                const nextFrom = clampYear(Number(e.target.value), 2010);
                onUpdateConfig({ yearFilter: { from: Math.min(nextFrom, toYear), to: toYear } });
              }}
              className="w-full h-11 md:h-9 px-2.5 rounded-lg bg-[#101013] border border-[#C0C0C0]/25 text-base md:text-xs font-mono tabular-nums text-[#F5F5F5] focus:outline-none focus:border-[#C0C0C0]"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-[#C0C0C0]">To Year</span>
            <input
              type="number"
              min={1980}
              max={2026}
              value={toYear}
              onChange={(e) => {
                const nextTo = clampYear(Number(e.target.value), 2026);
                onUpdateConfig({ yearFilter: { from: fromYear, to: Math.max(nextTo, fromYear) } });
              }}
              className="w-full h-11 md:h-9 px-2.5 rounded-lg bg-[#101013] border border-[#C0C0C0]/25 text-base md:text-xs font-mono tabular-nums text-[#F5F5F5] focus:outline-none focus:border-[#C0C0C0]"
            />
          </label>
        </div>
      ) : null}

      {showBracketSelector ? (
        <div className="space-y-1.5">
          <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#C0C0C0]">
            Bracket Size
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {BRACKET_SIZES.map((size) => {
              const active = config.bracketSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={active}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onUpdateConfig({ bracketSize: size })}
                  className="nl-mb-chrome-chip min-h-[44px] md:min-h-[34px] text-xs font-mono tabular-nums font-bold transition-colors cursor-pointer"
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
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const { config } = props;
  const formatMeta = FORMAT_OPTIONS.find((item) => item.value === config.format) ?? FORMAT_OPTIONS[0];
  const summaryText =
    config.format === 'knockout' || config.format === 'year_cup'
      ? `${config.durationTierSec}s · ${formatMeta.short}-${config.bracketSize}`
      : `${config.durationTierSec}s · ${formatMeta.short}`;

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="nl-mb-chrome-trigger inline-flex items-center gap-2 min-h-[44px] md:min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0]"
      >
        <Sliders className="w-4 h-4 text-[#C0C0C0] shrink-0" aria-hidden="true" />
        <span className="font-mono tabular-nums text-[#F5F5F5]">{summaryText}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#C0C0C0] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <BattleMenuPortal
        open={open}
        triggerRef={triggerRef}
        onClose={() => setOpen(false)}
        width={344}
        align="right"
        maxHeightPx={560}
      >
        <OptionsPopoverContent {...props} />
      </BattleMenuPortal>
    </div>
  );
};
