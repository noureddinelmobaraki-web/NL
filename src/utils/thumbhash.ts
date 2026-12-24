/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure TypeScript implementation of Evan Wallace's ThumbHash encoder & decoder
 * with zero external dependencies and an in-memory LRU Data URL cache.
 */

const THUMBHASH_DATA_URL_CACHE_MAX = 300;
const thumbHashDataUrlCache = new Map<string, string>();

/**
 * Encodes a ThumbHash byte array into a compact Base64 string.
 */
export function encodeThumbHashBase64(hash: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < hash.length; i += 1) {
    binary += String.fromCharCode(hash[i]);
  }
  return btoa(binary);
}

/**
 * Decodes a Base64 (or Base64URL) ThumbHash string into a Uint8Array.
 */
export function decodeThumbHashBase64(b64: string): Uint8Array {
  const cleaned = String(b64 || '')
    .trim()
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  if (!cleaned) return new Uint8Array(0);
  const pad = cleaned.length % 4;
  const padded = pad ? cleaned + '='.repeat(4 - pad) : cleaned;
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Extracts the approximate aspect ratio (width / height) of a ThumbHash.
 */
export function thumbHashToApproximateAspectRatio(hash: Uint8Array): number {
  if (hash.length < 5) return 1;
  const header = hash[3];
  const hasAlpha = (hash[2] & 0x80) !== 0;
  const isLandscape = (hash[4] & 0x80) !== 0;
  const lx = Math.max(1, isLandscape ? (hasAlpha ? 5 : 7) : header & 7);
  const ly = Math.max(1, isLandscape ? header & 7 : (hasAlpha ? 5 : 7));
  return lx / ly;
}

/**
 * Encodes an RGBA image (max 100x100) into a ThumbHash Uint8Array (~20-35 bytes).
 */
export function rgbaToThumbHash(w: number, h: number, rgba: Uint8Array): Uint8Array {
  if (w <= 0 || h <= 0) {
    throw new Error(`Invalid ThumbHash dimensions: ${w}x${h}`);
  }
  if (w > 100 || h > 100) {
    throw new Error(`${w}x${h} doesn't fit in 100x100`);
  }
  if (rgba.length < w * h * 4) {
    throw new Error('RGBA buffer is smaller than w * h * 4');
  }

  let avgR = 0;
  let avgG = 0;
  let avgB = 0;
  let avgA = 0;

  for (let i = 0, j = 0; i < w * h; i += 1, j += 4) {
    const alpha = rgba[j + 3] / 255;
    avgR += (alpha / 255) * rgba[j];
    avgG += (alpha / 255) * rgba[j + 1];
    avgB += (alpha / 255) * rgba[j + 2];
    avgA += alpha;
  }
  if (avgA > 0) {
    avgR /= avgA;
    avgG /= avgA;
    avgB /= avgA;
  }

  const hasAlpha = avgA < w * h;
  const lLimit = hasAlpha ? 5 : 7;
  const lx = Math.max(1, Math.round((lLimit * w) / Math.max(w, h)));
  const ly = Math.max(1, Math.round((lLimit * h) / Math.max(w, h)));

  const l = new Float32Array(w * h);
  const p = new Float32Array(w * h);
  const q = new Float32Array(w * h);
  const a = new Float32Array(w * h);

  for (let i = 0, j = 0; i < w * h; i += 1, j += 4) {
    const alpha = rgba[j + 3] / 255;
    const r = avgR * (1 - alpha) + (alpha / 255) * rgba[j];
    const g = avgG * (1 - alpha) + (alpha / 255) * rgba[j + 1];
    const b = avgB * (1 - alpha) + (alpha / 255) * rgba[j + 2];
    l[i] = (r + g + b) / 3;
    p[i] = (r + g) / 2 - b;
    q[i] = r - g;
    a[i] = alpha;
  }

  const encodeChannel = (
    channel: Float32Array,
    nx: number,
    ny: number,
  ): [number, number[], number] => {
    let dc = 0;
    const ac: number[] = [];
    let scale = 0;
    const fx = new Float32Array(w);

    for (let cy = 0; cy < ny; cy += 1) {
      for (let cx = 0; cx * ny < nx * (ny - cy); cx += 1) {
        let f = 0;
        for (let x = 0; x < w; x += 1) {
          fx[x] = Math.cos((Math.PI / w) * cx * (x + 0.5));
        }
        for (let y = 0; y < h; y += 1) {
          const fy = Math.cos((Math.PI / h) * cy * (y + 0.5));
          for (let x = 0; x < w; x += 1) {
            f += channel[x + y * w] * fx[x] * fy;
          }
        }
        f /= w * h;
        if (cx || cy) {
          ac.push(f);
          scale = Math.max(scale, Math.abs(f));
        } else {
          dc = f;
        }
      }
    }

    if (scale > 0) {
      for (let i = 0; i < ac.length; i += 1) {
        ac[i] = 0.5 + (0.5 / scale) * ac[i];
      }
    }
    return [dc, ac, scale];
  };

  const [lDc, lAc, lScale] = encodeChannel(l, Math.max(3, lx), Math.max(3, ly));
  const [pDc, pAc, pScale] = encodeChannel(p, 3, 3);
  const [qDc, qAc, qScale] = encodeChannel(q, 3, 3);
  const [aDc, aAc, aScale] = hasAlpha ? encodeChannel(a, 5, 5) : [0, [], 0];

  const isLandscape = w > h;
  const header24 =
    Math.round(63 * lDc) |
    (Math.round(31.5 + 31.5 * pDc) << 6) |
    (Math.round(31.5 + 31.5 * qDc) << 12) |
    (Math.round(31 * lScale) << 18) |
    (hasAlpha ? 1 << 23 : 0);
  const header16 =
    (isLandscape ? ly : lx) |
    (Math.round(63 * pScale) << 3) |
    (Math.round(63 * qScale) << 9) |
    (isLandscape ? 1 << 15 : 0);

  const hash: number[] = [
    header24 & 255,
    (header24 >> 8) & 255,
    header24 >> 16,
    header16 & 255,
    header16 >> 8,
  ];

  const acStart = hasAlpha ? 6 : 5;
  let acIndex = 0;
  if (hasAlpha) {
    hash.push(Math.round(15 * aDc) | (Math.round(15 * aScale) << 4));
  }

  const channels = hasAlpha ? [lAc, pAc, qAc, aAc] : [lAc, pAc, qAc];
  for (let c = 0; c < channels.length; c += 1) {
    const ac = channels[c];
    for (let i = 0; i < ac.length; i += 1) {
      const byteIndex = acStart + (acIndex >> 1);
      hash[byteIndex] =
        (hash[byteIndex] || 0) | (Math.round(15 * ac[i]) << ((acIndex & 1) * 4));
      acIndex += 1;
    }
  }

  return new Uint8Array(hash);
}

/**
 * Decodes a ThumbHash byte array into a tiny RGBA image (~32px on its long edge).
 */
export function thumbHashToRGBA(hash: Uint8Array): {
  w: number;
  h: number;
  rgba: Uint8Array;
} {
  if (hash.length < 5) {
    throw new Error('Invalid ThumbHash byte length');
  }

  const header24 = hash[0] | (hash[1] << 8) | (hash[2] << 16);
  const header16 = hash[3] | (hash[4] << 8);
  const lDc = (header24 & 63) / 63;
  const pDc = ((header24 >> 6) & 63) / 31.5 - 1;
  const qDc = ((header24 >> 12) & 63) / 31.5 - 1;
  const lScale = ((header24 >> 18) & 31) / 31;
  const hasAlpha = (header24 >> 23) !== 0;
  const pScale = ((header16 >> 3) & 63) / 63;
  const qScale = ((header16 >> 9) & 63) / 63;
  const isLandscape = (header16 >> 15) !== 0;
  const lx = Math.max(3, isLandscape ? (hasAlpha ? 5 : 7) : header16 & 7);
  const ly = Math.max(3, isLandscape ? header16 & 7 : (hasAlpha ? 5 : 7));
  const aDc = hasAlpha ? ((hash[5] ?? 255) & 15) / 15 : 1;
  const aScale = hasAlpha ? ((hash[5] ?? 0) >> 4) / 15 : 1;

  const acStart = hasAlpha ? 6 : 5;
  let acIndex = 0;
  const decodeChannel = (nx: number, ny: number, scale: number): number[] => {
    const ac: number[] = [];
    for (let cy = 0; cy < ny; cy += 1) {
      for (let cx = cy ? 0 : 1; cx * ny < nx * (ny - cy); cx += 1) {
        const byte = hash[acStart + (acIndex >> 1)] ?? 0;
        ac.push((((byte >> ((acIndex & 1) * 4)) & 15) / 7.5 - 1) * scale);
        acIndex += 1;
      }
    }
    return ac;
  };

  const lAc = decodeChannel(lx, ly, lScale);
  const pAc = decodeChannel(3, 3, pScale * 1.25);
  const qAc = decodeChannel(3, 3, qScale * 1.25);
  const aAc = hasAlpha ? decodeChannel(5, 5, aScale) : [];

  const ratio = thumbHashToApproximateAspectRatio(hash);
  const w = Math.max(1, Math.round(ratio > 1 ? 32 : 32 * ratio));
  const h = Math.max(1, Math.round(ratio > 1 ? 32 / ratio : 32));
  const rgba = new Uint8Array(w * h * 4);
  const fx = new Float32Array(Math.max(lx, 5));
  const fy = new Float32Array(Math.max(ly, 5));

  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 4) {
      let l = lDc;
      let p = pDc;
      let q = qDc;
      let a = aDc;

      for (let cx = 0, n = Math.max(lx, hasAlpha ? 5 : 3); cx < n; cx += 1) {
        fx[cx] = Math.cos((Math.PI / w) * (x + 0.5) * cx);
      }
      for (let cy = 0, n = Math.max(ly, hasAlpha ? 5 : 3); cy < n; cy += 1) {
        fy[cy] = Math.cos((Math.PI / h) * (y + 0.5) * cy);
      }

      for (let cy = 0, j = 0; cy < ly; cy += 1) {
        const fy2 = fy[cy] * 2;
        for (let cx = cy ? 0 : 1; cx * ly < lx * (ly - cy); cx += 1, j += 1) {
          l += lAc[j] * fx[cx] * fy2;
        }
      }
      for (let cy = 0, j = 0; cy < 3; cy += 1) {
        const fy2 = fy[cy] * 2;
        for (let cx = cy ? 0 : 1; cx < 3 - cy; cx += 1, j += 1) {
          const f = fx[cx] * fy2;
          p += pAc[j] * f;
          q += qAc[j] * f;
        }
      }
      if (hasAlpha) {
        for (let cy = 0, j = 0; cy < 5; cy += 1) {
          const fy2 = fy[cy] * 2;
          for (let cx = cy ? 0 : 1; cx < 5 - cy; cx += 1, j += 1) {
            a += aAc[j] * fx[cx] * fy2;
          }
        }
      }

      const b = l - (2 / 3) * p;
      const r = (3 * l - b + q) / 2;
      const g = r - q;
      rgba[i] = Math.max(0, 255 * Math.min(1, r));
      rgba[i + 1] = Math.max(0, 255 * Math.min(1, g));
      rgba[i + 2] = Math.max(0, 255 * Math.min(1, b));
      rgba[i + 3] = Math.max(0, 255 * Math.min(1, a));
    }
  }

  return { w, h, rgba };
}

/**
 * Encodes an uncompressed RGBA buffer into a minimal PNG `data:image/png;base64,...` URL
 * without requiring a DOM canvas (works identically in Safari, Chrome, and Workers).
 */
function rgbaToPngDataURL(w: number, h: number, rgba: Uint8Array): string {
  const row = w * 4 + 1;
  const idat = 6 + h * (5 + row);
  const bytes: number[] = [
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0,
    w >> 8, w & 255, 0, 0, h >> 8, h & 255, 8, 6, 0, 0, 0, 0, 0, 0, 0,
    idat >>> 24, (idat >> 16) & 255, (idat >> 8) & 255, idat & 255,
    73, 68, 65, 84, 120, 1,
  ];
  const table = [
    0, 498536548, 997073096, 651767980, 1994146192, 1802195444, 1303535960, 1342533948,
    3988292384, 4027552580, 3604390888, 3412177804, 2607071920, 2262029012, 2685067896, 3183342108,
  ];
  let a = 1;
  let b = 0;

  for (let y = 0, i = 0, end = row - 1; y < h; y += 1, end += row - 1) {
    bytes.push(y + 1 < h ? 0 : 1, row & 255, row >> 8, ~row & 255, (row >> 8) ^ 255, 0);
    for (b = (b + a) % 65521; i < end; i += 1) {
      const u = rgba[i] & 255;
      bytes.push(u);
      a = (a + u) % 65521;
      b = (b + a) % 65521;
    }
  }

  bytes.push(
    b >> 8, b & 255, a >> 8, a & 255, 0, 0, 0, 0,
    0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  );

  for (const [start, end] of [
    [12, 29],
    [37, 41 + idat],
  ]) {
    let c = ~0;
    for (let i = start; i < end; i += 1) {
      c ^= bytes[i];
      c = (c >>> 4) ^ table[c & 15];
      c = (c >>> 4) ^ table[c & 15];
    }
    c = ~c;
    bytes[end] = c >>> 24;
    bytes[end + 1] = (c >> 16) & 255;
    bytes[end + 2] = (c >> 8) & 255;
    bytes[end + 3] = c & 255;
  }

  return `data:image/png;base64,${encodeThumbHashBase64(new Uint8Array(bytes))}`;
}

/**
 * Decodes a Base64 ThumbHash into an inline PNG Data URL suitable for instant
 * zero-network placeholder rendering, backed by a bounded 300-entry LRU cache.
 */
export function thumbHashToDataURL(hashBase64: string | null | undefined): string | null {
  const key = String(hashBase64 || '').trim();
  if (!key) return null;

  const cached = thumbHashDataUrlCache.get(key);
  if (cached) {
    // Refresh LRU recency
    thumbHashDataUrlCache.delete(key);
    thumbHashDataUrlCache.set(key, cached);
    return cached;
  }

  try {
    const bytes = decodeThumbHashBase64(key);
    if (bytes.length < 5) return null;
    const { w, h, rgba } = thumbHashToRGBA(bytes);
    const dataUrl = rgbaToPngDataURL(w, h, rgba);

    if (thumbHashDataUrlCache.size >= THUMBHASH_DATA_URL_CACHE_MAX) {
      const oldestKey = thumbHashDataUrlCache.keys().next().value;
      if (oldestKey !== undefined) {
        thumbHashDataUrlCache.delete(oldestKey);
      }
    }
    thumbHashDataUrlCache.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}
