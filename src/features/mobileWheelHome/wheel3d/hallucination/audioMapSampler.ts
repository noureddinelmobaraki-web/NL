/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * O(1) per-frame Base64 spectral & musical drop sampler for
 * public/data/hallucinationAudioMap.json (3,500 frames @ 10 Hz).
 * Zero fetching occurs until loadAudioMapOnce() is explicitly invoked.
 */

import { resolveWheel3DAssetUrl } from '../wheel3dPalette';
import { resolveBlendedActRecipe } from './actRegistry';
import type { AudioMapActMeta, AudioMapData, HallucinationFrameSignal } from './types';

interface DecodedAudioMap {
  readonly durationSec: number;
  readonly fps: number;
  readonly frameCount: number;
  readonly truePeakGainCap: number;
  readonly loopCrossfadeSec: number;
  readonly drops: readonly number[];
  readonly acts: readonly AudioMapActMeta[];
  readonly b: Uint8Array;
  readonly m: Uint8Array;
  readonly h: Uint8Array;
  readonly e: Uint8Array;
  readonly o: Uint8Array;
}

const INV_255 = 1 / 255;
let cachedMapPromise: Promise<DecodedAudioMap> | null = null;

function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function loadAudioMapOnce(): Promise<DecodedAudioMap> {
  if (!cachedMapPromise) {
    const url = resolveWheel3DAssetUrl('/data/hallucinationAudioMap.json');
    cachedMapPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Audio map HTTP ${res.status}`);
        return res.json() as Promise<AudioMapData>;
      })
      .then((raw) => ({
        durationSec: raw.durationSec,
        fps: raw.fps,
        frameCount: raw.frameCount,
        truePeakGainCap: raw.truePeakGainCap,
        loopCrossfadeSec: raw.loopCrossfadeSec,
        drops: raw.drops,
        acts: raw.acts,
        b: decodeBase64Bytes(raw.channels.b),
        m: decodeBase64Bytes(raw.channels.m),
        h: decodeBase64Bytes(raw.channels.h),
        e: decodeBase64Bytes(raw.channels.e),
        o: decodeBase64Bytes(raw.channels.o),
      }))
      .catch((err) => {
        cachedMapPromise = null;
        throw err;
      });
  }
  return cachedMapPromise;
}

function sampleChannel(arr: Uint8Array, i0: number, i1: number, frac: number): number {
  const v0 = arr[i0] ?? 0;
  const v1 = arr[i1] ?? v0;
  return (v0 + (v1 - v0) * frac) * INV_255;
}

export class AudioMapSampler {
  private map: DecodedAudioMap | null = null;
  private hueAccumRad = 0;
  private lastDropTriggered = -1;
  private lastWrappedTime = -1;

  attach(decoded: DecodedAudioMap): void {
    this.map = decoded;
    this.lastDropTriggered = -1;
    this.lastWrappedTime = -1;
  }

  getMapMeta(): {
    durationSec: number;
    truePeakGainCap: number;
    loopCrossfadeSec: number;
  } | null {
    if (!this.map) return null;
    return {
      durationSec: this.map.durationSec,
      truePeakGainCap: this.map.truePeakGainCap,
      loopCrossfadeSec: this.map.loopCrossfadeSec,
    };
  }

  reset(): void {
    this.hueAccumRad = 0;
    this.lastDropTriggered = -1;
    this.lastWrappedTime = -1;
  }

  sampleAt(
    rawTimeSec: number,
    dt: number,
    masterEnvelope: number,
    reducedMotion: boolean,
  ): HallucinationFrameSignal {
    const m = this.map;
    const durationSec = m?.durationSec ?? 350.087;
    const wrappedTime = ((rawTimeSec % durationSec) + durationSec) % durationSec;

    // Reset drop memory cleanly when the dual-deck audio wraps from end -> 0
    if (this.lastWrappedTime >= 0 && wrappedTime < this.lastWrappedTime - 20) {
      this.lastDropTriggered = -1;
    }

    let bass = 0.35;
    let mid = 0.35;
    let high = 0.3;
    let energy = 0.4;
    let onset = 0.15;
    let actIndex = 0;
    let actProgress = 0;
    let dropPulse = 0;
    let isDropFrame = false;
    let dropIndex = -1;

    if (m && m.frameCount > 0) {
      const f = wrappedTime * m.fps;
      const i0 = Math.floor(f) % m.frameCount;
      const i1 = (i0 + 1) % m.frameCount;
      const frac = f - Math.floor(f);

      bass = sampleChannel(m.b, i0, i1, frac);
      mid = sampleChannel(m.m, i0, i1, frac);
      high = sampleChannel(m.h, i0, i1, frac);
      energy = sampleChannel(m.e, i0, i1, frac);
      onset = sampleChannel(m.o, i0, i1, frac);

      // Resolve active musical act (only 5 acts -> O(1))
      for (let i = 0; i < m.acts.length; i += 1) {
        const a = m.acts[i];
        if (wrappedTime >= a.startSec && (wrappedTime < a.endSec || i === m.acts.length - 1)) {
          actIndex = i;
          const span = Math.max(0.001, a.endSec - a.startSec);
          actProgress = Math.max(0, Math.min(1, (wrappedTime - a.startSec) / span));
          break;
        }
      }

      // Resolve nearest active musical drop shockwave (12 drops -> O(1))
      for (let i = 0; i < m.drops.length; i += 1) {
        const dropT = m.drops[i];
        let age = wrappedTime - dropT;
        if (age < -durationSec * 0.5) age += durationSec;
        if (age >= 0 && age < 2.2) {
          const pulse = Math.exp(-age * 2.45);
          if (pulse > dropPulse) {
            dropPulse = pulse;
            dropIndex = i;
          }
          if (age < 0.25 && this.lastDropTriggered !== i) {
            this.lastDropTriggered = i;
            isDropFrame = true;
          }
        }
      }
    }

    this.lastWrappedTime = wrappedTime;

    const recipe = resolveBlendedActRecipe(actIndex, actProgress);
    const motionDamp = reducedMotion ? 0.22 : 1.0;

    // Advance hue shift smoothly at photosensitive-safe rate (well below 2.0 Hz)
    const hueRateRad = ((recipe.hueRateDegPerSec * Math.PI) / 180) * motionDamp;
    this.hueAccumRad = (this.hueAccumRad + hueRateRad * dt) % (Math.PI * 2);

    const safeDropPulse = reducedMotion ? dropPulse * 0.25 : dropPulse;
    const intensity = Math.max(0, Math.min(1.25, masterEnvelope * recipe.shaderIntensity));

    return {
      timeSec: wrappedTime,
      normalizedTime: wrappedTime / durationSec,
      intensity,
      bass,
      mid,
      high,
      energy,
      onset,
      dropPulse: safeDropPulse,
      isDropFrame: !reducedMotion && isDropFrame,
      dropIndex,
      hueShift: this.hueAccumRad,
      swirl: recipe.prismSwirl * masterEnvelope * motionDamp,
      chromaticSplit: recipe.chromaticSplit * masterEnvelope * motionDamp,
      actIndex,
      actId: recipe.id,
      actProgress,
      recipe,
      reducedMotion,
    };
  }
}
