/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Layered 528x640 portrait sprite rig for Elohim Concierge V6.0.
 * Direct-child z-index stack: base/plate(1) < mouth(2) < eyes(3) < face+blush(4)
 * < WebGL/fallback natural black hair(5) < pose(6) < Tier2 sprite(7) < hitboxes(9).
 */

import { memo, type CSSProperties, useEffect, useRef } from 'react';
import { ELOHIM_ANATOMY_ZONES, triggerAnatomyZoneTap } from './elohimAnatomyZones';
import type { ElohimRecoilEvent } from './elohimReactionBus';
import { ELOHIM_SPRITE_LAYERS } from './elohimSpriteManifest';
import type {
  ElohimEyeLayer, ElohimFaceOverride, ElohimMouthLayer, ElohimPoseLayer, ElohimStageState,
} from './elohimTypes';
import { useElohimHairRig } from './useElohimHairRig';
import { useElohimHairWebGL } from './useElohimHairWebGL';
import {
  applyRecoilImpulse, createRecoilPhysics, type ElohimRecoilPhysics,
  useElohimBlink, useElohimBreathingAndGaze, useElohimIdleTilt,
  useElohimPresenceReflex, usePrefersReducedMotion,
} from './useElohimRigIdleLoops';
import type { ActiveElohimSpriteAnim } from './useElohimSpriteAnim';
import './elohimTactileVfx.css';

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

export interface ElohimPortraitRigProps {
  eyes: ElohimEyeLayer; mouth: ElohimMouthLayer; faceOverride: ElohimFaceOverride;
  pose: ElohimPoseLayer; stageState: ElohimStageState;
  activeSpriteAnim?: ActiveElohimSpriteAnim | null; touchEyeOverride?: ElohimEyeLayer;
  blushActive?: boolean; recoilEvent?: ElohimRecoilEvent; fogLightWrap?: number;
}

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/elohim/`;
const NON_MOUTH_POKE_FACES: ReadonlySet<ElohimFaceOverride> = new Set([
  'face_cheek_left_poke', 'face_cheek_right_poke', 'face_nose_scrunch',
]);

export const ElohimPortraitRig = memo(function ElohimPortraitRig({
  eyes, mouth, faceOverride, pose, stageState, activeSpriteAnim = null,
  touchEyeOverride = 'none', blushActive = false, recoilEvent, fogLightWrap,
}: ElohimPortraitRigProps) {
  const rigRef = useRef<HTMLDivElement | null>(null);
  const hairElRef = useRef<HTMLImageElement | null>(null);
  const hairCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);
  const recoilRef = useRef<ElohimRecoilPhysics>(createRecoilPhysics());

  const prefersReducedMotion = usePrefersReducedMotion();
  const isSpriteVisible = Boolean(activeSpriteAnim && activeSpriteAnim.isDecoded);

  useEffect(() => {
    if (recoilEvent && recoilEvent.nonce > 0 && !prefersReducedMotion) {
      applyRecoilImpulse(recoilRef.current, recoilEvent.dir);
    }
  }, [recoilEvent, prefersReducedMotion]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as IdleCallbackWindow;
    let cancelled = false;
    const decodePatches = () => {
      if (cancelled) return;
      for (const img of layerRefs.current) {
        if (img && typeof img.decode === 'function') void img.decode().catch(() => {});
      }
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(decodePatches, { timeout: 1100 });
      return () => { cancelled = true; win.cancelIdleCallback?.(idleId); };
    }
    const timerId = window.setTimeout(decodePatches, 280);
    return () => { cancelled = true; window.clearTimeout(timerId); };
  }, []);

  const hair = useElohimHairRig(ASSET_BASE);
  const { isWebGLActive: isHairWebGLActive } = useElohimHairWebGL({
    canvasRef: hairCanvasRef, rigRef, assetBase: ASSET_BASE,
    hairStackReady: hair.hairStackReady, isSpriteVisible, prefersReducedMotion, fogLightWrap,
  });

  const idleTilt = useElohimIdleTilt(
    !isSpriteVisible && stageState === 'idle' && pose === 'none' && faceOverride === 'none' && touchEyeOverride === 'none' && !prefersReducedMotion,
  );
  const blinkEye = useElohimBlink(
    !isSpriteVisible && pose === 'none' && idleTilt === 'none' && faceOverride === 'none' && touchEyeOverride === 'none' && eyes !== 'eyes_thinking' && !prefersReducedMotion,
  );
  const { settleMouth, welcomeBlink } = useElohimPresenceReflex(stageState, faceOverride, isSpriteVisible, prefersReducedMotion);

  useElohimBreathingAndGaze(rigRef, hairElRef, recoilRef, prefersReducedMotion, isSpriteVisible, isHairWebGLActive);

  const activePose: ElohimPoseLayer = pose !== 'none' ? pose : idleTilt;
  const hasPose = activePose !== 'none';
  const preserveSpeechMouth = stageState === 'speaking' && mouth !== 'none' && NON_MOUTH_POKE_FACES.has(faceOverride);
  const hasFace = !hasPose && faceOverride !== 'none' && touchEyeOverride === 'none' && !preserveSpeechMouth;
  const effectiveEyes: ElohimEyeLayer =
    touchEyeOverride !== 'none' ? touchEyeOverride : welcomeBlink !== 'none' ? welcomeBlink : blinkEye !== 'none' ? blinkEye : eyes;
  const effectiveMouth: ElohimMouthLayer = mouth !== 'none' ? mouth : settleMouth;

  let spriteAnimStyle: CSSProperties | undefined;
  if (isSpriteVisible && activeSpriteAnim) {
    const { spec, frameIndex, resolvedUrl } = activeSpriteAnim;
    const col = frameIndex % spec.cols;
    const row = Math.floor(frameIndex / spec.cols);
    spriteAnimStyle = {
      backgroundImage: `url("${resolvedUrl}")`,
      backgroundSize: `${spec.cols * 100}% ${spec.rows * 100}%`,
      backgroundPosition: `${(col / (spec.cols - 1)) * 100}% ${(row / (spec.rows - 1)) * 100}%`,
    };
  }

  return (
    <div className="elohim-portrait-stage" data-stage-state={stageState}>
      <div ref={rigRef} className="elohim-portrait-rig" data-sprite-playing={isSpriteVisible ? 'true' : 'false'}>
        <img
          src={`${ASSET_BASE}base_idle.webp`} alt="NL" width={528} height={640}
          loading="eager" decoding="sync" fetchPriority="high" draggable={false}
          data-swapped={hair.hairStackReady ? 'true' : 'false'} className="elohim-base-img"
        />
        {hair.hairStackReady && (
          <img
            src={hair.basePlateSrc} alt="" aria-hidden="true" width={528} height={640}
            loading="eager" decoding="sync" draggable={false}
            data-ready="true" className="elohim-base-img elohim-base-plate"
          />
        )}
        {ELOHIM_SPRITE_LAYERS.map((layer, index) => {
          const isActive = layer.group === 'pose'
            ? hasPose && activePose === layer.id
            : layer.group === 'face'
              ? hasFace && faceOverride === layer.id
              : !hasPose && !hasFace && (
                (layer.group === 'eyes' && effectiveEyes === layer.id) ||
                (layer.group === 'mouth' && effectiveMouth === layer.id)
              );
          return (
            <img
              key={layer.id} ref={(node) => { layerRefs.current[index] = node; }}
              src={`${ASSET_BASE}${layer.file}`} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false}
              data-group={layer.group} data-active={isActive ? 'true' : 'false'} className="elohim-sprite-layer"
              style={{ left: layer.left, top: layer.top, width: layer.width, height: layer.height }}
            />
          );
        })}
        <div className="elohim-blush-layer" data-active={blushActive && !hasPose ? 'true' : 'false'} aria-hidden="true" />
        {hair.hairStackReady && !prefersReducedMotion && (
          <canvas
            ref={hairCanvasRef} width={528} height={640} aria-hidden="true"
            data-ready={isHairWebGLActive ? 'true' : 'false'} className="elohim-hair-layer"
          />
        )}
        {hair.hairStackReady && !isHairWebGLActive && (
          <img
            ref={hairElRef} src={hair.hairSrc} alt="" aria-hidden="true" width={528} height={640}
            loading="eager" decoding="sync" draggable={false}
            data-ready="true" className="elohim-hair-layer"
          />
        )}
        {spriteAnimStyle && <div className="elohim-sprite-anim" style={spriteAnimStyle} aria-hidden="true" />}
        <div className="elohim-hit-layer">
          {ELOHIM_ANATOMY_ZONES.map((zone) => (
            <button
              key={zone.id} type="button" className="elohim-hit-zone" tabIndex={-1} aria-hidden="true"
              style={{ left: zone.left, top: zone.top, width: zone.width, height: zone.height }}
              onClick={(e) => {
                e.stopPropagation();
                if (zone.id !== 'crown_hair') triggerAnatomyZoneTap(zone.id);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
