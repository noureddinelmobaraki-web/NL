/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Recalibrated 3D Head Impostor Centerpiece for Hallucination Mode v5.1 (Cloudflare R2).
 * Strictly uses the 12 neutral 360-degree atlases (zero expressions), caches loaded
 * HTMLImageElements for zero-network reuse by NLHeadChainOverlay, drives rapid
 * normal/light/rainbow switching, and executes a 10-second autonomous freestyle burst.
 */

import type { HeadImpostorRenderFrame } from '../wheel3dTypes';
import type { HallucinationFrameSignal } from './types';

export type HeadImpostorEffect = 'normal' | 'light' | 'rainbow';
export type HeadImpostorRing = 'equator' | 'high' | 'low' | 'caps';

export const HEAD_IMPOSTOR_R2_BASE_URL = 'https://pub-2e43cbf4bfcd4134bf6227aff64548d1.r2.dev';

const EFFECTS: readonly HeadImpostorEffect[] = ['normal', 'light', 'rainbow'];
const P1_RINGS: readonly HeadImpostorRing[] = ['high', 'equator'];
const P2_RINGS: readonly HeadImpostorRing[] = ['low', 'caps'];
const BURST_RINGS: readonly HeadImpostorRing[] = ['high', 'equator', 'low'];
const BURST_RING_PITCH: readonly number[] = [30, 0, -28];
const EFFECT_ID: Readonly<Record<HeadImpostorEffect, number>> = { normal: 0, light: 1, rainbow: 2 };

const CROSSFADE_SEC = 0.065;
const ENTRANCE_SEC = 1.35;
const SOLID_HIDE_SEC = 0.55;
const EXIT_SEC = 0.45;
const BURST_INTERVAL_SEC = 10.0;
const BURST_DURATION_SEC = 2.8;
const BURST_RELOCK_SEC = 0.35;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const atlasKey = (e: HeadImpostorEffect, r: HeadImpostorRing): string => `${e}:${r}`;
const atlasUrl = (e: HeadImpostorEffect, r: HeadImpostorRing): string =>
  `${HEAD_IMPOSTOR_R2_BASE_URL}/head_${e}_${r}.webp`;

function cellRect(cell: number): readonly [number, number, number, number] {
  const c = ((cell % 4) + 4) % 4;
  const r = cell >= 4 ? 1 : 0;
  return [c * 0.25 + 0.5 / 1280, r * 0.5 + 0.5 / 640, 0.25 - 1.0 / 1280, 0.5 - 1.0 / 640];
}

function lerpAngleDeg(fromDeg: number, toDeg: number, t: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return (((fromDeg + diff * t) % 360) + 360) % 360;
}

interface AtlasSlotState {
  effect: HeadImpostorEffect;
  ring: HeadImpostorRing;
  cell: number;
}

export class HeadImpostorManager {
  private readonly gl: WebGL2RenderingContext | null;
  private readonly stage: HTMLDivElement;
  private readonly textures = new Map<string, WebGLTexture>();
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly loading = new Set<string>();
  private readonly failedCors = new Set<string>();
  private prewarmedP1 = false;
  private startedP2 = false;
  private active = false;
  private exiting = false;
  private disposed = false;

  private riseProgress = 0;
  private headYawOffset = 0;
  private effect: HeadImpostorEffect = 'normal';
  private effectTimer = 1.0;
  private strobeFlip = false;

  private burstClockSec = 0;
  private burstRemainingSec = 0;
  private burstStepTimer = 0;
  private burstYawDeg = 0;
  private burstRingIdx = 0;
  private burstDir = 1;
  private burstRelockSec = 0;
  private relockStartYawDeg = 0;
  private relockStartPitchDeg = 0;
  private burstIntensity = 0;

  private slotA: AtlasSlotState = { effect: 'normal', ring: 'high', cell: 0 };
  private slotB: AtlasSlotState = { effect: 'normal', ring: 'high', cell: 0 };
  private blend = 1.0;

  private fallbackWrap: HTMLDivElement | null = null;
  private fallbackImg: HTMLImageElement | null = null;
  private fallbackLastUrl = '';

  constructor(stage: HTMLDivElement, gl?: WebGL2RenderingContext | null) {
    this.stage = stage;
    this.gl = gl ?? null;
  }

  getAtlasImage(effect: HeadImpostorEffect, ring: HeadImpostorRing): HTMLImageElement | null {
    return this.images.get(atlasKey(effect, ring)) ?? null;
  }

  private loadAtlas(effect: HeadImpostorEffect, ring: HeadImpostorRing): void {
    const key = atlasKey(effect, ring);
    if (this.disposed || this.textures.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.loading.delete(key);
      if (this.disposed) return;
      this.images.set(key, img);
      const gl = this.gl;
      const tex = gl?.createTexture() ?? null;
      if (!gl || !tex) {
        this.failedCors.add(key);
        return;
      }
      try {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.textures.set(key, tex);
      } catch {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.deleteTexture(tex);
        this.failedCors.add(key);
      }
    };
    img.onerror = () => {
      this.loading.delete(key);
      if (!this.disposed) this.failedCors.add(key);
    };
    img.src = atlasUrl(effect, ring);
  }

  prewarm(): void {
    if (this.disposed || this.prewarmedP1) return;
    this.prewarmedP1 = true;
    for (const effect of EFFECTS) for (const ring of P1_RINGS) this.loadAtlas(effect, ring);
  }

  start(): void {
    if (this.disposed) return;
    this.active = true;
    this.exiting = false;
    this.riseProgress = 0;
    this.headYawOffset = 0;
    this.effect = 'normal';
    this.effectTimer = 1.0;
    this.strobeFlip = false;
    this.burstClockSec = 0;
    this.burstRemainingSec = 0;
    this.burstStepTimer = 0;
    this.burstRelockSec = 0;
    this.burstIntensity = 0;
    this.slotA = { effect: 'normal', ring: 'high', cell: 0 };
    this.slotB = { effect: 'normal', ring: 'high', cell: 0 };
    this.blend = 1.0;
    this.prewarm();
    if (!this.startedP2) {
      this.startedP2 = true;
      for (const effect of EFFECTS) for (const ring of P2_RINGS) this.loadAtlas(effect, ring);
    }
  }

  beginExit(): void {
    if (this.active) this.exiting = true;
  }

  private resolveTexture(slot: AtlasSlotState): { tex: WebGLTexture | null; cell: number; url: string } {
    const exact = this.textures.get(atlasKey(slot.effect, slot.ring));
    if (exact) return { tex: exact, cell: slot.cell, url: atlasUrl(slot.effect, slot.ring) };
    const fallbackCell = slot.ring === 'caps' ? (slot.cell % 4) * 2 : slot.cell;
    const altRing: HeadImpostorRing = slot.ring === 'high' ? 'equator' : 'high';
    const sameEff = this.textures.get(atlasKey(slot.effect, altRing));
    if (sameEff) return { tex: sameEff, cell: fallbackCell, url: atlasUrl(slot.effect, altRing) };
    const normExact = this.textures.get(atlasKey('normal', slot.ring));
    if (normExact) return { tex: normExact, cell: slot.cell, url: atlasUrl('normal', slot.ring) };
    const normHigh =
      this.textures.get(atlasKey('normal', 'high')) ??
      this.textures.get(atlasKey('normal', 'equator')) ??
      null;
    return { tex: normHigh, cell: fallbackCell, url: atlasUrl(slot.effect, slot.ring) };
  }

  private updateEffect(dt: number, sig: HallucinationFrameSignal): void {
    this.effectTimer -= dt;
    if (sig.reducedMotion) {
      if (this.effectTimer <= 0) {
        this.effect = this.effect === 'normal' ? 'light' : this.effect === 'light' ? 'rainbow' : 'normal';
        this.effectTimer = 2.5;
      }
      return;
    }
    if (sig.actIndex >= 3 || sig.isDropFrame || sig.dropPulse > 0.55) {
      if (this.effectTimer <= 0 || sig.isDropFrame) {
        this.strobeFlip = !this.strobeFlip;
        this.effect = this.strobeFlip ? 'light' : 'rainbow';
        this.effectTimer = 0.175 - clamp(sig.energy, 0, 1) * 0.065;
      }
      return;
    }
    if (sig.actIndex === 0) {
      if (this.effectTimer <= 0 || (sig.bass > 0.64 && this.effectTimer < 0.32)) {
        this.effect = this.effect === 'normal' ? 'light' : this.effect === 'light' ? 'rainbow' : 'normal';
        this.effectTimer = 0.85 + Math.random() * 0.45;
      }
      return;
    }
    if (this.effectTimer <= 0 || ((sig.bass > 0.58 || sig.high > 0.62) && this.effectTimer <= 0.14)) {
      const pool: readonly HeadImpostorEffect[] =
        this.effect === 'light'
          ? ['rainbow', 'normal']
          : this.effect === 'rainbow'
            ? ['light', 'normal']
            : ['light', 'rainbow'];
      this.effect = sig.high > 0.62 ? pool[0] : pool[Math.floor(Math.random() * pool.length)];
      this.effectTimer = 0.26 + Math.random() * 0.32;
    }
  }

  private resolveTargetSlot(yawDeg: number, pitchDeg: number): AtlasSlotState {
    if (pitchDeg >= 52) return { effect: this.effect, ring: 'caps', cell: Math.round(yawDeg / 90) % 4 };
    if (pitchDeg <= -48) return { effect: this.effect, ring: 'caps', cell: 4 + (Math.round(yawDeg / 90) % 4) };
    const ring: HeadImpostorRing = pitchDeg >= 18 ? 'high' : pitchDeg > -18 ? 'equator' : 'low';
    return { effect: this.effect, ring, cell: Math.round(yawDeg / 45) % 8 };
  }

  private syncDomFallback(
    x: number, y: number, w: number, h: number, alpha: number, clipBottomPct: number, url: string, cell: number,
  ): void {
    if (this.disposed) return;
    if (!this.fallbackWrap) {
      const wrap = document.createElement('div');
      wrap.className = 'nl-hallucination-head-fallback';
      wrap.setAttribute('aria-hidden', 'true');
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      wrap.appendChild(img);
      this.stage.appendChild(wrap);
      this.fallbackWrap = wrap;
      this.fallbackImg = img;
    }
    if (alpha <= 0.01 || w < 2 || h < 2) {
      this.fallbackWrap.style.display = 'none';
      return;
    }
    if (this.fallbackImg && this.fallbackLastUrl !== url) {
      this.fallbackLastUrl = url;
      this.fallbackImg.src = url;
    }
    const col = ((cell % 4) + 4) % 4;
    const row = cell >= 4 ? 1 : 0;
    this.fallbackWrap.style.display = 'block';
    this.fallbackWrap.style.width = `${w.toFixed(1)}px`;
    this.fallbackWrap.style.height = `${h.toFixed(1)}px`;
    this.fallbackWrap.style.opacity = alpha.toFixed(3);
    this.fallbackWrap.style.transform = `translate3d(${(x - w * 0.5).toFixed(1)}px, ${(y - h * 0.5).toFixed(1)}px, 0)`;
    this.fallbackWrap.style.clipPath =
      clipBottomPct > 0.5 ? `inset(0 0 ${clamp(clipBottomPct, 0, 100).toFixed(1)}% 0)` : 'none';
    if (this.fallbackImg) this.fallbackImg.style.transform = `translate3d(${-col * 25}%, ${-row * 50}%, 0)`;
  }

  private hideDomFallback(): void {
    if (this.fallbackWrap) this.fallbackWrap.style.display = 'none';
  }

  step(
    dt: number, signal: HallucinationFrameSignal, camYaw: number, camPitch: number, hasSolidCenter: boolean,
  ): HeadImpostorRenderFrame | null {
    if (this.disposed || !this.active) {
      this.hideDomFallback();
      return null;
    }
    const safeDt = clamp(dt, 0.001, 0.05);
    const goal = this.exiting || hasSolidCenter ? 0.0 : 1.0;
    if (goal > this.riseProgress) this.riseProgress = Math.min(1.0, this.riseProgress + safeDt / ENTRANCE_SEC);
    else if (goal < this.riseProgress) {
      this.riseProgress = Math.max(0.0, this.riseProgress - safeDt / (this.exiting ? EXIT_SEC : SOLID_HIDE_SEC));
    }
    const rise = 1.0 - Math.pow(1.0 - this.riseProgress, 3.2);
    if (rise <= 0.002) {
      this.hideDomFallback();
      return null;
    }

    const yawSpeed = signal.reducedMotion ? 0.08 : 0.44 + signal.dropPulse * 0.65 + signal.bass * 0.16;
    this.headYawOffset = (this.headYawOffset + yawSpeed * safeDt) % (Math.PI * 2);
    const relYawDeg = ((((camYaw - this.headYawOffset) * 180) / Math.PI) % 360 + 360) % 360;
    const pitchDeg = clamp((camPitch * 180) / Math.PI, -90, 90);

    if (signal.reducedMotion || this.exiting || hasSolidCenter) {
      this.burstRemainingSec = 0;
      this.burstRelockSec = 0;
    } else if (this.burstRemainingSec <= 0 && this.burstRelockSec <= 0 && rise > 0.85) {
      this.burstClockSec += safeDt;
      if (this.burstClockSec >= BURST_INTERVAL_SEC) {
        this.burstClockSec = 0;
        this.burstRemainingSec = BURST_DURATION_SEC;
        this.burstStepTimer = 0;
        this.burstYawDeg = relYawDeg;
        this.burstRingIdx = 0;
        this.burstDir = Math.random() < 0.5 ? 1 : -1;
      }
    }

    let target: AtlasSlotState;
    let scaleMult = 1.0;
    if (this.burstRemainingSec > 0) {
      this.burstRemainingSec = Math.max(0, this.burstRemainingSec - safeDt);
      this.burstStepTimer -= safeDt;
      if (this.burstStepTimer <= 0) {
        this.burstStepTimer = 0.11 + Math.random() * 0.05;
        this.burstYawDeg = (((this.burstYawDeg + this.burstDir * 45) % 360) + 360) % 360;
        this.burstRingIdx = (this.burstRingIdx + 1) % BURST_RINGS.length;
        const nextIdx = (EFFECT_ID[this.effect] + 1 + (Math.random() < 0.35 ? 1 : 0)) % EFFECTS.length;
        this.effect = EFFECTS[nextIdx];
      }
      const elapsed = BURST_DURATION_SEC - this.burstRemainingSec;
      scaleMult = 1.03 + 0.13 * Math.sin(elapsed * 14.5);
      this.burstIntensity = Math.min(1.0, this.burstIntensity + safeDt * 6.5);
      target = {
        effect: this.effect,
        ring: BURST_RINGS[this.burstRingIdx],
        cell: Math.round(this.burstYawDeg / 45) % 8,
      };
      if (this.burstRemainingSec <= 0) {
        this.burstRelockSec = BURST_RELOCK_SEC;
        this.relockStartYawDeg = this.burstYawDeg;
        this.relockStartPitchDeg = BURST_RING_PITCH[this.burstRingIdx];
      }
    } else if (this.burstRelockSec > 0) {
      this.burstRelockSec = Math.max(0, this.burstRelockSec - safeDt);
      const p = 1.0 - this.burstRelockSec / BURST_RELOCK_SEC;
      const ease = p * p * (3.0 - 2.0 * p);
      this.updateEffect(safeDt, signal);
      const blendedYaw = lerpAngleDeg(this.relockStartYawDeg, relYawDeg, ease);
      const blendedPitch = this.relockStartPitchDeg + (pitchDeg - this.relockStartPitchDeg) * ease;
      scaleMult = 1.0 + (1.0 - ease) * 0.04;
      this.burstIntensity = Math.max(0.0, 1.0 - ease);
      target = this.resolveTargetSlot(blendedYaw, blendedPitch);
    } else {
      this.updateEffect(safeDt, signal);
      this.burstIntensity = Math.max(0.0, this.burstIntensity - safeDt * 4.5);
      target = this.resolveTargetSlot(relYawDeg, pitchDeg);
    }

    if (target.effect !== this.slotB.effect || target.ring !== this.slotB.ring || target.cell !== this.slotB.cell) {
      this.slotA = { ...this.slotB };
      this.slotB = target;
      this.blend = 0.0;
    }
    if (this.blend < 1.0 && (this.blend = Math.min(1.0, this.blend + safeDt / CROSSFADE_SEC)) >= 1.0) {
      this.slotA = { ...this.slotB };
    }

    const resA = this.resolveTexture(this.slotA);
    const resB = this.resolveTexture(this.slotB);
    const useFallback = !resB.tex && this.failedCors.size > 0;
    if (!useFallback) this.hideDomFallback();

    return {
      texA: resA.tex ?? resB.tex,
      texB: resB.tex ?? resA.tex,
      rectA: cellRect(resA.tex ? resA.cell : resB.cell),
      rectB: cellRect(resB.tex ? resB.cell : resA.cell),
      blend: this.blend,
      rise,
      effectModeA: EFFECT_ID[this.slotA.effect],
      effectModeB: EFFECT_ID[this.slotB.effect],
      burst: this.burstIntensity,
      scaleMult,
      syncDomFallback: useFallback
        ? (x, y, w, h, alpha, clipBottomPct) =>
            this.syncDomFallback(x, y, w, h, alpha, clipBottomPct, resB.url, resB.cell)
        : undefined,
    };
  }

  reset(): void {
    this.active = this.exiting = false;
    this.riseProgress = 0;
    this.burstClockSec = 0;
    this.burstRemainingSec = 0;
    this.burstRelockSec = 0;
    this.burstIntensity = 0;
    this.hideDomFallback();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.reset();
    if (this.gl) for (const tex of this.textures.values()) this.gl.deleteTexture(tex);
    this.textures.clear();
    this.images.clear();
    this.loading.clear();
    this.failedCors.clear();
    if (this.fallbackWrap) {
      this.fallbackWrap.remove();
      this.fallbackWrap = null;
      this.fallbackImg = null;
      this.fallbackLastUrl = '';
    }
  }
}
