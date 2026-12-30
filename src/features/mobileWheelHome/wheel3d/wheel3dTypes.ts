/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared types, scene loader cache, and new-tab helper for the NL 3D Optical Wheel.
 */

import type { MobileWheelItem, MobileWheelSlice } from '../mobileWheelCatalog';
import { resolveWheelDestinationHref } from '../wheelDestinationLink';
import type { PageBackgroundEntry } from '../../shared/pageBackgroundsClient';
import type { ProceduralMeshHandle } from './wheel3dMath';
import {
  WHEEL_3D_SCENE_ASSET,
  resolveWheel3DAssetUrl,
  type Wheel3DKeyColor,
} from './wheel3dPalette';

export interface PackedSubMesh {
  off: number;
  cnt: number;
  c: [number, number, number];
  r: number;
  m: number;
  mk: number;
}

export interface PackedAsset {
  nv: number;
  mn: [number, number, number];
  sc: [number, number, number];
  p: string;
  n: string;
  i: string;
  subs: PackedSubMesh[];
}

export type PackedSceneMap = Record<string, PackedAsset>;

export interface GpuAssetHandle {
  vao: WebGLVertexArrayObject;
  subs: PackedSubMesh[];
  buffers: WebGLBuffer[];
}

export interface WorldSlot3D {
  k: number;
  item: MobileWheelItem;
  pal: Wheel3DKeyColor;
  arcAng: number;
  barR: number;
  barPos: [number, number, number];
  cardPos: [number, number, number];
  tube: ProceduralMeshHandle;
}

export interface SpatialWheel3DCanvasProps {
  slices: readonly MobileWheelSlice[];
  activeIdx: number;
  onActiveIdxChange: (idx: number) => void;
  isDesktop: boolean;
  isOverlay: boolean;
  isInteractive: boolean;
  paused: boolean;
  isAdminUser: boolean;
  hiddenOrbSet: ReadonlySet<string>;
  backgroundEntry: PageBackgroundEntry | null;
  onWarmItem: (item: MobileWheelItem) => void;
  onLaunchItem: (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => void;
  onCloseOverlay?: (options?: { navigated?: boolean }) => void;
  onWebglReadyChange?: (ready: boolean) => void;
  onWorldOpenChange?: (open: boolean) => void;
  closeWorldSignal?: number;
}

export interface WheelMorphGlApi {
  uploadPackedAsset: (key: string, asset: PackedAsset) => boolean;
  deletePackedAsset: (key: string) => void;
  hasGpuAsset: (key: string) => boolean;
}

export interface HeadImpostorRenderFrame {
  readonly texA: WebGLTexture | null;
  readonly texB: WebGLTexture | null;
  readonly rectA: readonly [number, number, number, number];
  readonly rectB: readonly [number, number, number, number];
  readonly blend: number;
  readonly rise: number;
  readonly effectModeA: number;
  readonly effectModeB: number;
  readonly burst: number;
  readonly scaleMult: number;
  readonly syncDomFallback?: (
    x: number,
    y: number,
    w: number,
    h: number,
    alpha: number,
    clipBottomPct: number,
  ) => void;
}

export interface HallucinationVisualState {
  intensity: number;
  bass: number;
  mid: number;
  high: number;
  energy: number;
  onset: number;
  dropPulse: number;
  hueShift: number;
  swirl: number;
  actIndex: number;
  timeSec: number;
  actProgress: number;
  dropIndex: number;
  reducedMotion: boolean;
  morphKey?: string | null;
  morphScale?: number;
  morphSpinBoost?: number;
  morphFlash?: number;
  morphSpinMultiplier?: number;
  headFrame?: HeadImpostorRenderFrame | null;
}

export interface HallucinationControllerHandle {
  prewarm: () => Promise<void>;
  start: () => Promise<void>;
  stop: () => void;
  step: (dt: number, nowMs: number, camYaw?: number, camPitch?: number) => HallucinationVisualState;
  setPaused: (paused: boolean) => void;
  unlockAudioFromGesture: () => void;
  isActive: () => boolean;
  isExiting: () => boolean;
  dispose: () => void;
}

export function createIdleHallucinationState(): HallucinationVisualState {
  return {
    intensity: 0,
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0,
    onset: 0,
    dropPulse: 0,
    hueShift: 0,
    swirl: 0,
    actIndex: 0,
    timeSec: 0,
    actProgress: 0,
    dropIndex: -1,
    reducedMotion: false,
    morphKey: null,
    morphScale: 1,
    morphSpinBoost: 0,
    morphFlash: 0,
    morphSpinMultiplier: 1,
    headFrame: null,
  };
}

export interface Wheel3DEngineState {
  slices: readonly MobileWheelSlice[];
  activeIdx: number;
  isOpen: boolean;
  isMobile: boolean;
  isOverlay: boolean;
  isInteractive: boolean;
  paused: boolean;
  hoverWedge: number;
  hoverSlot: number;
  dive: number;
  diveVel: number;
  wheelAngle: number;
  wheelVel: number;
  smoothedSpin: number;
  lastSpinDir: number;
  snapTarget: number | null;
  hubGearAngle: number;
  spinState: 'idle' | 'spooling' | 'braking';
  spacetimeTwist: number;
  spacetimeTwistVel: number;
  spacetimeMass: number;
  spacetimePhase: number;
  introActive: boolean;
  introElapsed: number;
  switchDir: number;
  userYaw: number;
  userPitchOff: number;
  userDistOff: number;
  targetUserYaw: number;
  targetUserPitchOff: number;
  targetUserDistOff: number;
  orbitYawVel: number;
  orbitPitchVel: number;
  panX: number;
  panY: number;
  targetPanX: number;
  targetPanY: number;
  lastInvWheelVP: Float32Array;
  liftHeights: Float32Array;
  bgEnabled: boolean;
  bgExposure: number;
  bgAspect: number;
  dragMode: 'spin' | 'orbit' | 'pan' | 'pinch' | null;
  hubSpinChargeSec: number;
  hubSpinGraceSec: number;
  hallucinationPhase: 'idle' | 'prewarming' | 'ready' | 'active' | 'exiting';
  hallucinationActive: boolean;
  hallucinationLoading: boolean;
  hallucination: HallucinationVisualState;
  hallucinationUnwinding: boolean;
  hallucinationUnwindYaw: number;
  hallucinationUnwindYawVel: number;
  hallucinationUnwindPitch: number;
  hallucinationUnwindPitchVel: number;
  hallucinationUnwindRoll: number;
  hallucinationUnwindRollVel: number;
  hallucinationUnwindZoom: number;
  hallucinationUnwindZoomVel: number;
  hallucinationUnwindWTiltX: number;
  hallucinationUnwindWTiltXVel: number;
  hallucinationUnwindWYaw: number;
  hallucinationUnwindWYawVel: number;
  hallucinationUnwindWRoll: number;
  hallucinationUnwindWRollVel: number;
  onActiveIdxChange: (idx: number) => void;
  onLaunchItem: (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => void;
  onWarmItem: (item: MobileWheelItem) => void;
  onCloseOverlay?: (options?: { navigated?: boolean }) => void;
  onPrewarmHallucination?: () => void;
  onAbortPrewarmHallucination?: () => void;
  onTriggerHallucination?: () => void;
  stepHallucinationFn: ((dt: number, nowMs: number, camYaw?: number, camPitch?: number) => void) | null;
  showToast: (msg: string) => void;
  setIsWorldOpen: (open: boolean) => void;
  setHoverSlot: (slot: number) => void;
  rebuildLayoutsFn: (() => void) | null;
  applyBgFn: ((entry: PageBackgroundEntry | null) => void) | null;
}

let cachedScenePromise: Promise<PackedSceneMap> | null = null;

export function loadPackedSceneOnce(): Promise<PackedSceneMap> {
  if (!cachedScenePromise) {
    const url = resolveWheel3DAssetUrl(WHEEL_3D_SCENE_ASSET);
    cachedScenePromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<PackedSceneMap>;
      })
      .catch((err) => {
        cachedScenePromise = null;
        throw err;
      });
  }
  return cachedScenePromise;
}

export function b64ToBuf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    u8[i] = bin.charCodeAt(i);
  }
  return u8.buffer;
}

export function openRouteInNewTab(route: string): void {
  const href = resolveWheelDestinationHref(route);
  window.open(href, '_blank', 'noopener,noreferrer');
}
