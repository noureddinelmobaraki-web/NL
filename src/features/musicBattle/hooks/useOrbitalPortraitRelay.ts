import { useEffect, useMemo, useRef, useState } from 'react';
import { isTimeFrozen } from '../../../utils/timeFreezeController';
import { getAllSeededArtistsForCountry } from '../data/countryArtistSeeds';
import {
  preloadAndVerifyPortraitCached,
  readCachedPortraits,
} from '../preload/OrbitalPortraitCache';
import { extractPrimaryArtistName } from '../selection/normalizeArtistName';
import {
  expandAtlasImageToken,
  fetchArtistPortraitsBatch,
  fetchAtlasShard,
  type AtlasManifest,
  type AtlasShardPayload,
} from '../services/musicAtlasClient';
import type { BattleChampionshipSession } from '../types/battleTypes';

export interface LobbyArtistCardEntry {
  artistName: string;
  countryCode: string;
  portraitUrl?: string;
}

export interface UniqueOrbitalPortrait {
  key: string;
  url: string;
  prevUrl?: string;
  swapId: number;
}

export interface UseOrbitalPortraitRelayOptions {
  lobbyStep: 'mode' | 'configure';
  countryCode: string;
  genreId: string;
  session: BattleChampionshipSession | null;
  liveManifest: AtlasManifest | null;
}

export interface UseOrbitalPortraitRelayResult {
  slots: UniqueOrbitalPortrait[];
  hasEnoughOrbitalPortraits: boolean;
}

const ORBITAL_SLOT_COUNT = 10;
const MIN_ORBITAL_PORTRAITS_TO_RENDER = 4;
const PORTRAIT_BATCH_CHUNK_SIZE = 12;
const RELAY_BEAT_MS = 500;
const RELAY_STAGGER_MS = 65;
const TARGET_POOL_SIZE = 64;

const MULTI_GENRE_BUCKETS: ReadonlyArray<ReadonlyArray<LobbyArtistCardEntry>> = [
  [
    { artistName: 'Kendrick Lamar', countryCode: 'US' },
    { artistName: 'ElGrandeToto', countryCode: 'MA' },
    { artistName: 'Dizzy DROS', countryCode: 'MA' },
  ],
  [
    { artistName: 'Dua Lipa', countryCode: 'GB' },
    { artistName: 'The Weeknd', countryCode: 'CA' },
    { artistName: 'Billie Eilish', countryCode: 'US' },
  ],
  [
    { artistName: 'Amr Diab', countryCode: 'EG' },
    { artistName: 'Saad Lamjarred', countryCode: 'MA' },
    { artistName: 'Manal', countryCode: 'MA' },
  ],
  [
    { artistName: 'Arctic Monkeys', countryCode: 'GB' },
    { artistName: 'Radiohead', countryCode: 'GB' },
    { artistName: 'Linkin Park', countryCode: 'US' },
  ],
  [
    { artistName: 'Daft Punk', countryCode: 'FR' },
    { artistName: 'Stromae', countryCode: 'BE' },
    { artistName: 'Calvin Harris', countryCode: 'GB' },
  ],
  [
    { artistName: 'SZA', countryCode: 'US' },
    { artistName: 'Frank Ocean', countryCode: 'US' },
    { artistName: 'Beyonce', countryCode: 'US' },
  ],
  [
    { artistName: 'Burna Boy', countryCode: 'NG' },
    { artistName: 'Tems', countryCode: 'NG' },
    { artistName: 'Wizkid', countryCode: 'NG' },
  ],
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

export function normalizePortraitUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return `${parsed.origin.toLowerCase()}${parsed.pathname}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function extractEntriesFromShard(
  shard: AtlasShardPayload | null,
  maxEntries: number,
): LobbyArtistCardEntry[] {
  if (!shard?.artists) return [];
  const sorted = Object.values(shard.artists)
    .filter((node) => Boolean(node?.n && node?.img))
    .sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0));

  const out: LobbyArtistCardEntry[] = [];
  for (const node of sorted) {
    if (out.length >= maxEntries) break;
    const portraitUrl = expandAtlasImageToken(node.img, 'artist');
    if (!portraitUrl) continue;
    out.push({
      artistName: node.n,
      countryCode: (node.cc || 'ALL').toUpperCase(),
      portraitUrl,
    });
  }
  return out;
}

export function useOrbitalPortraitRelay({
  lobbyStep,
  countryCode,
  genreId,
  session,
  liveManifest,
}: UseOrbitalPortraitRelayOptions): UseOrbitalPortraitRelayResult {
  // Synchronously hydrate from persistent cache so returning visits render immediately (<50ms)
  const [verifiedPortraits, setVerifiedPortraits] = useState<Record<string, string>>(() =>
    readCachedPortraits(),
  );
  const [candidatePortraits, setCandidatePortraits] = useState<Record<string, string>>({});
  const [atlasShardEntries, setAtlasShardEntries] = useState<LobbyArtistCardEntry[]>([]);

  const mountedRef = useRef(true);
  const verifiedRef = useRef(verifiedPortraits);
  verifiedRef.current = verifiedPortraits;

  const verificationTokensRef = useRef<Set<string>>(new Set());
  const swapSeqRef = useRef(0);
  const logicalRingRef = useRef<UniqueOrbitalPortrait[]>([]);
  const deckQueueRef = useRef<UniqueOrbitalPortrait[]>([]);
  const [relaySlots, setRelaySlots] = useState<UniqueOrbitalPortrait[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Warm decoded bitmap cache for any synchronously-hydrated localStorage entries
  useEffect(() => {
    const cached = readCachedPortraits();
    for (const [key, url] of Object.entries(cached)) {
      const token = `${key}|${url}`;
      if (verificationTokensRef.current.has(token)) continue;
      verificationTokensRef.current.add(token);
      void preloadAndVerifyPortraitCached(key, url);
    }
  }, []);

  const isDefaultGlobalLobby =
    lobbyStep === 'mode' || (countryCode === 'ALL' && genreId === 'all');

  // Pull live Atlas shard artists for large 40-80+ verified portrait pool
  useEffect(() => {
    const controller = new AbortController();
    const version = liveManifest?.v;

    const loadShard = async (): Promise<void> => {
      try {
        let shard: AtlasShardPayload | null = null;
        if (!isDefaultGlobalLobby && countryCode !== 'ALL' && countryCode.length === 2) {
          shard = await fetchAtlasShard('country', countryCode, version, controller.signal);
        } else if (!isDefaultGlobalLobby && genreId !== 'all') {
          shard = await fetchAtlasShard('genre', genreId, version, controller.signal);
        } else {
          shard = await fetchAtlasShard('global', 'all', version, controller.signal);
        }
        if (!mountedRef.current || controller.signal.aborted) return;
        setAtlasShardEntries(extractEntriesFromShard(shard, 64));
      } catch {
        // Ignore AbortError or transient fetch failure when leaving the Lobby
      }
    };

    void loadShard();
    return () => controller.abort();
  }, [isDefaultGlobalLobby, countryCode, genreId, liveManifest?.v]);

  // Build deduplicated artist showcase pool
  const showcasePool = useMemo<LobbyArtistCardEntry[]>(() => {
    const out: LobbyArtistCardEntry[] = [];
    const seenNames = new Set<string>();
    const seenUrls = new Set<string>();

    const pushUnique = (artistName: string, cc: string, portraitUrl?: string): void => {
      const cleanName = extractPrimaryArtistName(artistName) || artistName.trim();
      const nameKey = cleanName.toLowerCase();
      if (!cleanName || seenNames.has(nameKey)) return;
      const normUrl = portraitUrl ? normalizePortraitUrl(portraitUrl) : '';
      if (normUrl && seenUrls.has(normUrl)) return;
      seenNames.add(nameKey);
      if (normUrl) seenUrls.add(normUrl);
      out.push({
        artistName: cleanName,
        countryCode: cc && cc !== 'ALL' ? cc : 'ALL',
        portraitUrl,
      });
    };

    if (isDefaultGlobalLobby) {
      for (const entry of GLOBAL_MULTI_GENRE_ARTISTS) {
        if (out.length >= TARGET_POOL_SIZE) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
      for (const entry of atlasShardEntries) {
        if (out.length >= TARGET_POOL_SIZE) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
      return out;
    }

    const sessionMatchesFilters =
      Boolean(session?.roster.length) &&
      session?.config.countryCode === countryCode &&
      session?.config.genreId === genreId;

    if (sessionMatchesFilters && session) {
      for (const comp of session.roster) {
        if (out.length >= TARGET_POOL_SIZE) break;
        pushUnique(
          comp.artistName,
          comp.countryCode === 'ALL' ? countryCode : comp.countryCode,
          comp.artistPortraitUrl,
        );
      }
    }

    for (const entry of atlasShardEntries) {
      if (out.length >= TARGET_POOL_SIZE) break;
      pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
    }

    if (countryCode !== 'ALL') {
      const seeded = getAllSeededArtistsForCountry(countryCode);
      for (const artistName of seeded) {
        if (out.length >= TARGET_POOL_SIZE) break;
        pushUnique(artistName, countryCode);
      }
    }

    if (out.length < 16) {
      for (const entry of GLOBAL_MULTI_GENRE_ARTISTS) {
        if (out.length >= TARGET_POOL_SIZE) break;
        pushUnique(entry.artistName, entry.countryCode, entry.portraitUrl);
      }
    }

    return out;
  }, [isDefaultGlobalLobby, countryCode, genreId, session, atlasShardEntries]);

  // 1. Fetch candidate portrait URLs in parallel chunks for entries lacking a direct URL
  useEffect(() => {
    const missingNames = showcasePool
      .filter((entry) => {
        const key = entry.artistName.toLowerCase();
        return !entry.portraitUrl && !candidatePortraits[key] && !verifiedRef.current[key];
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
        if (controller.signal.aborted || !mountedRef.current || Object.keys(fetched).length === 0) {
          return;
        }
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

  // 2. Pre-decode verification gate — NEVER depends on verifiedPortraits and NEVER cancels in-flight promises
  useEffect(() => {
    for (const entry of showcasePool) {
      const key = entry.artistName.toLowerCase();
      if (verifiedRef.current[key]) continue;
      const candidateUrl = entry.portraitUrl || candidatePortraits[key];
      if (!candidateUrl) continue;
      const token = `${key}|${candidateUrl}`;
      if (verificationTokensRef.current.has(token)) continue;
      verificationTokensRef.current.add(token);

      void preloadAndVerifyPortraitCached(key, candidateUrl).then((ok) => {
        if (!ok || !mountedRef.current) return;
        setVerifiedPortraits((prev) => {
          if (prev[key] === candidateUrl) return prev;
          return { ...prev, [key]: candidateUrl };
        });
      });
    }
  }, [showcasePool, candidatePortraits]);

  // 3. Strictly deduplicated verified pool (by BOTH artistKey and normalized URL)
  const verifiedPool = useMemo<UniqueOrbitalPortrait[]>(() => {
    const out: UniqueOrbitalPortrait[] = [];
    const seenArtistKeys = new Set<string>();
    const seenNormalizedUrls = new Set<string>();

    const pushIfVerified = (artistKey: string, url: string | undefined): void => {
      if (!url) return;
      if (seenArtistKeys.has(artistKey)) return;
      const normUrl = normalizePortraitUrl(url);
      if (!normUrl || seenNormalizedUrls.has(normUrl)) return;
      seenArtistKeys.add(artistKey);
      seenNormalizedUrls.add(normUrl);
      out.push({ key: artistKey, url, swapId: 0 });
    };

    for (const entry of showcasePool) {
      const artistKey = entry.artistName.toLowerCase();
      const url = verifiedPortraits[artistKey];
      pushIfVerified(artistKey, url);
    }

    // If still below 10 in global mode, top up from remaining cached verified portraits
    if (isDefaultGlobalLobby && out.length < ORBITAL_SLOT_COUNT) {
      for (const [artistKey, url] of Object.entries(verifiedPortraits)) {
        pushIfVerified(artistKey, url);
      }
    }

    return out;
  }, [showcasePool, verifiedPortraits, isDefaultGlobalLobby]);

  // Synchronize logical ring (10 slots) & FIFO deckQueue when verifiedPool grows or filter changes
  useEffect(() => {
    if (verifiedPool.length === 0) {
      logicalRingRef.current = [];
      deckQueueRef.current = [];
      setRelaySlots([]);
      return;
    }

    const poolByKey = new Map<string, UniqueOrbitalPortrait>();
    for (const item of verifiedPool) {
      poolByKey.set(item.key, item);
    }

    // Retain existing on-screen slots that still belong to verifiedPool
    const retained: UniqueOrbitalPortrait[] = [];
    const onScreenKeys = new Set<string>();
    const onScreenUrls = new Set<string>();

    for (const current of logicalRingRef.current) {
      if (retained.length >= ORBITAL_SLOT_COUNT) break;
      const fresh = poolByKey.get(current.key);
      if (!fresh) continue;
      const normUrl = normalizePortraitUrl(fresh.url);
      if (onScreenKeys.has(fresh.key) || onScreenUrls.has(normUrl)) continue;
      onScreenKeys.add(fresh.key);
      onScreenUrls.add(normUrl);
      retained.push({ ...current, url: fresh.url });
    }

    // Fill remaining slots up to 10 from verifiedPool
    for (const candidate of verifiedPool) {
      if (retained.length >= ORBITAL_SLOT_COUNT) break;
      const normUrl = normalizePortraitUrl(candidate.url);
      if (onScreenKeys.has(candidate.key) || onScreenUrls.has(normUrl)) continue;
      onScreenKeys.add(candidate.key);
      onScreenUrls.add(normUrl);
      retained.push({ ...candidate, swapId: ++swapSeqRef.current });
    }

    // Preserve existing deckQueue order for remaining unseen entries, then append newly discovered ones
    const queuedKeys = new Set<string>();
    const nextQueue: UniqueOrbitalPortrait[] = [];
    for (const item of deckQueueRef.current) {
      const fresh = poolByKey.get(item.key);
      if (!fresh) continue;
      const normUrl = normalizePortraitUrl(fresh.url);
      if (onScreenKeys.has(fresh.key) || onScreenUrls.has(normUrl) || queuedKeys.has(fresh.key)) {
        continue;
      }
      queuedKeys.add(fresh.key);
      nextQueue.push(fresh);
    }
    for (const candidate of verifiedPool) {
      const normUrl = normalizePortraitUrl(candidate.url);
      if (onScreenKeys.has(candidate.key) || onScreenUrls.has(normUrl) || queuedKeys.has(candidate.key)) {
        continue;
      }
      queuedKeys.add(candidate.key);
      nextQueue.push(candidate);
    }

    logicalRingRef.current = retained;
    deckQueueRef.current = nextQueue;
    setRelaySlots((prev) => {
      if (
        prev.length === retained.length &&
        prev.every((slot, idx) => slot.key === retained[idx]?.key && slot.url === retained[idx]?.url)
      ) {
        return prev;
      }
      return retained;
    });
  }, [verifiedPool]);

  // 4. Rapid Chasing-Wave Relay Scheduler (~500ms per beat, 65ms stagger across slots 0..9)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (verifiedPool.length <= ORBITAL_SLOT_COUNT) return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const waveTimers = new Set<ReturnType<typeof setTimeout>>();

    const runBeat = (): void => {
      if (document.visibilityState !== 'visible' || isTimeFrozen()) return;
      const currentLogical = logicalRingRef.current;
      const queue = deckQueueRef.current;
      if (currentLogical.length < ORBITAL_SLOT_COUNT || queue.length === 0) return;

      const activeKeys = new Set(currentLogical.slice(0, ORBITAL_SLOT_COUNT - 1).map((s) => s.key));
      const activeUrls = new Set(
        currentLogical.slice(0, ORBITAL_SLOT_COUNT - 1).map((s) => normalizePortraitUrl(s.url)),
      );

      // Pop 1 fresh unseen artist from head of deckQueue
      let nextHead: UniqueOrbitalPortrait | null = null;
      const skipped: UniqueOrbitalPortrait[] = [];
      while (queue.length > 0) {
        const candidate = queue.shift();
        if (!candidate) break;
        const normUrl = normalizePortraitUrl(candidate.url);
        if (!activeKeys.has(candidate.key) && !activeUrls.has(normUrl)) {
          nextHead = candidate;
          break;
        }
        skipped.push(candidate);
      }
      for (const s of skipped) {
        queue.push(s);
      }
      if (!nextHead) return;

      const exitingSlot = currentLogical[ORBITAL_SLOT_COUNT - 1];
      const nextLogical: UniqueOrbitalPortrait[] = [
        nextHead,
        ...currentLogical.slice(0, ORBITAL_SLOT_COUNT - 1),
      ];
      logicalRingRef.current = nextLogical;
      if (exitingSlot) {
        queue.push({ key: exitingSlot.key, url: exitingSlot.url, swapId: exitingSlot.swapId });
      }

      // Stagger visual relay wave across slots 0..9 by 65ms per slot
      nextLogical.forEach((targetSlot, slotIndex) => {
        const timer = setTimeout(() => {
          waveTimers.delete(timer);
          if (!mountedRef.current || isTimeFrozen()) return;
          const nextSwapId = ++swapSeqRef.current;
          setRelaySlots((prev) => {
            if (prev.length <= slotIndex) return prev;
            const currentVisual = prev[slotIndex];
            if (
              currentVisual &&
              currentVisual.key === targetSlot.key &&
              currentVisual.url === targetSlot.url
            ) {
              return prev;
            }
            const next = [...prev];
            next[slotIndex] = {
              key: targetSlot.key,
              url: targetSlot.url,
              prevUrl: currentVisual?.url,
              swapId: nextSwapId,
            };
            return next;
          });
        }, slotIndex * RELAY_STAGGER_MS);
        waveTimers.add(timer);
      });
    };

    const beatInterval = window.setInterval(runBeat, RELAY_BEAT_MS);
    return () => {
      window.clearInterval(beatInterval);
      for (const timer of waveTimers) {
        clearTimeout(timer);
      }
      waveTimers.clear();
    };
  }, [verifiedPool.length]);

  const hasEnoughOrbitalPortraits =
    relaySlots.length >= MIN_ORBITAL_PORTRAITS_TO_RENDER;

  return {
    slots: relaySlots,
    hasEnoughOrbitalPortraits,
  };
}
