/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lazy-loaded entry point for the NL 3D Spatial Wheel 60-Second Continuous Spin
 * Psychedelic Retro Hallucination Easter Egg.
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
} from './hallucination/types';
