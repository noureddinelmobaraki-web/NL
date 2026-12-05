/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight 60/120fps damped harmonic spring solver (Hooke's law: F = -kx - cv)
 * for interruptible Dynamic Island morphing with subtle squash/stretch impulse.
 * Automatically stops its rAF loop once settled to conserve mobile CPU/battery.
 */

import { useEffect, useRef } from 'react';

export interface IslandSpringTarget {
  w: number;
  h: number;
  r: number;
  pressed?: boolean;
  dragging?: boolean;
  collapsing?: boolean;
  impulseX?: number;
  impulseY?: number;
}

interface AxisState {
  cur: number;
  target: number;
  vel: number;
}

function stepAxis(axis: AxisState, k: number, c: number, dt: number): void {
  const f = -k * (axis.cur - axis.target) - c * axis.vel;
  axis.vel += f * dt;
  axis.cur += axis.vel * dt;
}

export function useIslandSpring(
  elRef: React.RefObject<HTMLDivElement | null>,
  target: IslandSpringTarget,
  reduceMotion: boolean | null,
) {
  const springRef = useRef({
    initialized: false,
    w: { cur: target.w, target: target.w, vel: 0 },
    h: { cur: target.h, target: target.h, vel: 0 },
    r: { cur: target.r, target: target.r, vel: 0 },
    sx: { cur: 1, target: 1, vel: 0 },
    sy: { cur: 1, target: 1, vel: 0 },
    stiffness: 350,
    damping: 25,
    raf: 0,
    lastTs: 0,
  });

  useEffect(() => {
    const el = elRef.current;
    const s = springRef.current;
    if (!el) return;

    const normalizedR = target.r >= 900 ? Math.max(target.w, target.h) : target.r;

    const applyFrame = () => {
      el.style.width = `${Math.max(40, s.w.cur).toFixed(1)}px`;
      el.style.height = `${Math.max(34, s.h.cur).toFixed(1)}px`;
      const rVal = target.r >= 900 && !s.raf ? 999 : Math.max(16, s.r.cur);
      el.style.borderRadius = `${rVal.toFixed(1)}px`;
      const sx = Math.max(0.90, Math.min(1.06, s.sx.cur));
      const sy = Math.max(0.90, Math.min(1.06, s.sy.cur));
      el.style.transform = `scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;
    };

    const nextSx = target.pressed ? 0.955 : target.dragging ? 1.025 : 1;
    const nextSy = nextSx;

    if (reduceMotion || !s.initialized) {
      s.initialized = true;
      s.w.cur = s.w.target = target.w; s.w.vel = 0;
      s.h.cur = s.h.target = target.h; s.h.vel = 0;
      s.r.cur = s.r.target = normalizedR; s.r.vel = 0;
      s.sx.cur = s.sx.target = nextSx; s.sx.vel = 0;
      s.sy.cur = s.sy.target = nextSy; s.sy.vel = 0;
      applyFrame();
      return;
    }

    s.w.target = target.w;
    s.h.target = target.h;
    s.r.target = normalizedR;
    s.sx.target = nextSx;
    s.sy.target = nextSy;
    s.stiffness = target.collapsing ? 440 : 350;
    s.damping = target.collapsing ? 30 : 25;

    if (target.impulseX) s.sx.vel += target.impulseX;
    if (target.impulseY) s.sy.vel += target.impulseY;

    if (s.raf) return;

    const tick = (ts: number) => {
      if (!s.lastTs) s.lastTs = ts;
      const dt = Math.min(0.032, Math.max(0.004, (ts - s.lastTs) / 1000));
      s.lastTs = ts;

      stepAxis(s.w, s.stiffness, s.damping, dt);
      stepAxis(s.h, s.stiffness * 0.96, s.damping * 1.02, dt);
      stepAxis(s.r, s.stiffness * 0.90, s.damping * 1.12, dt);
      stepAxis(s.sx, 520, 27, dt);
      stepAxis(s.sy, 520, 27, dt);

      applyFrame();

      const settled =
        Math.abs(s.w.cur - s.w.target) < 0.2 && Math.abs(s.w.vel) < 0.5 &&
        Math.abs(s.h.cur - s.h.target) < 0.2 && Math.abs(s.h.vel) < 0.5 &&
        Math.abs(s.r.cur - s.r.target) < 0.2 && Math.abs(s.r.vel) < 0.5 &&
        Math.abs(s.sx.cur - s.sx.target) < 0.0015 && Math.abs(s.sx.vel) < 0.015 &&
        Math.abs(s.sy.cur - s.sy.target) < 0.0015 && Math.abs(s.sy.vel) < 0.015;

      if (settled) {
        s.w.cur = s.w.target; s.w.vel = 0;
        s.h.cur = s.h.target; s.h.vel = 0;
        s.r.cur = s.r.target; s.r.vel = 0;
        s.sx.cur = s.sx.target; s.sx.vel = 0;
        s.sy.cur = s.sy.target; s.sy.vel = 0;
        s.raf = 0;
        s.lastTs = 0;
        applyFrame();
      } else {
        s.raf = window.requestAnimationFrame(tick);
      }
    };

    s.lastTs = 0;
    s.raf = window.requestAnimationFrame(tick);
  }, [
    elRef,
    target.w,
    target.h,
    target.r,
    target.pressed,
    target.dragging,
    target.collapsing,
    target.impulseX,
    target.impulseY,
    reduceMotion,
  ]);

  useEffect(() => {
    return () => {
      if (springRef.current.raf) {
        window.cancelAnimationFrame(springRef.current.raf);
        springRef.current.raf = 0;
      }
    };
  }, []);
}
