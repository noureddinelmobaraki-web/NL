/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Two-layer GPU-composited DOM stage overlay for NL Hallucination Mode v3.0:
 * - Back stage (.nl-hallucination-back-stage, z-index 1, BEHIND <canvas>):
 *   windowed mounting (<= 5 DOM sections) cycling all 33 feathered RetroWorld
 *   sections + far-depth orbiting GIFs (depth < 0.45)
 * - Front stage (.nl-hallucination-stage, z-index 4, ABOVE <canvas>):
 *   foreground orbiting GIFs (ramping 16->28->40->52->64 across 4 tilted 3D
 *   rings with depth-sorted re-parenting), drop shockwaves, and Exit HUD
 */

import { resolveWheel3DAssetUrl } from '../wheel3dPalette';
import { ALL_RISING_SECTION_IDS } from './actRegistry';
import { computeSectionWindow, RetroAssetCache } from './assetCache';
import type {
  HallucinationFrameSignal,
  HallucinationMediaKind,
  RetroAtlasData,
  RetroOrbitSpriteItem,
  RetroRisingSection,
} from './types';

let cachedAtlasPromise: Promise<RetroAtlasData> | null = null;

export function loadRetroAtlasOnce(): Promise<RetroAtlasData> {
  if (!cachedAtlasPromise) {
    const url = resolveWheel3DAssetUrl('/data/retroHallucinationAtlas.json');
    cachedAtlasPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Retro atlas HTTP ${res.status}`);
        return res.json() as Promise<RetroAtlasData>;
      })
      .catch((err) => {
        cachedAtlasPromise = null;
        throw err;
      });
  }
  return cachedAtlasPromise;
}

interface MediaDescriptor {
  readonly url: string;
  readonly w: number;
  readonly h: number;
  readonly kind?: HallucinationMediaKind;
}

export function createMediaElement(item: MediaDescriptor, className: string): HTMLElement {
  const kind: HallucinationMediaKind = item.kind ?? 'gif';
  if (kind === 'video') {
    const v = document.createElement('video');
    v.className = className;
    v.src = item.url;
    v.muted = v.loop = v.autoplay = v.playsInline = true;
    v.preload = 'auto';
    v.width = item.w;
    v.height = item.h;
    v.setAttribute('aria-hidden', 'true');
    return v;
  }
  const img = document.createElement('img');
  img.className = className;
  img.src = item.url;
  img.width = item.w;
  img.height = item.h;
  img.alt = '';
  img.decoding = 'async';
  img.loading = 'eager';
  img.draggable = false;
  img.referrerPolicy = 'no-referrer';
  img.setAttribute('aria-hidden', 'true');
  return img;
}

interface MountedOrbitSprite {
  readonly el: HTMLElement;
  readonly ring: number;
  readonly baseAngle: number;
  readonly radiusMult: number;
  readonly tiltOffset: number;
  readonly tiltPlane: number;
  readonly speedMult: number;
  readonly sizeScale: number;
  readonly bobFreq: number;
  opacity: number;
  isBehindWheel: boolean;
}

interface MountedRisingSection {
  readonly id: string;
  readonly height: number;
  readonly el: HTMLDivElement;
  readonly phaseOffset: number;
  opacity: number;
  scrollY: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const makeDiv = (cls: string): HTMLDivElement => {
  const el = document.createElement('div');
  el.className = cls;
  return el;
};
const hash01 = (seed: number): number => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function createHudButton(
  className: string,
  ariaLabel: string,
  labelText: string,
  strokeWidth: string,
  pathDs: readonly string[],
  onClick: (btn: HTMLButtonElement) => void,
  hiddenInitially = false,
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.setAttribute('aria-label', ariaLabel);
  if (hiddenInitially) btn.style.display = 'none';

  const svg = document.createElementNS(SVG_NS, 'svg');
  const attrs: readonly [string, string][] = [
    ['viewBox', '0 0 16 16'], ['width', '14'], ['height', '14'], ['aria-hidden', 'true'],
    ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', strokeWidth],
    ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'],
  ];
  for (const [k, v] of attrs) svg.setAttribute(k, v);
  for (const d of pathDs) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  const label = document.createElement('span');
  label.textContent = labelText;
  btn.append(svg, label);
  btn.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(btn); });
  return btn;
}

export function collectSectionAssetUrls(sec: RetroRisingSection): string[] {
  const urls: string[] = [];
  if (sec.bgUrl) urls.push(sec.bgUrl);
  for (const item of sec.items) if (item.url) urls.push(item.url);
  return urls;
}

export class RetroStageOverlay {
  private readonly hostStage: HTMLDivElement;
  private readonly onRequestExit: () => void;
  private readonly onUnlockAudio: () => void;
  private readonly assetCache: RetroAssetCache;

  private atlas: RetroAtlasData | null = null;
  private sectionById = new Map<string, RetroRisingSection>();
  private allSectionIds: readonly string[] = ALL_RISING_SECTION_IDS;

  private backRootEl: HTMLDivElement | null = null;
  private risingLayerEl: HTMLDivElement | null = null;
  private backOrbitLayerEl: HTMLDivElement | null = null;
  private rootEl: HTMLDivElement | null = null;
  private frontOrbitLayerEl: HTMLDivElement | null = null;
  private shockwaveOuterEl: HTMLDivElement | null = null;
  private shockwaveInnerEl: HTMLDivElement | null = null;
  private audioUnlockBtnEl: HTMLButtonElement | null = null;

  private mountedSections = new Map<string, MountedRisingSection>();
  private orbitSprites: MountedOrbitSprite[] = [];
  private mountedSpriteCount = 0;

  private orbitPhase = 0;
  private cycleClockSec = 0;
  private dropAccentShift = 0;
  private dropSwirlBurst = 0;
  private shockwaveAge = 99;
  private shockwaveStrength = 1;
  private disposed = false;

  constructor(
    stage: HTMLDivElement,
    onRequestExit: () => void,
    onUnlockAudio?: () => void,
    assetCache?: RetroAssetCache,
  ) {
    this.hostStage = stage;
    this.onRequestExit = onRequestExit;
    this.onUnlockAudio = onUnlockAudio ?? (() => {});
    this.assetCache = assetCache ?? new RetroAssetCache({ maxConcurrent: 6, maxWarmImages: 140 });
  }

  setAtlas(atlas: RetroAtlasData): void {
    this.atlas = atlas;
    this.sectionById.clear();
    const ids: string[] = [];
    for (const sec of atlas.risingSections) {
      this.sectionById.set(sec.id, sec);
      ids.push(sec.id);
    }
    this.allSectionIds = ids.length > 0 ? ids : ALL_RISING_SECTION_IDS;
  }

  mount(atlas?: RetroAtlasData): void {
    if (this.disposed || this.rootEl) return;
    if (atlas) this.setAtlas(atlas);
    if (!this.atlas) return;

    const backRoot = makeDiv('nl-hallucination-back-stage');
    const risingLayer = makeDiv('nl-hallucination-rising-layer');
    const backOrbitLayer = makeDiv('nl-hallucination-back-orbit-layer');
    backRoot.append(risingLayer, backOrbitLayer);

    const root = makeDiv('nl-hallucination-stage');
    root.setAttribute('data-hallucination-act', '0');
    const frontOrbitLayer = makeDiv('nl-hallucination-orbit-layer');
    const shockOuter = makeDiv('nl-hallucination-shockwave nl-hallucination-shockwave--outer');
    const shockInner = makeDiv('nl-hallucination-shockwave nl-hallucination-shockwave--inner');

    const exitBtn = createHudButton(
      'nl-hallucination-exit-btn', 'Exit Hallucination Mode', 'Exit', '1.8',
      ['M3.5 3.5 L12.5 12.5', 'M12.5 3.5 L3.5 12.5'],
      () => this.onRequestExit(),
    );
    const audioUnlockBtn = createHudButton(
      'nl-hallucination-audio-btn', 'Tap for Sound', 'Tap for Sound', '1.6',
      ['M2.5 6.2 H5.2 L8.8 3.2 V12.8 L5.2 9.8 H2.5 Z', 'M11.2 5.4 C12.4 6.6 12.4 9.4 11.2 10.6'],
      (btn) => { btn.style.display = 'none'; this.onUnlockAudio(); },
      true,
    );

    root.append(shockOuter, shockInner, frontOrbitLayer, audioUnlockBtn, exitBtn);
    this.hostStage.prepend(backRoot);
    this.hostStage.appendChild(root);

    this.backRootEl = backRoot;
    this.risingLayerEl = risingLayer;
    this.backOrbitLayerEl = backOrbitLayer;
    this.rootEl = root;
    this.frontOrbitLayerEl = frontOrbitLayer;
    this.shockwaveOuterEl = shockOuter;
    this.shockwaveInnerEl = shockInner;
    this.audioUnlockBtnEl = audioUnlockBtn;
    this.ensureSpritesMounted(16);
  }

  private ensureSpritesMounted(targetCount: number): void {
    const activeAtlas = this.atlas;
    if (!activeAtlas || !this.frontOrbitLayerEl) return;
    const total = activeAtlas.orbitSprites.length;
    const clamped = Math.min(total, Math.max(0, targetCount));
    while (this.mountedSpriteCount < clamped) {
      const idx = this.mountedSpriteCount;
      this.orbitSprites.push(this.buildOrbitSprite(activeAtlas.orbitSprites[idx], idx, total, this.frontOrbitLayerEl));
      this.mountedSpriteCount += 1;
    }
    if (clamped < total) {
      const urls: string[] = [];
      for (let i = clamped; i < Math.min(total, clamped + 12); i += 1) urls.push(activeAtlas.orbitSprites[i].url);
      this.assetCache.enqueue(urls, 'low');
    }
  }

  private buildRisingSection(sec: RetroRisingSection, seedIdx: number, parent: HTMLDivElement): MountedRisingSection {
    const el = makeDiv('nl-hallucination-rising');
    el.setAttribute('data-section-id', sec.id);
    let maxBottom = sec.height;
    for (const item of sec.items) {
      const topNum = Number.parseFloat(item.top);
      if (Number.isFinite(topNum)) maxBottom = Math.max(maxBottom, topNum + Math.round(item.h * 0.78) + 28);
    }
    const renderHeight = Math.max(360, Math.min(720, Math.round(maxBottom)));
    el.style.height = `${renderHeight}px`;
    el.style.backgroundColor = 'transparent';
    if (sec.bgUrl) el.style.backgroundImage = `url("${sec.bgUrl}")`;
    el.style.opacity = '0';

    for (const item of sec.items) {
      const node = createMediaElement(item, 'nl-hallucination-rising-item');
      node.style.top = item.top;
      node.style.left = item.left;
      node.style.width = `${Math.round(item.w * 0.78)}px`;
      node.style.height = `${Math.round(item.h * 0.78)}px`;
      el.appendChild(node);
    }
    parent.appendChild(el);
    return {
      id: sec.id,
      height: renderHeight,
      el,
      phaseOffset: hash01(seedIdx + 17) * Math.PI * 2,
      opacity: 0,
      scrollY: (seedIdx * 137) % Math.max(240, renderHeight),
    };
  }

  private buildOrbitSprite(sp: RetroOrbitSpriteItem, idx: number, total: number, parent: HTMLDivElement): MountedOrbitSprite {
    const el = createMediaElement(sp, 'nl-hallucination-sprite');
    el.setAttribute('data-sprite-id', sp.id);
    const ring = idx % 4;
    const targetMax = [108, 92, 78, 66][ring];
    const scale = Math.min(1, targetMax / Math.max(sp.w, sp.h, 1));
    el.style.width = `${Math.round(sp.w * scale)}px`;
    el.style.height = `${Math.round(sp.h * scale)}px`;
    el.style.opacity = '0';
    parent.appendChild(el);

    return {
      el,
      ring,
      baseAngle: (idx / Math.max(1, total)) * Math.PI * 2 + hash01(idx * 5.7) * 0.45,
      radiusMult: [0.78, 0.96, 1.14, 1.30][ring] + (hash01(idx * 3.1 + 1) - 0.5) * 0.14,
      tiltOffset: hash01(idx * 7.3 + 2) * Math.PI * 2,
      tiltPlane: (ring - 1.5) * 0.34 + (hash01(idx * 2.9) - 0.5) * 0.18,
      speedMult: [1.12, -0.92, 0.74, -0.62][ring] * (0.9 + hash01(idx * 4.3) * 0.22),
      sizeScale: [1.04, 0.94, 0.84, 0.74][ring],
      bobFreq: 1.4 + hash01(idx * 9.1) * 1.4,
      opacity: 0,
      isBehindWheel: false,
    };
  }

  private resolveActiveSectionTriple(signal: HallucinationFrameSignal): string[] {
    const pool = signal.recipe.risingSectionIds.length > 0 ? signal.recipe.risingSectionIds : this.allSectionIds;
    const step = Math.floor(this.cycleClockSec / Math.max(2.4, signal.recipe.risingCycleSec || 6.0)) + this.dropAccentShift;
    const out: string[] = [];
    for (let k = 0; k < Math.min(3, pool.length); k += 1) {
      const id = pool[(step + k) % pool.length];
      if (!out.includes(id)) out.push(id);
    }
    return out;
  }

  update(signal: HallucinationFrameSignal, masterOpacity: number, dt: number, audioBlocked = false): void {
    if (this.disposed || !this.rootEl || !this.backRootEl || !this.risingLayerEl) return;
    const vw = this.hostStage.clientWidth || window.innerWidth || 1280;
    const vh = this.hostStage.clientHeight || window.innerHeight || 720;
    const isCompact = vw < 768;
    const motionDamp = signal.reducedMotion ? 0.18 : 1.0;

    const opStr = masterOpacity.toFixed(3);
    this.backRootEl.style.opacity = opStr;
    this.rootEl.style.opacity = opStr;
    this.rootEl.setAttribute('data-hallucination-act', String(signal.actIndex));
    if (this.audioUnlockBtnEl) {
      const disp = audioBlocked && masterOpacity > 0.1 ? 'inline-flex' : 'none';
      if (this.audioUnlockBtnEl.style.display !== disp) this.audioUnlockBtnEl.style.display = disp;
    }

    const hueDeg = ((signal.hueShift * 180) / Math.PI) % 360;
    const sat = (1.14 + signal.energy * 0.48 * masterOpacity).toFixed(2);
    this.risingLayerEl.style.filter = signal.reducedMotion
      ? 'saturate(1.15)'
      : `hue-rotate(${hueDeg.toFixed(1)}deg) saturate(${sat}) blur(0.8px) brightness(1.16) contrast(1.10)`;

    // 1. Rapidly cycle all 33 RetroWorld sections (windowed DOM mounting <= 5)
    this.cycleClockSec += dt;
    if (signal.isDropFrame && !signal.reducedMotion) {
      this.dropAccentShift += 1;
      this.dropSwirlBurst = 1.0;
    } else if (this.dropSwirlBurst > 0) {
      this.dropSwirlBurst = Math.max(0, this.dropSwirlBurst - dt * 1.45);
    }

    const activeIds = this.resolveActiveSectionTriple(signal);
    const windowIds = computeSectionWindow(this.allSectionIds, activeIds, 2);
    const windowSet = new Set(windowIds);
    for (let wi = 0; wi < windowIds.length; wi += 1) {
      const id = windowIds[wi];
      const secData = this.sectionById.get(id);
      if (!secData) continue;
      if (!this.mountedSections.has(id) && (wi < 3 || this.mountedSections.size < 5)) {
        this.mountedSections.set(id, this.buildRisingSection(secData, this.allSectionIds.indexOf(id), this.risingLayerEl));
      }
      if (wi >= 2) this.assetCache.enqueue(collectSectionAssetUrls(secData), 'high');
    }
    for (const [id, mounted] of this.mountedSections) {
      if (!windowSet.has(id) && (mounted.opacity < 0.015 || this.mountedSections.size > 5)) {
        mounted.el.remove();
        this.mountedSections.delete(id);
      }
    }

    const scrollStep = signal.recipe.risingScrollSpeed * (1 + signal.mid * 0.45) * dt * motionDamp;
    for (const sec of this.mountedSections.values()) {
      const rank = activeIds.indexOf(sec.id);
      const targetOp = rank === 0 ? 0.90 : rank === 1 ? 0.68 : rank === 2 ? 0.44 : 0;
      sec.opacity += (targetOp * masterOpacity - sec.opacity) * Math.min(1, dt * 2.1);
      if (sec.opacity < 0.008) {
        if (sec.el.style.display !== 'none') sec.el.style.display = 'none';
        continue;
      }
      if (sec.el.style.display !== 'block') sec.el.style.display = 'block';
      sec.scrollY = (sec.scrollY + scrollStep * (1 + Math.max(0, rank) * 0.16)) % (vh + sec.height);
      const driftX = signal.reducedMotion ? 0 : Math.sin(signal.timeSec * 0.45 + sec.phaseOffset) * (18 + signal.mid * 24);
      const skewDeg = signal.reducedMotion ? 0 : Math.sin(signal.timeSec * 0.62 + sec.phaseOffset) * (1.8 + signal.bass * 2.6);
      const scale = 1.04 + signal.bass * 0.055 * motionDamp;
      sec.el.style.opacity = sec.opacity.toFixed(3);
      sec.el.style.transform = `translate3d(${driftX.toFixed(1)}px, ${(vh - sec.scrollY).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) skewX(${skewDeg.toFixed(2)}deg)`;
    }

    // 2. Musical drop prism shockwaves
    if (signal.isDropFrame && !signal.reducedMotion) {
      this.shockwaveAge = 0;
      this.shockwaveStrength = signal.recipe.dropShockwaveMultiplier;
    } else if (this.shockwaveAge < 2.2) {
      this.shockwaveAge += dt;
    }
    if (this.shockwaveOuterEl && this.shockwaveInnerEl) {
      if (signal.reducedMotion || this.shockwaveAge >= 1.65) {
        this.shockwaveOuterEl.style.opacity = this.shockwaveInnerEl.style.opacity = '0';
      } else {
        const p = this.shockwaveAge / 1.65;
        const ease = 1 - Math.pow(1 - p, 2.6);
        const alpha = (1 - p) * (1 - p) * 0.62 * masterOpacity * Math.min(1.25, this.shockwaveStrength);
        this.shockwaveOuterEl.style.opacity = alpha.toFixed(3);
        this.shockwaveOuterEl.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.28 + ease * 2.65).toFixed(3)})`;
        this.shockwaveInnerEl.style.opacity = (alpha * 0.72).toFixed(3);
        this.shockwaveInnerEl.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.20 + ease * 1.95).toFixed(3)})`;
      }
    }

    // 3. Escalating 64 orbiting GIFs (16 -> 28 -> 40 -> 52 -> 64) with true depth re-parenting
    const activeCount = signal.recipe.activeSpriteCount;
    if (activeCount > this.mountedSpriteCount) this.ensureSpritesMounted(activeCount);
    this.orbitPhase += signal.recipe.orbitSpeedRadPerSec * (1 + signal.energy * 0.68 + signal.dropPulse * 0.92 + this.dropSwirlBurst * 0.55) * dt * motionDamp;
    const baseRx = Math.min(vw * (isCompact ? 0.45 : 0.42), isCompact ? 270 : 560) * signal.recipe.orbitRadiusScale;
    const baseRy = Math.min(vh * (isCompact ? 0.37 : 0.40), isCompact ? 290 : 410) * signal.recipe.orbitRadiusScale;

    for (let i = 0; i < this.orbitSprites.length; i += 1) {
      const sp = this.orbitSprites[i];
      sp.opacity += ((i < activeCount ? 0.92 * masterOpacity : 0) - sp.opacity) * Math.min(1, dt * 2.4);
      if (sp.opacity < 0.01) {
        if (sp.el.style.display !== 'none') sp.el.style.display = 'none';
        continue;
      }
      if (sp.el.style.display !== 'block') sp.el.style.display = 'block';

      const theta = sp.baseAngle + this.orbitPhase * sp.speedMult + this.dropSwirlBurst * 0.35 * (sp.ring % 2 === 0 ? 1 : -1);
      const breath = 1 + signal.bass * 0.15 * motionDamp + signal.dropPulse * 0.22 * motionDamp;
      const rx = baseRx * sp.radiusMult * breath;
      const ry = baseRy * sp.radiusMult * (0.84 + 0.16 * Math.sin(sp.tiltOffset + this.orbitPhase * 0.35));
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const depth = sinT * 0.5 + 0.5;

      const wantBehind = depth < 0.45;
      if (wantBehind !== sp.isBehindWheel) {
        sp.isBehindWheel = wantBehind;
        const targetParent = wantBehind ? this.backOrbitLayerEl : this.frontOrbitLayerEl;
        if (targetParent) targetParent.appendChild(sp.el);
      }

      const perspScale = (0.54 + depth * 0.66) * sp.sizeScale * (1 + signal.onset * 0.10 * motionDamp);
      const x = vw * 0.5 + cosT * rx;
      const y = vh * 0.5 + sinT * ry * 0.72 + cosT * rx * Math.sin(sp.tiltPlane) * 0.32 + Math.sin(theta * sp.bobFreq + sp.tiltOffset) * 28 * motionDamp;
      const rotDeg = signal.reducedMotion ? 0 : Math.sin(theta + sp.tiltOffset) * (10 + signal.high * 15);
      sp.el.style.opacity = (sp.opacity * (0.42 + depth * 0.58)).toFixed(3);
      sp.el.style.zIndex = String(10 + Math.round(depth * 20));
      sp.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate3d(-50%, -50%, 0) scale(${perspScale.toFixed(3)}) rotate(${rotDeg.toFixed(1)}deg)`;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sp of this.orbitSprites) {
      if (sp.el instanceof HTMLVideoElement) {
        try { sp.el.pause(); sp.el.removeAttribute('src'); sp.el.load(); } catch { /* ignore */ }
      }
    }
    this.orbitSprites = [];
    this.mountedSpriteCount = 0;
    for (const sec of this.mountedSections.values()) sec.el.remove();
    this.mountedSections.clear();
    this.sectionById.clear();
    this.atlas = null;
    if (this.backRootEl?.parentNode) this.backRootEl.parentNode.removeChild(this.backRootEl);
    if (this.rootEl?.parentNode) this.rootEl.parentNode.removeChild(this.rootEl);
    this.backRootEl = this.risingLayerEl = this.backOrbitLayerEl = null;
    this.rootEl = this.frontOrbitLayerEl = this.shockwaveOuterEl = this.shockwaveInnerEl = null;
    this.audioUnlockBtnEl = null;
  }
}
