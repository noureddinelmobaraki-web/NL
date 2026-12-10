import { memo, useMemo } from 'react';

const MOIRE_WIDTH = 220;
const MOIRE_HEIGHT = 400;
const PERIOD_RAD = 0.046;
const INV_PERIOD_RAD = 1 / PERIOD_RAD;
const DUTY = 0.66;
const DUTY_THRESHOLD = PERIOD_RAD * DUTY;
const PI = Math.PI;

// Detect little-endian byte order once for safe 32-bit RGBA writes
const IS_LITTLE_ENDIAN = (() => {
  const buf = new ArrayBuffer(4);
  new Uint32Array(buf)[0] = 0x0a0b0c0d;
  return new Uint8Array(buf)[0] === 0x0d;
})();

function packRgba(r: number, g: number, b: number, a = 255): number {
  return IS_LITTLE_ENDIAN
    ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

const COLOR_BRIGHT_ORANGE = packRgba(255, 132, 12);
const COLOR_DEEP_ORANGE = packRgba(220, 92, 12);
const COLOR_ELECTRIC_BLUE = packRgba(8, 42, 215);
const COLOR_MIDNIGHT_BLUE = packRgba(8, 16, 95);

let cachedMoireDataUrl: string | null = null;

function inDuty(angle: number): number {
  const mod = angle - Math.floor(angle * INV_PERIOD_RAD) * PERIOD_RAD;
  return mod < DUTY_THRESHOLD ? 1 : 0;
}

function getMoireDataUrl(): string | null {
  if (cachedMoireDataUrl !== null) {
    return cachedMoireDataUrl;
  }
  if (typeof document === 'undefined') {
    return null;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = MOIRE_WIDTH;
  offscreen.height = MOIRE_HEIGHT;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return null;
  }

  const img = ctx.createImageData(MOIRE_WIDTH, MOIRE_HEIGHT);
  const pixels = new Uint32Array(img.data.buffer);

  // Single positive-quadrant atan2 lookup table across all 4 corners via quadrant symmetry
  const stride = MOIRE_WIDTH + 1;
  const atanTable = new Float32Array((MOIRE_HEIGHT + 1) * stride);
  for (let dy = 0; dy <= MOIRE_HEIGHT; dy += 1) {
    const rowOffset = dy * stride;
    for (let dx = 0; dx <= MOIRE_WIDTH; dx += 1) {
      atanTable[rowOffset + dx] = Math.atan2(dy, dx);
    }
  }

  for (let y = 0; y < MOIRE_HEIGHT; y += 1) {
    const topRow = y * stride;
    const botRow = (MOIRE_HEIGHT - y) * stride;
    const pixelRow = y * MOIRE_WIDTH;

    for (let x = 0; x < MOIRE_WIDTH; x += 1) {
      const rx = MOIRE_WIDTH - x;
      const a1 = atanTable[topRow + x];
      const a2 = PI - atanTable[topRow + rx];
      const a3 = -PI + atanTable[botRow + rx];
      const a4 = -atanTable[botRow + x];

      const c1 = inDuty(a1);
      const c2 = inDuty(a2);
      const c3 = inDuty(a3);
      const c4 = inDuty(a4);

      const parity = c1 ^ c2 ^ c3 ^ c4;
      const sum = c1 + c2 + c3 + c4;

      if (parity === 1) {
        pixels[pixelRow + x] = sum >= 3 ? COLOR_BRIGHT_ORANGE : COLOR_DEEP_ORANGE;
      } else {
        pixels[pixelRow + x] = sum === 2 ? COLOR_ELECTRIC_BLUE : COLOR_MIDNIGHT_BLUE;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedMoireDataUrl = offscreen.toDataURL('image/png');
  return cachedMoireDataUrl;
}

export const MoireBackdropCanvas = memo(function MoireBackdropCanvas() {
  const moireUrl = useMemo(() => getMoireDataUrl(), []);

  return (
    <>
      {moireUrl && (
        <img
          src={moireUrl}
          alt=""
          aria-hidden="true"
          decoding="sync"
          draggable={false}
          className="mwh-backdrop-img"
        />
      )}
      <div aria-hidden="true" className="mwh-backdrop-vignette" />
    </>
  );
});
