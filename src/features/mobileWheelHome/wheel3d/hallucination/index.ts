/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Orchestrator for the lazy-loaded NL 3D Spatial Wheel Hallucination Mode v4.0.
 * Coordinates silent 10s prewarm (t = 10.0s -> ignition at t = 20.0s),
 * SeamlessDualDeckAudio, O(1) AudioMapSampler, RetroAssetCache, 5-Act Registry,
 * RetroStageOverlay, 16-shape WheelMorphManager, prefers-reduced-motion, Escape
 * exit, and visibility suspend.
 */

import { createIdleHallucinationState } from '../wheel3dTypes';
import { RetroAssetCache } from './assetCache';
import { SeamlessDualDeckAudio } from './audioDeck';
import { AudioMapSampler, loadAudioMapOnce } from './audioMapSampler';
import { buildHeadCollarPackedAsset, HEAD_COLLAR_ASSET_KEY } from './headCollarMesh';
import { HeadImpostorManager } from './headImpostor';
import { WheelMorphManager } from './morphManager';
import { NLHeadChainOverlay } from './nlHeadChainOverlay';
import { collectSectionAssetUrls, loadRetroAtlasOnce, RetroStageOverlay } from './retroStageOverlay';
import type {
  HallucinationController,
  HallucinationEngineOptions,
  HallucinationVisualState,
  RetroAtlasData,
} from './types';

function readReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function createWheel3dHallucinationEngine(
  options: HallucinationEngineOptions,
): HallucinationController {
  const { stage, onExit, onStateUpdate, glAssets, gl } = options;

  let active = false;
  let exiting = false;
  let paused = false;
  let disposed = false;
  let reducedMotion = readReducedMotion();

  let prewarmPromise: Promise<void> | null = null;
  let prewarmReady = false;
  let loadedAtlas: RetroAtlasData | null = null;

  const assetCache = new RetroAssetCache({ maxConcurrent: 6, maxWarmImages: 140 });
  const audio = new SeamlessDualDeckAudio();
  const sampler = new AudioMapSampler();
  const morphManager = new WheelMorphManager(glAssets);
  const headImpostor = new HeadImpostorManager(stage, gl);
  const nlHeadChain = new NLHeadChainOverlay(stage, (eff, ring) =>
    headImpostor.getAtlasImage(eff, ring),
  );
  const overlay = new RetroStageOverlay(
    stage,
    () => {
      controller.stop();
    },
    () => {
      audio.unlockFromGesture();
    },
    assetCache,
  );

  const ensureHeadCollarUploaded = () => {
    if (!disposed && glAssets && !glAssets.hasGpuAsset(HEAD_COLLAR_ASSET_KEY)) {
      glAssets.uploadPackedAsset(HEAD_COLLAR_ASSET_KEY, buildHeadCollarPackedAsset());
    }
  };

  const visualState: HallucinationVisualState = createIdleHallucinationState();
  visualState.reducedMotion = reducedMotion;

  let motionMql: MediaQueryList | null = null;
  const onMotionChange = (ev: MediaQueryListEvent) => {
    reducedMotion = ev.matches;
    visualState.reducedMotion = reducedMotion;
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && active && !exiting) {
      ev.preventDefault();
      controller.stop();
    }
  };

  const onVisibilityChange = () => {
    if (!active || disposed) return;
    audio.setPaused(document.hidden || paused);
  };

  let listenersAttached = false;
  const attachListeners = () => {
    if (listenersAttached) return;
    listenersAttached = true;
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      motionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof motionMql.addEventListener === 'function') {
        motionMql.addEventListener('change', onMotionChange);
      }
    }
  };

  const detachListeners = () => {
    if (!listenersAttached) return;
    listenersAttached = false;
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (motionMql && typeof motionMql.removeEventListener === 'function') {
      motionMql.removeEventListener('change', onMotionChange);
    }
    motionMql = null;
  };

  const resetVisualState = () => {
    visualState.intensity = 0;
    visualState.bass = 0;
    visualState.mid = 0;
    visualState.high = 0;
    visualState.energy = 0;
    visualState.onset = 0;
    visualState.dropPulse = 0;
    visualState.hueShift = 0;
    visualState.swirl = 0;
    visualState.actIndex = 0;
    visualState.timeSec = 0;
    visualState.actProgress = 0;
    visualState.dropIndex = -1;
    visualState.reducedMotion = reducedMotion;
    visualState.morphKey = null;
    visualState.morphScale = 1;
    visualState.morphSpinBoost = 0;
    visualState.morphFlash = 0;
    visualState.morphSpinMultiplier = 1;
    visualState.headFrame = null;
  };

  const warmInitialAssets = (atlas: RetroAtlasData) => {
    const highPriorityUrls: string[] = [];
    // Pre-warm Act I sprites (first 16)
    const spriteLimit = Math.min(16, atlas.orbitSprites.length);
    for (let i = 0; i < spriteLimit; i += 1) {
      highPriorityUrls.push(atlas.orbitSprites[i].url);
    }
    // Pre-warm first 5 rising sections
    const secLimit = Math.min(5, atlas.risingSections.length);
    for (let i = 0; i < secLimit; i += 1) {
      highPriorityUrls.push(...collectSectionAssetUrls(atlas.risingSections[i]));
    }
    assetCache.enqueue(highPriorityUrls, 'high');
  };

  const runPrewarm = async (): Promise<void> => {
    if (disposed) return;
    audio.prewarm();
    headImpostor.prewarm();
    ensureHeadCollarUploaded();

    const [mapResult, atlasResult] = await Promise.allSettled([
      loadAudioMapOnce(),
      loadRetroAtlasOnce(),
      morphManager.prewarm(),
    ]);

    if (disposed) return;

    if (mapResult.status === 'fulfilled') {
      sampler.attach(mapResult.value);
    }
    if (atlasResult.status === 'fulfilled') {
      loadedAtlas = atlasResult.value;
      overlay.setAtlas(loadedAtlas);
      warmInitialAssets(loadedAtlas);
    }
    prewarmReady = true;
  };

  const finishTeardown = () => {
    active = false;
    exiting = false;
    detachListeners();
    morphManager.reset();
    nlHeadChain.dispose();
    headImpostor.dispose();
    glAssets?.deletePackedAsset(HEAD_COLLAR_ASSET_KEY);
    overlay.dispose();
    audio.dispose();
    assetCache.clear();
    resetVisualState();
    onStateUpdate?.(visualState);
    onExit();
  };

  const controller: HallucinationController = {
    async prewarm(): Promise<void> {
      if (disposed) return;
      if (prewarmReady) return;
      if (!prewarmPromise) {
        prewarmPromise = runPrewarm();
      }
      await prewarmPromise;
    },

    async start(): Promise<void> {
      if (disposed || active) return;
      active = true;
      exiting = false;
      paused = document.hidden;
      reducedMotion = readReducedMotion();
      sampler.reset();
      attachListeners();

      // Start native dual-deck audio synchronously in the same tick
      audio.start();
      morphManager.start();
      ensureHeadCollarUploaded();
      headImpostor.start();
      nlHeadChain.start();
      if (paused) {
        audio.setPaused(true);
      }

      if (prewarmReady && loadedAtlas) {
        overlay.mount(loadedAtlas);
        return;
      }

      if (!prewarmPromise) {
        prewarmPromise = runPrewarm();
      }
      await prewarmPromise;

      if (disposed || !active) return;
      if (loadedAtlas) {
        overlay.mount(loadedAtlas);
      }
    },

    stop(): void {
      if (disposed || !active || exiting) return;
      exiting = true;
      morphManager.beginExit();
      headImpostor.beginExit();
      nlHeadChain.beginExit();
      audio.beginFadeOut(() => {
        if (!disposed) {
          finishTeardown();
        }
      });
    },

    step(dt: number, _nowMs: number, camYaw = 0, camPitch = 0.58): HallucinationVisualState {
      if (disposed || !active) {
        return visualState;
      }

      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const trackTime = audio.tick(safeDt);
      const env = audio.getMasterEnvelope();

      if (!active) {
        return visualState;
      }

      const signal = sampler.sampleAt(trackTime, safeDt, env, reducedMotion);

      visualState.intensity = signal.intensity;
      visualState.bass = signal.bass;
      visualState.mid = signal.mid;
      visualState.high = signal.high;
      visualState.energy = signal.energy;
      visualState.onset = signal.onset;
      visualState.dropPulse = signal.dropPulse;
      visualState.hueShift = signal.hueShift;
      visualState.swirl = signal.swirl;
      visualState.actIndex = signal.actIndex;
      visualState.timeSec = signal.timeSec;
      visualState.actProgress = signal.actProgress;
      visualState.dropIndex = signal.dropIndex;
      visualState.reducedMotion = signal.reducedMotion;

      const morph = morphManager.step(safeDt, visualState);
      visualState.morphKey = morph.renderKey;
      visualState.morphScale = morph.morphScale;
      visualState.morphSpinBoost = morph.morphSpinBoost;
      visualState.morphFlash = morph.morphFlash;
      visualState.morphSpinMultiplier = morph.targetSpinMultiplier;
      visualState.headFrame = headImpostor.step(
        safeDt,
        signal,
        camYaw,
        camPitch,
        morph.hasSolidCenter,
      );

      overlay.update(signal, env, safeDt, audio.isAudioBlocked());
      nlHeadChain.step(safeDt, signal);
      onStateUpdate?.(visualState);
      return visualState;
    },

    setPaused(nextPaused: boolean): void {
      paused = nextPaused;
      if (active && !disposed) {
        audio.setPaused(paused || document.hidden);
      }
    },

    unlockAudioFromGesture(): void {
      if (active && !disposed) {
        audio.unlockFromGesture();
      }
    },

    isActive(): boolean {
      return active;
    },

    isExiting(): boolean {
      return exiting;
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      active = false;
      exiting = false;
      detachListeners();
      morphManager.reset();
      nlHeadChain.dispose();
      headImpostor.dispose();
      glAssets?.deletePackedAsset(HEAD_COLLAR_ASSET_KEY);
      overlay.dispose();
      audio.dispose();
      assetCache.clear();
      resetVisualState();
    },
  };

  return controller;
}
