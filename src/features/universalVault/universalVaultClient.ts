/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Universal Archive Client:
 * - Unified guest (`guest_<32hex>`) and authenticated user identity
 * - Silent background recording & dual-purpose pre-upload cache (<= 8 MB full binary; > 8 MB metadata + small thumbnail)
 * - Soft-delete for regular users/guests; Admin restore & permanent Hugging Face hard-delete
 * - Authenticated Admin binary/JSON helpers for restricted categories (`calls`, `activity`)
 * - Strict zero-leakage error sanitizer for regular user surfaces
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type {
  AdminArchiveFilters,
  PreStagedUploadResult,
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultTool,
  UniversalVaultUserProfile,
} from './universalVaultTypes';

export const GUEST_VAULT_STORAGE_KEY = 'nl_studio_guest_vault_id_v1';
export const UNIVERSAL_VAULT_MAX_BINARY_BYTES = 8 * 1024 * 1024;
const KEEPALIVE_MAX_BYTES = 60 * 1024;

// In-memory pre-upload cache keyed by file fingerprint
const preStagedCache = new Map<string, PreStagedUploadResult>();
const preStagedInFlight = new Map<string, Promise<PreStagedUploadResult | null>>();

export function getOrCreateGuestVaultId(): string {
  try {
    const existing = localStorage.getItem(GUEST_VAULT_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    let hex = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      hex = `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.padEnd(32, '0').slice(0, 32);
    }
    const nextId = `guest_${hex}`;
    localStorage.setItem(GUEST_VAULT_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `guest_${Date.now().toString(16).padEnd(32, '0').slice(0, 32)}`;
  }
}

export function getExistingGuestVaultId(): string | null {
  try {
    const existing = localStorage.getItem(GUEST_VAULT_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveVaultCallerIdentity(user?: {
  id?: string | null;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
} | null): {
  userIdHeader: string;
  isGuest: boolean;
  authorName: string;
  authorEmail: string;
} {
  const uid = typeof user?.id === 'string' ? user.id.trim() : '';
  if (uid) {
    const metaName =
      typeof user?.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim()
        : typeof user?.user_metadata?.name === 'string'
          ? user.user_metadata.name.trim()
          : '';
    const email = typeof user?.email === 'string' ? user.email.trim() : '';
    return {
      userIdHeader: uid,
      isGuest: false,
      authorName: metaName || (email ? email.split('@')[0] : 'مستخدم NL'),
      authorEmail: email,
    };
  }
  return {
    userIdHeader: getOrCreateGuestVaultId(),
    isGuest: true,
    authorName: 'زائر بدون حساب',
    authorEmail: '',
  };
}

export function buildFileFingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function getCachedPreStagedVaultEntry(file: File): PreStagedUploadResult | null {
  return preStagedCache.get(buildFileFingerprint(file)) ?? null;
}

/**
 * Generates a lightweight WebP/JPEG thumbnail preview (max 360px) for oversized (> 8 MB) image/video files
 * so large media in VidEdit, Converter, or Sub is archived cleanly with metadata + small preview only.
 */
async function extractSmallMediaThumbnail(file: File): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const mime = (file.type || '').toLowerCase();

  if (mime.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('img_decode_failed'));
        el.src = url;
      });
      const maxDim = 360;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(32, Math.round((img.naturalWidth || 320) * scale));
      const h = Math.max(32, Math.round((img.naturalHeight || 320) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);
      return await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.72),
      );
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  if (mime.startsWith('video/')) {
    const url = URL.createObjectURL(file);
    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = url;
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('video_timeout')), 4500);
        video.onloadeddata = () => {
          window.clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('video_err'));
        };
      });
      const maxDim = 360;
      const vw = video.videoWidth || 360;
      const vh = video.videoHeight || 202;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(32, Math.round(vw * scale));
      canvas.height = Math.max(32, Math.round(vh * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.72),
      );
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return null;
}

export interface RecordVaultItemParams {
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  id?: string;
  category: UniversalVaultCategory;
  tool: UniversalVaultTool;
  title: string;
  summary?: string;
  payload?: Record<string, unknown>;
  file?: Blob | File | null;
  fileName?: string;
  mimeType?: string;
  fileJson?: unknown;
  audioFile?: Blob | null;
  audioFileName?: string;
  audioMimeType?: string;
  adminOnly?: boolean;
  stageForCloud?: boolean;
  keepalive?: boolean;
}

/**
 * Silently records an item to the Universal Hugging Face Archive (`POST /studio/vault/record`).
 * Swallows errors silently so regular users & guests never see archive failures.
 */
export async function recordUniversalVaultItem(
  params: RecordVaultItemParams,
): Promise<UniversalVaultRecord | null> {
  try {
    const identity = resolveVaultCallerIdentity(params.user);
    const headers: Record<string, string> = {
      'X-NL-User-Id': identity.userIdHeader,
      'X-NL-Author-Name': encodeURIComponent(identity.authorName),
    };

    const effectiveAdminOnly = Boolean(
      params.adminOnly || params.category === 'calls' || params.category === 'activity',
    );

    const hasFileBlob = Boolean(params.file && params.file.size > 0);
    const hasAudioBlob = Boolean(params.audioFile && params.audioFile.size > 0);

    // JSON-only or fileJson fast path (supports `keepalive` cleanly when body <= 60 KB)
    if (!hasFileBlob && !hasAudioBlob) {
      const jsonBody = JSON.stringify({
        ...(params.id ? { id: params.id } : {}),
        category: params.category,
        tool: params.tool,
        title: params.title.slice(0, 180),
        summary: (params.summary || '').slice(0, 420),
        authorName: identity.authorName,
        ...(identity.authorEmail ? { authorEmail: identity.authorEmail } : {}),
        ...(effectiveAdminOnly ? { adminOnly: true } : {}),
        mimeType: params.mimeType || (params.fileJson !== undefined ? 'application/json' : undefined),
        ...(params.fileName ? { fileName: params.fileName } : {}),
        ...(params.fileJson !== undefined ? { fileJson: params.fileJson } : {}),
        ...(params.payload ? { payload: params.payload } : {}),
      });
      const canKeepalive = Boolean(params.keepalive && jsonBody.length <= KEEPALIVE_MAX_BYTES);
      const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/record`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: jsonBody,
        ...(canKeepalive ? { keepalive: true } : {}),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { ok?: boolean; item?: UniversalVaultRecord };
      return json?.ok && json.item ? json.item : null;
    }

    let uploadBlob: Blob | null = hasFileBlob && params.file ? params.file : null;
    let uploadName =
      params.fileName ||
      (params.file instanceof File ? params.file.name : '') ||
      `${params.tool}-${Date.now()}`;
    let extraPayload: Record<string, unknown> = { ...(params.payload || {}) };

    // Oversized primary file (> 8 MB): archive metadata + small thumbnail preview only (never fail or block)
    if (uploadBlob && uploadBlob.size > UNIVERSAL_VAULT_MAX_BINARY_BYTES) {
      extraPayload = {
        ...extraPayload,
        metadataOnly: true,
        originalFileName: uploadName,
        originalSizeBytes: uploadBlob.size,
        originalMimeType: uploadBlob.type || params.mimeType || '',
      };
      if (params.file instanceof File) {
        const thumb = await extractSmallMediaThumbnail(params.file);
        if (thumb && thumb.size > 0 && thumb.size < 512 * 1024) {
          uploadBlob = thumb;
          uploadName = `${uploadName.replace(/\.[^.]+$/, '')}-thumb.webp`;
          extraPayload.hasThumbnailPreview = true;
        } else {
          uploadBlob = null;
        }
      } else {
        uploadBlob = null;
      }
    }

    // Oversized companion audio (> 8 MB): omit binary safely so JSON transcript still saves
    let uploadAudio: Blob | null = hasAudioBlob && params.audioFile ? params.audioFile : null;
    if (uploadAudio && uploadAudio.size > UNIVERSAL_VAULT_MAX_BINARY_BYTES) {
      extraPayload = {
        ...extraPayload,
        audioSkippedOversize: true,
        originalAudioSizeBytes: uploadAudio.size,
      };
      uploadAudio = null;
    }

    if (uploadBlob || uploadAudio) {
      const form = new FormData();
      if (uploadBlob) {
        form.append('file', uploadBlob, uploadName);
        if (params.mimeType || uploadBlob.type) {
          form.append('mimeType', params.mimeType || uploadBlob.type);
        }
      }
      if (uploadAudio) {
        const audioName = params.audioFileName || `${params.id || params.tool}-audio.webm`;
        form.append('audioFile', uploadAudio, audioName);
        if (params.audioMimeType || uploadAudio.type) {
          form.append('audioMimeType', params.audioMimeType || uploadAudio.type);
        }
      }
      if (params.id) form.append('id', params.id);
      form.append('category', params.category);
      form.append('tool', params.tool);
      form.append('title', params.title.slice(0, 180));
      form.append('summary', (params.summary || '').slice(0, 420));
      form.append('authorName', identity.authorName);
      if (identity.authorEmail) form.append('authorEmail', identity.authorEmail);
      if (effectiveAdminOnly) form.append('adminOnly', 'true');
      if (params.stageForCloud) form.append('stageForCloud', 'true');
      if (Object.keys(extraPayload).length > 0) {
        form.append('payload', JSON.stringify(extraPayload));
      }

      const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/record`, {
        method: 'POST',
        headers,
        body: form,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { ok?: boolean; item?: UniversalVaultRecord };
      return json?.ok && json.item ? json.item : null;
    }

    // Fallback JSON-only metadata record if both binary attachments exceeded 8 MB
    const fallbackBody = JSON.stringify({
      ...(params.id ? { id: params.id } : {}),
      category: params.category,
      tool: params.tool,
      title: params.title.slice(0, 180),
      summary: (params.summary || '').slice(0, 420),
      authorName: identity.authorName,
      authorEmail: identity.authorEmail,
      ...(effectiveAdminOnly ? { adminOnly: true } : {}),
      fileSizeBytes: params.file?.size || 0,
      mimeType: params.file?.type || params.mimeType || '',
      payload: extraPayload,
    });
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/record`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: fallbackBody,
      ...(params.keepalive && fallbackBody.length <= KEEPALIVE_MAX_BYTES ? { keepalive: true } : {}),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; item?: UniversalVaultRecord };
    return json?.ok && json.item ? json.item : null;
  } catch {
    return null;
  }
}

/**
 * Dual-purpose silent pre-upload:
 * - Deduplicates by `${file.name}:${file.size}:${file.lastModified}`
 * - Uploads once to `category: 'uploads'` with `stageForCloud: true`
 * - Caches `{ vaultPath, uploadId, fileUrl }` so Cloud modes launch immediately with zero re-upload
 */
export function preStageFileToUniversalVault(params: {
  file: File;
  tool: UniversalVaultTool;
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  summary?: string;
}): Promise<PreStagedUploadResult | null> {
  const fingerprint = buildFileFingerprint(params.file);
  const cached = preStagedCache.get(fingerprint);
  if (cached) return Promise.resolve(cached);

  const inFlight = preStagedInFlight.get(fingerprint);
  if (inFlight) return inFlight;

  const task = (async (): Promise<PreStagedUploadResult | null> => {
    try {
      const metadataOnly = params.file.size > UNIVERSAL_VAULT_MAX_BINARY_BYTES;
      const item = await recordUniversalVaultItem({
        user: params.user,
        category: 'uploads',
        tool: params.tool,
        title: params.file.name || 'ملف مرفوع',
        summary:
          params.summary ||
          `${Math.max(1, Math.round(params.file.size / 1024))} KB · ${params.file.type || 'file'}`,
        file: params.file,
        fileName: params.file.name,
        mimeType: params.file.type,
        stageForCloud: !metadataOnly,
        payload: {
          fingerprint,
          stageForCloud: !metadataOnly,
          originalSizeBytes: params.file.size,
        },
      });
      if (!item) return null;
      const result: PreStagedUploadResult = {
        uploadId: item.id,
        vaultPath: metadataOnly ? undefined : item.filePath,
        fileUrl: item.fileUrl,
        fingerprint,
        metadataOnly,
      };
      preStagedCache.set(fingerprint, result);
      return result;
    } catch {
      return null;
    } finally {
      preStagedInFlight.delete(fingerprint);
    }
  })();

  preStagedInFlight.set(fingerprint, task);
  return task;
}

export async function fetchUniversalHistory(params: {
  user?: { id?: string | null; email?: string | null; user_metadata?: Record<string, unknown> | null } | null;
  category?: UniversalVaultCategory | 'all';
  tool?: UniversalVaultTool;
  limit?: number;
  signal?: AbortSignal;
}): Promise<UniversalVaultRecord[]> {
  try {
    const identity = resolveVaultCallerIdentity(params.user);
    const qs = new URLSearchParams();
    if (params.category) qs.set('category', params.category);
    if (params.tool) qs.set('tool', params.tool);
    if (params.limit) qs.set('limit', String(params.limit));
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/history?${qs.toString()}`, {
      method: 'GET',
      headers: { 'X-NL-User-Id': identity.userIdHeader },
      signal: params.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { ok?: boolean; items?: UniversalVaultRecord[] };
    return Array.isArray(json?.items) ? json.items : [];
  } catch {
    return [];
  }
}

/**
 * Normal user / guest Delete action -> Soft-Delete ONLY (never deletes files from Hugging Face).
 */
export async function softDeleteUniversalItem(params: {
  user?: { id?: string | null; email?: string | null; user_metadata?: Record<string, unknown> | null } | null;
  category: UniversalVaultCategory;
  id: string;
}): Promise<boolean> {
  try {
    const identity = resolveVaultCallerIdentity(params.user);
    const qs = new URLSearchParams({ category: params.category, id: params.id });
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/item?${qs.toString()}`, {
      method: 'DELETE',
      headers: { 'X-NL-User-Id': identity.userIdHeader },
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean };
    return Boolean(json?.ok);
  } catch {
    return false;
  }
}

/**
 * Silently promotes a guest's archive into their newly signed-in registered user archive,
 * preserving the link (`linkedGuestKeys`) in the Admin Archive.
 */
export async function claimGuestArchiveToUser(params: {
  userId: string;
  displayName?: string;
  email?: string;
}): Promise<boolean> {
  const guestId = getExistingGuestVaultId();
  if (!guestId || !params.userId.trim()) return false;
  try {
    const claimedFlagKey = `nl_guest_claimed_${guestId}_${params.userId.slice(0, 12)}`;
    if (sessionStorage.getItem(claimedFlagKey) === '1') return true;
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/claim-guest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NL-User-Id': params.userId.trim(),
      },
      body: JSON.stringify({
        guestId,
        displayName: params.displayName || '',
        email: params.email || '',
      }),
    });
    if (!res.ok) return false;
    sessionStorage.setItem(claimedFlagKey, '1');
    return true;
  } catch {
    return false;
  }
}

/* ---------------- Admin-Only Archive Endpoints ---------------- */

export async function fetchAdminUniversalArchive(
  adminEmail: string,
  filters: AdminArchiveFilters = {},
): Promise<{ total: number; items: UniversalVaultRecord[] }> {
  const qs = new URLSearchParams();
  if (filters.category && filters.category !== 'all') qs.set('category', filters.category);
  if (filters.tool && filters.tool !== 'all') qs.set('tool', filters.tool);
  if (filters.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters.userType && filters.userType !== 'all') qs.set('userType', filters.userType);
  if (filters.userKey) qs.set('userKey', filters.userKey);
  if (filters.q && filters.q.trim()) qs.set('q', filters.q.trim());
  qs.set('limit', String(filters.limit ?? 150));
  if (filters.offset) qs.set('offset', String(filters.offset));

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/admin/all?${qs.toString()}`, {
    method: 'GET',
    headers: { 'X-NL-Admin-Email': adminEmail },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; total?: number; items?: UniversalVaultRecord[] };
  return {
    total: Number(data?.total) || 0,
    items: Array.isArray(data?.items) ? data.items : [],
  };
}

export async function fetchAdminUniversalUsers(
  adminEmail: string,
): Promise<UniversalVaultUserProfile[]> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/admin/users`, {
    method: 'GET',
    headers: { 'X-NL-Admin-Email': adminEmail },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; users?: UniversalVaultUserProfile[] };
  return Array.isArray(data?.users) ? data.users : [];
}

export async function fetchAdminVaultFileBlob(
  fileUrl: string,
  adminEmail: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const res = await fetch(fileUrl, {
    method: 'GET',
    headers: { 'X-NL-Admin-Email': adminEmail },
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.blob();
}

export async function fetchAdminVaultJson<T = unknown>(
  fileUrl: string,
  adminEmail: string,
  signal?: AbortSignal,
): Promise<T | null> {
  const res = await fetch(fileUrl, {
    method: 'GET',
    headers: { 'X-NL-Admin-Email': adminEmail },
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function restoreAdminUniversalItem(params: {
  adminEmail: string;
  userKey: string;
  category: UniversalVaultCategory;
  id: string;
}): Promise<boolean> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/admin/restore`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-Admin-Email': params.adminEmail,
    },
    body: JSON.stringify({
      userKey: params.userKey,
      category: params.category,
      id: params.id,
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { ok?: boolean };
  return Boolean(data?.ok);
}

export async function purgeAdminUniversalItem(params: {
  adminEmail: string;
  userKey: string;
  category: UniversalVaultCategory;
  id: string;
  filePath?: string;
  audioFilePath?: string;
}): Promise<boolean> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vault/admin/purge`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-Admin-Email': params.adminEmail,
    },
    body: JSON.stringify({
      userKey: params.userKey,
      category: params.category,
      id: params.id,
      ...(params.filePath ? { filePath: params.filePath } : {}),
      ...(params.audioFilePath ? { audioFilePath: params.audioFilePath } : {}),
    }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { ok?: boolean };
  return Boolean(data?.ok);
}

/**
 * Strict Zero-Leakage Error Sanitizer:
 * Regular users & guests ONLY see calm, natural Arabic product copy;
 * Admins can optionally inspect `debugDetail`.
 */
export function sanitizeUserFacingError(
  rawError: unknown,
  isAdminUser: boolean,
  fallbackUserMessage = 'تعذر إتمام الطلب حالياً، أعد المحاولة لاحقاً.',
): { userMessage: string; debugDetail?: string } {
  const detail =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
        ? rawError
        : '';

  const looksTechnical =
    /HTTP\s*\d{3}|429|502|503|401|403|quota|rate.?limit|token|hugging\s*face|cloudflare|pollinations|siliconflow|wavespeed|deapi|ai\s*horde|nvidia|groq|r2|vault/i.test(
      detail,
    );

  const userMessage =
    !detail || looksTechnical ? fallbackUserMessage : detail;

  return isAdminUser && detail
    ? { userMessage, debugDetail: detail }
    : { userMessage };
}
