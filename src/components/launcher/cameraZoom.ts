export class CameraZoomController {
  scale = 1.0;
  targetScale = 1.0;
  tx = 0;
  ty = 0;
  targetTx = 0;
  targetTy = 0;

  focusOn(
    fx: number,
    fy: number,
    zoom: number,
    viewportW: number,
    viewportH: number,
    lockToPoint = true,
  ): void {
    this.targetScale = zoom;
    if (lockToPoint) {
      this.targetTx = fx - fx * zoom;
      this.targetTy = fy - fy * zoom;
    } else {
      const anchorX = fx * 0.78 + viewportW * 0.5 * 0.22;
      const anchorY = fy * 0.78 + viewportH * 0.5 * 0.22;
      this.targetTx = anchorX - fx * zoom;
      this.targetTy = anchorY - fy * zoom;
    }
  }

  reset(): void {
    this.targetScale = 1.0;
    this.targetTx = 0;
    this.targetTy = 0;
  }

  step(dt: number): void {
    const k = Math.min(1, dt * 6.8);
    this.scale += (this.targetScale - this.scale) * k;
    this.tx += (this.targetTx - this.tx) * k;
    this.ty += (this.targetTy - this.ty) * k;
  }

  toCssTransform(): string {
    return `translate3d(${this.tx.toFixed(2)}px, ${this.ty.toFixed(2)}px, 0) scale(${this.scale.toFixed(4)})`;
  }
}
