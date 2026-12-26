/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-only Route Discovery & Live Probe client (`GET /studio/admin/routes` +
 * `POST /studio/admin/probe-route`). Strictly guarded by `isAdmin(adminEmail)`.
 */

import { isAdmin } from '../../config/admin';
import { isSupabaseConfigured, supabase } from '../../config/supabase';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type {
  AdminModelRouteDescriptor,
  AdminRouteProbeResult,
  StudioConfigId,
} from './studioAdminTypes';

export const SAFE_ADMIN_SPACE_ID_RE =
  /^[A-Za-z0-9._-]{1,80}\/[A-Za-z0-9._-]{1,120}$/;

async function buildAdminHeaders(adminEmail: string): Promise<Record<string, string>> {
  const cleanEmail = adminEmail.trim();
  const headers: Record<string, string> = {
    'X-NL-Admin-Email': cleanEmail,
  };

  if (isSupabaseConfigured) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
      if (session?.user?.email) {
        headers['X-NL-Admin-Email'] = session.user.email.trim();
      }
    } catch {
      // fall back to runtime token if session lookup fails
    }
  }

  let token = '';
  if (typeof window !== 'undefined') {
    try {
      token = (window.localStorage.getItem('nl_admin_token') || '').trim();
    } catch {
      // ignore storage access errors
    }
  }
  if (token) {
    headers['X-NL-Admin-Token'] = token;
  }

  return headers;
}

export async function fetchAdminStudioRoutes(
  studioId: StudioConfigId,
  adminEmail: string,
  signal?: AbortSignal,
): Promise<Record<string, AdminModelRouteDescriptor[]>> {
  if (!isAdmin(adminEmail)) {
    return {};
  }

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/admin/routes?studio=${encodeURIComponent(studioId)}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(await buildAdminHeaders(adminEmail)),
      },
      signal,
    },
  );

  if (!res.ok) {
    return {};
  }

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    routesByModel?: Record<string, AdminModelRouteDescriptor[]>;
    routes?: Record<string, AdminModelRouteDescriptor[]>;
  } | null;

  const rawMap = data?.routesByModel ?? data?.routes;
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return {};
  }

  const normalized: Record<string, AdminModelRouteDescriptor[]> = {};
  for (const [modelId, list] of Object.entries(rawMap)) {
    if (!Array.isArray(list)) continue;
    normalized[modelId] = list
      .filter(
        (item): item is AdminModelRouteDescriptor =>
          Boolean(item && typeof item.key === 'string' && typeof item.spaceId === 'string'),
      )
      .map((item) => ({
        key: item.key,
        spaceId: item.spaceId,
        tier:
          item.tier === 'backup' || item.tier === 'legacy'
            ? item.tier
            : 'primary',
        ...(item.label ? { label: item.label } : {}),
      }));
  }

  return normalized;
}

export async function probeAdminSpaceRoute(
  params: {
    spaceId?: string;
    studioId?: StudioConfigId;
    modelId?: string;
    routeKey?: string;
  },
  adminEmail: string,
  signal?: AbortSignal,
): Promise<AdminRouteProbeResult> {
  if (!isAdmin(adminEmail)) {
    throw new Error('صلاحية فحص المسارات محصورة بحساب المسؤول فقط.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/probe-route`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(await buildAdminHeaders(adminEmail)),
    },
    body: JSON.stringify(params),
    signal,
  });

  const data = (await res.json().catch(() => null)) as Partial<AdminRouteProbeResult> | null;

  if (!data || typeof data !== 'object') {
    return {
      ok: false,
      spaceId: params.spaceId || '',
      status: res.status === 404 ? 'not_found' : 'error',
      httpStatus: res.status,
      detail: 'تعذر قراءة استجابة فحص المسار من الخادم.',
    };
  }

  const status: AdminRouteProbeResult['status'] =
    data.status === 'running' ||
    data.status === 'sleeping' ||
    data.status === 'not_found' ||
    data.status === 'error'
      ? data.status
      : res.ok && data.ok
        ? 'running'
        : 'error';

  return {
    ok: Boolean(data.ok),
    spaceId: typeof data.spaceId === 'string' ? data.spaceId : params.spaceId || '',
    spaceBaseUrl: typeof data.spaceBaseUrl === 'string' ? data.spaceBaseUrl : undefined,
    status,
    httpStatus: typeof data.httpStatus === 'number' ? data.httpStatus : res.status,
    apiPrefix: typeof data.apiPrefix === 'string' ? data.apiPrefix : undefined,
    apiNames: Array.isArray(data.apiNames)
      ? data.apiNames.filter((x): x is string => typeof x === 'string')
      : undefined,
    latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
    detail: typeof data.detail === 'string' ? data.detail : undefined,
  };
}

export interface Batch2HealthKeys {
  SPEECHIFY_API_KEY: boolean;
  UNSPLASH_ACCESS_KEY: boolean;
  PEXELS_API_KEY: boolean;
  PIXABAY_API_KEY: boolean;
  FANART_API_KEY: boolean;
  GITHUB_TOKEN: boolean;
  WORKERS_AI: boolean;
  MVSEP_API_KEY: boolean;
  AUPHONIC_API_KEY: boolean;
  CLEANVOICE_API_KEY: boolean;
}

export interface Batch2HealthResult {
  ok: boolean;
  checkedAt?: string;
  keys: Batch2HealthKeys | null;
  error?: string;
}

export async function fetchAdminBatch2Health(
  adminEmail: string,
  signal?: AbortSignal,
): Promise<Batch2HealthResult> {
  if (!isAdmin(adminEmail)) {
    return { ok: false, keys: null, error: 'admin_forbidden' };
  }

  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/batch2-health`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(await buildAdminHeaders(adminEmail)),
      },
      signal,
    });
    if (!res.ok) {
      return { ok: false, keys: null, error: `HTTP ${res.status}` };
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      checkedAt?: string;
      keys?: Partial<Batch2HealthKeys>;
    } | null;
    if (!data?.ok || !data.keys) {
      return { ok: false, keys: null, error: 'invalid_response' };
    }
    return {
      ok: true,
      checkedAt: typeof data.checkedAt === 'string' ? data.checkedAt : undefined,
      keys: {
        SPEECHIFY_API_KEY: Boolean(data.keys.SPEECHIFY_API_KEY),
        UNSPLASH_ACCESS_KEY: Boolean(data.keys.UNSPLASH_ACCESS_KEY),
        PEXELS_API_KEY: Boolean(data.keys.PEXELS_API_KEY),
        PIXABAY_API_KEY: Boolean(data.keys.PIXABAY_API_KEY),
        FANART_API_KEY: Boolean(data.keys.FANART_API_KEY),
        GITHUB_TOKEN: Boolean(data.keys.GITHUB_TOKEN),
        WORKERS_AI: Boolean(data.keys.WORKERS_AI),
        MVSEP_API_KEY: Boolean(data.keys.MVSEP_API_KEY),
        AUPHONIC_API_KEY: Boolean(data.keys.AUPHONIC_API_KEY),
        CLEANVOICE_API_KEY: Boolean(data.keys.CLEANVOICE_API_KEY),
      },
    };
  } catch {
    return { ok: false, keys: null, error: 'network_error' };
  }
}

