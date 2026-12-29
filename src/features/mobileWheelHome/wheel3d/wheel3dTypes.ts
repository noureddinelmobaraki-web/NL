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
  onActiveIdxChange: (idx: number) => void;
  onLaunchItem: (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => void;
  onWarmItem: (item: MobileWheelItem) => void;
  onCloseOverlay?: (options?: { navigated?: boolean }) => void;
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
