/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Exhaustive Browser Image Converter:
 * Supports PNG, JPG, WebP, AVIF, pure-TS 24-bit BMP, pure-TS uncompressed 24-bit TIFF,
 * pure-TS GIF89a (256-color LZW), multi-size PNG-in-ICO (16..256px), SVG wrapper,
 * single or merged multi-image PDF export, exotic image FFmpeg decode fallback
 * (TIFF/TGA/PPM/PSD/HEIC), and animated GIF/WebP -> MP4/WebM/MOV video conversion.
 */

import { buildPdfFromPageJpegs, type PdfPageJpegInput } from '../design/designExporter';
import type {
  ConverterStageUpdate,
  ImageConversionOptions,
  ImageTargetFormat,
} from './converter.types';
import { convertImageToVideoViaFfmpeg, decodeExoticImageViaFfmpeg } from './ffmpegEngine';

function parseHexColor(hex: string | undefined): [number, number, number] {
  const clean = (hex || '#ffffff').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(1, 3), 16),
      parseInt(clean.slice(3, 5), 16),
      parseInt(clean.slice(5, 7), 16),
    ];
  }
  return [255, 255, 255];
}

/**
 * Encodes raw RGBA `ImageData` bytes into a standard 24-bit bottom-up Windows BMP Blob.
 */
export function encodeImageDataToBmpBlob(
  imageData: ImageData,
  backgroundColor = '#ffffff',
): Blob {
  const { width, height, data } = imageData;
  const [bgR, bgG, bgB] = parseHexColor(backgroundColor);
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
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
      out[dIdx] = Math.round(data[sIdx + 2] * alpha + bgB * (1 - alpha));
      out[dIdx + 1] = Math.round(data[sIdx + 1] * alpha + bgG * (1 - alpha));
      out[dIdx + 2] = Math.round(data[sIdx] * alpha + bgR * (1 - alpha));
    }
  }

  return new Blob([out], { type: 'image/bmp' });
}

/**
 * Encodes RGBA `ImageData` into a standards-compliant uncompressed 24-bit RGB TIFF Blob.
 */
export function encodeImageDataToTiffBlob(
  imageData: ImageData,
  backgroundColor = '#ffffff',
): Blob {
  const { width, height, data } = imageData;
  const [bgR, bgG, bgB] = parseHexColor(backgroundColor);
  const pixelBytes = width * height * 3;
  const numEntries = 10;
  const ifdOffset = 8;
  const ifdSize = 2 + numEntries * 12 + 4;
  const bpsOffset = ifdOffset + ifdSize; // 6 bytes (3 x uint16)
  const pixelOffset = bpsOffset + 6;
  const totalSize = pixelOffset + pixelBytes;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // Little-endian TIFF header ('II', 42, IFD offset)
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  view.setUint16(ifdOffset, numEntries, true);
  let pos = ifdOffset + 2;
  const writeTag = (tag: number, type: number, count: number, valueOrOffset: number) => {
    view.setUint16(pos, tag, true);
    view.setUint16(pos + 2, type, true);
    view.setUint32(pos + 4, count, true);
    view.setUint32(pos + 8, valueOrOffset, true);
    pos += 12;
  };

  writeTag(256, 4, 1, width); // ImageWidth
  writeTag(257, 4, 1, height); // ImageLength
  writeTag(258, 3, 3, bpsOffset); // BitsPerSample (8, 8, 8)
  writeTag(259, 3, 1, 1); // Compression = None
  writeTag(262, 3, 1, 2); // PhotometricInterpretation = RGB
  writeTag(273, 4, 1, pixelOffset); // StripOffsets
  writeTag(277, 3, 1, 3); // SamplesPerPixel = 3
  writeTag(278, 4, 1, height); // RowsPerStrip
  writeTag(279, 4, 1, pixelBytes); // StripByteCounts
  writeTag(284, 3, 1, 1); // PlanarConfiguration = Chunky
  view.setUint32(pos, 0, true); // Next IFD = 0

  view.setUint16(bpsOffset, 8, true);
  view.setUint16(bpsOffset + 2, 8, true);
  view.setUint16(bpsOffset + 4, 8, true);

  let dst = pixelOffset;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    out[dst++] = Math.round(data[i] * a + bgR * (1 - a));
    out[dst++] = Math.round(data[i + 1] * a + bgG * (1 - a));
    out[dst++] = Math.round(data[i + 2] * a + bgB * (1 - a));
  }

  return new Blob([out], { type: 'image/tiff' });
}

/**
 * Pure-TS GIF89a encoder using a 6x6x6 RGB cube + 40-step grayscale 256-color
 * Global Color Table and standard variable-width LZW compression.
 */
export function encodeImageDataToGifBlob(
  imageData: ImageData,
  backgroundColor = '#ffffff',
): Blob {
  const { width, height, data } = imageData;
  const [bgR, bgG, bgB] = parseHexColor(backgroundColor);

  // Build 256-entry palette: 0..215 = 6x6x6 web cube, 216..255 = grayscale ramp
  const palette = new Uint8Array(256 * 3);
  let pIdx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[pIdx++] = Math.round((r * 255) / 5);
        palette[pIdx++] = Math.round((g * 255) / 5);
        palette[pIdx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i * 255) / 39);
    palette[pIdx++] = v;
    palette[pIdx++] = v;
    palette[pIdx++] = v;
  }

  const indices = new Uint8Array(width * height);
  for (let i = 0, px = 0; i < data.length; i += 4, px++) {
    const a = data[i + 3] / 255;
    const r = Math.round(data[i] * a + bgR * (1 - a));
    const g = Math.round(data[i + 1] * a + bgG * (1 - a));
    const b = Math.round(data[i + 2] * a + bgB * (1 - a));
    const ri = Math.round((r * 5) / 255);
    const gi = Math.round((g * 5) / 255);
    const bi = Math.round((b * 5) / 255);
    indices[px] = ri * 36 + gi * 6 + bi;
  }

  // LZW encode (minCodeSize = 8)
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const lzwBytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const dict = new Map<number, number>();

  const emitCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      lzwBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  emitCode(clearCode);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
    } else {
      emitCode(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode);
        dict.clear();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }
  emitCode(prefix);
  emitCode(eoiCode);
  if (bitCount > 0) {
    lzwBytes.push(bitBuf & 0xff);
  }

  const chunks: Uint8Array[] = [];
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // GIF89a
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf7; // Global Color Table, 8-bit, 256 colors
  header[11] = 0;
  header[12] = 0;
  chunks.push(header, palette);

  const imgDesc = new Uint8Array(11);
  imgDesc[0] = 0x2c; // Image Separator
  imgDesc[5] = width & 0xff;
  imgDesc[6] = (width >> 8) & 0xff;
  imgDesc[7] = height & 0xff;
  imgDesc[8] = (height >> 8) & 0xff;
  imgDesc[9] = 0;
  imgDesc[10] = minCodeSize;
  chunks.push(imgDesc);

  for (let offset = 0; offset < lzwBytes.length; offset += 255) {
    const len = Math.min(255, lzwBytes.length - offset);
    const sub = new Uint8Array(len + 1);
    sub[0] = len;
    for (let j = 0; j < len; j++) {
      sub[j + 1] = lzwBytes[offset + j];
    }
    chunks.push(sub);
  }

  chunks.push(new Uint8Array([0x00, 0x3b])); // Block terminator + Trailer
  return new Blob(chunks as BlobPart[], { type: 'image/gif' });
}

/**
 * Packs one or more PNG-encoded icon sizes (16..256px) into a single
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

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);

  let dataOffset = headerSize;
  entries.forEach((entry, idx) => {
    const dirPos = 6 + idx * 16;
    const dimByte = entry.size >= 256 ? 0 : entry.size & 0xff;
    out[dirPos] = dimByte;
    out[dirPos + 1] = dimByte;
    out[dirPos + 2] = 0;
    out[dirPos + 3] = 0;
    view.setUint16(dirPos + 4, 1, true);
    view.setUint16(dirPos + 6, 32, true);
    view.setUint32(dirPos + 8, entry.pngBytes.byteLength, true);
    view.setUint32(dirPos + 12, dataOffset, true);

    out.set(entry.pngBytes, dataOffset);
    dataOffset += entry.pngBytes.byteLength;
  });

  return new Blob([out], { type: 'image/x-icon' });
}

async function decodeBlobDirectly(blob: Blob): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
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

  const url = URL.createObjectURL(blob);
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

async function decodeImageSource(
  file: File,
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  try {
    return await decodeBlobDirectly(file);
  } catch {
    // Fallback for exotic formats (TIFF, TGA, PPM, PSD, HEIC) via FFmpeg.wasm
    onProgress?.({
      stage: 'converting',
      percent: 24,
      detail: 'جاري فك تشفير صيغة الصورة المتقدمة عبر المحرك...',
    });
    const decodedPng = await decodeExoticImageViaFfmpeg(file, onProgress);
    return decodeBlobDirectly(decodedPng);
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
    cropAspect === '1:1'
      ? 1
      : cropAspect === '16:9'
        ? 16 / 9
        : cropAspect === '9:16'
          ? 9 / 16
          : cropAspect === '4:3'
            ? 4 / 3
            : 4 / 5;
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
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<HTMLCanvasElement> {
  const decoded = await decodeImageSource(file, onProgress);
  try {
    let { sx, sy, sw, sh } = computeCroppedSourceRect(
      decoded.width,
      decoded.height,
      options.cropAspect,
    );

    const swapped = options.rotateDeg === 90 || options.rotateDeg === 270;
    const rawOutW = swapped ? sh : sw;
    const rawOutH = swapped ? sw : sh;

    const reqW = Number(options.maxWidth) > 0 ? Math.round(Number(options.maxWidth)) : null;
    const reqH = Number(options.maxHeight) > 0 ? Math.round(Number(options.maxHeight)) : null;
    const resizeMode = options.resizeMode || 'fit';

    let outW = rawOutW;
    let outH = rawOutH;

    if (resizeMode === 'exact' && reqW && reqH) {
      outW = reqW;
      outH = reqH;
    } else if (resizeMode === 'cover' && reqW && reqH) {
      outW = reqW;
      outH = reqH;
      const targetRatio = swapped ? reqH / reqW : reqW / reqH;
      const curRatio = sw / Math.max(1, sh);
      if (curRatio > targetRatio) {
        const newSw = Math.round(sh * targetRatio);
        sx += Math.round((sw - newSw) / 2);
        sw = newSw;
      } else {
        const newSh = Math.round(sw / targetRatio);
        sy += Math.round((sh - newSh) / 2);
        sh = newSh;
      }
    } else {
      const maxW = reqW ?? Infinity;
      const maxH = reqH ?? Infinity;
      const scale = Math.min(1, maxW / rawOutW, maxH / rawOutH);
      outW = Math.max(1, Math.round(rawOutW * scale));
      outH = Math.max(1, Math.round(rawOutH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, outW);
    canvas.height = Math.max(1, outH);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة سياق الرسم في المتصفح.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (options.grayscale) {
      ctx.filter = 'grayscale(100%)';
    }

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    if (options.rotateDeg) {
      ctx.rotate((options.rotateDeg * Math.PI) / 180);
    }
    ctx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);

    const drawW = swapped ? canvas.height : canvas.width;
    const drawH = swapped ? canvas.width : canvas.height;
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
  backgroundColor = '#ffffff',
): Promise<PdfPageJpegInput> {
  const filledCanvas = document.createElement('canvas');
  filledCanvas.width = canvas.width;
  filledCanvas.height = canvas.height;
  const ctx = filledCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, filledCanvas.width, filledCanvas.height);
    ctx.drawImage(canvas, 0, 0);
  }
  const jpgBlob = await canvasToBlob(filledCanvas, 'image/jpeg', quality);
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
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<{ blob: Blob; ext: ImageTargetFormat; fallbackNotice?: string }> {
  // Animated GIF/WebP or still image -> Video via FFmpeg.wasm
  if (options.target === 'mp4' || options.target === 'webm' || options.target === 'mov') {
    const res = await convertImageToVideoViaFfmpeg(file, options.target, onProgress);
    return {
      blob: res.blob,
      ext: options.target,
      fallbackNotice: res.notice,
    };
  }

  const canvas = await renderImageToTransformedCanvas(file, options, onProgress);
  const quality = Math.max(0.1, Math.min(1, (options.qualityPercent || 88) / 100));
  const bg = options.backgroundColor || '#ffffff';

  switch (options.target) {
    case 'png': {
      const blob = await canvasToBlob(canvas, 'image/png');
      return { blob, ext: 'png' };
    }
    case 'jpg': {
      const filled = document.createElement('canvas');
      filled.width = canvas.width;
      filled.height = canvas.height;
      const wCtx = filled.getContext('2d');
      if (wCtx) {
        wCtx.fillStyle = bg;
        wCtx.fillRect(0, 0, filled.width, filled.height);
        wCtx.drawImage(canvas, 0, 0);
      }
      const blob = await canvasToBlob(filled, 'image/jpeg', quality);
      return { blob, ext: 'jpg' };
    }
    case 'webp': {
      const blob = await canvasToBlob(canvas, 'image/webp', quality);
      return { blob, ext: 'webp' };
    }
    case 'avif': {
      const blob = await canvasToBlob(canvas, 'image/avif', quality);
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
      return { blob: encodeImageDataToBmpBlob(imageData, bg), ext: 'bmp' };
    }
    case 'tiff': {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر قراءة بيانات البكسل.');
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return { blob: encodeImageDataToTiffBlob(imageData, bg), ext: 'tiff' };
    }
    case 'gif': {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر قراءة بيانات البكسل.');
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return { blob: encodeImageDataToGifBlob(imageData, bg), ext: 'gif' };
    }
    case 'svg': {
      const pngDataUrl = canvas.toDataURL('image/png');
      const svgMarkup = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">\n  <image width="${canvas.width}" height="${canvas.height}" href="${pngDataUrl}" />\n</svg>\n`;
      return { blob: new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }), ext: 'svg' };
    }
    case 'ico': {
      const maxSize = options.icoSize || 256;
      const allSizes = [16, 32, 48, 64, 128, 256].filter((s) => s <= maxSize);
      const sizes = allSizes.length > 0 ? allSizes : [32, 64, 256];
      const entries: Array<{ size: number; pngBytes: Uint8Array }> = [];
      for (const size of sizes) {
        const iconCanvas = document.createElement('canvas');
        iconCanvas.width = size;
        iconCanvas.height = size;
        const iCtx = iconCanvas.getContext('2d');
        if (!iCtx) continue;
        const scale = Math.min(size / canvas.width, size / canvas.height);
        const dw = Math.max(1, Math.round(canvas.width * scale));
        const dh = Math.max(1, Math.round(canvas.height * scale));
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
      const pdfInput = await renderCanvasToJpegPdfInput(canvas, Math.max(0.85, quality), bg);
      return { blob: buildPdfFromPageJpegs([pdfInput]), ext: 'pdf' };
    }
  }
}

export async function mergeImagesToSinglePdf(
  files: File[],
  options: ImageConversionOptions,
): Promise<Blob> {
  const quality = Math.max(0.85, Math.min(1, (options.qualityPercent || 90) / 100));
  const bg = options.backgroundColor || '#ffffff';
  const pages: PdfPageJpegInput[] = [];
  for (const file of files) {
    const canvas = await renderImageToTransformedCanvas(file, options);
    pages.push(await renderCanvasToJpegPdfInput(canvas, quality, bg));
  }
  return buildPdfFromPageJpegs(pages);
}
