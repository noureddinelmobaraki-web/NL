/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pixel-calibrated interactive anatomy hitboxes over `base_idle.webp` (`528x640`)
 * wired into `elohimReactionBus` (`source: 'touch'`) with anti-spam debounce and
 * rapid-tap playful escalation.
 */

import type { ElohimAnimId } from './elohimAnimations';
import { emitElohimReaction } from './elohimReactionBus';
import type { ElohimEyeLayer, ElohimFaceOverride, ElohimPoseLayer } from './elohimTypes';

export type ElohimAnatomyZoneId =
  | 'crown_hair'
  | 'eyes_zone'
  | 'cheek_left'
  | 'cheek_right'
  | 'shoulders';

export interface ElohimAnatomyZoneSpec {
  id: ElohimAnatomyZoneId;
  left: string;
  top: string;
  width: string;
  height: string;
}

export const ELOHIM_ANATOMY_ZONES: readonly ElohimAnatomyZoneSpec[] = [
  { id: 'crown_hair', left: '26%', top: '6%', width: '48%', height: '15%' },
  { id: 'eyes_zone', left: '30%', top: '22%', width: '40%', height: '12%' },
  { id: 'cheek_left', left: '26%', top: '34%', width: '14%', height: '12%' },
  { id: 'cheek_right', left: '60%', top: '34%', width: '14%', height: '12%' },
  { id: 'shoulders', left: '16%', top: '58%', width: '68%', height: '24%' },
] as const;

interface TouchReactionChoice {
  face?: ElohimFaceOverride;
  pose?: ElohimPoseLayer;
  eyes?: ElohimEyeLayer;
  durationMs: number;
}

const DEBOUNCE_MS = 550;
const RAPID_WINDOW_MS = 4000;
const RAPID_TAP_THRESHOLD = 3;
const FACE_HEAD_ZONES: ReadonlySet<ElohimAnatomyZoneId> = new Set([
  'crown_hair',
  'eyes_zone',
  'cheek_left',
  'cheek_right',
]);
const CRAZY_EASTER_EGG_ANIMS: readonly ElohimAnimId[] = [
  'crazy_cat_ears',
  'crazy_tongue_blep',
  'crazy_glass_knock',
  'crazy_glitch_stare',
];

let lastTapAtMs = 0;
let faceHeadTapTimestamps: number[] = [];
const zoneTapTimestamps: Record<ElohimAnatomyZoneId, number[]> = {
  crown_hair: [],
  eyes_zone: [],
  cheek_left: [],
  cheek_right: [],
  shoulders: [],
};
const zoneCycleCursor: Record<ElohimAnatomyZoneId, number> = {
  crown_hair: 0,
  eyes_zone: 0,
  cheek_left: 0,
  cheek_right: 0,
  shoulders: 0,
};

function pickZoneReaction(zoneId: ElohimAnatomyZoneId, recentCount: number, step: number): TouchReactionChoice {
  if (zoneId === 'crown_hair') {
    if (recentCount >= RAPID_TAP_THRESHOLD) {
      return step % 2 === 0
        ? { face: 'face_angry', durationMs: 2400 }
        : { pose: 'pose_hand_head', durationMs: 2400 };
    }
    return step % 2 === 0
      ? { face: 'happy_eyes_smile', durationMs: 2000 }
      : { face: 'face_wink', durationMs: 1800 };
  }

  if (zoneId === 'eyes_zone') {
    return step % 2 === 0
      ? { face: 'face_skeptical', durationMs: 1800 }
      : { eyes: 'eyes_closed', durationMs: 1100 };
  }

  if (zoneId === 'cheek_left' || zoneId === 'cheek_right') {
    const mod = step % 3;
    if (mod === 0) return { face: 'surprised_oh', durationMs: 1600 };
    if (mod === 1) return { face: 'face_tongue', durationMs: 1900 };
    return {
      pose: zoneId === 'cheek_left' ? 'pose_head_tilt_left' : 'pose_head_tilt_right',
      durationMs: 1700,
    };
  }

  return { face: 'face_smirk', durationMs: 1800 };
}

export function triggerAnatomyZoneTap(zoneId: ElohimAnatomyZoneId): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastTapAtMs < DEBOUNCE_MS) return;
  lastTapAtMs = now;

  const recent = zoneTapTimestamps[zoneId].filter((t) => now - t <= RAPID_WINDOW_MS);
  recent.push(now);
  zoneTapTimestamps[zoneId] = recent;

  let easterEggAnim: ElohimAnimId | undefined;
  if (FACE_HEAD_ZONES.has(zoneId)) {
    faceHeadTapTimestamps = faceHeadTapTimestamps.filter((t) => now - t <= RAPID_WINDOW_MS);
    faceHeadTapTimestamps.push(now);
    if (faceHeadTapTimestamps.length >= RAPID_TAP_THRESHOLD) {
      faceHeadTapTimestamps = [];
      easterEggAnim =
        CRAZY_EASTER_EGG_ANIMS[Math.floor(Math.random() * CRAZY_EASTER_EGG_ANIMS.length)];
    }
  }

  const step = zoneCycleCursor[zoneId];
  zoneCycleCursor[zoneId] = step + 1;

  const chosen = pickZoneReaction(zoneId, recent.length, step);
  emitElohimReaction({
    source: 'touch',
    face: chosen.face ?? 'none',
    pose: chosen.pose ?? 'none',
    eyes: chosen.eyes,
    animId: easterEggAnim,
    animPriority: easterEggAnim ? 'easter_egg' : undefined,
    durationMs: chosen.durationMs,
    priority: 3,
  });
}
