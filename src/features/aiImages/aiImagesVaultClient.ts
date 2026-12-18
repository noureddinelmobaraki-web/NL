/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client for NL AI Images Cloud Vault, Uploaded References Vault,
 * Public Explore Gallery (with star ratings), and Admin Moderation Panel.
 * Zero provider/model brand names anywhere in UI messages.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { getOrCreateGuestVaultId } from '../universalVault/universalVaultClient';
import { convertImageBlobFormat, fileToNormalizedBase64 } from './aiImagesClient';
import type {
  ExploreSortMode,
  VaultImageRecord,
  VaultUploadRecord,
} from './aiImagesTypes';

const LOCAL_RATINGS_STORAGE_KEY = 'nl_studio_explore_ratings_v1';

export function getOrCreateGuestVaultUserId(): string {
  return getOrCreateGuestVaultId();
}

export function buildStudioImageFileUrl(repoPath: string): string {
  const clean = String(repoPath || '').trim();
  if (!clean) return '';
  return `${WORKER_STUDIO_BASE}/studio/images/file?path=${encodeURIComponent(clean)}`;
}

export function loadLocalExploreRatings(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LOCAL_RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= 5) {
        out[k] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLocalExploreRating(imageId: string, rating: number): void {
  try {
    const map = loadLocalExploreRatings();
    if (rating <= 0) {
      delete map[imageId];
    } else {
      map[imageId] = rating;
    }
    localStorage.setItem(LOCAL_RATINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota errors */
  }
}

export interface SaveImageToVaultParams {
  userId?: string;
  isGuest?: boolean;
  authorName: string;
  blob: Blob;
  prompt: string;
  enhancedPrompt?: string;
  tier: string;
  width: number;
  height: number;
  seed: number;
  isPublic?: boolean;
}

export async function saveGeneratedImageToVault(
  params: SaveImageToVaultParams,
): Promise<VaultImageRecord> {
  const webpBlob = await convertImageBlobFormat(params.blob, 'image/webp', 0.9).catch(
    () => params.blob,
  );
  const resolvedUserId = params.userId?.trim() || getOrCreateGuestVaultUserId();
  const form = new FormData();
  form.append('file', webpBlob, 'generated.webp');
  form.append('prompt', params.prompt);
  if (params.enhancedPrompt) form.append('enhancedPrompt', params.enhancedPrompt);
  form.append('authorName', params.authorName || (params.isGuest ? 'زائر (بدون حساب)' : 'مبدع NL'));
  form.append('tier', params.tier);
  form.append('width', String(params.width));
  form.append('height', String(params.height));
  form.append('seed', String(params.seed));
  form.append('isPublic', params.isPublic ? 'true' : 'false');
  form.append('isGuest', params.isGuest ? 'true' : 'false');

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/save`, {
    method: 'POST',
    headers: {
      'X-NL-User-Id': resolvedUserId,
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error('تعذر حفظ الصورة حالياً.');
  }

  const data = (await res.json()) as { ok?: boolean; item?: VaultImageRecord };
  if (!data.ok || !data.item) {
    throw new Error('تعذر حفظ الصورة حالياً.');
  }
  return data.item;
}

export async function fetchMyVaultImages(userId?: string): Promise<VaultImageRecord[]> {
  const effectiveUserId = userId?.trim() || getOrCreateGuestVaultUserId();
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/mine`, {
    method: 'GET',
    headers: {
      'X-NL-User-Id': effectiveUserId,
    },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل صورك حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultImageRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function updateVaultImageItem(params: {
  id: string;
  userId?: string;
  adminEmail?: string;
  isPublic?: boolean;
  prompt?: string;
  featured?: boolean;
}): Promise<VaultImageRecord> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.userId) headers['X-NL-User-Id'] = params.userId;
  if (params.adminEmail) headers['X-NL-Admin-Email'] = params.adminEmail;

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/item`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      id: params.id,
      ...(typeof params.isPublic === 'boolean' ? { isPublic: params.isPublic } : {}),
      ...(typeof params.prompt === 'string' ? { prompt: params.prompt } : {}),
      ...(typeof params.featured === 'boolean' ? { featured: params.featured } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error('تعذر تحديث بيانات الصورة حالياً.');
  }

  const data = (await res.json()) as { ok?: boolean; item?: VaultImageRecord };
  if (!data.ok || !data.item) {
    throw new Error('فشل تحديث بيانات الصورة.');
  }
  return data.item;
}

export async function deleteVaultImageItem(params: {
  id: string;
  userId?: string;
  adminEmail?: string;
}): Promise<void> {
  const headers: Record<string, string> = {};
  if (params.userId) headers['X-NL-User-Id'] = params.userId;
  if (params.adminEmail) headers['X-NL-Admin-Email'] = params.adminEmail;

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/images/item?id=${encodeURIComponent(params.id)}`,
    {
      method: 'DELETE',
      headers,
    },
  );
  if (!res.ok) {
    throw new Error('تعذر حذف الصورة حالياً.');
  }
}

export async function fetchMyUploadedRefs(userId?: string): Promise<VaultUploadRecord[]> {
  const effectiveUserId = userId?.trim() || getOrCreateGuestVaultUserId();
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/uploads`, {
    method: 'GET',
    headers: {
      'X-NL-User-Id': effectiveUserId,
    },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل الصور المرفوعة حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultUploadRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function saveUploadedRefToVault(params: {
  userId?: string;
  file: File;
}): Promise<VaultUploadRecord> {
  const effectiveUserId = params.userId?.trim() || getOrCreateGuestVaultUserId();
  const webpBlob = await convertImageBlobFormat(params.file, 'image/webp', 0.9).catch(
    () => params.file,
  );
  const dims = await readBlobDimensions(webpBlob).catch(() => ({ width: 1024, height: 1024 }));
  const form = new FormData();
  form.append('file', webpBlob, params.file.name || 'reference.webp');
  form.append('name', params.file.name || 'reference.webp');
  form.append('width', String(dims.width));
  form.append('height', String(dims.height));

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/uploads`, {
    method: 'POST',
    headers: {
      'X-NL-User-Id': effectiveUserId,
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error('تعذر حفظ الصورة المرجعية حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; item?: VaultUploadRecord };
  if (!data.ok || !data.item) {
    throw new Error('تعذر حفظ الصورة المرجعية حالياً.');
  }
  return data.item;
}

export async function deleteUploadedRefFromVault(params: {
  userId: string;
  id: string;
}): Promise<void> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/images/uploads?id=${encodeURIComponent(params.id)}`,
    {
      method: 'DELETE',
      headers: {
        'X-NL-User-Id': params.userId,
      },
    },
  );
  if (!res.ok) {
    throw new Error('تعذر حذف الصورة المرجعية.');
  }
}

export async function fetchExploreGallery(
  sort: ExploreSortMode = 'top',
): Promise<VaultImageRecord[]> {
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/images/explore?sort=${encodeURIComponent(sort)}`,
    { method: 'GET' },
  );
  if (!res.ok) {
    throw new Error('تعذر تحميل المعرض العام حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultImageRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function rateExploreImage(params: {
  imageId: string;
  rating: number;
  userId?: string;
}): Promise<{ starsCount: number; avgRating: number; userRating: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.userId) headers['X-NL-User-Id'] = params.userId;

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/star`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageId: params.imageId,
      rating: params.rating,
    }),
  });
  if (!res.ok) {
    throw new Error('تعذر إرسال التقييم حالياً.');
  }
  const data = (await res.json()) as {
    ok?: boolean;
    starsCount?: number;
    avgRating?: number;
    userRating?: number;
  };
  saveLocalExploreRating(params.imageId, params.rating);
  return {
    starsCount: Number(data.starsCount) || 0,
    avgRating: Number(data.avgRating) || 0,
    userRating: Number(data.userRating) || 0,
  };
}

export async function fetchAdminAllImages(adminEmail: string): Promise<VaultImageRecord[]> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/admin/all`, {
    method: 'GET',
    headers: {
      'X-NL-Admin-Email': adminEmail,
    },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل سجل إدارة الصور.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultImageRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchVaultImageAsReference(item: {
  imageUrl: string;
  name: string;
}): Promise<{ file: File; previewUrl: string; base64: string }> {
  const res = await fetch(item.imageUrl);
  if (!res.ok) {
    throw new Error('تعذر استدعاء الصورة المرجعية حالياً.');
  }
  const blob = await res.blob();
  const file = new File([blob], item.name || 'vault-ref.webp', {
    type: blob.type || 'image/webp',
  });
  const base64 = await fileToNormalizedBase64(file, 1024);
  const previewUrl = URL.createObjectURL(file);
  return { file, previewUrl, base64 };
}

function readBlobDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const dims = {
        width: img.naturalWidth || 1024,
        height: img.naturalHeight || 1024,
      };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('DECODE_ERROR'));
    };
    img.src = url;
  });
}
