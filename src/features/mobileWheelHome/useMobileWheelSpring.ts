import {
  useCallback,
  useEffect,
  useRef,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { MobileWheelSlice } from './mobileWheelCatalog';
import { playWheelNote } from './wheelAudioEngine';
import { isTimeFrozen, subscribeTimeFreeze } from '../../utils/timeFreezeController';

const SPRING_K_ROT = 210;
const SPRING_D_ROT = 24;
const SPRING_K_EXP = 195;
const SPRING_D_EXP = 24;

export interface SpringDomRefs {
  wheelStageRef: MutableRefObject<HTMLDivElement | null>;
  wheelMoverRef: MutableRefObject<HTMLDivElement | null>;
  wheelRotatorRef: MutableRefObject<HTMLDivElement | null>;
  wheelHubRef: MutableRefObject<HTMLButtonElement | null>;
  subPanelRef: MutableRefObject<HTMLElement | null>;
  bottomHintRef: MutableRefObject<HTMLDivElement | null>;
  counterRotRefs: MutableRefObject<Array<HTMLSpanElement | null>>;
}

export interface SpringState {
  rot: number;
  rotVel: number;
  rotTarget: number;
  exp: number;
  expVel: number;
  expTarget: number;
  rafId: number | null;
  lastTs: number;
}

interface DragState {
  active: boolean;
  pointerId: number;
  startX: number;
  startY: number;
  cx: number;
  cy: number;
  lastAngle: number;
  lastTs: number;
  angularVel: number;
  moved: boolean;
  tappedSliceIdx: number | null;
}

export function shortestAngleTarget(current: number, desired: number): number {
  let diff = ((((desired - current + 180) % 360) + 360) % 360) - 180;
  if (diff === -180) diff = 180;
  return current + diff;
}

export function normalizeSliceIndex(rotDeg: number, count: number): number {
  if (count <= 0) return 0;
  const sliceDeg = 360 / count;
  const raw = Math.round(-rotDeg / sliceDeg);
  return ((raw % count) + count) % count;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function applyWheelSpringTransforms(
  s: SpringState,
  stageH: number,
  refs: SpringDomRefs,
  isDesktop: boolean,
  anchorWheel: boolean,
): void {
  const p = anchorWheel ? 0 : Math.max(0, Math.min(1.06, s.exp));
  const pClamped = anchorWheel ? 0 : Math.max(0, Math.min(1, s.exp));

  const scale = isDesktop ? 1 + 0.48 * p : 1 + 0.42 * p;
  const dockY = stageH * (isDesktop ? 0.505 : 0.485) * p;

  if (refs.wheelMoverRef.current) {
    refs.wheelMoverRef.current.style.transform = anchorWheel
      ? 'translate3d(0, 0, 0) scale(1)'
      : `translate3d(0, ${dockY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
  }

  if (refs.wheelRotatorRef.current) {
    refs.wheelRotatorRef.current.style.transform = `rotate(${s.rot.toFixed(2)}deg)`;
  }

  const invRot = (-s.rot).toFixed(2);
  const counters = refs.counterRotRefs.current;
  for (let i = 0; i < counters.length; i += 1) {
    const node = counters[i];
    if (node) {
      node.style.transform = `rotate(${invRot}deg)`;
    }
  }

  if (refs.wheelHubRef.current) {
    if (anchorWheel) {
      refs.wheelHubRef.current.style.opacity = '';
      refs.wheelHubRef.current.style.transform = '';
    } else {
      const hubOpacity = Math.max(0.24, 1 - pClamped * 0.72);
      const hubScale = 1 - pClamped * 0.12;
      refs.wheelHubRef.current.style.opacity = hubOpacity.toFixed(3);
      refs.wheelHubRef.current.style.transform = `scale(${hubScale.toFixed(3)})`;
    }
  }

  if (refs.subPanelRef.current) {
    const slideY = (1 - pClamped) * 18;
    const panelScale = 0.96 + 0.04 * pClamped;
    refs.subPanelRef.current.style.opacity = pClamped.toFixed(3);
    refs.subPanelRef.current.style.transform = `translate3d(0, ${slideY.toFixed(2)}px, 0) scale(${panelScale.toFixed(4)})`;
    refs.subPanelRef.current.style.pointerEvents = pClamped > 0.35 ? 'auto' : 'none';
  }

  if (refs.bottomHintRef.current) {
    const hintOpacity = Math.max(0, 1 - pClamped * 2.4);
    refs.bottomHintRef.current.style.opacity = hintOpacity.toFixed(3);
    refs.bottomHintRef.current.style.pointerEvents = 'none';
  }
}

export interface UseMobileWheelSpringParams {
  slicesRef: MutableRefObject<readonly MobileWheelSlice[]>;
  activeIdxRef: MutableRefObject<number>;
  soundEnabledRef: MutableRefObject<boolean>;
  onActiveSliceChange: (index: number) => void;
  onWedgeTap: (index: number, origin?: { clientX?: number; clientY?: number }) => void;
  isDesktop?: boolean;
  anchorWheel?: boolean;
  isActive?: boolean;
  ignoreTimeFreeze?: boolean;
}

export function useMobileWheelSpring({
  slicesRef,
  activeIdxRef,
  soundEnabledRef,
  onActiveSliceChange,
  onWedgeTap,
  isDesktop = false,
  anchorWheel = false,
  isActive = true,
  ignoreTimeFreeze = false,
}: UseMobileWheelSpringParams) {
  const wheelStageRef = useRef<HTMLDivElement | null>(null);
  const wheelMoverRef = useRef<HTMLDivElement | null>(null);
  const wheelRotatorRef = useRef<HTMLDivElement | null>(null);
  const wheelHubRef = useRef<HTMLButtonElement | null>(null);
  const subPanelRef = useRef<HTMLElement | null>(null);
  const bottomHintRef = useRef<HTMLDivElement | null>(null);
  const counterRotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stageHeightRef = useRef<number>(typeof window !== 'undefined' ? window.innerHeight : 844);
  const moverCenterRef = useRef<{ cx: number; cy: number } | null>(null);
  const dragRafIdRef = useRef<number | null>(null);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const ignoreTimeFreezeRef = useRef(ignoreTimeFreeze);
  ignoreTimeFreezeRef.current = ignoreTimeFreeze;

  const springRef = useRef<SpringState>({
    rot: 0,
    rotVel: 0,
    rotTarget: 0,
    exp: 0,
    expVel: 0,
    expTarget: 0,
    rafId: null,
    lastTs: 0,
  });

  const dragRef = useRef<DragState>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    cx: 0,
    cy: 0,
    lastAngle: 0,
    lastTs: 0,
    angularVel: 0,
    moved: false,
    tappedSliceIdx: null,
  });

  const domRefsRef = useRef<SpringDomRefs>({
    wheelStageRef,
    wheelMoverRef,
    wheelRotatorRef,
    wheelHubRef,
    subPanelRef,
    bottomHintRef,
    counterRotRefs,
  });

  const applySpringTransforms = useCallback(() => {
    applyWheelSpringTransforms(
      springRef.current,
      stageHeightRef.current,
      domRefsRef.current,
      Boolean(isDesktop),
      Boolean(anchorWheel),
    );
  }, [anchorWheel, isDesktop]);

  const stopSpringLoop = useCallback(() => {
    const s = springRef.current;
    if (s.rafId !== null) {
      window.cancelAnimationFrame(s.rafId);
      s.rafId = null;
    }
    if (dragRafIdRef.current !== null) {
      window.cancelAnimationFrame(dragRafIdRef.current);
      dragRafIdRef.current = null;
    }
  }, []);

  const ensureSpringLoop = useCallback(() => {
    const s = springRef.current;
    const frozen = !ignoreTimeFreezeRef.current && isTimeFrozen();

    if (!isActiveRef.current || (typeof document !== 'undefined' && document.hidden) || frozen) {
      stopSpringLoop();
      return;
    }

    if (prefersReducedMotion()) {
      s.rot = s.rotTarget;
      s.rotVel = 0;
      s.exp = s.expTarget;
      s.expVel = 0;
      stopSpringLoop();
      applySpringTransforms();
      return;
    }

    if (s.rafId !== null) return;
    s.lastTs = performance.now();

    const step = (ts: number) => {
      const stepFrozen = !ignoreTimeFreezeRef.current && isTimeFrozen();
      if (!isActiveRef.current || document.hidden || stepFrozen) {
        s.rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      if (!dragRef.current.active) {
        const rotAcc = -SPRING_K_ROT * (s.rot - s.rotTarget) - SPRING_D_ROT * s.rotVel;
        s.rotVel += rotAcc * dt;
        s.rot += s.rotVel * dt;
      }

      const expAcc = -SPRING_K_EXP * (s.exp - s.expTarget) - SPRING_D_EXP * s.expVel;
      s.expVel += expAcc * dt;
      s.exp += s.expVel * dt;

      applySpringTransforms();

      const rotSettled =
        dragRef.current.active ||
        (Math.abs(s.rot - s.rotTarget) < 0.05 && Math.abs(s.rotVel) < 0.05);
      const expSettled = Math.abs(s.exp - s.expTarget) < 0.002 && Math.abs(s.expVel) < 0.002;

      if (rotSettled && expSettled && !dragRef.current.active) {
        s.rot = s.rotTarget;
        s.rotVel = 0;
        s.exp = s.expTarget;
        s.expVel = 0;
        applySpringTransforms();
        s.rafId = null;
        return;
      }

      s.rafId = window.requestAnimationFrame(step);
    };

    s.rafId = window.requestAnimationFrame(step);
  }, [applySpringTransforms, stopSpringLoop]);

  const hasPlayedEntrySpinRef = useRef(false);

  // Desktop-only kinetic fast-spin-to-stop entry animation
  useEffect(() => {
    if (!isActive || !isDesktop || hasPlayedEntrySpinRef.current || prefersReducedMotion()) return;
    hasPlayedEntrySpinRef.current = true;
    const s = springRef.current;
    s.rot = -420;
    s.rotVel = 980;
    s.rotTarget = 0;
    applySpringTransforms();
    ensureSpringLoop();
  }, [isActive, isDesktop, applySpringTransforms, ensureSpringLoop]);

  // Pause rAF immediately when tab hides, time-freeze activates (unless exempted), or overlay closes
  useEffect(() => {
    if (!isActive) {
      stopSpringLoop();
      activeDragCleanupRef.current?.();
      return;
    }

    const handleVisibilityOrFreeze = () => {
      const frozen = !ignoreTimeFreezeRef.current && isTimeFrozen();
      if (document.hidden || frozen) {
        stopSpringLoop();
      } else {
        const s = springRef.current;
        const needsSettle =
          Math.abs(s.rot - s.rotTarget) >= 0.05 ||
          Math.abs(s.rotVel) >= 0.05 ||
          Math.abs(s.exp - s.expTarget) >= 0.002;
        if (needsSettle) {
          ensureSpringLoop();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFreeze);
    const unsubFreeze = subscribeTimeFreeze(handleVisibilityOrFreeze);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFreeze);
      unsubFreeze();
    };
  }, [isActive, ensureSpringLoop, stopSpringLoop]);

  const triggerKineticSpin = useCallback(
    (targetRot: number, direction: 1 | -1 = 1) => {
      const s = springRef.current;
      const baseTarget = shortestAngleTarget(s.rot, targetRot);
      if (prefersReducedMotion()) {
        s.rot = baseTarget;
        s.rotVel = 0;
        s.rotTarget = baseTarget;
        applySpringTransforms();
        return;
      }
      s.rotTarget = baseTarget + direction * 360;
      s.rotVel = direction * 760;
      ensureSpringLoop();
    },
    [applySpringTransforms, ensureSpringLoop],
  );

  // Cache stage height & wheel mover center on mount + ResizeObserver + debounced resize
  // (zero layout reads inside pointerdown, pointermove, or rAF)
  useEffect(() => {
    const syncGeometry = () => {
      stageHeightRef.current =
        wheelStageRef.current?.clientHeight ||
        (typeof window !== 'undefined' ? window.innerHeight : 844);
      const mover = wheelMoverRef.current;
      if (mover) {
        const rect = mover.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          moverCenterRef.current = {
            cx: rect.left + rect.width * 0.5,
            cy: rect.top + rect.height * 0.5,
          };
        }
      }
      applySpringTransforms();
    };

    syncGeometry();

    let resizeTimer: number | null = null;
    const scheduleSync = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        syncGeometry();
      }, 120);
    };

    window.addEventListener('resize', scheduleSync, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleSync);
      if (wheelStageRef.current) ro.observe(wheelStageRef.current);
      if (wheelMoverRef.current) ro.observe(wheelMoverRef.current);
    }

    return () => {
      window.removeEventListener('resize', scheduleSync);
      ro?.disconnect();
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      stopSpringLoop();
      activeDragCleanupRef.current?.();
    };
  }, [applySpringTransforms, stopSpringLoop]);

  const handleWheelPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!isActiveRef.current) return;
      if ((e.target as HTMLElement | null)?.closest('.mwh-hub')) return;

      const mover = wheelMoverRef.current;
      if (!mover) return;

      // Use ResizeObserver-cached center (fallback once if not yet measured)
      let center = moverCenterRef.current;
      if (!center) {
        const rect = mover.getBoundingClientRect();
        center = {
          cx: rect.left + rect.width * 0.5,
          cy: rect.top + rect.height * 0.5,
        };
        moverCenterRef.current = center;
      }

      const { cx, cy } = center;
      const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);

      const wedgeEl = (e.target as Element | null)?.closest('[data-slice-idx]');
      const rawIdx = wedgeEl?.getAttribute('data-slice-idx');
      const parsedIdx =
        rawIdx !== null && rawIdx !== undefined ? Number.parseInt(rawIdx, 10) : NaN;

      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        cx,
        cy,
        lastAngle: startAngle,
        lastTs: performance.now(),
        angularVel: 0,
        moved: false,
        tappedSliceIdx: Number.isFinite(parsedIdx) ? parsedIdx : null,
      };

      // Clean up any stale drag listeners before attaching fresh per-drag listeners
      activeDragCleanupRef.current?.();

      const flushDragFrame = () => {
        dragRafIdRef.current = null;
        if (!dragRef.current.active) return;
        applySpringTransforms();

        const count = slicesRef.current.length;
        const liveIdx = normalizeSliceIndex(springRef.current.rot, count);
        if (liveIdx !== activeIdxRef.current) {
          activeIdxRef.current = liveIdx;
          onActiveSliceChange(liveIdx);
          playWheelNote(liveIdx, soundEnabledRef.current);
          try {
            navigator.vibrate?.(5);
          } catch {
            /* ignore */
          }
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        const d = dragRef.current;
        if (!d.active || ev.pointerId !== d.pointerId) return;

        const angle = Math.atan2(ev.clientY - d.cy, ev.clientX - d.cx) * (180 / Math.PI);
        const now = performance.now();

        if (!d.moved) {
          const dist = Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY);
          if (dist <= 7) return;
          d.moved = true;
          d.lastAngle = angle;
          d.lastTs = now;
          return;
        }

        let delta = ((((angle - d.lastAngle + 180) % 360) + 360) % 360) - 180;
        if (delta === -180) delta = 180;

        const dtSec = Math.max(0.004, (now - d.lastTs) / 1000);
        d.angularVel = d.angularVel * 0.55 + (delta / dtSec) * 0.45;
        d.lastAngle = angle;
        d.lastTs = now;

        const s = springRef.current;
        s.rot += delta;
        s.rotTarget = s.rot;
        s.rotVel = 0;

        // Coalesce high-frequency pointermove writes into 1 rAF per frame
        if (dragRafIdRef.current === null) {
          dragRafIdRef.current = window.requestAnimationFrame(flushDragFrame);
        }
      };

      const finishDrag = (ev: PointerEvent) => {
        const d = dragRef.current;
        if (!d.active || ev.pointerId !== d.pointerId) return;
        d.active = false;
        cleanupDragListeners();

        const count = slicesRef.current.length;
        if (count === 0) return;

        if (d.moved) {
          const s = springRef.current;
          const flick = Math.max(-72, Math.min(72, d.angularVel * 0.14));
          const snappedIdx = normalizeSliceIndex(s.rot + flick, count);
          const desiredRot = -snappedIdx * (360 / count);

          s.rotTarget = shortestAngleTarget(s.rot, desiredRot);
          s.rotVel = Math.max(-380, Math.min(380, d.angularVel * 0.25));

          if (snappedIdx !== activeIdxRef.current) {
            activeIdxRef.current = snappedIdx;
            onActiveSliceChange(snappedIdx);
            playWheelNote(snappedIdx, soundEnabledRef.current);
          }
          ensureSpringLoop();
          return;
        }

        if (d.tappedSliceIdx !== null) {
          onWedgeTap(d.tappedSliceIdx, { clientX: ev.clientX, clientY: ev.clientY });
        }
      };

      const cleanupDragListeners = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        if (dragRafIdRef.current !== null) {
          window.cancelAnimationFrame(dragRafIdRef.current);
          dragRafIdRef.current = null;
        }
        if (activeDragCleanupRef.current === cleanupDragListeners) {
          activeDragCleanupRef.current = null;
        }
      };

      activeDragCleanupRef.current = cleanupDragListeners;
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', finishDrag, { passive: true });
      window.addEventListener('pointercancel', finishDrag, { passive: true });
    },
    [
      activeIdxRef,
      applySpringTransforms,
      ensureSpringLoop,
      onActiveSliceChange,
      onWedgeTap,
      slicesRef,
      soundEnabledRef,
    ],
  );

  return {
    wheelStageRef,
    wheelMoverRef,
    wheelRotatorRef,
    wheelHubRef,
    subPanelRef,
    bottomHintRef,
    counterRotRefs,
    springRef,
    ensureSpringLoop,
    triggerKineticSpin,
    handleWheelPointerDown,
  };
}
