/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { getGlassTier, type GlassTier } from '../../core/glassTier';
import { getNetworkPolicy, type NetworkPolicy } from '../../utils/networkPolicy';
import { ELOHIM_ANIMATIONS, type ElohimAnimId, type ElohimAnimSpec } from '../elohimConcierge/elohimAnimations';

export const WHEEL_AVATAR_CLIP_IDS: readonly ElohimAnimId[] = [
  'soft_welcome_smile', 'wink_playful', 'laugh_natural', 'nod_agree',
  'curious_lean', 'hair_tuck_idle', 'waiting_think', 'eyebrow_judge',
];

export const WHEEL_AVATAR_CACHE_NAME = 'elohim-wheel-avatar-v1';
export const ELOHIM_READONLY_CACHE_NAME = 'elohim-hd-v1';
export const WHEEL_AVATAR_FETCH_TIMEOUT_MS = 3000;
export const WHEEL_AVATAR_MAX_CACHE_ENTRIES = 4;
export const FACE_CROP_LEFT_RATIO = 0.2803;
export const FACE_CROP_TOP_RATIO = 0.20625;
export const FACE_CROP_WIDTH_RATIO = 0.42424;
export const FACE_CROP_HEIGHT_RATIO = 0.35;

export interface WheelAvatarSelectionState {
  readonly lastId: ElohimAnimId | null;
  readonly remainingIds: readonly ElohimAnimId[];
}

export interface BakedFaceAtlas {
  readonly id: ElohimAnimId;
  readonly canvas: HTMLCanvasElement;
  readonly tileSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly frames: number;
  readonly durationMs: number;
}

let selectionState: WheelAvatarSelectionState = { lastId: null, remainingIds: [] };
const bakedAtlasLru = new Map<ElohimAnimId, BakedFaceAtlas>();

function shuffleAvoidingLast(pool: readonly ElohimAnimId[], lastId: ElohimAnimId | null, rng: () => number): ElohimAnimId[] {
  const bag = [...pool];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(0.9999999, Math.max(0, raw)) : 0;
    const j = Math.floor(clamped * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (bag.length > 1 && bag[0] === lastId) [bag[0], bag[1]] = [bag[1], bag[0]];
  return bag;
}

export function pickNextWheelAvatarId(
  pool: readonly ElohimAnimId[],
  state: WheelAvatarSelectionState,
  rng: () => number = Math.random,
): { readonly selected: ElohimAnimId | null; readonly nextState: WheelAvatarSelectionState } {
  if (pool.length === 0) return { selected: null, nextState: { lastId: state.lastId, remainingIds: [] } };
  if (pool.length === 1) return { selected: pool[0], nextState: { lastId: pool[0], remainingIds: [] } };

  const poolSet = new Set<ElohimAnimId>(pool);
  let bag = state.remainingIds.filter((id) => poolSet.has(id));
  if (bag.length === 0) {
    bag = shuffleAvoidingLast(pool, state.lastId, rng);
  } else if (bag[0] === state.lastId) {
    const swapIdx = bag.findIndex((id) => id !== state.lastId);
    if (swapIdx > 0) [bag[0], bag[swapIdx]] = [bag[swapIdx], bag[0]];
    else bag = shuffleAvoidingLast(pool, state.lastId, rng);
  }

  const selected = bag[0];
  return { selected, nextState: { lastId: selected, remainingIds: bag.slice(1) } };
}

export function pickNextWheelAvatarClip(rng: () => number = Math.random): ElohimAnimId | null {
  const result = pickNextWheelAvatarId(WHEEL_AVATAR_CLIP_IDS, selectionState, rng);
  selectionState = result.nextState;
  return result.selected;
}

export function readIsCompactMobile(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return (
    window.matchMedia('(max-width: 767px)').matches ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

export function evaluateWheelAvatarEligibility(input: {
  isVisible: boolean;
  network: NetworkPolicy;
  glassTier: GlassTier;
  reducedMotion: boolean;
  isCompactMobile?: boolean;
}): boolean {
  const isCompactMobile = input.isCompactMobile ?? false;
  return (
    input.isVisible &&
    input.network.online &&
    !input.network.saveData &&
    !input.network.isSlow &&
    input.glassTier !== 'lite' &&
    !input.reducedMotion &&
    (input.glassTier === 'liquid' || !isCompactMobile)
  );
}

export function getWheelAvatarRuntimeEligibility(isVisible: boolean, reducedMotion: boolean): boolean {
  return evaluateWheelAvatarEligibility({
    isVisible,
    network: getNetworkPolicy(),
    glassTier: getGlassTier(),
    reducedMotion,
    isCompactMobile: readIsCompactMobile(),
  });
}

async function readCachedBlob(cacheName: string, url: string): Promise<Blob | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const match = await (await caches.open(cacheName)).match(url);
    return match ? await match.blob() : null;
  } catch {
    return null;
  }
}

async function fetchSheetBlob(url: string, signal: AbortSignal): Promise<Blob | null> {
  const cached =
    (await readCachedBlob(ELOHIM_READONLY_CACHE_NAME, url)) ??
    (signal.aborted ? null : await readCachedBlob(WHEEL_AVATAR_CACHE_NAME, url));
  if (cached || signal.aborted) return cached;

  const timeoutCtrl = new AbortController();
  const onAbort = () => timeoutCtrl.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  const timerId = globalThis.setTimeout(() => timeoutCtrl.abort(), WHEEL_AVATAR_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'force-cache', signal: timeoutCtrl.signal });
    if (!res.ok) return null;
    if (res.type === 'cors' && typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(WHEEL_AVATAR_CACHE_NAME);
        await cache.put(url, res.clone());
        const keys = await cache.keys();
        if (keys.length > WHEEL_AVATAR_MAX_CACHE_ENTRIES) {
          const excess = keys.slice(0, keys.length - WHEEL_AVATAR_MAX_CACHE_ENTRIES);
          for (const oldest of excess) {
            await cache.delete(oldest);
          }
        }
      } catch {
        // Ignore CacheStorage quota or privacy-mode errors.
      }
    }
    return await res.blob();
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timerId);
    signal.removeEventListener('abort', onAbort);
  }
}

function bakeSourceToMiniAtlas(
  source: CanvasImageSource, fullW: number, fullH: number, spec: ElohimAnimSpec, tileSize: number,
): BakedFaceAtlas | null {
  if (fullW <= 0 || fullH <= 0 || typeof document === 'undefined') return null;
  const { cols, rows, frames, durationMs, id } = spec;
  const cellW = fullW / cols;
  const cellH = fullH / rows;
  const faceSx = Math.round(cellW * FACE_CROP_LEFT_RATIO);
  const faceSy = Math.round(cellH * FACE_CROP_TOP_RATIO);
  const faceSw = Math.round(cellW * FACE_CROP_WIDTH_RATIO);
  const faceSh = Math.round(cellH * FACE_CROP_HEIGHT_RATIO);

  const canvas = document.createElement('canvas');
  canvas.width = tileSize * cols;
  canvas.height = tileSize * rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < frames; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    ctx.drawImage(source, col * cellW + faceSx, row * cellH + faceSy, faceSw, faceSh, col * tileSize, row * tileSize, tileSize, tileSize);
  }
  return { id, canvas, tileSize, cols, rows, frames, durationMs };
}

async function decodeAndBakeBlob(blob: Blob, spec: ElohimAnimSpec, tileSize: number, signal: AbortSignal): Promise<BakedFaceAtlas | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const fullBitmap = await createImageBitmap(blob);
      try {
        return signal.aborted ? null : bakeSourceToMiniAtlas(fullBitmap, fullBitmap.width, fullBitmap.height, spec, tileSize);
      } finally {
        fullBitmap.close();
      }
    } catch {
      if (signal.aborted) return null;
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const img = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode sprite sheet'));
      img.src = objectUrl;
    });
    return signal.aborted ? null : bakeSourceToMiniAtlas(img, img.naturalWidth, img.naturalHeight, spec, tileSize);
  } catch {
    return null;
  } finally {
    img.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}

function evictAtlasEntry(victim: BakedFaceAtlas): void {
  victim.canvas.width = 0;
  victim.canvas.height = 0;
}

export function clearBakedFaceAtlasCache(): void {
  bakedAtlasLru.forEach(evictAtlasEntry);
  bakedAtlasLru.clear();
}

export async function loadBakedFaceAtlas(id: ElohimAnimId, tier: GlassTier, signal: AbortSignal): Promise<BakedFaceAtlas | null> {
  if (signal.aborted || typeof document === 'undefined') return null;
  const spec = ELOHIM_ANIMATIONS[id];
  const tileSize = tier === 'liquid' ? 96 : 80;
  const maxEntries = tier === 'liquid' ? 2 : 1;
  const existing = bakedAtlasLru.get(id);
  if (existing && existing.tileSize === tileSize && existing.canvas.width > 0) {
    bakedAtlasLru.delete(id);
    bakedAtlasLru.set(id, existing);
    return existing;
  }

  const blob = await fetchSheetBlob(spec.file, signal);
  if (!blob || signal.aborted) return null;
  const baked = await decodeAndBakeBlob(blob, spec, tileSize, signal);
  if (!baked || signal.aborted) {
    if (baked) evictAtlasEntry(baked);
    return null;
  }

  const stale = bakedAtlasLru.get(id);
  if (stale) evictAtlasEntry(stale);
  bakedAtlasLru.delete(id);
  bakedAtlasLru.set(id, baked);
  while (bakedAtlasLru.size > maxEntries) {
    const oldestKey = bakedAtlasLru.keys().next().value;
    if (!oldestKey) break;
    const victim = bakedAtlasLru.get(oldestKey);
    if (victim) evictAtlasEntry(victim);
    bakedAtlasLru.delete(oldestKey);
  }
  return baked;
}
