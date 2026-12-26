/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Supabase + Worker KV mirror service for Studio Admin model ordering,
 * UI-only naming overrides, and Trash Bin visibility across all 5 NL Studios.
 *
 * - Primary store: `public.nl_studio_model_configs` in Supabase (zero cache lag).
 * - Best-effort secondary mirror: `GET/PUT /studio/models/config?studio=<id>` (`no-store`).
 * - Instant synchronous hydration cache: localStorage `nl_studio_model_cfg_<studioId>`.
 */

import { ADMIN_EMAIL, isAdmin } from '../../config/admin';
import { isSupabaseConfigured, supabase } from '../../config/supabase';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import {
  VALID_STUDIO_IDS,
  type BaseStudioModelLike,
  type ResolvedStudioWindowModel,
  type ResolvedWindowModelsResult,
  type StudioAdminModelConfig,
  type StudioConfigId,
  type StudioModelOverride,
} from './studioAdminTypes';

export function isValidStudioConfigId(value: unknown): value is StudioConfigId {
  return (
    typeof value === 'string' &&
    VALID_STUDIO_IDS.includes(value as StudioConfigId)
  );
}

export function getStudioModelConfigStorageKey(studioId: StudioConfigId): string {
  return `nl_studio_model_cfg_${studioId}`;
}

const STUDIO_MODEL_CONFIG_COLUMNS =
  'studio_id, primary_order, extended_order, window_orders, hidden_model_ids, overrides, allow_public_edit, updated_by, updated_at';
const STUDIO_MODEL_CONFIG_TTL_MS = 10 * 60 * 1000;
const studioConfigFetchedAt = new Map<StudioConfigId, number>();
const inFlightStudioConfigs = new Map<StudioConfigId, Promise<StudioAdminModelConfig>>();

function getStudioModelConfigTsKey(studioId: StudioConfigId): string {
  return `nl_studio_model_cfg_ts_${studioId}`;
}

function isStudioConfigCacheFresh(studioId: StudioConfigId): boolean {
  const memTs = studioConfigFetchedAt.get(studioId);
  if (memTs && Date.now() - memTs < STUDIO_MODEL_CONFIG_TTL_MS) {
    return true;
  }
  try {
    if (typeof localStorage === 'undefined') return false;
    if (!localStorage.getItem(getStudioModelConfigStorageKey(studioId))) return false;
    const rawTs = Number(localStorage.getItem(getStudioModelConfigTsKey(studioId)) || 0);
    if (Number.isFinite(rawTs) && rawTs > 0 && Date.now() - rawTs < STUDIO_MODEL_CONFIG_TTL_MS) {
      studioConfigFetchedAt.set(studioId, rawTs);
      return true;
    }
  } catch {
    /* ignore storage errors */
  }
  return false;
}

function markStudioConfigFetched(studioId: StudioConfigId): void {
  const now = Date.now();
  studioConfigFetchedAt.set(studioId, now);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getStudioModelConfigTsKey(studioId), String(now));
    }
  } catch {
    /* ignore storage errors */
  }
}

export function createDefaultStudioModelConfig(
  studioId: StudioConfigId,
): StudioAdminModelConfig {
  return {
    studioId,
    primaryOrder: [],
    extendedOrder: [],
    windowOrders: {},
    hiddenModelIds: [],
    overrides: {},
    allowPublicEdit: false,
    updatedAt: undefined,
  };
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizeDisplayText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export const OPAQUE_PINNED_ROUTE_KEY_RE = /^r[1-9]\d?$/;

function sanitizeOverrides(raw: unknown): Record<string, StudioModelOverride> {
  const out: Record<string, StudioModelOverride> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    const val = source[key];
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const rec = val as Record<string, unknown>;
    const customName = sanitizeDisplayText(rec.customName, 80);
    const customDescAr = sanitizeDisplayText(rec.customDescAr, 220);
    const rawRouteKey =
      typeof rec.pinnedRouteKey === 'string' ? rec.pinnedRouteKey.trim() : '';
    const pinnedRouteKey = OPAQUE_PINNED_ROUTE_KEY_RE.test(rawRouteKey)
      ? rawRouteKey
      : '';
    const pinnedAt = pinnedRouteKey
      ? sanitizeDisplayText(rec.pinnedAt, 40)
      : '';

    if (customName || customDescAr || pinnedRouteKey) {
      out[cleanKey] = {
        ...(customName ? { customName } : {}),
        ...(customDescAr ? { customDescAr } : {}),
        ...(pinnedRouteKey ? { pinnedRouteKey } : {}),
        ...(pinnedAt ? { pinnedAt } : {}),
      };
    }
  }
  return out;
}

function sanitizeWindowOrders(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    const cleanKey = key.trim();
    if (!cleanKey) continue;
    const ids = sanitizeStringArray(source[key]);
    if (ids.length > 0) {
      out[cleanKey] = ids;
    }
  }
  return out;
}

export function sanitizeStudioModelConfig(
  studioId: StudioConfigId,
  raw: unknown,
): StudioAdminModelConfig {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const primaryOrder = sanitizeStringArray(
    input.primaryOrder ?? input.primary_order,
  );
  const extendedOrder = sanitizeStringArray(
    input.extendedOrder ?? input.extended_order,
  );
  const windowOrders = sanitizeWindowOrders(
    input.windowOrders ?? input.window_orders,
  );
  const hiddenModelIds = sanitizeStringArray(
    input.hiddenModelIds ?? input.hidden_model_ids,
  );
  const overrides = sanitizeOverrides(input.overrides);
  const allowPublicEdit = Boolean(
    input.allowPublicEdit ?? input.allow_public_edit ?? input.allowPublicMultiModel,
  );

  const rawUpdatedAt = input.updatedAt ?? input.updated_at;
  let updatedAt: string | undefined;
  if (typeof rawUpdatedAt === 'string' && rawUpdatedAt.trim()) {
    updatedAt = rawUpdatedAt.trim();
  } else if (typeof rawUpdatedAt === 'number' && Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0) {
    updatedAt = new Date(rawUpdatedAt).toISOString();
  }

  return {
    studioId,
    primaryOrder,
    extendedOrder,
    windowOrders,
    hiddenModelIds,
    overrides,
    allowPublicEdit,
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export function loadCachedStudioModelConfig(
  studioId: StudioConfigId,
): StudioAdminModelConfig {
  try {
    if (typeof localStorage === 'undefined') {
      return createDefaultStudioModelConfig(studioId);
    }
    const raw = localStorage.getItem(getStudioModelConfigStorageKey(studioId));
    if (!raw) return createDefaultStudioModelConfig(studioId);
    return sanitizeStudioModelConfig(studioId, JSON.parse(raw));
  } catch {
    return createDefaultStudioModelConfig(studioId);
  }
}

export function saveCachedStudioModelConfig(
  studioId: StudioConfigId,
  config: StudioAdminModelConfig,
): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const sanitized = sanitizeStudioModelConfig(studioId, config);
    localStorage.setItem(
      getStudioModelConfigStorageKey(studioId),
      JSON.stringify(sanitized),
    );
    markStudioConfigFetched(studioId);
  } catch {
    /* ignore storage quota errors */
  }
}

export async function fetchStudioModelConfig(
  studioId: StudioConfigId,
  signal?: AbortSignal,
): Promise<StudioAdminModelConfig> {
  if (isStudioConfigCacheFresh(studioId)) {
    return loadCachedStudioModelConfig(studioId);
  }

  const existing = inFlightStudioConfigs.get(studioId);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<StudioAdminModelConfig> => {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('nl_studio_model_configs')
          .select(STUDIO_MODEL_CONFIG_COLUMNS)
          .eq('studio_id', studioId)
          .maybeSingle();

        if (!error && data) {
          const sanitized = sanitizeStudioModelConfig(studioId, data);
          saveCachedStudioModelConfig(studioId, sanitized);
          return sanitized;
        }
        if (!error && !data) {
          markStudioConfigFetched(studioId);
        }
      } catch {
        /* fallback to worker mirror */
      }
    }

    try {
      const res = await fetch(
        `${WORKER_STUDIO_BASE}/studio/models/config?studio=${encodeURIComponent(studioId)}`,
        {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Accept: 'application/json',
          },
          signal,
        },
      );
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; config?: unknown };
        if (json?.config) {
          const sanitized = sanitizeStudioModelConfig(studioId, json.config);
          saveCachedStudioModelConfig(studioId, sanitized);
          return sanitized;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      /* fallback to cached */
    }

    if (studioId === 'aiImages') {
      try {
        const legacyRes = await fetch(`${WORKER_STUDIO_BASE}/studio/images/config`, {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal,
        });
        if (legacyRes.ok) {
          const legacyJson = (await legacyRes.json()) as {
            ok?: boolean;
            config?: unknown;
          };
          if (legacyJson?.config) {
            const sanitized = sanitizeStudioModelConfig(studioId, legacyJson.config);
            saveCachedStudioModelConfig(studioId, sanitized);
            return sanitized;
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
      }
    }

    markStudioConfigFetched(studioId);
    return loadCachedStudioModelConfig(studioId);
  })().finally(() => {
    inFlightStudioConfigs.delete(studioId);
  });

  inFlightStudioConfigs.set(studioId, task);
  return task;
}

export async function saveStudioModelConfig(
  studioId: StudioConfigId,
  config: StudioAdminModelConfig,
  adminEmail: string,
): Promise<StudioAdminModelConfig> {
  const cleanEmail = adminEmail.trim().toLowerCase();
  if (!isAdmin(cleanEmail)) {
    throw new Error('صلاحية التعديل محصورة بحساب المسؤول المعتمد فقط.');
  }

  if (!isSupabaseConfigured) {
    throw new Error('تعذر الحفظ: إعدادات Supabase غير مفعّلة في البيئة الحالية.');
  }

  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();

  if (sessionError) {
    throw new Error(`تعذر التحقق من جلسة المسؤول: ${sessionError.message}`);
  }

  const sessionEmail = sessionData?.session?.user?.email?.trim().toLowerCase() ?? '';
  if (!sessionData?.session || !sessionEmail) {
    throw new Error(
      'انتهت جلسة تسجيل الدخول. يرجى تسجيل الدخول بحساب المسؤول لإتمام الحفظ العالمي.',
    );
  }

  if (sessionEmail !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('الجلسة الحالية لا تطابق حساب المسؤول المعتمد.');
  }

  const sanitized = sanitizeStudioModelConfig(studioId, config);
  const nowIso = new Date().toISOString();

  const { data: upsertedRow, error: upsertError } = await supabase
    .from('nl_studio_model_configs')
    .upsert(
      {
        studio_id: studioId,
        primary_order: sanitized.primaryOrder,
        extended_order: sanitized.extendedOrder,
        window_orders: sanitized.windowOrders,
        hidden_model_ids: sanitized.hiddenModelIds,
        overrides: sanitized.overrides,
        allow_public_edit: sanitized.allowPublicEdit,
        updated_by: sessionEmail,
        updated_at: nowIso,
      },
      { onConflict: 'studio_id' },
    )
    .select(STUDIO_MODEL_CONFIG_COLUMNS)
    .single();

  if (upsertError || !upsertedRow) {
    throw new Error(
      upsertError?.message
        ? `تعذر حفظ ترتيب الموديلات في Supabase: ${upsertError.message}`
        : 'تعذر حفظ ترتيب الموديلات في Supabase.',
    );
  }

  const saved = sanitizeStudioModelConfig(studioId, upsertedRow);
  saveCachedStudioModelConfig(studioId, saved);

  // Best-effort KV mirror to Cloudflare Worker so edge caches stay warm & synced
  try {
    await fetch(
      `${WORKER_STUDIO_BASE}/studio/models/config?studio=${encodeURIComponent(studioId)}`,
      {
        method: 'PUT',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-NL-Admin-Email': sessionEmail,
          ...(sessionData.session?.access_token
            ? { Authorization: `Bearer ${sessionData.session.access_token}` }
            : {}),
        },
        body: JSON.stringify(saved),
      },
    );
  } catch {
    /* Supabase already succeeded; mirror failure is non-fatal */
  }

  return saved;
}

export function resolveBaseModelsForWindow<T extends BaseStudioModelLike>(
  config: StudioAdminModelConfig,
  windowKey: string,
  baseModels: readonly T[],
): ResolvedWindowModelsResult<T> {
  const hiddenSet = new Set<string>(config.hiddenModelIds);
  const savedOrder =
    config.windowOrders[windowKey] ??
    (windowKey === 'primary'
      ? config.primaryOrder
      : windowKey === 'extended'
        ? config.extendedOrder
        : []);

  const byId = new Map<string, T>();
  for (const model of baseModels) {
    byId.set(model.id, model);
  }

  const orderedAll: T[] = [];
  const seen = new Set<string>();

  for (const id of savedOrder) {
    const found = byId.get(id);
    if (found && !seen.has(id)) {
      seen.add(id);
      orderedAll.push(found);
    }
  }

  for (const model of baseModels) {
    if (!seen.has(model.id)) {
      seen.add(model.id);
      orderedAll.push(model);
    }
  }

  const decorate = (model: T, displayRank: number): ResolvedStudioWindowModel<T> => {
    const override = config.overrides[model.id];
    const customName = override?.customName?.trim() || '';
    const customDescAr = override?.customDescAr?.trim() || '';
    const fallbackDesc =
      model.descAr ?? model.descriptionAr ?? model.shortDescAr ?? '';
    return {
      ...model,
      id: model.id,
      displayName: customName || model.name,
      displayDescAr: customDescAr || fallbackDesc,
      hasCustomOverride: Boolean(customName || customDescAr),
      displayRank,
    };
  };

  const visibleModels: ResolvedStudioWindowModel<T>[] = [];
  const hiddenModels: ResolvedStudioWindowModel<T>[] = [];

  let rank = 1;
  for (const model of orderedAll) {
    if (hiddenSet.has(model.id)) {
      hiddenModels.push(decorate(model, model.rank ?? rank));
    } else {
      visibleModels.push(decorate(model, rank++));
    }
  }

  return { visibleModels, hiddenModels };
}
