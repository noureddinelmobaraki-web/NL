import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Eye,
  EyeSlash,
  MicrophoneStage,
  MusicNotes,
  Play as PhosphorPlay,
  Sword,
  VinylRecord,
} from '@phosphor-icons/react';
import { ArrowLeft, CalendarRange, Globe, Layers, RotateCcw } from 'lucide-react';
import {
  useOrbitalPortraitRelay,
  type UniqueOrbitalPortrait,
} from '../../hooks/useOrbitalPortraitRelay';
import type { BattleArenaStatus } from '../../hooks/useMusicBattleArena';
import type { InsufficientVerifiedPoolInfo } from '../../services/battleCatalogTypes';
import {
  computeAtlasGlobalTotals,
  fetchAtlasManifest,
  type AtlasManifest,
} from '../../services/musicAtlasClient';
import type {
  BattleBracketSize,
  BattleChampionshipSession,
  BattleCompetitorScope,
  BattleCountryEntry,
  BattleDurationTierSec,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { CountrySelectorMenu } from '../topbar/CountrySelectorMenu';
import { EraSelectorMenu } from '../topbar/EraSelectorMenu';
import { GenreSelectorMenu } from '../topbar/GenreSelectorMenu';
import { AlbumsCardArt } from './art/AlbumsCardArt';
import { ArtistsCardArt } from './art/ArtistsCardArt';
import { TracksCardArt } from './art/TracksCardArt';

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

const ATLAS_REFRESH_INTERVAL_MS = 180_000;

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 120,
  damping: 20,
};

const INTRO_BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32, 64, 128];
const INTRO_GATE_DURATIONS: readonly BattleDurationTierSec[] = [5, 10, 15];

const FAN_MODE_CARDS: readonly {
  value: BattleCompetitorScope;
  label: string;
  nounPlural: string;
  rotationDeg: number;
  offsetYPx: number;
}[] = [
  {
    value: 'artist',
    label: 'Artists',
    nounPlural: 'artists',
    rotationDeg: -7,
    offsetYPx: 8,
  },
  {
    value: 'track',
    label: 'Tracks',
    nounPlural: 'tracks',
    rotationDeg: 0,
    offsetYPx: 0,
  },
  {
    value: 'album',
    label: 'Albums',
    nounPlural: 'studio albums',
    rotationDeg: 7,
    offsetYPx: 8,
  },
];

const NUMBER_FMT = new Intl.NumberFormat();

function renderModeIcon(scope: BattleCompetitorScope, size = 18) {
  if (scope === 'artist') {
    return <MicrophoneStage size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  if (scope === 'album') {
    return <VinylRecord size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  return <MusicNotes size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
}

function renderCardArtwork(scope: BattleCompetitorScope) {
  if (scope === 'artist') {
    return <ArtistsCardArt className="w-full h-full object-cover" />;
  }
  if (scope === 'album') {
    return <AlbumsCardArt className="w-full h-full object-cover" />;
  }
  return <TracksCardArt className="w-full h-full object-cover" />;
}

const OrbitalArtistRing: React.FC<{
  layer: 'back' | 'front';
  slots: ReadonlyArray<UniqueOrbitalPortrait>;
  visible: boolean;
  dimmed?: boolean;
}> = ({ layer, slots, visible, dimmed = false }) => {
  if (!visible || slots.length === 0) return null;
  const quantity = slots.length;

  return (
    <div
      className={`gm-orbital-layer gm-orbital-layer--${layer}`}
      data-orbit-layer={layer}
      data-dimmed={dimmed ? 'true' : 'false'}
      aria-hidden="true"
    >
      <div
        className="gm-orbital-ring"
        style={{ '--quantity': quantity } as React.CSSProperties}
      >
        {slots.map((slot, slotIndex) => (
          <div
            key={`orbital-${layer}-slot-${slotIndex}`}
            className="gm-orbital-card"
            data-slot-index={slotIndex}
            data-artist-key={slot.key}
            style={{ '--index': slotIndex } as React.CSSProperties}
          >
            {slot.prevUrl && slot.prevUrl !== slot.url ? (
              <img
                src={slot.prevUrl}
                alt=""
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                className="gm-orbital-img-layer"
              />
            ) : null}
            <img
              key={`incoming-${slot.swapId}`}
              src={slot.url}
              alt=""
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`gm-orbital-img-layer ${
                slot.prevUrl && slot.prevUrl !== slot.url ? 'gm-orbital-img-layer--entering' : ''
              }`}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

interface OrbitalLobbyStageProps {
  lobbyStep: 'mode' | 'configure';
  countryCode: string;
  genreId: string;
  session: BattleChampionshipSession | null;
  liveManifest: AtlasManifest | null;
  children: React.ReactNode;
}

const OrbitalLobbyStage: React.FC<OrbitalLobbyStageProps> = React.memo(
  ({ lobbyStep, countryCode, genreId, session, liveManifest, children }) => {
    const { slots: uniqueOrbitalSlots, hasEnoughOrbitalPortraits } =
      useOrbitalPortraitRelay({
        lobbyStep,
        countryCode,
        genreId,
        session,
        liveManifest,
      });

    return (
      <div className="gm-orbit-stage">
        <OrbitalArtistRing
          layer="back"
          slots={uniqueOrbitalSlots}
          visible={hasEnoughOrbitalPortraits}
        />
        {children}
        <OrbitalArtistRing
          layer="front"
          slots={uniqueOrbitalSlots}
          visible={hasEnoughOrbitalPortraits}
          dimmed={lobbyStep === 'configure'}
        />
      </div>
    );
  },
);
OrbitalLobbyStage.displayName = 'OrbitalLobbyStage';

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
  const [lobbyStep, setLobbyStep] = useState<'mode' | 'configure'>('mode');
  const [liveManifest, setLiveManifest] = useState<AtlasManifest | null>(atlasManifest);

  useEffect(() => {
    if (atlasManifest) {
      setLiveManifest(atlasManifest);
    }
  }, [atlasManifest]);

  // Auto-refresh Live Atlas Catalog Counter on visibilitychange & every 3 minutes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const pollManifest = (force: boolean): void => {
      void fetchAtlasManifest(undefined, force)
        .then((manifest) => {
          if (active && manifest) {
            setLiveManifest(manifest);
          }
        })
        .catch(() => {
          // Silently ignore aborted or offline manifest refresh
        });
    };

    if (!liveManifest) {
      pollManifest(false);
    }

    const handleVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        pollManifest(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    const timer = window.setInterval(() => pollManifest(true), ATLAS_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(timer);
    };
  }, []);

  const canEnter = status === 'ready' && Boolean(session);

  const activeMode =
    FAN_MODE_CARDS.find((item) => item.value === config.scope) ?? FAN_MODE_CARDS[1];

  const selectedCountry = countries.find((c) => c.code === config.countryCode);
  const selectedCountryLabel = selectedCountry?.nameEn ?? config.countryCode;

  const activeAtlasCounts = useMemo(() => {
    if (!liveManifest) return null;
    const countryStats =
      config.countryCode !== 'ALL' ? liveManifest.countries?.[config.countryCode] : undefined;
    if (countryStats && countryStats.artists > 0) {
      return {
        scopeLabel: selectedCountryLabel,
        countries: 0,
        artists: countryStats.artists,
        tracks: countryStats.tracks,
        albums: countryStats.albums,
      };
    }
    const totals = computeAtlasGlobalTotals(liveManifest);
    return {
      scopeLabel: 'Global Atlas',
      countries: totals.countries,
      artists: totals.artists,
      tracks: totals.tracks,
      albums: totals.albums,
    };
  }, [liveManifest, config.countryCode, selectedCountryLabel]);

  const showWidenEra = Boolean(insufficientPool?.hasYearFilter || config.yearFilter);
  const showAllGenresInCountry =
    config.countryCode !== 'ALL' && config.genreId !== 'all';

  const handleSelectFanMode = (scope: BattleCompetitorScope): void => {
    onUpdateConfig({ scope });
    setLobbyStep('configure');
  };

  return (
    <section
      aria-label="Music Battle Tournament Intro"
      className="gm-lobby-stage"
    >
      {/* Full-Viewport Soft Smoked Radial Scrim */}
      <div className="gm-lobby-vignette" aria-hidden="true" />

      {/* Top Hero Header Block: Dramatic Title + Compact Live Atlas Counter */}
      <div className="gm-lobby-header relative z-[15] flex-none w-full max-w-3xl mx-auto flex flex-col items-center text-center gap-2.5">
        <header className="flex flex-col items-center">
          <h1 className="gm-display-title gm-display-title--lobby text-4xl sm:text-5xl xl:text-[68px]">
            MUSIC BATTLE
          </h1>
        </header>

        {activeAtlasCounts ? (
          <div
            aria-label="Live Atlas Catalog Counter"
            className="gm-atlas-counter text-[11px] sm:text-xs"
          >
            <span className="inline-flex items-center gap-2 font-mono font-semibold uppercase tracking-[0.16em] text-[#F5F5F5]">
              <span className="gm-live-dot" aria-hidden="true" />
              <span>{activeAtlasCounts.scopeLabel}</span>
            </span>
            <span className="hidden sm:inline text-[#C0C0C0]/40" aria-hidden="true">
              /
            </span>
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 gm-mono-stat">
              {activeAtlasCounts.countries > 0 ? (
                <span className="text-[#C0C0C0]">
                  <strong className="text-[#F5F5F5] font-semibold">
                    {NUMBER_FMT.format(activeAtlasCounts.countries)}
                  </strong>{' '}
                  Countries
                </span>
              ) : null}
              <span className="text-[#C0C0C0]">
                <strong className="text-[#F5F5F5] font-semibold">
                  {NUMBER_FMT.format(activeAtlasCounts.artists)}
                </strong>{' '}
                Artists
              </span>
              <span className="text-[#C0C0C0]">
                <strong className="text-[#F5F5F5] font-semibold">
                  {NUMBER_FMT.format(activeAtlasCounts.tracks)}
                </strong>{' '}
                Tracks
              </span>
              <span className="text-[#C0C0C0]">
                <strong className="text-[#F5F5F5] font-semibold">
                  {NUMBER_FMT.format(activeAtlasCounts.albums)}
                </strong>{' '}
                Albums
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* 3-Layer Concentric 3D Orbital Stage: Back (z:1) + Interactive Royal Gold Hub (z:2) + Front 85% Ghosted (z:3) */}
      <OrbitalLobbyStage
        lobbyStep={lobbyStep}
        countryCode={config.countryCode}
        genreId={config.genreId}
        session={session}
        liveManifest={liveManifest}
      >
        <div className="gm-glass-hub">
          <AnimatePresence mode="wait">
            {lobbyStep === 'mode' ? (
              <motion.div
                key="lobby-step-mode"
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                transition={SPRING_TRANSITION}
                className="w-full flex flex-col items-center"
              >
                <div
                  className="gm-glass-fan"
                  role="group"
                  aria-label="Choose tournament mode"
                >
                  {FAN_MODE_CARDS.map((card) => (
                    <button
                      key={card.value}
                      type="button"
                      onClick={() => handleSelectFanMode(card.value)}
                      style={
                        {
                          '--r': card.rotationDeg,
                          '--ty': card.offsetYPx,
                        } as React.CSSProperties
                      }
                      className="gm-glass-card group"
                      aria-label={`Select ${card.label} mode`}
                    >
                      <span
                        className="absolute inset-0 overflow-hidden rounded-[14px] pointer-events-none"
                        aria-hidden="true"
                      >
                        {renderCardArtwork(card.value)}
                      </span>
                      <span className="relative z-10 mt-auto w-full px-3 pb-5 pt-4 text-center flex flex-col items-center gap-1">
                        <span className="gm-card-art-label text-lg sm:text-xl font-semibold tracking-[0.06em] uppercase">
                          {card.label}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="lobby-step-configure"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={SPRING_TRANSITION}
                aria-label="Pre-battle tournament setup"
                className="gm-glass-panel w-full max-w-2xl p-4 sm:p-5 flex flex-col gap-3.5 text-left"
              >
                {/* Header Row: Back + Active Mode Pill */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D4AF37]/25">
                  <button
                    type="button"
                    aria-label="Change Mode"
                    onClick={() => setLobbyStep('mode')}
                    className="gm-hud-btn text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back</span>
                  </button>

                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#18140d]/90 border border-[#D4AF37]/40 text-[#F3DF9C]">
                    {renderModeIcon(activeMode.value, 18)}
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F5F5F5]">
                      {activeMode.label}
                    </span>
                  </div>
                </div>

                {/* Portal Selectors: Country / Genre / Era */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Country
                    </span>
                    <CountrySelectorMenu
                      countries={countries}
                      selectedCode={config.countryCode}
                      atlasManifest={liveManifest}
                      fullWidth
                      onSelect={(countryCode) => onUpdateConfig({ countryCode })}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Genre
                    </span>
                    <GenreSelectorMenu
                      selectedGenreId={config.genreId}
                      fullWidth
                      onSelect={(genreId) => onUpdateConfig({ genreId })}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Era
                    </span>
                    <EraSelectorMenu
                      selectedEraId={config.eraPreset}
                      fullWidth
                      onSelect={(preset) =>
                        onUpdateConfig({ eraPreset: preset.id, yearFilter: preset.yearFilter })
                      }
                    />
                  </div>
                </div>

                {/* Bracket Size (8 / 16 / 32 / 64 / 128) */}
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                    Bracket Size
                  </span>
                  <div
                    className="grid grid-cols-5 gap-1.5"
                    role="group"
                    aria-label="Bracket size"
                  >
                    {INTRO_BRACKET_SIZES.map((size) => {
                      const active = config.bracketSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={active}
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onUpdateConfig({ bracketSize: size })}
                          className="nl-mb-chrome-chip min-h-[40px] text-xs font-mono font-bold tabular-nums cursor-pointer"
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Listen Gate + Blind Audio */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Listen Gate
                    </span>
                    <div
                      className="inline-flex items-center gap-1.5"
                      role="group"
                      aria-label="Listen gate duration"
                    >
                      {INTRO_GATE_DURATIONS.map((sec) => {
                        const active = config.durationTierSec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            aria-pressed={active}
                            data-active={active ? 'true' : 'false'}
                            onClick={() => onUpdateConfig({ durationTierSec: sec })}
                            className="nl-mb-chrome-chip min-h-[40px] px-3.5 text-xs font-mono font-bold tabular-nums cursor-pointer"
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={config.blindMode}
                    data-active={config.blindMode ? 'true' : 'false'}
                    onClick={() => onUpdateConfig({ blindMode: !config.blindMode })}
                    className="nl-mb-chrome-chip inline-flex items-center gap-2 min-h-[40px] px-3.5 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {config.blindMode ? (
                      <EyeSlash size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                    ) : (
                      <Eye size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
                    )}
                    <span>Blind Audio: {config.blindMode ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {eraExpandedNotice ? (
                  <p
                    role="status"
                    className="text-xs font-mono text-[#F5F5F5] px-3 py-2 rounded-lg bg-[#480048]/35 border border-[#C0C0C0]/25"
                  >
                    {eraExpandedNotice}
                  </p>
                ) : null}

                {/* Primary Crimson CTA or Error Recovery */}
                {status === 'error' ? (
                  <div
                    role="alert"
                    className="rounded-lg p-4 bg-[#101013]/92 border border-[#8B0000]/75 flex flex-col items-center text-center gap-3"
                  >
                    <Sword size={24} weight="duotone" className="text-[#C0C0C0]" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#F5F5F5] leading-relaxed">
                        {errorMessage ?? 'Could not fetch enough verified contenders for this configuration.'}
                      </p>
                      {insufficientPool ? (
                        <p className="text-xs font-mono text-[#C0C0C0]">
                          Found {insufficientPool.foundCount} verified {activeMode.nounPlural} (need at least{' '}
                          {insufficientPool.requiredCount}).
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {showWidenEra ? (
                        <button
                          type="button"
                          onClick={() => onUpdateConfig({ eraPreset: 'all', yearFilter: null })}
                          className="gm-cta-crimson inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold cursor-pointer"
                        >
                          <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                          <span>Widen Era</span>
                        </button>
                      ) : null}
                      {showAllGenresInCountry ? (
                        <button
                          type="button"
                          onClick={() => onUpdateConfig({ genreId: 'all' })}
                          className="gm-cta-crimson inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                          <span>All Genres in {selectedCountryLabel}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={onRestart}
                        className="gm-hud-btn text-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                        <span>Retry Draw</span>
                      </button>
                      <button
                        type="button"
                        onClick={onBroadenFilters}
                        className="gm-hud-btn text-xs"
                      >
                        <Globe className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                        <span>Global Arena</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canEnter}
                    onClick={onEnterArena}
                    className="gm-cta-crimson w-full min-h-[48px] px-5 py-3 flex items-center justify-center gap-2.5 text-sm font-mono font-bold tracking-[0.18em] uppercase cursor-pointer"
                  >
                    <PhosphorPlay size={18} weight="fill" className="shrink-0" aria-hidden="true" />
                    <span>{status === 'loading' ? 'LOADING DRAW...' : 'ENTER THE ARENA'}</span>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </OrbitalLobbyStage>
    </section>
  );
};
