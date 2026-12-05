/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared types for the unified Supabase-backed Admin Model Manager across all 5 NL Studios.
 */

export type StudioConfigId =
  | 'aiImages'
  | 'aiVideo'
  | 'voiceCloning'
  | 'aiMusic'
  | 'aiStyleLab';

export interface StudioModelOverride {
  customName?: string;
  customDescAr?: string;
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
