/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Layered 528x640 portrait sprite rig for Elohim Concierge V5.5.
 * Direct-child z-index stack: base(1) < mouth(2) < eyes(3) < face+blush(4)
 * < WebGL/fallback hair(5) < pose(6) < Tier2 sprite(7) < negative trail(8) < hitboxes(9).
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
import { useElohimNegativeTrail } from './useElohimNegativeTrail';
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
  eyes: ElohimEyeLayer;
  mouth: ElohimMouthLayer;
  faceOverride: ElohimFaceOverride;
  pose: ElohimPoseLayer;
  stageState: ElohimStageState;
  activeSpriteAnim?: ActiveElohimSpriteAnim | null;
  touchEyeOverride?: ElohimEyeLayer;
  blushActive?: boolean;
  recoilEvent?: ElohimRecoilEvent;
}

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/elohim/`;
const NON_MOUTH_POKE_FACES: ReadonlySet<ElohimFaceOverride> = new Set([
  'face_cheek_left_poke', 'face_cheek_right_poke', 'face_nose_scrunch',
]);

export const ElohimPortraitRig = memo(function ElohimPortraitRig({
  eyes, mouth, faceOverride, pose, stageState, activeSpriteAnim = null,
  touchEyeOverride = 'none', blushActive = false, recoilEvent,
}: ElohimPortraitRigProps) {
  const rigRef = useRef<HTMLDivElement | null>(null);
  const baseImgRef = useRef<HTMLImageElement | null>(null);
  const baldImgRef = useRef<HTMLImageElement | null>(null);
  const hairElRef = useRef<HTMLImageElement | null>(null);
  const hairCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);
  const recoilRef = useRef<ElohimRecoilPhysics>(createRecoilPhysics());
  const prevHairModeRef = useRef<string | null>(null);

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

  const hair = useElohimHairRig(ASSET_BASE, isSpriteVisible);
  const { isWebGLActive: isHairWebGLActive, triggerGust } = useElohimHairWebGL({
    canvasRef: hairCanvasRef, assetBase: ASSET_BASE, hairMode: hair.hairMode,
    hairStackReady: hair.hairStackReady, isSpriteVisible, isBaldActive: hair.isBaldActive, prefersReducedMotion,
  });

  useEffect(() => {
    if (prevHairModeRef.current !== null && prevHairModeRef.current !== hair.hairMode) {
      triggerGust(1.1);
    }
    prevHairModeRef.current = hair.hairMode;
  }, [hair.hairMode, triggerGust]);

  const idleTilt = useElohimIdleTilt(
    !isSpriteVisible && stageState === 'idle' && pose === 'none' && faceOverride === 'none' && touchEyeOverride === 'none' && !prefersReducedMotion,
  );
  const blinkEye = useElohimBlink(
    !isSpriteVisible && pose === 'none' && idleTilt === 'none' && faceOverride === 'none' && touchEyeOverride === 'none' && eyes !== 'eyes_thinking' && !prefersReducedMotion,
  );
  const { settleMouth, welcomeBlink } = useElohimPresenceReflex(stageState, faceOverride, isSpriteVisible, prefersReducedMotion);

  useElohimBreathingAndGaze(rigRef, hairElRef, recoilRef, prefersReducedMotion, isSpriteVisible, isHairWebGLActive);
  const isTouchReactionActive = touchEyeOverride !== 'none' || faceOverride !== 'none' || blushActive;
  const { suppressTrail } = useElohimNegativeTrail({
    canvasRef: trailCanvasRef, rigRef, baseImgRef, baldImgRef, hairImgRef: hairElRef, hairCanvasRef,
    hairStackReady: hair.hairStackReady, isHairWebGLActive,
    isBaldActive: hair.isBaldActive, isTouchReactionActive, enabled: !isSpriteVisible && !prefersReducedMotion,
  });

  const activePose: ElohimPoseLayer = pose !== 'none' ? pose : idleTilt;
  const hasPose = activePose !== 'none';
  const preserveSpeechMouth = stageState === 'speaking' && mouth !== 'none' && NON_MOUTH_POKE_FACES.has(faceOverride);
  const hasFace = !hasPose && faceOverride !== 'none' && touchEyeOverride === 'none' && !preserveSpeechMouth;
  const effectiveEyes: ElohimEyeLayer =
    touchEyeOverride !== 'none' ? touchEyeOverride : welcomeBlink !== 'none' ? welcomeBlink : blinkEye !== 'none' ? blinkEye : eyes;
  const effectiveMouth: ElohimMouthLayer = mouth !== 'none' ? mouth : settleMouth;
  const bounceAttr = hair.bounceNonce === 0 ? 'none' : hair.bounceNonce % 2 === 0 ? 'even' : 'odd';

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
          ref={baseImgRef} src={`${ASSET_BASE}base_idle.webp`} alt="NL" width={528} height={640}
          loading="eager" decoding="sync" fetchPriority="high" draggable={false}
          data-swapped={hair.hairStackReady ? 'true' : 'false'} className="elohim-base-img"
        />
        {hair.hairStackReady && (
          <img
            ref={baldImgRef} src={hair.baldSrc} alt="" aria-hidden="true" width={528} height={640}
            loading="eager" decoding="sync" draggable={false}
            data-ready="true" className="elohim-base-img elohim-base-bald"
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
            data-ready={isHairWebGLActive ? 'true' : 'false'} data-pop-phase={hair.popPhase} data-bounce={bounceAttr}
            className="elohim-hair-layer"
          />
        )}
        {hair.hairStackReady && !isHairWebGLActive && (
          <img
            ref={hairElRef} src={hair.hairSrc} alt="" aria-hidden="true" width={528} height={640}
            loading="eager" decoding="sync" draggable={false}
            data-ready="true" data-pop-phase={hair.popPhase} data-bounce={bounceAttr}
            className="elohim-hair-layer" style={hair.hairFilter ? { filter: hair.hairFilter } : undefined}
          />
        )}
        {spriteAnimStyle && <div className="elohim-sprite-anim" style={spriteAnimStyle} aria-hidden="true" />}
        <canvas ref={trailCanvasRef} width={264} height={320} className="elohim-negative-trail" aria-hidden="true" />
        <div className="elohim-hit-layer">
          {ELOHIM_ANATOMY_ZONES.map((zone) => (
            <button
              key={zone.id} type="button" className="elohim-hit-zone" tabIndex={-1} aria-hidden="true"
              style={{ left: zone.left, top: zone.top, width: zone.width, height: zone.height }}
              onPointerDown={(e) => {
                suppressTrail(450);
                if (zone.id === 'crown_hair') hair.onCrownPointerDown(e);
              }}
              onPointerMove={zone.id === 'crown_hair' ? hair.onCrownPointerMove : undefined}
              onPointerUp={zone.id === 'crown_hair' ? hair.onCrownPointerUp : undefined}
              onPointerCancel={zone.id === 'crown_hair' ? hair.onCrownPointerCancel : undefined}
              onPointerLeave={zone.id === 'crown_hair' ? hair.onCrownPointerCancel : undefined}
              onClick={(e) => {
                e.stopPropagation();
                suppressTrail(450);
                if (zone.id === 'crown_hair') { hair.onCrownClick(); triggerGust(1.0); }
                else { triggerAnatomyZoneTap(zone.id); if (zone.id === 'shoulders') triggerGust(0.75); }
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
