import React, { useState } from 'react';
import { Eye, EyeSlash, Play as PhosphorPlay, Sword } from '@phosphor-icons/react';
import { RotateCcw } from 'lucide-react';
import { BATTLE_ERA_PRESETS, getBattleEraPresetById } from '../../data/battleEras';
import { BATTLE_GENRES } from '../../data/battleGenres';
import type { BattleArenaStatus } from '../../hooks/useMusicBattleArena';
import type {
  BattleBracketSize,
  BattleChampionshipSession,
  BattleCountryEntry,
  BattleDurationTierSec,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { HardwareRivetCorners } from '../chrome/Y2kChromeMotifs';
import { CountrySelectorMenu } from '../topbar/CountrySelectorMenu';

const CHROME_WAVE_SHEEN_URL =
  'https://images.unsplash.com/photo-1786800185510-ee94f5d27f9b?fm=webp&q=75&w=960&auto=format&fit=crop';

export interface BattleIntroSplashProps {
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  status: BattleArenaStatus;
  errorMessage: string | null;
  eraExpandedNotice: string | null;
  session: BattleChampionshipSession | null;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onEnterArena: () => void;
  onRestart: () => void;
  onBroadenFilters: () => void;
}

const FAN_CARDS: readonly {
  corner: 'red' | 'blue';
  rotateDeg: number;
  translateY: number;
}[] = [
  { corner: 'red', rotateDeg: -14, translateY: 16 },
  { corner: 'blue', rotateDeg: -8, translateY: 6 },
  { corner: 'red', rotateDeg: -3, translateY: 0 },
  { corner: 'blue', rotateDeg: 3, translateY: 0 },
  { corner: 'red', rotateDeg: 8, translateY: 6 },
  { corner: 'blue', rotateDeg: 14, translateY: 16 },
];

const INTRO_BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32];
const INTRO_GATE_DURATIONS: readonly BattleDurationTierSec[] = [5, 10, 15];

export const BattleIntroSplash: React.FC<BattleIntroSplashProps> = ({
  countries,
  config,
  status,
  errorMessage,
  eraExpandedNotice,
  session,
  onUpdateConfig,
  onEnterArena,
  onRestart,
  onBroadenFilters,
}) => {
  const [sheenFailed, setSheenFailed] = useState(false);
  const effectiveSize = session?.roster.length || config.bracketSize;
  const totalDuels = Math.max(1, effectiveSize - 1);
  const canEnter = status === 'ready' && Boolean(session);

  const statBoxes = [
    { value: effectiveSize, label: 'TRACKS' },
    { value: 4, label: 'DIVISIONS' },
    { value: totalDuels, label: 'DUELS' },
    { value: 1, label: 'CROWN' },
  ];

  return (
    <section
      aria-label="Music Battle Tournament Intro"
      className="max-w-4xl mx-auto px-2 sm:px-4 py-3 sm:py-5"
    >
      <div className="mb-chrome-intro-deck relative px-4 sm:px-8 py-6 sm:py-8 flex flex-col items-center text-center gap-6">
        <HardwareRivetCorners />

        {/* Inset dark-chrome media viewport */}
        <div className="mb-chrome-intro-viewport mb-lcd-surface w-full px-4 sm:px-7 py-6 sm:py-7 flex flex-col items-center gap-5">
          {!sheenFailed ? (
            <img
              src={CHROME_WAVE_SHEEN_URL}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setSheenFailed(true)}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-screen"
            />
          ) : null}

          <div className="relative z-10 space-y-2 w-full flex flex-col items-center">
            <span className="font-mono text-[11px] font-bold tracking-[0.26em] uppercase text-[#7cd3e8]">
              SIGNAL MESH · KNOCKOUT TOURNAMENT
            </span>
            <h1 className="font-display italic font-bold tracking-tight text-4xl sm:text-6xl md:text-[74px] leading-none text-[#e5f4fa] px-2">
              MUSIC BATTLE
            </h1>
          </div>

          <div className="mb-intro-fan relative z-10" aria-hidden="true">
            {FAN_CARDS.map((card, index) => (
              <div
                key={`fan-${index}`}
                data-corner={card.corner}
                className="mb-intro-fan-card"
                style={{
                  transform: `rotate(${card.rotateDeg}deg) translateY(${card.translateY}px)`,
                  zIndex: index === 2 || index === 3 ? 3 : index === 1 || index === 4 ? 2 : 1,
                }}
              >
                <span>?</span>
              </div>
            ))}
          </div>

          <p className="relative z-10 max-w-xl text-sm sm:text-base text-[#d2e9f4] leading-relaxed text-balance">
            {effectiveSize} tracks are in. Nobody knows the order. Each duel plays{' '}
            {config.durationTierSec}s of both tracks, and you decide who goes through, all the way to
            the final.
          </p>
        </div>

        {/* Recessed LCD Stat Readouts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-2xl">
          {statBoxes.map((stat) => (
            <div
              key={stat.label}
              className="mb-chrome-stat-cell mb-lcd-surface px-3 py-3 flex flex-col items-center justify-center gap-0.5"
            >
              <span className="mb-chrome-stat-value text-2xl sm:text-3xl font-bold italic tabular-nums leading-none">
                {stat.value}
              </span>
              <span className="mb-chrome-stat-label font-mono text-[11px] font-bold tracking-[0.14em]">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

        <div
          aria-label="Pre-battle tournament setup"
          className="mb-glass rounded-2xl p-3.5 sm:p-4 w-full max-w-3xl flex flex-wrap items-center justify-center gap-2.5"
        >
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
              className="mb-chrome-select min-h-[40px] max-w-[168px] px-3 pr-7 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[#20627a] cursor-pointer"
            >
              {BATTLE_GENRES.map((genre) => (
                <option key={genre.id} value={genre.id}>
                  {genre.labelEn}
                </option>
              ))}
            </select>
          </label>

          <label className="relative shrink-0">
            <span className="sr-only">Generation / Decade</span>
            <select
              value={config.eraPreset ?? 'all'}
              onChange={(e) => {
                const preset = getBattleEraPresetById(e.target.value);
                onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter });
              }}
              aria-label="Select generation or decade"
              className="mb-chrome-select min-h-[40px] max-w-[144px] px-3 pr-7 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[#20627a] cursor-pointer"
            >
              {BATTLE_ERA_PRESETS.map((era) => (
                <option key={era.id} value={era.id}>
                  {era.shortLabel}
                </option>
              ))}
            </select>
          </label>

          <div
            className="mb-segmented shrink-0"
            role="group"
            aria-label="Bracket size"
          >
            {INTRO_BRACKET_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={config.bracketSize === size}
                onClick={() => onUpdateConfig({ bracketSize: size })}
              >
                {size}
              </button>
            ))}
          </div>

          <div
            className="mb-segmented shrink-0"
            role="group"
            aria-label="Listen gate duration"
          >
            {INTRO_GATE_DURATIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                aria-pressed={config.durationTierSec === sec}
                onClick={() => onUpdateConfig({ durationTierSec: sec })}
              >
                {sec}s
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={config.blindMode}
            data-active={config.blindMode ? 'true' : 'false'}
            onClick={() => onUpdateConfig({ blindMode: !config.blindMode })}
            className="mb-topbar-pill inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            {config.blindMode ? (
              <EyeSlash size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
            ) : (
              <Eye size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
            )}
            <span>Blind Audio</span>
          </button>
        </div>

        {eraExpandedNotice ? (
          <p role="status" className="text-xs font-mono font-semibold text-[#20627a]">
            {eraExpandedNotice}
          </p>
        ) : null}

        {status === 'error' ? (
          <div
            role="alert"
            className="mb-glass rounded-2xl p-5 max-w-lg w-full flex flex-col items-center gap-3 border border-[#b8295b]/50"
          >
            <Sword size={26} weight="duotone" className="text-[#b8295b]" aria-hidden="true" />
            <p className="text-sm text-[#162736] leading-relaxed">
              {errorMessage ?? 'Could not fetch enough playable tracks for this configuration.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-[#20627a] text-white font-bold text-xs uppercase cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Retry Draw</span>
              </button>
              <button
                type="button"
                onClick={onBroadenFilters}
                className="mb-topbar-pill inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer"
              >
                <span>Broaden to Global</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={!canEnter}
            onClick={onEnterArena}
            className="mb-cta-yellow"
          >
            <PhosphorPlay size={18} weight="fill" className="shrink-0" aria-hidden="true" />
            <span>{status === 'loading' ? 'LOADING DRAW...' : 'ENTER THE ARENA'}</span>
          </button>
        )}
      </div>
    </section>
  );
};
