/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Strict TypeScript interfaces for the lazy-loaded 20-second spin
 * Psychedelic Retro Hallucination engine.
 */

import type {
  HallucinationControllerHandle,
  HallucinationVisualState,
  WheelMorphGlApi,
} from '../wheel3dTypes';

export type HallucinationActId =
  | 'awakening'
  | 'retro_drift'
  | 'kaleido_surge'
  | 'hyperspace_apex'
  | 'infinite_transcendence';

export type HallucinationMediaKind = 'gif' | 'image' | 'video';

export interface HallucinationAudioSources {
  readonly primaryWebm: string;
  readonly fallbackM4a: string;
  readonly durationSec: number;
  readonly truePeakGainCap: number;
  readonly loopCrossfadeSec: number;
  readonly fadeInSec: number;
  readonly fadeOutSec: number;
}

export interface HallucinationActRecipe {
  readonly id: HallucinationActId;
  readonly actIndex: number;
  readonly label: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly shaderIntensity: number;
  readonly chromaticSplit: number;
  readonly prismSwirl: number;
  readonly hueRateDegPerSec: number;
  readonly orbitRadiusScale: number;
  readonly orbitSpeedRadPerSec: number;
  readonly activeSpriteCount: number;
  readonly risingSectionIds: readonly string[];
  readonly risingScrollSpeed: number;
  readonly risingCycleSec: number;
  readonly dropShockwaveMultiplier: number;
  readonly cameraSwayScale: number;
  readonly bloomTintRgb: readonly [number, number, number];
}

export interface RetroOrbitSpriteItem {
  readonly id: string;
  readonly section: number;
  readonly url: string;
  readonly w: number;
  readonly h: number;
  readonly kind?: HallucinationMediaKind;
}

export interface RetroRisingItem {
  readonly url: string;
  readonly w: number;
  readonly h: number;
  readonly top: string;
  readonly left: string;
  readonly kind?: HallucinationMediaKind;
}

export interface RetroRisingSection {
  readonly id: string;
  readonly titleEn?: string;
  readonly titleAr?: string;
  readonly height: number;
  readonly bgColor: string;
  readonly bgUrl: string;
  readonly items: readonly RetroRisingItem[];
}

export interface RetroAtlasData {
  readonly version: string;
  readonly baseCdn: string;
  readonly defaultAudioHls?: string;
  readonly orbitSprites: readonly RetroOrbitSpriteItem[];
  readonly risingSections: readonly RetroRisingSection[];
}

export interface AudioMapActMeta {
  readonly id: HallucinationActId;
  readonly startSec: number;
  readonly endSec: number;
  readonly avgEnergy: number;
}

export interface AudioMapData {
  readonly version: string;
  readonly durationSec: number;
  readonly fps: number;
  readonly frameCount: number;
  readonly estimatedBpm: number;
  readonly truePeakGainCap: number;
  readonly loopCrossfadeSec: number;
  readonly drops: readonly number[];
  readonly acts: readonly AudioMapActMeta[];
  readonly channels: {
    readonly b: string;
    readonly m: string;
    readonly h: string;
    readonly e: string;
    readonly o: string;
  };
}

export interface HallucinationFrameSignal {
  readonly timeSec: number;
  readonly normalizedTime: number;
  readonly intensity: number;
  readonly bass: number;
  readonly mid: number;
  readonly high: number;
  readonly energy: number;
  readonly onset: number;
  readonly dropPulse: number;
  readonly isDropFrame: boolean;
  readonly dropIndex: number;
  readonly hueShift: number;
  readonly swirl: number;
  readonly chromaticSplit: number;
  readonly actIndex: number;
  readonly actId: HallucinationActId;
  readonly actProgress: number;
  readonly recipe: HallucinationActRecipe;
  readonly reducedMotion: boolean;
}

export interface HallucinationEngineOptions {
  readonly stage: HTMLDivElement;
  readonly onExit: () => void;
  readonly onStateUpdate?: (state: HallucinationVisualState) => void;
  readonly glAssets?: WheelMorphGlApi;
  readonly gl?: WebGL2RenderingContext;
}

export type HallucinationController = HallucinationControllerHandle;
export type { HallucinationVisualState, WheelMorphGlApi };
