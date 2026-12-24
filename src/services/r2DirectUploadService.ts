/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Phase 2 Direct-to-R2 hot media upload client, dual-delete reference release,
 * optional invisible Cloudflare Turnstile helper, and edge cache-tag purge client.
 */

import { WORKER_STUDIO_BASE } from '../config/studioWorker';
import { isSupabaseConfigured, supabase } from '../config/supabase';
import {
  computeBlobSha256Hex,
  extractVideoPosterForUpload,
  prepareImageForUpload,
  type MediaImageCategory,
} from '../utils/clientImagePipeline';

export type R2MediaCategory = 'avatar' | 'cover' | 'room' | 'background' | 'admin';

export interface UploadMediaDirectToR2Options {
  file: File | Blob;
  category: R2MediaCategory;
  authToken?: string | null;
  turnstileToken?: string | null;
  onProgress?: (percent: number) => void;
}

export interface UploadMediaDirectToR2Result {
  publicUrl: string;
  r2Key: string;
  sha256: string;
  thumbhash: string | null;
  posterUrl?: string | null;
  posterR2Key?: string | null;
  posterThumbhash?: string | null;
  contentType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  deduplicated: boolean;
}

export interface ReleaseR2MediaOptions {
  url?: string | null;
  r2Key?: string | null;
  sha256?: string | null;
  authToken?: string | null;
  isAdminPurge?: boolean;
}

interface PresignResponse {
  ok?: boolean;
  error?: string;
  deduplicated?: boolean;
  publicUrl?: string;
  r2Key?: string;
  sha256?: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadUrl?: string;
  tmpKey?: string;
  requiredHeaders?: Record<string, string>;
  expiresIn?: number;
  uploadToken?: string;
}

interface FinalizeResponse {
  ok?: boolean;
  error?: string;
  publicUrl?: string;
  r2Key?: string;
  sha256?: string;
  sizeBytes?: number;
  mimeType?: string;
  refCount?: number;
}

const DEFAULT_MEDIA_CDN_BASE = 'https://cdn.nlmedia.dpdns.org';
const R2_BLOB_KEY_RE = /^blobs\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/i;

const R2_ALLOWED_DIRECT_MIME_TYPES = new Set<string>([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/avif',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
]);

const R2_CATEGORY_LIMITS: Record<
  R2MediaCategory,
  { maxBytes: number; maxMediaBytes?: number; prefixes: readonly string[] }
> = {
  avatar: { maxBytes: 2 * 1024 * 1024, prefixes: ['image/'] },
  cover: { maxBytes: 5 * 1024 * 1024, prefixes: ['image/'] },
  room: {
    maxBytes: 10 * 1024 * 1024,
    maxMediaBytes: 25 * 1024 * 1024,
    prefixes: ['image/', 'video/', 'audio/'],
  },
  background: {
    maxBytes: 15 * 1024 * 1024,
    prefixes: ['image/', 'video/'],
  },
  admin: {
    maxBytes: 25 * 1024 * 1024,
    prefixes: ['image/', 'video/', 'audio/'],
  },
};

function readViteEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    return typeof env?.[key] === 'string' ? String(env[key]).trim() : '';
  } catch {
    return '';
  }
}

/**
 * Rollback feature flag controlling whether uploads route through R2 Direct Upload.
 * Defaults to `false` unless `VITE_ENABLE_R2_DIRECT_UPLOAD === "true"`.
 */
export function isR2DirectUploadEnabled(): boolean {
  return readViteEnv('VITE_ENABLE_R2_DIRECT_UPLOAD').toLowerCase() === 'true';
}

/**
 * Returns the canonical Cloudflare Worker API base URL.
 */
export function getWorkerApiBase(): string {
  const base = WORKER_STUDIO_BASE || readViteEnv('VITE_WORKER_URL');
  return String(base || 'https://broad-block-7bd7.nordinegb2018.workers.dev').replace(/\/+$/, '');
}

/**
 * Returns the public R2 Media CDN base URL (`https://cdn.nlmedia.dpdns.org`).
 */
export function getMediaCdnBase(): string {
  return (readViteEnv('VITE_MEDIA_CDN_BASE') || DEFAULT_MEDIA_CDN_BASE).replace(/\/+$/, '');
}

/**
 * Normalizes browser MIME strings (strips codec parameters like `;codecs=opus`
 * and maps `audio/mp3` -> `audio/mpeg`, `image/jpg` -> `image/jpeg`).
 */
export function normalizeMediaMimeType(rawMime: string, fileName = ''): string {
  let clean = String(rawMime || '')
    .trim()
    .toLowerCase()
    .split(';')[0]
    .trim();

  if (clean === 'image/jpg') clean = 'image/jpeg';
  if (clean === 'audio/mp3' || clean === 'audio/x-mpeg') clean = 'audio/mpeg';
  if (clean === 'video/x-webm') clean = 'video/webm';

  if (!clean && fileName) {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.avif')) return 'image/avif';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.ogg') || lower.endsWith('.oga') || lower.endsWith('.opus')) {
      return 'audio/ogg';
    }
  }
  return clean;
}

/**
 * Checks whether a given File/Blob is eligible for direct R2 upload under a category.
 * Animated GIFs and unsupported codecs return `false` so callers can cleanly fall back to legacy storage.
 */
export function canUploadFileDirectToR2(
  file: File | Blob,
  category: R2MediaCategory,
): boolean {
  const fileName = file instanceof File ? file.name : '';
  const mime = normalizeMediaMimeType(file.type, fileName);
  const limits = R2_CATEGORY_LIMITS[category];
  if (!limits || !mime) return false;

  // Animated GIFs stay on legacy storage to preserve animation frames
  if (mime === 'image/gif') return false;

  // Static images are compressed to WebP/JPEG client-side before upload
  if (mime.startsWith('image/')) {
    return limits.prefixes.includes('image/');
  }

  if (!R2_ALLOWED_DIRECT_MIME_TYPES.has(mime)) return false;
  if (!limits.prefixes.some((prefix) => mime.startsWith(prefix))) return false;

  const maxAllowed =
    (mime.startsWith('video/') || mime.startsWith('audio/')) && limits.maxMediaBytes
      ? limits.maxMediaBytes
      : limits.maxBytes;

  return file.size > 0 && file.size <= maxAllowed;
}

/**
 * Checks if a URL or R2 object key belongs to the managed R2 hot media CDN.
 */
export function isR2MediaUrl(value: string | null | undefined): boolean {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (R2_BLOB_KEY_RE.test(raw.replace(/^\/+/, ''))) return true;
  try {
    const parsed = new URL(raw);
    const cdnOrigin = new URL(getMediaCdnBase()).origin;
    const host = parsed.hostname.toLowerCase();
    const isBlobPath = parsed.pathname.startsWith('/blobs/');
    return (
      parsed.origin === cdnOrigin ||
      (isBlobPath &&
        (host.endsWith('.r2.cloudflarestorage.com') || host.endsWith('.r2.dev')))
    );
  } catch {
    return false;
  }
}

async function resolveAuthToken(explicitToken?: string | null): Promise<string | null> {
  const cleanExplicit = String(explicitToken || '').trim();
  if (cleanExplicit) return cleanExplicit;
  if (!isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

/* ==================== Optional Invisible Turnstile Helper ==================== */

interface TurnstileGlobal {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      size?: string;
      execution?: string;
      appearance?: string;
      callback?: (token: string) => void;
      'error-callback'?: () => void;
      'expired-callback'?: () => void;
    },
  ) => string;
  execute?: (widgetId: string) => void;
  remove?: (widgetId: string) => void;
}

let turnstileScriptPromise: Promise<TurnstileGlobal | null> | null = null;

function loadTurnstileScript(): Promise<TurnstileGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
  if (existing && typeof existing.render === 'function') {
    return Promise.resolve(existing);
  }
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise<TurnstileGlobal | null>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;

    const timer = window.setTimeout(() => {
      resolve(null);
    }, 8000);

    script.onload = () => {
      window.clearTimeout(timer);
      const api = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile ?? null;
      resolve(api && typeof api.render === 'function' ? api : null);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      turnstileScriptPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

/**
 * Acquires an invisible Cloudflare Turnstile token strictly for unauthenticated
 * guest uploads to `/room` when `VITE_TURNSTILE_SITE_KEY` is configured.
 * Signed-in users and Admins never trigger Turnstile.
 */
export async function getTurnstileTokenIfNeeded(params: {
  category: R2MediaCategory;
  isAuthenticated: boolean;
}): Promise<string | null> {
  if (params.isAuthenticated || params.category !== 'room') return null;
  const siteKey = readViteEnv('VITE_TURNSTILE_SITE_KEY');
  if (!siteKey || typeof document === 'undefined') return null;

  const turnstile = await loadTurnstileScript();
  if (!turnstile) return null;

  return new Promise<string | null>((resolve) => {
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '-9999px';
    host.style.width = '1px';
    host.style.height = '1px';
    host.style.opacity = '0';
    host.style.pointerEvents = 'none';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);

    let widgetId: string | null = null;
    let settled = false;

    const finish = (token: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      try {
        if (widgetId && typeof turnstile.remove === 'function') {
          turnstile.remove(widgetId);
        }
      } catch {
        // ignore cleanup error
      }
      host.remove();
      resolve(token);
    };

    const timeoutId = window.setTimeout(() => finish(null), 12_000);

    try {
      widgetId = turnstile.render(host, {
        sitekey: siteKey,
        size: 'invisible',
        execution: 'execute',
        appearance: 'interaction-only',
        callback: (token: string) => finish(token || null),
        'error-callback': () => finish(null),
        'expired-callback': () => finish(null),
      });
      if (widgetId && typeof turnstile.execute === 'function') {
        turnstile.execute(widgetId);
      }
    } catch {
      finish(null);
    }
  });
}

/* ==================== Presigned Direct PUT Transport ==================== */

function putBlobToPresignedUrl(
  uploadUrl: string,
  blob: Blob,
  contentType: string,
  onProgress?: (percent: number) => void,
): Promise<void> {
  if (typeof XMLHttpRequest !== 'undefined') {
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      // Do NOT set Content-Length manually — browsers automatically attach exact Content-Length for Blob bodies.
      xhr.setRequestHeader('Content-Type', contentType);

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.max(0, Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
            onProgress(pct);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
        } else {
          reject(new Error(`Direct R2 upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during direct R2 upload.'));
      xhr.ontimeout = () => reject(new Error('Direct R2 upload timed out.'));
      xhr.timeout = 120_000;
      xhr.send(blob);
    });
  }

  return fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob,
  }).then((res) => {
    if (!res.ok) {
      throw new Error(`Direct R2 upload failed (${res.status})`);
    }
    onProgress?.(100);
  });
}

async function uploadSingleBlobToR2(params: {
  blob: Blob;
  sha256: string;
  contentType: string;
  category: R2MediaCategory;
  authToken: string | null;
  turnstileToken?: string | null;
  onProgress?: (percent: number) => void;
}): Promise<{
  publicUrl: string;
  r2Key: string;
  sha256: string;
  sizeBytes: number;
  contentType: string;
  deduplicated: boolean;
}> {
  const workerBase = getWorkerApiBase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (params.authToken) {
    headers.Authorization = `Bearer ${params.authToken}`;
  }

  let effectiveTurnstile = params.turnstileToken || null;
  if (!effectiveTurnstile && !params.authToken && params.category === 'room') {
    effectiveTurnstile = await getTurnstileTokenIfNeeded({
      category: params.category,
      isAuthenticated: false,
    });
  }

  const presignRes = await fetch(`${workerBase}/api/media/presign`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sha256: params.sha256,
      contentType: params.contentType,
      contentLength: params.blob.size,
      category: params.category,
      ...(effectiveTurnstile ? { turnstileToken: effectiveTurnstile } : {}),
    }),
  });

  const presignData = (await presignRes.json().catch(() => ({}))) as PresignResponse;
  if (!presignRes.ok || !presignData.ok) {
    throw new Error(presignData.error || `Media presign failed (${presignRes.status})`);
  }

  if (presignData.deduplicated && presignData.publicUrl) {
    params.onProgress?.(100);
    return {
      publicUrl: presignData.publicUrl,
      r2Key: presignData.r2Key || '',
      sha256: presignData.sha256 || params.sha256,
      sizeBytes: Number(presignData.sizeBytes || params.blob.size),
      contentType: presignData.mimeType || params.contentType,
      deduplicated: true,
    };
  }

  if (!presignData.uploadUrl || !presignData.tmpKey) {
    throw new Error('Presign response missing uploadUrl or tmpKey.');
  }

  const putContentType =
    presignData.requiredHeaders?.['Content-Type'] || params.contentType;

  await putBlobToPresignedUrl(
    presignData.uploadUrl,
    params.blob,
    putContentType,
    params.onProgress,
  );

  const finalizeRes = await fetch(`${workerBase}/api/media/finalize`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      tmpKey: presignData.tmpKey,
      sha256: params.sha256,
      contentType: putContentType,
      expectedSize: params.blob.size,
      category: params.category,
      ...(presignData.uploadToken ? { uploadToken: presignData.uploadToken } : {}),
    }),
  });

  const finalizeData = (await finalizeRes.json().catch(() => ({}))) as FinalizeResponse;
  if (!finalizeRes.ok || !finalizeData.ok || !finalizeData.publicUrl) {
    throw new Error(finalizeData.error || `Media finalize failed (${finalizeRes.status})`);
  }

  return {
    publicUrl: finalizeData.publicUrl,
    r2Key: finalizeData.r2Key || '',
    sha256: finalizeData.sha256 || params.sha256,
    sizeBytes: Number(finalizeData.sizeBytes || params.blob.size),
    contentType: finalizeData.mimeType || putContentType,
    deduplicated: false,
  };
}

/**
 * Full browser-to-R2 media upload pipeline:
 * 1. Images -> client resize/compress + ThumbHash + SHA-256
 * 2. Video/Audio -> direct SHA-256 (+ automatic poster extraction & upload for videos)
 * 3. Presign (deduplicated short-circuit) -> Direct PUT to R2 -> Finalize into immutable CDN URL
 */
export async function uploadMediaDirectToR2(
  options: UploadMediaDirectToR2Options,
): Promise<UploadMediaDirectToR2Result> {
  const { file, category, onProgress } = options;
  const authToken = await resolveAuthToken(options.authToken);
  const fileName = file instanceof File ? file.name : '';
  const detectedMime = normalizeMediaMimeType(file.type, fileName);

  if (detectedMime.startsWith('image/') && detectedMime !== 'image/gif') {
    const imageCategory: MediaImageCategory =
      category === 'admin' ? 'background' : category;
    const prepared = await prepareImageForUpload(file, imageCategory);

    const uploaded = await uploadSingleBlobToR2({
      blob: prepared.blob,
      sha256: prepared.sha256,
      contentType: prepared.contentType,
      category,
      authToken,
      turnstileToken: options.turnstileToken,
      onProgress,
    });

    return {
      publicUrl: uploaded.publicUrl,
      r2Key: uploaded.r2Key,
      sha256: uploaded.sha256,
      thumbhash: prepared.thumbhash || null,
      contentType: uploaded.contentType,
      sizeBytes: uploaded.sizeBytes,
      width: prepared.width,
      height: prepared.height,
      deduplicated: uploaded.deduplicated,
    };
  }

  if (!R2_ALLOWED_DIRECT_MIME_TYPES.has(detectedMime)) {
    throw new Error(`Unsupported R2 direct upload MIME type: ${detectedMime || 'unknown'}`);
  }

  const sha256 = await computeBlobSha256Hex(file);
  const isVideo = detectedMime.startsWith('video/');

  // Extract poster frame in parallel with presign+upload when handling any video File
  const posterPromise =
    isVideo && file instanceof File
      ? extractVideoPosterForUpload(file).catch(() => null)
      : Promise.resolve(null);

  const [uploaded, extractedPoster] = await Promise.all([
    uploadSingleBlobToR2({
      blob: file,
      sha256,
      contentType: detectedMime,
      category,
      authToken,
      turnstileToken: options.turnstileToken,
      onProgress,
    }),
    posterPromise,
  ]);

  let posterUrl: string | null = null;
  let posterR2Key: string | null = null;
  let posterThumbhash: string | null = null;

  if (extractedPoster) {
    posterThumbhash = extractedPoster.posterThumbhash || null;
    try {
      const uploadedPoster = await uploadSingleBlobToR2({
        blob: extractedPoster.posterBlob,
        sha256: extractedPoster.posterSha256,
        contentType: extractedPoster.posterContentType,
        category,
        authToken,
        // Guest video upload already passed Turnstile; only attempt a fresh token if needed
        turnstileToken: null,
      });
      posterUrl = uploadedPoster.publicUrl;
      posterR2Key = uploadedPoster.r2Key;
    } catch {
      // Non-fatal: video itself is already safely stored on R2
    }
  }

  return {
    publicUrl: uploaded.publicUrl,
    r2Key: uploaded.r2Key,
    sha256: uploaded.sha256,
    thumbhash: posterThumbhash,
    posterUrl,
    posterR2Key,
    posterThumbhash,
    contentType: uploaded.contentType,
    sizeBytes: uploaded.sizeBytes,
    deduplicated: uploaded.deduplicated,
  };
}

/**
 * Releases a reference to an R2-hosted blob (or triggers an Admin immediate purge).
 * Never throws; safely no-ops for legacy Hugging Face or Supabase URLs.
 */
export async function releaseR2Media(options: ReleaseR2MediaOptions): Promise<void> {
  try {
    const url = String(options.url || '').trim();
    const r2Key = String(options.r2Key || '').trim();
    const sha256 = String(options.sha256 || '').trim().toLowerCase();

    if (!r2Key && !sha256 && !isR2MediaUrl(url)) {
      return;
    }

    const authToken = await resolveAuthToken(options.authToken);
    if (!authToken) return;

    const workerBase = getWorkerApiBase();
    await fetch(`${workerBase}/api/media/release`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        ...(url ? { url } : {}),
        ...(r2Key ? { r2Key } : {}),
        ...(sha256 ? { sha256 } : {}),
        ...(options.isAdminPurge ? { isAdminPurge: true } : {}),
      }),
    });
  } catch {
    // Non-blocking cleanup — never break UI mutation flows
  }
}

/**
 * Triggers a non-blocking Cloudflare Edge Cache Tag purge (`keepalive: true`).
 * Never throws.
 */
export async function purgeEdgeCacheTags(
  tags: string[],
  authToken?: string | null,
): Promise<void> {
  try {
    const cleanTags = Array.from(
      new Set(
        (Array.isArray(tags) ? tags : [])
          .map((t) => String(t || '').trim().toLowerCase())
          .filter(Boolean),
      ),
    );
    if (cleanTags.length === 0) return;

    const token = await resolveAuthToken(authToken);
    if (!token) return;

    const workerBase = getWorkerApiBase();
    await fetch(`${workerBase}/api/cache/purge`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tags: cleanTags }),
    });
  } catch {
    // Best-effort edge purge
  }
}
