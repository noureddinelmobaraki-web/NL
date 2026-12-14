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
import { CountryFlagBadge } from '../common/CountryFlagBadge';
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

interface DoubleBufferedOrbitalSlot {
  key: string;
  layers: [string, string];
  activeLayer: 0 | 1;
}

const ORBITAL_SLOT_COUNT = 10;
const MIN_ORBITAL_PORTRAITS_TO_RENDER = 4;
const MIN_ORBITAL_PORTRAITS_FOR_WAVE = 6;
const ORBITAL_WAVE_INTERVAL_MS = 2200;
const ORBITAL_WAVE_STAGGER_MS = 130;
const ATLAS_REFRESH_INTERVAL_MS = 120_000;
const PORTRAIT_BATCH_CHUNK_SIZE = 12;

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 120,
  damping: 20,
};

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
  { artistName: 'The Weeknd', countryCode: 'CA' },
  { artistName: 'Bad Bunny', countryCode: 'PR' },
  { artistName: 'Draganov', countryCode: 'MA' },
  { artistName: 'Tems', countryCode: 'NG' },
];

const INTRO_BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32, 64, 128];
const INTRO_GATE_DURATIONS: readonly BattleDurationTierSec[] = [5, 10, 15];

const FAN_MODE_CARDS: readonly {
  value: BattleCompetitorScope;
  label: string;
  tagline: string;
  statLabel: string;
  nounPlural: string;
  rotationDeg: number;
  offsetYPx: number;
}[] = [
  {
    value: 'artist',
    label: 'Artists',
    tagline: 'Catalog vs. Catalog',
    statLabel: 'ARTISTS',
    nounPlural: 'artists',
    rotationDeg: -7,
    offsetYPx: 8,
  },
  {
    value: 'track',
    label: 'Tracks',
    tagline: 'Anthem vs. Anthem',
    statLabel: 'TRACKS',
    nounPlural: 'tracks',
    rotationDeg: 0,
    offsetYPx: 0,
  },
  {
    value: 'album',
    label: 'Albums',
    tagline: 'Record vs. Record',
    statLabel: 'ALBUMS',
    nounPlural: 'studio albums',
    rotationDeg: 7,
    offsetYPx: 8,
  },
];

const NUMBER_FMT = new Intl.NumberFormat();

function renderModeIcon(scope: BattleCompetitorScope, size = 40) {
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

function createInitialOrbitalSlots(): Array<DoubleBufferedOrbitalSlot | null> {
  return Array.from({ length: ORBITAL_SLOT_COUNT }, () => null);
}

function applySlotPortrait(
  currentSlot: DoubleBufferedOrbitalSlot | null,
  replacement: { key: string; url: string },
): DoubleBufferedOrbitalSlot {
  if (!currentSlot) {
    return {
      key: replacement.key,
      layers: [replacement.url, ''],
      activeLayer: 0,
    };
  }
  const activeUrl = currentSlot.layers[currentSlot.activeLayer];
  if (currentSlot.key === replacement.key && activeUrl === replacement.url) {
    return currentSlot;
  }
  const nextLayer: 0 | 1 = currentSlot.activeLayer === 0 ? 1 : 0;
  const nextLayers: [string, string] = [
    nextLayer === 0 ? replacement.url : currentSlot.layers[0],
    nextLayer === 1 ? replacement.url : currentSlot.layers[1],
  ];
  return {
    key: replacement.key,
    layers: nextLayers,
    activeLayer: nextLayer,
  };
}

const OrbitalArtistRing: React.FC<{
  layer: 'back' | 'front';
  slots: ReadonlyArray<DoubleBufferedOrbitalSlot | null>;
  visible: boolean;
  dimmed?: boolean;
}> = ({ layer, slots, visible, dimmed = false }) => {
  if (!visible) return null;
  return (
    <div
      className={`gm-orbital-layer gm-orbital-layer--${layer}`}
      data-orbit-layer={layer}
      data-dimmed={dimmed ? 'true' : 'false'}
      aria-hidden="true"
    >
      <div
        className="gm-orbital-ring"
        style={{ '--quantity': ORBITAL_SLOT_COUNT } as React.CSSProperties}
      >
        {slots.map((slot, slotIndex) => (
          <div
            key={`orbital-${layer}-slot-${slotIndex}`}
            className="gm-orbital-card"
            data-slot-index={slotIndex}
            style={{ '--index': slotIndex } as React.CSSProperties}
          >
            {slot ? (
              <>
                {slot.layers[0] ? (
                  <img
                    src={slot.layers[0]}
                    alt=""
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="gm-orbital-img-layer"
                    style={{ opacity: slot.activeLayer === 0 ? 1 : 0 }}
                  />
                ) : null}
                {slot.layers[1] ? (
                  <img
                    src={slot.layers[1]}
                    alt=""
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="gm-orbital-img-layer"
                    style={{ opacity: slot.activeLayer === 1 ? 1 : 0 }}
                  />
                ) : null}
              </>
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-[#1e1e24] via-[#141418] to-[#0e0e11]" />
            )}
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
  const [orbitalSlots, setOrbitalSlots] = useState<Array<DoubleBufferedOrbitalSlot | null>>(
    createInitialOrbitalSlots,
  );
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

  const effectiveSize = session?.roster.length || config.bracketSize;
  const roundsCount = Math.max(1, Math.round(Math.log2(Math.max(2, effectiveSize))));
  const totalDuels = Math.max(1, effectiveSize - 1);
  const canEnter = status === 'ready' && Boolean(session);

  const activeMode =
    FAN_MODE_CARDS.find((item) => item.value === config.scope) ?? FAN_MODE_CARDS[1];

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
        if (out.length >= 28) break;
        pushUnique(
          comp.artistName,
          comp.countryCode === 'ALL' ? config.countryCode : comp.countryCode,
          comp.artistPortraitUrl,
        );
      }
    }

    if (config.countryCode === 'ALL') {
      for (const entry of GLOBAL_ICONIC_ARTISTS) {
        if (out.length >= 28) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
    } else {
      const seeded = getAllSeededArtistsForCountry(config.countryCode);
      for (const artistName of seeded) {
        if (out.length >= 28) break;
        pushUnique(artistName, config.countryCode);
      }
      if (out.length < 16) {
        for (const entry of GLOBAL_ICONIC_ARTISTS) {
          if (out.length >= 16) break;
          pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
        }
      }
    }

    return out;
  }, [config.countryCode, session]);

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

  const verifiedList = useMemo(
    () =>
      showcasePool
        .map((entry) => {
          const key = entry.artistName.toLowerCase();
          const url = verifiedPortraits[key];
          return url ? { key, url } : null;
        })
        .filter((item): item is { key: string; url: string } => item !== null),
    [showcasePool, verifiedPortraits],
  );

  const hasEnoughOrbitalPortraits = verifiedList.length >= MIN_ORBITAL_PORTRAITS_TO_RENDER;

  // Fill and strictly deduplicate orbital ring slots as pre-decoded portraits arrive
  useEffect(() => {
    if (verifiedList.length < MIN_ORBITAL_PORTRAITS_TO_RENDER) return;
    setOrbitalSlots((prev) => {
      const validByKey = new Map(verifiedList.map((item) => [item.key, item]));
      const next = [...prev];
      const keptKeys = new Set<string>();
      const slotsNeedingAssignment: number[] = [];

      for (let idx = 0; idx < ORBITAL_SLOT_COUNT; idx += 1) {
        const current = next[idx];
        if (current && validByKey.has(current.key) && !keptKeys.has(current.key)) {
          keptKeys.add(current.key);
        } else {
          slotsNeedingAssignment.push(idx);
        }
      }

      if (slotsNeedingAssignment.length === 0) return prev;

      const unusedPool = verifiedList.filter((item) => !keptKeys.has(item.key));
      let unusedCursor = 0;
      let changed = false;

      for (const idx of slotsNeedingAssignment) {
        let pick: { key: string; url: string } | undefined;
        if (unusedCursor < unusedPool.length) {
          pick = unusedPool[unusedCursor];
          unusedCursor += 1;
          keptKeys.add(pick.key);
        } else if (!next[idx]) {
          pick = verifiedList[idx % verifiedList.length];
        }

        if (!pick) continue;
        const updated = applySlotPortrait(next[idx], pick);
        if (updated !== next[idx]) {
          next[idx] = updated;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [verifiedList]);

  // Reset ring when country changes so country portraits populate immediately
  useEffect(() => {
    setOrbitalSlots(createInitialOrbitalSlots());
  }, [config.countryCode]);

  // 3. Guaranteed cascading right-to-left double-buffered wave swap every 2.2s (130ms stagger)
  useEffect(() => {
    if (verifiedList.length < MIN_ORBITAL_PORTRAITS_FOR_WAVE || typeof window === 'undefined') {
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let waveStartSlot = ORBITAL_SLOT_COUNT - 1;
    let poolCursor = ORBITAL_SLOT_COUNT % verifiedList.length;
    let rotationStep = 0;
    const staggerTimers: number[] = [];

    const runWave = (): void => {
      const waveBatchSize = 3;
      rotationStep = (rotationStep + 1) % verifiedList.length;
      const currentRotation = rotationStep;

      for (let step = 0; step < waveBatchSize; step += 1) {
        const targetSlot =
          (waveStartSlot - step + ORBITAL_SLOT_COUNT * 4) % ORBITAL_SLOT_COUNT;
        const timerId = window.setTimeout(() => {
          setOrbitalSlots((prev) => {
            const currentSlot = prev[targetSlot];

            if (verifiedList.length > ORBITAL_SLOT_COUNT) {
              const activeKeys = new Set(prev.filter(Boolean).map((s) => s!.key));
              let replacement: { key: string; url: string } | null = null;

              for (let tries = 0; tries < verifiedList.length; tries += 1) {
                const cand = verifiedList[(poolCursor + tries) % verifiedList.length];
                if (!activeKeys.has(cand.key)) {
                  replacement = cand;
                  poolCursor = (poolCursor + tries + 1) % verifiedList.length;
                  break;
                }
              }
              if (!replacement) return prev;
              const next = [...prev];
              next[targetSlot] = applySlotPortrait(currentSlot, replacement);
              return next;
            }

            // 6..10 verified portraits: smoothly rotate portraits right-to-left across slots
            const rotatedPick =
              verifiedList[(targetSlot + currentRotation) % verifiedList.length];
            if (!rotatedPick) return prev;
            const updated = applySlotPortrait(currentSlot, rotatedPick);
            if (updated === currentSlot) return prev;
            const next = [...prev];
            next[targetSlot] = updated;
            return next;
          });
        }, step * ORBITAL_WAVE_STAGGER_MS);
        staggerTimers.push(timerId);
      }

      waveStartSlot =
        (waveStartSlot - waveBatchSize + ORBITAL_SLOT_COUNT * 4) % ORBITAL_SLOT_COUNT;
    };

    const intervalId = window.setInterval(runWave, ORBITAL_WAVE_INTERVAL_MS);
    return () => {
      window.clearInterval(intervalId);
      for (const tid of staggerTimers) window.clearTimeout(tid);
    };
  }, [verifiedList, config.countryCode]);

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
      {/* Full-Viewport Soft Smoked Radial Scrim (zero dark box edges) */}
      <div className="gm-lobby-vignette" aria-hidden="true" />

      {/* Top Hero Header Block (z-index: 15, flex: 0 0 auto — orbital ring stays strictly below) */}
      <div className="gm-lobby-header relative z-[15] flex-none w-full max-w-3xl mx-auto flex flex-col items-center text-center gap-2.5 sm:gap-3">
        <header className="flex flex-col items-center gap-1">
          <span className="gm-eyebrow text-[10px] sm:text-[11px] font-semibold">
            NOCTURNAL KNOCKOUT TOURNAMENT
          </span>
          <h1 className="gm-display-title text-4xl sm:text-5xl xl:text-[68px]">
            MUSIC BATTLE
          </h1>
          <p className="text-xs sm:text-[13px] text-[#C0C0C0] max-w-lg leading-relaxed">
            Step into the obsidian arena. Audition both contenders, unlock the verdict, and crown a single champion.
          </p>
        </header>

        {/* Live Atlas Catalog Counter */}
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

      {/* 3-Layer Concentric 3D Orbital Stage: Back (z:1) + Interactive Glass Hub (z:2) + Front Ghosted (z:3) */}
      <div className="gm-orbit-stage">
        {/* Layer 1 (z-index: 1): Back arc and flanks orbiting behind the 3 Glass Choice Cards */}
        <OrbitalArtistRing
          layer="back"
          slots={orbitalSlots}
          visible={hasEnoughOrbitalPortraits}
        />

        {/* Layer 2 (z-index: 2): Interactive Glass Hub (3 Choice Cards or Step 2 Setup Console) */}
        <div className="gm-glass-hub">
          <AnimatePresence mode="wait">
            {lobbyStep === 'mode' ? (
              <motion.div
                key="lobby-step-mode"
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                transition={SPRING_TRANSITION}
                className="w-full flex flex-col items-center gap-2.5"
              >
                <span className="gm-eyebrow text-[10px] font-semibold">
                  SELECT YOUR DISCIPLINE
                </span>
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
                      <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C0C0C0] hidden sm:inline">
                        {card.statLabel}
                      </span>
                      <span className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-[#101013]/85 border border-[#C0C0C0]/25 text-[#F5F5F5] group-hover:border-[#8B0000] transition-colors shrink-0">
                        {renderModeIcon(card.value, 32)}
                      </span>
                      <div className="flex-1 sm:flex-none flex flex-col items-start sm:items-center gap-0.5 min-w-0">
                        <span className="text-base sm:text-lg font-semibold text-[#F5F5F5] tracking-tight">
                          {card.label}
                        </span>
                        <span className="text-xs text-[#C0C0C0]">{card.tagline}</span>
                      </div>
                      <span className="gm-glass-card-footer">
                        Enter {card.label}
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
                {/* Header Row: Active Mode + Change Mode */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C0C0C0]/18">
                  <div className="inline-flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-lg bg-[#8B0000]/35 border border-[#C0C0C0]/28 inline-flex items-center justify-center text-[#F5F5F5]">
                      {renderModeIcon(activeMode.value, 20)}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#F5F5F5] leading-tight">
                        {activeMode.label} Championship
                      </div>
                      <div className="text-[11px] font-mono text-[#C0C0C0]">
                        {activeMode.tagline}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLobbyStep('mode')}
                    className="gm-hud-btn text-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Change Mode</span>
                  </button>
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
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="font-bold uppercase tracking-[0.18em] text-[#C0C0C0]">
                      Bracket Size
                    </span>
                    <span className="text-[#F5F5F5] tabular-nums">
                      {config.bracketSize} Contenders
                    </span>
                  </div>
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

                {/* Inline Telemetry Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#101013]/85 border border-[#C0C0C0]/16 gm-mono-stat text-[11px] text-[#C0C0C0]">
                  <span className="inline-flex items-center gap-1.5 text-[#F5F5F5]">
                    <CountryFlagBadge code={config.countryCode} size="sm" />
                    <span>{selectedCountryLabel}</span>
                  </span>
                  <span>
                    <strong className="text-[#F5F5F5]">{effectiveSize}</strong> {activeMode.statLabel}
                    {' · '}
                    <strong className="text-[#F5F5F5]">{roundsCount}</strong> ROUNDS
                    {' · '}
                    <strong className="text-[#F5F5F5]">{totalDuels}</strong> DUELS
                    {' · '}
                    <strong className="text-[#F5F5F5]">1</strong> CROWN
                  </span>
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
                          {insufficientPool.requiredCount}) — foreign storefront tracks are strictly blocked.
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
                          <span>Widen Era (All-Time)</span>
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
                        <span>Switch to Global Arena</span>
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

        {/* Layer 3 (z-index: 3): Front arc ghosting to 95% transparency (0.05 opacity), 100% click-through */}
        <OrbitalArtistRing
          layer="front"
          slots={orbitalSlots}
          visible={hasEnoughOrbitalPortraits}
          dimmed={lobbyStep === 'configure'}
        />
      </div>
    </section>
  );
};
