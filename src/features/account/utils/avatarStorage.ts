/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Profile Avatars & Covers storage client backed 100% by Hugging Face Archive Dataset
 * via Cloudflare Worker Edge Cache (zero Supabase Storage usage).
 */

import { supabase } from '../../../config/supabase';
import { invalidateProfile } from '../../accounts/profileCache';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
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
  uploadedAt?: number;
  uploadedBy?: 'user' | 'admin';
}

export interface UploadAvatarOptions {
  adminEmail?: string | null;
  previousArchivePath?: string | null;
  displayName?: string | null;
  email?: string | null;
}

/**
 * Uploads a WebP/PNG/JPEG avatar Blob to Hugging Face (`profiles/{userId}/avatars/{ts}.webp`)
 * through the Cloudflare Worker and returns `{ publicUrl, archivePath }`.
 */
export async function uploadAvatarBlob(
  userId: string,
  blob: Blob,
  options?: UploadAvatarOptions,
): Promise<UploadedAvatarResult> {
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
    uploadedAt: data.uploadedAt,
    uploadedBy: data.uploadedBy,
  };
}

/**
 * Admin-only: uploads a sharp full-bleed profile cover to Hugging Face
 * (`profiles/{targetUserId}/covers/{ts}.{ext}`) and saves metadata via `admin_set_profile_cover`.
 */
export async function uploadProfileCoverFile(
  targetUserId: string,
  file: File,
  adminEmail: string,
): Promise<{ publicUrl: string; archivePath: string }> {
  if (!COVER_TYPES.includes(file.type as (typeof COVER_TYPES)[number])) {
    throw new Error('صيغة الملف غير مدعومة (يُسمح بـ WebP, PNG, JPG, AVIF, GIF أو فيديو MP4, WebM, MOV).');
  }
  if (file.size > COVER_MAX_BYTES) {
    throw new Error('الحد الأقصى لحجم الغلاف 20 ميجابايت.');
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
  } | null;

  if (!res.ok || !data?.ok || !data.publicUrl || !data.archivePath) {
    throw new Error(data?.error || `Cover upload failed (${res.status})`);
  }

  const { error: rpcError } = await supabase.rpc('admin_set_profile_cover', {
    target: targetUserId,
    p_cover_url: data.publicUrl,
    p_cover_archive_path: data.archivePath,
    p_clear_cover: false,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to save profile cover metadata');
  }

  invalidateProfile(targetUserId);

  return {
    publicUrl: data.publicUrl,
    archivePath: data.archivePath,
  };
}

/**
 * Admin-only: clears a user's profile cover metadata in Supabase.
 */
export async function clearProfileCover(targetUserId: string): Promise<void> {
  const { error: rpcError } = await supabase.rpc('admin_set_profile_cover', {
    target: targetUserId,
    p_cover_url: null,
    p_cover_archive_path: null,
    p_clear_cover: true,
  });
  if (rpcError) {
    throw new Error(rpcError.message || 'Failed to clear profile cover');
  }
  invalidateProfile(targetUserId);
}

/**
 * Admin-only: uploads a single image, animated GIF/WebP/APNG, or MP4/WebM/MOV video cover asset
 * to Hugging Face without overwriting `cover_playlist` metadata.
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

  invalidateProfile(targetUserId);
  return { activeCoverUrl };
}

/**
 * Regular users never destroy previous avatars — old avatars remain preserved
 * in the Admin-only Hugging Face archive (`profiles/{userId}/avatar-history.json`).
 */
export async function deleteOldAvatarIfOwned(_oldUrl: string | null | undefined): Promise<void> {
  return;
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
