/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Layered 528x640 portrait sprite rig for Elohim Concierge.
 * Uses 22 verified micro-patches from `elohimSpriteManifest`, interactive
 * anatomy touch hitboxes, strict pose > face > eyes+mouth precedence, organic
 * human blinking, idle head tilts, and a single 5s breathing + desktop gaze rAF loop.
 */

import { memo, type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';
import { ELOHIM_ANATOMY_ZONES, triggerAnatomyZoneTap } from './elohimAnatomyZones';
import { ELOHIM_SPRITE_LAYERS } from './elohimSpriteManifest';
import type {
  ElohimEyeLayer,
  ElohimFaceOverride,
  ElohimMouthLayer,
  ElohimPoseLayer,
  ElohimStageState,
} from './elohimTypes';
import type { ActiveElohimSpriteAnim } from './useElohimSpriteAnim';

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
}

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/elohim/`;
const BREATH_PERIOD_MS = 5000;
const INHALE_FRACTION = 0.38;

function useElohimBlink(enabled: boolean): ElohimEyeLayer {
  const [blinkEye, setBlinkEye] = useState<ElohimEyeLayer>('none');
  useEffect(() => {
    if (!enabled) { setBlinkEye('none'); return; }
    const timers: number[] = [];
    let cancelled = false;
    const after = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    const runBlink = (isDouble: boolean) => {
      if (cancelled) return;
      setBlinkEye('eyes_half_blink');
      after(() => {
        if (cancelled) return;
        setBlinkEye('eyes_closed');
        after(() => {
          if (cancelled) return;
          setBlinkEye('eyes_half_blink');
          after(() => {
            if (cancelled) return;
            setBlinkEye('none');
            if (!isDouble && Math.random() < 0.15) after(() => runBlink(true), 130);
            else after(() => runBlink(false), 2800 + Math.random() * 3000);
          }, 55);
        }, 90);
      }, 55);
    };
    after(() => runBlink(false), 2800 + Math.random() * 3000);
    return () => { cancelled = true; for (const id of timers) window.clearTimeout(id); setBlinkEye('none'); };
  }, [enabled]);
  return blinkEye;
}

function useElohimIdleTilt(enabled: boolean): ElohimPoseLayer {
  const [idleTilt, setIdleTilt] = useState<ElohimPoseLayer>('none');
  useEffect(() => {
    if (!enabled) { setIdleTilt('none'); return; }
    const timers: number[] = [];
    let cancelled = false;
    const scheduleTilt = () => {
      timers.push(window.setTimeout(() => {
        if (cancelled) return;
        setIdleTilt(Math.random() < 0.5 ? 'pose_head_tilt_left' : 'pose_head_tilt_right');
        timers.push(window.setTimeout(() => {
          if (cancelled) return;
          setIdleTilt('none');
          scheduleTilt();
        }, 1900));
      }, 7500 + Math.random() * 5500));
    };
    scheduleTilt();
    return () => { cancelled = true; for (const id of timers) window.clearTimeout(id); setIdleTilt('none'); };
  }, [enabled]);
  return idleTilt;
}

function useElohimBreathingAndGaze(rigRef: RefObject<HTMLDivElement | null>, reduced: boolean): void {
  useEffect(() => {
    const rigEl = rigRef.current;
    if (typeof window === 'undefined' || !rigEl) return;
    if (reduced) { rigEl.style.transform = ''; return; }

    const pointerTarget = { x: 0, y: 0 };
    let curX = 0;
    let curY = 0;
    const canHover = window.matchMedia('(hover: hover)').matches;
    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.x = Math.max(-1, Math.min(1, (e.clientX / (window.innerWidth || 1)) * 2 - 1));
      pointerTarget.y = Math.max(-1, Math.min(1, (e.clientY / (window.innerHeight || 1)) * 2 - 1));
    };
    if (canHover) window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    const startMs = performance.now();
    const tick = (now: number) => {
      const phase = ((now - startMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
      const breath = phase < INHALE_FRACTION
        ? 0.5 - 0.5 * Math.cos((phase / INHALE_FRACTION) * Math.PI)
        : 0.5 + 0.5 * Math.cos(((phase - INHALE_FRACTION) / (1 - INHALE_FRACTION)) * Math.PI);

      curX += (pointerTarget.x - curX) * 0.06;
      curY += (pointerTarget.y - curY) * 0.06;
      const dx = curX * 3.5;
      const dy = -breath * 4.2 + curY * 2;
      const rot = curX * 0.65;
      const scaleY = 1 + breath * 0.0115;
      const scaleX = 1 - breath * 0.004;
      rigEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (canHover) window.removeEventListener('pointermove', onPointerMove);
      window.cancelAnimationFrame(rafId);
      rigEl.style.transform = '';
    };
  }, [rigRef, reduced]);
}

export const ElohimPortraitRig = memo(function ElohimPortraitRig({
  eyes, mouth, faceOverride, pose, stageState, activeSpriteAnim = null,
}: ElohimPortraitRigProps) {
  const rigRef = useRef<HTMLDivElement | null>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);
  const prefersReducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSpriteVisible = Boolean(activeSpriteAnim && activeSpriteAnim.isDecoded);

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

  const idleTilt = useElohimIdleTilt(!isSpriteVisible && stageState === 'idle' && pose === 'none' && faceOverride === 'none' && !prefersReducedMotion);
  const blinkEye = useElohimBlink(!isSpriteVisible && pose === 'none' && idleTilt === 'none' && faceOverride === 'none' && eyes !== 'eyes_thinking' && !prefersReducedMotion);
  useElohimBreathingAndGaze(rigRef, prefersReducedMotion);

  const activePose: ElohimPoseLayer = pose !== 'none' ? pose : idleTilt;
  const hasPose = activePose !== 'none';
  const hasFace = !hasPose && faceOverride !== 'none';
  const effectiveEyes: ElohimEyeLayer = blinkEye !== 'none' ? blinkEye : eyes;

  let spriteAnimStyle: CSSProperties | undefined;
  if (isSpriteVisible && activeSpriteAnim) {
    const { spec, frameIndex, resolvedUrl } = activeSpriteAnim;
    const col = frameIndex % spec.cols;
    const row = Math.floor(frameIndex / spec.cols);
    const xPct = (col / (spec.cols - 1)) * 100;
    const yPct = (row / (spec.rows - 1)) * 100;
    spriteAnimStyle = {
      backgroundImage: `url("${resolvedUrl}")`,
      backgroundSize: `${spec.cols * 100}% ${spec.rows * 100}%`,
      backgroundPosition: `${xPct}% ${yPct}%`,
    };
  }

  return (
    <div className="elohim-portrait-stage" data-stage-state={stageState}>
      <div ref={rigRef} className="elohim-portrait-rig" data-sprite-playing={isSpriteVisible ? 'true' : 'false'}>
        <img
          src={`${ASSET_BASE}base_idle.webp`} alt="NL" width={528} height={640}
          loading="eager" decoding="sync" fetchPriority="high" draggable={false} className="elohim-base-img"
        />
        {ELOHIM_SPRITE_LAYERS.map((layer, index) => {
          const isActive = layer.group === 'pose'
            ? hasPose && activePose === layer.id
            : layer.group === 'face'
              ? hasFace && faceOverride === layer.id
              : !hasPose && !hasFace && ((layer.group === 'eyes' && effectiveEyes === layer.id) || (layer.group === 'mouth' && mouth === layer.id));

          return (
            <img
              key={layer.id}
              ref={(node) => { layerRefs.current[index] = node; }}
              src={`${ASSET_BASE}${layer.file}`} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false}
              data-group={layer.group} data-active={isActive ? 'true' : 'false'} className="elohim-sprite-layer"
              style={{ left: layer.left, top: layer.top, width: layer.width, height: layer.height }}
            />
          );
        })}
        {spriteAnimStyle && <div className="elohim-sprite-anim" style={spriteAnimStyle} aria-hidden="true" />}
        <div className="elohim-hit-layer">
          {ELOHIM_ANATOMY_ZONES.map((zone) => (
            <button
              key={zone.id} type="button" className="elohim-hit-zone" tabIndex={-1} aria-hidden="true"
              style={{ left: zone.left, top: zone.top, width: zone.width, height: zone.height }}
              onClick={(e) => { e.stopPropagation(); triggerAnatomyZoneTap(zone.id); }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
