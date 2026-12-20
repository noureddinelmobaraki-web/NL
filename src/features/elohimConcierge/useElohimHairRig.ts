/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Separated hair rig for Elohim Concierge V5.5: zero-pop LCP swap (`base_bald` + `hair_*`),
 * crown bounce, 5-tap Bald Pop easter egg, and 600ms long-press color-shift with
 * mount/request-ID/blur/visibility lifecycle guards.
 */

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { emitElohimReaction } from './elohimReactionBus';
import { ELOHIM_HAIR_ASSETS } from './elohimSpriteManifest';
import type { ElohimHairMode, ElohimHairPopPhase } from './elohimTypes';

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

const HAIR_MODE_KEY = 'nl_elohim_hair_mode';
const HAIR_MODES: readonly ElohimHairMode[] = ['black', 'white', 'neon_gold', 'crimson'];
const HAIR_FILTERS: Readonly<Record<ElohimHairMode, string | undefined>> = {
  black: undefined,
  white: undefined,
  neon_gold: 'sepia(0.95) saturate(3.2) hue-rotate(-8deg) brightness(1.06)',
  crimson: 'sepia(0.85) saturate(4.2) hue-rotate(-48deg) brightness(0.92)',
};

function readHairMode(): ElohimHairMode {
  if (typeof window === 'undefined') return 'black';
  try {
    const raw = window.localStorage.getItem(HAIR_MODE_KEY);
    if (raw && (HAIR_MODES as readonly string[]).includes(raw)) return raw as ElohimHairMode;
  } catch { /* ignore private mode */ }
  return 'black';
}

function decodeAsset(url: string): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(false);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  if (typeof img.decode === 'function') return img.decode().then(() => img.naturalWidth > 0).catch(() => false);
  return new Promise<boolean>((r) => { img.onload = () => r(img.naturalWidth > 0); img.onerror = () => r(false); });
}

export function useElohimHairRig(assetBase: string, isSpritePlaying: boolean) {
  const [hairStackReady, setHairStackReady] = useState(false);
  const [hairMode, setHairMode] = useState<ElohimHairMode>(() => readHairMode());
  const [rawPopPhase, setRawPopPhase] = useState<ElohimHairPopPhase>('seated');
  const [bounceNonce, setBounceNonce] = useState(0);

  const mountedRef = useRef(true);
  const spritePlayingRef = useRef(isSpritePlaying);
  const cycleReqIdRef = useRef(0);
  const whiteReadyRef = useRef(false);
  const longPressRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressConsumedRef = useRef(false);
  const crownTapsRef = useRef<number[]>([]);
  const crownStepRef = useRef(0);
  const popTimersRef = useRef<number[]>([]);

  useEffect(() => { spritePlayingRef.current = isSpritePlaying; }, [isSpritePlaying]);

  const clearPopTimers = useCallback(() => {
    for (const id of popTimersRef.current) window.clearTimeout(id);
    popTimersRef.current = [];
  }, []);

  const clearLongPress = useCallback(() => {
    pressOriginRef.current = null;
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let rafId = 0;
    const win = window as unknown as IdleCallbackWindow;
    const start = () => {
      if (cancelled) return;
      const tasks = [
        decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.baseBald}`),
        decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.hairBlack}`),
      ];
      if (readHairMode() !== 'black') {
        tasks.push(decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.hairWhite}`).then((ok) => {
          if (ok) whiteReadyRef.current = true;
          return ok;
        }));
      }
      void Promise.all(tasks).then((res) => {
        if (!cancelled && res[0] && res[1]) {
          rafId = window.requestAnimationFrame(() => { if (!cancelled) setHairStackReady(true); });
        }
      });
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(start, { timeout: 1100 });
      return () => { cancelled = true; win.cancelIdleCallback?.(idleId); window.cancelAnimationFrame(rafId); };
    }
    const timerId = window.setTimeout(start, 300);
    return () => { cancelled = true; window.clearTimeout(timerId); window.cancelAnimationFrame(rafId); };
  }, [assetBase]);

  useEffect(() => {
    if (!isSpritePlaying) return;
    clearPopTimers();
    clearLongPress();
    const id = window.setTimeout(() => setRawPopPhase('seated'), 0);
    return () => window.clearTimeout(id);
  }, [isSpritePlaying, clearPopTimers, clearLongPress]);

  useEffect(() => {
    mountedRef.current = true;
    const onBlur = () => clearLongPress();
    const onVis = () => { if (document.hidden) clearLongPress(); };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      mountedRef.current = false;
      cycleReqIdRef.current += 1;
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      clearPopTimers();
      clearLongPress();
    };
  }, [clearPopTimers, clearLongPress]);

  const cycleHairMode = useCallback(() => {
    if (!mountedRef.current || spritePlayingRef.current) return;
    const reqId = ++cycleReqIdRef.current;
    const next = HAIR_MODES[(HAIR_MODES.indexOf(hairMode) + 1) % HAIR_MODES.length];
    const apply = () => {
      if (!mountedRef.current || spritePlayingRef.current || cycleReqIdRef.current !== reqId) return;
      try { window.localStorage.setItem(HAIR_MODE_KEY, next); } catch { /* ignore */ }
      setHairMode(next);
      setBounceNonce((n) => n + 1);
      emitElohimReaction({ source: 'touch', face: 'face_smirk', recoil: 'up', durationMs: 950, priority: 3 });
    };
    if (next !== 'black' && !whiteReadyRef.current) {
      void decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.hairWhite}`).then((ok) => {
        if (ok) whiteReadyRef.current = true;
        apply();
      });
      return;
    }
    apply();
  }, [assetBase, hairMode]);

  const onCrownPointerDown = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    if (isSpritePlaying) return;
    clearLongPress();
    longPressConsumedRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressRef.current = window.setTimeout(() => {
      longPressRef.current = null;
      pressOriginRef.current = null;
      longPressConsumedRef.current = true;
      cycleHairMode();
    }, 600);
  }, [isSpritePlaying, clearLongPress, cycleHairMode]);

  const onCrownPointerMove = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    const origin = pressOriginRef.current;
    if (origin && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 8) clearLongPress();
  }, [clearLongPress]);

  const onCrownClick = useCallback(() => {
    if (longPressConsumedRef.current) { longPressConsumedRef.current = false; return; }
    if (isSpritePlaying || rawPopPhase !== 'seated') return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const recent = crownTapsRef.current.filter((t) => now - t <= 3500);
    recent.push(now); crownTapsRef.current = recent;
    if (hairStackReady && recent.length >= 5) {
      crownTapsRef.current = []; clearPopTimers(); setRawPopPhase('launching');
      emitElohimReaction({ source: 'touch', face: 'surprised_oh', recoil: 'up', durationMs: 2200, priority: 3 });
      popTimersRef.current.push(
        window.setTimeout(() => setRawPopPhase('bald_hold'), 380),
        window.setTimeout(() => setRawPopPhase('dropping'), 2200),
        window.setTimeout(() => setRawPopPhase('seated'), 2620),
      );
      return;
    }
    setBounceNonce((n) => n + 1);
    const step = crownStepRef.current++;
    emitElohimReaction({ source: 'touch', face: step % 2 === 0 ? 'happy_eyes_smile' : 'face_wink', recoil: 'down', durationMs: 1650, priority: 3 });
  }, [isSpritePlaying, rawPopPhase, hairStackReady, clearPopTimers]);

  const popPhase: ElohimHairPopPhase = isSpritePlaying ? 'seated' : rawPopPhase;
  const hairFile = hairMode === 'black' ? ELOHIM_HAIR_ASSETS.hairBlack : ELOHIM_HAIR_ASSETS.hairWhite;
  return {
    hairStackReady, hairMode, hairSrc: `${assetBase}${hairFile}`, baldSrc: `${assetBase}${ELOHIM_HAIR_ASSETS.baseBald}`,
    hairFilter: HAIR_FILTERS[hairMode], popPhase, isBaldActive: hairStackReady && (popPhase === 'launching' || popPhase === 'bald_hold'),
    bounceNonce, onCrownPointerDown, onCrownPointerMove, onCrownPointerUp: clearLongPress, onCrownPointerCancel: clearLongPress, onCrownClick,
  };
}
