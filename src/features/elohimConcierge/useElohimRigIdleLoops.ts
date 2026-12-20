/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extracted portrait idle loops & living presence reflexes for Elohim Concierge V5.5:
 * reactive reduced-motion, blink, idle tilt, pausable delta-skipped single-rAF
 * breathing+gaze+recoil+hair sway, soft-smile settle, and tab-return blink.
 */

import { type RefObject, useEffect, useRef, useState } from 'react';
import type {
  ElohimEyeLayer, ElohimFaceOverride, ElohimMouthLayer,
  ElohimPoseLayer, ElohimRecoilDir, ElohimStageState,
} from './elohimTypes';

const BREATH_PERIOD_MS = 5000;
const INHALE_FRACTION = 0.38;
const RECOIL_K = 240;
const RECOIL_C = 18;
const TAB_RETURN_MS = 45000;

export interface ElohimRecoilPhysics { x: number; y: number; s: number; vx: number; vy: number; vs: number; }
export function createRecoilPhysics(): ElohimRecoilPhysics { return { x: 0, y: 0, s: 0, vx: 0, vy: 0, vs: 0 }; }

export function applyRecoilImpulse(p: ElohimRecoilPhysics, dir: ElohimRecoilDir): void {
  if (dir === 'left') { p.vx -= 68; p.vy += 8; }
  else if (dir === 'right') { p.vx += 68; p.vy += 8; }
  else if (dir === 'up') { p.vy -= 56; p.vs += 0.14; }
  else if (dir === 'down') { p.vy += 52; p.vs -= 0.16; }
  else if (dir === 'squint') { p.vy += 26; p.vs -= 0.22; }
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  ));
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);
  return reduced;
}

export function useElohimBlink(enabled: boolean): ElohimEyeLayer {
  const [blinkEye, setBlinkEye] = useState<ElohimEyeLayer>('none');
  useEffect(() => {
    if (!enabled) return;
    const timers: number[] = [];
    let cancelled = false;
    const after = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };
    const runBlink = (isDouble: boolean) => {
      if (cancelled) return;
      setBlinkEye('eyes_half_blink');
      after(() => { if (cancelled) return; setBlinkEye('eyes_closed');
        after(() => { if (cancelled) return; setBlinkEye('eyes_half_blink');
          after(() => {
            if (cancelled) return;
            setBlinkEye('none');
            if (!isDouble && Math.random() < 0.15) after(() => runBlink(true), 130);
            else after(() => runBlink(false), 2800 + Math.random() * 3000);
          }, 55);
        }, 90);
      }, 55);
    };
    after(() => { if (!cancelled) setBlinkEye('none'); }, 0);
    after(() => runBlink(false), 2800 + Math.random() * 3000);
    return () => { cancelled = true; for (const id of timers) window.clearTimeout(id); };
  }, [enabled]);
  return enabled ? blinkEye : 'none';
}

export function useElohimIdleTilt(enabled: boolean): ElohimPoseLayer {
  const [idleTilt, setIdleTilt] = useState<ElohimPoseLayer>('none');
  useEffect(() => {
    if (!enabled) return;
    const timers: number[] = [];
    let cancelled = false;
    const schedule = () => {
      timers.push(window.setTimeout(() => {
        if (cancelled) return;
        setIdleTilt(Math.random() < 0.5 ? 'pose_head_tilt_left' : 'pose_head_tilt_right');
        timers.push(window.setTimeout(() => { if (!cancelled) { setIdleTilt('none'); schedule(); } }, 1900));
      }, 7500 + Math.random() * 5500));
    };
    timers.push(window.setTimeout(() => { if (!cancelled) setIdleTilt('none'); }, 0));
    schedule();
    return () => { cancelled = true; for (const id of timers) window.clearTimeout(id); };
  }, [enabled]);
  return enabled ? idleTilt : 'none';
}

export function useElohimBreathingAndGaze(
  rigRef: RefObject<HTMLDivElement | null>,
  hairElRef: RefObject<HTMLImageElement | null>,
  recoilRef: RefObject<ElohimRecoilPhysics>,
  reduced: boolean,
  isSpriteVisible: boolean,
  isHairWebGLActive: boolean,
): void {
  const webglActiveRef = useRef(isHairWebGLActive);
  useEffect(() => { webglActiveRef.current = isHairWebGLActive; }, [isHairWebGLActive]);

  useEffect(() => {
    const rigEl = rigRef.current;
    if (typeof window === 'undefined' || !rigEl) return;
    if (reduced || isSpriteVisible) { if (reduced) rigEl.style.transform = ''; return; }

    const ptr = { x: 0, y: 0 };
    let vpW = window.innerWidth || 1; let vpH = window.innerHeight || 1;
    let curX = 0; let curY = 0; let hairLagX = 0;
    let lastTransform = ''; let lastSwayX = ''; let lastSwayRot = '';
    let rafId = 0; let paused = document.hidden;
    const startMs = performance.now(); let prevNow = startMs;

    const canHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches;
    const onResize = () => { vpW = window.innerWidth || 1; vpH = window.innerHeight || 1; };
    const onMove = (e: PointerEvent) => {
      ptr.x = Math.max(-1, Math.min(1, (e.clientX / vpW) * 2 - 1));
      ptr.y = Math.max(-1, Math.min(1, (e.clientY / vpH) * 2 - 1));
    };

    const tick = (now: number) => {
      rafId = 0;
      if (paused || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      const phase = ((now - startMs) % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
      const breath = phase < INHALE_FRACTION
        ? 0.5 - 0.5 * Math.cos((phase / INHALE_FRACTION) * Math.PI)
        : 0.5 + 0.5 * Math.cos(((phase - INHALE_FRACTION) / (1 - INHALE_FRACTION)) * Math.PI);

      const r = recoilRef.current;
      r.vx += (-RECOIL_K * r.x - RECOIL_C * r.vx) * dt; r.x += r.vx * dt;
      r.vy += (-RECOIL_K * r.y - RECOIL_C * r.vy) * dt; r.y += r.vy * dt;
      r.vs += (-RECOIL_K * r.s - RECOIL_C * r.vs) * dt; r.s += r.vs * dt;
      if (Math.abs(r.x) < 0.002 && Math.abs(r.vx) < 0.002) { r.x = 0; r.vx = 0; }
      if (Math.abs(r.y) < 0.002 && Math.abs(r.vy) < 0.002) { r.y = 0; r.vy = 0; }
      if (Math.abs(r.s) < 0.0005 && Math.abs(r.vs) < 0.0005) { r.s = 0; r.vs = 0; }

      curX += (ptr.x - curX) * 0.06; curY += (ptr.y - curY) * 0.06; hairLagX += (curX - hairLagX) * 0.032;
      const dx = curX * 3.5 + r.x; const dy = -breath * 4.2 + curY * 2 + r.y; const rot = curX * 0.65 + r.x * 0.12;
      const nextTransform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${(1 - breath * 0.004 - r.s * 0.4).toFixed(4)}, ${(1 + breath * 0.0115 + r.s).toFixed(4)})`;
      if (nextTransform !== lastTransform) { lastTransform = nextTransform; rigEl.style.transform = nextTransform; }

      const hairEl = hairElRef.current;
      if (hairEl && !webglActiveRef.current) {
        const w = Math.sin((now - startMs) * 0.00125 - 0.65);
        const swayX = `${Math.max(-1.2, Math.min(1.2, w * 0.55 - hairLagX * 0.65)).toFixed(2)}px`;
        const swayRot = `${Math.max(-0.5, Math.min(0.5, w * 0.25 - hairLagX * 0.25)).toFixed(2)}deg`;
        if (swayX !== lastSwayX) { lastSwayX = swayX; hairEl.style.setProperty('--hair-sway-x', swayX); }
        if (swayRot !== lastSwayRot) { lastSwayRot = swayRot; hairEl.style.setProperty('--hair-sway-rot', swayRot); }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onVis = () => {
      paused = document.hidden;
      if (paused) { if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; } }
      else if (!rafId) { prevNow = performance.now(); rafId = window.requestAnimationFrame(tick); }
    };

    window.addEventListener('resize', onResize, { passive: true });
    if (canHover) window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    if (!paused) rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', onResize);
      if (canHover) window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      if (rafId) window.cancelAnimationFrame(rafId);
      rigEl.style.transform = '';
    };
  }, [rigRef, hairElRef, recoilRef, reduced, isSpriteVisible]);
}

export function useElohimPresenceReflex(
  stageState: ElohimStageState, faceOverride: ElohimFaceOverride, isSpriteVisible: boolean, reduced: boolean,
): { settleMouth: ElohimMouthLayer; welcomeBlink: ElohimEyeLayer } {
  const [settleMouth, setSettleMouth] = useState<ElohimMouthLayer>('none');
  const [welcomeBlink, setWelcomeBlink] = useState<ElohimEyeLayer>('none');
  const prevStageRef = useRef<ElohimStageState>(stageState);
  const settleTimerRef = useRef<number | null>(null);
  const hiddenAtRef = useRef(0);
  const liveRef = useRef({ stageState, isSpriteVisible, reduced });

  useEffect(() => { liveRef.current = { stageState, isSpriteVisible, reduced }; }, [stageState, isSpriteVisible, reduced]);
  useEffect(() => () => { if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current); }, []);

  useEffect(() => {
    const prev = prevStageRef.current; prevStageRef.current = stageState;
    if (settleTimerRef.current !== null) { window.clearTimeout(settleTimerRef.current); settleTimerRef.current = null; }
    if (prev === 'speaking' && stageState === 'idle' && faceOverride === 'none' && !isSpriteVisible) {
      const startId = window.setTimeout(() => setSettleMouth('mouth_soft_smile'), 0);
      settleTimerRef.current = window.setTimeout(() => { settleTimerRef.current = null; setSettleMouth('none'); }, 1400);
      return () => {
        window.clearTimeout(startId);
        if (settleTimerRef.current !== null) { window.clearTimeout(settleTimerRef.current); settleTimerRef.current = null; }
      };
    }
    const clearId = window.setTimeout(() => setSettleMouth('none'), 0);
    return () => window.clearTimeout(clearId);
  }, [stageState, faceOverride, isSpriteVisible]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    let blinkTimer: number | null = null;
    const onVis = () => {
      if (document.hidden) { hiddenAtRef.current = Date.now(); return; }
      const hiddenFor = hiddenAtRef.current > 0 ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = 0;
      const cur = liveRef.current;
      if (hiddenFor < TAB_RETURN_MS || cur.stageState !== 'idle' || cur.isSpriteVisible || cur.reduced) return;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      setWelcomeBlink('eyes_half_blink');
      blinkTimer = window.setTimeout(() => { blinkTimer = null; setWelcomeBlink('none'); }, 180);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); if (blinkTimer !== null) window.clearTimeout(blinkTimer); };
  }, []);

  const canSettle = stageState === 'idle' && faceOverride === 'none' && !isSpriteVisible;
  return { settleMouth: canSettle ? settleMouth : 'none', welcomeBlink: canSettle ? welcomeBlink : 'none' };
}
