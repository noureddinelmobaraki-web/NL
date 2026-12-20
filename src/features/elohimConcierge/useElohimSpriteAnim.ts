/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Deterministic 1.0x real-time rAF player for Elohim's 6x6 WebP sprite-sheet
 * animations with 4-tier priority preemption, stale-load race guards,
 * `prefers-reduced-motion` respect, and `document.hidden` pause/resume.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ELOHIM_ANIMATIONS,
  preloadElohimAnim,
  type ElohimAnimId,
  type ElohimAnimPriority,
  type ElohimAnimSpec,
} from './elohimAnimations';

export interface ActiveElohimSpriteAnim {
  readonly spec: ElohimAnimSpec;
  readonly frameIndex: number;
}

const PRIORITY_RANK: Readonly<Record<ElohimAnimPriority, number>> = {
  idle: 1,
  ui: 2,
  reaction: 3,
  easter_egg: 4,
};

function isReducedMotionPreferred(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function useElohimSpriteAnim() {
  const [activeSpriteAnim, setActiveSpriteAnim] = useState<ActiveElohimSpriteAnim | null>(null);
  const rafRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);
  const activePriorityRef = useRef(0);
  const pendingPriorityRef = useRef(0);
  const playbackRef = useRef<{
    spec: ElohimAnimSpec;
    startMs: number;
    pausedElapsedMs: number | null;
    lastFrame: number;
  } | null>(null);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearActive = useCallback(() => {
    stopRaf();
    playbackRef.current = null;
    activePriorityRef.current = 0;
    setActiveSpriteAnim(null);
  }, [stopRaf]);

  const cancelAnim = useCallback(() => {
    reqIdRef.current += 1;
    pendingPriorityRef.current = 0;
    clearActive();
  }, [clearActive]);

  const stepFrame = useCallback(
    (now: number) => {
      const pb = playbackRef.current;
      if (!pb || !mountedRef.current) { rafRef.current = null; return; }
      if (typeof document !== 'undefined' && document.hidden) {
        if (pb.pausedElapsedMs === null) pb.pausedElapsedMs = Math.max(0, now - pb.startMs);
        rafRef.current = null;
        return;
      }
      if (pb.pausedElapsedMs !== null) { pb.startMs = now - pb.pausedElapsedMs; pb.pausedElapsedMs = null; }

      const elapsed = Math.max(0, now - pb.startMs);
      const nextFrame = Math.floor((elapsed / pb.spec.durationMs) * pb.spec.frames);
      if (nextFrame >= pb.spec.frames) { clearActive(); return; }
      if (nextFrame !== pb.lastFrame) {
        pb.lastFrame = nextFrame;
        setActiveSpriteAnim({ spec: pb.spec, frameIndex: nextFrame });
      }
      rafRef.current = window.requestAnimationFrame(stepFrame);
    },
    [clearActive],
  );

  useEffect(() => {
    mountedRef.current = true;
    const onVisibilityChange = () => {
      const pb = playbackRef.current;
      if (!pb) return;
      if (document.hidden) {
        if (pb.pausedElapsedMs === null) pb.pausedElapsedMs = Math.max(0, performance.now() - pb.startMs);
        stopRaf();
      } else if (rafRef.current === null) {
        if (pb.pausedElapsedMs !== null) { pb.startMs = performance.now() - pb.pausedElapsedMs; pb.pausedElapsedMs = null; }
        rafRef.current = window.requestAnimationFrame(stepFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reqIdRef.current += 1;
      stopRaf();
      playbackRef.current = null;
      activePriorityRef.current = 0;
      pendingPriorityRef.current = 0;
    };
  }, [stepFrame, stopRaf]);

  const triggerAnim = useCallback(
    (id: ElohimAnimId, priority: ElohimAnimPriority = 'reaction') => {
      if (isReducedMotionPreferred()) return;
      const spec = ELOHIM_ANIMATIONS[id];
      if (!spec) return;
      const nextRank = PRIORITY_RANK[priority];
      if (nextRank < Math.max(activePriorityRef.current, pendingPriorityRef.current)) return;

      const reqId = reqIdRef.current + 1;
      reqIdRef.current = reqId;
      pendingPriorityRef.current = nextRank;

      void preloadElohimAnim(id).then((ok) => {
        if (!mountedRef.current || reqId !== reqIdRef.current) return;
        pendingPriorityRef.current = 0;
        if (!ok || isReducedMotionPreferred()) return;
        stopRaf();
        activePriorityRef.current = nextRank;
        const isHidden = typeof document !== 'undefined' && document.hidden;
        playbackRef.current = { spec, startMs: performance.now(), pausedElapsedMs: isHidden ? 0 : null, lastFrame: 0 };
        setActiveSpriteAnim({ spec, frameIndex: 0 });
        if (!isHidden) rafRef.current = window.requestAnimationFrame(stepFrame);
      });
    },
    [stepFrame, stopRaf],
  );

  return { activeSpec: activeSpriteAnim?.spec ?? null, frameIndex: activeSpriteAnim?.frameIndex ?? 0, activeSpriteAnim, triggerAnim, cancelAnim };
}
