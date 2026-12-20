/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 8-zone precision anatomy hitboxes over `base_idle.webp` (`528x640`) with
 * zero-overlap mobile-ergonomic targets (>= 44px), independent eye-poke override,
 * double-eye squint combo, and 3-tap rapid face Tier 2 easter egg escalation.
 */

import type { ElohimAnimId } from './elohimAnimations';
import { emitElohimReaction } from './elohimReactionBus';
import type {
  ElohimEyeLayer,
  ElohimFaceOverride,
  ElohimPoseLayer,
  ElohimRecoilDir,
} from './elohimTypes';

export type ElohimAnatomyZoneId =
  | 'crown_hair'
  | 'eye_left'
  | 'eye_right'
  | 'cheek_left'
  | 'nose'
  | 'cheek_right'
  | 'mouth'
  | 'shoulders';

export interface ElohimAnatomyZoneSpec {
  id: ElohimAnatomyZoneId;
  left: string;
  top: string;
  width: string;
  height: string;
}

export const ELOHIM_ANATOMY_ZONES: readonly ElohimAnatomyZoneSpec[] = [
  { id: 'crown_hair', left: '24.0%', top: '5.0%', width: '52.0%', height: '17.0%' },
  { id: 'eye_left', left: '28.0%', top: '22.0%', width: '21.0%', height: '9.5%' },
  { id: 'eye_right', left: '49.0%', top: '22.0%', width: '21.0%', height: '9.5%' },
  { id: 'cheek_left', left: '24.0%', top: '31.5%', width: '18.5%', height: '9.0%' },
  { id: 'nose', left: '42.5%', top: '31.5%', width: '14.5%', height: '9.0%' },
  { id: 'cheek_right', left: '57.0%', top: '31.5%', width: '18.5%', height: '9.0%' },
  { id: 'mouth', left: '36.0%', top: '40.5%', width: '26.0%', height: '10.0%' },
  { id: 'shoulders', left: '16.0%', top: '52.0%', width: '68.0%', height: '32.0%' },
] as const;

interface TouchReactionSpec {
  face?: ElohimFaceOverride;
  pose?: ElohimPoseLayer;
  eyes?: ElohimEyeLayer;
  preserveFacePose?: boolean;
  blush?: boolean;
  recoil?: ElohimRecoilDir;
  durationMs: number;
}

const PER_ZONE_DEBOUNCE_MS = 220;
const GLOBAL_GUARD_MS = 60;
const DOUBLE_EYE_WINDOW_MS = 900;
const RAPID_WINDOW_MS = 2200;
const RAPID_TAP_THRESHOLD = 3;
const EASTER_EGG_COOLDOWN_MS = 4500;

const FACE_EASTER_EGG_ZONES: ReadonlySet<ElohimAnatomyZoneId> = new Set([
  'eye_left',
  'eye_right',
  'nose',
  'mouth',
  'cheek_left',
  'cheek_right',
]);

const CRAZY_EASTER_EGG_ANIMS: readonly ElohimAnimId[] = [
  'crazy_cat_ears',
  'crazy_tongue_blep',
  'crazy_glass_knock',
  'crazy_glitch_stare',
];

let lastGlobalTapAtMs = 0;
let lastEasterEggAtMs = 0;
let lastEyePoke: { side: 'eye_left' | 'eye_right'; atMs: number } | null = null;
let faceTapTimestamps: number[] = [];
let crownFallbackStep = 0;

const lastZoneTapAtMs: Record<ElohimAnatomyZoneId, number> = {
  crown_hair: 0,
  eye_left: 0,
  eye_right: 0,
  cheek_left: 0,
  nose: 0,
  cheek_right: 0,
  mouth: 0,
  shoulders: 0,
};

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function resolveEasterEggAnim(zoneId: ElohimAnatomyZoneId, now: number): ElohimAnimId | undefined {
  if (!FACE_EASTER_EGG_ZONES.has(zoneId)) return undefined;
  faceTapTimestamps = faceTapTimestamps.filter((t) => now - t <= RAPID_WINDOW_MS);
  faceTapTimestamps.push(now);
  if (
    faceTapTimestamps.length < RAPID_TAP_THRESHOLD ||
    now - lastEasterEggAtMs < EASTER_EGG_COOLDOWN_MS
  ) {
    return undefined;
  }
  faceTapTimestamps = [];
  lastEasterEggAtMs = now;
  return CRAZY_EASTER_EGG_ANIMS[Math.floor(Math.random() * CRAZY_EASTER_EGG_ANIMS.length)];
}

function resolveZoneReaction(zoneId: ElohimAnatomyZoneId, now: number): TouchReactionSpec {
  if (zoneId === 'eye_left' || zoneId === 'eye_right') {
    if (lastEyePoke && lastEyePoke.side !== zoneId && now - lastEyePoke.atMs <= DOUBLE_EYE_WINDOW_MS) {
      lastEyePoke = null;
      return {
        eyes: 'eyes_closed',
        preserveFacePose: true,
        recoil: 'squint',
        durationMs: 1000,
      };
    }
    lastEyePoke = { side: zoneId, atMs: now };
    return {
      eyes: zoneId === 'eye_left' ? 'eye_screen_left_closed' : 'eye_screen_right_closed',
      preserveFacePose: true,
      durationMs: 1200,
    };
  }

  switch (zoneId) {
    case 'cheek_left':
      return { face: 'face_cheek_left_poke', blush: true, recoil: 'right', durationMs: 1500 };
    case 'nose':
      return { face: 'face_nose_scrunch', blush: true, recoil: 'up', durationMs: 1600 };
    case 'cheek_right':
      return { face: 'face_cheek_right_poke', blush: true, recoil: 'left', durationMs: 1500 };
    case 'mouth':
      return { face: 'face_mouth_tongue_v2', durationMs: 1700 };
    case 'shoulders':
      return { face: 'face_smirk', recoil: 'down', durationMs: 1800 };
    case 'crown_hair': {
      const step = crownFallbackStep++;
      return step % 2 === 0
        ? { face: 'happy_eyes_smile', recoil: 'down', durationMs: 1800 }
        : { face: 'face_wink', recoil: 'down', durationMs: 1600 };
    }
  }
}

export function triggerAnatomyZoneTap(zoneId: ElohimAnatomyZoneId): void {
  const now = nowMs();
  if (now - lastGlobalTapAtMs < GLOBAL_GUARD_MS) return;
  if (now - lastZoneTapAtMs[zoneId] < PER_ZONE_DEBOUNCE_MS) return;

  lastGlobalTapAtMs = now;
  lastZoneTapAtMs[zoneId] = now;

  const easterEggAnim = resolveEasterEggAnim(zoneId, now);
  const chosen = resolveZoneReaction(zoneId, now);

  emitElohimReaction({
    source: 'touch',
    face: chosen.face ?? 'none',
    pose: chosen.pose ?? 'none',
    eyes: chosen.eyes,
    preserveFacePose: chosen.preserveFacePose,
    blush: chosen.blush,
    recoil: chosen.recoil,
    animId: easterEggAnim,
    animPriority: easterEggAnim ? 'easter_egg' : undefined,
    durationMs: chosen.durationMs,
    priority: 3,
  });
}
