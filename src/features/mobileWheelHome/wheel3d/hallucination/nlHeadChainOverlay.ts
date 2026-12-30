/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Randomized Once-Per-Minute "NL" Traveling 24-Head Chain Overlay (Hallucination v5.1).
 * Reuses already-loaded Cloudflare R2 HTMLImageElements from HeadImpostorManager (0 extra
 * network bytes) on a dedicated 2D <canvas> mounted inside .nl-hallucination-stage.
 * Stays display: none (0.0 ms per-frame cost) whenever inactive, exiting, or under reducedMotion.
 */

import type { HeadImpostorEffect, HeadImpostorRing } from './headImpostor';
import type { HallucinationFrameSignal } from './types';

export type AtlasImageLookup = (
  effect: HeadImpostorEffect,
  ring: HeadImpostorRing,
) => HTMLImageElement | null;

interface ChainNodeCoord {
  readonly nx: number;
  readonly ny: number;
}

const EFFECTS: readonly HeadImpostorEffect[] = ['normal', 'light', 'rainbow'];
const CELL_PX = 320;

const FIRST_TRIGGER_MIN_SEC = 38.0;
const FIRST_TRIGGER_RANGE_SEC = 14.0; // 38..52s
const REPEAT_TRIGGER_MIN_SEC = 52.0;
const REPEAT_TRIGGER_RANGE_SEC = 20.0; // 52..72s

const EVENT_DURATION_SEC = 8.5;
const BUILD_STAGGER_SEC = 0.072;
const BUILD_POP_SEC = 0.20;
const DISSOLVE_START_SEC = 7.0;
const DISSOLVE_STAGGER_SEC = 0.045;
const DISSOLVE_FADE_SEC = 0.42;

// Exact 24-node normalized "N" (0..14) + "L" (15..23) path in x:[-0.34,+0.34], y:[-0.22,+0.22]
const NL_CHAIN_NODES: readonly ChainNodeCoord[] = [
  // "N" Left stem: bottom-to-top (0..4)
  { nx: -0.34, ny: 0.22 },
  { nx: -0.34, ny: 0.11 },
  { nx: -0.34, ny: 0.0 },
  { nx: -0.34, ny: -0.11 },
  { nx: -0.34, ny: -0.22 },
  // "N" Center diagonal: top-left to bottom-right (5..9)
  { nx: -0.29, ny: -0.14 },
  { nx: -0.24, ny: -0.07 },
  { nx: -0.19, ny: 0.0 },
  { nx: -0.14, ny: 0.07 },
  { nx: -0.09, ny: 0.14 },
  // "N" Right stem: bottom-to-top (10..14)
  { nx: -0.04, ny: 0.22 },
  { nx: -0.04, ny: 0.11 },
  { nx: -0.04, ny: 0.0 },
  { nx: -0.04, ny: -0.11 },
  { nx: -0.04, ny: -0.22 },
  // "L" Left stem: top-to-bottom (15..20)
  { nx: 0.10, ny: -0.22 },
  { nx: 0.10, ny: -0.132 },
  { nx: 0.10, ny: -0.044 },
  { nx: 0.10, ny: 0.044 },
  { nx: 0.10, ny: 0.132 },
  { nx: 0.10, ny: 0.22 },
  // "L" Bottom foot: left-to-right (21..23)
  { nx: 0.18, ny: 0.22 },
  { nx: 0.26, ny: 0.22 },
  { nx: 0.34, ny: 0.22 },
];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function elasticPopScale(u: number): number {
  const t = clamp(u, 0, 1);
  if (t < 0.65) {
    const p = t / 0.65;
    return 1.12 * (1.0 - Math.pow(1.0 - p, 2.4));
  }
  const p = (t - 0.65) / 0.35;
  return 1.12 - 0.12 * (p * p * (3.0 - 2.0 * p));
}

export class NLHeadChainOverlay {
  private readonly hostStage: HTMLDivElement;
  private readonly getAtlasImage: AtlasImageLookup;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private lastW = 0;
  private lastH = 0;
  private lastDpr = 1;

  private active = false;
  private exiting = false;
  private disposed = false;
  private isVisible = false;

  private cooldownSec = FIRST_TRIGGER_MIN_SEC;
  private eventAgeSec = -1;
  private wavePhase = 0;

  constructor(stage: HTMLDivElement, getAtlasImage: AtlasImageLookup) {
    this.hostStage = stage;
    this.getAtlasImage = getAtlasImage;
  }

  private resolveMountParent(): HTMLElement {
    return this.hostStage.querySelector<HTMLElement>('.nl-hallucination-stage') ?? this.hostStage;
  }

  private ensureCanvas(): CanvasRenderingContext2D | null {
    if (this.disposed) return null;
    const desiredParent = this.resolveMountParent();
    if (!this.canvas) {
      const c = document.createElement('canvas');
      c.className = 'nl-head-chain-canvas';
      c.setAttribute('aria-hidden', 'true');
      c.style.display = 'none';
      desiredParent.appendChild(c);
      this.canvas = c;
      this.ctx = c.getContext('2d', { alpha: true });
    } else if (this.canvas.parentElement !== desiredParent) {
      desiredParent.appendChild(this.canvas);
    }
    return this.ctx;
  }

  private hideAndClear(): void {
    if (!this.canvas) return;
    if (this.ctx && this.lastW > 0 && this.lastH > 0) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    if (this.isVisible || this.canvas.style.display !== 'none') {
      this.canvas.style.display = 'none';
      this.isVisible = false;
    }
  }

  private resolveImage(effect: HeadImpostorEffect, ring: HeadImpostorRing): HTMLImageElement | null {
    const altRing: HeadImpostorRing = ring === 'equator' ? 'high' : 'equator';
    return (
      this.getAtlasImage(effect, ring) ??
      this.getAtlasImage(effect, altRing) ??
      this.getAtlasImage('normal', ring) ??
      this.getAtlasImage('normal', altRing)
    );
  }

  start(): void {
    if (this.disposed) return;
    this.active = true;
    this.exiting = false;
    this.eventAgeSec = -1;
    this.wavePhase = 0;
    this.cooldownSec = FIRST_TRIGGER_MIN_SEC + Math.random() * FIRST_TRIGGER_RANGE_SEC;
    this.hideAndClear();
  }

  beginExit(): void {
    this.exiting = true;
    this.eventAgeSec = -1;
    this.hideAndClear();
  }

  step(dt: number, signal: HallucinationFrameSignal): void {
    if (this.disposed || !this.active || this.exiting || signal.reducedMotion) {
      if (this.isVisible) this.hideAndClear();
      return;
    }

    const safeDt = clamp(dt, 0.001, 0.05);

    if (this.eventAgeSec < 0) {
      this.cooldownSec -= safeDt;
      if (this.cooldownSec > 0) {
        if (this.isVisible) this.hideAndClear();
        return;
      }
      // Verify at least one atlas image is ready before firing the spectacle
      if (!this.resolveImage('normal', 'equator')) {
        this.cooldownSec = 1.5;
        return;
      }
      this.eventAgeSec = 0;
      this.wavePhase = 0;
    }

    this.eventAgeSec += safeDt;
    if (this.eventAgeSec >= EVENT_DURATION_SEC) {
      this.eventAgeSec = -1;
      this.cooldownSec = REPEAT_TRIGGER_MIN_SEC + Math.random() * REPEAT_TRIGGER_RANGE_SEC;
      this.hideAndClear();
      return;
    }

    const ctx = this.ensureCanvas();
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    const vw = this.hostStage.clientWidth || window.innerWidth || 1280;
    const vh = this.hostStage.clientHeight || window.innerHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (vw !== this.lastW || vh !== this.lastH || dpr !== this.lastDpr) {
      this.lastW = vw;
      this.lastH = vh;
      this.lastDpr = dpr;
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
    }

    if (!this.isVisible) {
      canvas.style.display = 'block';
      this.isVisible = true;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    this.wavePhase += safeDt * (7.5 + signal.energy * 5.0 + signal.dropPulse * 6.0);

    const spanX = Math.min(vw, vh * 1.35);
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const baseSize = clamp(Math.min(vw, vh) * 0.105, 50, 92);
    const masterAlpha = clamp(signal.intensity, 0, 1);

    for (let k = 0; k < NL_CHAIN_NODES.length; k += 1) {
      const startAt = k * BUILD_STAGGER_SEC;
      if (this.eventAgeSec < startAt) continue;

      const popProgress = clamp((this.eventAgeSec - startAt) / BUILD_POP_SEC, 0, 1);
      const dissolveStart = DISSOLVE_START_SEC + k * DISSOLVE_STAGGER_SEC;
      const dissolveProgress =
        this.eventAgeSec > dissolveStart
          ? clamp((this.eventAgeSec - dissolveStart) / DISSOLVE_FADE_SEC, 0, 1)
          : 0;
      if (dissolveProgress >= 1) continue;

      const fadeIn = popProgress;
      const fadeOut = 1.0 - dissolveProgress * dissolveProgress;
      const nodeAlpha = fadeIn * fadeOut * masterAlpha * 0.96;
      if (nodeAlpha <= 0.01) continue;

      const s = Math.floor(this.wavePhase - k * 0.55);
      const yawSector = ((s % 8) + 8) % 8;
      const effIdx = ((Math.floor(s / 2) % 3) + 3) % 3;
      const effect = EFFECTS[effIdx];
      const ring: HeadImpostorRing = ((Math.floor(s / 4) % 2) + 2) % 2 === 0 ? 'equator' : 'high';
      const img = this.resolveImage(effect, ring);
      if (!img) continue;

      const node = NL_CHAIN_NODES[k];
      const waveVal = Math.sin(this.wavePhase * 1.4 - k * 0.55);
      const scaleRipple = 1.0 + 0.14 * waveVal + signal.bass * 0.08;
      const buildScale = elasticPopScale(popProgress);
      const exitScale = 1.0 - dissolveProgress * 0.35;
      const drawSize = baseSize * buildScale * scaleRipple * exitScale;

      const x = cx + node.nx * spanX;
      const y = cy + node.ny * vh + Math.cos(this.wavePhase * 1.1 - k * 0.55) * 4.5;
      const col = yawSector % 4;
      const row = yawSector >= 4 ? 1 : 0;

      ctx.globalAlpha = nodeAlpha;
      ctx.drawImage(
        img,
        col * CELL_PX,
        row * CELL_PX,
        CELL_PX,
        CELL_PX,
        x - drawSize * 0.5,
        y - drawSize * 0.5,
        drawSize,
        drawSize,
      );
    }
    ctx.globalAlpha = 1.0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    this.exiting = false;
    this.eventAgeSec = -1;
    this.hideAndClear();
    if (this.canvas) {
      this.canvas.remove();
      this.canvas = null;
      this.ctx = null;
    }
  }
}
