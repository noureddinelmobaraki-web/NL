/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * High-resolution multi-format exporter for NL Design Studio:
 * - PNG (opaque or transparent), JPG, WebP (1x / 2x / 3x)
 * - Clean standalone SVG XML
 * - Zero-dependency Multi-Page PDF 1.4 (DCTDecode JPEG XObjects at exact page dimensions)
 * - Batch ZIP of all page PNGs (reusing shared `buildZipBlob`)
 */

import { buildZipBlob } from '../sub/zipBuilder';
import type {
  DesignBackground,
  DesignElement,
  DesignIconElement,
  DesignImageElement,
  DesignPage,
  DesignProject,
  DesignShapeElement,
  DesignTextElement,
} from './design.types';
import { buildVectorIconSvgMarkup } from './designIcons';

export interface ExportRenderOptions {
  scale?: 1 | 2 | 3;
  transparentBackground?: boolean;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function parseLinearGradient(
  css: string,
  width: number,
  height: number,
): { angleDeg: number; stops: { offset: number; color: string }[] } {
  const inner = css.replace(/^linear-gradient\(/i, '').replace(/\)$/, '');
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());

  let angleDeg = 135;
  let stopParts = parts;
  if (parts[0]?.endsWith('deg')) {
    const parsed = Number.parseFloat(parts[0]);
    if (Number.isFinite(parsed)) angleDeg = parsed;
    stopParts = parts.slice(1);
  } else if (parts[0]?.startsWith('to ')) {
    const dir = parts[0].toLowerCase();
    if (dir.includes('right') && dir.includes('bottom')) angleDeg = 135;
    else if (dir.includes('right')) angleDeg = 90;
    else if (dir.includes('bottom')) angleDeg = 180;
    else if (dir.includes('left')) angleDeg = 270;
    stopParts = parts.slice(1);
  }

  const stops: { offset: number; color: string }[] = [];
  stopParts.forEach((raw, idx) => {
    const match = raw.match(/^(.*?)\s+(\d+(?:\.\d+)?)%$/);
    if (match) {
      stops.push({
        color: match[1].trim(),
        offset: Math.max(0, Math.min(1, Number.parseFloat(match[2]) / 100)),
      });
    } else {
      stops.push({
        color: raw,
        offset: stopParts.length <= 1 ? 0 : idx / (stopParts.length - 1),
      });
    }
  });

  void width;
  void height;
  if (stops.length === 0) {
    stops.push({ offset: 0, color: '#09090b' }, { offset: 1, color: '#27272a' });
  }
  return { angleDeg, stops };
}

function createCanvasLinearGradient(
  ctx: CanvasRenderingContext2D,
  css: string,
  x: number,
  y: number,
  width: number,
  height: number,
): CanvasGradient {
  const { angleDeg, stops } = parseLinearGradient(css, width, height);
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const halfLen = (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * halfLen,
    cy - Math.sin(rad) * halfLen,
    cx + Math.cos(rad) * halfLen,
    cy + Math.sin(rad) * halfLen,
  );
  for (const s of stops) {
    grad.addColorStop(s.offset, s.color);
  }
  return grad;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function buildShapePath(ctx: CanvasRenderingContext2D, el: DesignShapeElement): void {
  const { width: w, height: h, shapeType, borderRadius = 0 } = el;
  if (shapeType === 'rect' || shapeType === 'rounded_rect' || shapeType === 'pill' || shapeType === 'badge') {
    const r =
      shapeType === 'pill'
        ? Math.min(w, h) / 2
        : shapeType === 'badge'
          ? 12
          : shapeType === 'rounded_rect'
            ? borderRadius || 20
            : borderRadius;
    drawRoundedRectPath(ctx, 0, 0, w, h, r);
    return;
  }
  if (shapeType === 'circle' || shapeType === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }
  if (shapeType === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    return;
  }
  if (shapeType === 'star') {
    ctx.beginPath();
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w, h) / 2;
    const innerR = outerR * 0.44;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    return;
  }
  if (shapeType === 'arrow') {
    const shaftH = h * 0.36;
    const shaftTop = (h - shaftH) / 2;
    const headX = w * 0.62;
    ctx.beginPath();
    ctx.moveTo(0, shaftTop);
    ctx.lineTo(headX, shaftTop);
    ctx.lineTo(headX, 0);
    ctx.lineTo(w, h / 2);
    ctx.lineTo(headX, h);
    ctx.lineTo(headX, shaftTop + shaftH);
    ctx.lineTo(0, shaftTop + shaftH);
    ctx.closePath();
    return;
  }
  // line
  drawRoundedRectPath(ctx, 0, 0, w, Math.max(2, h), Math.min(w, h) / 2);
}

function applyShadow(ctx: CanvasRenderingContext2D, shadow?: DesignShapeElement['shadow']): void {
  if (shadow?.enabled) {
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur;
    ctx.shadowOffsetX = shadow.offsetX;
    ctx.shadowOffsetY = shadow.offsetY;
  } else {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
}

async function renderBackgroundToCanvas(
  ctx: CanvasRenderingContext2D,
  bg: DesignBackground,
  width: number,
  height: number,
  forceTransparent: boolean,
): Promise<void> {
  if (forceTransparent || bg.type === 'transparent') {
    return;
  }
  if (bg.type === 'gradient' && bg.gradient) {
    ctx.fillStyle = createCanvasLinearGradient(ctx, bg.gradient, 0, 0, width, height);
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (bg.type === 'image' && bg.imageUrl) {
    ctx.fillStyle = bg.color || '#09090b';
    ctx.fillRect(0, 0, width, height);
    const img = await loadImage(bg.imageUrl);
    if (img) {
      ctx.save();
      ctx.globalAlpha = bg.opacity ?? 1;
      if (bg.blur && bg.blur > 0) {
        ctx.filter = `blur(${bg.blur}px)`;
      }
      const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.restore();
    }
    return;
  }
  ctx.fillStyle = bg.color || '#ffffff';
  ctx.fillRect(0, 0, width, height);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function detectDir(el: DesignTextElement): 'rtl' | 'ltr' {
  if (el.dir === 'rtl' || el.dir === 'ltr') return el.dir;
  return /[\u0600-\u06FF]/.test(el.text) ? 'rtl' : 'ltr';
}

function renderTextToCanvas(ctx: CanvasRenderingContext2D, el: DesignTextElement): void {
  if (el.bgFill && el.bgFill !== 'transparent') {
    ctx.save();
    ctx.fillStyle = el.bgFill;
    const pad = el.bgPadding ?? 0;
    drawRoundedRectPath(ctx, -pad, -pad, el.width + pad * 2, el.height + pad * 2, el.bgRadius ?? 0);
    ctx.fill();
    ctx.restore();
  }

  const fontStyle = el.italic ? 'italic ' : '';
  ctx.font = `${fontStyle}${el.fontWeight} ${el.fontSize}px ${el.fontFamily}`;
  ctx.textBaseline = 'top';
  const dir = detectDir(el);
  if ('direction' in ctx) {
    (ctx as CanvasRenderingContext2D & { direction: CanvasDirection }).direction = dir;
  }
  if ('letterSpacing' in ctx && el.letterSpacing) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      `${el.letterSpacing}px`;
  }

  const lines = wrapTextLines(ctx, el.text, Math.max(20, el.width));
  const linePx = el.fontSize * (el.lineHeight || 1.25);

  ctx.textAlign = el.align;
  const anchorX =
    el.align === 'center' ? el.width / 2 : el.align === 'right' ? el.width : 0;

  applyShadow(ctx, el.shadow);

  lines.forEach((line, idx) => {
    const y = idx * linePx;
    if (el.strokeColor && (el.strokeWidth ?? 0) > 0) {
      ctx.lineWidth = (el.strokeWidth ?? 0) * 2;
      ctx.strokeStyle = el.strokeColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, anchorX, y);
    }
    ctx.fillStyle = el.color;
    ctx.fillText(line, anchorX, y);

    if (el.underline && line.length > 0) {
      const m = ctx.measureText(line);
      const lineY = y + el.fontSize * 1.05;
      const startX =
        el.align === 'center'
          ? anchorX - m.width / 2
          : el.align === 'right'
            ? anchorX - m.width
            : anchorX;
      ctx.fillRect(startX, lineY, m.width, Math.max(2, el.fontSize * 0.06));
    }
  });
}

async function renderImageToCanvas(
  ctx: CanvasRenderingContext2D,
  el: DesignImageElement,
): Promise<void> {
  const img = await loadImage(el.src);
  if (!img) return;

  const filters = el.filters;
  const filterStr = filters
    ? `brightness(${filters.brightness}%) contrast(${filters.contrast}%) saturate(${filters.saturation}%) blur(${filters.blur}px) grayscale(${filters.grayscale}%)`
    : 'none';

  const drawImgOn = (targetCtx: CanvasRenderingContext2D, ox: number, oy: number) => {
    targetCtx.save();
    if (el.borderRadius && el.borderRadius > 0) {
      drawRoundedRectPath(targetCtx, ox, oy, el.width, el.height, el.borderRadius);
      targetCtx.clip();
    }
    targetCtx.translate(ox + el.width / 2, oy + el.height / 2);
    targetCtx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
    const scale =
      el.fit === 'contain'
        ? Math.min(el.width / img.naturalWidth, el.height / img.naturalHeight)
        : Math.max(el.width / img.naturalWidth, el.height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    targetCtx.filter = filterStr;
    targetCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    targetCtx.restore();
  };

  if (el.stickerStroke?.enabled && el.stickerStroke.width > 0) {
    const sw = el.stickerStroke.width;
    const pad = Math.ceil(sw + 4);
    const scratch = document.createElement('canvas');
    scratch.width = Math.max(1, Math.round(el.width + pad * 2));
    scratch.height = Math.max(1, Math.round(el.height + pad * 2));
    const sctx = scratch.getContext('2d');
    if (sctx) {
      // Create silhouette mask
      const mask = document.createElement('canvas');
      mask.width = scratch.width;
      mask.height = scratch.height;
      const mctx = mask.getContext('2d');
      if (mctx) {
        drawImgOn(mctx, pad, pad);
        mctx.globalCompositeOperation = 'source-in';
        mctx.fillStyle = el.stickerStroke.color || '#ffffff';
        mctx.fillRect(0, 0, mask.width, mask.height);

        const steps = 16;
        for (let i = 0; i < steps; i++) {
          const angle = (Math.PI * 2 * i) / steps;
          sctx.drawImage(mask, Math.cos(angle) * sw, Math.sin(angle) * sw);
        }
        sctx.drawImage(mask, 0, 0);
      }
      drawImgOn(sctx, pad, pad);

      applyShadow(ctx, el.shadow);
      ctx.drawImage(scratch, -pad, -pad);
      return;
    }
  }

  applyShadow(ctx, el.shadow);
  drawImgOn(ctx, 0, 0);
}

async function renderIconToCanvas(
  ctx: CanvasRenderingContext2D,
  el: DesignIconElement,
): Promise<void> {
  const svgMarkup = buildVectorIconSvgMarkup(
    el.iconName,
    el.color,
    el.strokeWidth ?? 2,
    Math.max(24, Math.round(Math.max(el.width, el.height))),
  );
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  const img = await loadImage(url);
  if (!img) return;
  applyShadow(ctx, el.shadow);
  ctx.drawImage(img, 0, 0, el.width, el.height);
}

export async function renderDesignPageToCanvas(
  page: DesignPage,
  width: number,
  height: number,
  options: ExportRenderOptions = {},
): Promise<HTMLCanvasElement> {
  const scale = options.scale ?? 2;
  const forceTransparent = Boolean(options.transparentBackground);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for export.');
  }

  ctx.save();
  ctx.scale(scale, scale);

  await renderBackgroundToCanvas(ctx, page.background, width, height, forceTransparent);

  for (const el of page.elements) {
    if (el.hidden) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, el.opacity ?? 1));
    ctx.translate(el.x + el.width / 2, el.y + el.height / 2);
    if (el.rotation) {
      ctx.rotate((el.rotation * Math.PI) / 180);
    }
    ctx.translate(-el.width / 2, -el.height / 2);

    if (el.kind === 'shape') {
      applyShadow(ctx, el.shadow);
      buildShapePath(ctx, el);
      if (el.gradient) {
        ctx.fillStyle = createCanvasLinearGradient(ctx, el.gradient, 0, 0, el.width, el.height);
        ctx.fill();
      } else if (el.fill && el.fill !== 'transparent') {
        ctx.fillStyle = el.fill;
        ctx.fill();
      }
      if (el.strokeColor && (el.strokeWidth ?? 0) > 0) {
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = el.strokeWidth ?? 1;
        ctx.strokeStyle = el.strokeColor;
        ctx.stroke();
      }
    } else if (el.kind === 'text') {
      renderTextToCanvas(ctx, el);
    } else if (el.kind === 'image') {
      await renderImageToCanvas(ctx, el);
    } else if (el.kind === 'icon') {
      await renderIconToCanvas(ctx, el);
    }

    ctx.restore();
  }

  ctx.restore();
  return canvas;
}

export async function exportPageToRasterBlob(
  page: DesignPage,
  width: number,
  height: number,
  format: 'png' | 'jpeg' | 'webp',
  options: ExportRenderOptions & { quality?: number } = {},
): Promise<Blob> {
  const canvas = await renderDesignPageToCanvas(page, width, height, {
    scale: options.scale ?? 2,
    transparentBackground:
      format === 'jpeg' ? false : options.transparentBackground ?? page.background.type === 'transparent',
  });

  if (format === 'jpeg' && (options.transparentBackground || page.background.type === 'transparent')) {
    const opaque = document.createElement('canvas');
    opaque.width = canvas.width;
    opaque.height = canvas.height;
    const octx = opaque.getContext('2d');
    if (octx) {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, opaque.width, opaque.height);
      octx.drawImage(canvas, 0, 0);
      return await new Promise<Blob>((resolve, reject) => {
        opaque.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG'))),
          'image/jpeg',
          options.quality ?? 0.92,
        );
      });
    }
  }

  const mime =
    format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${format}`))),
      mime,
      options.quality ?? 0.92,
    );
  });
}

function elementToSvgTransform(el: DesignElement): string {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  const rot = el.rotation ? ` rotate(${el.rotation} ${cx} ${cy})` : '';
  return `transform="translate(${el.x}, ${el.y})${rot ? '' : ''}"`.replace(
    'transform="',
    rot ? `transform="rotate(${el.rotation} ${cx} ${cy}) translate(` : 'transform="translate(',
  );
}

export function exportPageToSvgString(
  page: DesignPage,
  width: number,
  height: number,
  transparentBackground = false,
): string {
  const defs: string[] = [];
  const layers: string[] = [];

  if (!transparentBackground && page.background.type !== 'transparent') {
    if (page.background.type === 'gradient' && page.background.gradient) {
      const parsed = parseLinearGradient(page.background.gradient, width, height);
      const stopsXml = parsed.stops
        .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${escapeXml(s.color)}" />`)
        .join('');
      defs.push(
        `<linearGradient id="bg_grad" gradientTransform="rotate(${parsed.angleDeg - 90} 0.5 0.5)">${stopsXml}</linearGradient>`,
      );
      layers.push(`<rect width="${width}" height="${height}" fill="url(#bg_grad)" />`);
    } else if (page.background.type === 'image' && page.background.imageUrl) {
      layers.push(`<rect width="${width}" height="${height}" fill="${escapeXml(page.background.color || '#09090b')}" />`);
      layers.push(
        `<image href="${escapeXml(page.background.imageUrl)}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" opacity="${page.background.opacity ?? 1}" />`,
      );
    } else {
      layers.push(
        `<rect width="${width}" height="${height}" fill="${escapeXml(page.background.color || '#ffffff')}" />`,
      );
    }
  }

  page.elements.forEach((el, idx) => {
    if (el.hidden) return;
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const transform = el.rotation
      ? `rotate(${el.rotation} ${cx} ${cy}) translate(${el.x} ${el.y})`
      : `translate(${el.x} ${el.y})`;
    const opacityAttr = el.opacity < 1 ? ` opacity="${el.opacity}"` : '';
    void elementToSvgTransform;

    if (el.kind === 'shape') {
      let fillAttr = escapeXml(el.fill || 'transparent');
      if (el.gradient) {
        const parsed = parseLinearGradient(el.gradient, el.width, el.height);
        const gid = `shp_grad_${idx}`;
        const stopsXml = parsed.stops
          .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${escapeXml(s.color)}" />`)
          .join('');
        defs.push(`<linearGradient id="${gid}">${stopsXml}</linearGradient>`);
        fillAttr = `url(#${gid})`;
      }
      const strokeAttr =
        el.strokeColor && (el.strokeWidth ?? 0) > 0
          ? ` stroke="${escapeXml(el.strokeColor)}" stroke-width="${el.strokeWidth}"`
          : '';
      if (el.shapeType === 'circle' || el.shapeType === 'ellipse') {
        layers.push(
          `<g transform="${transform}"${opacityAttr}><ellipse cx="${el.width / 2}" cy="${el.height / 2}" rx="${el.width / 2}" ry="${el.height / 2}" fill="${fillAttr}"${strokeAttr} /></g>`,
        );
      } else if (el.shapeType === 'triangle') {
        layers.push(
          `<g transform="${transform}"${opacityAttr}><polygon points="${el.width / 2},0 ${el.width},${el.height} 0,${el.height}" fill="${fillAttr}"${strokeAttr} /></g>`,
        );
      } else {
        const rx =
          el.shapeType === 'pill'
            ? Math.min(el.width, el.height) / 2
            : el.shapeType === 'badge'
              ? 12
              : el.shapeType === 'rounded_rect'
                ? el.borderRadius ?? 20
                : el.borderRadius ?? 0;
        layers.push(
          `<g transform="${transform}"${opacityAttr}><rect width="${el.width}" height="${el.height}" rx="${rx}" fill="${fillAttr}"${strokeAttr} /></g>`,
        );
      }
    } else if (el.kind === 'icon') {
      const innerSvg = buildVectorIconSvgMarkup(
        el.iconName,
        el.color,
        el.strokeWidth ?? 2,
        Math.round(Math.max(el.width, el.height)),
      )
        .replace(/<svg[^>]*>/, '')
        .replace(/<\/svg>/, '');
      const sx = el.width / 24;
      const sy = el.height / 24;
      layers.push(
        `<g transform="${transform} scale(${sx} ${sy})"${opacityAttr} fill="none" stroke="${escapeXml(el.color)}" stroke-width="${el.strokeWidth ?? 2}" stroke-linecap="round" stroke-linejoin="round">${innerSvg}</g>`,
      );
    } else if (el.kind === 'image') {
      const preserve = el.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice';
      layers.push(
        `<g transform="${transform}"${opacityAttr}><image href="${escapeXml(el.src)}" width="${el.width}" height="${el.height}" preserveAspectRatio="${preserve}" /></g>`,
      );
    } else if (el.kind === 'text') {
      const dir = detectDir(el);
      const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
      const anchorX = el.align === 'center' ? el.width / 2 : el.align === 'right' ? el.width : 0;
      const linePx = el.fontSize * (el.lineHeight || 1.25);
      const tspans = el.text
        .split('\n')
        .map(
          (line, lidx) =>
            `<tspan x="${anchorX}" dy="${lidx === 0 ? el.fontSize : linePx}">${escapeXml(line || ' ')}</tspan>`,
        )
        .join('');
      layers.push(
        `<g transform="${transform}"${opacityAttr}><text x="${anchorX}" y="0" direction="${dir}" text-anchor="${anchor}" fill="${escapeXml(el.color)}" font-family="${escapeXml(el.fontFamily)}" font-size="${el.fontSize}" font-weight="${el.fontWeight}"${el.italic ? ' font-style="italic"' : ''}>${tspans}</text></g>`,
      );
    }
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n  <defs>${defs.join('')}</defs>\n  ${layers.join('\n  ')}\n</svg>`;
}

export interface PdfPageJpegInput {
  widthPx: number;
  heightPx: number;
  pixelWidth: number;
  pixelHeight: number;
  jpegBytes: Uint8Array;
}

/**
 * Pure zero-dependency PDF 1.4 multi-page binary builder.
 * Embeds each page's high-DPI rasterized JPEG (`/DCTDecode`) at exact PDF point
 * dimensions (`px * 0.75`, e.g., A4 1240x1754 -> 595.28 x 841.89 pt),
 * preserving 100% of Arabic RTL glyphs, gradients, and sticker outlines.
 */
export function buildPdfFromPageJpegs(pages: PdfPageJpegInput[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0]; // 1-indexed object offsets; 0 is unused free object

  // Object 1: Catalog, Object 2: Pages
  // Each page uses 3 objects: Page (3 + i*3), Content (4 + i*3), Image XObject (5 + i*3)
  const pageObjIds = pages.map((_, i) => 3 + i * 3);

  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );

  pages.forEach((pg, i) => {
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imageId = 5 + i * 3;

    // A4 1240x1754 maps cleanly to standard 595.28 x 841.89 pt; others scale at 72/96 = 0.75
    const isA4 = pg.widthPx === 1240 && pg.heightPx === 1754;
    const ptW = isA4 ? 595.28 : Number((pg.widthPx * 0.75).toFixed(2));
    const ptH = isA4 ? 841.89 : Number((pg.heightPx * 0.75).toFixed(2));

    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im1 Do\nQ\n`;

    offsets[pageId] = offset;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im1 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );

    offsets[contentId] = offset;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`,
    );

    offsets[imageId] = offset;
    pushStr(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.pixelWidth} /Height ${pg.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpegBytes.byteLength} >>\nstream\n`,
    );
    pushBytes(pg.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = offset;
  const totalObjects = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjects; id++) {
    const line = `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    pushStr(line);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export async function exportProjectToPdfBlob(
  project: DesignProject,
  scale: 1 | 2 | 3 = 2,
): Promise<Blob> {
  const inputs: PdfPageJpegInput[] = [];
  for (const page of project.pages) {
    const canvas = await renderDesignPageToCanvas(page, project.width, project.height, {
      scale,
      transparentBackground: false,
    });
    // Ensure white backing if page had transparent background
    const finalCanvas =
      page.background.type === 'transparent'
        ? (() => {
            const c = document.createElement('canvas');
            c.width = canvas.width;
            c.height = canvas.height;
            const cx = c.getContext('2d');
            if (cx) {
              cx.fillStyle = '#ffffff';
              cx.fillRect(0, 0, c.width, c.height);
              cx.drawImage(canvas, 0, 0);
            }
            return c;
          })()
        : canvas;

    const blob = await new Promise<Blob>((resolve, reject) => {
      finalCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PDF page JPEG encoding failed'))),
        'image/jpeg',
        0.93,
      );
    });
    const jpegBytes = new Uint8Array(await blob.arrayBuffer());
    inputs.push({
      widthPx: project.width,
      heightPx: project.height,
      pixelWidth: finalCanvas.width,
      pixelHeight: finalCanvas.height,
      jpegBytes,
    });
  }
  return buildPdfFromPageJpegs(inputs);
}

export async function exportProjectToZipBlob(
  project: DesignProject,
  scale: 1 | 2 | 3 = 2,
  transparentBackground = false,
): Promise<Blob> {
  const entries = [];
  for (let i = 0; i < project.pages.length; i++) {
    const page = project.pages[i];
    const blob = await exportPageToRasterBlob(page, project.width, project.height, 'png', {
      scale,
      transparentBackground: transparentBackground || page.background.type === 'transparent',
    });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const safePageName = page.name.replace(/[^\p{L}\p{N}_-]+/gu, '_');
    entries.push({
      filename: `${String(i + 1).padStart(2, '0')}_${safePageName || 'Page'}.png`,
      content: bytes,
    });
  }
  return buildZipBlob(entries);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
