import { getRecentGenieOrigin } from '../genieOrigin';
import { getGlassTier } from '../../core/glassTier';

export type LuminousFlashPhase = 'idle' | 'in' | 'out';

export interface LuminousFlashState {
  phase: LuminousFlashPhase;
  /** Normalized horizontal origin in viewport percentage [0..100] */
  originX: number;
  /** Normalized vertical origin in viewport percentage [0..100] */
  originY: number;
  /** Monotonically increasing trigger sequence so CSS animations cleanly restart */
  seq: number;
  source?: string;
}

export interface TriggerLuminousFlashOptions {
  /** Viewport X in CSS pixels (falls back to recent pointer origin or 50% center) */
  originX?: number;
  /** Viewport Y in CSS pixels (falls back to recent pointer origin or 50% center) */
  originY?: number;
  /** Diagnostic/dedup tag (e.g. 'launcher', 'route', 'popstate', 'returnToWelcome') */
  source?: string;
  /** Bypass the deduplication window for an intentional immediate re-peak */
  force?: boolean;
}

export type LuminousFlashListener = (state: LuminousFlashState) => void;

export const LUMINOUS_FLASH_IN_MS = 230;
export const LUMINOUS_FLASH_OUT_MS = 270;
export const LUMINOUS_FLASH_TOTAL_MS = LUMINOUS_FLASH_IN_MS + LUMINOUS_FLASH_OUT_MS;
export const LUMINOUS_FLASH_DEDUP_MS = 100;
export const LUMINOUS_FLASH_FAILSAFE_MS = LUMINOUS_FLASH_TOTAL_MS + 140;

const IDLE_STATE: LuminousFlashState = Object.freeze({
  phase: 'idle',
  originX: 50,
  originY: 50,
  seq: 0,
  source: undefined,
});

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 50;
  return n < 0 ? 0 : n > 100 ? 100 : n;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function resolveOriginPct(originX?: number, originY?: number): { x: number; y: number } {
  if (
    typeof originX === 'number' &&
    Number.isFinite(originX) &&
    typeof originY === 'number' &&
    Number.isFinite(originY)
  ) {
    const w = typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 1;
    const h = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 1;
    return {
      x: clampPct((originX / w) * 100),
      y: clampPct((originY / h) * 100),
    };
  }

  const recent = getRecentGenieOrigin(1500);
  if (recent) {
    return {
      x: clampPct(recent.x * 100),
      y: clampPct(recent.y * 100),
    };
  }

  return { x: 50, y: 50 };
}

class LuminousFlashController {
  private state: LuminousFlashState = IDLE_STATE;
  private listeners = new Set<LuminousFlashListener>();
  private outTimer: number | null = null;
  private endTimer: number | null = null;
  private failsafeTimer: number | null = null;
  private lastTriggerAtMs = -Infinity;
  private startedAtMs = 0;
  private visibilityBound = false;

  private ensureVisibilityGuard(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (this.state.phase === 'idle') return;
    if (document.hidden) return;
    const elapsed = nowMs() - this.startedAtMs;
    if (elapsed >= LUMINOUS_FLASH_TOTAL_MS) {
      this.cancel();
    }
  };

  private clearTimers(): void {
    if (typeof window === 'undefined') return;
    if (this.outTimer !== null) {
      window.clearTimeout(this.outTimer);
      this.outTimer = null;
    }
    if (this.endTimer !== null) {
      window.clearTimeout(this.endTimer);
      this.endTimer = null;
    }
    if (this.failsafeTimer !== null) {
      window.clearTimeout(this.failsafeTimer);
      this.failsafeTimer = null;
    }
  }

  private emit(next: LuminousFlashState): void {
    this.state = next;
    this.listeners.forEach((listener) => {
      try {
        listener(next);
      } catch {
        // Never allow subscriber error to wedge transition state
      }
    });
  }

  public getSnapshot = (): LuminousFlashState => {
    return this.state;
  };

  public subscribe = (listener: LuminousFlashListener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public trigger(options?: TriggerLuminousFlashOptions): boolean {
    if (typeof window === 'undefined') return false;

    if (isReducedMotionPreferred() || getGlassTier() === 'lite') {
      if (this.state.phase !== 'idle') {
        this.cancel();
      }
      return false;
    }

    this.ensureVisibilityGuard();

    const ts = nowMs();
    if (!options?.force && ts - this.lastTriggerAtMs < LUMINOUS_FLASH_DEDUP_MS) {
      return false;
    }

    this.clearTimers();
    this.lastTriggerAtMs = ts;
    this.startedAtMs = ts;

    const { x, y } = resolveOriginPct(options?.originX, options?.originY);
    const nextSeq = this.state.seq + 1;

    this.emit({
      phase: 'in',
      originX: x,
      originY: y,
      seq: nextSeq,
      source: options?.source,
    });

    this.outTimer = window.setTimeout(() => {
      this.outTimer = null;
      if (this.state.seq !== nextSeq || this.state.phase === 'idle') return;
      this.emit({
        ...this.state,
        phase: 'out',
      });
    }, LUMINOUS_FLASH_IN_MS);

    this.endTimer = window.setTimeout(() => {
      this.endTimer = null;
      if (this.state.seq !== nextSeq) return;
      this.finish(nextSeq);
    }, LUMINOUS_FLASH_TOTAL_MS);

    this.failsafeTimer = window.setTimeout(() => {
      this.failsafeTimer = null;
      if (this.state.seq !== nextSeq) return;
      this.finish(nextSeq);
    }, LUMINOUS_FLASH_FAILSAFE_MS);

    return true;
  }

  public notifyAnimationEnd(seq: number): void {
    if (this.state.seq !== seq || this.state.phase === 'idle') return;
    this.finish(seq);
  }

  private finish(seq: number): void {
    if (this.state.seq !== seq || this.state.phase === 'idle') return;
    this.clearTimers();
    this.emit({
      phase: 'idle',
      originX: 50,
      originY: 50,
      seq,
      source: undefined,
    });
  }

  public cancel(): void {
    this.clearTimers();
    if (this.state.phase === 'idle') return;
    this.emit({
      phase: 'idle',
      originX: 50,
      originY: 50,
      seq: this.state.seq,
      source: undefined,
    });
  }

  /** Test helper to reset internal dedup/seq state cleanly between unit tests */
  public _resetForTesting(): void {
    this.clearTimers();
    this.lastTriggerAtMs = -Infinity;
    this.startedAtMs = 0;
    this.state = IDLE_STATE;
  }
}

export const flashController = new LuminousFlashController();

export function triggerLuminousFlash(options?: TriggerLuminousFlashOptions): boolean {
  return flashController.trigger(options);
}

export function subscribeLuminousFlash(listener: LuminousFlashListener): () => void {
  return flashController.subscribe(listener);
}

export function getLuminousFlashSnapshot(): LuminousFlashState {
  return flashController.getSnapshot();
}

export function cancelLuminousFlash(): void {
  flashController.cancel();
}
