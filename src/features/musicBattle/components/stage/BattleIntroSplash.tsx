import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeSlash,
  MicrophoneStage,
  MusicNotes,
  Play as PhosphorPlay,
  Sword,
  VinylRecord,
} from '@phosphor-icons/react';
import { CalendarRange, Globe, Layers, RotateCcw } from 'lucide-react';
import { getAllSeededArtistsForCountry } from '../../data/countryArtistSeeds';
import type { BattleArenaStatus } from '../../hooks/useMusicBattleArena';
import { extractPrimaryArtistName } from '../../selection/normalizeArtistName';
import type { InsufficientVerifiedPoolInfo } from '../../services/battleCatalogTypes';
import { fetchArtistPortraitsBatch, type AtlasManifest } from '../../services/musicAtlasClient';
import type {
  BattleBracketSize,
  BattleChampionshipSession,
  BattleCompetitorScope,
  BattleCountryEntry,
  BattleDurationTierSec,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { HardwareRivetCorners } from '../chrome/Y2kChromeMotifs';
import { CountryFlagBadge } from '../common/CountryFlagBadge';
import { CountrySelectorMenu } from '../topbar/CountrySelectorMenu';
import { EraSelectorMenu } from '../topbar/EraSelectorMenu';
import { GenreSelectorMenu } from '../topbar/GenreSelectorMenu';

const CHROME_WAVE_SHEEN_URL =
  'https://images.unsplash.com/photo-1786800185510-ee94f5d27f9b?fm=webp&q=75&w=960&auto=format&fit=crop';

export interface BattleIntroSplashProps {
  countries: readonly BattleCountryEntry[];
  config: BattleSessionConfig;
  status: BattleArenaStatus;
  errorMessage: string | null;
  eraExpandedNotice: string | null;
  session: BattleChampionshipSession | null;
  atlasManifest?: AtlasManifest | null;
  insufficientPool?: InsufficientVerifiedPoolInfo | null;
  onUpdateConfig: (partial: Partial<BattleSessionConfig>) => void;
  onEnterArena: () => void;
  onRestart: () => void;
  onBroadenFilters: () => void;
}

interface LobbyArtistCardEntry {
  artistName: string;
  countryCode: string;
  portraitUrl?: string;
}

const GLOBAL_ICONIC_ARTISTS: readonly LobbyArtistCardEntry[] = [
  { artistName: 'ElGrandeToto', countryCode: 'MA' },
  { artistName: 'Kendrick Lamar', countryCode: 'US' },
  { artistName: 'Dua Lipa', countryCode: 'GB' },
  { artistName: 'Aya Nakamura', countryCode: 'FR' },
  { artistName: 'Amr Diab', countryCode: 'EG' },
  { artistName: 'YOASOBI', countryCode: 'JP' },
  { artistName: 'Saad Lamjarred', countryCode: 'MA' },
  { artistName: 'BTS', countryCode: 'KR' },
  { artistName: 'Anitta', countryCode: 'BR' },
  { artistName: 'Burna Boy', countryCode: 'NG' },
  { artistName: 'Manal', countryCode: 'MA' },
  { artistName: 'SZA', countryCode: 'US' },
  { artistName: 'Wegz', countryCode: 'EG' },
  { artistName: 'Stromae', countryCode: 'FR' },
  { artistName: 'Dizzy DROS', countryCode: 'MA' },
  { artistName: 'Rosalia', countryCode: 'ES' },
];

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

function getArtistMonogram(artistName: string): string {
  const cleaned = artistName.trim();
  if (!cleaned) return 'NL';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

const LobbyShowcaseCard: React.FC<{
  card: (typeof FAN_CARDS)[number];
  entry: LobbyArtistCardEntry;
  portraitUrl?: string;
  index: number;
  isFlipping: boolean;
}> = ({ card, entry, portraitUrl, index, isFlipping }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [portraitUrl, entry.artistName]);

  const showImg = Boolean(portraitUrl && !imgFailed);

  return (
    <div
      data-corner={card.corner}
      data-flipping={isFlipping ? 'true' : 'false'}
      className="mb-intro-fan-card"
      style={{
        transform: `rotate(${card.rotateDeg}deg) translateY(${card.translateY}px)`,
        zIndex: index === 2 || index === 3 ? 3 : index === 1 || index === 4 ? 2 : 1,
      }}
    >
      {showImg ? (
        <img
          src={portraitUrl}
          alt={entry.artistName}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-top"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#27455e] via-[#1b3349] to-[#102030]">
          <span className="font-display text-lg sm:text-2xl font-bold tracking-wider text-[#9dddf0]">
            {getArtistMonogram(entry.artistName)}
          </span>
        </div>
      )}

      <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center rounded bg-[#0c1b29]/80 p-0.5 backdrop-blur-sm border border-white/15">
        <CountryFlagBadge code={entry.countryCode} size="sm" />
      </span>

      <div className="relative z-10 w-full px-1.5 pt-6 pb-1.5 bg-gradient-to-t from-[#08131e]/95 via-[#08131e]/68 to-transparent text-left">
        <span className="block text-[9.5px] sm:text-[11px] font-semibold leading-tight text-[#edf8fc] truncate">
          {entry.artistName}
        </span>
      </div>
    </div>
  );
};

const INTRO_BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32];
const INTRO_GATE_DURATIONS: readonly BattleDurationTierSec[] = [5, 10, 15];

const MODE_OPTIONS: readonly {
  value: BattleCompetitorScope;
  label: string;
  statLabel: string;
  nounPlural: string;
}[] = [
  { value: 'track', label: 'Tracks', statLabel: 'TRACKS', nounPlural: 'tracks' },
  { value: 'artist', label: 'Artists', statLabel: 'ARTISTS', nounPlural: 'artists' },
  { value: 'album', label: 'Albums', statLabel: 'ALBUMS', nounPlural: 'studio albums' },
];

function renderModeIcon(scope: BattleCompetitorScope) {
  if (scope === 'artist') {
    return <MicrophoneStage size={16} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  if (scope === 'album') {
    return <VinylRecord size={16} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  return <MusicNotes size={16} weight="duotone" className="shrink-0" aria-hidden="true" />;
}

export const BattleIntroSplash: React.FC<BattleIntroSplashProps> = ({
  countries,
  config,
  status,
  errorMessage,
  eraExpandedNotice,
  session,
  atlasManifest = null,
  insufficientPool = null,
  onUpdateConfig,
  onEnterArena,
  onRestart,
  onBroadenFilters,
}) => {
  const [sheenFailed, setSheenFailed] = useState(false);
  const [portraitMap, setPortraitMap] = useState<Record<string, string>>({});
  const [visibleIndices, setVisibleIndices] = useState<number[]>([0, 1, 2, 3, 4, 5]);
  const [flippingSlot, setFlippingSlot] = useState<number | null>(null);
  const effectiveSize = session?.roster.length || config.bracketSize;
  const totalDuels = Math.max(1, effectiveSize - 1);
  const canEnter = status === 'ready' && Boolean(session);

  const activeMode =
    MODE_OPTIONS.find((item) => item.value === config.scope) ?? MODE_OPTIONS[0];

  const selectedCountry = countries.find((c) => c.code === config.countryCode);
  const selectedCountryLabel = selectedCountry?.nameEn ?? config.countryCode;

  const showcasePool = useMemo<LobbyArtistCardEntry[]>(() => {
    const out: LobbyArtistCardEntry[] = [];
    const seen = new Set<string>();
    const pushUnique = (artistName: string, countryCode: string, portraitUrl?: string): void => {
      const cleanName = extractPrimaryArtistName(artistName) || artistName.trim();
      const key = cleanName.toLowerCase();
      if (!cleanName || seen.has(key)) return;
      seen.add(key);
      out.push({
        artistName: cleanName,
        countryCode: countryCode && countryCode !== 'ALL' ? countryCode : 'ALL',
        portraitUrl,
      });
    };

    const sessionMatchesCountry =
      Boolean(session?.roster.length) &&
      session?.config.countryCode === config.countryCode;

    if (sessionMatchesCountry && session) {
      for (const comp of session.roster) {
        if (out.length >= 16) break;
        pushUnique(
          comp.artistName,
          comp.countryCode === 'ALL' ? config.countryCode : comp.countryCode,
          comp.artistPortraitUrl,
        );
      }
    }

    if (config.countryCode === 'ALL') {
      for (const entry of GLOBAL_ICONIC_ARTISTS) {
        if (out.length >= 16) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
    } else {
      const seeded = getAllSeededArtistsForCountry(config.countryCode);
      for (const artistName of seeded) {
        if (out.length >= 16) break;
        pushUnique(artistName, config.countryCode);
      }
      if (out.length < 6) {
        for (const entry of GLOBAL_ICONIC_ARTISTS) {
          if (out.length >= 6) break;
          pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
        }
      }
    }

    return out;
  }, [config.countryCode, session]);

  useEffect(() => {
    const count = Math.max(1, showcasePool.length);
    setVisibleIndices(
      Array.from({ length: FAN_CARDS.length }, (_, idx) => idx % count),
    );
    setFlippingSlot(null);
  }, [config.countryCode, showcasePool.length]);

  useEffect(() => {
    const missingNames = showcasePool
      .filter((entry) => !entry.portraitUrl && !portraitMap[entry.artistName.toLowerCase()])
      .map((entry) => entry.artistName)
      .slice(0, 12);

    if (missingNames.length === 0) return;

    const controller = new AbortController();
    void fetchArtistPortraitsBatch(missingNames, controller.signal).then((fetched) => {
      if (controller.signal.aborted || Object.keys(fetched).length === 0) return;
      setPortraitMap((prev) => {
        const next = { ...prev };
        for (const [name, url] of Object.entries(fetched)) {
          next[name.toLowerCase()] = url;
        }
        return next;
      });
    });

    return () => controller.abort();
  }, [showcasePool]);

  useEffect(() => {
    if (showcasePool.length <= FAN_CARDS.length || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let slotCursor = 0;
    let poolCursor = FAN_CARDS.length;
    let flipTimer: number | null = null;

    const intervalId = window.setInterval(() => {
      const targetSlot = slotCursor % FAN_CARDS.length;
      const nextPoolIndex = poolCursor % showcasePool.length;
      slotCursor += 1;
      poolCursor += 1;

      setFlippingSlot(targetSlot);
      flipTimer = window.setTimeout(() => {
        setVisibleIndices((prev) => {
          const next = [...prev];
          next[targetSlot] = nextPoolIndex;
          return next;
        });
        setFlippingSlot((curr) => (curr === targetSlot ? null : curr));
      }, 210);
    }, 3500);

    return () => {
      window.clearInterval(intervalId);
      if (flipTimer !== null) window.clearTimeout(flipTimer);
    };
  }, [showcasePool.length, config.countryCode]);

  const statBoxes = [
    { value: effectiveSize, label: activeMode.statLabel },
    { value: 4, label: 'DIVISIONS' },
    { value: totalDuels, label: 'DUELS' },
    { value: 1, label: 'CROWN' },
  ];

  const showWidenEra = Boolean(insufficientPool?.hasYearFilter || config.yearFilter);
  const showAllGenresInCountry =
    config.countryCode !== 'ALL' && config.genreId !== 'all';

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

          <div
            className="mb-intro-fan relative z-10"
            aria-label={`Featured contenders for ${selectedCountryLabel}`}
          >
            {FAN_CARDS.map((card, index) => {
              const poolIdx = visibleIndices[index] ?? index % Math.max(1, showcasePool.length);
              const entry = showcasePool[poolIdx] ?? GLOBAL_ICONIC_ARTISTS[index];
              const resolvedPortrait =
                entry.portraitUrl || portraitMap[entry.artistName.toLowerCase()];
              return (
                <LobbyShowcaseCard
                  key={`fan-${index}`}
                  card={card}
                  entry={entry}
                  portraitUrl={resolvedPortrait}
                  index={index}
                  isFlipping={flippingSlot === index}
                />
              );
            })}
          </div>

          <p className="relative z-10 max-w-xl text-sm sm:text-base text-[#d2e9f4] leading-relaxed text-balance">
            {effectiveSize} {activeMode.nounPlural} are in. Nobody knows the order. Each duel plays{' '}
            {config.durationTierSec}s from both sides, and you decide who advances all the way to
            the crown.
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

        {/* Pre-Battle Setup Console */}
        <div
          aria-label="Pre-battle tournament setup"
          className="mb-glass rounded-2xl p-3.5 sm:p-4 w-full max-w-3xl flex flex-col items-center gap-3"
        >
          {/* 3-Way Tournament Mode Segmented Control */}
          <div
            className="mb-mode-segmented w-full sm:w-auto"
            role="group"
            aria-label="Tournament mode"
          >
            {MODE_OPTIONS.map((mode) => {
              const active = config.scope === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={active}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onUpdateConfig({ scope: mode.value })}
                  className="mb-mode-segmented-btn"
                >
                  {renderModeIcon(mode.value)}
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {/* Primary Market / Genre / Era Filters */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2.5">
            <CountrySelectorMenu
              countries={countries}
              selectedCode={config.countryCode}
              atlasManifest={atlasManifest}
              onSelect={(countryCode) => onUpdateConfig({ countryCode })}
            />

            <GenreSelectorMenu
              selectedGenreId={config.genreId}
              onSelect={(genreId) => onUpdateConfig({ genreId })}
            />

            <EraSelectorMenu
              selectedEraId={config.eraPreset}
              onSelect={(preset) =>
                onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter })
              }
            />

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
        </div>

        {eraExpandedNotice ? (
          <p role="status" className="text-xs font-mono font-semibold text-[#20627a]">
            {eraExpandedNotice}
          </p>
        ) : null}

        {status === 'error' ? (
          <div
            role="alert"
            className="mb-glass rounded-2xl p-5 max-w-xl w-full flex flex-col items-center gap-3.5 border border-[#b8295b]/50"
          >
            <Sword size={26} weight="duotone" className="text-[#b8295b]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#162736] leading-relaxed">
                {errorMessage ?? 'Could not fetch enough verified contenders for this configuration.'}
              </p>
              {insufficientPool ? (
                <p className="text-xs font-mono text-[#466178]">
                  Found {insufficientPool.foundCount} verified {activeMode.nounPlural} (need at least{' '}
                  {insufficientPool.requiredCount}) — foreign storefront tracks are strictly blocked.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {showWidenEra ? (
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ eraPreset: 'all', yearFilter: null })}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#20627a] text-white font-bold text-xs cursor-pointer hover:bg-[#174c60] transition-colors"
                >
                  <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  <span>Widen Era (All-Time)</span>
                </button>
              ) : null}
              {showAllGenresInCountry ? (
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ genreId: 'all' })}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-[#20627a] text-white font-bold text-xs cursor-pointer hover:bg-[#174c60] transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  <span>All Genres in {selectedCountryLabel}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onRestart}
                className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                <span>Retry Draw</span>
              </button>
              <button
                type="button"
                onClick={onBroadenFilters}
                className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#20627a]" strokeWidth={1.8} aria-hidden="true" />
                <span>Switch to Global Arena</span>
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
