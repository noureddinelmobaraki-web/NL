import React from 'react';
import { Eye, EyeOff, Play, RotateCcw, Swords } from 'lucide-react';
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
import { CountrySelectorMenu } from '../topbar/CountrySelectorMenu';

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
      className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col items-center text-center gap-6"
    >
      <div className="space-y-3 w-full flex flex-col items-center">
        <span className="font-mono text-[11px] font-bold tracking-[0.26em] uppercase text-[#f5f347]">
          BROADCAST KNOCKOUT TOURNAMENT
        </span>
        <h1 className="mb-chromatic-title text-5xl sm:text-7xl md:text-[84px] px-2">
          MUSIC BATTLE
        </h1>
      </div>

      <div className="mb-intro-fan" aria-hidden="true">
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

      <p className="max-w-xl text-sm sm:text-base text-slate-200 leading-relaxed text-balance">
        {effectiveSize} tracks are in. Nobody knows the order. Each duel plays{' '}
        {config.durationTierSec}s of both tracks, and you decide who goes through, all the way to
        the final.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-2xl">
        {statBoxes.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl bg-[#110d1b]/90 border border-white/14 px-3 py-3 flex flex-col items-center justify-center gap-0.5 shadow-lg"
          >
            <span className="font-display text-2xl sm:text-3xl font-black italic text-[#f5f347] tabular-nums leading-none">
              {stat.value}
            </span>
            <span className="font-mono text-[11px] font-bold tracking-[0.14em] text-slate-300">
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
            className="min-h-[40px] max-w-[168px] px-3 pr-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-[#f5f347] cursor-pointer"
          >
            {BATTLE_GENRES.map((genre) => (
              <option key={genre.id} value={genre.id} className="bg-[#09070f] text-slate-100">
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
            className="min-h-[40px] max-w-[144px] px-3 pr-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-[#f5f347] cursor-pointer"
          >
            {BATTLE_ERA_PRESETS.map((era) => (
              <option key={era.id} value={era.id} className="bg-[#09070f] text-slate-100">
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
          onClick={() => onUpdateConfig({ blindMode: !config.blindMode })}
          className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl border text-xs font-mono font-bold transition-colors cursor-pointer whitespace-nowrap ${
            config.blindMode
              ? 'bg-[#00e5ff]/20 border-[#00e5ff] text-[#00e5ff]'
              : 'bg-white/[0.06] border-white/15 text-slate-200 hover:bg-white/[0.11]'
          }`}
        >
          {config.blindMode ? (
            <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>Blind Audio</span>
        </button>
      </div>

      {eraExpandedNotice ? (
        <p role="status" className="text-xs font-mono text-[#f5f347]">
          {eraExpandedNotice}
        </p>
      ) : null}

      {status === 'error' ? (
        <div
          role="alert"
          className="mb-glass rounded-2xl p-5 max-w-lg w-full flex flex-col items-center gap-3 border border-[#ff1e8a]/45"
        >
          <Swords className="w-7 h-7 text-[#ff1e8a]" aria-hidden="true" />
          <p className="text-sm text-slate-200 leading-relaxed">
            {errorMessage ?? 'Could not fetch enough playable tracks for this configuration.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-[#f5f347] text-[#09070f] font-bold text-xs uppercase cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Draw</span>
            </button>
            <button
              type="button"
              onClick={onBroadenFilters}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full bg-white/10 hover:bg-white/16 border border-white/20 text-white text-xs font-semibold cursor-pointer"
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
          <Play className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
          <span>{status === 'loading' ? 'LOADING DRAW...' : 'ENTER THE ARENA'}</span>
        </button>
      )}
    </section>
  );
};
