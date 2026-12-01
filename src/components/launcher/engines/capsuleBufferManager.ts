/**
 * Reusable offscreen Canvas 2D buffer manager for the 8 procedural capsule worlds.
 * - Desktop: 256×256 per wedge
 * - Mobile:  192×192 per wedge
 * - Hovered/active wedge renders at full 60fps
 * - Idle wedges render at staggered 30fps (alternating half each frame, >= 33ms)
 * - Reusable 144×144 feathered buffer for ethereal orb hover previews
 */

import {
  CAPSULE_IDS,
  getCapsuleAnimation,
  type CapsuleId,
} from './engineRegistry';

export class CapsuleBufferManager {
  private readonly size: number;
  private readonly buffers = new Map<CapsuleId, HTMLCanvasElement>();
  private readonly contexts = new Map<CapsuleId, CanvasRenderingContext2D>();
  private readonly lastRenderedMs = new Map<CapsuleId, number>();
  private frameCounter = 0;

  constructor(isMobile: boolean) {
    this.size = isMobile ? 192 : 256;
    if (typeof document !== 'undefined') {
      for (const id of CAPSULE_IDS) {
        const canvas = document.createElement('canvas');
        canvas.width = this.size;
        canvas.height = this.size;
        const ctx = canvas.getContext('2d', { alpha: true });
        if (ctx) {
          this.buffers.set(id, canvas);
          this.contexts.set(id, ctx);
          this.lastRenderedMs.set(id, -1000);
        }
      }
    }
  }

  getBufferSize(): number {
    return this.size;
  }

  getCanvas(id: CapsuleId): HTMLCanvasElement | null {
    return this.buffers.get(id) ?? null;
  }

  /**
   * Advances procedural capsule buffers with strict frame budgeting:
   * - Hovered or locked wedge updates every frame (60fps)
   * - Idle wedges update staggered at ~30fps (half per frame, >= 32ms interval)
   */
  updateAll(
    nowMs: number,
    timeSec: number,
    hoveredId: CapsuleId | null,
    activeId: CapsuleId | null,
    pointerX: number,
    pointerY: number,
  ): void {
    this.frameCounter += 1;
    const parity = this.frameCounter & 1;

    for (let i = 0; i < CAPSULE_IDS.length; i++) {
      const id = CAPSULE_IDS[i];
      const ctx = this.contexts.get(id);
      if (!ctx) continue;

      const isHovered = id === hoveredId;
      const isActive = id === activeId;
      const lastMs = this.lastRenderedMs.get(id) ?? -1000;
      const elapsed = nowMs - lastMs;

      // Always render on first frame; full 60fps for hovered/active; staggered 30fps for idle
      const shouldDraw =
        lastMs < 0 ||
        isHovered ||
        isActive ||
        ((i & 1) === parity && elapsed >= 30);

      if (!shouldDraw) continue;

      const engine = getCapsuleAnimation(id);
      if (!engine) continue;

      engine.draw(ctx, this.size, this.size, timeSec, {
        hover: isHovered ? 1 : isActive ? 0.55 : 0,
        pointerX,
        pointerY,
        active: isActive,
      });
      this.lastRenderedMs.set(id, nowMs);
    }
  }

  dispose(): void {
    for (const canvas of this.buffers.values()) {
      canvas.width = 0;
      canvas.height = 0;
    }
    this.buffers.clear();
    this.contexts.clear();
    this.lastRenderedMs.clear();
  }
}

/**
 * Applies a feathered radial circular alpha mask (destination-in) so an offscreen
 * procedural animation blends with zero hard square box edges.
 */
export function applyFeatheredRadialMask(
  ctx: CanvasRenderingContext2D,
  size: number,
  innerRatio = 0.42,
  outerRatio = 0.96,
): void {
  const half = size * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(
    half,
    half,
    half * innerRatio,
    half,
    half,
    half * outerRatio,
  );
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.84, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
}
