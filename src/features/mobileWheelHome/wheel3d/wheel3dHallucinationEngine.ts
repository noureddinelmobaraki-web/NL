/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lazy-loaded entry point for the NL 3D Spatial Wheel 20-Second Continuous Spin
 * Psychedelic Retro Hallucination Easter Egg (silent pre-warm at 10s).
 * Must ONLY be imported dynamically via import('./wheel3dHallucinationEngine').
 */

export { createWheel3dHallucinationEngine } from './hallucination/index';
export {
  ALL_RISING_SECTION_IDS,
  HALLUCINATION_ACT_RECIPES,
  HALLUCINATION_AUDIO_SOURCES,
  getActRecipeByIndex,
  registerHallucinationActOverride,
  resolveBlendedActRecipe,
} from './hallucination/actRegistry';
export { RetroAssetCache, computeSectionWindow } from './hallucination/assetCache';
export {
  HALLUCINATION_DROP_TIMESTAMPS,
  evaluateHallucinationChoreography,
  type HallucinationChoreographyPose,
} from './hallucination/choreography';
export {
  FALLBACK_MORPH_CATALOG,
  WheelMorphManager,
  type MorphShapeCatalogEntry,
  type WheelMorphFrameState,
} from './hallucination/morphManager';
export {
  HEAD_IMPOSTOR_R2_BASE_URL,
  HeadImpostorManager,
  type HeadImpostorEffect,
  type HeadImpostorRing,
} from './hallucination/headImpostor';
export {
  HEAD_COLLAR_ASSET_KEY,
  buildHeadCollarPackedAsset,
} from './hallucination/headCollarMesh';
export {
  NLHeadChainOverlay,
  type AtlasImageLookup,
} from './hallucination/nlHeadChainOverlay';
export type {
  AudioMapActMeta,
  AudioMapData,
  HallucinationActId,
  HallucinationActRecipe,
  HallucinationAudioSources,
  HallucinationController,
  HallucinationEngineOptions,
  HallucinationFrameSignal,
  HallucinationMediaKind,
  HallucinationVisualState,
  RetroAtlasData,
  RetroOrbitSpriteItem,
  RetroRisingItem,
  RetroRisingSection,
  WheelMorphGlApi,
} from './hallucination/types';
