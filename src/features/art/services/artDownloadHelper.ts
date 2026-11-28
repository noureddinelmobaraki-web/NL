import type { ArtMuseumPiece } from '../types/art.types';

const WORKER_PROXY_BASE =
  'https://broad-block-7bd7.nordinegb2018.workers.dev/proxy';

function sanitizeArtworkBaseName(artwork: ArtMuseumPiece): string {
  const parts = [artwork.artist, artwork.title]
    .map((s) => (s || '').trim())
    .filter(Boolean);
  const raw = parts.join(' - ') || 'artwork';
  const cleaned = raw
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
    .replace(/[. ]+$/, '');

  return cleaned || 'artwork';
}

function detectExtension(contentType: string | null, url: string): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/gif')) return '.gif';
  if (ct.includes('image/avif')) return '.avif';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return '.jpg';

  const cleanUrl = url.split('?')[0].toLowerCase();
  if (cleanUrl.endsWith('.png')) return '.png';
  if (cleanUrl.endsWith('.webp')) return '.webp';
  if (cleanUrl.endsWith('.gif')) return '.gif';
  if (cleanUrl.endsWith('.avif')) return '.avif';
  return '.jpg';
}

function triggerLocalBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
}

async function fetchImageBlob(
  url: string,
): Promise<{ blob: Blob; contentType: string | null } | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type');
    if (contentType && /text\/html|application\/json/i.test(contentType)) {
      return null;
    }
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return { blob, contentType };
  } catch {
    return null;
  }
}

/**
 * Downloads a cross-origin museum artwork directly to the user's device without
 * opening a blank browser tab:
 *   Tier 1: Direct CORS fetch -> Blob -> local download
 *   Tier 2: Cloudflare Worker CORS proxy -> Blob -> local download
 *   Tier 3: Last-resort new-tab fallback only if both Tier 1 & Tier 2 fail
 */
export async function downloadArtworkDirect(
  artwork: ArtMuseumPiece,
): Promise<void> {
  const targetUrl = artwork.highResUrl || artwork.imageUrl;
  if (!targetUrl) return;

  const baseName = sanitizeArtworkBaseName(artwork);

  // Tier 1: Direct CORS fetch -> Blob
  const directResult = await fetchImageBlob(targetUrl);
  if (directResult) {
    const ext = detectExtension(directResult.contentType, targetUrl);
    triggerLocalBlobDownload(directResult.blob, `${baseName}${ext}`);
    return;
  }

  // Tier 2: Cloudflare Worker CORS Proxy Fallback
  // Pass both `url` and `videoUrl` so it works seamlessly with the deployed worker route
  const proxiedUrl = `${WORKER_PROXY_BASE}?url=${encodeURIComponent(targetUrl)}&videoUrl=${encodeURIComponent(targetUrl)}`;
  const proxiedResult = await fetchImageBlob(proxiedUrl);
  if (proxiedResult) {
    const ext = detectExtension(proxiedResult.contentType, targetUrl);
    triggerLocalBlobDownload(proxiedResult.blob, `${baseName}${ext}`);
    return;
  }

  // Tier 3: Last-resort graceful fallback
  window.open(targetUrl, '_blank', 'noopener,noreferrer');
}
