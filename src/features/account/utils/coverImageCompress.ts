/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Smart browser-side image compression for profile covers.
 * Compresses static JPEG/PNG/WebP/AVIF images to WebP (max 1920px, quality 0.82)
 * while leaving videos, GIFs, animated WebPs (ANIM), and APNGs (acTL) 100% untouched.
 */

export interface CompressedCoverResult {
  file: File;
  savedBytes: number;
  wasCompressed: boolean;
}

const MAX_COVER_DIMENSION = 1920;
const WEBP_QUALITY = 0.82;

function hasAsciiSignature(bytes: Uint8Array, signature: string): boolean {
  if (bytes.byteLength < signature.length) return false;
  const sigBytes = Array.from(signature, (ch) => ch.charCodeAt(0));
  outer: for (let i = 0; i <= bytes.byteLength - sigBytes.length; i++) {
    for (let j = 0; j < sigBytes.length; j++) {
      if (bytes[i + j] !== sigBytes[j]) continue outer;
    }
    return true;
  }
  return false;
}

async function isAnimatedAsset(file: File): Promise<boolean> {
  if (file.type.startsWith('video/') || file.type === 'image/gif') {
    return true;
  }
  if (file.type !== 'image/webp' && file.type !== 'image/png') {
    return false;
  }
  try {
    const headerBuf = await file.slice(0, 1024).arrayBuffer();
    const headerBytes = new Uint8Array(headerBuf);
    if (file.type === 'image/webp' && hasAsciiSignature(headerBytes, 'ANIM')) {
      return true;
    }
    if (file.type === 'image/png' && hasAsciiSignature(headerBytes, 'acTL')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function decodeImageDimensions(
  file: File,
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => {
        try {
          bitmap.close();
        } catch {
          // Ignore close error
        }
      },
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode cover image'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function compressCoverImageToWebp(file: File): Promise<CompressedCoverResult> {
  if (typeof document === 'undefined' || !file || file.size === 0) {
    return { file, savedBytes: 0, wasCompressed: false };
  }

  if (await isAnimatedAsset(file)) {
    return { file, savedBytes: 0, wasCompressed: false };
  }

  const supportedStatic =
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'image/avif';
  if (!supportedStatic) {
    return { file, savedBytes: 0, wasCompressed: false };
  }

  let decoded: Awaited<ReturnType<typeof decodeImageDimensions>> | null = null;
  try {
    decoded = await decodeImageDimensions(file);
    const { width: origW, height: origH } = decoded;
    if (!origW || !origH) {
      return { file, savedBytes: 0, wasCompressed: false };
    }

    const maxSide = Math.max(origW, origH);
    const scale = maxSide > MAX_COVER_DIMENSION ? MAX_COVER_DIMENSION / maxSide : 1;
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, savedBytes: 0, wasCompressed: false };
    }

    decoded.draw(ctx, targetW, targetH);

    const compressedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY),
    );

    if (!compressedBlob || compressedBlob.size === 0 || compressedBlob.size >= file.size) {
      return { file, savedBytes: 0, wasCompressed: false };
    }

    const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'cover';
    const nextFile = new File([compressedBlob], `${baseName}.webp`, {
      type: 'image/webp',
      lastModified: file.lastModified || Date.now(),
    });

    return {
      file: nextFile,
      savedBytes: Math.max(0, file.size - nextFile.size),
      wasCompressed: true,
    };
  } catch {
    return { file, savedBytes: 0, wasCompressed: false };
  } finally {
    decoded?.cleanup();
  }
}
