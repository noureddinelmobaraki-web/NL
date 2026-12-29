/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 6-Maneuver Non-Repetitive 3D Spatial Acrobatics Choreography (5m 50s)
 * for NL 3D Spatial Wheel Hallucination Mode v3.0.
 */

import type { HallucinationVisualState } from '../wheel3dTypes';

export interface HallucinationChoreographyPose {
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly zoom: number;
  readonly wTiltX: number;
  readonly wYaw: number;
  readonly wRoll: number;
}

type ManeuverKind = 'M0' | 'M1' | 'M2' | 'M3' | 'M4' | 'M5';

interface ManeuverSegment {
  readonly kind: ManeuverKind;
  readonly startSec: number;
  readonly endSec: number;
  readonly yawStart: number;
  readonly sweepDir: number;
}

const TAU = Math.PI * 2;
const DURATION_SEC = 350.087;
const CROSSFADE_SEC = 3.2;

export const HALLUCINATION_DROP_TIMESTAMPS: readonly number[] = [
  19.0, 40.7, 59.0, 76.7, 99.0, 139.0, 159.0, 227.0, 263.6, 299.0, 323.0, 339.0,
];

// Alternating +TAU/-TAU full 360-deg sweeps keep unwrapped yaw continuous & loop-safe.
const SCHEDULE: readonly ManeuverSegment[] = [
  { kind: 'M0', startSec: 0.0, endSec: 19.0, yawStart: 0, sweepDir: 1 },
  { kind: 'M1', startSec: 19.0, endSec: 45.51, yawStart: 0, sweepDir: 1 },
  { kind: 'M2', startSec: 45.51, endSec: 76.7, yawStart: 0, sweepDir: 1 },
  { kind: 'M3', startSec: 76.7, endSec: 108.53, yawStart: TAU, sweepDir: 1 },
  { kind: 'M5', startSec: 108.53, endSec: 139.0, yawStart: TAU, sweepDir: 1 },
  { kind: 'M1', startSec: 139.0, endSec: 159.0, yawStart: TAU, sweepDir: -1 },
  { kind: 'M3', startSec: 159.0, endSec: 185.55, yawStart: TAU, sweepDir: -1 },
  { kind: 'M4', startSec: 185.55, endSec: 227.0, yawStart: TAU, sweepDir: -1 },
  { kind: 'M5', startSec: 227.0, endSec: 266.07, yawStart: 0, sweepDir: -1 },
  { kind: 'M2', startSec: 266.07, endSec: 299.0, yawStart: 0, sweepDir: 1 },
  { kind: 'M4', startSec: 299.0, endSec: 323.0, yawStart: TAU, sweepDir: -1 },
  { kind: 'M1', startSec: 323.0, endSec: 339.0, yawStart: 0, sweepDir: 1 },
  { kind: 'M3', startSec: 339.0, endSec: 350.09, yawStart: 0, sweepDir: -1 },
];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep01 = (x: number): number => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};

function evalSegment(
  seg: ManeuverSegment,
  t: number,
  h: HallucinationVisualState,
  basePitch: number,
): HallucinationChoreographyPose {
  const u = clamp((t - seg.startSec) / Math.max(0.001, seg.endSec - seg.startSec), 0, 1);
  const env = Math.sin(u * Math.PI);
  const d = seg.sweepDir;
  let yaw = seg.yawStart;
  let absPitch = basePitch;
  let roll = 0;
  let zoom = -0.55 - h.energy * 0.48;
  let wTiltX = 0;
  let wYaw = 0;
  let wRoll = 0;

  if (seg.kind === 'M0') {
    yaw = seg.yawStart + Math.sin(u * Math.PI * 1.5) * 0.42;
    absPitch = basePitch + env * 0.16 - h.bass * 0.08;
    roll = Math.sin(u * TAU) * 0.10;
    zoom = -0.35 - u * 0.55 - h.bass * 0.28;
    wTiltX = env * 0.12;
    wYaw = Math.sin(u * TAU) * 0.08;
    wRoll = -roll * 0.4;
  } else if (seg.kind === 'M1') {
    const dive = Math.pow(env, 0.72);
    yaw = seg.yawStart + Math.sin(u * TAU) * 0.58 * d;
    absPitch = lerp(basePitch, -1.05, dive) + Math.sin(u * Math.PI * 3.0) * 0.08 * h.bass;
    roll = Math.sin(u * TAU) * 0.22 * d;
    zoom = -0.65 - dive * 0.85 - h.bass * 0.36;
    wTiltX = dive * 0.36;
    wYaw = env * 0.22 * d;
    wRoll = -roll * 0.45;
  } else if (seg.kind === 'M2') {
    yaw = seg.yawStart + smoothstep01(u) * TAU * d;
    absPitch = lerp(basePitch, -0.38, env) + Math.sin(u * Math.PI * 3.0) * (0.28 + 0.14 * h.mid);
    roll = Math.sin(u * TAU) * 0.26 * d;
    zoom = -0.50 - Math.sin(u * TAU) * 0.55 - h.energy * 0.45;
    wTiltX = Math.sin(u * TAU) * 0.24;
    wYaw = env * 0.18 * d;
    wRoll = Math.cos(u * TAU) * 0.14 * d;
  } else if (seg.kind === 'M3') {
    const rollAmp = (0.46 + 0.22 * h.mid) * env;
    yaw = seg.yawStart + Math.sin(u * TAU) * 0.72 * d;
    absPitch = basePitch * (1 - 0.65 * env) - 0.28 * Math.sin(u * TAU);
    roll = Math.sin(u * TAU) * rollAmp * d;
    zoom = -0.75 - env * 0.68 - h.bass * 0.42;
    wTiltX = Math.sin(u * TAU) * 0.22;
    wYaw = Math.cos(u * TAU) * 0.16 * d;
    wRoll = -Math.sin(u * TAU) * 0.28 * env * d;
  } else if (seg.kind === 'M4') {
    yaw = seg.yawStart + smoothstep01(u) * TAU * d;
    const pitchWave = 0.5 - 0.5 * Math.cos(u * Math.PI * 3.0);
    absPitch = lerp(0.30, -1.05, pitchWave * Math.min(1, env * 1.35));
    roll = Math.sin(u * Math.PI * 3.0) * (0.64 + 0.28 * h.energy) * env * d;
    zoom = -0.82 - env * 0.92 - h.bass * 0.52;
    wTiltX = (0.34 - pitchWave * 0.58) * env;
    wYaw = Math.sin(u * TAU) * 0.26 * d;
    wRoll = -Math.sin(u * Math.PI * 3.0) * 0.34 * env * d;
  } else {
    const dp = smoothstep01(u);
    absPitch =
      dp < 0.36
        ? lerp(basePitch, 0.72, smoothstep01(dp / 0.36))
        : dp < 0.80
          ? lerp(0.72, -1.05, smoothstep01((dp - 0.36) / 0.44))
          : lerp(-1.05, basePitch * 0.75, smoothstep01((dp - 0.80) / 0.20));
    yaw = seg.yawStart + Math.sin(u * TAU) * 0.62 * d;
    roll = Math.sin(u * TAU) * 0.32 * env * d;
    zoom = -0.55 - Math.sin(dp * Math.PI) * 1.05 - h.bass * 0.38;
    wTiltX = clamp(-absPitch * 0.28, -0.32, 0.38) * env;
    wYaw = env * 0.20 * d;
    wRoll = -roll * 0.42;
  }

  return { yaw, pitch: absPitch - basePitch, roll, zoom, wTiltX, wYaw, wRoll };
}

function resolveDropIndex(timeSec: number, hintIndex: number): number {
  if (hintIndex >= 0) return hintIndex;
  for (let i = HALLUCINATION_DROP_TIMESTAMPS.length - 1; i >= 0; i -= 1) {
    if (timeSec >= HALLUCINATION_DROP_TIMESTAMPS[i]) return i;
  }
  return 0;
}

export function evaluateHallucinationChoreography(
  hState: HallucinationVisualState,
  basePitch: number,
): HallucinationChoreographyPose {
  const hInt = clamp(hState.intensity, 0, 1.15);
  if (hInt <= 0.001) {
    return { yaw: 0, pitch: 0, roll: 0, zoom: 0, wTiltX: 0, wYaw: 0, wRoll: 0 };
  }

  const t = ((hState.timeSec % DURATION_SEC) + DURATION_SEC) % DURATION_SEC;
  let segIdx = SCHEDULE.length - 1;
  for (let i = 0; i < SCHEDULE.length; i += 1) {
    if (t >= SCHEDULE[i].startSec && t < SCHEDULE[i].endSec) {
      segIdx = i;
      break;
    }
  }

  const curSeg = SCHEDULE[segIdx];
  let pose = evalSegment(curSeg, t, hState, basePitch);

  const elapsed = t - curSeg.startSec;
  if (elapsed < CROSSFADE_SEC) {
    const prevSeg = SCHEDULE[(segIdx - 1 + SCHEDULE.length) % SCHEDULE.length];
    const prevPose = evalSegment(prevSeg, prevSeg.endSec, hState, basePitch);
    const w = smoothstep01(elapsed / CROSSFADE_SEC);
    pose = {
      yaw: lerp(prevPose.yaw, pose.yaw, w),
      pitch: lerp(prevPose.pitch, pose.pitch, w),
      roll: lerp(prevPose.roll, pose.roll, w),
      zoom: lerp(prevPose.zoom, pose.zoom, w),
      wTiltX: lerp(prevPose.wTiltX, pose.wTiltX, w),
      wYaw: lerp(prevPose.wYaw, pose.wYaw, w),
      wRoll: lerp(prevPose.wRoll, pose.wRoll, w),
    };
  }

  const dIdx = resolveDropIndex(t, hState.dropIndex);
  const dSign = dIdx % 2 === 0 ? 1 : -1;
  const dMode = dIdx % 4;
  const dp = hState.reducedMotion ? hState.dropPulse * 0.16 : hState.dropPulse;
  const gain = Math.min(1.0, hInt) * (hState.reducedMotion ? 0.14 : 1.0);

  const yaw = (pose.yaw + dp * dSign * 0.24) * gain;
  const rawPitch = (pose.pitch + dp * (dMode < 2 ? -0.22 : 0.18)) * gain;
  const pitch = clamp(basePitch + rawPitch, hState.reducedMotion ? -0.10 : -1.05, 1.48) - basePitch;
  const rawRoll = (pose.roll + dp * dSign * (0.24 + 0.14 * hState.high)) * gain;
  const roll = hState.reducedMotion ? clamp(rawRoll, -0.03, 0.03) : clamp(rawRoll, -0.96, 0.96);
  const zoom = (pose.zoom - dp * (dMode === 0 || dMode === 2 ? 1.55 : 1.05)) * gain;
  const wTiltX = pose.wTiltX * gain;
  const wYaw = pose.wYaw * gain;
  const wRoll = hState.reducedMotion ? clamp(pose.wRoll * gain, -0.03, 0.03) : pose.wRoll * gain;

  return { yaw, pitch, roll, zoom, wTiltX, wYaw, wRoll };
}
