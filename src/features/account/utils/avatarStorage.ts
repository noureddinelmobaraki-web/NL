/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Profile Avatars & Covers storage client backed 100% by Hugging Face Archive Dataset
 * via Cloudflare Worker Edge Cache (zero Supabase Storage usage).
 */

import { supabase } from '../../../config/supabase';
import { invalidateProfile } from '../../accounts/profileCache';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import {
  canUploadFileDirectToR2,
  isR2DirectUploadEnabled,
  isR2MediaUrl,
  purgeEdgeCacheTags,
  releaseR2Media,
  uploadMediaDirectToR2,
} from '../../../services/r2DirectUploadService';
import {
  broadcastNlEvent,
  evictMediaUrlFromSw,
} from '../../../utils/nlBroadcastSync';
import { compressCoverImageToWebp } from './coverImageCompress';
import {
  inferCoverMediaType,
  type CoverMediaType,
  type ProfileCoverPlaylist,
} from './coverPlaylistTypes';

export const COVER_TYPES = [
  'image/webp',
  'image/png',
  'image/jpeg',
  'image/avif',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;
export const COVER_MAX_BYTES = 20 * 1024 * 1024;
const COVER_BATCH_MAX_FILES = 6;
const COVER_BATCH_MAX_BYTES = 10 * 1024 * 1024;
const COVER_RETRY_DELAYS_MS = [1500, 3500, 7000] as const;

export interface AvatarHistoryEntry {
  path: string;
  publicUrl: string;
  uploadedAt: number;
  uploadedBy: 'user' | 'admin';
  status: 'active' | 'archived';
}

export interface UploadedAvatarResult {
  publicUrl: string;
  archivePath: string;
  thumbhash?: string | null;
  r2Key?: string | null;
  uploadedAt?: number;
  uploadedBy?: 'user' | 'admin';
}

export interface UploadAvatarOptions {
  adminEmail?: string | null;
  previousArchivePath?: string | null;
  displayName?: string | null;
  email?: string | null;
}

export interface BatchUploadedCoverItem {
  publicUrl: string;
  archivePath: string;
  mediaType: CoverMediaType;
  sizeBytes: number;
  originalName: string;
}

export interface BatchUploadProgress {
  phase: 'compressing' | 'uploading';
  batchIndex: number;
  totalBatches: number;
  uploadedCount: number;
  totalCount: number;
  savedBytes: number;
}

export interface BatchUploadCoversResult {
  uploadedItems: BatchUploadedCoverItem[];
  failedFiles: { file: File; reason: string }[];
  totalSavedBytes: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

const R2_BLOB_KEY_PATTERN = /^blobs\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/i;

function extractR2KeyFromInput(raw: string | null | undefined): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const rel = trimmed.replace(/^\/+/, '');
  if (R2_BLOB_KEY_PATTERN.test(rel)) return rel.toLowerCase();
  if (!isR2MediaUrl(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const pathPart = decodeURIComponent(parsed.pathname || '').replace(/^\/+/, '');
    if (R2_BLOB_KEY_PATTERN.test(pathPart)) return pathPart.toLowerCase();
    const idx = pathPart.indexOf('blobs/');
    if (idx >= 0) {
      const candidate = pathPart.slice(idx);
      if (R2_BLOB_KEY_PATTERN.test(candidate)) return candidate.toLowerCase();
    }
  } catch {
    return null;
  }
  return null;
}

async function updateProfileThumbhashSafe(
  userId: string,
  patch: { avatar_thumbhash?: string | null; cover_thumbhash?: string | null },
): Promise<void> {
  try {
    await supabase.from('profiles').update(patch).eq('id', userId);
  } catch {
    // Non-fatal: gracefully skip if column is unavailable or RLS rejects
  }
}

async function fetchCurrentProfileCoverUrl(userId: string): Promise<string | null> {
  try {
    const { data } = await supabase
      .from('profiles')
      .select('cover_url')
      .eq('id', userId)
      .maybeSingle<{ cover_url: string | null }>();
    return typeof data?.cover_url === 'string' ? data.cover_url : null;
  } catch {
    return null;
  }
}

export function extractCoverArchivePath(
  itemOrUrl:
    | { archivePath?: string | null; url?: string | null }
    | string
    | null
    | undefined,
): string | null {
  if (!itemOrUrl) return null;
  if (typeof itemOrUrl !== 'string') {
    const rawArchive = typeof itemOrUrl.archivePath === 'string' ? itemOrUrl.archivePath.trim() : '';
    const r2FromArchive = extractR2KeyFromInput(rawArchive);
    if (r2FromArchive) return r2FromArchive;
    if (
      rawArchive &&
      !rawArchive.includes('..') &&
      !rawArchive.includes('\\') &&
      rawArchive.startsWith('profiles/') &&
      rawArchive.includes('/covers/')
    ) {
      return rawArchive;
    }
    return extractCoverArchivePath(itemOrUrl.url);
  }

  const trimmed = itemOrUrl.trim();
  if (!trimmed) return null;
  const r2Key = extractR2KeyFromInput(trimmed);
  if (r2Key) return r2Key;
  try {
    const parsed = new URL(trimmed, 'https://nl.local');
    const pathParam = parsed.searchParams.get('path');
    if (pathParam) {
      const decoded = decodeURIComponent(pathParam).trim();
      if (
        decoded &&
        !decoded.includes('..') &&
        !decoded.includes('\\') &&
        decoded.startsWith('profiles/') &&
        decoded.includes('/covers/')
      ) {
        return decoded;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Uploads an avatar Blob directly to Cloudflare R2 (when `VITE_ENABLE_R2_DIRECT_UPLOAD === "true"`)
 * or falls back to Hugging Face (`profiles/{userId}/avatars/{ts}.webp`) via Cloudflare Worker.
 */
export async function uploadAvatarBlob(
  userId: string,
  blob: Blob,
  options?: UploadAvatarOptions,
): Promise<UploadedAvatarResult> {
  if (isR2DirectUploadEnabled() && canUploadFileDirectToR2(blob, 'avatar')) {
    const uploaded = await uploadMediaDirectToR2({
      file: blob,
      category: 'avatar',
    });
    return {
      publicUrl: uploaded.publicUrl,
      archivePath: uploaded.r2Key,
      thumbhash: uploaded.thumbhash,
      r2Key: uploaded.r2Key,
      uploadedAt: Date.now(),
      uploadedBy: options?.adminEmail ? 'admin' : 'user',
    };
  }

  const form = new FormData();
  const ext =
    blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp';
  form.append('file', blob, `avatar.${ext}`);
  form.append('targetUserId', userId);
  if (options?.previousArchivePath) {
    form.append('previousArchivePath', options.previousArchivePath);
  }
  if (options?.displayName) {
    form.append('displayName', options.displayName);
  }
  if (options?.email) {
    form.append('email', options.email);
  }

  const headers: Record<string, string> = {
    'X-NL-User-Id': userId,
  };
  if (options?.adminEmail) {
    headers['X-NL-Admin-Email'] = options.adminEmail;
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/avatars/upload`, {
    method: 'POST',
    headers,
    body: form,
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    publicUrl?: string;
    archivePath?: string;
    uploadedAt?: number;
    uploadedBy?: 'user' | 'admin';
  } | null;

  if (!res.ok || !data?.ok || !data.publicUrl || !data.archivePath) {
    throw new Error(data?.error || `Avatar upload failed (${res.status})`);
  }

  return {
    publicUrl: data.publicUrl,
    archivePath: data.archivePath,
    thumbhash: null,
    uploadedAt: data.uploadedAt,
    uploadedBy: data.uploadedBy,
  };
}

/**
 * Admin-only: uploads a sharp full-bleed profile cover directly to Cloudflare R2
 * (or legacy Hugging Face when flag is off / format is GIF or MOV) and saves metadata via `admin_set_profile_cover`.
 */
export async function uploadProfileCoverFile(
  targetUserId: string,
  file: File,
  adminEmail: string,
  previousCoverUrl?: string | null,
): Promise<{ publicUrl: string; archivePath: string; thumbhash?: string | null }> {
  if (!COVER_TYPES.includes(file.type as (typeof COVER_TYPES)[number])) {
    throw new Error('صيغة الملف غير مدعومة (يُسمح بـ WebP, PNG, JPG, AVIF, GIF أو فيديو MP4, WebM, MOV).');
  }
  if (file.size > COVER_MAX_BYTES) {
    throw new Error('الحد الأقصى لحجم الغلاف 20 ميجابايت.');
  }

  const prevCover =
    previousCoverUrl !== undefined
      ? previousCoverUrl
      : await fetchCurrentProfileCoverUrl(targetUserId);

  let publicUrl = '';
  let archivePath = '';
  let coverThumbhash: string | null = null;

  if (
    isR2DirectUploadEnabled() &&
    (canUploadFileDirectToR2(file, 'cover') || canUploadFileDirectToR2(file, 'admin'))
  ) {
    const r2Category = canUploadFileDirectToR2(file, 'cover') ? 'cover' : 'admin';
    const uploaded = await uploadMediaDirectToR2({
      file,
      category: r2Category,
    });
    publicUrl = uploaded.publicUrl;
    archivePath = uploaded.r2Key;
    coverThumbhash = uploaded.thumbhash;
  } else {
    const form = new FormData();
    form.append('file', file, file.name || 'cover');
    form.append('targetUserId', targetUserId);
    form.append('kind', 'cover');

    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/avatars/upload`, {
      method: 'POST',
      headers: {
        'X-NL-Admin-Email': adminEmail,
      },
      body: form,
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      publicUrl?: string;
      archivePath?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.publicUrl || !data.archivePath) {
      throw new Error(data?.error || `Cover upload failed (${res.status})`);
    }
    publicUrl = data.publicUrl;
    archivePath = data.archivePath;
  }

  const { error: rpcError } = await supabase.rpc('admin_set_profile_cover', {
    target: targetUserId,
    p_cover_url: publicUrl,
    p_cover_archive_path: archivePath,
    p_clear_cover: false,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to save profile cover metadata');
  }

  await updateProfileThumbhashSafe(targetUserId, { cover_thumbhash: coverThumbhash });
  if (prevCover && prevCover !== publicUrl && isR2MediaUrl(prevCover)) {
    void releaseR2Media({ url: prevCover, isAdminPurge: true });
    evictMediaUrlFromSw(prevCover);
  }
  void purgeEdgeCacheTags(['accounts', `profile:${targetUserId}`]);
  invalidateProfile(targetUserId);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId: targetUserId,
    patch: {
      cover_url: publicUrl,
      cover_thumbhash: coverThumbhash,
      cover_playlist: null,
    },
  });

  return {
    publicUrl,
    archivePath,
    thumbhash: coverThumbhash,
  };
}

/**
 * Regular user (or Admin on own profile): uploads a single photo or video profile cover
 * via R2 direct upload (when enabled) or legacy Hugging Face, and saves metadata via RPC.
 */
export async function uploadMyProfileCoverFile(
  userId: string,
  file: File,
  adminEmail?: string | null,
  previousCoverUrl?: string | null,
): Promise<{ publicUrl: string; archivePath: string; thumbhash?: string | null }> {
  if (!COVER_TYPES.includes(file.type as (typeof COVER_TYPES)[number])) {
    throw new Error('صيغة الملف غير مدعومة (يُسمح بـ WebP, PNG, JPG, AVIF, GIF أو فيديو MP4, WebM, MOV).');
  }
  if (file.size > COVER_MAX_BYTES) {
    throw new Error('الحد الأقصى لحجم الغلاف 20 ميجابايت.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token ?? '';
  if (!accessToken && !adminEmail) {
    throw new Error('يرجى تسجيل الدخول لرفع غلاف البروفايل.');
  }

  const prevCover =
    previousCoverUrl !== undefined
      ? previousCoverUrl
      : await fetchCurrentProfileCoverUrl(userId);

  let publicUrl = '';
  let archivePath = '';
  let coverThumbhash: string | null = null;

  const r2CoverEligible =
    isR2DirectUploadEnabled() &&
    Boolean(accessToken) &&
    (canUploadFileDirectToR2(file, 'cover') ||
      (Boolean(adminEmail) && canUploadFileDirectToR2(file, 'admin')));

  if (r2CoverEligible) {
    const r2Category = canUploadFileDirectToR2(file, 'cover') ? 'cover' : 'admin';
    const uploaded = await uploadMediaDirectToR2({
      file,
      category: r2Category,
      authToken: accessToken,
    });
    publicUrl = uploaded.publicUrl;
    archivePath = uploaded.r2Key;
    coverThumbhash = uploaded.thumbhash;
  } else {
    const compressed = await compressCoverImageToWebp(file);
    const uploadFile = compressed.file;

    const form = new FormData();
    form.append('file', uploadFile, uploadFile.name || 'cover');
    form.append('targetUserId', userId);
    form.append('kind', 'cover');

    const headers: Record<string, string> = {
      'X-NL-User-Id': userId,
      'X-NL-Supabase-Url': import.meta.env.VITE_SUPABASE_URL || '',
      'X-NL-Supabase-Anon-Key': import.meta.env.VITE_SUPABASE_ANON_KEY || '',
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }
    if (adminEmail) {
      headers['X-NL-Admin-Email'] = adminEmail;
    }

    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/avatars/upload`, {
      method: 'POST',
      headers,
      body: form,
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      publicUrl?: string;
      archivePath?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.publicUrl || !data.archivePath) {
      throw new Error(data?.error || `Cover upload failed (${res.status})`);
    }
    publicUrl = data.publicUrl;
    archivePath = data.archivePath;
  }

  if (adminEmail) {
    const { error: rpcError } = await supabase.rpc('admin_set_profile_cover', {
      target: userId,
      p_cover_url: publicUrl,
      p_cover_archive_path: archivePath,
      p_clear_cover: false,
    });
    if (rpcError) {
      throw new Error(rpcError.message || 'Failed to save profile cover metadata');
    }
  } else {
    const { error: rpcError } = await supabase.rpc('set_my_profile_cover', {
      p_cover_url: publicUrl,
      p_cover_archive_path: archivePath,
      p_clear_cover: false,
    });
    if (rpcError) {
      throw new Error(rpcError.message || 'Failed to save profile cover metadata');
    }
  }

  await updateProfileThumbhashSafe(userId, { cover_thumbhash: coverThumbhash });
  if (prevCover && prevCover !== publicUrl && isR2MediaUrl(prevCover)) {
    void releaseR2Media({
      url: prevCover,
      authToken: accessToken || null,
      isAdminPurge: Boolean(adminEmail),
    });
    evictMediaUrlFromSw(prevCover);
  }
  void purgeEdgeCacheTags(['accounts', `profile:${userId}`], accessToken || null);
  invalidateProfile(userId);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId,
    patch: {
      cover_url: publicUrl,
      cover_thumbhash: coverThumbhash,
      cover_playlist: null,
    },
  });

  return {
    publicUrl,
    archivePath,
    thumbhash: coverThumbhash,
  };
}

/**
 * Regular user: clears their own profile cover metadata in Supabase and releases any R2 cover blob.
 */
export async function clearMyProfileCover(
  userId: string,
  previousCoverUrl?: string | null,
): Promise<void> {
  const prevCover =
    previousCoverUrl !== undefined
      ? previousCoverUrl
      : await fetchCurrentProfileCoverUrl(userId);

  const { error: rpcError } = await supabase.rpc('set_my_profile_cover', {
    p_cover_url: null,
    p_cover_archive_path: null,
    p_clear_cover: true,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to clear profile cover');
  }

  await updateProfileThumbhashSafe(userId, { cover_thumbhash: null });
  if (prevCover && isR2MediaUrl(prevCover)) {
    void releaseR2Media({ url: prevCover });
    evictMediaUrlFromSw(prevCover);
  }
  void purgeEdgeCacheTags(['accounts', `profile:${userId}`]);
  invalidateProfile(userId);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId,
    patch: {
      cover_url: null,
      cover_thumbhash: null,
      cover_playlist: null,
    },
  });
}

/**
 * Admin-only: clears a user's profile cover metadata in Supabase and purges any R2 cover blob.
 */
export async function clearProfileCover(
  targetUserId: string,
  previousCoverUrl?: string | null,
): Promise<void> {
  const prevCover =
    previousCoverUrl !== undefined
      ? previousCoverUrl
      : await fetchCurrentProfileCoverUrl(targetUserId);

  const { error: rpcError } = await supabase.rpc('admin_set_profile_cover', {
    target: targetUserId,
    p_cover_url: null,
    p_cover_archive_path: null,
    p_clear_cover: true,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to clear profile cover');
  }

  await updateProfileThumbhashSafe(targetUserId, { cover_thumbhash: null });
  if (prevCover && isR2MediaUrl(prevCover)) {
    void releaseR2Media({ url: prevCover, isAdminPurge: true });
    evictMediaUrlFromSw(prevCover);
  }
  void purgeEdgeCacheTags(['accounts', `profile:${targetUserId}`]);
  invalidateProfile(targetUserId);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId: targetUserId,
    patch: {
      cover_url: null,
      cover_thumbhash: null,
      cover_playlist: null,
    },
  });
}

/**
 * Admin-only: uploads a single image, animated GIF/WebP/APNG, or MP4/WebM/MOV video cover asset
 * via R2 direct upload (when enabled & eligible) or legacy Hugging Face without overwriting `cover_playlist`.
 */
export async function uploadProfileCoverAssetOnly(
  targetUserId: string,
  file: File,
  adminEmail: string,
): Promise<{ publicUrl: string; archivePath: string; mediaType: CoverMediaType }> {
  if (!COVER_TYPES.includes(file.type as (typeof COVER_TYPES)[number])) {
    throw new Error(
      'صيغة الملف غير مدعومة (يُسمح بـ WebP, PNG, JPG, AVIF, GIF أو فيديو MP4, WebM, MOV).',
    );
  }
  if (file.size > COVER_MAX_BYTES) {
    throw new Error('الحد الأقصى لحجم الغلاف 20 ميجابايت.');
  }

  if (
    isR2DirectUploadEnabled() &&
    (canUploadFileDirectToR2(file, 'cover') || canUploadFileDirectToR2(file, 'admin'))
  ) {
    const r2Category = canUploadFileDirectToR2(file, 'cover') ? 'cover' : 'admin';
    const uploaded = await uploadMediaDirectToR2({
      file,
      category: r2Category,
    });
    return {
      publicUrl: uploaded.publicUrl,
      archivePath: uploaded.r2Key,
      mediaType: inferCoverMediaType(uploaded.publicUrl, uploaded.contentType || file.type),
    };
  }

  const form = new FormData();
  form.append('file', file, file.name || 'cover');
  form.append('targetUserId', targetUserId);
  form.append('kind', 'cover');

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/avatars/upload`, {
    method: 'POST',
    headers: {
      'X-NL-Admin-Email': adminEmail,
    },
    body: form,
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    publicUrl?: string;
    archivePath?: string;
    mediaType?: string;
  } | null;

  if (!res.ok || !data?.ok || !data.publicUrl || !data.archivePath) {
    throw new Error(data?.error || `Cover upload failed (${res.status})`);
  }

  const mediaType = inferCoverMediaType(data.publicUrl, file.type);

  return {
    publicUrl: data.publicUrl,
    archivePath: data.archivePath,
    mediaType,
  };
}

/**
 * Admin-only: compresses static cover images to WebP, packs files into <=6-file / <=10 MB chunks,
 * commits each chunk in one HF Git commit with exponential-backoff retry (and 404 fallback),
 * and preserves partial successes cleanly.
 */
export async function uploadProfileCoversBatch(
  targetUserId: string,
  files: File[],
  adminEmail: string,
  onProgress?: (progress: BatchUploadProgress) => void,
): Promise<BatchUploadCoversResult> {
  const uploadedItems: BatchUploadedCoverItem[] = [];
  const failedFiles: { file: File; reason: string }[] = [];
  let totalSavedBytes = 0;

  if (files.length === 0) {
    return { uploadedItems, failedFiles, totalSavedBytes };
  }

  const prepared: { original: File; uploadFile: File }[] = [];
  const r2Eligible: File[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!COVER_TYPES.includes(file.type as (typeof COVER_TYPES)[number])) {
      failedFiles.push({
        file,
        reason: `صيغة غير مدعومة (${file.name}).`,
      });
      continue;
    }
    if (file.size > COVER_MAX_BYTES) {
      failedFiles.push({
        file,
        reason: `حجم الملف "${file.name}" يتجاوز 20 ميجابايت.`,
      });
      continue;
    }

    if (
      isR2DirectUploadEnabled() &&
      (canUploadFileDirectToR2(file, 'cover') || canUploadFileDirectToR2(file, 'admin'))
    ) {
      r2Eligible.push(file);
      continue;
    }

    onProgress?.({
      phase: 'compressing',
      batchIndex: 0,
      totalBatches: 1,
      uploadedCount: 0,
      totalCount: files.length,
      savedBytes: totalSavedBytes,
    });

    const compressed = await compressCoverImageToWebp(file);
    totalSavedBytes += compressed.savedBytes;
    prepared.push({ original: file, uploadFile: compressed.file });
  }

  if (r2Eligible.length > 0) {
    for (let i = 0; i < r2Eligible.length; i++) {
      const file = r2Eligible[i];
      onProgress?.({
        phase: 'uploading',
        batchIndex: 1,
        totalBatches: prepared.length > 0 ? 2 : 1,
        uploadedCount: uploadedItems.length,
        totalCount: r2Eligible.length + prepared.length,
        savedBytes: totalSavedBytes,
      });
      try {
        const r2Category = canUploadFileDirectToR2(file, 'cover') ? 'cover' : 'admin';
        const uploaded = await uploadMediaDirectToR2({
          file,
          category: r2Category,
        });
        if (file.size > uploaded.sizeBytes) {
          totalSavedBytes += file.size - uploaded.sizeBytes;
        }
        uploadedItems.push({
          archivePath: uploaded.r2Key,
          publicUrl: uploaded.publicUrl,
          mediaType: inferCoverMediaType(uploaded.publicUrl, uploaded.contentType || file.type),
          sizeBytes: uploaded.sizeBytes,
          originalName: file.name,
        });
      } catch (err) {
        failedFiles.push({
          file,
          reason: err instanceof Error ? err.message : 'تعذر رفع الملف إلى R2',
        });
      }
    }
  }

  if (prepared.length === 0) {
    onProgress?.({
      phase: 'uploading',
      batchIndex: 1,
      totalBatches: 1,
      uploadedCount: uploadedItems.length,
      totalCount: r2Eligible.length,
      savedBytes: totalSavedBytes,
    });
    return { uploadedItems, failedFiles, totalSavedBytes };
  }

  // Pack into smart chunks: <= 6 files & <= 10 MB per chunk (single >10 MB video gets 1-file chunk)
  const chunks: { original: File; uploadFile: File }[][] = [];
  let currentChunk: { original: File; uploadFile: File }[] = [];
  let currentBytes = 0;

  for (const entry of prepared) {
    const fileBytes = entry.uploadFile.size;
    const wouldExceedCount = currentChunk.length >= COVER_BATCH_MAX_FILES;
    const wouldExceedBytes =
      currentChunk.length > 0 && currentBytes + fileBytes > COVER_BATCH_MAX_BYTES;

    if (wouldExceedCount || wouldExceedBytes) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(entry);
    currentBytes += fileBytes;
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  let fallbackSingleMode = false;

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const chunk = chunks[chunkIdx];
    onProgress?.({
      phase: 'uploading',
      batchIndex: chunkIdx + 1,
      totalBatches: chunks.length,
      uploadedCount: uploadedItems.length,
      totalCount: prepared.length,
      savedBytes: totalSavedBytes,
    });

    if (!fallbackSingleMode) {
      let chunkDone = false;
      let lastError = 'تعذر رفع الدفعة';

      for (let attempt = 0; attempt <= COVER_RETRY_DELAYS_MS.length; attempt++) {
        if (attempt > 0) {
          await sleep(COVER_RETRY_DELAYS_MS[attempt - 1]);
        }

        const form = new FormData();
        form.append('targetUserId', targetUserId);
        for (const entry of chunk) {
          form.append('file', entry.uploadFile, entry.uploadFile.name || 'cover');
        }

        try {
          const res = await fetch(`${WORKER_STUDIO_BASE}/studio/avatars/upload-batch`, {
            method: 'POST',
            headers: {
              'X-NL-Admin-Email': adminEmail,
            },
            body: form,
          });

          if (res.status === 404) {
            fallbackSingleMode = true;
            break;
          }

          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            error?: string;
            items?: {
              archivePath: string;
              publicUrl: string;
              mediaType?: CoverMediaType;
              sizeBytes?: number;
              originalName?: string;
            }[];
            skipped?: { originalName?: string; reason?: string }[];
          } | null;

          if (res.ok && data?.ok && Array.isArray(data.items)) {
            for (let k = 0; k < data.items.length; k++) {
              const item = data.items[k];
              const fallbackMime = chunk[k]?.uploadFile.type;
              uploadedItems.push({
                archivePath: item.archivePath,
                publicUrl: item.publicUrl,
                mediaType: item.mediaType ?? inferCoverMediaType(item.publicUrl, fallbackMime),
                sizeBytes: item.sizeBytes ?? chunk[k]?.uploadFile.size ?? 0,
                originalName: item.originalName ?? chunk[k]?.original.name ?? 'cover',
              });
            }
            if (Array.isArray(data.skipped)) {
              for (const sk of data.skipped) {
                const matched = chunk.find(
                  (c) =>
                    c.uploadFile.name === sk.originalName || c.original.name === sk.originalName,
                );
                if (matched) {
                  failedFiles.push({
                    file: matched.original,
                    reason: sk.reason || 'skipped_by_worker',
                  });
                }
              }
            }
            chunkDone = true;
            break;
          }

          lastError = data?.error || `Batch upload failed (${res.status})`;
          if (!isRetryableStatus(res.status)) {
            break;
          }
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Failed to fetch';
        }
      }

      if (fallbackSingleMode) {
        // Fall through to single-file fallback for this chunk and remaining chunks
      } else if (chunkDone) {
        if (chunkIdx < chunks.length - 1) {
          await sleep(600);
        }
        continue;
      } else {
        for (const entry of chunk) {
          failedFiles.push({ file: entry.original, reason: lastError });
        }
        continue;
      }
    }

    // Graceful single-file fallback if /studio/avatars/upload-batch returned 404
    for (let fIdx = 0; fIdx < chunk.length; fIdx++) {
      const entry = chunk[fIdx];
      let done = false;
      let errMsg = 'تعذر رفع الملف';

      for (let attempt = 0; attempt <= 2; attempt++) {
        if (attempt > 0) {
          await sleep(COVER_RETRY_DELAYS_MS[attempt - 1]);
        }
        try {
          const singleRes = await uploadProfileCoverAssetOnly(
            targetUserId,
            entry.uploadFile,
            adminEmail,
          );
          uploadedItems.push({
            archivePath: singleRes.archivePath,
            publicUrl: singleRes.publicUrl,
            mediaType: singleRes.mediaType,
            sizeBytes: entry.uploadFile.size,
            originalName: entry.original.name,
          });
          done = true;
          break;
        } catch (err) {
          errMsg = err instanceof Error ? err.message : 'Upload failed';
        }
      }

      if (!done) {
        failedFiles.push({ file: entry.original, reason: errMsg });
      }
      onProgress?.({
        phase: 'uploading',
        batchIndex: chunkIdx + 1,
        totalBatches: chunks.length,
        uploadedCount: uploadedItems.length,
        totalCount: prepared.length,
        savedBytes: totalSavedBytes,
      });
      if (fIdx < chunk.length - 1 || chunkIdx < chunks.length - 1) {
        await sleep(1200);
      }
    }
  }

  onProgress?.({
    phase: 'uploading',
    batchIndex: chunks.length,
    totalBatches: chunks.length,
    uploadedCount: uploadedItems.length,
    totalCount: prepared.length,
    savedBytes: totalSavedBytes,
  });

  return { uploadedItems, failedFiles, totalSavedBytes };
}

/**
 * Admin-only: permanently deletes profile cover files from R2 and/or Hugging Face and purges edge cache.
 */
export async function deleteAdminCoverFilesBatch(
  targetUserId: string,
  archivePaths: string[],
  adminEmail: string,
): Promise<{ deletedCount: number; deletedPaths: string[] }> {
  const safePrefix = `profiles/${targetUserId.toLowerCase()}/covers/`;
  const r2Keys: string[] = [];
  const cleanPathsSet = new Set<string>();

  for (const raw of archivePaths) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) continue;
    const r2Key = extractR2KeyFromInput(trimmed);
    if (r2Key) {
      if (!r2Keys.includes(r2Key)) r2Keys.push(r2Key);
      continue;
    }
    if (trimmed.toLowerCase().startsWith(safePrefix)) {
      cleanPathsSet.add(trimmed);
    }
  }

  const cleanPaths = Array.from(cleanPathsSet);
  const deletedPaths: string[] = [];

  if (r2Keys.length > 0) {
    await Promise.allSettled(
      r2Keys.map((r2Key) => releaseR2Media({ r2Key, isAdminPurge: true })),
    );
    deletedPaths.push(...r2Keys);
  }

  for (let i = 0; i < cleanPaths.length; i += 60) {
    const slice = cleanPaths.slice(i, i + 60);
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/covers/delete-batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NL-Admin-Email': adminEmail,
      },
      body: JSON.stringify({ userId: targetUserId, archivePaths: slice }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      deletedCount?: number;
      deletedPaths?: string[];
    } | null;

    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `Failed to delete covers from Hugging Face (${res.status})`);
    }
    if (Array.isArray(data.deletedPaths)) {
      deletedPaths.push(...data.deletedPaths);
    }
  }

  if (deletedPaths.length > 0) {
    void purgeEdgeCacheTags(['accounts', `profile:${targetUserId}`]);
  }

  return {
    deletedCount: deletedPaths.length,
    deletedPaths,
  };
}

/**
 * Admin-only: saves the rotating multi-media cover playlist and active fallback URL via RPC.
 */
export async function saveProfileCoverPlaylist(
  targetUserId: string,
  playlist: ProfileCoverPlaylist | null,
): Promise<{ activeCoverUrl: string | null }> {
  let activeCoverUrl: string | null = null;
  if (playlist && playlist.items.length > 0) {
    const pinned = playlist.pinnedItemId
      ? playlist.items.find((i) => i.id === playlist.pinnedItemId)
      : undefined;
    activeCoverUrl = pinned?.url ?? playlist.items[0].url;
  }

  const { error: rpcError } = await supabase.rpc('admin_set_profile_cover_playlist', {
    target: targetUserId,
    p_playlist: playlist,
    p_active_cover_url: activeCoverUrl,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to save cover playlist');
  }

  if (!playlist || playlist.items.length === 0) {
    await updateProfileThumbhashSafe(targetUserId, { cover_thumbhash: null });
  }
  void purgeEdgeCacheTags(['accounts', `profile:${targetUserId}`]);
  invalidateProfile(targetUserId);
  broadcastNlEvent({
    type: 'PROFILE_UPDATED',
    userId: targetUserId,
    patch: {
      cover_url: activeCoverUrl,
      cover_playlist: playlist,
      ...(!playlist || playlist.items.length === 0 ? { cover_thumbhash: null } : {}),
    },
  });
  return { activeCoverUrl };
}

/**
 * Releases an old avatar from Cloudflare R2 when replaced/removed.
 * Legacy Hugging Face archived avatars remain untouched in the Admin-only HF archive.
 */
export async function deleteOldAvatarIfOwned(
  oldUrl: string | null | undefined,
  options?: { isAdminPurge?: boolean },
): Promise<void> {
  if (!oldUrl || !isR2MediaUrl(oldUrl)) {
    return;
  }
  evictMediaUrlFromSw(oldUrl);
  await releaseR2Media({
    url: oldUrl,
    isAdminPurge: Boolean(options?.isAdminPurge),
  });
}

/**
 * Admin-only: fetches the full active + archived avatar history for a user from HF.
 */
export async function fetchAdminAvatarHistory(
  userId: string,
  adminEmail: string,
): Promise<{ currentPath: string | null; history: AvatarHistoryEntry[] }> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/admin/avatars/history?userId=${encodeURIComponent(userId)}`,
    {
      method: 'GET',
      headers: {
        'X-NL-Admin-Email': adminEmail,
      },
    },
  );

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    currentPath?: string | null;
    history?: AvatarHistoryEntry[];
  } | null;

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to load avatar history (${res.status})`);
  }

  return {
    currentPath: data.currentPath ?? null,
    history: Array.isArray(data.history) ? data.history : [],
  };
}

/**
 * Admin-only: permanently deletes an archived or active avatar file from HF and purges edge cache.
 */
export async function deleteAdminAvatarFile(
  userId: string,
  archivePath: string,
  adminEmail: string,
): Promise<{ currentPath: string | null; history: AvatarHistoryEntry[] }> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/avatars/file`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-Admin-Email': adminEmail,
    },
    body: JSON.stringify({ userId, archivePath }),
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    error?: string;
    currentPath?: string | null;
    history?: AvatarHistoryEntry[];
  } | null;

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to delete avatar file (${res.status})`);
  }

  return {
    currentPath: data.currentPath ?? null,
    history: Array.isArray(data.history) ? data.history : [],
  };
}
