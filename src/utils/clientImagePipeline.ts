/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-dependency browser-side image compression, ThumbHash extraction,
 * SHA-256 content hashing, and video poster frame extraction pipeline.
 */

import { encodeThumbHashBase64, rgbaToThumbHash } from './thumbhash';

export type MediaImageCategory = 'avatar' | 'cover' | 'room' | 'background';

export interface PreparedImageResult {
  blob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  sizeBytes: number;
  width: number;
  height: number;
  sha256: string;
  thumbhash: string;
}

export interface ExtractedVideoPosterResult {
  posterBlob: Blob;
  posterSha256: string;
  posterThumbhash: string;
  posterContentType: 'image/webp' | 'image/jpeg';
  posterSizeBytes: number;
  width: number;
  height: number;
}

interface ImageCategoryPreset {
  maxDimension: number;
  quality: number;
}

const CATEGORY_PRESETS: Record<MediaImageCategory, ImageCategoryPreset> = {
  avatar: { maxDimension: 512, quality: 0.82 },
  cover: { maxDimension: 1600, quality: 0.82 },
  room: { maxDimension: 1600, quality: 0.82 },
  background: { maxDimension: 1920, quality: 0.84 },
};

const THUMBHASH_MAX_DIM = 96; // safely <= 100x100 limit
const FALLBACK_JPEG_QUALITY = 0.82;

let webpSupportPromise: Promise<boolean> | null = null;

/**
 * Cached singleton probe for native browser WebP encoding support.
 * Returns `false` on older Safari builds that silently fall back to PNG.
 */
export function supportsWebPEncoding(): Promise<boolean> {
  if (webpSupportPromise) return webpSupportPromise;

  webpSupportPromise = (async () => {
    try {
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 2, 2);

        const blob = await new Promise<Blob | null>((resolve) => {
          try {
            canvas.toBlob((result) => resolve(result), 'image/webp', 0.8);
          } catch {
            resolve(null);
          }
        });
        return blob !== null && blob.type === 'image/webp';
      }

      if (typeof OffscreenCanvas !== 'undefined') {
        const oc = new OffscreenCanvas(2, 2);
        const ctx = oc.getContext('2d');
        if (!ctx) return false;
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 2, 2);
        const blob = await oc.convertToBlob({ type: 'image/webp', quality: 0.8 });
        return blob !== null && blob.type === 'image/webp';
      }

      return false;
    } catch {
      return false;
    }
  })();

  return webpSupportPromise;
}

/**
 * Computes lowercase SHA-256 hex digest for any Blob/File via Web Crypto API.
 */
export async function computeBlobSha256Hex(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

interface DecodedImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageSource(blob: Blob): Promise<DecodedImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const width = bitmap.width;
      const height = bitmap.height;
      if (width > 0 && height > 0) {
        return {
          source: bitmap,
          width,
          height,
          cleanup: () => {
            try {
              bitmap.close();
            } catch {
              // ignore close error
            }
          },
        };
      }
      bitmap.close();
    } catch {
      // Fall through to HTMLImageElement fallback
    }
  }

  return new Promise<DecodedImageSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (width <= 0 || height <= 0) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Image has invalid dimensions.'));
        return;
      }
      resolve({
        source: img,
        width,
        height,
        cleanup: () => {
          URL.revokeObjectURL(objectUrl);
        },
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image for upload.'));
    };
    img.src = objectUrl;
  });
}

function fitWithinMaxDimension(
  srcW: number,
  srcH: number,
  maxDim: number,
): { width: number; height: number } {
  const longest = Math.max(srcW, srcH);
  if (longest <= maxDim) {
    return { width: Math.max(1, Math.round(srcW)), height: Math.max(1, Math.round(srcH)) };
  }
  const scale = maxDim / longest;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

async function renderToBlob(
  source: CanvasImageSource,
  width: number,
  height: number,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const oc = new OffscreenCanvas(width, height);
      const ctx = oc.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (mimeType === 'image/jpeg') {
          ctx.fillStyle = '#0b0e14';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(source, 0, 0, width, height);
        const blob = await oc.convertToBlob({ type: mimeType, quality });
        if (blob && blob.size > 0 && blob.type === mimeType) {
          return blob;
        }
      }
    } catch {
      // Fall back to HTMLCanvasElement
    }
  }

  if (typeof document === 'undefined') {
    throw new Error('Canvas encoding is unavailable in this environment.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (mimeType === 'image/jpeg') {
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(source, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), mimeType, quality);
  });
  if (!blob || blob.size === 0) {
    throw new Error(`Failed to encode image as ${mimeType}.`);
  }
  return blob;
}

function generateThumbHashFromSource(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
): string {
  const { width, height } = fitWithinMaxDimension(srcW, srcH, THUMBHASH_MAX_DIM);

  let imageData: ImageData | null = null;

  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const oc = new OffscreenCanvas(width, height);
      const ctx = oc.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(source, 0, 0, width, height);
        imageData = ctx.getImageData(0, 0, width, height);
      }
    } catch {
      imageData = null;
    }
  }

  if (!imageData && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(source, 0, 0, width, height);
      imageData = ctx.getImageData(0, 0, width, height);
    }
  }

  if (!imageData) return '';

  const rgba = new Uint8Array(
    imageData.data.buffer,
    imageData.data.byteOffset,
    imageData.data.byteLength,
  );
  const hashBytes = rgbaToThumbHash(width, height, rgba);
  return encodeThumbHashBase64(hashBytes);
}

/**
 * Decodes, proportionally resizes (without upscaling), computes a ThumbHash,
 * encodes to WebP (or Safari JPEG fallback), and returns SHA-256 metadata.
 */
export async function prepareImageForUpload(
  file: File | Blob,
  category: MediaImageCategory,
): Promise<PreparedImageResult> {
  const preset = CATEGORY_PRESETS[category];
  const decoded = await decodeImageSource(file);

  try {
    const { width, height } = fitWithinMaxDimension(
      decoded.width,
      decoded.height,
      preset.maxDimension,
    );
    const thumbhash = generateThumbHashFromSource(
      decoded.source,
      decoded.width,
      decoded.height,
    );

    const canWebP = await supportsWebPEncoding();
    const targetMime: 'image/webp' | 'image/jpeg' = canWebP ? 'image/webp' : 'image/jpeg';
    const targetQuality = canWebP ? preset.quality : FALLBACK_JPEG_QUALITY;

    let finalBlob = await renderToBlob(
      decoded.source,
      width,
      height,
      targetMime,
      targetQuality,
    );
    let finalMime: 'image/webp' | 'image/jpeg' =
      finalBlob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

    // If Safari returned PNG despite WebP attempt, re-encode cleanly as JPEG.
    if (finalBlob.type !== 'image/webp' && finalBlob.type !== 'image/jpeg') {
      finalBlob = await renderToBlob(
        decoded.source,
        width,
        height,
        'image/jpeg',
        FALLBACK_JPEG_QUALITY,
      );
      finalMime = 'image/jpeg';
    }

    // Keep original blob if it did not need resizing, is already valid WebP/JPEG, and is smaller.
    const wasResized = width !== decoded.width || height !== decoded.height;
    const origType = (file.type || '').toLowerCase();
    const origIsSupported = origType === 'image/webp' || origType === 'image/jpeg';
    if (!wasResized && origIsSupported && file.size > 0 && file.size <= finalBlob.size) {
      finalBlob = file;
      finalMime = origType as 'image/webp' | 'image/jpeg';
    }

    const sha256 = await computeBlobSha256Hex(finalBlob);

    return {
      blob: finalBlob,
      contentType: finalMime,
      sizeBytes: finalBlob.size,
      width,
      height,
      sha256,
      thumbhash,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Extracts a representative poster frame from a local video file at ~0.5s
 * (or 0s for very short clips) and compresses it through `prepareImageForUpload`.
 */
export async function extractVideoPosterForUpload(
  file: File,
): Promise<ExtractedVideoPosterResult | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Timed out while reading video metadata.'));
      }, 10_000);

      video.onloadeddata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Failed to load video frame.'));
      };
      video.src = objectUrl;
      video.load();
    });

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const targetTime = duration > 0.6 ? 0.5 : duration > 0.1 ? duration * 0.25 : 0;

    if (targetTime > 0 && Math.abs(video.currentTime - targetTime) > 0.05) {
      await new Promise<void>((resolve) => {
        const seekTimeout = window.setTimeout(() => resolve(), 3000);
        video.onseeked = () => {
          window.clearTimeout(seekTimeout);
          resolve();
        };
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(seekTimeout);
          resolve();
        }
      });
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, vw, vh);

    const frameBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.92);
    });
    if (!frameBlob || frameBlob.size === 0) {
      return null;
    }

    const prepared = await prepareImageForUpload(frameBlob, 'room');
    return {
      posterBlob: prepared.blob,
      posterSha256: prepared.sha256,
      posterThumbhash: prepared.thumbhash,
      posterContentType: prepared.contentType,
      posterSizeBytes: prepared.sizeBytes,
      width: prepared.width,
      height: prepared.height,
    };
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
