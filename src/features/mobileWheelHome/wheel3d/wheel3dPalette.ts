/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Vivid non-repeating jewel/neon color palette + Beer-Lambert optical absorption
 * coefficients and slice-to-artifact mapping for the 3D Optical Crystal Wheel.
 */

import { getBasePath } from '../../../utils/nlRouter';

export interface Wheel3DKeyColor {
  readonly name: string;
  readonly hex: string;
  readonly rgb: readonly [number, number, number];
  readonly sigma: readonly [number, number, number];
}

export const WHEEL_3D_KEY_PALETTE: readonly Wheel3DKeyColor[] = [
  { name: 'Laser Ruby',      hex: '#ff1744', rgb: [1.00, 0.09, 0.27], sigma: [0.08, 1.65, 1.35] },
  { name: 'Solar Tangerine', hex: '#ff6d00', rgb: [1.00, 0.43, 0.00], sigma: [0.06, 0.72, 2.25] },
  { name: 'Electric Gold',   hex: '#ffd600', rgb: [1.00, 0.84, 0.00], sigma: [0.12, 0.18, 2.40] },
  { name: 'Toxic Emerald',   hex: '#00e676', rgb: [0.00, 0.90, 0.46], sigma: [1.85, 0.10, 0.95] },
  { name: 'Hyper Cyan',      hex: '#00e5ff', rgb: [0.00, 0.90, 1.00], sigma: [2.15, 0.22, 0.08] },
  { name: 'Cobalt Volt',     hex: '#2979ff', rgb: [0.16, 0.47, 1.00], sigma: [2.35, 0.85, 0.07] },
  { name: 'Ultraviolet',     hex: '#aa00ff', rgb: [0.67, 0.00, 1.00], sigma: [0.95, 2.10, 0.08] },
  { name: 'Neon Magenta',    hex: '#ff00c8', rgb: [1.00, 0.00, 0.78], sigma: [0.10, 1.95, 0.42] },
] as const;

export interface Wheel3DWorldVisual {
  readonly artKey: string;
  readonly accent: string;
  readonly rgb: readonly [number, number, number];
}

export const WHEEL_3D_WORLD_VISUALS: Readonly<Record<string, Wheel3DWorldVisual>> = {
  watch:     { artKey: 'art0', accent: '#ff1744', rgb: [1.00, 0.09, 0.27] },
  listen:    { artKey: 'art1', accent: '#ff6d00', rgb: [1.00, 0.43, 0.00] },
  read:      { artKey: 'art2', accent: '#00e676', rgb: [0.00, 0.90, 0.46] },
  labs:      { artKey: 'art3', accent: '#aa00ff', rgb: [0.67, 0.00, 1.00] },
  utilities: { artKey: 'art4', accent: '#ffd600', rgb: [1.00, 0.84, 0.00] },
  ai:        { artKey: 'art5', accent: '#00e5ff', rgb: [0.00, 0.90, 1.00] },
  worlds:    { artKey: 'art6', accent: '#ff00c8', rgb: [1.00, 0.00, 0.78] },
};

const FALLBACK_VISUALS: readonly Wheel3DWorldVisual[] = [
  WHEEL_3D_WORLD_VISUALS.watch,
  WHEEL_3D_WORLD_VISUALS.listen,
  WHEEL_3D_WORLD_VISUALS.read,
  WHEEL_3D_WORLD_VISUALS.labs,
  WHEEL_3D_WORLD_VISUALS.utilities,
  WHEEL_3D_WORLD_VISUALS.ai,
  WHEEL_3D_WORLD_VISUALS.worlds,
];

export function resolveWorldVisual(sliceId: string, index: number): Wheel3DWorldVisual {
  return WHEEL_3D_WORLD_VISUALS[sliceId] ?? FALLBACK_VISUALS[index % FALLBACK_VISUALS.length];
}

export function resolveWheel3DAssetUrl(relativePath: string): string {
  const base = getBasePath();
  const clean = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${base}${clean}`;
}

export const WHEEL_3D_SCENE_ASSET = '/assets/wheel3d/nl-wheel-scene.json';
export const WHEEL_3D_DEFAULT_SPACE_BG = '/assets/wheel3d/nasa-space-backdrop.jpg';
export const WHEEL_3D_DEFAULT_SPACE_FALLBACK_URL =
  'https://images-assets.nasa.gov/image/webb_first_deep_field/webb_first_deep_field~medium.jpg';
