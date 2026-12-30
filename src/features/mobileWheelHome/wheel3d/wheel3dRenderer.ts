/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * WebGL 2 Multi-Pass Borosilicate Optical Crystal Frame Renderer:
 * Pass 1: 0.75x Offscreen Refraction FBO (TEXTURE1 unbound to prevent feedback loop)
 * Pass 2: Main 1.0x Backdrop + Floor Caustics + Metallic/Opaque Cores (depthMask enabled before clear)
 * Pass 3: Dual-Pass Back-Face TIR + Front-Face Snell / 3-Tap Dispersion / Beer-Lambert Glass
 * Pass 4: Fast-Spin 3D Volumetric Wrapping Orbital Light-Trail Ribbon (seamless C^inf additive)
 * Pass 5: Hollow Borosilicate Conduits + Collision-Free Projected Bespoke SVG Spirit Cards
 */

import type { MutableRefObject } from 'react';
import { updateWheelSpinAudio } from '../wheelAudioEngine';
import { M4 } from './wheel3dMath';
import { resolveWorldVisual } from './wheel3dPalette';
import { evaluateHallucinationChoreography } from './hallucination/choreography';
import type { Wheel3DBackdropController } from './wheel3dBackdropMedia';
import type { Wheel3DGlResources } from './wheel3dGlSetup';
import type { Wheel3DLayoutManager } from './wheel3dLayoutBuilder';
import type { Wheel3DEngineState } from './wheel3dTypes';

const ZERO3: [number, number, number] = [0, 0, 0];
const DEFAULT_SIGMA: [number, number, number] = [0.085, 0.022, 0.032];
const TAU = Math.PI * 2;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function projectToGlUv(
  pt: readonly [number, number, number],
  vp: Float32Array,
): [number, number] | null {
  const w = vp[3] * pt[0] + vp[7] * pt[1] + vp[11] * pt[2] + vp[15];
  if (w <= 0.001) return null;
  const invW = 1.0 / w;
  const ndcX = (vp[0] * pt[0] + vp[4] * pt[1] + vp[8] * pt[2] + vp[12]) * invW;
  const ndcY = (vp[1] * pt[0] + vp[5] * pt[1] + vp[9] * pt[2] + vp[13]) * invW;
  return [ndcX * 0.5 + 0.5, ndcY * 0.5 + 0.5];
}

interface ProjectedCardBox {
  k: number;
  el: HTMLAnchorElement;
  cx: number;
  cy: number;
  fade: number;
}

export function createWheel3DRenderer(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  stage: HTMLDivElement,
  res: Wheel3DGlResources,
  backdrop: Wheel3DBackdropController,
  layouts: Wheel3DLayoutManager,
  getEngine: () => Wheel3DEngineState,
  cardElsRef: MutableRefObject<Array<HTMLAnchorElement | null>>,
): (now: number) => void {
  const wedgeModels: Float32Array[] = new Array(7);
  const artModels: Float32Array[] = new Array(7);
  const wedgeDepths = new Float32Array(7);
  const wedgeOrder = [0, 1, 2, 3, 4, 5, 6];
  let prevNow = performance.now();
  let halluBaseSpinDir = 1.0;
  let lastCurYaw = 0.0;
  let lastCurPitch = 0.58;

  const drawAsset = (
    key: string,
    model: Float32Array,
    view: Float32Array,
    vp: Float32Array,
    proj: Float32Array,
    cam: readonly [number, number, number],
    activeAmt: number,
    hoverAmt: number,
    tint: readonly [number, number, number],
    sigma: readonly [number, number, number],
    passGlass: boolean,
    glassPassIdx: number,
    time: number,
    alphaOv = 0.0,
    wedgePhase = 0.0,
  ) => {
    const a = res.gpuAssets[key];
    if (!a) return;
    gl.bindVertexArray(a.vao);
    gl.uniformMatrix4fv(res.locMain.uModel, false, model);
    gl.uniformMatrix4fv(res.locMain.uView, false, view);
    gl.uniformMatrix4fv(res.locMain.uVP, false, vp);
    gl.uniformMatrix4fv(res.locMain.uProj, false, proj);
    gl.uniform3fv(res.locMain.uCam, cam);
    gl.uniform3fv(res.locMain.uTint, tint);
    gl.uniform3fv(res.locMain.uSigma, sigma);
    gl.uniform1f(res.locMain.uActive, activeAmt);
    gl.uniform1f(res.locMain.uHover, hoverAmt);
    gl.uniform1f(res.locMain.uTime, time);
    gl.uniform1f(res.locMain.uAlphaOverride, alphaOv);
    gl.uniform1f(res.locMain.uWedgePhase, wedgePhase);
    gl.uniform1i(res.locMain.uGlassPass, glassPassIdx);
    for (const s of a.subs) {
      if ((s.mk === 4) !== passGlass) continue;
      gl.uniform3fv(res.locMain.uBaseColor, s.c);
      gl.uniform1f(res.locMain.uRough, s.r);
      gl.uniform1f(res.locMain.uMetal, s.m);
      gl.uniform1i(res.locMain.uMatKind, s.mk);
      gl.drawElements(gl.TRIANGLES, s.cnt, gl.UNSIGNED_SHORT, s.off * 2);
    }
  };

  return (now: number) => {
    const e = getEngine();
    const shouldSkip = !e.isInteractive || e.paused || document.hidden || !res.isAssetsReady();
    backdrop.syncVideoFrame(shouldSkip);

    if (shouldSkip) {
      updateWheelSpinAudio(0, 0, 'idle', false);
      prevNow = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
    prevNow = now;
    const t = now * 0.001;

    // 1. Turbine Acceleration + Progressive Braking + Ball-Bearing Inertia
    const count = Math.max(1, e.slices.length);
    const sStep = TAU / count;
    const prevAngle = e.wheelAngle;

    if (!e.hallucinationActive) {
      halluBaseSpinDir = e.lastSpinDir >= 0 ? 1.0 : -1.0;
    }

    if (e.hallucinationActive && e.dragMode !== 'spin') {
      // Continuous hypnotic musical spin: never brake or snap to a stop during hallucination
      e.snapTarget = null;
      const hCur = e.hallucination;
      const hScale = hCur.reducedMotion ? 0.22 : 1.0;
      const baseCruiseMag =
        (6.8 + hCur.energy * 11.5 + hCur.bass * 6.5 + hCur.dropPulse * 14.5 + hCur.actIndex * 2.2) *
        hScale;
      const spinMult = Math.max(-4.5, Math.min(4.5, hCur.morphSpinMultiplier ?? 1.0));
      const morphBoost = hCur.morphSpinBoost ?? 0.0;
      const cruiseVel = halluBaseSpinDir * baseCruiseMag * spinMult;
      const boostDir = cruiseVel >= 0 ? 1.0 : -1.0;
      const targetVel = cruiseVel + boostDir * morphBoost * hScale;
      const accelRate = morphBoost > 0.5 ? 6.5 : 1.15;
      e.wheelVel += (targetVel - e.wheelVel) * (1.0 - Math.exp(-accelRate * dt));
      e.wheelAngle += e.wheelVel * dt;
    } else if (e.spinState === 'spooling') {
      const torqueAccel = 18.0 + (62.0 - e.wheelVel) * 1.15;
      e.wheelVel = Math.min(62.0, e.wheelVel + torqueAccel * dt);
      e.wheelAngle += e.wheelVel * dt;
    } else if (e.spinState === 'braking') {
      e.wheelAngle += e.wheelVel * dt;
      const dir = Math.sign(e.wheelVel || 1);
      const mag = Math.abs(e.wheelVel);
      const nextMag = Math.max(0.0, mag - (0.011 * mag * mag + 1.65 * mag + 1.15) * dt);
      e.wheelVel = dir * nextMag;
      if (nextMag < 0.45) {
        e.wheelVel = 0;
        e.spinState = 'idle';
        let rel = (Math.PI - e.wheelAngle) % TAU;
        if (rel < 0) rel += TAU;
        const nearest = Math.round(rel / sStep) % count;
        const base = Math.PI - nearest * sStep;
        let diff = (base - e.wheelAngle) % TAU;
        if (diff > Math.PI) diff -= TAU;
        if (diff < -Math.PI) diff += TAU;
        e.snapTarget = e.wheelAngle + diff;
      }
    } else if (e.dragMode !== 'spin') {
      if (e.snapTarget !== null) {
        e.wheelVel = 0;
        const diff = e.snapTarget - e.wheelAngle;
        e.wheelAngle += diff * Math.min(1, dt * 9.5);
        if (Math.abs(diff) < 0.002) {
          e.wheelAngle = e.snapTarget;
          e.snapTarget = null;
        }
      } else if (Math.abs(e.wheelVel) > 0.01) {
        e.wheelAngle += e.wheelVel * dt;
        e.wheelVel *= Math.pow(0.28, dt);
        if (Math.abs(e.wheelVel) < 0.42) {
          e.wheelVel = 0;
          let rel = (Math.PI - e.wheelAngle) % TAU;
          if (rel < 0) rel += TAU;
          const nearest = Math.round(rel / sStep) % count;
          const base = Math.PI - nearest * sStep;
          let diff = (base - e.wheelAngle) % TAU;
          if (diff > Math.PI) diff -= TAU;
          if (diff < -Math.PI) diff += TAU;
          e.snapTarget = e.wheelAngle + diff;
        }
      }
    }

    const signedVel = (e.wheelAngle - prevAngle) / dt;
    const instSpeed = Math.abs(signedVel);
    if (instSpeed > 0.35) {
      e.lastSpinDir = signedVel >= 0 ? 1.0 : -1.0;
    }
    const targetSpin = Math.min(1.0, Math.max(0.0, (instSpeed - 2.0) / 30.0));
    e.smoothedSpin += (targetSpin - e.smoothedSpin) * (1.0 - Math.exp(-12.0 * dt));
    const spinIntensity = e.smoothedSpin;
    const wrappedWheelAngle = ((e.wheelAngle % TAU) + TAU) % TAU;
    e.hubGearAngle -= (e.wheelAngle - prevAngle) * 1.45 - dt * 0.06;

    // 20-second continuous spin charge tracker (silent 10s prewarm at 10s, 1.8s pause grace)
    if (!e.hallucinationActive && !e.hallucinationLoading && !e.introActive && !e.isOverlay && !e.isOpen) {
      const isActivelySpinning = e.spinState === 'spooling' || instSpeed >= 1.8;
      if (isActivelySpinning) {
        e.hubSpinChargeSec += dt;
        e.hubSpinGraceSec = 0;
        if (e.hubSpinChargeSec >= 10.0 && e.hallucinationPhase === 'idle') {
          e.hallucinationPhase = 'prewarming';
          e.onPrewarmHallucination?.();
        }
        if (e.hubSpinChargeSec >= 20.0) {
          e.hubSpinChargeSec = 0;
          e.hubSpinGraceSec = 0;
          e.onTriggerHallucination?.();
        }
      } else if (e.hubSpinChargeSec > 0) {
        e.hubSpinGraceSec += dt;
        if (e.hubSpinGraceSec > 1.8) {
          e.hubSpinChargeSec = Math.max(0, e.hubSpinChargeSec - dt * 12.0);
          if (
            e.hubSpinChargeSec <= 0 &&
            (e.hallucinationPhase === 'prewarming' || e.hallucinationPhase === 'ready')
          ) {
            e.onAbortPrewarmHallucination?.();
            e.hallucinationPhase = 'idle';
          }
        }
      }
    }

    // Step active hallucination controller (lazy-loaded only after 10s prewarm / 20s threshold)
    e.stepHallucinationFn?.(dt, now, lastCurYaw, lastCurPitch);
    const hState = e.hallucination;
    const hInt = hState.intensity;
    const hMotionScale = hState.reducedMotion ? 0.14 : 1.0;
    const effectiveDropPulse = Math.max(hState.dropPulse, (hState.morphFlash ?? 0) * 0.75);
    const activeMorphKey =
      hInt > 0.01 && hState.morphKey && res.hasGpuAsset(hState.morphKey)
        ? hState.morphKey
        : null;
    const morphScale = hInt > 0.001 ? (hState.morphScale ?? 1.0) : 1.0;

    // Continuous velocity-coupled space-gyroscope audio (suppressed during intro fly-in and hallucination)
    updateWheelSpinAudio(
      instSpeed,
      spinIntensity,
      e.spinState,
      !e.paused && !e.introActive && !e.hallucinationActive,
    );

    if (e.snapTarget === null) {
      let relTop = (Math.PI - e.wheelAngle) % TAU;
      if (relTop < 0) relTop += TAU;
      const liveWorld = Math.round(relTop / sStep) % count;
      if (liveWorld !== e.activeIdx) {
        e.activeIdx = liveWorld;
        e.onActiveIdxChange(liveWorld);
      }
    }

    // 2. Critically-Damped 90-Degree Upright Dock Spring
    const diveGoal = e.isOpen ? 1.0 : 0.0;
    const acc = (diveGoal - e.dive) * 18.0 - e.diveVel * 8.5;
    e.diveVel += acc * dt;
    e.dive += e.diveVel * dt;
    if (Math.abs(diveGoal - e.dive) < 0.0005 && Math.abs(e.diveVel) < 0.0005) {
      e.dive = diveGoal;
      e.diveVel = 0;
    }
    const d01 = Math.max(0.0, Math.min(1.0, e.dive));

    // 3. Free-Space Inertial Orbit
    if (e.dragMode !== 'orbit') {
      if (Math.abs(e.orbitYawVel) > 0.005 || Math.abs(e.orbitPitchVel) > 0.005) {
        e.targetUserYaw += e.orbitYawVel * dt;
        const basePitchNow = (1 - d01) * (e.isMobile ? 0.56 : 0.58) + d01 * 0.04;
        e.targetUserPitchOff = Math.max(
          -1.46 - basePitchNow,
          Math.min(1.48 - basePitchNow, e.targetUserPitchOff + e.orbitPitchVel * dt),
        );
        const od = Math.pow(0.06, dt);
        e.orbitYawVel *= od;
        e.orbitPitchVel *= od;
      }
    }

    e.userYaw += (e.targetUserYaw - e.userYaw) * Math.min(1, dt * 8.5);
    e.userPitchOff += (e.targetUserPitchOff - e.userPitchOff) * Math.min(1, dt * 8.5);
    e.userDistOff += (e.targetUserDistOff - e.userDistOff) * Math.min(1, dt * 8.5);
    e.panX += (e.targetPanX - e.panX) * Math.min(1, dt * 8.5);
    e.panY += (e.targetPanY - e.panY) * Math.min(1, dt * 8.5);

    for (let i = 0; i < count && i < 7; i += 1) {
      const goal = i === e.activeIdx && instSpeed < 3.5 ? 1.0 : 0.0;
      e.liftHeights[i] += (goal - e.liftHeights[i]) * Math.min(1, dt * 8.0);
    }

    const vw = stage.clientWidth;
    const vh = stage.clientHeight;
    if (vw < 2 || vh < 2) return;
    const asp = vw / vh;
    const fov = e.isMobile ? 0.88 : 0.64;
    const proj = M4.persp(fov, asp, 0.1, 80.0);

    const baseDist = e.isMobile ? 14.8 * (1 - d01) + 13.4 * d01 : 9.0 * (1 - d01) + 10.2 * d01;
    const basePitch = e.isMobile ? 0.56 * (1 - d01) + 0.04 * d01 : 0.58 * (1 - d01) + 0.04 * d01;

    // Damped harmonic spring (omega = 6.2, zeta = 0.86) across all 7 choreography & exit unwind channels
    const halluActiveNow = hInt > 0.001;
    if (halluActiveNow) {
      e.hallucinationUnwinding = true;
    }
    if (halluActiveNow || e.hallucinationUnwinding) {
      const omega = 6.2;
      const zeta = 0.86;
      const kSpring = omega * omega;
      const kDamp = 2.0 * zeta * omega;

      const pose = halluActiveNow
        ? evaluateHallucinationChoreography(hState, basePitch)
        : { yaw: 0, pitch: 0, roll: 0, zoom: 0, wTiltX: 0, wYaw: 0, wRoll: 0 };

      e.hallucinationUnwindYawVel += ((pose.yaw - e.hallucinationUnwindYaw) * kSpring - e.hallucinationUnwindYawVel * kDamp) * dt;
      e.hallucinationUnwindYaw += e.hallucinationUnwindYawVel * dt;

      e.hallucinationUnwindPitchVel += ((pose.pitch - e.hallucinationUnwindPitch) * kSpring - e.hallucinationUnwindPitchVel * kDamp) * dt;
      e.hallucinationUnwindPitch += e.hallucinationUnwindPitchVel * dt;

      e.hallucinationUnwindRollVel += ((pose.roll - e.hallucinationUnwindRoll) * kSpring - e.hallucinationUnwindRollVel * kDamp) * dt;
      e.hallucinationUnwindRoll += e.hallucinationUnwindRollVel * dt;

      e.hallucinationUnwindZoomVel += ((pose.zoom - e.hallucinationUnwindZoom) * kSpring - e.hallucinationUnwindZoomVel * kDamp) * dt;
      e.hallucinationUnwindZoom += e.hallucinationUnwindZoomVel * dt;

      e.hallucinationUnwindWTiltXVel += ((pose.wTiltX - e.hallucinationUnwindWTiltX) * kSpring - e.hallucinationUnwindWTiltXVel * kDamp) * dt;
      e.hallucinationUnwindWTiltX += e.hallucinationUnwindWTiltXVel * dt;

      e.hallucinationUnwindWYawVel += ((pose.wYaw - e.hallucinationUnwindWYaw) * kSpring - e.hallucinationUnwindWYawVel * kDamp) * dt;
      e.hallucinationUnwindWYaw += e.hallucinationUnwindWYawVel * dt;

      e.hallucinationUnwindWRollVel += ((pose.wRoll - e.hallucinationUnwindWRoll) * kSpring - e.hallucinationUnwindWRollVel * kDamp) * dt;
      e.hallucinationUnwindWRoll += e.hallucinationUnwindWRollVel * dt;

      if (
        !halluActiveNow &&
        Math.abs(e.hallucinationUnwindYaw) < 0.0005 &&
        Math.abs(e.hallucinationUnwindYawVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindPitch) < 0.0005 &&
        Math.abs(e.hallucinationUnwindPitchVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindRoll) < 0.0005 &&
        Math.abs(e.hallucinationUnwindRollVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindZoom) < 0.0005 &&
        Math.abs(e.hallucinationUnwindZoomVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWTiltX) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWTiltXVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWYaw) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWYawVel) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWRoll) < 0.0005 &&
        Math.abs(e.hallucinationUnwindWRollVel) < 0.0005
      ) {
        e.hallucinationUnwindYaw = 0;
        e.hallucinationUnwindYawVel = 0;
        e.hallucinationUnwindPitch = 0;
        e.hallucinationUnwindPitchVel = 0;
        e.hallucinationUnwindRoll = 0;
        e.hallucinationUnwindRollVel = 0;
        e.hallucinationUnwindZoom = 0;
        e.hallucinationUnwindZoomVel = 0;
        e.hallucinationUnwindWTiltX = 0;
        e.hallucinationUnwindWTiltXVel = 0;
        e.hallucinationUnwindWYaw = 0;
        e.hallucinationUnwindWYawVel = 0;
        e.hallucinationUnwindWRoll = 0;
        e.hallucinationUnwindWRollVel = 0;
        e.hallucinationUnwinding = false;
      }
    }

    const swoopArc = Math.sin(d01 * Math.PI);
    const wheelTiltX = d01 * (Math.PI * 0.5) - swoopArc * 0.10 + e.hallucinationUnwindWTiltX;
    const wheelGroupYaw = swoopArc * 0.28 * e.switchDir + e.hallucinationUnwindWYaw;
    const wheelGroupRoll = swoopArc * 0.12 * e.switchDir + e.hallucinationUnwindWRoll;
    const halluBreathY = halluActiveNow ? hState.bass * 0.09 * hInt * hMotionScale : 0.0;
    const wheelShiftY = (e.isMobile ? -3.30 : -2.55) * d01 + Math.sin(t * 1.1) * 0.022 * (1.0 - d01) + halluBreathY;
    const wheelShiftZ = -0.38 * swoopArc;
    const wheelGroupMat = M4.trs(0, wheelShiftY, wheelShiftZ, wheelTiltX, wheelGroupYaw, wheelGroupRoll, 1, 1, 1);

    let introYawOff = 0.0;
    let introPitchTarget: number | null = null;
    let introDistAdd = 0.0;
    let introRoll = 0.0;
    if (e.introActive) {
      e.introElapsed += dt;
      const p = Math.min(1.0, e.introElapsed / 2.75);
      const ease = 1.0 - Math.pow(1.0 - p, 3.4);
      introYawOff = -(1.0 - ease) * (Math.PI * 1.22);
      introPitchTarget = -1.18 * (1.0 - ease) + basePitch * ease;
      introDistAdd = (1.0 - ease) * 1.9 - Math.sin(p * Math.PI) * 0.85;
      introRoll = Math.sin(p * Math.PI) * 0.13;
      if (p >= 1.0) e.introActive = false;
    }

    const minDist = (halluActiveNow || e.hallucinationUnwinding) && e.isMobile ? 5.8 : 3.2;
    const curDist = Math.max(minDist, Math.min(24.0, baseDist + e.userDistOff + introDistAdd + e.hallucinationUnwindZoom));
    const minPitch = halluActiveNow ? -1.05 : -1.46;
    const curPitch =
      introPitchTarget !== null
        ? Math.max(-1.46, Math.min(1.48, introPitchTarget))
        : Math.max(minPitch, Math.min(1.48, basePitch + e.userPitchOff + e.hallucinationUnwindPitch));
    const curYaw = e.userYaw + introYawOff + e.hallucinationUnwindYaw;
    lastCurYaw = curYaw;
    lastCurPitch = curPitch;

    const lookX = e.panX;
    const lookY = (e.isMobile ? 0.10 + d01 * 1.05 : 0.15 + d01 * 1.10) + e.panY;
    const cam: [number, number, number] = [
      lookX + Math.sin(curYaw) * Math.cos(curPitch) * curDist,
      lookY + Math.sin(curPitch) * curDist,
      Math.cos(curYaw) * Math.cos(curPitch) * curDist,
    ];
    const view = M4.lookAtRoll(cam, [lookX, lookY, 0], curYaw, e.diveVel * 0.03 + introRoll + e.hallucinationUnwindRoll);
    const vp = M4.mul(proj, view);
    const wheelVP = M4.mul(vp, wheelGroupMat);
    e.lastInvWheelVP = M4.inv(wheelVP);

    // Spacetime Gravitational Mass & Elastic Frame-Dragging Inertia Spring
    const reducedMotion = prefersReducedMotion();
    const targetTwist = reducedMotion
      ? 0.0
      : Math.tanh(signedVel * 0.055) * (0.48 + 0.52 * spinIntensity) * (1.0 - 0.25 * d01) * 1.95;
    const twistAcc = (targetTwist - e.spacetimeTwist) * 32.0 - e.spacetimeTwistVel * 4.8;
    e.spacetimeTwistVel += twistAcc * dt;
    e.spacetimeTwist += e.spacetimeTwistVel * dt;
    if (Math.abs(targetTwist) < 0.001 && Math.abs(e.spacetimeTwist) < 0.001 && Math.abs(e.spacetimeTwistVel) < 0.001) {
      e.spacetimeTwist = 0.0;
      e.spacetimeTwistVel = 0.0;
    }
    const targetMass = reducedMotion
      ? 0.0
      : Math.min(1.5, 0.35 + 0.95 * spinIntensity + 0.22 * d01 + Math.min(0.18, Math.abs(e.diveVel) * 0.12));
    e.spacetimeMass += (targetMass - e.spacetimeMass) * (1.0 - Math.exp(-8.5 * dt));
    e.spacetimePhase = wrappedWheelAngle;

    const cUv = projectToGlUv([0, 0, 0], wheelVP);
    const xUv = projectToGlUv([2.95, 0, 0], wheelVP);
    const zUv = projectToGlUv([0, 0, 2.95], wheelVP);
    const wheelCenterU = cUv ? cUv[0] : 0.5;
    const wheelCenterV = cUv ? cUv[1] : 0.5;
    let wheelRadiusUv = 0.28;
    if (cUv) {
      const rX = xUv ? Math.hypot((xUv[0] - cUv[0]) * asp, xUv[1] - cUv[1]) : 0.0;
      const rZ = zUv ? Math.hypot((zUv[0] - cUv[0]) * asp, zUv[1] - cUv[1]) : 0.0;
      const rMax = Math.max(rX, rZ);
      if (rMax > 0.02) wheelRadiusUv = Math.max(0.08, Math.min(1.45, rMax));
    }

    const activeVis = resolveWorldVisual(e.slices[e.activeIdx]?.id ?? 'watch', e.activeIdx);
    const slots = layouts.getLayouts()[e.activeIdx] ?? [];

    // Smooth ornament & center hub-gear dissolve strictly gated by hallucination intensity
    const ornamentRaw = Math.max(0.0, 1.0 - Math.min(1.0, hInt * 1.4));
    const ornamentVis = ornamentRaw * ornamentRaw * (3.0 - 2.0 * ornamentRaw);
    const ornamentDropY = ornamentVis < 0.999 ? -0.26 * (1.0 - ornamentVis) : 0.0;
    const hubScale = 1.02 * ornamentVis;
    const hubModel = M4.mul(
      wheelGroupMat,
      M4.trs(0, 0.02 + ornamentDropY, 0, 0, e.hubGearAngle, 0, hubScale, hubScale, hubScale),
    );

    const morphModel = M4.mul(
      wheelGroupMat,
      M4.trs(0, 0, 0, 0, e.wheelAngle, 0, morphScale, morphScale, morphScale),
    );

    const headFrame = hInt > 0.001 ? (hState.headFrame ?? null) : null;
    let collarModel: Float32Array | null = null;
    if (headFrame && headFrame.rise > 0.002 && res.hasGpuAsset('headCollar')) {
      const cRise = headFrame.rise;
      const cScale = 0.55 + 0.45 * cRise;
      const cDropY = -0.55 * (1.0 - cRise);
      collarModel = M4.mul(
        wheelGroupMat,
        M4.trs(0, cDropY, 0, 0, e.wheelAngle * 0.25, 0, cScale, cScale, cScale),
      );
    }

    const nDraw = Math.min(7, count);
    for (let i = 0; i < nDraw; i += 1) {
      const ang = e.wheelAngle + i * sStep;
      const lift = e.liftHeights[i] * (0.34 + d01 * 0.16);
      const hov = e.hoverWedge === i ? 1.0 : 0.0;
      wedgeModels[i] = M4.mul(
        wheelGroupMat,
        M4.trs(0, lift + hov * 0.04, 0, 0, ang, 0, morphScale, morphScale, morphScale),
      );

      const cx = Math.sin(ang) * 1.84;
      const cz = Math.cos(ang) * 1.84;
      const wm = wedgeModels[i];
      const wx = wm[0] * cx + wm[8] * cz + wm[12];
      const wy = wm[1] * cx + wm[9] * cz + wm[13];
      const wz = wm[2] * cx + wm[10] * cz + wm[14];
      wedgeDepths[i] = view[2] * wx + view[6] * wy + view[10] * wz + view[14];

      const bob = Math.sin(t * 2.0 + i * 1.1) * 0.028 + e.liftHeights[i] * 0.05;
      const artScale = (1.16 + e.liftHeights[i] * (0.14 + d01 * 0.12) + hov * 0.06) * ornamentVis;
      const artCounterX = -d01 * (Math.PI * 0.48);
      const glassClearanceY = d01 * (0.58 + e.liftHeights[i] * 0.12);
      artModels[i] = M4.mul(
        wheelGroupMat,
        M4.trs(
          cx,
          0.14 + lift + bob + glassClearanceY + ornamentDropY,
          cz,
          artCounterX,
          Math.sin(t * 0.7 + i) * 0.12,
          0,
          artScale,
          artScale,
          artScale,
        ),
      );
    }
    wedgeOrder.length = nDraw;
    for (let i = 0; i < nDraw; i += 1) wedgeOrder[i] = i;
    wedgeOrder.sort((a, b) => wedgeDepths[a] - wedgeDepths[b]);

    const renderBackdropAndCore = (vpW: number, vpH: number, isFboPass: boolean) => {
      gl.viewport(0, 0, vpW, vpH);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);

      // CRITICAL FIX #2: depthMask MUST be true before gl.clear(DEPTH_BUFFER_BIT)
      gl.depthMask(true);
      if (!isFboPass && (e.isOverlay || hInt > 0.001)) {
        gl.clearColor(0.0, 0.0, 0.0, 0.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      } else {
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.depthMask(false);

      // In Dynamic Island overlay main pass, skip BG_FS so .nl-gta-wheel-overlay provides the single clean backdrop
      if (!e.isOverlay || isFboPass) {
        gl.useProgram(res.progBg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, backdrop.bgTex);
        gl.uniform1i(res.locBg.uBgTex, 0);
        gl.uniform1f(res.locBg.uBgEnabled, e.bgEnabled ? 1.0 : 0.0);
        gl.uniform1f(res.locBg.uBgExposure, e.bgExposure);
        gl.uniform1f(res.locBg.uBgAspect, e.bgAspect);
        gl.uniform1f(res.locBg.uViewAspect, asp);
        gl.uniform1f(res.locBg.uYaw, curYaw);
        gl.uniform1f(res.locBg.uPitch, curPitch);
        gl.uniform1f(res.locBg.uOverlayAlpha, 1.0);
        gl.uniform2f(res.locBg.uWheelCenter, wheelCenterU, wheelCenterV);
        gl.uniform1f(res.locBg.uWheelRadius, wheelRadiusUv);
        gl.uniform1f(res.locBg.uWheelAngle, e.spacetimePhase);
        gl.uniform1f(res.locBg.uDragTwist, e.spacetimeTwist);
        gl.uniform1f(res.locBg.uMassPulse, e.spacetimeMass);
        gl.uniform1f(res.locBg.uTime, t);
        gl.uniform1f(res.locBg.uHallucination, hInt);
        gl.uniform1f(res.locBg.uBass, hState.bass);
        gl.uniform1f(res.locBg.uMid, hState.mid);
        gl.uniform1f(res.locBg.uHigh, hState.high);
        gl.uniform1f(res.locBg.uDropPulse, effectiveDropPulse);
        gl.uniform1f(res.locBg.uHueShift, hState.hueShift);
        gl.uniform1f(res.locBg.uIsFboPass, isFboPass ? 1.0 : 0.0);
        gl.bindVertexArray(res.emptyVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.enable(gl.DEPTH_TEST);

      gl.useProgram(res.progFloor);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      gl.bindVertexArray(res.floorVao);
      gl.uniformMatrix4fv(res.locFloor.uVP, false, wheelVP);
      gl.uniform1f(res.locFloor.uTime, t);
      gl.uniform1f(res.locFloor.uSpeed, instSpeed);
      gl.uniform1f(res.locFloor.uWheelAngle, wrappedWheelAngle);
      gl.uniform1f(res.locFloor.uSpinIntensity, spinIntensity);
      gl.uniform3fv(res.locFloor.uActiveRgb, activeVis.rgb);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      // CRITICAL FIX #1: Unbind refractTex from TEXTURE1 before drawing progMain into refractFbo
      gl.useProgram(res.progMain);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform1i(res.locMain.uSceneTex, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, backdrop.bgTex);
      gl.uniform1i(res.locMain.uBgTex, 0);
      gl.uniform1f(res.locMain.uBgEnabled, e.bgEnabled ? 1.0 : 0.0);
      gl.uniform1f(res.locMain.uBgExposure, e.bgExposure);
      gl.uniform1f(res.locMain.uWheelAngle, wrappedWheelAngle);
      gl.uniform1f(res.locMain.uSpinIntensity, spinIntensity);
      gl.uniform1f(res.locMain.uHallucination, hInt);
      gl.uniform1f(res.locMain.uBass, hState.bass);
      gl.uniform1f(res.locMain.uMid, hState.mid);
      gl.uniform1f(res.locMain.uHigh, hState.high);
      gl.uniform1f(res.locMain.uDropPulse, effectiveDropPulse);
      gl.uniform1f(res.locMain.uHueShift, hState.hueShift);

      if (activeMorphKey) {
        drawAsset(
          activeMorphKey,
          morphModel,
          view,
          vp,
          proj,
          cam,
          0.65 + hState.energy * 0.35,
          0.0,
          ZERO3,
          DEFAULT_SIGMA,
          false,
          0,
          t,
          0.0,
          hState.hueShift,
        );
      } else {
        if (ornamentVis > 0.01) {
          drawAsset('hub', hubModel, view, vp, proj, cam, 0.25 + Math.min(0.6, instSpeed * 0.04), 0.0, ZERO3, DEFAULT_SIGMA, false, 0, t);
        }
        for (let i = 0; i < nDraw; i += 1) {
          const hov = e.hoverWedge === i ? 1.0 : 0.0;
          const vis = resolveWorldVisual(e.slices[i]?.id ?? 'watch', i);
          drawAsset('wedge', wedgeModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, false, 0, t, 0.0, (i / nDraw) * TAU);
          if (ornamentVis > 0.01) {
            drawAsset(vis.artKey, artModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, false, 0, t);
          }
        }
      }
      if (collarModel) {
        drawAsset(
          'headCollar',
          collarModel,
          view,
          vp,
          proj,
          cam,
          0.65 + hState.energy * 0.35,
          0.0,
          ZERO3,
          DEFAULT_SIGMA,
          false,
          0,
          t,
          0.0,
          hState.hueShift,
        );
      }
      if (d01 > 0.02) {
        for (const s of slots) {
          const slide = Math.min(1.0, Math.max(0.0, (d01 - s.k * 0.03) * 1.45));
          if (slide <= 0.01) continue;
          const rCur = 2.46 + (s.barR - 2.46) * slide;
          const kx = Math.sin(s.arcAng) * rCur;
          const kz = Math.cos(s.arcAng) * rCur;
          const isHot = e.hoverSlot === s.k ? 1.0 : 0.0;
          const km = M4.trs(kx, 0.02 + isHot * 0.09, kz, 0, s.arcAng + Math.PI * 0.5, 0, 0.90 * slide, 0.90 * slide, 0.90 * slide);
          drawAsset('dockKey', M4.mul(wheelGroupMat, km), view, vp, proj, cam, isHot, isHot, s.pal.rgb, s.pal.sigma, false, 0, t);
        }
      }
    };

    // Pass 1: Offscreen Refraction FBO (0.75x)
    const fboSize = res.getFboSize();
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.refractFbo);
    renderBackdropAndCore(fboSize.w, fboSize.h, true);

    // Pass 2: Main Canvas 1.0x MSAA
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    renderBackdropAndCore(canvas.width, canvas.height, false);

    // Pass 2.5: Recalibrated Center 3D Head Billboard (single hardware Z-writing pass)
    if (headFrame && headFrame.rise > 0.002) {
      const rise = headFrame.rise;
      const riseScale = 0.62 + 0.38 * rise;
      const beatScale = 1.0 + hState.bass * 0.045 + effectiveDropPulse * 0.09;
      const quadW = 2.25 * riseScale * beatScale * headFrame.scaleMult;
      const quadH = 2.25 * riseScale * beatScale * headFrame.scaleMult;
      const localY = 1.08 - 1.15 * (1.0 - rise);
      const headAlpha = Math.min(1.0, rise * Math.min(1.0, hInt * 1.25));
      const clipY = -0.10 * (1.0 - rise) - 0.14 * rise;

      const pNx = wheelGroupMat[4];
      const pNy = wheelGroupMat[5];
      const pNz = wheelGroupMat[6];
      const invPLen = 1.0 / (Math.hypot(pNx, pNy, pNz) || 1.0);
      const normX = pNx * invPLen;
      const normY = pNy * invPLen;
      const normZ = pNz * invPLen;

      const centerX = pNx * localY + wheelGroupMat[12];
      const centerY = pNy * localY + wheelGroupMat[13];
      const centerZ = pNz * localY + wheelGroupMat[14];

      const camRightX = view[0];
      const camRightY = view[4];
      const camRightZ = view[8];
      const camUpX = view[1];
      const camUpY = view[5];
      const camUpZ = view[9];

      if (headFrame.texA && headFrame.texB) {
        gl.useProgram(res.progHead);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, headFrame.texA);
        gl.uniform1i(res.locHead.uAtlasA, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, headFrame.texB);
        gl.uniform1i(res.locHead.uAtlasB, 1);

        gl.uniformMatrix4fv(res.locHead.uVP, false, vp);
        gl.uniform3f(res.locHead.uCenterWorld, centerX, centerY, centerZ);
        gl.uniform3f(res.locHead.uCamRight, camRightX, camRightY, camRightZ);
        gl.uniform3f(res.locHead.uCamUp, camUpX, camUpY, camUpZ);
        gl.uniform2f(res.locHead.uSize, quadW, quadH);
        gl.uniform3f(res.locHead.uPortalOrigin, wheelGroupMat[12], wheelGroupMat[13], wheelGroupMat[14]);
        gl.uniform3f(res.locHead.uPortalNormal, normX, normY, normZ);
        gl.uniform4f(res.locHead.uRectA, headFrame.rectA[0], headFrame.rectA[1], headFrame.rectA[2], headFrame.rectA[3]);
        gl.uniform4f(res.locHead.uRectB, headFrame.rectB[0], headFrame.rectB[1], headFrame.rectB[2], headFrame.rectB[3]);
        gl.uniform1f(res.locHead.uBlend, headFrame.blend);
        gl.uniform1f(res.locHead.uAlpha, headAlpha);
        gl.uniform1f(res.locHead.uClipY, clipY);
        gl.uniform1f(res.locHead.uTime, t);
        gl.uniform1f(res.locHead.uHallucination, hInt);
        gl.uniform1f(res.locHead.uBass, hState.bass);
        gl.uniform1f(res.locHead.uDropPulse, effectiveDropPulse);
        gl.uniform1f(res.locHead.uHueShift, hState.hueShift);
        gl.uniform1f(res.locHead.uEffectMixA, headFrame.effectModeA);
        gl.uniform1f(res.locHead.uEffectMixB, headFrame.effectModeB);
        gl.uniform1f(res.locHead.uBurst, headFrame.burst);

        gl.bindVertexArray(res.headQuadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
      } else if (headFrame.syncDomFallback) {
        const cProj = M4.project([centerX, centerY, centerZ], vp, vw, vh);
        const topProj = M4.project(
          [centerX + camUpX * quadH * 0.5, centerY + camUpY * quadH * 0.5, centerZ + camUpZ * quadH * 0.5],
          vp,
          vw,
          vh,
        );
        const botProj = M4.project(
          [centerX - camUpX * quadH * 0.5, centerY - camUpY * quadH * 0.5, centerZ - camUpZ * quadH * 0.5],
          vp,
          vw,
          vh,
        );
        const portalProj = M4.project(
          [pNx * clipY + wheelGroupMat[12], pNy * clipY + wheelGroupMat[13], pNz * clipY + wheelGroupMat[14]],
          vp,
          vw,
          vh,
        );
        if (cProj && topProj && botProj) {
          const pxH = Math.abs(botProj.y - topProj.y);
          const clipBottomPct = portalProj
            ? Math.max(0, Math.min(100, ((botProj.y - portalProj.y) / Math.max(1, pxH)) * 100))
            : 0;
          headFrame.syncDomFallback(cProj.x, cProj.y, pxH, pxH, headAlpha, clipBottomPct);
        }
      }
    }

    // Pass 3: Dual-Pass Photorealistic Borosilicate Optical Crystal Glass
    gl.useProgram(res.progMain);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, res.refractTex);
    gl.uniform1i(res.locMain.uSceneTex, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, backdrop.bgTex);
    gl.uniform1i(res.locMain.uBgTex, 0);
    gl.uniform2f(res.locMain.uInvRes, 1.0 / canvas.width, 1.0 / canvas.height);
    gl.uniform1f(res.locMain.uBgEnabled, e.bgEnabled ? 1.0 : 0.0);
    gl.uniform1f(res.locMain.uBgExposure, e.bgExposure);
    gl.uniform1f(res.locMain.uWheelAngle, wrappedWheelAngle);
    gl.uniform1f(res.locMain.uSpinIntensity, spinIntensity);
    gl.uniform1f(res.locMain.uHallucination, hInt);
    gl.uniform1f(res.locMain.uBass, hState.bass);
    gl.uniform1f(res.locMain.uMid, hState.mid);
    gl.uniform1f(res.locMain.uHigh, hState.high);
    gl.uniform1f(res.locMain.uDropPulse, effectiveDropPulse);
    gl.uniform1f(res.locMain.uHueShift, hState.hueShift);

    gl.enable(gl.CULL_FACE);

    // Pass 3A: Back-Faces (TIR)
    gl.cullFace(gl.FRONT);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (activeMorphKey) {
      drawAsset(
        activeMorphKey,
        morphModel,
        view,
        vp,
        proj,
        cam,
        0.65 + hState.energy * 0.35,
        0.0,
        ZERO3,
        DEFAULT_SIGMA,
        true,
        0,
        t,
        1.0,
        hState.hueShift,
      );
    } else {
      for (let oi = 0; oi < nDraw; oi += 1) {
        const i = wedgeOrder[oi];
        const hov = e.hoverWedge === i ? 1.0 : 0.0;
        const vis = resolveWorldVisual(e.slices[i]?.id ?? 'watch', i);
        drawAsset('wedge', wedgeModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, true, 0, t, 1.0, (i / nDraw) * TAU);
        if (ornamentVis > 0.01) {
          drawAsset(vis.artKey, artModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, true, 0, t, 1.0);
        }
      }
    }
    if (collarModel) {
      drawAsset(
        'headCollar',
        collarModel,
        view,
        vp,
        proj,
        cam,
        0.65 + hState.energy * 0.35,
        0.0,
        ZERO3,
        DEFAULT_SIGMA,
        true,
        0,
        t,
        1.0,
        hState.hueShift,
      );
    }
    if (d01 > 0.02) {
      for (const s of slots) {
        const slide = Math.min(1.0, Math.max(0.0, (d01 - s.k * 0.03) * 1.45));
        if (slide <= 0.01) continue;
        const rCur = 2.46 + (s.barR - 2.46) * slide;
        const kx = Math.sin(s.arcAng) * rCur;
        const kz = Math.cos(s.arcAng) * rCur;
        const isHot = e.hoverSlot === s.k ? 1.0 : 0.0;
        const km = M4.trs(kx, 0.02 + isHot * 0.09, kz, 0, s.arcAng + Math.PI * 0.5, 0, 0.90 * slide, 0.90 * slide, 0.90 * slide);
        drawAsset('dockKey', M4.mul(wheelGroupMat, km), view, vp, proj, cam, isHot, isHot, s.pal.rgb, s.pal.sigma, true, 0, t, slide);
      }
    }

    // Pass 3B: Front-Faces (Snell + 3-Tap Dispersion + Beer-Lambert + GGX)
    gl.cullFace(gl.BACK);
    gl.depthMask(true);
    if (hInt > 0.001) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.disable(gl.BLEND);
    }
    if (activeMorphKey) {
      drawAsset(
        activeMorphKey,
        morphModel,
        view,
        vp,
        proj,
        cam,
        0.65 + hState.energy * 0.35,
        0.0,
        ZERO3,
        DEFAULT_SIGMA,
        true,
        1,
        t,
        1.0,
        hState.hueShift,
      );
    } else {
      for (let oi = 0; oi < nDraw; oi += 1) {
        const i = wedgeOrder[oi];
        const hov = e.hoverWedge === i ? 1.0 : 0.0;
        const vis = resolveWorldVisual(e.slices[i]?.id ?? 'watch', i);
        drawAsset('wedge', wedgeModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, true, 1, t, 1.0, (i / nDraw) * TAU);
        if (ornamentVis > 0.01) {
          drawAsset(vis.artKey, artModels[i], view, vp, proj, cam, e.liftHeights[i], hov, ZERO3, DEFAULT_SIGMA, true, 1, t, 1.0);
        }
      }
    }
    if (collarModel) {
      drawAsset(
        'headCollar',
        collarModel,
        view,
        vp,
        proj,
        cam,
        0.65 + hState.energy * 0.35,
        0.0,
        ZERO3,
        DEFAULT_SIGMA,
        true,
        1,
        t,
        1.0,
        hState.hueShift,
      );
    }
    if (hInt > 0.001) {
      gl.disable(gl.BLEND);
    }
    if (d01 > 0.02) {
      for (const s of slots) {
        const slide = Math.min(1.0, Math.max(0.0, (d01 - s.k * 0.03) * 1.45));
        if (slide <= 0.01) continue;
        const rCur = 2.46 + (s.barR - 2.46) * slide;
        const kx = Math.sin(s.arcAng) * rCur;
        const kz = Math.cos(s.arcAng) * rCur;
        const isHot = e.hoverSlot === s.k ? 1.0 : 0.0;
        const km = M4.trs(kx, 0.02 + isHot * 0.09, kz, 0, s.arcAng + Math.PI * 0.5, 0, 0.90 * slide, 0.90 * slide, 0.90 * slide);
        drawAsset('dockKey', M4.mul(wheelGroupMat, km), view, vp, proj, cam, isHot, isHot, s.pal.rgb, s.pal.sigma, true, 1, t, slide);
      }
    }
    gl.disable(gl.CULL_FACE);

    // Unbind refractTex immediately after Pass 3
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);

    // Pass 4: Fast-Spin 3D Volumetric Wrapping Orbital Light-Trail Ribbon (Depth-Tested behind Head)
    if (spinIntensity > 0.004) {
      gl.useProgram(res.progVortex);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.uniformMatrix4fv(res.locVortex.uModel, false, wheelGroupMat);
      gl.uniformMatrix4fv(res.locVortex.uVP, false, vp);
      gl.uniform1f(res.locVortex.uTime, t);
      gl.uniform1f(res.locVortex.uWheelAngle, wrappedWheelAngle);
      gl.uniform1f(res.locVortex.uSpinIntensity, spinIntensity);
      gl.uniform1f(res.locVortex.uSpinDir, e.lastSpinDir);
      gl.uniform3fv(res.locVortex.uActiveRgb, activeVis.rgb);
      gl.bindVertexArray(res.vortexMesh.vao);
      gl.drawElements(gl.TRIANGLES, res.vortexMesh.count, gl.UNSIGNED_SHORT, 0);
    }

    // Pass 5: Hollow Borosilicate Conduits + Non-Overlapping Bespoke SVG Spirit Cards
    if (d01 > 0.05) {
      gl.useProgram(res.progTube);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniformMatrix4fv(res.locTube.uModel, false, wheelGroupMat);
      gl.uniformMatrix4fv(res.locTube.uVP, false, vp);
      gl.uniform3fv(res.locTube.uCam, cam);
      gl.uniform1f(res.locTube.uTime, t);

      const cardW = e.isMobile ? 148 : 182;
      const cardH = e.isMobile ? 88 : 108;
      const gapX = e.isMobile ? 8 : 12;
      const gapY = e.isMobile ? 8 : 10;
      const padX = Math.ceil(cardW * 0.5) + (e.isMobile ? 10 : 20);
      const minTopY = e.isMobile ? 116 : 128;
      const minCy = minTopY + cardH;
      const rimTopProj = M4.project([0, 0, -3.06], wheelVP, vw, vh);
      const maxCy = Math.max(
        minCy + 12,
        Math.floor((rimTopProj?.y ?? vh - (e.isMobile ? 160 : 140)) - 12),
      );

      const projected: ProjectedCardBox[] = [];

      for (const s of slots) {
        const prog = Math.min(1.0, Math.max(0.0, (d01 - 0.14 - s.k * 0.035) * 1.65));
        const el = cardElsRef.current[s.k];
        if (prog <= 0.02) {
          if (el) {
            el.style.display = 'none';
            if (el.getAttribute('data-settled') === 'true') el.setAttribute('data-settled', 'false');
            if (el.dataset.settledTx !== undefined) delete el.dataset.settledTx;
            if (el.dataset.settledTy !== undefined) delete el.dataset.settledTy;
          }
          continue;
        }
        const isHot = e.hoverSlot === s.k ? 1.0 : 0.0;
        const dim = e.hoverSlot !== -1 && e.hoverSlot !== s.k ? 0.36 : 1.0;
        gl.uniform3fv(res.locTube.uColor, s.pal.rgb);
        gl.uniform1f(res.locTube.uProgress, prog);
        gl.uniform1f(res.locTube.uHot, isHot);
        gl.uniform1f(res.locTube.uDim, dim);
        gl.bindVertexArray(s.tube.vao);
        gl.drawElements(gl.TRIANGLES, s.tube.count, gl.UNSIGNED_SHORT, 0);

        if (el) {
          const p2 = M4.project(s.cardPos, wheelVP, vw, vh);
          if (p2 && prog > 0.58) {
            const fade = Math.min(1.0, (prog - 0.58) / 0.42);
            const cx = Math.max(padX, Math.min(vw - padX, p2.x));
            const cy = Math.max(minCy, Math.min(maxCy, p2.y));
            projected.push({ k: s.k, el, cx, cy, fade });
          } else {
            el.style.display = 'none';
            if (el.getAttribute('data-settled') === 'true') el.setAttribute('data-settled', 'false');
            if (el.dataset.settledTx !== undefined) delete el.dataset.settledTx;
            if (el.dataset.settledTy !== undefined) delete el.dataset.settledTy;
          }
        }
      }

      // 6-pass iterative screen-space collision solver so bespoke SVG cards never overlap
      if (projected.length > 1) {
        projected.sort((a, b) => (a.cy !== b.cy ? a.cy - b.cy : a.cx - b.cx));
        for (let pass = 0; pass < 6; pass += 1) {
          let moved = false;
          for (let i = 0; i < projected.length; i += 1) {
            for (let j = i + 1; j < projected.length; j += 1) {
              const a = projected[i];
              const b = projected[j];
              const ox = cardW + gapX - Math.abs(b.cx - a.cx);
              const oy = cardH + gapY - Math.abs(b.cy - a.cy);
              if (ox > 0 && oy > 0) {
                moved = true;
                if (ox * 0.72 < oy) {
                  const dir = b.cx >= a.cx ? 1 : -1;
                  const shift = ox * 0.52;
                  a.cx = Math.max(padX, Math.min(vw - padX, a.cx - dir * shift));
                  b.cx = Math.max(padX, Math.min(vw - padX, b.cx + dir * shift));
                } else {
                  if (b.cy + oy <= maxCy) {
                    b.cy += oy;
                  } else {
                    const shift = oy * 0.52;
                    a.cy = Math.max(minCy, Math.min(maxCy, a.cy - shift));
                    b.cy = Math.max(minCy, Math.min(maxCy, b.cy + shift));
                  }
                }
              }
            }
          }
          if (!moved) break;
        }
      }

      const settled =
        d01 > 0.96 &&
        Math.abs(e.diveVel) < 0.02 &&
        Math.abs(e.wheelVel) < 0.05 &&
        e.dragMode === null;
      for (const box of projected) {
        let tx: string;
        let ty: string;
        if (settled) {
          const rx = Math.round(box.cx);
          const ry = Math.round(box.cy);
          const prevTx = box.el.dataset.settledTx !== undefined ? Number(box.el.dataset.settledTx) : null;
          const prevTy = box.el.dataset.settledTy !== undefined ? Number(box.el.dataset.settledTy) : null;
          const nextTx = prevTx === null || Math.abs(rx - prevTx) >= 2 ? rx : prevTx;
          const nextTy = prevTy === null || Math.abs(ry - prevTy) >= 2 ? ry : prevTy;
          if (prevTx !== nextTx) box.el.dataset.settledTx = String(nextTx);
          if (prevTy !== nextTy) box.el.dataset.settledTy = String(nextTy);
          tx = `${nextTx}px`;
          ty = `${nextTy}px`;
        } else {
          if (box.el.dataset.settledTx !== undefined) delete box.el.dataset.settledTx;
          if (box.el.dataset.settledTy !== undefined) delete box.el.dataset.settledTy;
          tx = `${box.cx.toFixed(1)}px`;
          ty = `${box.cy.toFixed(1)}px`;
        }
        const op = settled && box.fade > 0.96 ? '1' : box.fade.toFixed(2);
        const sc = settled && box.fade > 0.96 ? '1' : (0.88 + 0.12 * box.fade).toFixed(3);
        if (box.el.style.display !== 'flex') box.el.style.display = 'flex';
        if (box.el.style.getPropertyValue('--tx') !== tx) box.el.style.setProperty('--tx', tx);
        if (box.el.style.getPropertyValue('--ty') !== ty) box.el.style.setProperty('--ty', ty);
        if (box.el.style.opacity !== op) box.el.style.opacity = op;
        if (box.el.style.getPropertyValue('--s') !== sc) box.el.style.setProperty('--s', sc);
        const settledVal = settled ? 'true' : 'false';
        if (box.el.getAttribute('data-settled') !== settledVal) {
          box.el.setAttribute('data-settled', settledVal);
        }
      }
    } else {
      for (const el of cardElsRef.current) {
        if (el) {
          el.style.display = 'none';
          if (el.getAttribute('data-settled') === 'true') el.setAttribute('data-settled', 'false');
          if (el.dataset.settledTx !== undefined) delete el.dataset.settledTx;
          if (el.dataset.settledTy !== undefined) delete el.dataset.settledTy;
        }
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
