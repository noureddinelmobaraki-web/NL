/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin Model Configuration Client & Display Resolver for NL AI Images Studio.
 * - Hydrates instantaneously from localStorage (`nl_ai_images_admin_config_v1`)
 * - Syncs globally via `GET /studio/images/config` & `PUT /studio/images/config`
 * - Strictly preserves canonical `AiImageModelId` for all backend `/studio/image` requests;
 *   renaming/description overrides affect UI display ONLY.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import {
  AI_IMAGE_EXTENDED_MODELS,
  AI_IMAGE_MODELS,
  AI_IMAGE_PRIMARY_MODELS,
  type AiImageModelId,
  type AiImageModelSpec,
} from './aiImagesTypes';

export const STUDIO_IMAGES_ADMIN_CONFIG_STORAGE_KEY = 'nl_ai_images_admin_config_v1';

export interface ModelDisplayOverride {
  customName?: string;
  customDescAr?: string;
}

export interface StudioImagesAdminConfig {
  allowPublicMultiModel: boolean;
  primaryOrder: AiImageModelId[];
  extendedOrder: AiImageModelId[];
  hiddenModelIds: AiImageModelId[];
  overrides: Partial<Record<AiImageModelId, ModelDisplayOverride>>;
  updatedAt: number;
}

export interface ResolvedStudioModel extends AiImageModelSpec {
  displayName: string;
  displayDescAr: string;
  hasCustomOverride: boolean;
  displayRank: number;
}

export interface ResolvedStudioModelsResult {
  primaryModels: ResolvedStudioModel[];
  extendedModels: ResolvedStudioModel[];
  hiddenModels: ResolvedStudioModel[];
  visibleModels: ResolvedStudioModel[];
  byId: Record<AiImageModelId, ResolvedStudioModel>;
}

const VALID_MODEL_ID_SET = new Set<string>(AI_IMAGE_MODELS.map((m) => m.id));

export const DEFAULT_STUDIO_IMAGES_ADMIN_CONFIG: StudioImagesAdminConfig = {
  allowPublicMultiModel: false,
  primaryOrder: AI_IMAGE_PRIMARY_MODELS.map((m) => m.id),
  extendedOrder: AI_IMAGE_EXTENDED_MODELS.map((m) => m.id),
  hiddenModelIds: [],
  overrides: {},
  updatedAt: 0,
};

function isCanonicalModelId(value: unknown): value is AiImageModelId {
  return typeof value === 'string' && VALID_MODEL_ID_SET.has(value.trim());
}

function sanitizeIdArray(raw: unknown): AiImageModelId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<AiImageModelId>();
  const out: AiImageModelId[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!isCanonicalModelId(trimmed) || seen.has(trimmed)) continue;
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

export function sanitizeStudioImagesAdminConfig(raw: unknown): StudioImagesAdminConfig {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const allowPublicMultiModel = Boolean(input.allowPublicMultiModel);
  const primaryOrder = sanitizeIdArray(input.primaryOrder);
  const extendedOrder = sanitizeIdArray(input.extendedOrder);
  const hiddenModelIds = sanitizeIdArray(input.hiddenModelIds);

  const overrides: Partial<Record<AiImageModelId, ModelDisplayOverride>> = {};
  if (
    input.overrides &&
    typeof input.overrides === 'object' &&
    !Array.isArray(input.overrides)
  ) {
    const rawOverrides = input.overrides as Record<string, unknown>;
    for (const key of Object.keys(rawOverrides)) {
      if (!isCanonicalModelId(key)) continue;
      const entry = rawOverrides[key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const rec = entry as Record<string, unknown>;
      const customName = sanitizeDisplayText(rec.customName, 80);
      const customDescAr = sanitizeDisplayText(rec.customDescAr, 220);
      if (customName || customDescAr) {
        overrides[key] = {
          ...(customName ? { customName } : {}),
          ...(customDescAr ? { customDescAr } : {}),
        };
      }
    }
  }

  const rawUpdatedAt = Number(input.updatedAt);
  const updatedAt =
    Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0 ? Math.floor(rawUpdatedAt) : 0;

  return {
    allowPublicMultiModel,
    primaryOrder,
    extendedOrder,
    hiddenModelIds,
    overrides,
    updatedAt,
  };
}

export function createDefaultStudioImagesAdminConfig(): StudioImagesAdminConfig {
  return {
    allowPublicMultiModel: false,
    primaryOrder: AI_IMAGE_PRIMARY_MODELS.map((m) => m.id),
    extendedOrder: AI_IMAGE_EXTENDED_MODELS.map((m) => m.id),
    hiddenModelIds: [],
    overrides: {},
    updatedAt: 0,
  };
}

export function loadCachedStudioImagesAdminConfig(): StudioImagesAdminConfig {
  try {
    if (typeof localStorage === 'undefined') {
      return createDefaultStudioImagesAdminConfig();
    }
    const raw = localStorage.getItem(STUDIO_IMAGES_ADMIN_CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultStudioImagesAdminConfig();
    return sanitizeStudioImagesAdminConfig(JSON.parse(raw));
  } catch {
    return createDefaultStudioImagesAdminConfig();
  }
}

export function saveCachedStudioImagesAdminConfig(config: StudioImagesAdminConfig): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      STUDIO_IMAGES_ADMIN_CONFIG_STORAGE_KEY,
      JSON.stringify(sanitizeStudioImagesAdminConfig(config)),
    );
  } catch {
    /* ignore storage quota errors */
  }
}

export async function fetchStudioImagesAdminConfig(
  signal?: AbortSignal,
): Promise<StudioImagesAdminConfig> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/config`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const data = (await res.json()) as { ok?: boolean; config?: unknown };
  const sanitized = sanitizeStudioImagesAdminConfig(data?.config);
  saveCachedStudioImagesAdminConfig(sanitized);
  return sanitized;
}

export async function saveStudioImagesAdminConfig(
  config: StudioImagesAdminConfig,
  adminEmail: string,
): Promise<StudioImagesAdminConfig> {
  const sanitizedPayload = sanitizeStudioImagesAdminConfig(config);
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/images/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-NL-Admin-Email': adminEmail.trim(),
    },
    body: JSON.stringify(sanitizedPayload),
  });

  if (!res.ok) {
    throw new Error(`تعذر حفظ إعدادات الموديلات (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { ok?: boolean; config?: unknown };
  if (!data?.ok) {
    throw new Error('تعذر حفظ إعدادات الموديلات.');
  }

  const saved = sanitizeStudioImagesAdminConfig(data.config ?? sanitizedPayload);
  saveCachedStudioImagesAdminConfig(saved);
  return saved;
}

function orderGroupModels(
  groupModels: readonly AiImageModelSpec[],
  savedOrder: readonly AiImageModelId[],
): AiImageModelSpec[] {
  const byId = new Map<AiImageModelId, AiImageModelSpec>();
  for (const model of groupModels) {
    byId.set(model.id, model);
  }

  const ordered: AiImageModelSpec[] = [];
  const seen = new Set<AiImageModelId>();

  for (const id of savedOrder) {
    const model = byId.get(id);
    if (model && !seen.has(id)) {
      seen.add(id);
      ordered.push(model);
    }
  }

  // Append any newly added or unlisted models so nothing ever disappears
  for (const model of groupModels) {
    if (!seen.has(model.id)) {
      seen.add(model.id);
      ordered.push(model);
    }
  }

  return ordered;
}

/**
 * Pure resolver that applies Admin ordering, hidden-model filtering, and UI-only
 * custom names/descriptions while preserving canonical `model.id` 100% untouched.
 */
export function resolveOrderedVisibleModels(
  allModels: readonly AiImageModelSpec[],
  config: StudioImagesAdminConfig,
): ResolvedStudioModelsResult {
  const hiddenSet = new Set<AiImageModelId>(config.hiddenModelIds);

  const primaryRaw = allModels.filter((m) => m.tierGroup === 'primary');
  const extendedRaw = allModels.filter((m) => m.tierGroup === 'extended');

  const orderedPrimaryAll = orderGroupModels(primaryRaw, config.primaryOrder);
  const orderedExtendedAll = orderGroupModels(extendedRaw, config.extendedOrder);

  const decorate = (model: AiImageModelSpec, displayRank: number): ResolvedStudioModel => {
    const override = config.overrides[model.id];
    const customName = override?.customName?.trim() || '';
    const customDescAr = override?.customDescAr?.trim() || '';
    return {
      ...model,
      id: model.id, // Canonical backend ID preserved verbatim
      displayName: customName || model.name,
      displayDescAr: customDescAr || model.descAr,
      hasCustomOverride: Boolean(customName || customDescAr),
      displayRank,
    };
  };

  const primaryModels: ResolvedStudioModel[] = [];
  const extendedModels: ResolvedStudioModel[] = [];
  const hiddenModels: ResolvedStudioModel[] = [];
  const byId = {} as Record<AiImageModelId, ResolvedStudioModel>;

  let primaryRank = 1;
  for (const model of orderedPrimaryAll) {
    if (hiddenSet.has(model.id)) {
      const resolved = decorate(model, model.rank);
      hiddenModels.push(resolved);
      byId[model.id] = resolved;
    } else {
      const resolved = decorate(model, primaryRank++);
      primaryModels.push(resolved);
      byId[model.id] = resolved;
    }
  }

  let extendedRank = 1;
  for (const model of orderedExtendedAll) {
    if (hiddenSet.has(model.id)) {
      const resolved = decorate(model, model.rank);
      hiddenModels.push(resolved);
      byId[model.id] = resolved;
    } else {
      const resolved = decorate(model, extendedRank++);
      extendedModels.push(resolved);
      byId[model.id] = resolved;
    }
  }

  return {
    primaryModels,
    extendedModels,
    hiddenModels,
    visibleModels: [...primaryModels, ...extendedModels],
    byId,
  };
}
