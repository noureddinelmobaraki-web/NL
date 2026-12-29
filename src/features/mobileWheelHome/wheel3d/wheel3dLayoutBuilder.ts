/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dynamic 3D world conduit and glass-key layout builder for Desktop & Mobile,
 * calibrated for bespoke SVG Spirit Cards with zero overlap.
 */

import { resolveSpiritPalette } from '../spiritCards/spiritCardTypes';
import { buildSingleTubeVao } from './wheel3dMath';
import { WHEEL_3D_KEY_PALETTE, type Wheel3DKeyColor } from './wheel3dPalette';
import type { Wheel3DEngineState, WorldSlot3D } from './wheel3dTypes';

export interface Wheel3DLayoutManager {
  getLayouts: () => WorldSlot3D[][];
  rebuildLayouts: () => void;
  dispose: () => void;
}

function hexToKeyColor(hex: string, fallback: Wheel3DKeyColor): Wheel3DKeyColor {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  const r = Number.parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = Number.parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = Number.parseInt(cleaned.slice(4, 6), 16) / 255;
  const sigma: [number, number, number] = [
    Math.max(0.18, (1.0 - r) * 2.15),
    Math.max(0.18, (1.0 - g) * 2.15),
    Math.max(0.18, (1.0 - b) * 2.15),
  ];
  return { name: fallback.name, hex: `#${cleaned}`, rgb: [r, g, b], sigma };
}

export function createWheel3DLayoutManager(
  gl: WebGL2RenderingContext,
  getEngine: () => Wheel3DEngineState,
  isDisposed: () => boolean,
): Wheel3DLayoutManager {
  let worldLayouts: WorldSlot3D[][] = [];

  const dispose = () => {
    for (const slots of worldLayouts) {
      for (const s of slots) {
        gl.deleteVertexArray(s.tube.vao);
        for (const b of s.tube.buffers) gl.deleteBuffer(b);
      }
    }
    worldLayouts = [];
  };

  const rebuildLayouts = () => {
    if (isDisposed()) return;
    dispose();
    const e = getEngine();
    const mobile = e.isMobile;

    worldLayouts = e.slices.map((w) => {
      const N = w.items.length;
      const slots: WorldSlot3D[] = [];
      for (let k = 0; k < N; k += 1) {
        const item = w.items[k];
        const u = N <= 1 ? 0.5 : k / (N - 1);
        const fallbackPal = WHEEL_3D_KEY_PALETTE[k % WHEEL_3D_KEY_PALETTE.length];
        const spiritPal = resolveSpiritPalette(item.id, w.id);
        const pal = hexToKeyColor(spiritPal.accent, fallbackPal);

        const arcHalf = mobile ? 0.96 : 1.12;
        const arcAng = Math.PI + arcHalf - u * (arcHalf * 2.0);
        const barR = 3.06;
        const dirX = Math.sin(arcAng);
        const dirZ = Math.cos(arcAng);
        const bx = dirX * barR;
        const bz = dirZ * barR;

        const p0: [number, number, number] = [dirX * 3.16, 0.05, dirZ * 3.16];
        const p1: [number, number, number] = [dirX * 3.92, 0.28, dirZ * 3.92];

        let cx: number;
        let cy: number;
        let cz: number;
        if (mobile) {
          const col = k % 2;
          const rows = Math.ceil(N / 2);
          const invRow = rows - 1 - Math.floor(k / 2);
          cx = N % 2 === 1 && k === N - 1 ? 0.0 : col === 0 ? -1.62 : 1.62;
          cy = 0.22 + invRow * 0.04;
          cz = -4.05 - invRow * 1.18;
        } else if (N >= 7) {
          const topCount = Math.ceil(N / 2);
          const isTop = k % 2 === 1;
          const rowIdx = Math.floor(k / 2);
          const countInRow = isTop ? N - topCount : topCount;
          const ru = countInRow <= 1 ? 0.5 : rowIdx / (countInRow - 1);
          const span = isTop ? 6.4 : 7.8;
          cx = (ru - 0.5) * span;
          const arch = Math.sin(ru * Math.PI) * (isTop ? 0.28 : 0.36);
          cz = -(isTop ? 5.10 : 3.72) - arch;
          cy = isTop ? 0.30 : 0.18;
        } else {
          const span = 7.8;
          cx = (u - 0.5) * span;
          const arch = Math.sin(u * Math.PI) * 0.56;
          cz = -3.95 - arch;
          cy = 0.24;
        }

        const p2: [number, number, number] = [cx, cy + 0.08, cz + 0.62];
        const p3: [number, number, number] = [cx, cy, cz];
        slots.push({
          k,
          item,
          pal,
          arcAng,
          barR,
          barPos: [bx, 0.03, bz],
          cardPos: p3,
          tube: buildSingleTubeVao(gl, p0, p1, p2, p3, mobile ? 0.032 : 0.038, 26, 10),
        });
      }
      return slots;
    });
  };

  return {
    getLayouts: () => worldLayouts,
    rebuildLayouts,
    dispose,
  };
}
