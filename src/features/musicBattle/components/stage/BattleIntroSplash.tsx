import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { getAllSeededArtistsForCountry } from '../../data/countryArtistSeeds';
import type { BattleArenaStatus } from '../../hooks/useMusicBattleArena';
import { extractPrimaryArtistName } from '../../selection/normalizeArtistName';
import type { InsufficientVerifiedPoolInfo } from '../../services/battleCatalogTypes';
import {
  fetchArtistPortraitsBatch,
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

interface UniqueOrbitalPortrait {
  key: string;
  url: string;
}

const ORBITAL_SLOT_COUNT = 10;
const MIN_ORBITAL_PORTRAITS_TO_RENDER = 4;
const ATLAS_REFRESH_INTERVAL_MS = 120_000;
const PORTRAIT_BATCH_CHUNK_SIZE = 12;

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 120,
  damping: 20,
};

/**
 * Evenly balanced multi-genre roster across 8 distinct Global Atlas genres
 * (Hip-Hop, Pop, Arab/Oriental, Rock, Electronic, R&B, Afrobeats, Latin)
 * interleaved round-robin so the 10 orbital cards showcase true global diversity.
 */
const MULTI_GENRE_BUCKETS: ReadonlyArray<ReadonlyArray<LobbyArtistCardEntry>> = [
  // Hip-Hop
  [
    { artistName: 'Kendrick Lamar', countryCode: 'US' },
    { artistName: 'ElGrandeToto', countryCode: 'MA' },
    { artistName: 'Dizzy DROS', countryCode: 'MA' },
  ],
  // Pop
  [
    { artistName: 'Dua Lipa', countryCode: 'GB' },
    { artistName: 'The Weeknd', countryCode: 'CA' },
    { artistName: 'Billie Eilish', countryCode: 'US' },
  ],
  // Arab / Oriental
  [
    { artistName: 'Amr Diab', countryCode: 'EG' },
    { artistName: 'Saad Lamjarred', countryCode: 'MA' },
    { artistName: 'Manal', countryCode: 'MA' },
  ],
  // Rock
  [
    { artistName: 'Arctic Monkeys', countryCode: 'GB' },
    { artistName: 'Radiohead', countryCode: 'GB' },
    { artistName: 'Linkin Park', countryCode: 'US' },
  ],
  // Electronic
  [
    { artistName: 'Daft Punk', countryCode: 'FR' },
    { artistName: 'Stromae', countryCode: 'BE' },
    { artistName: 'Calvin Harris', countryCode: 'GB' },
  ],
  // R&B
  [
    { artistName: 'SZA', countryCode: 'US' },
    { artistName: 'Frank Ocean', countryCode: 'US' },
    { artistName: 'Beyonce', countryCode: 'US' },
  ],
  // Afrobeats
  [
    { artistName: 'Burna Boy', countryCode: 'NG' },
    { artistName: 'Tems', countryCode: 'NG' },
    { artistName: 'Wizkid', countryCode: 'NG' },
  ],
  // Latin
  [
    { artistName: 'Bad Bunny', countryCode: 'PR' },
    { artistName: 'Rosalia', countryCode: 'ES' },
    { artistName: 'Anitta', countryCode: 'BR' },
  ],
];

function buildInterleavedMultiGenreRoster(): LobbyArtistCardEntry[] {
  const out: LobbyArtistCardEntry[] = [];
  const maxLen = Math.max(...MULTI_GENRE_BUCKETS.map((b) => b.length));
  for (let row = 0; row < maxLen; row += 1) {
    for (const bucket of MULTI_GENRE_BUCKETS) {
      const entry = bucket[row];
      if (entry) out.push(entry);
    }
  }
  return out;
}

const GLOBAL_MULTI_GENRE_ARTISTS: readonly LobbyArtistCardEntry[] =
  buildInterleavedMultiGenreRoster();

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

function normalizePortraitUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return `${parsed.origin.toLowerCase()}${parsed.pathname}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function renderModeIcon(scope: BattleCompetitorScope, size = 34) {
  if (scope === 'artist') {
    return <MicrophoneStage size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  if (scope === 'album') {
    return <VinylRecord size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
  }
  return <MusicNotes size={size} weight="duotone" className="shrink-0" aria-hidden="true" />;
}

function preloadAndVerifyPortrait(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }
  const trimmed = url.trim();
  if (!trimmed) return Promise.resolve(false);

  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    img.onload = () => {
      if (img.naturalWidth === 0) {
        finish(false);
        return;
      }
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(img.naturalWidth > 0));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = trimmed;
  });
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
            key={`orbital-${layer}-${slot.key}`}
            className="gm-orbital-card"
            data-slot-index={slotIndex}
            style={{ '--index': slotIndex } as React.CSSProperties}
          >
            <img
              src={slot.url}
              alt=""
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="gm-orbital-img-layer"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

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
  const [candidatePortraits, setCandidatePortraits] = useState<Record<string, string>>({});
  const [verifiedPortraits, setVerifiedPortraits] = useState<Record<string, string>>({});
  const verifyingUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (atlasManifest) {
      setLiveManifest(atlasManifest);
    }
  }, [atlasManifest]);

  // Auto-refresh Live Atlas Catalog Counter every 120s
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const pollManifest = (force: boolean): void => {
      void fetchAtlasManifest(undefined, force).then((manifest) => {
        if (active && manifest) {
          setLiveManifest(manifest);
        }
      });
    };

    if (!liveManifest) {
      pollManifest(false);
    }
    const timer = window.setInterval(() => pollManifest(true), ATLAS_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const canEnter = status === 'ready' && Boolean(session);

  const activeMode =
    FAN_MODE_CARDS.find((item) => item.value === config.scope) ?? FAN_MODE_CARDS[1];

  const selectedCountry = countries.find((c) => c.code === config.countryCode);
  const selectedCountryLabel = selectedCountry?.nameEn ?? config.countryCode;

  // Build strictly unique showcase pool:
  // - Default Lobby (mode step or Global + All Genres): balanced across 8 Global Atlas genres
  // - Explicit Country or Genre filter: prioritize matching session roster + country seeds
  const showcasePool = useMemo<LobbyArtistCardEntry[]>(() => {
    const out: LobbyArtistCardEntry[] = [];
    const seenNames = new Set<string>();
    const seenUrls = new Set<string>();

    const pushUnique = (artistName: string, countryCode: string, portraitUrl?: string): void => {
      const cleanName = extractPrimaryArtistName(artistName) || artistName.trim();
      const nameKey = cleanName.toLowerCase();
      if (!cleanName || seenNames.has(nameKey)) return;
      const normUrl = portraitUrl ? normalizePortraitUrl(portraitUrl) : '';
      if (normUrl && seenUrls.has(normUrl)) return;
      seenNames.add(nameKey);
      if (normUrl) seenUrls.add(normUrl);
      out.push({
        artistName: cleanName,
        countryCode: countryCode && countryCode !== 'ALL' ? countryCode : 'ALL',
        portraitUrl,
      });
    };

    const isDefaultGlobalLobby =
      lobbyStep === 'mode' || (config.countryCode === 'ALL' && config.genreId === 'all');

    if (isDefaultGlobalLobby) {
      for (const entry of GLOBAL_MULTI_GENRE_ARTISTS) {
        if (out.length >= 24) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
      return out;
    }

    const sessionMatchesFilters =
      Boolean(session?.roster.length) &&
      session?.config.countryCode === config.countryCode &&
      session?.config.genreId === config.genreId;

    if (sessionMatchesFilters && session) {
      for (const comp of session.roster) {
        if (out.length >= 24) break;
        pushUnique(
          comp.artistName,
          comp.countryCode === 'ALL' ? config.countryCode : comp.countryCode,
          comp.artistPortraitUrl,
        );
      }
    }

    if (config.countryCode !== 'ALL') {
      const seeded = getAllSeededArtistsForCountry(config.countryCode);
      for (const artistName of seeded) {
        if (out.length >= 24) break;
        pushUnique(artistName, config.countryCode);
      }
    }

    if (out.length < 16) {
      for (const entry of GLOBAL_MULTI_GENRE_ARTISTS) {
        if (out.length >= 24) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
    }

    return out;
  }, [lobbyStep, config.countryCode, config.genreId, session]);

  // 1. Fetch candidate portrait URLs in parallel chunks
  useEffect(() => {
    const missingNames = showcasePool
      .filter((entry) => {
        const key = entry.artistName.toLowerCase();
        return !entry.portraitUrl && !candidatePortraits[key] && !verifiedPortraits[key];
      })
      .map((entry) => entry.artistName);

    if (missingNames.length === 0) return;

    const controller = new AbortController();
    const chunks: string[][] = [];
    for (let i = 0; i < missingNames.length; i += PORTRAIT_BATCH_CHUNK_SIZE) {
      chunks.push(missingNames.slice(i, i + PORTRAIT_BATCH_CHUNK_SIZE));
    }

    void Promise.allSettled(
      chunks.map(async (chunk) => {
        const fetched = await fetchArtistPortraitsBatch(chunk, controller.signal);
        if (controller.signal.aborted || Object.keys(fetched).length === 0) return;
        setCandidatePortraits((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const [name, url] of Object.entries(fetched)) {
            const key = name.toLowerCase();
            if (url && next[key] !== url) {
              next[key] = url;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }),
    );

    return () => controller.abort();
  }, [showcasePool]);

  // 2. Pre-decode verification gate — zero blank cards or initials ever enter the ring
  useEffect(() => {
    let cancelled = false;
    const toVerify: Array<{ key: string; url: string }> = [];

    for (const entry of showcasePool) {
      const key = entry.artistName.toLowerCase();
      if (verifiedPortraits[key]) continue;
      const candidateUrl = entry.portraitUrl || candidatePortraits[key];
      if (!candidateUrl) continue;
      const cacheToken = `${key}|${candidateUrl}`;
      if (verifyingUrlsRef.current.has(cacheToken)) continue;
      verifyingUrlsRef.current.add(cacheToken);
      toVerify.push({ key, url: candidateUrl });
    }

    if (toVerify.length === 0) return;

    for (const item of toVerify) {
      void preloadAndVerifyPortrait(item.url).then((ok) => {
        if (cancelled || !ok) return;
        setVerifiedPortraits((prev) => {
          if (prev[item.key] === item.url) return prev;
          return { ...prev, [item.key]: item.url };
        });
      });
    }

    return () => {
      cancelled = true;
    };
  }, [showcasePool, candidatePortraits, verifiedPortraits]);

  // 3. Strictly deduplicate verified portraits by BOTH artistName.toLowerCase() AND normalized URL.
  //    Never duplicate via modulo — render only unique verified portraits (up to 10), stable with zero interval swapping.
  const uniqueOrbitalSlots = useMemo<UniqueOrbitalPortrait[]>(() => {
    const out: UniqueOrbitalPortrait[] = [];
    const seenArtistKeys = new Set<string>();
    const seenNormalizedUrls = new Set<string>();

    for (const entry of showcasePool) {
      if (out.length >= ORBITAL_SLOT_COUNT) break;
      const artistKey = entry.artistName.toLowerCase();
      if (seenArtistKeys.has(artistKey)) continue;
      const url = verifiedPortraits[artistKey];
      if (!url) continue;
      const normUrl = normalizePortraitUrl(url);
      if (!normUrl || seenNormalizedUrls.has(normUrl)) continue;
      seenArtistKeys.add(artistKey);
      seenNormalizedUrls.add(normUrl);
      out.push({ key: artistKey, url });
    }

    return out;
  }, [showcasePool, verifiedPortraits]);

  const hasEnoughOrbitalPortraits =
    uniqueOrbitalSlots.length >= MIN_ORBITAL_PORTRAITS_TO_RENDER;

  const activeAtlasCounts = useMemo(() => {
    if (!liveManifest) return null;
    const countryStats =
      config.countryCode !== 'ALL' ? liveManifest.countries?.[config.countryCode] : undefined;
    if (countryStats && countryStats.artists > 0) {
      return {
        scopeLabel: selectedCountryLabel,
        artists: countryStats.artists,
        tracks: countryStats.tracks,
        albums: countryStats.albums,
      };
    }
    return {
      scopeLabel: 'Global Atlas',
      artists: liveManifest.global.artists,
      tracks: liveManifest.global.tracks,
      albums: liveManifest.global.albums,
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
          <h1 className="gm-display-title text-4xl sm:text-5xl xl:text-[68px]">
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
      <div className="gm-orbit-stage">
        <OrbitalArtistRing
          layer="back"
          slots={uniqueOrbitalSlots}
          visible={hasEnoughOrbitalPortraits}
        />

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
                      <span className="gm-glass-card-medallion shrink-0">
                        {renderModeIcon(card.value, 32)}
                      </span>
                      <span className="flex-1 sm:flex-none text-lg sm:text-xl font-semibold text-[#F5F5F5] tracking-tight">
                        {card.label}
                      </span>
                      <span className="gm-glass-card-footer">
                        {card.label}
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

        {/* Layer 3 (z-index: 3): Front arc ghosting to 85% transparency (0.15 opacity), 100% click-through */}
        <OrbitalArtistRing
          layer="front"
          slots={uniqueOrbitalSlots}
          visible={hasEnoughOrbitalPortraits}
          dimmed={lobbyStep === 'configure'}
        />
      </div>
    </section>
  );
};
