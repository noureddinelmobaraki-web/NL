/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared types for the unified Supabase-backed Admin Model Manager across all NL Studios.
 */

export const VALID_STUDIO_IDS = [
  'aiImages',
  'photoLab',
  'aiVideo',
  'voiceCloning',
  'vocalRemover',
  'aiMusic',
  'aiStyleLab',
] as const;

export type StudioConfigId = (typeof VALID_STUDIO_IDS)[number];

export interface StudioModelOverride {
  customName?: string;
  customDescAr?: string;
  pinnedRouteKey?: string;
  pinnedAt?: string;
}

export interface AdminModelRouteDescriptor {
  key: string; // opaque: "r1" | "r2" | "r3" ...
  spaceId: string;
  tier: 'primary' | 'backup' | 'legacy';
  label?: string;
}

export interface AdminRouteProbeResult {
  ok: boolean;
  spaceId: string;
  spaceBaseUrl?: string;
  status: 'running' | 'sleeping' | 'not_found' | 'error';
  httpStatus?: number;
  apiPrefix?: string;
  apiNames?: string[];
  latencyMs?: number;
  detail?: string;
}

export interface AdminActiveTestRoute {
  modelId: string;
  routeKey?: string;
  customSpaceId?: string;
}

export interface StudioAdminModelConfig {
  studioId: StudioConfigId;
  primaryOrder: string[];
  extendedOrder: string[];
  windowOrders: Record<string, string[]>;
  hiddenModelIds: string[];
  overrides: Record<string, StudioModelOverride>;
  allowPublicEdit: boolean;
  updatedAt?: string;
}

export interface BaseStudioModelLike {
  id: string;
  name: string;
  descAr?: string;
  descriptionAr?: string;
  shortDescAr?: string;
  labelAr?: string;
  rank?: number;
}

export type ResolvedStudioWindowModel<T extends BaseStudioModelLike> = T & {
  displayName: string;
  displayDescAr: string;
  hasCustomOverride: boolean;
  displayRank: number;
};

export interface ResolvedWindowModelsResult<T extends BaseStudioModelLike> {
  visibleModels: ResolvedStudioWindowModel<T>[];
  hiddenModels: ResolvedStudioWindowModel<T>[];
}

export type StudioSaveStatus = 'idle' | 'saving' | 'saved' | 'error';
