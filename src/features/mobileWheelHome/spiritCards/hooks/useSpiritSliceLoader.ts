import { useEffect, useRef, useState } from 'react';
import {
  isSpiritSliceId,
  type SpiritCardRegistryMap,
  type SpiritSliceId,
} from '../spiritCardTypes';

interface SpiritSliceChunkModule {
  default?: SpiritCardRegistryMap;
  sliceCards?: SpiritCardRegistryMap;
  registry?: SpiritCardRegistryMap;
  [key: string]: unknown;
}

type SliceImporter = () => Promise<SpiritSliceChunkModule>;

/**
 * Explicit static-analyzable dynamic imports so Vite/Rollup emits 7 independent
 * on-demand chunks (5-8 cards each) rather than bundling all 46 artworks together.
 */
const SLICE_CHUNK_IMPORTERS: Readonly<Record<SpiritSliceId, SliceImporter>> = {
  watch: () => import('../slices/watchSliceCards'),
  listen: () => import('../slices/listenSliceCards'),
  read: () => import('../slices/readSliceCards'),
  labs: () => import('../slices/labsSliceCards'),
  utilities: () => import('../slices/utilitiesSliceCards'),
  ai: () => import('../slices/aiSliceCards'),
  worlds: () => import('../slices/worldsSliceCards'),
};

/** Module-level cache for 0ms instant slice revisit across mounts and spins. */
const sliceRegistryCache = new Map<SpiritSliceId, SpiritCardRegistryMap>();

/** In-flight promise deduplication so hover prefetch + active load share one fetch. */
const inFlightSliceLoads = new Map<SpiritSliceId, Promise<SpiritCardRegistryMap>>();

function isRegistryMap(candidate: unknown): candidate is SpiritCardRegistryMap {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const entries = Object.values(candidate as Record<string, unknown>);
  if (entries.length === 0) return true;
  return entries.every(
    (entry) =>
      typeof entry === 'function' ||
      (typeof entry === 'object' && entry !== null && '$$typeof' in entry),
  );
}

function extractRegistryFromModule(mod: SpiritSliceChunkModule): SpiritCardRegistryMap {
  if (isRegistryMap(mod.default)) return mod.default;
  if (isRegistryMap(mod.sliceCards)) return mod.sliceCards;
  if (isRegistryMap(mod.registry)) return mod.registry;

  for (const key of Object.keys(mod)) {
    if (key === '__esModule') continue;
    const value = mod[key];
    if (isRegistryMap(value)) {
      return value;
    }
  }

  return {};
}

function loadSpiritSliceChunk(sliceId: SpiritSliceId): Promise<SpiritCardRegistryMap> {
  const cached = sliceRegistryCache.get(sliceId);
  if (cached) {
    return Promise.resolve(cached);
  }

  const existing = inFlightSliceLoads.get(sliceId);
  if (existing) {
    return existing;
  }

  const importer = SLICE_CHUNK_IMPORTERS[sliceId];
  const promise = importer()
    .then((mod) => {
      const registry = extractRegistryFromModule(mod);
      sliceRegistryCache.set(sliceId, registry);
      inFlightSliceLoads.delete(sliceId);
      return registry;
    })
    .catch((err) => {
      inFlightSliceLoads.delete(sliceId);
      throw err;
    });

  inFlightSliceLoads.set(sliceId, promise);
  return promise;
}

/**
 * Synchronously reads a cached slice registry for 0ms instant paint on revisit.
 */
export function getCachedSpiritSlice(
  sliceId: SpiritSliceId | string | null | undefined,
): SpiritCardRegistryMap | null {
  if (!isSpiritSliceId(sliceId)) return null;
  return sliceRegistryCache.get(sliceId) ?? null;
}

/**
 * Gentle hover-intent warming helper: fetches a slice's chunk in the background
 * without throwing or blocking interaction.
 */
export function prefetchSpiritSlice(sliceId: SpiritSliceId | string | null | undefined): void {
  if (!isSpiritSliceId(sliceId)) return;
  if (sliceRegistryCache.has(sliceId) || inFlightSliceLoads.has(sliceId)) return;
  void loadSpiritSliceChunk(sliceId).catch(() => {
    /* Prefetch failures are silent; active load will surface errors if needed. */
  });
}

export interface UseSpiritSliceLoaderResult {
  registry: SpiritCardRegistryMap | null;
  isLoading: boolean;
  error: Error | null;
  sliceId: SpiritSliceId | null;
}

interface LoaderState {
  sliceId: SpiritSliceId | null;
  registry: SpiritCardRegistryMap | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * On-demand lazy loader for the active World Wheel slice.
 * Guarantees only the active slice's 5-8 cards are loaded at a time,
 * with instant 0ms cache revisits and cancellation guards for rapid wheel spinning.
 */
export function useSpiritSliceLoader(
  rawSliceId: string | null | undefined,
): UseSpiritSliceLoaderResult {
  const targetSliceId: SpiritSliceId | null = isSpiritSliceId(rawSliceId) ? rawSliceId : null;
  const requestIdRef = useRef(0);

  const [state, setState] = useState<LoaderState>(() => {
    if (!targetSliceId) {
      return { sliceId: null, registry: null, isLoading: false, error: null };
    }
    const cached = sliceRegistryCache.get(targetSliceId) ?? null;
    return {
      sliceId: targetSliceId,
      registry: cached,
      isLoading: cached === null,
      error: null,
    };
  });

  useEffect(() => {
    requestIdRef.current += 1;
    const currentRequestId = requestIdRef.current;

    if (!targetSliceId) {
      setState({ sliceId: null, registry: null, isLoading: false, error: null });
      return;
    }

    const cached = sliceRegistryCache.get(targetSliceId);
    if (cached) {
      setState({
        sliceId: targetSliceId,
        registry: cached,
        isLoading: false,
        error: null,
      });
      return;
    }

    setState({
      sliceId: targetSliceId,
      registry: null,
      isLoading: true,
      error: null,
    });

    loadSpiritSliceChunk(targetSliceId)
      .then((registry) => {
        if (requestIdRef.current !== currentRequestId) return;
        setState({
          sliceId: targetSliceId,
          registry,
          isLoading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (requestIdRef.current !== currentRequestId) return;
        const normalizedError =
          err instanceof Error ? err : new Error('Failed to load spirit slice cards.');
        setState({
          sliceId: targetSliceId,
          registry: null,
          isLoading: false,
          error: normalizedError,
        });
      });

    return () => {
      if (requestIdRef.current === currentRequestId) {
        requestIdRef.current += 1;
      }
    };
  }, [targetSliceId]);

  // Synchronous cache read prevents a 1-frame shimmer flash on cached slice switches
  if (targetSliceId) {
    const cached = sliceRegistryCache.get(targetSliceId);
    if (cached && (state.sliceId !== targetSliceId || state.registry !== cached)) {
      return {
        sliceId: targetSliceId,
        registry: cached,
        isLoading: false,
        error: null,
      };
    }
  }

  return state;
}
