/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Progressive 3-format background resolver for `/NL/call`:
 *   1. public/AICALLBG.avif          (lightest — modern Chromium, Firefox, Safari 16+)
 *   2. public/AICALLBG.webp          (fallback for browsers without AVIF)
 *   3. public/AICALLBG-fallback.jpg  (universal fallback)
 */

export interface CallBgAssetUrls {
  avif: string;
  webp: string;
  jpg: string;
}

export function getCallBgUrls(): CallBgAssetUrls {
  const rawBase = import.meta.env.BASE_URL || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return {
    avif: `${base}AICALLBG.avif`,
    webp: `${base}AICALLBG.webp`,
    jpg: `${base}AICALLBG-fallback.jpg`,
  };
}

let cachedResolvedUrl: string | null = null;

function loadImageCandidate(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error(`Empty image dimensions for ${url}`));
      }
    };
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

/**
 * Loads the lightest browser-supported background image in strict order:
 * AVIF -> WebP -> JPG. Resolves with both the loaded HTMLImageElement (ready
 * for WebGL `texImage2D`) and the winning URL.
 */
export async function resolveCallBackgroundImage(): Promise<{
  url: string;
  image: HTMLImageElement;
}> {
  const urls = getCallBgUrls();
  const candidates = cachedResolvedUrl
    ? [cachedResolvedUrl, urls.avif, urls.webp, urls.jpg]
    : [urls.avif, urls.webp, urls.jpg];

  const tried = new Set<string>();
  let lastError: unknown = null;

  for (const url of candidates) {
    if (tried.has(url)) continue;
    tried.add(url);
    try {
      const image = await loadImageCandidate(url);
      cachedResolvedUrl = url;
      return { url, image };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error('Unable to load any AICALLBG format');
}
