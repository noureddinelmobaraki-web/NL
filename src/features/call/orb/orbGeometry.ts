/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import type { CallOrbEntityMode } from '../callTypes';

export interface OrbTargetGeometry {
  halfW: number;
  halfH: number;
  cornerR: number;
  centerY: number;
  frameBlend: number;   // 0 = sphere / musical note, 1 = expanded media frame
  noteBlend: number;    // 0 = sphere / frame, 1 = 3D liquid-glass musical note ♪
  mercuryVis: number;   // 1 = show inner NL / voice mercury, 0 = hidden
  contentAlpha: number; // 1 = show DOM media frame (video/poetry/art), 0 = hidden
}

export function easeBirthCurve(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  const c1 = 1.45;
  const c3 = c1 + 1;
  return Math.min(1.06, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

export function stepSpring(
  cur: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): [number, number] {
  const force = (target - cur) * stiffness;
  const nextVel = (vel + force * dt) * Math.exp(-damping * dt);
  return [cur + nextVel * dt, nextVel];
}

export function computeTargetGeometry(params: {
  mode: CallOrbEntityMode;
  vw: number;
  vh: number;
  videoAspect: number;
  artAspect: number;
}): OrbTargetGeometry {
  const { mode, vw, vh, videoAspect, artAspect } = params;
  const bottomDockReserve = 116; // Clearance for live CallPage floating control pill
  const topReserve = 68;
  const availW = Math.max(240, vw - 40);
  const availH = Math.max(220, vh - bottomDockReserve - topReserve);
  const centerY = topReserve + availH * 0.47;

  if (mode === 'orb') {
    const r = Math.min(134, Math.max(92, Math.min(vw, vh) * 0.165));
    return {
      halfW: r,
      halfH: r,
      cornerR: r,
      centerY: Math.min(vh * 0.45, centerY),
      frameBlend: 0,
      noteBlend: 0,
      mercuryVis: 1,
      contentAlpha: 0,
    };
  }

  if (mode === 'audio') {
    // 3D Sculpted Liquid-Glass Musical Note (♪) — zero cover box, pure living glass
    const r = Math.min(156, Math.max(106, Math.min(vw, vh) * 0.19));
    return {
      halfW: r,
      halfH: r,
      cornerR: r,
      centerY: Math.min(vh * 0.42, centerY - 12),
      frameBlend: 0,
      noteBlend: 1,
      mercuryVis: 0,
      contentAlpha: 0,
    };
  }

  if (mode === 'video') {
    // Adaptive Video Frame: expands generously matching 16:9, 9:16, 1:1, or natural ratio
    const ratio = Math.min(Math.max(videoAspect || 16 / 9, 0.46), 2.35);
    const maxW = Math.min(availW * 0.92, 980);
    const maxH = Math.min(availH * 0.90, 680);
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    return {
      halfW: w * 0.5,
      halfH: h * 0.5,
      cornerR: Math.min(28, Math.min(w, h) * 0.12),
      centerY,
      frameBlend: 1,
      noteBlend: 0,
      mercuryVis: 0,
      contentAlpha: 1,
    };
  }

  if (mode === 'poetry') {
    // Ultra-Transparent Editorial Arabic Poetry Glass Window
    const w = Math.min(availW * 0.90, 560);
    const h = Math.min(availH * 0.72, 340);
    return {
      halfW: w * 0.5,
      halfH: h * 0.5,
      cornerR: 32,
      centerY,
      frameBlend: 1,
      noteBlend: 0,
      mercuryVis: 0,
      contentAlpha: 1,
    };
  }

  // 'art' — Adaptive Painting / Artwork Window
  const ratio = Math.min(Math.max(artAspect || 1.25, 0.55), 2.1);
  const maxW = Math.min(availW * 0.88, 780);
  const maxH = Math.min(availH * 0.86, 580);
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return {
    halfW: w * 0.5,
    halfH: h * 0.5,
    cornerR: 28,
    centerY,
    frameBlend: 1,
    noteBlend: 0,
    mercuryVis: 0,
    contentAlpha: 1,
  };
}
