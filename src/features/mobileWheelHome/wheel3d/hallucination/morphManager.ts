/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated 16-Shape SAQL Optical Morphing Manager for Hallucination Mode v4.0.
 */

import { resolveWheel3DAssetUrl } from '../wheel3dPalette';
import type { HallucinationVisualState, PackedAsset, PackedSceneMap, WheelMorphGlApi } from '../wheel3dTypes';

export interface MorphShapeCatalogEntry {
  readonly key: string;
  readonly file: string;
  readonly recommendedSpinMultiplier: number;
  readonly hasSolidCenter?: boolean;
}

export interface WheelMorphFrameState {
  readonly renderKey: string | null;
  readonly morphScale: number;
  readonly morphSpinBoost: number;
  readonly morphFlash: number;
  readonly targetSpinMultiplier: number;
  readonly hasSolidCenter: boolean;
}

type IdleHandle = { kind: 'idle' | 'timeout'; id: number };
type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

const DEFAULT_WHEEL_KEY = '__default_wheel__';
const MORPHS_PREFIX = '/assets/wheel3d/morphs/';
const MAX_GPU_MORPHS = 4;
const TRANSITION_SEC = 0.55;
const RETRY_SEC = 0.25;
const CURATED_SPIN: Readonly<Record<string, number>> = {
  morph_13_zoetrope_hands: 8.5, morph_15_silk_runway_ring: 4.5, morph_16_grecoroman_pantheon: 4.0,
};

const RAW_FALLBACK: ReadonlyArray<readonly [string, number, boolean?]> = [
  ['morph_01_crystal_spinner', -2.8], ['morph_02_astrolabe_gimbal', 1.15],
  ['morph_03_prism_lotus', 6.0], ['morph_04_torus_knot', 1.35],
  ['morph_05_turbine_halo', 4.5], ['morph_06_shattered_ring', 3.2],
  ['morph_07_vinyl_prism', 1.85], ['morph_08_star_mandala', 3.5],
  ['morph_09_liquid_crown', 4.5], ['morph_10_hypergate_portal', 1.35],
  ['morph_11_crystal_shuriken', 12.0], ['morph_12_heli_rotor', 12.0],
  ['morph_13_zoetrope_hands', 8.5], ['morph_14_anime_beyblade', 14.0, true],
  ['morph_15_silk_runway_ring', 4.5], ['morph_16_grecoroman_pantheon', 4.0],
];

export const FALLBACK_MORPH_CATALOG: readonly MorphShapeCatalogEntry[] = RAW_FALLBACK.map(
  ([key, recommendedSpinMultiplier, hasSolidCenter]) => ({
    key, file: `${key}.saql.json`, recommendedSpinMultiplier, ...(hasSolidCenter ? { hasSolidCenter: true } : {}),
  }),
);

let cachedManifestPromise: Promise<readonly MorphShapeCatalogEntry[]> | null = null;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function loadMorphManifestOnce(): Promise<readonly MorphShapeCatalogEntry[]> {
  if (!cachedManifestPromise) {
    cachedManifestPromise = fetch(resolveWheel3DAssetUrl(`${MORPHS_PREFIX}morph-manifest.json`))
      .then((r) => (r.ok ? (r.json() as Promise<{ shapes?: ReadonlyArray<Partial<MorphShapeCatalogEntry>> }>) : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((raw) => {
        if (!Array.isArray(raw.shapes) || raw.shapes.length === 0) return FALLBACK_MORPH_CATALOG;
        const parsed = raw.shapes.flatMap((s): MorphShapeCatalogEntry[] => {
          if (!s.key || !s.file) return [];
          const spin = CURATED_SPIN[s.key] ??
            (typeof s.recommendedSpinMultiplier === 'number' && Number.isFinite(s.recommendedSpinMultiplier)
              ? s.recommendedSpinMultiplier : 1.5);
          return [{ key: s.key, file: s.file, recommendedSpinMultiplier: spin, hasSolidCenter: Boolean(s.hasSolidCenter) }];
        });
        return parsed.length > 0 ? parsed : FALLBACK_MORPH_CATALOG;
      })
      .catch(() => { cachedManifestPromise = null; return FALLBACK_MORPH_CATALOG; });
  }
  return cachedManifestPromise;
}

function extractPackedAsset(key: string, raw: unknown): PackedAsset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.p === 'string' && typeof obj.n === 'string' && typeof obj.i === 'string') return raw as PackedAsset;
  const map = raw as PackedSceneMap;
  const cand = map[key] ?? Object.values(map)[0];
  return cand && typeof cand.p === 'string' ? cand : null;
}

export class WheelMorphManager {
  private readonly glApi: WheelMorphGlApi | null;
  private catalog: readonly MorphShapeCatalogEntry[] = FALLBACK_MORPH_CATALOG;
  private catalogByKey = new Map<string, MorphShapeCatalogEntry>();
  private shuffleBag: string[] = [];
  private queue: string[] = [];
  private gpuLru: string[] = [];
  private inFlight = new Set<string>();
  private idleHandles = new Set<IdleHandle>();
  private lastQueuedShape: string | null = null;
  private pendingNextKey: string | null = null;
  private abortCtrl: AbortController | null = null;
  private currentKey = DEFAULT_WHEEL_KEY;
  private swapsUntilDefault = 4 + Math.floor(Math.random() * 2);
  private dwellSec = 5.0;
  private waitRetries = 0;
  private transitionT = 0;
  private morphScale = 1.0;
  private morphSpinBoost = 0.0;
  private morphFlash = 0.0;
  private spinMult = 1.0;
  private transitioning = false;
  private swappedMid = false;
  private prewarmed = false;
  private active = false;
  private exiting = false;

  constructor(glApi?: WheelMorphGlApi) {
    this.glApi = glApi ?? null;
    this.indexCatalog(FALLBACK_MORPH_CATALOG);
  }
  private indexCatalog(entries: readonly MorphShapeCatalogEntry[]): void {
    this.catalog = entries;
    this.catalogByKey.clear();
    for (const item of entries) this.catalogByKey.set(item.key, item);
  }

  private ensureQueue(minLen = 4): void {
    while (this.queue.length < minLen) {
      if (this.shuffleBag.length === 0) {
        const keys = this.catalog.map((c) => c.key);
        for (let i = keys.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [keys[i], keys[j]] = [keys[j], keys[i]];
        }
        if (keys.length > 1 && this.lastQueuedShape && keys[0] === this.lastQueuedShape) {
          const s = 1 + Math.floor(Math.random() * (keys.length - 1));
          [keys[0], keys[s]] = [keys[s], keys[0]];
        }
        this.shuffleBag = keys;
      }
      const next = this.shuffleBag.shift();
      if (!next) break;
      this.queue.push(next);
      this.lastQueuedShape = next;
      if (--this.swapsUntilDefault <= 0) {
        this.queue.push(DEFAULT_WHEEL_KEY);
        this.swapsUntilDefault = 4 + Math.floor(Math.random() * 2);
      }
    }
  }

  private touchLru(key: string): void {
    if (key === DEFAULT_WHEEL_KEY) return;
    const idx = this.gpuLru.indexOf(key);
    if (idx !== -1) this.gpuLru.splice(idx, 1);
    this.gpuLru.push(key);
  }

  private lookaheadKeys(limit = 2): string[] {
    const out: string[] = [];
    for (const k of this.queue) {
      if (k !== DEFAULT_WHEEL_KEY && !out.includes(k) && out.push(k) >= limit) break;
    }
    return out;
  }

  private evictLru(): void {
    if (!this.glApi || this.gpuLru.length <= MAX_GPU_MORPHS) return;
    const keep = new Set<string>(this.lookaheadKeys(2));
    if (this.currentKey !== DEFAULT_WHEEL_KEY) keep.add(this.currentKey);
    if (this.pendingNextKey && this.pendingNextKey !== DEFAULT_WHEEL_KEY) keep.add(this.pendingNextKey);
    for (let i = 0; i < this.gpuLru.length && this.gpuLru.length > MAX_GPU_MORPHS; ) {
      if (keep.has(this.gpuLru[i])) { i += 1; continue; }
      this.glApi.deletePackedAsset(this.gpuLru[i]);
      this.gpuLru.splice(i, 1);
    }
  }

  private prefetchKey(key: string): void {
    if (!this.glApi || key === DEFAULT_WHEEL_KEY || this.glApi.hasGpuAsset(key) || this.inFlight.has(key)) return;
    const item = this.catalogByKey.get(key);
    if (!item) return;
    const ctrl = (this.abortCtrl ??= new AbortController());
    this.inFlight.add(key);
    fetch(resolveWheel3DAssetUrl(`${MORPHS_PREFIX}${item.file}`), { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<unknown>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((raw) => {
        const asset = !ctrl.signal.aborted && this.glApi ? extractPackedAsset(key, raw) : null;
        if (!asset) return;
        const w = typeof window !== 'undefined' ? (window as IdleWindow) : null;
        const useIdle = Boolean(w && typeof w.requestIdleCallback === 'function');
        const h: IdleHandle = { kind: useIdle ? 'idle' : 'timeout', id: 0 };
        const run = () => {
          this.idleHandles.delete(h);
          if (!ctrl.signal.aborted && this.glApi?.uploadPackedAsset(key, asset)) { this.touchLru(key); this.evictLru(); }
        };
        h.id = useIdle ? w!.requestIdleCallback!(run, { timeout: 120 }) : (globalThis.setTimeout(run, 16) as unknown as number);
        this.idleHandles.add(h);
      })
      .catch(() => { /* ignore aborted or transient errors */ })
      .finally(() => { this.inFlight.delete(key); });
  }

  private prefetchLookahead(): void { this.ensureQueue(4); for (const k of this.lookaheadKeys(2)) this.prefetchKey(k); }

  async prewarm(): Promise<void> {
    if (this.prewarmed) return;
    this.prewarmed = true;
    this.abortCtrl ??= new AbortController();
    this.ensureQueue(4);
    const entries = await loadMorphManifestOnce();
    if (this.abortCtrl?.signal.aborted) return;
    this.indexCatalog(entries);
    this.prefetchLookahead();
  }

  private beginSwap(nextKey: string): void {
    this.pendingNextKey = nextKey;
    this.transitioning = true;
    this.transitionT = this.waitRetries = 0;
    this.swappedMid = false;
  }

  start(): void {
    this.active = true;
    this.exiting = this.transitioning = this.swappedMid = false;
    this.currentKey = DEFAULT_WHEEL_KEY;
    this.pendingNextKey = null;
    this.transitionT = this.waitRetries = this.morphSpinBoost = this.morphFlash = 0;
    this.morphScale = this.spinMult = 1.0;
    this.dwellSec = 4.5 + Math.random();
    this.abortCtrl ??= new AbortController();
    this.prefetchLookahead();
  }

  beginExit(): void {
    if (!this.active || this.exiting) return;
    this.exiting = true;
    if (this.currentKey !== DEFAULT_WHEEL_KEY && !this.transitioning) this.beginSwap(DEFAULT_WHEEL_KEY);
    else if (this.transitioning && !this.swappedMid) this.pendingNextKey = DEFAULT_WHEEL_KEY;
  }

  private tryNextSwap(): void {
    if (this.exiting) return;
    this.ensureQueue(4);
    const nextKey = this.queue[0];
    if (!nextKey) return;
    if (nextKey === DEFAULT_WHEEL_KEY || this.glApi?.hasGpuAsset(nextKey)) {
      this.queue.shift(); this.touchLru(nextKey); this.beginSwap(nextKey); return;
    }
    this.prefetchKey(nextKey);
    if (++this.waitRetries >= 4 && this.glApi) {
      const ready = this.gpuLru.find((k) => k !== this.currentKey && this.glApi!.hasGpuAsset(k));
      if (ready) { this.touchLru(ready); this.beginSwap(ready); return; }
    }
    this.dwellSec = RETRY_SEC;
  }

  step(dt: number, hState: HallucinationVisualState): WheelMorphFrameState {
    if (!this.active) return { renderKey: null, morphScale: 1, morphSpinBoost: 0, morphFlash: 0, targetSpinMultiplier: 1, hasSolidCenter: false };
    const safeDt = clamp(dt, 0.001, 0.05);
    if (this.transitioning) {
      this.transitionT = Math.min(1, this.transitionT + safeDt / TRANSITION_SEC);
      const u = this.transitionT;
      const bellSq = Math.sin(u * Math.PI) ** 2;
      this.morphFlash = bellSq;
      this.morphSpinBoost = hState.reducedMotion ? 0 : 18.0 * bellSq;
      if (u < 0.5) {
        const p = u * 2.0;
        this.morphScale = 1.0 - 0.28 * (p * p * (3.0 - 2.0 * p));
      } else {
        if (!this.swappedMid) {
          this.swappedMid = true;
          const tgt = this.pendingNextKey ?? DEFAULT_WHEEL_KEY;
          this.currentKey = (tgt === DEFAULT_WHEEL_KEY || this.glApi?.hasGpuAsset(tgt)) ? tgt : DEFAULT_WHEEL_KEY;
          this.touchLru(this.currentKey);
          this.evictLru();
          if (!this.exiting) this.prefetchLookahead();
        }
        const q = (u - 0.5) * 2.0;
        this.morphScale = 0.72 + 0.28 * (1.0 - Math.pow(1.0 - q, 3.0)) + Math.sin(q * Math.PI) * Math.exp(-q * 1.35) * 0.145;
      }
      if (this.transitionT >= 1.0) {
        this.transitioning = false; this.pendingNextKey = null; this.morphScale = 1.0;
        this.morphSpinBoost = this.morphFlash = 0.0; this.dwellSec = 5.0 + Math.random() * 2.0;
      }
    } else {
      this.morphScale += (1.0 - this.morphScale) * (1.0 - Math.exp(-10.0 * safeDt));
      this.morphSpinBoost = this.morphFlash = 0.0;
      if (!this.exiting && hState.intensity > 0.05 && (this.dwellSec -= safeDt) <= 0) this.tryNextSwap();
    }
    const rawMult = this.currentKey !== DEFAULT_WHEEL_KEY ? (this.catalogByKey.get(this.currentKey)?.recommendedSpinMultiplier ?? 1.0) : 1.0;
    const clampedMult = hState.reducedMotion ? clamp(rawMult, -1.2, 1.2) : clamp(rawMult, -4.5, 4.5);
    this.spinMult += (clampedMult - this.spinMult) * (1.0 - Math.exp(-3.2 * safeDt));
    const renderKey = this.currentKey !== DEFAULT_WHEEL_KEY && this.glApi?.hasGpuAsset(this.currentKey) ? this.currentKey : null;
    const solidCheckKey = this.transitioning && !this.swappedMid && this.pendingNextKey ? this.pendingNextKey : this.currentKey;
    const hasSolidCenter = solidCheckKey !== DEFAULT_WHEEL_KEY && Boolean(this.catalogByKey.get(solidCheckKey)?.hasSolidCenter);
    return { renderKey, morphScale: this.morphScale, morphSpinBoost: this.morphSpinBoost, morphFlash: this.morphFlash, targetSpinMultiplier: this.spinMult, hasSolidCenter };
  }

  reset(): void {
    this.active = this.exiting = this.prewarmed = this.transitioning = this.swappedMid = false;
    this.currentKey = DEFAULT_WHEEL_KEY; this.pendingNextKey = null;
    this.transitionT = this.waitRetries = this.morphSpinBoost = this.morphFlash = 0; this.morphScale = this.spinMult = 1.0;
    if (this.abortCtrl) { this.abortCtrl.abort(); this.abortCtrl = null; }
    const w = typeof window !== 'undefined' ? (window as IdleWindow) : null;
    for (const h of this.idleHandles) {
      if (h.kind === 'idle' && w && typeof w.cancelIdleCallback === 'function') w.cancelIdleCallback(h.id);
      else globalThis.clearTimeout(h.id);
    }
    this.idleHandles.clear(); this.inFlight.clear();
    if (this.glApi) { for (const k of this.gpuLru) this.glApi.deletePackedAsset(k); }
    this.gpuLru = [];
  }
}
