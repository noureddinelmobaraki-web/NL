/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extensible 5-Act Progressive Escalation Registry covering all 33 RetroWorld
 * sections (s01..s33), 64 orbiting animated GIFs, and verified Cloudflare R2
 * soundtrack metadata for NL 3D Spatial Wheel Hallucination Mode v3.0.
 */

import type {
  HallucinationActId,
  HallucinationActRecipe,
  HallucinationAudioSources,
} from './types';

export const HALLUCINATION_AUDIO_SOURCES: HallucinationAudioSources = {
  primaryWebm: 'https://pub-fd47c29d2d3b4ddb8a4dc2a83bfbb2df.r2.dev/haluuuu.webm',
  fallbackM4a: 'https://pub-fd47c29d2d3b4ddb8a4dc2a83bfbb2df.r2.dev/haluuuu.m4a',
  durationSec: 350.087,
  truePeakGainCap: 0.78,
  loopCrossfadeSec: 2.4,
  fadeInSec: 1.8,
  fadeOutSec: 1.0,
} as const;

export const ALL_RISING_SECTION_IDS: readonly string[] = [
  's01', 's02', 's03', 's04', 's05', 's06', 's07',
  's08', 's09', 's10', 's11', 's12', 's13', 's14',
  's15', 's16', 's17', 's18', 's19', 's20', 's21',
  's22', 's23', 's24', 's25', 's26', 's27',
  's28', 's29', 's30', 's31', 's32', 's33',
] as const;

export const HALLUCINATION_ACT_RECIPES: readonly HallucinationActRecipe[] = [
  {
    id: 'awakening',
    actIndex: 0,
    label: 'Act I - Awakening',
    startSec: 0.0,
    endSec: 45.51,
    shaderIntensity: 0.80,
    chromaticSplit: 0.64,
    prismSwirl: 0.70,
    hueRateDegPerSec: 12,
    orbitRadiusScale: 1.08,
    orbitSpeedRadPerSec: 0.40,
    activeSpriteCount: 16,
    risingSectionIds: ['s01', 's02', 's03', 's04', 's05', 's06', 's07'],
    risingScrollSpeed: 22,
    risingCycleSec: 9.0,
    dropShockwaveMultiplier: 0.90,
    cameraSwayScale: 0.52,
    bloomTintRgb: [0.35, 0.85, 1.0],
  },
  {
    id: 'retro_drift',
    actIndex: 1,
    label: 'Act II - Retro Drift',
    startSec: 45.51,
    endSec: 108.53,
    shaderIntensity: 0.86,
    chromaticSplit: 0.74,
    prismSwirl: 0.80,
    hueRateDegPerSec: 16,
    orbitRadiusScale: 1.02,
    orbitSpeedRadPerSec: 0.46,
    activeSpriteCount: 28,
    risingSectionIds: ['s08', 's09', 's10', 's11', 's12', 's13', 's14'],
    risingScrollSpeed: 32,
    risingCycleSec: 7.0,
    dropShockwaveMultiplier: 1.04,
    cameraSwayScale: 0.70,
    bloomTintRgb: [0.24, 0.94, 0.92],
  },
  {
    id: 'kaleido_surge',
    actIndex: 2,
    label: 'Act III - Kaleido Surge',
    startSec: 108.53,
    endSec: 185.55,
    shaderIntensity: 0.98,
    chromaticSplit: 0.90,
    prismSwirl: 0.96,
    hueRateDegPerSec: 22,
    orbitRadiusScale: 0.96,
    orbitSpeedRadPerSec: 0.54,
    activeSpriteCount: 40,
    risingSectionIds: ['s15', 's16', 's17', 's18', 's19', 's20', 's21'],
    risingScrollSpeed: 42,
    risingCycleSec: 5.5,
    dropShockwaveMultiplier: 1.20,
    cameraSwayScale: 0.86,
    bloomTintRgb: [0.78, 0.34, 1.0],
  },
  {
    id: 'hyperspace_apex',
    actIndex: 3,
    label: 'Act IV - Hyperspace Apex',
    startSec: 185.55,
    endSec: 266.07,
    shaderIntensity: 1.10,
    chromaticSplit: 1.08,
    prismSwirl: 1.16,
    hueRateDegPerSec: 28,
    orbitRadiusScale: 0.91,
    orbitSpeedRadPerSec: 0.66,
    activeSpriteCount: 52,
    risingSectionIds: ['s22', 's23', 's24', 's25', 's26', 's27'],
    risingScrollSpeed: 54,
    risingCycleSec: 4.2,
    dropShockwaveMultiplier: 1.34,
    cameraSwayScale: 1.0,
    bloomTintRgb: [1.0, 0.38, 0.72],
  },
  {
    id: 'infinite_transcendence',
    actIndex: 4,
    label: 'Act V - Infinite Transcendence',
    startSec: 266.07,
    endSec: 350.09,
    shaderIntensity: 1.16,
    chromaticSplit: 1.14,
    prismSwirl: 1.24,
    hueRateDegPerSec: 26,
    orbitRadiusScale: 0.95,
    orbitSpeedRadPerSec: 0.62,
    activeSpriteCount: 64,
    risingSectionIds: ['s28', 's29', 's30', 's31', 's32', 's33'],
    risingScrollSpeed: 50,
    risingCycleSec: 3.6,
    dropShockwaveMultiplier: 1.38,
    cameraSwayScale: 0.96,
    bloomTintRgb: [1.0, 0.76, 0.28],
  },
] as const;

const customActOverrides = new Map<HallucinationActId, Partial<HallucinationActRecipe>>();

export function registerHallucinationActOverride(
  id: HallucinationActId,
  patch: Partial<HallucinationActRecipe>,
): void {
  customActOverrides.set(id, patch);
}

export function getActRecipeByIndex(index: number): HallucinationActRecipe {
  const count = HALLUCINATION_ACT_RECIPES.length;
  const safeIdx = ((index % count) + count) % count;
  const base = HALLUCINATION_ACT_RECIPES[safeIdx];
  const patch = customActOverrides.get(base.id);
  return patch ? { ...base, ...patch } : base;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Smoothly blends continuous visual parameters across the final transition
 * window of each musical act into the next act (including Act V -> Act I wrap).
 */
export function resolveBlendedActRecipe(
  actIndex: number,
  actProgress: number,
): HallucinationActRecipe {
  const cur = getActRecipeByIndex(actIndex);
  const blendWindow = 0.085;
  if (actProgress <= 1 - blendWindow) return cur;

  const next = getActRecipeByIndex(actIndex + 1);
  const u = smoothstep01((actProgress - (1 - blendWindow)) / blendWindow);
  return {
    ...cur,
    shaderIntensity: lerp(cur.shaderIntensity, next.shaderIntensity, u),
    chromaticSplit: lerp(cur.chromaticSplit, next.chromaticSplit, u),
    prismSwirl: lerp(cur.prismSwirl, next.prismSwirl, u),
    hueRateDegPerSec: lerp(cur.hueRateDegPerSec, next.hueRateDegPerSec, u),
    orbitRadiusScale: lerp(cur.orbitRadiusScale, next.orbitRadiusScale, u),
    orbitSpeedRadPerSec: lerp(cur.orbitSpeedRadPerSec, next.orbitSpeedRadPerSec, u),
    activeSpriteCount: Math.round(lerp(cur.activeSpriteCount, next.activeSpriteCount, u)),
    risingScrollSpeed: lerp(cur.risingScrollSpeed, next.risingScrollSpeed, u),
    risingCycleSec: lerp(cur.risingCycleSec, next.risingCycleSec, u),
    dropShockwaveMultiplier: lerp(cur.dropShockwaveMultiplier, next.dropShockwaveMultiplier, u),
    cameraSwayScale: lerp(cur.cameraSwayScale, next.cameraSwayScale, u),
    bloomTintRgb: [
      lerp(cur.bloomTintRgb[0], next.bloomTintRgb[0], u),
      lerp(cur.bloomTintRgb[1], next.bloomTintRgb[1], u),
      lerp(cur.bloomTintRgb[2], next.bloomTintRgb[2], u),
    ],
  };
}
