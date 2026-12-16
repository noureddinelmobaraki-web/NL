import { memo, useEffect, useRef, useState } from 'react';
import { isTimeFrozen, subscribeTimeFreeze } from '../../utils/timeFreezeController';

// Scale-invariant low-res backing target (atan2(y, x) is invariant under uniform scaling).
// Upscaled smoothly by the GPU compositor via `.mwh-backdrop-img` (DPR capped at 1).
const MOIRE_WIDTH = 110;
const MOIRE_HEIGHT = 200;
const PERIOD_RAD = 0.046;
const INV_PERIOD_RAD = 1 / PERIOD_RAD;
const DUTY = 0.66;
const DUTY_THRESHOLD = PERIOD_RAD * DUTY;
const PI = Math.PI;
const HALF_PI = PI * 0.5;
const LUT_SIZE = 1024;
const ROW_SLICE_BUDGET_MS = 4;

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

// 4 KB L1-resident octant atan LUT (1,025 entries vs 88,621 Math.atan2 calls)
let atanLut: Float32Array | null = null;

function getAtanLut(): Float32Array {
  if (atanLut !== null) return atanLut;
  const lut = new Float32Array(LUT_SIZE + 1);
  for (let i = 0; i <= LUT_SIZE; i += 1) {
    lut[i] = Math.atan(i / LUT_SIZE);
  }
  atanLut = lut;
  return lut;
}

function fastAtan2Pos(dy: number, dx: number, lut: Float32Array): number {
  if (dx === 0 && dy === 0) return 0;
  if (dy <= dx) {
    return lut[((dy / dx) * LUT_SIZE) | 0];
  }
  return HALF_PI - lut[((dx / dy) * LUT_SIZE) | 0];
}

function inDuty(angle: number): number {
  const mod = angle - Math.floor(angle * INV_PERIOD_RAD) * PERIOD_RAD;
  return mod < DUTY_THRESHOLD ? 1 : 0;
}

// Module-level cached pixel buffer — computed once per session in idle slices,
// then blitted in <0.15ms on any subsequent mount.
let cachedMoireBuffer: Uint32Array | null = null;
let cachedRowCursor = 0;

function ensureWorkingBuffer(): Uint32Array {
  if (cachedMoireBuffer === null) {
    cachedMoireBuffer = new Uint32Array(MOIRE_WIDTH * MOIRE_HEIGHT);
    cachedRowCursor = 0;
  }
  return cachedMoireBuffer;
}

/**
 * Computes rows of the moire pixel buffer within a strict time budget so the
 * main thread never drops a frame. Returns true when all rows are complete.
 */
function synthesizeMoireChunk(budgetMs: number): boolean {
  if (cachedRowCursor >= MOIRE_HEIGHT && cachedMoireBuffer !== null) {
    return true;
  }

  const pixels = ensureWorkingBuffer();
  const lut = getAtanLut();
  const startTs = typeof performance !== 'undefined' ? performance.now() : 0;

  while (cachedRowCursor < MOIRE_HEIGHT) {
    const y = cachedRowCursor;
    const by = MOIRE_HEIGHT - y;
    const pixelRow = y * MOIRE_WIDTH;

    for (let x = 0; x < MOIRE_WIDTH; x += 1) {
      const rx = MOIRE_WIDTH - x;

      const a1 = fastAtan2Pos(y, x, lut);
      const a2 = PI - fastAtan2Pos(y, rx, lut);
      const a3 = -PI + fastAtan2Pos(by, rx, lut);
      const a4 = -fastAtan2Pos(by, x, lut);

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

    cachedRowCursor += 1;

    // Check time budget every 8 rows to avoid performance.now() overhead
    if (
      (cachedRowCursor & 7) === 0 &&
      typeof performance !== 'undefined' &&
      performance.now() - startTs >= budgetMs
    ) {
      return false;
    }
  }

  return true;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export interface MoireBackdropCanvasProps {
  /** Optional external pause signal (e.g. closed kept-warm overlay or open modal sheet). */
  paused?: boolean;
}

export const MoireBackdropCanvas = memo(function MoireBackdropCanvas({
  paused = false,
}: MoireBackdropCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState<boolean>(
    () => cachedRowCursor >= MOIRE_HEIGHT && cachedMoireBuffer !== null,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    // Under prefers-reduced-motion: reduce, skip procedural synthesis entirely and
    // rely on the calm static CSS fallback gradient + vignette (zero CPU/GPU churn).
    if (prefersReducedMotion()) {
      return;
    }

    const blitToCanvas = () => {
      const target = canvasRef.current;
      if (!target || !cachedMoireBuffer) return;
      const ctx = target.getContext('2d', { alpha: false });
      if (!ctx) return;
      const clamped = new Uint8ClampedArray(
        cachedMoireBuffer.buffer as ArrayBuffer,
        cachedMoireBuffer.byteOffset,
        cachedMoireBuffer.byteLength,
      );
      const imageData = new ImageData(clamped, MOIRE_WIDTH, MOIRE_HEIGHT);
      ctx.putImageData(imageData, 0, 0);
      setReady(true);
    };

    // Fast path: already synthesized earlier in this session (<0.15ms blit)
    if (cachedRowCursor >= MOIRE_HEIGHT && cachedMoireBuffer !== null) {
      if (!paused && !document.hidden && !isTimeFrozen()) {
        blitToCanvas();
      }
      return;
    }

    let cancelled = false;
    let idleHandle: number | null = null;
    let rafHandle: number | null = null;

    const cancelPending = () => {
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
        idleHandle = null;
      }
      if (rafHandle !== null) {
        window.cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
    };

    const isPausedNow = () => paused || document.hidden || isTimeFrozen();

    const runStep = (deadline?: IdleDeadline) => {
      idleHandle = null;
      rafHandle = null;
      if (cancelled || isPausedNow()) return;

      const budget =
        deadline && typeof deadline.timeRemaining === 'function'
          ? Math.max(2, Math.min(ROW_SLICE_BUDGET_MS, deadline.timeRemaining()))
          : ROW_SLICE_BUDGET_MS;

      const done = synthesizeMoireChunk(budget);
      if (done) {
        blitToCanvas();
      } else {
        scheduleNext();
      }
    };

    const scheduleNext = () => {
      if (cancelled || isPausedNow()) return;
      if (idleHandle !== null || rafHandle !== null) return;

      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(runStep, { timeout: 250 });
      } else {
        rafHandle = window.requestAnimationFrame(() => runStep());
      }
    };

    const handleStateChange = () => {
      if (cancelled) return;
      if (isPausedNow()) {
        cancelPending();
      } else if (cachedRowCursor >= MOIRE_HEIGHT && cachedMoireBuffer !== null) {
        blitToCanvas();
      } else {
        scheduleNext();
      }
    };

    document.addEventListener('visibilitychange', handleStateChange);
    const unsubFreeze = subscribeTimeFreeze(handleStateChange);

    scheduleNext();

    return () => {
      cancelled = true;
      cancelPending();
      document.removeEventListener('visibilitychange', handleStateChange);
      unsubFreeze();
    };
  }, [paused]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={MOIRE_WIDTH}
        height={MOIRE_HEIGHT}
        aria-hidden="true"
        className="mwh-backdrop-img"
        style={{
          imageRendering: 'auto',
          background:
            'radial-gradient(circle at 22% 24%, rgba(255, 132, 12, 0.42), transparent 55%), radial-gradient(circle at 78% 76%, rgba(8, 42, 215, 0.55), #08105f 78%)',
          opacity: ready ? undefined : 0.65,
        }}
      />
      <div aria-hidden="true" className="mwh-backdrop-vignette" />
    </>
  );
});
