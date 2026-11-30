/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — Non-Destructive Multi-Layer Canvas Compositor (`canvasCompositor.ts`)
 * Layer Stack Order:
 *   1. Background Layer (Transparent / Solid / Mesh Gradient / Custom Image / Portrait DSLR Bokeh Blur)
 *   2. Text Behind Subject Layer (`placement === 'behind'`)
 *   3. Shadow & Sticker Stroke Layer (Alpha-dilated sticker outline + directional studio drop shadow)
 *   4. Subject Cutout Layer (Sharp foreground subject with independent color grading)
 *   5. Foreground Text & Watermark Layer (`placement === 'front'` + optional batch watermark)
 */

import {
  MESH_GRADIENT_PRESETS,
  type AspectPresetId,
  type BackgroundConfig,
  type ColorAdjustConfig,
  type CutoutEffectsConfig,
  type DualColorAdjustments,
  type ExportConfig,
  type TextLayerItem,
} from './bgReTypes';

export interface CompositeRenderInput {
  targetCanvas: HTMLCanvasElement;
  originalImage: CanvasImageSource;
  originalWidth: number;
  originalHeight: number;
  maskImageData: ImageData;
  aspectPreset: AspectPresetId;
  background: BackgroundConfig;
  customBgImage?: CanvasImageSource | null;
  textLayers: TextLayerItem[];
  effects: CutoutEffectsConfig;
  adjustments: DualColorAdjustments;
  watermarkText?: string;
}

/**
 * Computes the output canvas dimensions for a 1-click Aspect Ratio Preset.
 */
export function getTargetCanvasDimensions(
  origWidth: number,
  origHeight: number,
  preset: AspectPresetId,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(origWidth));
  const safeH = Math.max(1, Math.round(origHeight));

  switch (preset) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '16:9':
      return { width: 1920, height: 1080 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case 'id_photo':
      // 3.5 x 4.5 official ID photo ratio (1050 x 1350 px at 300 DPI equivalent)
      return { width: 1050, height: 1350 };
    case 'original':
    default:
      return { width: safeW, height: safeH };
  }
}

/**
 * Computes "contain" placement box so the subject fits cleanly inside any target aspect ratio.
 */
export function computeContainPlacement(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.min(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH));
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);
  const x = Math.round((dstW - width) / 2);
  const y = Math.round((dstH - height) / 2);
  return { x, y, width, height };
}

/**
 * Computes "cover" placement box so background images fill the target aspect ratio without letterboxing.
 */
export function computeCoverPlacement(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.max(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH));
  const width = Math.round(srcW * scale);
  const height = Math.round(srcH * scale);
  const x = Math.round((dstW - width) / 2);
  const y = Math.round((dstH - height) / 2);
  return { x, y, width: Math.max(1, width), height: Math.max(1, height) };
}

function clampByte(val: number): number {
  return val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
}

/**
 * Applies Brightness, Contrast, Saturation, and Warmth adjustments to an RGBA pixel buffer in-place.
 */
export function applyColorAdjustmentsToPixels(
  data: Uint8ClampedArray,
  adj: ColorAdjustConfig,
): void {
  const hasChange =
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.saturation !== 0 ||
    adj.warmth !== 0;
  if (!hasChange) return;

  const brightnessOffset = (adj.brightness / 100) * 120;
  const contrastFactor = Math.pow((adj.contrast + 100) / 100, 2);
  const satFactor = 1 + adj.saturation / 100;
  const warmthShift = (adj.warmth / 100) * 45;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;

    let r = data[i] + brightnessOffset;
    let g = data[i + 1] + brightnessOffset;
    let b = data[i + 2] + brightnessOffset;

    // Contrast around midpoint 128
    r = (r - 128) * contrastFactor + 128;
    g = (g - 128) * contrastFactor + 128;
    b = (b - 128) * contrastFactor + 128;

    // Warmth (shifts Red/Blue balance)
    r += warmthShift;
    b -= warmthShift;

    // Saturation (Rec. 709 luma)
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = luma + (r - luma) * satFactor;
    g = luma + (g - luma) * satFactor;
    b = luma + (b - luma) * satFactor;

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }
}

/**
 * Clones an `ImageData` instance safely across browser and JSDOM test environments.
 */
export function cloneImageData(src: ImageData): ImageData {
  const copy = new Uint8ClampedArray(src.data);
  if (typeof ImageData !== 'undefined') {
    return new ImageData(copy, src.width, src.height);
  }
  return {
    data: copy,
    width: src.width,
    height: src.height,
    colorSpace: 'srgb',
  } as ImageData;
}

/**
 * Interactive Magic Brush: applies an interpolated circular stroke (`erase` or `restore`)
 * to a cloned alpha mask `ImageData` and returns the updated mask (for Undo/Redo history).
 */
export function applyBrushStrokeToMask(
  mask: ImageData,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  mode: 'erase' | 'restore',
): ImageData {
  const next = cloneImageData(mask);
  const { width, height, data } = next;
  const r = Math.max(1, radius);
  const rSq = r * r;
  const targetAlpha = mode === 'erase' ? 0 : 255;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, r * 0.25)));

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;

    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(height - 1, Math.ceil(cy + r));

    for (let py = minY; py <= maxY; py++) {
      const oy = py - cy;
      const oySq = oy * oy;
      for (let px = minX; px <= maxX; px++) {
        const ox = px - cx;
        const dSq = ox * ox + oySq;
        if (dSq <= rSq) {
          const idx = (py * width + px) * 4;
          // Smooth feather on outer 20% of brush radius
          const normDist = Math.sqrt(dSq) / r;
          const strength = normDist > 0.8 ? Math.max(0, (1 - normDist) / 0.2) : 1;
          const curA = data[idx + 3];
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
          data[idx + 3] = clampByte(curA + (targetAlpha - curA) * strength);
        }
      }
    }
  }

  return next;
}

function drawTextLayerList(
  ctx: CanvasRenderingContext2D,
  layers: TextLayerItem[],
  canvasW: number,
  canvasH: number,
): void {
  for (const layer of layers) {
    if (!layer.text.trim()) continue;
    ctx.save();
    const px = layer.x * canvasW;
    const py = layer.y * canvasH;
    ctx.translate(px, py);
    if (layer.rotation) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }
    ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity));
    ctx.font = `${layer.fontWeight} ${Math.round(layer.fontSize)}px "${layer.fontFamily}", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (layer.shadowBlur > 0) {
      ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = layer.shadowBlur;
      ctx.shadowOffsetX = layer.shadowOffsetX;
      ctx.shadowOffsetY = layer.shadowOffsetY;
    }

    const lines = layer.text.split('\n');
    const lineHeight = layer.fontSize * 1.18;
    const startY = -((lines.length - 1) * lineHeight) / 2;

    for (let i = 0; i < lines.length; i++) {
      const ly = startY + i * lineHeight;
      if (layer.strokeWidth > 0) {
        ctx.lineWidth = layer.strokeWidth * 2;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = layer.strokeColor || '#000000';
        ctx.strokeText(lines[i], 0, ly);
      }
      ctx.fillStyle = layer.color || '#FFFFFF';
      ctx.fillText(lines[i], 0, ly);
    }

    ctx.restore();
  }
}

/**
 * Builds an offscreen canvas containing the masked foreground subject with subject color adjustments applied,
 * plus a solid silhouette canvas used for alpha-dilated Sticker Borders and Studio Drop Shadows.
 */
function buildSubjectAndSilhouetteCanvases(
  originalImage: CanvasImageSource,
  origW: number,
  origH: number,
  maskImageData: ImageData,
  subjectAdjust: ColorAdjustConfig,
  silhouetteColor: string,
): {
  subjectCanvas: HTMLCanvasElement;
  silhouetteCanvas: HTMLCanvasElement;
} {
  const subjectCanvas = document.createElement('canvas');
  subjectCanvas.width = origW;
  subjectCanvas.height = origH;
  const sctx = subjectCanvas.getContext('2d');

  const silhouetteCanvas = document.createElement('canvas');
  silhouetteCanvas.width = origW;
  silhouetteCanvas.height = origH;
  const silCtx = silhouetteCanvas.getContext('2d');

  if (!sctx || !silCtx) {
    return { subjectCanvas, silhouetteCanvas };
  }

  sctx.drawImage(originalImage, 0, 0, origW, origH);
  const subjectImgData = sctx.getImageData(0, 0, origW, origH);
  const sData = subjectImgData.data;
  const mData = maskImageData.data;

  // Apply mask alpha
  const len = Math.min(sData.length, mData.length);
  for (let i = 0; i < len; i += 4) {
    sData[i + 3] = mData[i + 3];
  }

  // Apply independent Subject Color Adjustments
  applyColorAdjustmentsToPixels(sData, subjectAdjust);
  sctx.putImageData(subjectImgData, 0, 0);

  // Build silhouette canvas for sticker stroke & drop shadow
  silCtx.drawImage(subjectCanvas, 0, 0);
  silCtx.globalCompositeOperation = 'source-in';
  silCtx.fillStyle = silhouetteColor;
  silCtx.fillRect(0, 0, origW, origH);
  silCtx.globalCompositeOperation = 'source-over';

  return { subjectCanvas, silhouetteCanvas };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16) || 0;
    const g = Number.parseInt(clean.slice(2, 4), 16) || 0;
    const b = Number.parseInt(clean.slice(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
  }
  return `rgba(0, 0, 0, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * Renders the complete 5-layer non-destructive composition onto `targetCanvas`.
 */
export function renderStudioComposite(input: CompositeRenderInput): {
  width: number;
  height: number;
} {
  const {
    targetCanvas,
    originalImage,
    originalWidth,
    originalHeight,
    maskImageData,
    aspectPreset,
    background,
    customBgImage,
    textLayers,
    effects,
    adjustments,
    watermarkText,
  } = input;

  const { width: dstW, height: dstH } = getTargetCanvasDimensions(
    originalWidth,
    originalHeight,
    aspectPreset,
  );

  if (targetCanvas.width !== dstW) targetCanvas.width = dstW;
  if (targetCanvas.height !== dstH) targetCanvas.height = dstH;

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return { width: dstW, height: dstH };

  ctx.clearRect(0, 0, dstW, dstH);

  // ── LAYER 1: Background Layer (Solid, Mesh Gradient, Custom Image, or DSLR Bokeh) ──
  if (background.kind !== 'transparent') {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = dstW;
    bgCanvas.height = dstH;
    const bgCtx = bgCanvas.getContext('2d');

    if (bgCtx) {
      if (background.kind === 'solid') {
        bgCtx.fillStyle = background.solidColor || '#FFFFFF';
        bgCtx.fillRect(0, 0, dstW, dstH);
      } else if (background.kind === 'gradient') {
        const preset =
          MESH_GRADIENT_PRESETS.find((g) => g.id === background.gradientId) ??
          MESH_GRADIENT_PRESETS[0];
        const rad = (preset.angleDeg * Math.PI) / 180;
        const cx = dstW / 2;
        const cy = dstH / 2;
        const r = Math.hypot(dstW, dstH) / 2;
        const grad = bgCtx.createLinearGradient(
          cx - Math.cos(rad) * r,
          cy - Math.sin(rad) * r,
          cx + Math.cos(rad) * r,
          cy + Math.sin(rad) * r,
        );
        grad.addColorStop(0, preset.stops[0]);
        grad.addColorStop(0.52, preset.stops[1]);
        grad.addColorStop(1, preset.stops[2]);
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, dstW, dstH);
      } else if (background.kind === 'image' && customBgImage) {
        const imgW = (customBgImage as HTMLImageElement).naturalWidth || dstW;
        const imgH = (customBgImage as HTMLImageElement).naturalHeight || dstH;
        const box = computeCoverPlacement(imgW, imgH, dstW, dstH);
        bgCtx.drawImage(customBgImage, box.x, box.y, box.width, box.height);
      } else if (background.kind === 'bokeh') {
        // Portrait DSLR Bokeh Blur: blurs the original photo's background behind the sharp subject
        const blurPx = Math.max(1, Math.min(45, background.bokehBlur || 14));
        const box = computeCoverPlacement(originalWidth, originalHeight, dstW, dstH);
        bgCtx.save();
        bgCtx.filter = `blur(${blurPx}px)`;
        // Overscan slightly by blurPx * 2 so edges never show dark vignette bleed
        bgCtx.drawImage(
          originalImage,
          box.x - blurPx * 2,
          box.y - blurPx * 2,
          box.width + blurPx * 4,
          box.height + blurPx * 4,
        );
        bgCtx.restore();
      }

      // Apply independent Background Color Adjustments if non-zero
      const bgAdj = adjustments.background;
      if (
        bgAdj.brightness !== 0 ||
        bgAdj.contrast !== 0 ||
        bgAdj.saturation !== 0 ||
        bgAdj.warmth !== 0
      ) {
        const bgImgData = bgCtx.getImageData(0, 0, dstW, dstH);
        applyColorAdjustmentsToPixels(bgImgData.data, bgAdj);
        bgCtx.putImageData(bgImgData, 0, 0);
      }

      ctx.drawImage(bgCanvas, 0, 0);
    }
  }

  // ── LAYER 2: Text Behind Subject Layer (`placement === 'behind'`) ──
  const behindTexts = textLayers.filter((t) => t.placement === 'behind');
  if (behindTexts.length > 0) {
    drawTextLayerList(ctx, behindTexts, dstW, dstH);
  }

  // Prepare Subject & Silhouette offscreen canvases
  const { subjectCanvas, silhouetteCanvas } = buildSubjectAndSilhouetteCanvases(
    originalImage,
    originalWidth,
    originalHeight,
    maskImageData,
    adjustments.subject,
    effects.stickerColor || '#FFFFFF',
  );

  const subjectBox = computeContainPlacement(
    originalWidth,
    originalHeight,
    dstW,
    dstH,
  );

  // ── LAYER 3: Shadow & Sticker Stroke Layer ──
  if (effects.shadowEnabled && effects.shadowOpacity > 0) {
    ctx.save();
    ctx.shadowColor = hexToRgba(effects.shadowColor || '#000000', effects.shadowOpacity);
    ctx.shadowBlur = Math.max(0, effects.shadowBlur);
    ctx.shadowOffsetX = effects.shadowOffsetX;
    ctx.shadowOffsetY = effects.shadowOffsetY;
    ctx.drawImage(
      silhouetteCanvas,
      subjectBox.x,
      subjectBox.y,
      subjectBox.width,
      subjectBox.height,
    );
    ctx.restore();
  }

  if (effects.stickerWidth > 0) {
    // Smooth alpha-dilated cutout outline via 24-angle radial ring dilation
    const ringSteps = 24;
    const radius = effects.stickerWidth;
    ctx.save();
    for (let i = 0; i < ringSteps; i++) {
      const angle = (i / ringSteps) * Math.PI * 2;
      const ox = Math.cos(angle) * radius;
      const oy = Math.sin(angle) * radius;
      ctx.drawImage(
        silhouetteCanvas,
        subjectBox.x + ox,
        subjectBox.y + oy,
        subjectBox.width,
        subjectBox.height,
      );
    }
    if (radius > 4) {
      const innerRadius = radius * 0.5;
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        ctx.drawImage(
          silhouetteCanvas,
          subjectBox.x + Math.cos(angle) * innerRadius,
          subjectBox.y + Math.sin(angle) * innerRadius,
          subjectBox.width,
          subjectBox.height,
        );
      }
    }
    ctx.restore();
  }

  // ── LAYER 4: Subject Cutout Layer ──
  ctx.drawImage(
    subjectCanvas,
    subjectBox.x,
    subjectBox.y,
    subjectBox.width,
    subjectBox.height,
  );

  // ── LAYER 5: Foreground Text & Watermark Layer (`placement === 'front'`) ──
  const frontTexts = textLayers.filter((t) => t.placement === 'front');
  if (frontTexts.length > 0) {
    drawTextLayerList(ctx, frontTexts, dstW, dstH);
  }

  if (watermarkText && watermarkText.trim()) {
    ctx.save();
    const fontSize = Math.max(16, Math.round(Math.min(dstW, dstH) * 0.028));
    ctx.font = `700 ${fontSize}px "Cairo", "Inter", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 8;
    ctx.fillText(watermarkText.trim(), dstW - 24, dstH - 20);
    ctx.restore();
  }

  return { width: dstW, height: dstH };
}

/**
 * Exports the composited canvas to `image/png`, `image/webp`, or `image/jpeg` with quality control.
 * For `image/jpeg`, transparent pixels are composited over pure white `#FFFFFF` so they never turn black.
 */
export async function exportComposedCanvasBlob(
  sourceCanvas: HTMLCanvasElement,
  config: ExportConfig,
): Promise<Blob> {
  let target = sourceCanvas;

  if (config.format === 'image/jpeg' && typeof document !== 'undefined') {
    const whiteBacked = document.createElement('canvas');
    whiteBacked.width = sourceCanvas.width;
    whiteBacked.height = sourceCanvas.height;
    const wctx = whiteBacked.getContext('2d');
    if (wctx) {
      wctx.fillStyle = '#FFFFFF';
      wctx.fillRect(0, 0, whiteBacked.width, whiteBacked.height);
      wctx.drawImage(sourceCanvas, 0, 0);
      target = whiteBacked;
    }
  }

  return new Promise<Blob>((resolve) => {
    target.toBlob(
      (b) => {
        if (b) {
          resolve(b);
        } else {
          resolve(new Blob([], { type: config.format }));
        }
      },
      config.format,
      config.format === 'image/png' ? undefined : config.quality,
    );
  });
}

/**
 * Formats byte count into human-readable KB / MB string.
 */
export function formatBytesReadable(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Generates a realistic synthetic sample image File + ground-truth alpha mask
 * so users can test the studio immediately with 1 click even offline.
 */
export async function createStudioSampleArtwork(
  kind: 'portrait' | 'product',
): Promise<{
  file: File;
  maskImageData: ImageData;
  width: number;
  height: number;
}> {
  const width = 960;
  const height = 1200;

  if (typeof document === 'undefined') {
    const mask = new Uint8ClampedArray(width * height * 4);
    return {
      file: new File([new Uint8Array(64)], `sample-${kind}.png`, { type: 'image/png' }),
      maskImageData: { data: mask, width, height, colorSpace: 'srgb' } as ImageData,
      width,
      height,
    };
  }

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = width;
  fullCanvas.height = height;
  const fctx = fullCanvas.getContext('2d')!;

  // 1. Draw rich studio background that will be removed/blurred
  const bgGrad = fctx.createLinearGradient(0, 0, width, height);
  if (kind === 'portrait') {
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.5, '#334155');
    bgGrad.addColorStop(1, '#0f172a');
  } else {
    bgGrad.addColorStop(0, '#312e81');
    bgGrad.addColorStop(0.5, '#1e1b4b');
    bgGrad.addColorStop(1, '#090d16');
  }
  fctx.fillStyle = bgGrad;
  fctx.fillRect(0, 0, width, height);

  // Decorative background bokeh orbs
  const orbs = [
    { x: 180, y: 240, r: 110, c: 'rgba(56, 189, 248, 0.28)' },
    { x: 780, y: 310, r: 140, c: 'rgba(244, 114, 182, 0.24)' },
    { x: 220, y: 920, r: 150, c: 'rgba(167, 139, 250, 0.22)' },
    { x: 760, y: 880, r: 120, c: 'rgba(52, 211, 153, 0.22)' },
  ];
  for (const orb of orbs) {
    const g = fctx.createRadialGradient(orb.x, orb.y, 10, orb.x, orb.y, orb.r);
    g.addColorStop(0, orb.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
    fctx.fill();
  }

  // 2. Draw crisp foreground subject on a separate layer so we can also extract a clean alpha mask
  const subjCanvas = document.createElement('canvas');
  subjCanvas.width = width;
  subjCanvas.height = height;
  const sctx = subjCanvas.getContext('2d')!;

  if (kind === 'portrait') {
    // Stylized high-contrast editorial portrait silhouette with jacket, collar & sunglasses
    // Shoulders / Jacket
    const jacketGrad = sctx.createLinearGradient(220, 620, 740, 1200);
    jacketGrad.addColorStop(0, '#0f172a');
    jacketGrad.addColorStop(1, '#1e293b');
    sctx.fillStyle = jacketGrad;
    sctx.beginPath();
    sctx.moveTo(150, 1200);
    sctx.quadraticCurveTo(180, 730, 370, 690);
    sctx.lineTo(590, 690);
    sctx.quadraticCurveTo(780, 730, 810, 1200);
    sctx.closePath();
    sctx.fill();

    // Inner hoodie/shirt accent
    sctx.fillStyle = '#e11d48';
    sctx.beginPath();
    sctx.moveTo(390, 690);
    sctx.lineTo(480, 910);
    sctx.lineTo(570, 690);
    sctx.closePath();
    sctx.fill();

    // Neck
    sctx.fillStyle = '#d97706';
    sctx.fillRect(425, 560, 110, 155);

    // Head
    const skinGrad = sctx.createLinearGradient(340, 260, 620, 600);
    skinGrad.addColorStop(0, '#f59e0b');
    skinGrad.addColorStop(1, '#b45309');
    sctx.fillStyle = skinGrad;
    sctx.beginPath();
    sctx.ellipse(480, 430, 138, 172, 0, 0, Math.PI * 2);
    sctx.fill();

    // Stylized hair crown
    sctx.fillStyle = '#090d16';
    sctx.beginPath();
    sctx.ellipse(480, 290, 148, 88, 0, Math.PI, Math.PI * 2);
    sctx.fill();

    // Studio visor glasses
    const visorGrad = sctx.createLinearGradient(355, 395, 605, 445);
    visorGrad.addColorStop(0, '#38bdf8');
    visorGrad.addColorStop(0.5, '#818cf8');
    visorGrad.addColorStop(1, '#f43f5e');
    sctx.fillStyle = visorGrad;
    sctx.beginPath();
    sctx.roundRect(365, 392, 230, 56, 22);
    sctx.fill();
  } else {
    // Stylized luxury studio headphones / product showcase
    sctx.save();
    sctx.translate(480, 610);

    // Headband arch
    sctx.lineWidth = 44;
    sctx.strokeStyle = '#e2e8f0';
    sctx.beginPath();
    sctx.arc(0, -40, 220, Math.PI * 1.05, Math.PI * 1.95);
    sctx.stroke();

    // Inner cushion arch
    sctx.lineWidth = 20;
    sctx.strokeStyle = '#38bdf8';
    sctx.beginPath();
    sctx.arc(0, -40, 198, Math.PI * 1.12, Math.PI * 1.88);
    sctx.stroke();

    // Left & Right Earcups
    for (const dir of [-1, 1]) {
      sctx.save();
      sctx.translate(dir * 215, 75);
      sctx.rotate(dir * -0.12);
      const cupGrad = sctx.createLinearGradient(-60, -110, 60, 110);
      cupGrad.addColorStop(0, '#f8fafc');
      cupGrad.addColorStop(0.5, '#94a3b8');
      cupGrad.addColorStop(1, '#1e293b');
      sctx.fillStyle = cupGrad;
      sctx.beginPath();
      sctx.roundRect(-62, -115, 124, 230, 56);
      sctx.fill();

      sctx.fillStyle = '#0f172a';
      sctx.beginPath();
      sctx.roundRect(-38, -88, 76, 176, 36);
      sctx.fill();
      sctx.restore();
    }
    sctx.restore();
  }

  // Merge subject onto full image
  fctx.drawImage(subjCanvas, 0, 0);

  // Extract ground-truth alpha mask from subjCanvas
  const subjData = sctx.getImageData(0, 0, width, height).data;
  const maskBuf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < subjData.length; i += 4) {
    maskBuf[i] = 255;
    maskBuf[i + 1] = 255;
    maskBuf[i + 2] = 255;
    maskBuf[i + 3] = subjData[i + 3];
  }

  const blob = await new Promise<Blob>((resolve) => {
    fullCanvas.toBlob(
      (b) => resolve(b ?? new Blob([], { type: 'image/png' })),
      'image/png',
      0.95,
    );
  });

  return {
    file: new File([blob], `nl-studio-${kind}.png`, { type: 'image/png' }),
    maskImageData: new ImageData(maskBuf, width, height),
    width,
    height,
  };
}
