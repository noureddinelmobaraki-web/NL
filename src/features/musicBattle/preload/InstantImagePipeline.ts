export type ImagePreloadPriority = 'high' | 'low';
export type ImageDecodeStatus = 'loading' | 'ready' | 'error';

interface DecodedImageEntry {
  url: string;
  img: HTMLImageElement;
  status: ImageDecodeStatus;
  promise?: Promise<boolean>;
}

const MAX_DECODED_IMAGES = 96;
const IMAGE_TIMEOUT_MS = 8000;

const imageCache = new Map<string, DecodedImageEntry>();

function touchEntry(url: string, entry: DecodedImageEntry): void {
  imageCache.delete(url);
  imageCache.set(url, entry);
}

function enforceLruLimit(): void {
  while (imageCache.size >= MAX_DECODED_IMAGES) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey === undefined) break;
    imageCache.delete(oldestKey);
  }
}

export function isImageDecoded(url?: string): boolean {
  if (!url) return false;
  const entry = imageCache.get(url.trim());
  return entry?.status === 'ready';
}

export function clearImagePipelineCache(): void {
  imageCache.clear();
}

export async function predecodeImage(
  url?: string,
  priority: ImagePreloadPriority = 'low',
): Promise<boolean> {
  const cleanUrl = url?.trim();
  if (!cleanUrl || !cleanUrl.startsWith('http')) {
    return false;
  }

  const existing = imageCache.get(cleanUrl);
  if (existing) {
    touchEntry(cleanUrl, existing);
    if (existing.status === 'ready') return true;
    if (existing.status === 'loading' && existing.promise) {
      return existing.promise;
    }
  }

  if (typeof Image === 'undefined') {
    return false;
  }

  enforceLruLimit();

  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  if ('fetchPriority' in img) {
    img.fetchPriority = priority;
  }

  const entry: DecodedImageEntry = {
    url: cleanUrl,
    img,
    status: 'loading',
  };

  const decodePromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      entry.status = 'error';
      entry.promise = undefined;
      resolve(false);
    }, IMAGE_TIMEOUT_MS);

    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      entry.status = ok ? 'ready' : 'error';
      entry.promise = undefined;
      resolve(ok);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(true));
      } else {
        finish(true);
      }
    };

    img.onerror = () => {
      finish(false);
    };

    img.src = cleanUrl;

    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(true));
      } else {
        finish(true);
      }
    }
  });

  entry.promise = decodePromise;
  imageCache.set(cleanUrl, entry);
  return decodePromise;
}

export async function predecodeBatch(
  urls: readonly (string | undefined)[],
  priority: ImagePreloadPriority = 'low',
): Promise<boolean[]> {
  const uniqueUrls = [...new Set(urls.map((u) => u?.trim()).filter((u): u is string => Boolean(u)))];
  if (uniqueUrls.length === 0) return [];
  const results = await Promise.allSettled(
    uniqueUrls.map((url) => predecodeImage(url, priority)),
  );
  return results.map((res) => (res.status === 'fulfilled' ? res.value : false));
}
