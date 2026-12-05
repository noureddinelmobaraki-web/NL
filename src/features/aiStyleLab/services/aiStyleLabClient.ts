import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type {
  StyleLabDiagnostic,
  StyleLabGarmentCategory,
  StyleLabModelId,
  StyleLabWindowId,
} from '../types/aiStyleLab.types';

function resolveSignedInAdminHeaders(
  adminEmail?: string | null,
  adminToken?: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {};
  let candidateEmail = adminEmail ? adminEmail.trim() : '';

  if (!candidateEmail && typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || (!key.includes('auth-token') && key !== 'nl_admin_email')) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        if (isAdmin(raw.trim())) {
          candidateEmail = raw.trim();
          break;
        }
        if (raw.startsWith('{')) {
          const parsed = JSON.parse(raw);
          const sessionEmail =
            parsed?.user?.email ||
            parsed?.currentSession?.user?.email ||
            parsed?.session?.user?.email ||
            '';
          if (isAdmin(sessionEmail)) {
            candidateEmail = String(sessionEmail).trim();
            break;
          }
        }
      }
    } catch {
      // ignore storage access errors
    }
  }

  if (isAdmin(candidateEmail)) {
    headers['X-NL-Admin-Email'] = candidateEmail;
    let token = adminToken ? adminToken.trim() : '';
    if (!token) {
      const envToken = (
        import.meta as unknown as { env?: Record<string, string | undefined> }
      ).env?.VITE_ADMIN_AUDIO_TOKEN;
      if (envToken && envToken.trim()) {
        token = envToken.trim();
      } else if (typeof window !== 'undefined') {
        try {
          token = (window.localStorage.getItem('nl_admin_token') || '').trim();
        } catch {
          // ignore
        }
      }
    }
    if (token) {
      headers['X-NL-Admin-Token'] = token;
    }
  }

  return headers;
}

function normalizeStyleLabDiagnostics(raw: unknown): StyleLabDiagnostic | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const detailStr =
    typeof d.detail === 'string' && d.detail.trim()
      ? d.detail.trim()
      : typeof d.errorDetail === 'string' && d.errorDetail.trim()
        ? d.errorDetail.trim()
        : undefined;
  return {
    ...(d as StyleLabDiagnostic),
    ...(detailStr ? { detail: detailStr, errorDetail: detailStr } : {}),
  };
}

export interface StartStyleLabJobParams {
  modelId: StyleLabModelId;
  window: StyleLabWindowId;
  prompt?: string;
  negativePrompt?: string;
  garmentCategory?: StyleLabGarmentCategory;
  smileRatio?: number;
  eyeOpenRatio?: number;
  ageShift?: number;
  hairStylePrompt?: string;
  makeupPrompt?: string;
  steps?: number;
  guidance?: number;
  seed?: number | null;
  primaryImageFile?: File | null;
  secondaryImageFile?: File | null;
  drivingVideoFile?: File | null;
  pinnedRouteKey?: string;
  adminTestRouteKey?: string;
  adminTestSpaceId?: string;
  adminEmail?: string | null;
  adminToken?: string | null;
  signal?: AbortSignal;
}

export interface StartStyleLabJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  message?: string;
  adminDiagnostics?: StyleLabDiagnostic;
}

export interface PollStyleLabJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  mediaUrl?: string;
  message?: string;
  adminDiagnostics?: StyleLabDiagnostic;
}

export async function startStyleLabJob(
  params: StartStyleLabJobParams,
): Promise<StartStyleLabJobResponse> {
  const adminHeaders = resolveSignedInAdminHeaders(params.adminEmail, params.adminToken);
  const hasBinaryFiles = Boolean(
    params.primaryImageFile || params.secondaryImageFile || params.drivingVideoFile,
  );

  const combinedPrompt = [
    params.prompt?.trim(),
    params.hairStylePrompt?.trim(),
    params.makeupPrompt?.trim(),
  ]
    .filter(Boolean)
    .join(', ');

  let res: Response;
  if (hasBinaryFiles) {
    const fd = new FormData();
    fd.append('modelId', params.modelId);
    fd.append('window', params.window);
    if (combinedPrompt) fd.append('prompt', combinedPrompt);
    if (params.hairStylePrompt?.trim()) fd.append('hairStylePrompt', params.hairStylePrompt.trim());
    if (params.makeupPrompt?.trim()) fd.append('makeupPrompt', params.makeupPrompt.trim());
    if (params.negativePrompt?.trim()) fd.append('negativePrompt', params.negativePrompt.trim());
    if (params.garmentCategory) fd.append('garmentCategory', params.garmentCategory);
    if (params.smileRatio !== undefined) fd.append('smileRatio', String(params.smileRatio));
    if (params.eyeOpenRatio !== undefined) fd.append('eyeOpenRatio', String(params.eyeOpenRatio));
    if (params.ageShift !== undefined) fd.append('ageShift', String(params.ageShift));
    if (params.steps !== undefined) fd.append('steps', String(params.steps));
    if (params.guidance !== undefined) fd.append('guidance', String(params.guidance));
    if (params.seed !== undefined && params.seed !== null) fd.append('seed', String(params.seed));

    if (params.primaryImageFile) {
      fd.append('primaryImage', params.primaryImageFile, params.primaryImageFile.name || 'primary.png');
    }
    if (params.secondaryImageFile) {
      fd.append('secondaryImage', params.secondaryImageFile, params.secondaryImageFile.name || 'secondary.png');
    }
    if (params.drivingVideoFile) {
      fd.append('drivingVideo', params.drivingVideoFile, params.drivingVideoFile.name || 'driving.mp4');
    }
    if (params.pinnedRouteKey) {
      fd.append('pinnedRouteKey', params.pinnedRouteKey);
    }
    if (Object.keys(adminHeaders).length > 0) {
      if (params.adminTestRouteKey) fd.append('adminTestRouteKey', params.adminTestRouteKey);
      if (params.adminTestSpaceId) fd.append('adminTestSpaceId', params.adminTestSpaceId);
    }

    res = await fetch(`${WORKER_STUDIO_BASE}/studio/style-lab/start`, {
      method: 'POST',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      body: fd,
      signal: params.signal,
    });
  } else {
    const isAdminRequest = Object.keys(adminHeaders).length > 0;
    res = await fetch(`${WORKER_STUDIO_BASE}/studio/style-lab/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...adminHeaders,
      },
      body: JSON.stringify({
        modelId: params.modelId,
        window: params.window,
        prompt: combinedPrompt,
        negativePrompt: params.negativePrompt || '',
        garmentCategory: params.garmentCategory || 'upper_body',
        smileRatio: params.smileRatio ?? 0,
        eyeOpenRatio: params.eyeOpenRatio ?? 0,
        ageShift: params.ageShift ?? 0,
        steps: params.steps ?? 20,
        guidance: params.guidance ?? 3.5,
        seed: params.seed ?? null,
        ...(params.pinnedRouteKey ? { pinnedRouteKey: params.pinnedRouteKey } : {}),
        ...(isAdminRequest && params.adminTestRouteKey
          ? { adminTestRouteKey: params.adminTestRouteKey }
          : {}),
        ...(isAdminRequest && params.adminTestSpaceId
          ? { adminTestSpaceId: params.adminTestSpaceId }
          : {}),
      }),
      signal: params.signal,
    });
  }

  const data = await res.json().catch(() => null);
  const resolvedDiag = normalizeStyleLabDiagnostics(data?.adminDiagnostics || data?.diagnostics);

  if (!res.ok || !data?.ok || !data?.jobToken) {
    const err = new Error(
      data?.message || 'مختبر الهوية والأزياء مشغول حالياً، يرجى المحاولة مرة أخرى أو اختيار محرك بديل.',
    ) as Error & { adminDiagnostics?: StyleLabDiagnostic };
    if (resolvedDiag) err.adminDiagnostics = resolvedDiag;
    throw err;
  }

  return {
    ok: true,
    jobToken: String(data.jobToken),
    status: String(data.status || 'pending'),
    message: data.message,
    adminDiagnostics: resolvedDiag,
  };
}

export async function pollStyleLabJob(
  jobToken: string,
  signal?: AbortSignal,
  adminEmail?: string | null,
  adminToken?: string | null,
): Promise<PollStyleLabJobResponse> {
  const adminHeaders = resolveSignedInAdminHeaders(adminEmail, adminToken);
  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/style-lab/poll?jobToken=${encodeURIComponent(jobToken)}`,
    {
      method: 'GET',
      ...(Object.keys(adminHeaders).length > 0 ? { headers: adminHeaders } : {}),
      signal,
    },
  );
  const data = await res.json().catch(() => null);
  if (!data) {
    throw new Error('تعذر قراءة حالة المعالجة من المختبر.');
  }
  const rawStatus = String(data.status || '').toLowerCase();
  const normalizedStatus: PollStyleLabJobResponse['status'] =
    rawStatus === 'complete' || rawStatus === 'completed'
      ? 'completed'
      : rawStatus === 'failed'
        ? 'failed'
        : 'polling';
  const resolvedDiag = normalizeStyleLabDiagnostics(data.adminDiagnostics || data.diagnostics);

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    mediaUrl: data.mediaUrl || data.imageUrl || data.fileUrl || undefined,
    message: data.message,
    adminDiagnostics: resolvedDiag,
  };
}
