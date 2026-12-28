import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import {
  Eye,
  EyeSlash,
  MicrophoneStage,
  MusicNotes,
  Play as PhosphorPlay,
  Sword,
  VinylRecord,
} from '@phosphor-icons/react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  Globe,
  Layers,
  RotateCcw,
} from 'lucide-react';
import {
  BATTLE_ERA_PRESETS,
  getBattleEraPresetById,
  type BattleEraPresetId,
} from '../../data/battleEras';
import { BATTLE_GENRES, getBattleGenreById } from '../../data/battleGenres';
import {
  useOrbitalPortraitRelay,
  type UniqueOrbitalPortrait,
} from '../../hooks/useOrbitalPortraitRelay';
import type { BattleArenaStatus } from '../../hooks/useMusicBattleArena';
import type { InsufficientVerifiedPoolInfo } from '../../services/battleCatalogTypes';
import {
  computeAtlasGlobalTotals,
  fetchAtlasManifest,
  getAvailableBracketSizes,
  getAvailableContenderCount,
  type AtlasManifest,
} from '../../services/musicAtlasClient';
import type {
  BattleChampionshipSession,
  BattleCompetitorScope,
  BattleCountryEntry,
  BattleDurationTierSec,
  BattleSessionConfig,
} from '../../types/battleTypes';
import { hasOpenBattleMenuPortal } from '../topbar/BattleMenuPortal';
import { CountrySelectorMenu } from '../topbar/CountrySelectorMenu';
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

type LobbyStep = 'mode' | 'country' | 'style' | 'rules';
type SetupStep = Exclude<LobbyStep, 'mode'>;

const ATLAS_REFRESH_INTERVAL_MS = 180_000;
const MOBILE_QUERY = '(max-width: 767px)';

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 120,
  damping: 20,
};

const INTRO_GATE_DURATIONS: readonly BattleDurationTierSec[] = [5, 10, 15];

const SETUP_STEPS: readonly { id: SetupStep; number: string; label: string }[] = [
  { id: 'country', number: '01', label: 'Market' },
  { id: 'style', number: '02', label: 'Genre & Era' },
  { id: 'rules', number: '03', label: 'Rules' },
];

const ERA_PILL_LABELS: Record<BattleEraPresetId, string> = {
  all: 'All Eras',
  classic: 'Classic',
  '1990s': '90s',
  '2000s': '00s',
  '2010s': '10s',
  '2020s': '20s',
};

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

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  return isMobile;
}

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

interface RackFocusStepProps {
  stepKey: string;
  isMobile: boolean;
  prefersReducedMotion: boolean;
  ariaLabel: string;
  children: React.ReactNode;
}

const RackFocusStep = React.forwardRef<HTMLDivElement, RackFocusStepProps>(
  ({ stepKey, isMobile, prefersReducedMotion, ariaLabel, children }, forwardedRef) => {
    const localRef = useRef<HTMLDivElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLDivElement | null) => {
        localRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef],
    );

    const motionSpec = useMemo(() => {
      if (prefersReducedMotion) {
        return {
          initial: { opacity: 0 },
          animate: { opacity: 1, transition: { duration: 0.12 } },
          exit: { opacity: 0, transition: { duration: 0.1 } },
        };
      }
      if (isMobile) {
        return {
          initial: { opacity: 0, scale: 1.015, filter: 'blur(6px)' },
          animate: {
            opacity: 1,
            scale: 1,
            filter: 'blur(0px)',
            transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
          },
          exit: {
            opacity: 0,
            scale: 0.985,
            filter: 'blur(5px)',
            transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const },
          },
        };
      }
      return {
        initial: { opacity: 0, scale: 1.025, filter: 'blur(12px)' },
        animate: {
          opacity: 1,
          scale: 1,
          filter: 'blur(0px)',
          transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
        },
        exit: {
          opacity: 0,
          scale: 0.975,
          filter: 'blur(10px)',
          transition: { duration: 0.22, ease: [0.4, 0, 1, 1] as const },
        },
      };
    }, [isMobile, prefersReducedMotion]);

    return (
      <m.div
        ref={setRefs}
        key={stepKey}
        initial={motionSpec.initial}
        animate={motionSpec.animate}
        exit={motionSpec.exit}
        onAnimationStart={() => {
          const el = localRef.current;
          if (el && !prefersReducedMotion) {
            el.style.willChange = 'transform, opacity, filter';
          }
        }}
        onAnimationComplete={() => {
          const el = localRef.current;
          if (el) {
            el.style.willChange = 'auto';
            el.style.filter = 'none';
          }
        }}
        aria-label={ariaLabel}
        className="gm-setup-step-body"
      >
        {children}
      </m.div>
    );
  },
);
RackFocusStep.displayName = 'RackFocusStep';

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
  lobbyStep: LobbyStep;
  countryCode: string;
  genreId: string;
  session: BattleChampionshipSession | null;
  liveManifest: AtlasManifest | null;
  children: React.ReactNode;
}

const OrbitalLobbyStage: React.FC<OrbitalLobbyStageProps> = React.memo(
  ({ lobbyStep, countryCode, genreId, session, liveManifest, children }) => {
    const relayLobbyStep: 'mode' | 'configure' = lobbyStep === 'mode' ? 'mode' : 'configure';
    const { slots: uniqueOrbitalSlots, hasEnoughOrbitalPortraits } =
      useOrbitalPortraitRelay({
        lobbyStep: relayLobbyStep,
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
          dimmed={lobbyStep !== 'mode'}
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
  const [lobbyStep, setLobbyStep] = useState<LobbyStep>('mode');
  const [liveManifest, setLiveManifest] = useState<AtlasManifest | null>(atlasManifest);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isMobileViewport = useIsMobileViewport();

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

  // Portal-aware Escape key navigation: rules -> style -> country -> mode
  useEffect(() => {
    if (lobbyStep === 'mode' || typeof window === 'undefined') return;

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (hasOpenBattleMenuPortal()) return;
      setLobbyStep((prev) => {
        if (prev === 'rules') return 'style';
        if (prev === 'style') return 'country';
        if (prev === 'country') return 'mode';
        return 'mode';
      });
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [lobbyStep]);

  const canEnter = status === 'ready' && Boolean(session);

  const activeMode =
    FAN_MODE_CARDS.find((item) => item.value === config.scope) ?? FAN_MODE_CARDS[1];

  const selectedCountry = countries.find((c) => c.code === config.countryCode);
  const selectedCountryLabel = selectedCountry?.nameEn ?? config.countryCode;
  const activeGenre = useMemo(() => getBattleGenreById(config.genreId), [config.genreId]);
  const activeEra = useMemo(() => getBattleEraPresetById(config.eraPreset), [config.eraPreset]);

  const availableContenderCount = useMemo(
    () =>
      getAvailableContenderCount(
        liveManifest,
        config.countryCode,
        config.genreId,
        config.scope,
      ),
    [liveManifest, config.countryCode, config.genreId, config.scope],
  );
  const availableBracketSizes = useMemo(
    () => getAvailableBracketSizes(availableContenderCount),
    [availableContenderCount],
  );

  useEffect(() => {
    if (
      availableBracketSizes.length > 0 &&
      !availableBracketSizes.includes(config.bracketSize)
    ) {
      onUpdateConfig({
        bracketSize: availableBracketSizes[availableBracketSizes.length - 1],
      });
    }
  }, [availableBracketSizes, config.bracketSize, onUpdateConfig]);

  const activeAtlasCounts = useMemo(() => {
    if (!liveManifest) return null;
    const cc = (config.countryCode || 'ALL').trim().toUpperCase();
    const genre = (config.genreId || 'all').trim().toLowerCase();
    if (cc !== 'ALL' && cc.length === 2 && genre !== 'all') {
      const pairStats = liveManifest.rankedIndex?.pairs?.[`${cc}__${genre}`];
      if (pairStats) {
        return {
          scopeLabel: `${selectedCountryLabel} · ${activeGenre.labelEn}`,
          countries: 0,
          artists: pairStats.artists,
          tracks: pairStats.tracks,
          albums: pairStats.albums,
        };
      }
    }
    const countryStats =
      cc !== 'ALL' ? liveManifest.countries?.[cc] : undefined;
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
  }, [liveManifest, config.countryCode, config.genreId, selectedCountryLabel, activeGenre.labelEn]);

  const showWidenEra = Boolean(insufficientPool?.hasYearFilter || config.yearFilter);
  const showAllGenresInCountry =
    config.countryCode !== 'ALL' && config.genreId !== 'all';

  const advanceToStep = useCallback((nextStep: SetupStep) => {
    setLobbyStep(nextStep);
  }, []);

  const handleSelectFanMode = (scope: BattleCompetitorScope): void => {
    onUpdateConfig({ scope });
    setLobbyStep('country');
  };

  const currentStepIndex =
    lobbyStep === 'country' ? 0 : lobbyStep === 'style' ? 1 : lobbyStep === 'rules' ? 2 : -1;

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

      {/* 3-Layer Concentric 3D Orbital Stage: Back (z:1) + Interactive Hub (z:2) + Front Ghosted (z:3) */}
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
              <m.div
                key="lobby-step-mode"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
                transition={prefersReducedMotion ? { duration: 0.12 } : SPRING_TRANSITION}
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
              </m.div>
            ) : (
              <m.div
                key="lobby-step-frameless-setup"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={prefersReducedMotion ? { duration: 0.12 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                aria-label="Pre-battle tournament setup"
                data-setup-step={lobbyStep}
                className="gm-setup-frameless-stage"
              >
                {/* Frameless Top Step-Rail Navigation */}
                <nav
                  role="navigation"
                  aria-label="Tournament setup steps"
                  className="gm-setup-step-rail"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      aria-label="Change Mode"
                      onClick={() => setLobbyStep('mode')}
                      className="gm-setup-back-link"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Change Mode</span>
                    </button>

                    <span className="gm-setup-mode-badge">
                      {renderModeIcon(activeMode.value, 15)}
                      <span>{activeMode.label}</span>
                    </span>
                  </div>

                  <div className="gm-setup-step-indicators" role="list">
                    {SETUP_STEPS.map((step, index) => {
                      const isActive = lobbyStep === step.id;
                      const isCompleted = currentStepIndex > index;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          role="listitem"
                          aria-current={isActive ? 'step' : undefined}
                          data-active={isActive ? 'true' : 'false'}
                          data-completed={isCompleted ? 'true' : 'false'}
                          onClick={() => advanceToStep(step.id)}
                          className="gm-setup-step-pill"
                        >
                          <span className="gm-setup-step-num">{step.number}</span>
                          <span>{step.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </nav>

                {/* Single-Cell Rack-Focus Optical Dissolve Stage */}
                <div className="gm-setup-rack-grid">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {lobbyStep === 'country' ? (
                      <RackFocusStep
                        key="setup-step-country"
                        stepKey="setup-step-country"
                        isMobile={isMobileViewport}
                        prefersReducedMotion={prefersReducedMotion}
                        ariaLabel="Step 1: Select battle market"
                      >
                        <div className="gm-setup-hero-focus">
                          <span className="gm-setup-kicker">
                            01 / Choose Battle Market
                          </span>
                          <div className="w-full max-w-md mx-auto">
                            <CountrySelectorMenu
                              variant="frameless"
                              countries={countries}
                              selectedCode={config.countryCode}
                              atlasManifest={liveManifest}
                              fullWidth
                              onSelect={(countryCode) => onUpdateConfig({ countryCode })}
                              onCountryCommitted={() => advanceToStep('style')}
                            />
                          </div>
                          <p className="gm-setup-subcaption">
                            Select a market to continue to Genre &amp; Era, or launch immediately.
                          </p>
                        </div>

                        {status === 'error' ? (
                          <div
                            role="alert"
                            className="w-full rounded-lg px-3.5 py-2.5 bg-[#101013]/85 border border-[#8B0000]/75 flex flex-wrap items-center justify-between gap-2.5 text-left"
                          >
                            <p className="text-xs sm:text-sm font-medium text-[#F5F5F5] leading-snug flex-1 min-w-[180px]">
                              {errorMessage || 'Could not load the tournament draw.'}
                            </p>
                            <button
                              type="button"
                              onClick={onRestart}
                              className="gm-hud-btn text-xs min-h-[40px] px-3 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                              <span>Retry Draw</span>
                            </button>
                          </div>
                        ) : null}

                        <div className="gm-setup-footer">
                          <button
                            type="button"
                            onClick={() => advanceToStep('style')}
                            className="gm-setup-next-btn"
                          >
                            <span>Next: Genre &amp; Era</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={status === 'loading' || (!canEnter && status !== 'error')}
                            onClick={status === 'error' ? onRestart : onEnterArena}
                            className="gm-setup-quick-launch"
                          >
                            {status === 'error' ? (
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <PhosphorPlay size={14} weight="fill" className="shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {status === 'loading'
                                ? 'LOADING DRAW...'
                                : status === 'error'
                                  ? 'RETRY DRAW'
                                  : 'ENTER THE ARENA'}
                            </span>
                          </button>
                        </div>
                      </RackFocusStep>
                    ) : null}

                    {lobbyStep === 'style' ? (
                      <RackFocusStep
                        key="setup-step-style"
                        stepKey="setup-step-style"
                        isMobile={isMobileViewport}
                        prefersReducedMotion={prefersReducedMotion}
                        ariaLabel="Step 2: Select genre and era"
                      >
                        <div className="flex flex-col gap-4 w-full text-left">
                          {/* Genre Inline Borderless Pills */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="gm-setup-kicker">02 / Genre</span>
                              <span className="text-[11px] font-mono text-[#F3DF9C]/85 truncate">
                                {activeGenre.labelEn}
                              </span>
                            </div>
                            <div
                              className="gm-setup-pill-cloud"
                              role="group"
                              aria-label="Battle genre"
                            >
                              {BATTLE_GENRES.map((genre) => {
                                const active = config.genreId === genre.id;
                                return (
                                  <button
                                    key={genre.id}
                                    type="button"
                                    aria-pressed={active}
                                    data-active={active ? 'true' : 'false'}
                                    onClick={() => onUpdateConfig({ genreId: genre.id })}
                                    className="gm-setup-pill"
                                  >
                                    {genre.labelEn}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Era Inline Borderless Hairline Pills */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="gm-setup-kicker">Era</span>
                              <span className="text-[11px] font-mono text-[#C0C0C0]/80">
                                {activeEra.yearFilter
                                  ? `${activeEra.yearFilter.from}-${activeEra.yearFilter.to}`
                                  : 'All-Time'}
                              </span>
                            </div>
                            <div
                              className="gm-setup-pill-row"
                              role="group"
                              aria-label="Battle era"
                            >
                              {BATTLE_ERA_PRESETS.map((preset) => {
                                const active = (config.eraPreset ?? 'all') === preset.id;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    aria-pressed={active}
                                    data-active={active ? 'true' : 'false'}
                                    onClick={() =>
                                      onUpdateConfig({
                                        eraPreset: preset.id,
                                        yearFilter: preset.yearFilter,
                                      })
                                    }
                                    className="gm-setup-pill gm-setup-pill--era"
                                  >
                                    {ERA_PILL_LABELS[preset.id]}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Dynamic Bracket Size Pills */}
                          {availableBracketSizes.length > 0 ? (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="gm-setup-kicker">Bracket Size</span>
                                <span className="text-[11px] font-mono text-[#C0C0C0]/80">
                                  {config.bracketSize} Contenders
                                </span>
                              </div>
                              <div
                                className="gm-setup-pill-row"
                                role="group"
                                aria-label="Bracket size"
                              >
                                {availableBracketSizes.map((size) => {
                                  const active = config.bracketSize === size;
                                  return (
                                    <button
                                      key={size}
                                      type="button"
                                      aria-pressed={active}
                                      data-active={active ? 'true' : 'false'}
                                      onClick={() => onUpdateConfig({ bracketSize: size })}
                                      className="gm-setup-pill"
                                    >
                                      {size}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}

                          {/* Live Atlas Readout */}
                          {activeAtlasCounts ? (
                            <div className="gm-setup-atlas-readout" aria-live="polite">
                              <span className="gm-live-dot" aria-hidden="true" />
                              <span>
                                {activeAtlasCounts.scopeLabel}:{' '}
                                <strong className="text-[#F5F5F5]">
                                  {NUMBER_FMT.format(activeAtlasCounts.artists)}
                                </strong>{' '}
                                artists /{' '}
                                <strong className="text-[#F5F5F5]">
                                  {NUMBER_FMT.format(activeAtlasCounts.tracks)}
                                </strong>{' '}
                                tracks /{' '}
                                <strong className="text-[#F5F5F5]">
                                  {NUMBER_FMT.format(activeAtlasCounts.albums)}
                                </strong>{' '}
                                albums
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {status === 'error' ? (
                          <div
                            role="alert"
                            className="w-full rounded-lg px-3.5 py-2.5 bg-[#101013]/85 border border-[#8B0000]/75 flex flex-wrap items-center justify-between gap-2.5 text-left"
                          >
                            <p className="text-xs sm:text-sm font-medium text-[#F5F5F5] leading-snug flex-1 min-w-[180px]">
                              {errorMessage || 'Could not load the tournament draw.'}
                            </p>
                            <button
                              type="button"
                              onClick={onRestart}
                              className="gm-hud-btn text-xs min-h-[40px] px-3 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                              <span>Retry Draw</span>
                            </button>
                          </div>
                        ) : null}

                        <div className="gm-setup-footer">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => advanceToStep('country')}
                              className="gm-setup-back-link"
                            >
                              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Back</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => advanceToStep('rules')}
                              className="gm-setup-next-btn"
                            >
                              <span>Next: Battle Rules</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={status === 'loading' || (!canEnter && status !== 'error')}
                            onClick={status === 'error' ? onRestart : onEnterArena}
                            className="gm-setup-quick-launch"
                          >
                            {status === 'error' ? (
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                            ) : (
                              <PhosphorPlay size={14} weight="fill" className="shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {status === 'loading'
                                ? 'LOADING DRAW...'
                                : status === 'error'
                                  ? 'RETRY DRAW'
                                  : 'ENTER THE ARENA'}
                            </span>
                          </button>
                        </div>
                      </RackFocusStep>
                    ) : null}

                    {lobbyStep === 'rules' ? (
                      <RackFocusStep
                        key="setup-step-rules"
                        stepKey="setup-step-rules"
                        isMobile={isMobileViewport}
                        prefersReducedMotion={prefersReducedMotion}
                        ariaLabel="Step 3: Battle rules and launch"
                      >
                        <div className="flex flex-col gap-4 w-full text-left">
                          {/* Dynamic Bracket Size */}
                          {availableBracketSizes.length > 0 ? (
                            <div className="space-y-2">
                              <span className="gm-setup-kicker">03 / Bracket Size</span>
                              <div
                                className="flex items-center gap-2"
                                role="group"
                                aria-label="Bracket size"
                              >
                                {availableBracketSizes.map((size) => {
                                  const active = config.bracketSize === size;
                                  return (
                                    <button
                                      key={size}
                                      type="button"
                                      aria-pressed={active}
                                      data-active={active ? 'true' : 'false'}
                                      onClick={() => onUpdateConfig({ bracketSize: size })}
                                      className="flex-1 gm-setup-pill gm-setup-pill--rule justify-center font-mono font-bold tabular-nums"
                                    >
                                      {size}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}

                          {/* Listen Gate + Blind Audio */}
                          <div className="flex flex-wrap items-end justify-between gap-3">
                            <div className="space-y-2">
                              <span className="gm-setup-kicker">Listen Gate</span>
                              <div
                                className="inline-flex items-center gap-2"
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
                                      className="gm-setup-pill gm-setup-pill--rule px-4 font-mono font-bold tabular-nums"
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
                              className="gm-setup-pill gm-setup-pill--rule inline-flex items-center gap-2 px-4 font-mono font-semibold whitespace-nowrap"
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
                              className="text-xs font-mono text-[#F5F5F5] px-3 py-2 rounded-lg bg-[#480048]/30 border border-[#C0C0C0]/20"
                            >
                              {eraExpandedNotice}
                            </p>
                          ) : null}

                          {/* Primary Crimson CTA or Inline Error Recovery */}
                          {status === 'error' ? (
                            <div
                              role="alert"
                              className="rounded-lg p-4 bg-[#101013]/85 border border-[#8B0000]/70 flex flex-col items-center text-center gap-3"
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
                                    className="gm-cta-crimson inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 text-xs font-semibold cursor-pointer"
                                  >
                                    <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                                    <span>Widen Era</span>
                                  </button>
                                ) : null}
                                {showAllGenresInCountry ? (
                                  <button
                                    type="button"
                                    onClick={() => onUpdateConfig({ genreId: 'all' })}
                                    className="gm-cta-crimson inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3.5 text-xs font-semibold cursor-pointer"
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
                            <div className="gm-setup-rules-actions">
                              <button
                                type="button"
                                onClick={() => advanceToStep('style')}
                                className="gm-setup-back-link"
                              >
                                <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Back</span>
                              </button>

                              <button
                                type="button"
                                disabled={status === 'loading' || (!canEnter && status !== 'error')}
                                onClick={status === 'error' ? onRestart : onEnterArena}
                                className="gm-cta-crimson flex-1 min-h-[48px] px-5 py-3 flex items-center justify-center gap-2.5 text-sm font-mono font-bold tracking-[0.18em] uppercase cursor-pointer"
                              >
                                {status === 'error' ? (
                                  <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                                ) : (
                                  <PhosphorPlay size={18} weight="fill" className="shrink-0" aria-hidden="true" />
                                )}
                                <span>
                                  {status === 'loading'
                                    ? 'LOADING DRAW...'
                                    : status === 'error'
                                      ? 'RETRY DRAW'
                                      : 'ENTER THE ARENA'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </RackFocusStep>
                    ) : null}
                  </AnimatePresence>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </OrbitalLobbyStage>
    </section>
  );
};
