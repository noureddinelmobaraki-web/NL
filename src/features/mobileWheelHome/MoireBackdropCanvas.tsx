import { memo, useEffect, useRef } from 'react';

export interface MoireBackdropCanvasProps {
  mode: 'moire' | 'obsidian';
}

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

function inDuty(angle: number): number {
  const mod = angle - Math.floor(angle * INV_PERIOD_RAD) * PERIOD_RAD;
  return mod < DUTY_THRESHOLD ? 1 : 0;
}

function paintBackdrop(
  canvas: HTMLCanvasElement,
  mode: 'moire' | 'obsidian',
  lastRendered: { mode: 'moire' | 'obsidian' | null; w: number; h: number },
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (mode === 'obsidian') {
    if (lastRendered.mode === 'obsidian') return;
    canvas.width = 4;
    canvas.height = 4;
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, 4, 4);
    lastRendered.mode = 'obsidian';
    lastRendered.w = 4;
    lastRendered.h = 4;
    return;
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const w = Math.max(180, Math.min(240, Math.round(vw * 0.58)));
  const h = Math.max(300, Math.min(480, Math.round(vh * 0.58)));

  if (lastRendered.mode === 'moire' && lastRendered.w === w && lastRendered.h === h) {
    return;
  }

  canvas.width = w;
  canvas.height = h;

  const img = ctx.createImageData(w, h);
  const pixels = new Uint32Array(img.data.buffer);

  // Single positive-quadrant atan2 lookup table: cuts 4x atan2 calls down to 1x per pixel
  // using exact quadrant symmetry across all 4 corners (0,0), (w,0), (w,h), (0,h).
  const stride = w + 1;
  const atanTable = new Float32Array((h + 1) * stride);
  for (let dy = 0; dy <= h; dy += 1) {
    const rowOffset = dy * stride;
    for (let dx = 0; dx <= w; dx += 1) {
      atanTable[rowOffset + dx] = Math.atan2(dy, dx);
    }
  }

  for (let y = 0; y < h; y += 1) {
    const topRow = y * stride;
    const botRow = (h - y) * stride;
    const pixelRow = y * w;

    for (let x = 0; x < w; x += 1) {
      const rx = w - x;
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
  lastRendered.mode = 'moire';
  lastRendered.w = w;
  lastRendered.h = h;
}

export const MoireBackdropCanvas = memo(function MoireBackdropCanvas({
  mode,
}: MoireBackdropCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastRenderedRef = useRef<{ mode: 'moire' | 'obsidian' | null; w: number; h: number }>({
    mode: null,
    w: 0,
    h: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Defer Moire synthesis by 1 RAF so the painterly radial wheel paints first at 0ms
    let rafId: number | null = null;
    if (mode === 'obsidian') {
      paintBackdrop(canvas, mode, lastRenderedRef.current);
    } else {
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (canvasRef.current) {
          paintBackdrop(canvasRef.current, mode, lastRenderedRef.current);
        }
      });
    }

    let resizeTimer: number | null = null;
    const handleResize = () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        if (canvasRef.current) {
          paintBackdrop(canvasRef.current, mode, lastRenderedRef.current);
        }
      }, 180);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
    };
  }, [mode]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-[0.72]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(circle_at_50%_48%,rgba(5,5,9,0.26)_0%,rgba(5,5,10,0.76)_62%,rgba(2,2,5,0.96)_100%)]"
      />
    </>
  );
});
