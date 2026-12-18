import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { getOrCreateGuestVaultId } from '../../universalVault/universalVaultClient';
import type {
  AiVideoAspectRatio,
  AiVideoExploreSortMode,
  VaultVideoRecord,
} from '../types/aiVideo.types';

const LOCAL_VIDEO_RATINGS_STORAGE_KEY = 'nl_studio_video_explore_ratings_v1';

export function buildStudioVideoFileUrl(repoPath: string): string {
  const clean = String(repoPath || '').trim();
  if (!clean) return '';
  return `${WORKER_STUDIO_BASE}/studio/videos/file?path=${encodeURIComponent(clean)}`;
}

export function loadLocalVideoExploreRatings(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LOCAL_VIDEO_RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1 && n <= 5) {
        out[key] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLocalVideoExploreRating(videoId: string, rating: number): void {
  const cleanId = String(videoId || '').trim();
  if (!cleanId) return;
  try {
    const map = loadLocalVideoExploreRatings();
    if (!Number.isFinite(rating) || rating <= 0) {
      delete map[cleanId];
    } else {
      map[cleanId] = Math.max(1, Math.min(5, Math.round(rating)));
    }
    localStorage.setItem(LOCAL_VIDEO_RATINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export interface PublishVideoToExploreParams {
  videoUrl: string;
  userId?: string;
  isGuest?: boolean;
  authorName?: string;
  prompt: string;
  negativePrompt?: string;
  modelId: string;
  modelTitleAr: string;
  mode: string;
  aspectRatio: AiVideoAspectRatio;
  durationSec: number;
  syncAudio?: boolean;
  isPublic?: boolean;
}

function resolveUserId(userId?: string): string {
  return userId?.trim() || getOrCreateGuestVaultId();
}

export async function publishVideoToExploreVault(
  params: PublishVideoToExploreParams,
): Promise<VaultVideoRecord> {
  const resolvedUserId = resolveUserId(params.userId);
  const authorName =
    params.authorName?.trim() || (params.isGuest ? 'زائر (بدون حساب)' : 'مبدع NL');
  const isPublic = params.isPublic !== false;
  const cleanUrl = String(params.videoUrl || '').trim();

  if (!cleanUrl) {
    throw new Error('رابط الفيديو غير متاح للنشر.');
  }

  let res: Response | null = null;

  if (cleanUrl.startsWith('blob:')) {
    const blobRes = await fetch(cleanUrl);
    if (!blobRes.ok) {
      throw new Error('تعذر قراءة ملف الفيديو المحلي للنشر.');
    }
    const blob = await blobRes.blob();
    const ext = blob.type.toLowerCase().includes('webm') ? 'webm' : 'mp4';
    const form = new FormData();
    form.append('file', blob, `generated.${ext}`);
    form.append('prompt', params.prompt || '');
    if (params.negativePrompt) form.append('negativePrompt', params.negativePrompt);
    form.append('modelId', params.modelId || 'ltx_2_5');
    form.append('modelTitleAr', params.modelTitleAr || params.modelId || 'AI Video');
    form.append('mode', params.mode || 't2v');
    form.append('aspectRatio', params.aspectRatio || '16:9');
    form.append('durationSec', String(params.durationSec || 5));
    form.append('syncAudio', params.syncAudio ? 'true' : 'false');
    form.append('authorName', authorName);
    form.append('isPublic', isPublic ? 'true' : 'false');
    form.append('isGuest', params.isGuest ? 'true' : 'false');

    res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/save`, {
      method: 'POST',
      headers: {
        'X-NL-User-Id': resolvedUserId,
      },
      body: form,
    });
  } else {
    res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-NL-User-Id': resolvedUserId,
      },
      body: JSON.stringify({
        sourceUrl: cleanUrl,
        prompt: params.prompt || '',
        negativePrompt: params.negativePrompt || '',
        modelId: params.modelId || 'ltx_2_5',
        modelTitleAr: params.modelTitleAr || params.modelId || 'AI Video',
        mode: params.mode || 't2v',
        aspectRatio: params.aspectRatio || '16:9',
        durationSec: params.durationSec || 5,
        syncAudio: Boolean(params.syncAudio),
        authorName,
        isPublic,
        isGuest: Boolean(params.isGuest),
      }),
    });
  }

  let data: { ok?: boolean; item?: VaultVideoRecord; error?: string } = {};
  try {
    data = (await res.json()) as { ok?: boolean; item?: VaultVideoRecord; error?: string };
  } catch {
    // Non-JSON response fallback
  }

  if (!res.ok || !data.ok || !data.item) {
    throw new Error(data.error || 'تعذر نشر الفيديو في المعرض العام حالياً.');
  }

  return data.item;
}

export async function fetchMyVaultVideos(userId?: string): Promise<VaultVideoRecord[]> {
  const effectiveUserId = resolveUserId(userId);
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/mine`, {
    method: 'GET',
    headers: {
      'X-NL-User-Id': effectiveUserId,
    },
  });
  if (!res.ok) {
    throw new Error('تعذر تحميل فيديوهاتك المحفوظة حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultVideoRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchExploreVideos(
  sort: AiVideoExploreSortMode = 'top',
): Promise<VaultVideoRecord[]> {
  const safeSort: AiVideoExploreSortMode = sort === 'recent' ? 'recent' : 'top';
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/videos/explore?sort=${encodeURIComponent(safeSort)}`,
    { method: 'GET' },
  );
  if (!res.ok) {
    throw new Error('تعذر تحميل المعرض العام للفيديوهات حالياً.');
  }
  const data = (await res.json()) as { ok?: boolean; items?: VaultVideoRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}

export interface RateExploreVideoParams {
  videoId: string;
  rating: number;
  userId?: string;
}

export interface RateExploreVideoResult {
  starsCount: number;
  avgRating: number;
  userRating: number;
}

export async function rateExploreVideo({
  videoId,
  rating,
  userId,
}: RateExploreVideoParams): Promise<RateExploreVideoResult> {
  const clampedRating = Math.max(1, Math.min(5, Math.round(rating)));
  const effectiveUserId = resolveUserId(userId);

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/star`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-User-Id': effectiveUserId,
    },
    body: JSON.stringify({ videoId, rating: clampedRating }),
  });

  if (!res.ok) {
    throw new Error('تعذر حفظ التقييم حالياً.');
  }

  const data = (await res.json()) as {
    ok?: boolean;
    starsCount?: number;
    avgRating?: number;
    userRating?: number;
  };

  if (!data.ok) {
    throw new Error('تعذر حفظ التقييم حالياً.');
  }

  const finalRating =
    typeof data.userRating === 'number' && data.userRating >= 1 && data.userRating <= 5
      ? Math.round(data.userRating)
      : clampedRating;

  saveLocalVideoExploreRating(videoId, finalRating);

  return {
    starsCount: Number(data.starsCount) || 0,
    avgRating: Number(data.avgRating) || 0,
    userRating: finalRating,
  };
}

export interface UpdateVaultVideoItemParams {
  id: string;
  userId?: string;
  adminEmail?: string;
  isPublic?: boolean;
  prompt?: string;
  featured?: boolean;
}

export async function updateVaultVideoItem(
  params: UpdateVaultVideoItemParams,
): Promise<VaultVideoRecord> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.userId?.trim()) {
    headers['X-NL-User-Id'] = params.userId.trim();
  }
  if (params.adminEmail?.trim()) {
    headers['X-NL-Admin-Email'] = params.adminEmail.trim();
  }

  const body: Record<string, unknown> = { id: params.id };
  if (typeof params.isPublic === 'boolean') body.isPublic = params.isPublic;
  if (typeof params.prompt === 'string') body.prompt = params.prompt;
  if (typeof params.featured === 'boolean') body.featured = params.featured;

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/item`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error('تعذر تحديث بيانات الفيديو.');
  }

  const data = (await res.json()) as { ok?: boolean; item?: VaultVideoRecord };
  if (!data.ok || !data.item) {
    throw new Error('تعذر تحديث بيانات الفيديو.');
  }
  return data.item;
}

export interface DeleteVaultVideoItemParams {
  id: string;
  userId?: string;
  adminEmail?: string;
}

export async function deleteVaultVideoItem(
  params: DeleteVaultVideoItemParams,
): Promise<boolean> {
  const headers: Record<string, string> = {};
  if (params.userId?.trim()) {
    headers['X-NL-User-Id'] = params.userId.trim();
  }
  if (params.adminEmail?.trim()) {
    headers['X-NL-Admin-Email'] = params.adminEmail.trim();
  }

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/videos/item?id=${encodeURIComponent(params.id)}`,
    {
      method: 'DELETE',
      headers,
    },
  );

  if (!res.ok) {
    throw new Error('تعذر حذف الفيديو.');
  }

  const data = (await res.json()) as { ok?: boolean };
  return Boolean(data.ok);
}

export async function fetchAdminAllVideos(adminEmail: string): Promise<VaultVideoRecord[]> {
  const cleanEmail = adminEmail.trim();
  if (!cleanEmail) {
    throw new Error('صلاحية الإدارة مطلوبة لعرض جميع الفيديوهات.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/videos/admin/all`, {
    method: 'GET',
    headers: {
      'X-NL-Admin-Email': cleanEmail,
    },
  });

  if (!res.ok) {
    throw new Error('تعذر تحميل لوحة إشراف الفيديوهات.');
  }

  const data = (await res.json()) as { ok?: boolean; items?: VaultVideoRecord[] };
  return Array.isArray(data.items) ? data.items : [];
}
