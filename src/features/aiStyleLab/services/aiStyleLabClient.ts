import { isAdmin } from '../../../config/admin';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type {
  StyleLabDiagnostic,
  StyleLabGarmentCategory,
  StyleLabModelId,
  StyleLabWindowId,
} from '../types/aiStyleLab.types';

function resolveSignedInAdminHeaders(
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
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
    if (adminTempHfKey && adminTempHfKey.trim()) {
      headers['X-NL-Admin-Temp-Key'] = adminTempHfKey.trim();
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
  forceRouteKey?: string;
  adminTestRouteKey?: string;
  adminTestSpaceId?: string;
  adminTempHfKey?: string | null;
  adminEmail?: string | null;
  adminToken?: string | null;
  signal?: AbortSignal;
}

export interface StartStyleLabJobResponse {
  ok: boolean;
  jobToken: string;
  status: string;
  imageUrl?: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  message?: string;
  adminDiagnostics?: StyleLabDiagnostic;
}

export interface PollStyleLabJobResponse {
  ok: boolean;
  status: 'polling' | 'completed' | 'failed';
  jobToken?: string;
  authMode?: string;
  switchedFromSlot?: string;
  imageUrl?: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  message?: string;
  adminDiagnostics?: StyleLabDiagnostic;
}

export async function startStyleLabJob(
  params: StartStyleLabJobParams,
): Promise<StartStyleLabJobResponse> {
  const adminHeaders = resolveSignedInAdminHeaders(
    params.adminEmail,
    params.adminToken,
    params.adminTempHfKey,
  );
  const isAdminRequest = Object.keys(adminHeaders).length > 0;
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
    if (isAdminRequest) {
      if (params.forceRouteKey) fd.append('forceRouteKey', params.forceRouteKey);
      if (params.adminTestRouteKey) fd.append('adminTestRouteKey', params.adminTestRouteKey);
      if (params.adminTestSpaceId) fd.append('adminTestSpaceId', params.adminTestSpaceId);
    }

    res = await fetch(`${WORKER_STUDIO_BASE}/studio/style-lab/start`, {
      method: 'POST',
      ...(isAdminRequest ? { headers: adminHeaders } : {}),
      body: fd,
      signal: params.signal,
    });
  } else {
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
        ...(isAdminRequest && params.forceRouteKey
          ? { forceRouteKey: params.forceRouteKey }
          : {}),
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
  const routeKey = typeof data?.routeKey === 'string' ? data.routeKey : null;
  const routeLabel = typeof data?.routeLabel === 'string' ? data.routeLabel : null;
  const spaceId =
    typeof data?.spaceId === 'string'
      ? data.spaceId
      : typeof resolvedDiag?.spaceId === 'string'
        ? resolvedDiag.spaceId
        : null;
  const directMediaUrl =
    (typeof data?.mediaUrl === 'string' && data.mediaUrl) ||
    (typeof data?.imageUrl === 'string' && data.imageUrl) ||
    (Array.isArray(data?.mediaUrls) && typeof data.mediaUrls[0] === 'string' ? data.mediaUrls[0] : undefined);

  if (!res.ok || !data?.ok || (!data?.jobToken && !directMediaUrl)) {
    const err = new Error(
      data?.message || 'مختبر الهوية والأزياء مشغول حالياً، يرجى المحاولة مرة أخرى أو اختيار محرك بديل.',
    ) as Error & {
      adminDiagnostics?: StyleLabDiagnostic;
      routeKey?: string | null;
      routeLabel?: string | null;
      spaceId?: string | null;
    };
    if (resolvedDiag) err.adminDiagnostics = resolvedDiag;
    if (routeKey) err.routeKey = routeKey;
    if (routeLabel) err.routeLabel = routeLabel;
    if (spaceId) err.spaceId = spaceId;
    throw err;
  }

  return {
    ok: true,
    jobToken: String(data.jobToken || 'style_fallback_direct'),
    status: String(data.status || (directMediaUrl ? 'completed' : 'pending')),
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : directMediaUrl,
    mediaUrl: directMediaUrl,
    mediaUrls: Array.isArray(data.mediaUrls) ? data.mediaUrls.filter((u: unknown): u is string => typeof u === 'string') : undefined,
    routeKey,
    routeLabel,
    spaceId,
    message: data.message,
    adminDiagnostics: resolvedDiag,
  };
}

export async function pollStyleLabJob(
  jobToken: string,
  signal?: AbortSignal,
  adminEmail?: string | null,
  adminToken?: string | null,
  adminTempHfKey?: string | null,
): Promise<PollStyleLabJobResponse> {
  const adminHeaders = resolveSignedInAdminHeaders(adminEmail, adminToken, adminTempHfKey);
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
  const resolvedMediaUrl = data.mediaUrl || data.imageUrl || data.fileUrl || undefined;

  return {
    ok: Boolean(data.ok),
    status: normalizedStatus,
    jobToken: typeof data.jobToken === 'string' && data.jobToken.trim() ? data.jobToken.trim() : undefined,
    authMode: typeof data.authMode === 'string' ? data.authMode : undefined,
    switchedFromSlot: typeof data.switchedFromSlot === 'string' ? data.switchedFromSlot : undefined,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : resolvedMediaUrl,
    mediaUrl: resolvedMediaUrl,
    mediaUrls: Array.isArray(data.mediaUrls) ? data.mediaUrls.filter((u: unknown): u is string => typeof u === 'string') : undefined,
    routeKey: typeof data.routeKey === 'string' ? data.routeKey : null,
    routeLabel: typeof data.routeLabel === 'string' ? data.routeLabel : null,
    spaceId:
      typeof data.spaceId === 'string'
        ? data.spaceId
        : typeof resolvedDiag?.spaceId === 'string'
          ? resolvedDiag.spaceId
          : null,
    message: data.message,
    adminDiagnostics: resolvedDiag,
  };
}
