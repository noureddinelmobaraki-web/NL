/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Procedural 3D SAQL Bust Collar / Neck Socket (`headCollar`) for Hallucination Mode v5.1:
 * Parametric patches P(u, v) + central-difference normals (h = 1e-5, N = normalize(du x dv)),
 * quantized into the exact PackedAsset Int16/Int8/Uint16 contract (nv <= 3500, nt <= 4500).
 * - Submesh 1 (mk 2): Mirror-Chrome beveled neck socket cup (r = 0.62..0.76, y = -0.18..+0.34)
 * - Submesh 2 (mk 4): 12 flared Borosilicate Crystal calyx petals (r = 0.72..1.01, y = -0.14..+0.26)
 * - Submesh 3 (mk 6): Neon Plasma energy rim torus (r = 0.71, tube = 0.028, y = +0.28)
 * - Submesh 4 (mk 1): Dark Gunmetal beveled underside cap (y = -0.18..-0.24)
 */

import type { PackedAsset, PackedSubMesh } from '../wheel3dTypes';

export const HEAD_COLLAR_ASSET_KEY = 'headCollar';

type Vec3 = [number, number, number];
type PatchFn = (u: number, v: number) => Vec3;

const TAU = Math.PI * 2;
const H_DIFF = 1e-5;

function bufToB64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x4000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return btoa(bin);
}

function evalNormal(fn: PatchFn, u: number, v: number): Vec3 {
  const u0 = Math.max(0, u - H_DIFF);
  const u1 = Math.min(1, u + H_DIFF);
  const v0 = Math.max(0, v - H_DIFF);
  const v1 = Math.min(1, v + H_DIFF);
  const pu0 = fn(u0, v);
  const pu1 = fn(u1, v);
  const pv0 = fn(u, v0);
  const pv1 = fn(u, v1);
  const dux = pu1[0] - pu0[0];
  const duy = pu1[1] - pu0[1];
  const duz = pu1[2] - pu0[2];
  const dvx = pv1[0] - pv0[0];
  const dvy = pv1[1] - pv0[1];
  const dvz = pv1[2] - pv0[2];
  const nx = duy * dvz - duz * dvy;
  const ny = duz * dvx - dux * dvz;
  const nz = dux * dvy - duy * dvx;
  const len = Math.hypot(nx, ny, nz);
  return len > 1e-9 ? [nx / len, ny / len, nz / len] : [0, 1, 0];
}

function sampleProfile(pts: ReadonlyArray<readonly [number, number]>, t: number): [number, number] {
  const scaled = Math.max(0, Math.min(1, t)) * (pts.length - 1);
  const i0 = Math.min(pts.length - 2, Math.floor(scaled));
  const f = scaled - i0;
  return [
    pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * f,
    pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * f,
  ];
}

// Submesh 1 profile: outer chrome flange -> beveled collar rim -> inward neck cup
const SOCKET_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.76, -0.18],
  [0.75, -0.06],
  [0.73, 0.08],
  [0.75, 0.22],
  [0.74, 0.30],
  [0.68, 0.34],
  [0.62, 0.31],
  [0.60, 0.14],
  [0.58, -0.08],
];

// Submesh 4 profile: machined beveled underside cap closing y = -0.18
const CAP_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.006, -0.23],
  [0.20, -0.24],
  [0.44, -0.23],
  [0.60, -0.21],
  [0.72, -0.19],
  [0.76, -0.18],
];

let cachedCollarAsset: PackedAsset | null = null;

export function buildHeadCollarPackedAsset(): PackedAsset {
  if (cachedCollarAsset) return cachedCollarAsset;

  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const subs: PackedSubMesh[] = [];

  const emitPatch = (fn: PatchFn, uSegs: number, vSegs: number) => {
    const baseV = pos.length / 3;
    const stride = uSegs + 1;
    for (let j = 0; j <= vSegs; j += 1) {
      const v = j / vSegs;
      for (let i = 0; i <= uSegs; i += 1) {
        const u = i / uSegs;
        const p = fn(u, v);
        const n = evalNormal(fn, u, v);
        pos.push(p[0], p[1], p[2]);
        nrm.push(n[0], n[1], n[2]);
      }
    }
    for (let j = 0; j < vSegs; j += 1) {
      for (let i = 0; i < uSegs; i += 1) {
        const a = baseV + j * stride + i;
        const b = a + 1;
        const c = a + stride + 1;
        const d = a + stride;
        idx.push(a, b, c, a, c, d);
      }
    }
  };

  // 1. Inner Mirror-Chrome Neck Socket (mk: 2, r: 0.08, m: 0.96)
  const off1 = idx.length;
  emitPatch((u, v) => {
    const th = -u * TAU;
    const [r, y] = sampleProfile(SOCKET_PROFILE, v);
    return [r * Math.cos(th), y, r * Math.sin(th)];
  }, 40, 12);
  subs.push({ off: off1, cnt: idx.length - off1, c: [0.88, 0.92, 0.98], r: 0.08, m: 0.96, mk: 2 });

  // 2. 12 Flared Borosilicate Crystal Calyx Petals (mk: 4, r: 0.05, m: 0.03)
  const off2 = idx.length;
  const petalCount = 12;
  for (let k = 0; k < petalCount; k += 1) {
    const baseAng = (k / petalCount) * TAU;
    const ca = Math.cos(baseAng);
    const sa = Math.sin(baseAng);
    const tx = -sa;
    const tz = ca;
    emitPatch((u, v) => {
      // v: radial flare 0 -> 1 from r = 0.72 to r = 1.01
      const r = 0.72 + v * 0.29;
      const arch = Math.sin(v * Math.PI);
      const taper = Math.max(0.06, 1.0 - Math.pow(v, 1.65) * 0.92);
      const halfW = (0.115 + 0.035 * arch) * taper;
      const halfH = (0.165 * (1.0 - v * 0.55) + 0.045 * arch) * taper;
      const yCenter = 0.03 + v * 0.14 + arch * 0.055;
      // Faceted diamond-hex crystal cross-section around u in [0, 1]
      const phi = u * TAU;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const localSide = Math.sign(cp) * Math.pow(Math.abs(cp), 0.72) * halfW;
      const localY = Math.sign(sp) * Math.pow(Math.abs(sp), 0.78) * halfH;
      const sway = (v * v) * 0.045;
      return [
        ca * r + tx * (localSide + sway),
        Math.max(-0.14, Math.min(0.26, yCenter + localY)),
        sa * r + tz * (localSide + sway),
      ];
    }, 8, 5);
  }
  subs.push({ off: off2, cnt: idx.length - off2, c: [0.80, 0.94, 1.0], r: 0.05, m: 0.03, mk: 4 });

  // 3. Neon Plasma Energy Rim Torus (mk: 6, r: 0.08, m: 0.02, r = 0.71, tube = 0.028, y = +0.28)
  const off3 = idx.length;
  emitPatch((u, v) => {
    const th = -u * TAU;
    const phi = v * TAU;
    const rr = 0.71 + 0.028 * Math.cos(phi);
    const yy = 0.28 + 0.028 * Math.sin(phi);
    return [rr * Math.cos(th), yy, rr * Math.sin(th)];
  }, 40, 10);
  subs.push({ off: off3, cnt: idx.length - off3, c: [0.05, 0.92, 1.0], r: 0.08, m: 0.02, mk: 6 });

  // 4. Dark Gunmetal Underside Cap (mk: 1, r: 0.28, m: 0.84)
  const off4 = idx.length;
  emitPatch((u, v) => {
    const th = -u * TAU;
    const [r, y] = sampleProfile(CAP_PROFILE, v);
    return [r * Math.cos(th), y, r * Math.sin(th)];
  }, 32, 6);
  subs.push({ off: off4, cnt: idx.length - off4, c: [0.16, 0.19, 0.25], r: 0.28, m: 0.84, mk: 1 });

  const nv = pos.length / 3;
  const mn: [number, number, number] = [Infinity, Infinity, Infinity];
  const mx: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i += 1) {
    for (let a = 0; a < 3; a += 1) {
      const val = pos[i * 3 + a];
      if (val < mn[a]) mn[a] = val;
      if (val > mx[a]) mx[a] = val;
    }
  }
  const sc: [number, number, number] = [
    Math.max(1e-5, mx[0] - mn[0]),
    Math.max(1e-5, mx[1] - mn[1]),
    Math.max(1e-5, mx[2] - mn[2]),
  ];

  const pI16 = new Int16Array(nv * 3);
  const nI8 = new Int8Array(nv * 3);
  for (let i = 0; i < nv; i += 1) {
    for (let a = 0; a < 3; a += 1) {
      const norm01 = (pos[i * 3 + a] - mn[a]) / sc[a];
      pI16[i * 3 + a] = Math.max(-32767, Math.min(32767, Math.round((norm01 * 2 - 1) * 32767)));
      nI8[i * 3 + a] = Math.max(-127, Math.min(127, Math.round(nrm[i * 3 + a] * 127)));
    }
  }
  const iU16 = new Uint16Array(idx);

  cachedCollarAsset = {
    nv,
    mn,
    sc,
    p: bufToB64(pI16.buffer),
    n: bufToB64(nI8.buffer),
    i: bufToB64(iU16.buffer),
    subs,
  };
  return cachedCollarAsset;
}
