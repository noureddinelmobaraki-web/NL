/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Profile Avatars storage client backed 100% by Hugging Face Archive Dataset
 * via Cloudflare Worker Edge Cache (zero Supabase Storage usage).
 */

import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';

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
