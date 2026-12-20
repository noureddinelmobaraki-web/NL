/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Layered 528x640 portrait sprite rig for Elohim Concierge.
 * Uses static percentage coordinates matching `public/assets/elohim/elohim_sprites.json`,
 * keeps all 9 expression patches permanently mounted (`CLS = 0`), pre-decodes them during
 * browser idle time, and drives a 5s asymmetric breathing loop via requestAnimationFrame.
 */

import { memo, useEffect, useRef } from 'react';
import type {
  ElohimEyeLayer,
  ElohimFaceOverride,
  ElohimMouthLayer,
  ElohimStageState,
} from './elohimTypes';

interface SpriteLayerSpec {
  id: string;
  file: string;
  group: 'mouth' | 'eyes' | 'face';
  left: string;
  top: string;
  width: string;
  height: string;
}

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/elohim/`;

const SPRITE_LAYERS: readonly SpriteLayerSpec[] = [
  { id: 'mouth_small', file: 'mouth_small.webp', group: 'mouth', left: '31.061%', top: '36.562%', width: '37.879%', height: '16.875%' },
  { id: 'mouth_open', file: 'mouth_open.webp', group: 'mouth', left: '31.061%', top: '36.562%', width: '37.879%', height: '16.875%' },
  { id: 'mouth_soft_smile', file: 'mouth_soft_smile.webp', group: 'mouth', left: '31.061%', top: '36.562%', width: '37.879%', height: '16.875%' },
  { id: 'mouth_smile', file: 'mouth_smile.webp', group: 'mouth', left: '31.061%', top: '36.562%', width: '37.879%', height: '16.875%' },
  { id: 'eyes_look_down', file: 'eyes_look_down.webp', group: 'eyes', left: '28.030%', top: '20.938%', width: '43.939%', height: '15.625%' },
  { id: 'eyes_look_side', file: 'eyes_look_side.webp', group: 'eyes', left: '28.030%', top: '20.938%', width: '43.939%', height: '15.625%' },
  { id: 'eyes_thinking', file: 'eyes_thinking.webp', group: 'eyes', left: '28.030%', top: '20.938%', width: '43.939%', height: '15.625%' },
  { id: 'happy_eyes_smile', file: 'happy_eyes_smile.webp', group: 'face', left: '28.030%', top: '20.938%', width: '43.939%', height: '33.594%' },
  { id: 'surprised_oh', file: 'surprised_oh.webp', group: 'face', left: '28.030%', top: '20.938%', width: '43.939%', height: '33.594%' },
] as const;

export interface ElohimPortraitRigProps {
  eyes: ElohimEyeLayer;
  mouth: ElohimMouthLayer;
  faceOverride: ElohimFaceOverride;
  stageState: ElohimStageState;
}

const BREATH_PERIOD_MS = 5000;
const INHALE_FRACTION = 0.38;

export const ElohimPortraitRig = memo(function ElohimPortraitRig({
  eyes,
  mouth,
  faceOverride,
  stageState,
}: ElohimPortraitRigProps) {
  const rigRef = useRef<HTMLDivElement | null>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as IdleCallbackWindow;
    let cancelled = false;

    const decodePatches = () => {
      if (cancelled) return;
      for (const img of layerRefs.current) {
        if (img && typeof img.decode === 'function') {
          void img.decode().catch(() => {});
        }
      }
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(decodePatches, { timeout: 900 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(decodePatches, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rigEl = rigRef.current;
    if (!rigEl) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      rigEl.style.transform = '';
      return;
    }

    let rafId = 0;
    const startMs = performance.now();

    const tick = (now: number) => {
      const phase = ((now - startMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
      let breath: number;
      if (phase < INHALE_FRACTION) {
        const t = phase / INHALE_FRACTION;
        breath = 0.5 - 0.5 * Math.cos(t * Math.PI);
      } else {
        const t = (phase - INHALE_FRACTION) / (1 - INHALE_FRACTION);
        breath = 0.5 + 0.5 * Math.cos(t * Math.PI);
      }

      const dy = -breath * 4.2;
      const scaleY = 1 + breath * 0.0115;
      const scaleX = 1 - breath * 0.004;
      rigEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      rigEl.style.transform = '';
    };
  }, []);

  const hasFaceOverride = faceOverride !== 'none';

  return (
    <div className="elohim-portrait-stage" data-stage-state={stageState}>
      <div ref={rigRef} className="elohim-portrait-rig">
        <img
          src={`${ASSET_BASE}base_idle.webp`}
          alt="Elohim"
          width={528}
          height={640}
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          draggable={false}
          className="elohim-base-img"
        />
        {SPRITE_LAYERS.map((layer, index) => {
          const isActive =
            layer.group === 'face'
              ? hasFaceOverride && faceOverride === layer.id
              : !hasFaceOverride &&
                ((layer.group === 'eyes' && eyes === layer.id) ||
                  (layer.group === 'mouth' && mouth === layer.id));

          return (
            <img
              key={layer.id}
              ref={(node) => {
                layerRefs.current[index] = node;
              }}
              src={`${ASSET_BASE}${layer.file}`}
              alt=""
              aria-hidden="true"
              loading="eager"
              decoding="async"
              draggable={false}
              data-active={isActive ? 'true' : 'false'}
              className="elohim-sprite-layer"
              style={{
                left: layer.left,
                top: layer.top,
                width: layer.width,
                height: layer.height,
              }}
            />
          );
        })}
      </div>
    </div>
  );
});
