/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Instant browser Canvas/`ImageBitmap` Image Converter:
 * Supports PNG, JPG, WebP, AVIF, pure-TS 24-bit BMP, multi-size PNG-in-ICO (32/64/256px),
 * and single or merged multi-image PDF export (reusing NL's zero-dep PDF 1.4 builder).
 */

import { buildPdfFromPageJpegs, type PdfPageJpegInput } from '../design/designExporter';
import type { ImageConversionOptions, ImageTargetFormat } from './converter.types';

/**
 * Encodes raw RGBA `ImageData` bytes into a standard 24-bit bottom-up Windows BMP Blob.
 */
export function encodeImageDataToBmpBlob(imageData: ImageData): Blob {
  const { width, height, data } = imageData;
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstRowOffset = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const sIdx = (srcRow * width + x) * 4;
      const dIdx = dstRowOffset + x * 3;
      const alpha = data[sIdx + 3] / 255;
      // Composite alpha onto white backing for 24-bit BMP
      const r = Math.round(data[sIdx] * alpha + 255 * (1 - alpha));
      const g = Math.round(data[sIdx + 1] * alpha + 255 * (1 - alpha));
      const b = Math.round(data[sIdx + 2] * alpha + 255 * (1 - alpha));
      out[dIdx] = b;
      out[dIdx + 1] = g;
      out[dIdx + 2] = r;
    }
  }

  return new Blob([out], { type: 'image/bmp' });
}

/**
 * Packs one or more PNG-encoded icon sizes (e.g. 32, 64, 256px) into a single
 * standards-compliant multi-resolution `.ico` container.
 */
export function buildIcoBlobFromPngEntries(
  entries: Array<{ size: number; pngBytes: Uint8Array }>,
): Blob {
  if (entries.length === 0) {
    throw new Error('لا توجد أيقونات لتغليفها في ملف ICO.');
  }

  const headerSize = 6 + entries.length * 16;
  const totalBytes = entries.reduce((sum, e) => sum + e.pngBytes.byteLength, headerSize);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, entries.length, true);

  let dataOffset = headerSize;
  entries.forEach((entry, idx) => {
    const dirPos = 6 + idx * 16;
    const dimByte = entry.size >= 256 ? 0 : entry.size & 0xff;
    out[dirPos] = dimByte; // width
    out[dirPos + 1] = dimByte; // height
    out[dirPos + 2] = 0; // palette count
    out[dirPos + 3] = 0; // reserved
    view.setUint16(dirPos + 4, 1, true); // color planes
    view.setUint16(dirPos + 6, 32, true); // 32-bit RGBA PNG
    view.setUint32(dirPos + 8, entry.pngBytes.byteLength, true);
    view.setUint32(dirPos + 12, dataOffset, true);

    out.set(entry.pngBytes, dataOffset);
    dataOffset += entry.pngBytes.byteLength;
  });

  return new Blob([out], { type: 'image/x-icon' });
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement (e.g., SVG)
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر فك تشفير الصورة في المتصفح.'));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width || 512,
      height: img.naturalHeight || img.height || 512,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error(`المتصفح لم يتمكن من التصدير بصيغة ${mime}.`));
        else resolve(blob);
      },
      mime,
      quality,
    );
  });
}

function computeCroppedSourceRect(
  srcW: number,
  srcH: number,
  cropAspect: ImageConversionOptions['cropAspect'],
): { sx: number; sy: number; sw: number; sh: number } {
  if (cropAspect === 'none') {
    return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  }
  const targetRatio =
    cropAspect === '1:1' ? 1 : cropAspect === '16:9' ? 16 / 9 : 9 / 16;
  const srcRatio = srcW / Math.max(1, srcH);

  if (srcRatio > targetRatio) {
    const sw = Math.round(srcH * targetRatio);
    const sx = Math.round((srcW - sw) / 2);
    return { sx, sy: 0, sw, sh: srcH };
  }
  const sh = Math.round(srcW / targetRatio);
  const sy = Math.round((srcH - sh) / 2);
  return { sx: 0, sy, sw: srcW, sh };
}

export async function renderImageToTransformedCanvas(
  file: File,
  options: ImageConversionOptions,
): Promise<HTMLCanvasElement> {
  const decoded = await decodeImageSource(file);
  try {
    const { sx, sy, sw, sh } = computeCroppedSourceRect(
      decoded.width,
      decoded.height,
      options.cropAspect,
    );

    const swapped = options.rotateDeg === 90 || options.rotateDeg === 270;
    const rawOutW = swapped ? sh : sw;
    const rawOutH = swapped ? sw : sh;

    const maxW = Number(options.maxWidth) > 0 ? Number(options.maxWidth) : Infinity;
    const maxH = Number(options.maxHeight) > 0 ? Number(options.maxHeight) : Infinity;
    const scale = Math.min(1, maxW / rawOutW, maxH / rawOutH);

    const outW = Math.max(1, Math.round(rawOutW * scale));
    const outH = Math.max(1, Math.round(rawOutH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة سياق الرسم في المتصفح.');
    }

    if (options.grayscale) {
      ctx.filter = 'grayscale(100%)';
    }

    ctx.save();
    ctx.translate(outW / 2, outH / 2);
    if (options.rotateDeg) {
      ctx.rotate((options.rotateDeg * Math.PI) / 180);
    }
    ctx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);

    const drawW = swapped ? outH : outW;
    const drawH = swapped ? outW : outH;
    ctx.drawImage(decoded.source, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    return canvas;
  } finally {
    decoded.cleanup();
  }
}

export async function renderCanvasToJpegPdfInput(
  canvas: HTMLCanvasElement,
  quality = 0.92,
): Promise<PdfPageJpegInput> {
  const whiteCanvas = document.createElement('canvas');
  whiteCanvas.width = canvas.width;
  whiteCanvas.height = canvas.height;
  const ctx = whiteCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, whiteCanvas.width, whiteCanvas.height);
    ctx.drawImage(canvas, 0, 0);
  }
  const jpgBlob = await canvasToBlob(whiteCanvas, 'image/jpeg', quality);
  const jpegBytes = new Uint8Array(await jpgBlob.arrayBuffer());
  return {
    widthPx: canvas.width,
    heightPx: canvas.height,
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    jpegBytes,
  };
}

export async function convertImageFile(
  file: File,
  options: ImageConversionOptions,
): Promise<{ blob: Blob; ext: ImageTargetFormat; fallbackNotice?: string }> {
  const canvas = await renderImageToTransformedCanvas(file, options);
  const quality = Math.max(0.1, Math.min(1, (options.qualityPercent || 88) / 100));

  switch (options.target) {
    case 'png': {
      const blob = await canvasToBlob(canvas, 'image/png');
      return { blob, ext: 'png' };
    }
    case 'jpg': {
      const whiteCanvas = document.createElement('canvas');
      whiteCanvas.width = canvas.width;
      whiteCanvas.height = canvas.height;
      const wCtx = whiteCanvas.getContext('2d');
      if (wCtx) {
        wCtx.fillStyle = '#ffffff';
        wCtx.fillRect(0, 0, whiteCanvas.width, whiteCanvas.height);
        wCtx.drawImage(canvas, 0, 0);
      }
      const blob = await canvasToBlob(whiteCanvas, 'image/jpeg', quality);
      return { blob, ext: 'jpg' };
    }
    case 'webp': {
      const blob = await canvasToBlob(canvas, 'image/webp', quality);
      return { blob, ext: 'webp' };
    }
    case 'avif': {
      const blob = await canvasToBlob(canvas, 'image/avif', quality);
      // Browsers without AVIF encoder silently fall back to PNG in canvas.toBlob
      if (blob.type === 'image/avif') {
        return { blob, ext: 'avif' };
      }
      const webpFallback = await canvasToBlob(canvas, 'image/webp', quality);
      return {
        blob: webpFallback,
        ext: 'webp',
        fallbackNotice:
          'متصفحك لا يدعم ترميز AVIF حالياً — تم التحويل تلقائياً إلى WebP بجودة عالية.',
      };
    }
    case 'bmp': {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر قراءة بيانات البكسل.');
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return { blob: encodeImageDataToBmpBlob(imageData), ext: 'bmp' };
    }
    case 'ico': {
      const sizes = [32, 64, 256];
      const entries: Array<{ size: number; pngBytes: Uint8Array }> = [];
      for (const size of sizes) {
        const iconCanvas = document.createElement('canvas');
        iconCanvas.width = size;
        iconCanvas.height = size;
        const iCtx = iconCanvas.getContext('2d');
        if (!iCtx) continue;
        // Center-contain into square icon canvas
        const scale = Math.min(size / canvas.width, size / canvas.height);
        const dw = Math.round(canvas.width * scale);
        const dh = Math.round(canvas.height * scale);
        const dx = Math.round((size - dw) / 2);
        const dy = Math.round((size - dh) / 2);
        iCtx.imageSmoothingQuality = 'high';
        iCtx.drawImage(canvas, dx, dy, dw, dh);
        const pngBlob = await canvasToBlob(iconCanvas, 'image/png');
        entries.push({ size, pngBytes: new Uint8Array(await pngBlob.arrayBuffer()) });
      }
      return { blob: buildIcoBlobFromPngEntries(entries), ext: 'ico' };
    }
    case 'pdf': {
      const pdfInput = await renderCanvasToJpegPdfInput(canvas, Math.max(0.85, quality));
      return { blob: buildPdfFromPageJpegs([pdfInput]), ext: 'pdf' };
    }
  }
}

export async function mergeImagesToSinglePdf(
  files: File[],
  options: ImageConversionOptions,
): Promise<Blob> {
  const quality = Math.max(0.85, Math.min(1, (options.qualityPercent || 90) / 100));
  const pages: PdfPageJpegInput[] = [];
  for (const file of files) {
    const canvas = await renderImageToTransformedCanvas(file, options);
    pages.push(await renderCanvasToJpegPdfInput(canvas, quality));
  }
  return buildPdfFromPageJpegs(pages);
}
