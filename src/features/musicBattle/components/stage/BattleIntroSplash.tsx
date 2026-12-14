import React, { useEffect, useMemo, useRef, useState } from 'react';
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

const SHOWCASE_SLOT_COUNT = 6;
const ROTATION_INTERVAL_MS = 6500;
const CROSSFADE_SWAP_DELAY_MS = 230;
const PORTRAIT_BATCH_CHUNK_SIZE = 12;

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

const SHOWCASE_CORNERS: readonly ('red' | 'blue')[] = [
  'red',
  'blue',
  'red',
  'blue',
  'red',
  'blue',
];

const INTRO_BRACKET_SIZES: readonly BattleBracketSize[] = [8, 16, 32, 64, 128];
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

const VerifiedPortraitCard: React.FC<{
  entry: LobbyArtistCardEntry;
  portraitUrl: string;
  corner: 'red' | 'blue';
  slotIndex: number;
  isSwapping: boolean;
}> = ({ entry, portraitUrl, corner, slotIndex, isSwapping }) => (
  <article
    data-corner={corner}
    data-slot={slotIndex}
    data-swapping={isSwapping ? 'true' : 'false'}
    className="mb-intro-showcase-card"
  >
    <img
      src={portraitUrl}
      alt={entry.artistName}
      loading="eager"
      decoding="async"
      referrerPolicy="no-referrer"
      className="absolute inset-0 w-full h-full object-cover object-top"
    />

    <span className="absolute top-2 right-2 z-10 inline-flex items-center rounded-md bg-[#0c1b29]/82 p-1 backdrop-blur-sm border border-white/15 shadow-sm">
      <CountryFlagBadge code={entry.countryCode} size="sm" />
    </span>

    <div className="relative z-10 w-full px-2.5 pt-10 pb-2.5 bg-gradient-to-t from-[#07131e]/96 via-[#07131e]/68 to-transparent text-left">
      <span className="block text-xs sm:text-[13px] font-display font-bold tracking-tight leading-tight text-[#eef8fc] truncate">
        {entry.artistName}
      </span>
    </div>
  </article>
);

const AmbientShowcasePlaceholder: React.FC<{
  corner: 'red' | 'blue';
  slotIndex: number;
}> = ({ corner, slotIndex }) => (
  <div
    data-corner={corner}
    data-slot={slotIndex}
    aria-hidden="true"
    className="mb-intro-showcase-card mb-intro-shimmer-card"
  />
);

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
  const [candidatePortraits, setCandidatePortraits] = useState<Record<string, string>>({});
  const [verifiedPortraits, setVerifiedPortraits] = useState<Record<string, string>>({});
  const [slotKeys, setSlotKeys] = useState<string[]>([]);
  const [swappingSlot, setSwappingSlot] = useState<number | null>(null);
  const verifyingUrlsRef = useRef<Set<string>>(new Set());

  const effectiveSize = session?.roster.length || config.bracketSize;
  const roundsCount = Math.max(1, Math.round(Math.log2(Math.max(2, effectiveSize))));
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
        if (out.length >= 24) break;
        pushUnique(
          comp.artistName,
          comp.countryCode === 'ALL' ? config.countryCode : comp.countryCode,
          comp.artistPortraitUrl,
        );
      }
    }

    if (config.countryCode === 'ALL') {
      for (const entry of GLOBAL_ICONIC_ARTISTS) {
        if (out.length >= 24) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
    } else {
      const seeded = getAllSeededArtistsForCountry(config.countryCode);
      for (const artistName of seeded) {
        if (out.length >= 24) break;
        pushUnique(artistName, config.countryCode);
      }
      if (out.length < 12) {
        for (const entry of GLOBAL_ICONIC_ARTISTS) {
          if (out.length >= 12) break;
          pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
        }
      }
    }

    return out;
  }, [config.countryCode, session]);

  // 1. Fetch portrait URLs in parallel chunks of 12 for entries without a candidate URL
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

  // 2. Parallel Image + decode() verification gate — only verified URLs enter verifiedPortraits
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

  // 3. Strictly verified entries only — zero blank frames or two-letter initials
  const verifiedEntries = useMemo(
    () =>
      showcasePool.filter((entry) =>
        Boolean(verifiedPortraits[entry.artistName.toLowerCase()]),
      ),
    [showcasePool, verifiedPortraits],
  );

  const verifiedByKey = useMemo(() => {
    const map = new Map<string, LobbyArtistCardEntry>();
    for (const entry of verifiedEntries) {
      map.set(entry.artistName.toLowerCase(), entry);
    }
    return map;
  }, [verifiedEntries]);

  // Keep visible slots filled smoothly as verified portraits finish decoding
  useEffect(() => {
    setSlotKeys((prev) => {
      const validExisting = prev.filter((key) => verifiedByKey.has(key));
      const next = [...validExisting];
      const used = new Set(next);

      for (const entry of verifiedEntries) {
        if (next.length >= SHOWCASE_SLOT_COUNT) break;
        const key = entry.artistName.toLowerCase();
        if (!used.has(key)) {
          used.add(key);
          next.push(key);
        }
      }

      if (
        next.length === prev.length &&
        next.every((key, idx) => key === prev[idx])
      ) {
        return prev;
      }
      return next;
    });
  }, [verifiedEntries, verifiedByKey]);

  // Reset slots when country changes so the selected country's portraits take priority
  useEffect(() => {
    setSlotKeys([]);
    setSwappingSlot(null);
  }, [config.countryCode]);

  // 4. Slow, graceful 6.5s single-card rotation exclusively across pre-decoded verified portraits
  useEffect(() => {
    if (verifiedEntries.length <= SHOWCASE_SLOT_COUNT || typeof window === 'undefined') {
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let slotCursor = 0;
    let poolCursor = SHOWCASE_SLOT_COUNT;
    let swapTimer: number | null = null;

    const intervalId = window.setInterval(() => {
      const targetSlot = slotCursor % SHOWCASE_SLOT_COUNT;
      slotCursor += 1;

      setSwappingSlot(targetSlot);
      swapTimer = window.setTimeout(() => {
        setSlotKeys((prev) => {
          if (prev.length < SHOWCASE_SLOT_COUNT) return prev;
          const activeSet = new Set(prev);
          let replacementKey: string | null = null;

          for (let tries = 0; tries < verifiedEntries.length; tries += 1) {
            const candidate =
              verifiedEntries[(poolCursor + tries) % verifiedEntries.length];
            const key = candidate.artistName.toLowerCase();
            if (!activeSet.has(key)) {
              replacementKey = key;
              poolCursor = (poolCursor + tries + 1) % verifiedEntries.length;
              break;
            }
          }

          if (!replacementKey) return prev;
          const next = [...prev];
          next[targetSlot] = replacementKey;
          return next;
        });
        setSwappingSlot((curr) => (curr === targetSlot ? null : curr));
      }, CROSSFADE_SWAP_DELAY_MS);
    }, ROTATION_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      if (swapTimer !== null) window.clearTimeout(swapTimer);
    };
  }, [verifiedEntries, config.countryCode]);

  const statBoxes = [
    { value: effectiveSize, label: activeMode.statLabel },
    { value: roundsCount, label: 'ROUNDS' },
    { value: totalDuels, label: 'DUELS' },
    { value: 1, label: 'CROWN' },
  ];

  const showWidenEra = Boolean(insufficientPool?.hasYearFilter || config.yearFilter);
  const showAllGenresInCountry =
    config.countryCode !== 'ALL' && config.genreId !== 'all';

  return (
    <section
      aria-label="Music Battle Tournament Intro"
      className="w-full min-h-[calc(100dvh-148px)] flex flex-col justify-center py-2 sm:py-3"
    >
      <div className="mb-chrome-intro-deck relative w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
        <HardwareRivetCorners />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-5 lg:gap-7 items-stretch w-full">
          {/* Left Stage: Editorial Full-Bleed Portrait Showcase */}
          <div className="mb-chrome-intro-viewport mb-lcd-surface w-full px-4 sm:px-6 py-5 sm:py-6 flex flex-col justify-between gap-5">
            <div className="relative z-10 flex flex-col items-start text-left gap-1.5">
              <div className="w-full flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold tracking-[0.24em] uppercase text-[#7cd3e8]">
                  SIGNAL MESH · KNOCKOUT TOURNAMENT
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d2233]/80 border border-[#66c5e0]/40 font-mono text-[11px] font-semibold text-[#d2eff9]">
                  <CountryFlagBadge code={config.countryCode} size="sm" />
                  <span>{selectedCountryLabel}</span>
                </span>
              </div>
              <h1 className="font-display italic font-bold tracking-tight text-4xl sm:text-5xl xl:text-[64px] leading-[0.95] text-[#e5f4fa]">
                MUSIC BATTLE
              </h1>
            </div>

            <div
              className="mb-intro-showcase-grid relative z-10"
              aria-label={`Featured contenders for ${selectedCountryLabel}`}
            >
              {SHOWCASE_CORNERS.map((corner, slotIndex) => {
                const key = slotKeys[slotIndex];
                const entry = key ? verifiedByKey.get(key) : undefined;
                const portraitUrl = key ? verifiedPortraits[key] : undefined;

                if (entry && portraitUrl) {
                  return (
                    <VerifiedPortraitCard
                      key={`slot-${slotIndex}`}
                      entry={entry}
                      portraitUrl={portraitUrl}
                      corner={corner}
                      slotIndex={slotIndex}
                      isSwapping={swappingSlot === slotIndex}
                    />
                  );
                }

                return (
                  <AmbientShowcasePlaceholder
                    key={`placeholder-${slotIndex}`}
                    corner={corner}
                    slotIndex={slotIndex}
                  />
                );
              })}
            </div>

            <p className="relative z-10 text-xs sm:text-sm text-[#cde6f2] leading-relaxed text-left">
              {effectiveSize} {activeMode.nounPlural} enter the bracket. Every duel plays{' '}
              {config.durationTierSec}s from both sides — you decide who climbs through{' '}
              {roundsCount} rounds to claim the crown.
            </p>
          </div>

          {/* Right Stage: Hardware Command & Setup Console */}
          <div className="flex flex-col justify-between gap-4 w-full">
            {/* Recessed 4-Cell LCD Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full">
              {statBoxes.map((stat) => (
                <div
                  key={stat.label}
                  className="mb-chrome-stat-cell mb-lcd-surface px-3 py-3 flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="mb-chrome-stat-value text-2xl sm:text-3xl font-bold italic tabular-nums leading-none">
                    {stat.value}
                  </span>
                  <span className="mb-chrome-stat-label font-mono text-[10px] font-bold tracking-[0.14em]">
                    {stat.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Pre-Battle Setup Console */}
            <div
              aria-label="Pre-battle tournament setup"
              className="mb-glass rounded-2xl p-4 sm:p-5 w-full flex-1 flex flex-col justify-between gap-4"
            >
              {/* 3-Way Mode Switch */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178] text-left">
                  Battle Mode
                </span>
                <div
                  className="mb-mode-segmented w-full"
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
              </div>

              {/* Market / Genre / Era Portal Dropdowns */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178] text-left">
                  Arena Scope
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <CountrySelectorMenu
                    countries={countries}
                    selectedCode={config.countryCode}
                    atlasManifest={atlasManifest}
                    fullWidth
                    onSelect={(countryCode) => onUpdateConfig({ countryCode })}
                  />

                  <GenreSelectorMenu
                    selectedGenreId={config.genreId}
                    fullWidth
                    onSelect={(genreId) => onUpdateConfig({ genreId })}
                  />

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
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold uppercase tracking-wider text-[#466178]">
                    Bracket Size
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#20627a]">
                    {config.bracketSize} Contenders
                  </span>
                </div>
                <div
                  className="mb-segmented w-full grid grid-cols-5"
                  role="group"
                  aria-label="Bracket size"
                >
                  {INTRO_BRACKET_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={config.bracketSize === size}
                      onClick={() => onUpdateConfig({ bracketSize: size })}
                      className="w-full"
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              {/* Listen Gate + Blind Audio Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="space-y-1">
                  <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178] text-left">
                    Listen Gate
                  </span>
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
                </div>

                <div className="space-y-1">
                  <span className="block text-[11px] font-mono font-bold uppercase tracking-wider text-[#466178] text-left">
                    Privacy
                  </span>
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
                <p
                  role="status"
                  className="text-xs font-mono font-semibold text-[#20627a] text-left px-3 py-2 rounded-xl bg-[#20627a]/10 border border-[#20627a]/25"
                >
                  {eraExpandedNotice}
                </p>
              ) : null}
            </div>

            {/* Primary CTA or Error Recovery */}
            {status === 'error' ? (
              <div
                role="alert"
                className="mb-glass rounded-2xl p-4 w-full flex flex-col items-center text-center gap-3 border border-[#b8295b]/50"
              >
                <Sword size={24} weight="duotone" className="text-[#b8295b]" aria-hidden="true" />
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
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#20627a] text-white font-bold text-xs cursor-pointer hover:bg-[#174c60] transition-colors"
                    >
                      <CalendarRange className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                      <span>Widen Era (All-Time)</span>
                    </button>
                  ) : null}
                  {showAllGenresInCountry ? (
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ genreId: 'all' })}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-[#20627a] text-white font-bold text-xs cursor-pointer hover:bg-[#174c60] transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                      <span>All Genres in {selectedCountryLabel}</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onRestart}
                    className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} aria-hidden="true" />
                    <span>Retry Draw</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBroadenFilters}
                    className="mb-topbar-pill inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-semibold cursor-pointer"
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
                className="mb-cta-yellow w-full flex items-center justify-center gap-2.5"
              >
                <PhosphorPlay size={18} weight="fill" className="shrink-0" aria-hidden="true" />
                <span>{status === 'loading' ? 'LOADING DRAW...' : 'ENTER THE ARENA'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
