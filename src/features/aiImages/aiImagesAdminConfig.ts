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

import {
  fetchStudioModelConfig,
  loadCachedStudioModelConfig,
  saveCachedStudioModelConfig,
  saveStudioModelConfig,
} from '../studioAdmin/studioModelConfigService';
import type { StudioAdminModelConfig } from '../studioAdmin/studioAdminTypes';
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
  powerScore: number;
}

export const AI_IMAGE_MODEL_POWER_SCORES: Partial<Record<AiImageModelId, number>> = {
  minimax_h3_image: 98,
  flux_2_dev: 95,
  ideogram_4_6_dev: 94,
  flux_1_krea_dev: 93,
  seedream_5_5: 91,
  gpt_image_2_5: 90,
  qwen_image_2_1: 89,
  flux_kontext_edit: 88,
  flux_1_dev: 86,
  recraft_v4_vector: 85,
  flux_2_klein_9b: 84,
  grok_imagine: 84,
  hidream_o1: 83,
  sd35_large: 82,
  leonardo_phoenix: 81,
  leonardo_lucid: 80,
  flux_3_klein: 80,
  flux_2_klein: 78,
  juggernaut_xl_horde: 78,
  z_image_turbo: 77,
  ernie_image_turbo: 76,
  cogview_3_flash: 75,
  sdxl_horde: 74,
  prefect_pony_horde: 74,
  flux_1_schnell: 72,
};

export function getModelPowerScore(id: AiImageModelId): number {
  return AI_IMAGE_MODEL_POWER_SCORES[id] ?? 80;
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

  const allowPublicMultiModel = Boolean(
    input.allowPublicMultiModel ?? input.allowPublicEdit ?? input.allow_public_edit,
  );
  const primaryOrder = sanitizeIdArray(input.primaryOrder ?? input.primary_order);
  const extendedOrder = sanitizeIdArray(input.extendedOrder ?? input.extended_order);
  const hiddenModelIds = sanitizeIdArray(
    input.hiddenModelIds ?? input.hidden_model_ids,
  );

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

  const rawUpdatedAt = input.updatedAt ?? input.updated_at;
  let updatedAt = 0;
  if (typeof rawUpdatedAt === 'string' && rawUpdatedAt.trim()) {
    const parsedMs = Date.parse(rawUpdatedAt);
    updatedAt = Number.isFinite(parsedMs) && parsedMs > 0 ? Math.floor(parsedMs) : 0;
  } else {
    const numeric = Number(rawUpdatedAt);
    updatedAt = Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0;
  }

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

function toUnifiedStudioConfig(config: StudioImagesAdminConfig): StudioAdminModelConfig {
  const sanitized = sanitizeStudioImagesAdminConfig(config);
  return {
    studioId: 'aiImages',
    primaryOrder: sanitized.primaryOrder,
    extendedOrder: sanitized.extendedOrder,
    windowOrders: {
      primary: sanitized.primaryOrder,
      extended: sanitized.extendedOrder,
    },
    hiddenModelIds: sanitized.hiddenModelIds,
    overrides: sanitized.overrides as Record<string, ModelDisplayOverride>,
    allowPublicEdit: sanitized.allowPublicMultiModel,
    updatedAt:
      sanitized.updatedAt > 0 ? new Date(sanitized.updatedAt).toISOString() : undefined,
  };
}

export function loadCachedStudioImagesAdminConfig(): StudioImagesAdminConfig {
  try {
    if (typeof localStorage === 'undefined') {
      return createDefaultStudioImagesAdminConfig();
    }
    const raw = localStorage.getItem(STUDIO_IMAGES_ADMIN_CONFIG_STORAGE_KEY);
    if (raw) {
      return sanitizeStudioImagesAdminConfig(JSON.parse(raw));
    }
    const unified = loadCachedStudioModelConfig('aiImages');
    if (
      unified.primaryOrder.length > 0 ||
      unified.extendedOrder.length > 0 ||
      unified.hiddenModelIds.length > 0 ||
      Object.keys(unified.overrides).length > 0
    ) {
      return sanitizeStudioImagesAdminConfig(unified);
    }
    return createDefaultStudioImagesAdminConfig();
  } catch {
    return createDefaultStudioImagesAdminConfig();
  }
}

export function saveCachedStudioImagesAdminConfig(config: StudioImagesAdminConfig): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const sanitized = sanitizeStudioImagesAdminConfig(config);
    localStorage.setItem(
      STUDIO_IMAGES_ADMIN_CONFIG_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
    saveCachedStudioModelConfig('aiImages', toUnifiedStudioConfig(sanitized));
  } catch {
    /* ignore storage quota errors */
  }
}

export async function fetchStudioImagesAdminConfig(
  signal?: AbortSignal,
): Promise<StudioImagesAdminConfig> {
  const unified = await fetchStudioModelConfig('aiImages', signal);
  const sanitized = sanitizeStudioImagesAdminConfig(unified);
  saveCachedStudioImagesAdminConfig(sanitized);
  return sanitized;
}

export async function saveStudioImagesAdminConfig(
  config: StudioImagesAdminConfig,
  adminEmail: string,
): Promise<StudioImagesAdminConfig> {
  const unifiedPayload = toUnifiedStudioConfig(config);
  const savedUnified = await saveStudioModelConfig('aiImages', unifiedPayload, adminEmail);
  const sanitized = sanitizeStudioImagesAdminConfig(savedUnified);
  saveCachedStudioImagesAdminConfig(sanitized);
  return sanitized;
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
      powerScore: getModelPowerScore(model.id),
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
