/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Deterministic 1.0x real-time rAF player for Elohim's 6x6 HD WebP sprite-sheet
 * animations with 7-level priority arbitration (including looping stage sheets),
 * double speech-protection gate, zero-seam enter/exit crossfades, and LRU pinning.
 */

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  ELOHIM_ANIMATIONS, loadElohimAnim, pinElohimAnim, unpinElohimAnim,
  type ElohimAnimId, type ElohimAnimPriority, type ElohimAnimSpec,
} from './elohimAnimations';

export type ElohimSpritePhase = 'entering' | 'playing' | 'exiting';
export interface ActiveElohimSpriteAnim {
  readonly spec: ElohimAnimSpec;
  readonly frameIndex: number;
  readonly resolvedUrl: string;
  readonly isDecoded: boolean;
  readonly priority: ElohimAnimPriority;
  readonly phase: ElohimSpritePhase;
}
export interface TriggerElohimAnimOptions { loop?: boolean; onComplete?: () => void; }
export interface UseElohimSpriteAnimOptions { isSpeechProtectedRef: RefObject<boolean>; }

const PRIORITY_RANK: Readonly<Record<ElohimAnimPriority, number>> = {
  long_idle: 1, long_wait: 2, post_speech_model: 3, call_explicit: 4, sfx: 5, easter_egg: 5, stage: 6,
};
const SPEECH_PROTECTED_MAX_RANK = 3;
const SPRITE_EXIT_CLEANUP_MS = 180;
const POST_SPEECH_ANIM_COOLDOWN_MS = 4000;

function isReducedMotionPreferred(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface PlaybackState {
  spec: ElohimAnimSpec; resolvedUrl: string; priority: ElohimAnimPriority;
  startMs: number; pausedElapsedMs: number | null; lastFrame: number;
  exiting: boolean; loop: boolean; onComplete?: () => void;
}

export function useElohimSpriteAnim({ isSpeechProtectedRef }: UseElohimSpriteAnimOptions) {
  const [activeSpriteAnim, setActiveSpriteAnim] = useState<ActiveElohimSpriteAnim | null>(null);
  const rafRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);
  const activePriorityRef = useRef(0);
  const pendingPriorityRef = useRef(0);
  const playbackRef = useRef<PlaybackState | null>(null);

  const stopTimers = useCallback(() => {
    if (rafRef.current !== null) { window.cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (enterRafRef.current !== null) { window.cancelAnimationFrame(enterRafRef.current); enterRafRef.current = null; }
    if (exitTimerRef.current !== null) { window.clearTimeout(exitTimerRef.current); exitTimerRef.current = null; }
  }, []);

  const hardClearActive = useCallback(() => {
    stopTimers();
    const prevId = playbackRef.current?.spec.id;
    playbackRef.current = null;
    activePriorityRef.current = 0;
    if (prevId) unpinElohimAnim(prevId);
    setActiveSpriteAnim(null);
  }, [stopTimers]);

  const beginExit = useCallback((holdFinalFrame: boolean) => {
    const pb = playbackRef.current;
    if (!pb || pb.exiting) return;
    if (typeof document !== 'undefined' && document.hidden) { hardClearActive(); return; }
    stopTimers();
    pb.exiting = true;
    activePriorityRef.current = 0;
    const heldFrame = holdFinalFrame ? pb.spec.frames - 1 : Math.min(pb.lastFrame, pb.spec.frames - 1);
    setActiveSpriteAnim({ spec: pb.spec, frameIndex: heldFrame, resolvedUrl: pb.resolvedUrl, isDecoded: true, priority: pb.priority, phase: 'exiting' });
    exitTimerRef.current = window.setTimeout(() => { exitTimerRef.current = null; if (mountedRef.current) hardClearActive(); }, SPRITE_EXIT_CLEANUP_MS);
  }, [hardClearActive, stopTimers]);

  const cancelByMaxPriority = useCallback((maxPriority: ElohimAnimPriority) => {
    const maxRank = PRIORITY_RANK[maxPriority];
    if (pendingPriorityRef.current > 0 && pendingPriorityRef.current <= maxRank) { reqIdRef.current += 1; pendingPriorityRef.current = 0; }
    if (activePriorityRef.current > 0 && activePriorityRef.current <= maxRank) beginExit(false);
  }, [beginExit]);

  const cancelIdleOrUiAnim = useCallback(() => { cancelByMaxPriority('long_wait'); }, [cancelByMaxPriority]);
  const cancelAnim = useCallback(() => { reqIdRef.current += 1; pendingPriorityRef.current = 0; beginExit(false); }, [beginExit]);

  const stepFrame = useCallback((now: number) => {
    const pb = playbackRef.current;
    if (!pb || pb.exiting || !mountedRef.current) { rafRef.current = null; return; }
    if (typeof document !== 'undefined' && document.hidden) {
      if (pb.pausedElapsedMs === null) pb.pausedElapsedMs = Math.max(0, now - pb.startMs);
      rafRef.current = null;
      return;
    }
    if (pb.pausedElapsedMs !== null) { pb.startMs = now - pb.pausedElapsedMs; pb.pausedElapsedMs = null; }
    const elapsed = Math.max(0, now - pb.startMs);
    const nextFrame = pb.loop
      ? Math.floor(((elapsed % pb.spec.durationMs) / pb.spec.durationMs) * pb.spec.frames)
      : Math.floor((elapsed / pb.spec.durationMs) * pb.spec.frames);

    if (!pb.loop && nextFrame >= pb.spec.frames) {
      const doneCb = pb.onComplete;
      pb.onComplete = undefined;
      if (doneCb) { activePriorityRef.current = 0; rafRef.current = null; doneCb(); return; }
      beginExit(true);
      return;
    }
    if (nextFrame !== pb.lastFrame) {
      pb.lastFrame = nextFrame;
      setActiveSpriteAnim({ spec: pb.spec, frameIndex: nextFrame, resolvedUrl: pb.resolvedUrl, isDecoded: true, priority: pb.priority, phase: 'playing' });
    }
    rafRef.current = window.requestAnimationFrame(stepFrame);
  }, [beginExit]);

  useEffect(() => {
    mountedRef.current = true;
    const onVisibilityChange = () => {
      const pb = playbackRef.current;
      if (!pb) return;
      if (pb.exiting) { if (document.hidden) hardClearActive(); return; }
      if (document.hidden) {
        if (pb.pausedElapsedMs === null) pb.pausedElapsedMs = Math.max(0, performance.now() - pb.startMs);
        if (rafRef.current !== null) { window.cancelAnimationFrame(rafRef.current); rafRef.current = null; }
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
      stopTimers();
      const prevId = playbackRef.current?.spec.id;
      playbackRef.current = null;
      activePriorityRef.current = 0;
      pendingPriorityRef.current = 0;
      if (prevId) unpinElohimAnim(prevId);
    };
  }, [hardClearActive, stepFrame, stopTimers]);

  const triggerAnim = useCallback(
    (id: ElohimAnimId, priority: ElohimAnimPriority = 'post_speech_model', options?: TriggerElohimAnimOptions) => {
      if (isReducedMotionPreferred()) return;
      const spec = ELOHIM_ANIMATIONS[id];
      if (!spec) return;
      const nextRank = PRIORITY_RANK[priority];
      if (nextRank <= SPEECH_PROTECTED_MAX_RANK && isSpeechProtectedRef.current) return;
      if (nextRank < Math.max(activePriorityRef.current, pendingPriorityRef.current)) return;

      const reqId = reqIdRef.current + 1;
      reqIdRef.current = reqId;
      pendingPriorityRef.current = nextRank;

      void loadElohimAnim(id).then((sheet) => {
        if (!mountedRef.current || reqId !== reqIdRef.current) return;
        pendingPriorityRef.current = 0;
        if (!sheet || isReducedMotionPreferred()) return;
        if (nextRank <= SPEECH_PROTECTED_MAX_RANK && isSpeechProtectedRef.current) return;

        stopTimers();
        const prevId = playbackRef.current?.spec.id;
        if (prevId && prevId !== id) unpinElohimAnim(prevId);
        pinElohimAnim(id);

        activePriorityRef.current = nextRank;
        const isHidden = typeof document !== 'undefined' && document.hidden;
        playbackRef.current = {
          spec, resolvedUrl: sheet.resolvedUrl, priority, startMs: performance.now(),
          pausedElapsedMs: isHidden ? 0 : null, lastFrame: 0, exiting: false,
          loop: Boolean(options?.loop), onComplete: options?.onComplete,
        };
        setActiveSpriteAnim({ spec, frameIndex: 0, resolvedUrl: sheet.resolvedUrl, isDecoded: true, priority, phase: 'entering' });
        enterRafRef.current = window.requestAnimationFrame(() => {
          enterRafRef.current = null;
          const cur = playbackRef.current;
          if (!mountedRef.current || !cur || cur.exiting || cur.spec.id !== id) return;
          setActiveSpriteAnim({ spec, frameIndex: cur.lastFrame, resolvedUrl: cur.resolvedUrl, isDecoded: true, priority, phase: 'playing' });
        });
        if (!isHidden) rafRef.current = window.requestAnimationFrame(stepFrame);
      });
    },
    [isSpeechProtectedRef, stepFrame, stopTimers],
  );

  return {
    activeSpec: activeSpriteAnim?.spec ?? null, frameIndex: activeSpriteAnim?.frameIndex ?? 0,
    activeSpriteAnim, triggerAnim, cancelByMaxPriority, cancelIdleOrUiAnim, cancelAnim,
  };
}

export function usePostSpeechAnimQueue(
  isSpeechProtectedRef: RefObject<boolean>,
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority, options?: TriggerElohimAnimOptions) => void,
  cancelIdleOrUiAnim: () => void,
) {
  const pendingRef = useRef<ElohimAnimId | null>(null);
  const lastFiredAtRef = useRef(0);
  const queuePostSpeechAnim = useCallback((id: ElohimAnimId) => { if (pendingRef.current === null) pendingRef.current = id; }, []);
  const clearPostSpeechAnim = useCallback(() => { pendingRef.current = null; }, []);
  const interruptForUserAction = useCallback(() => { pendingRef.current = null; cancelIdleOrUiAnim(); }, [cancelIdleOrUiAnim]);

  const flushPostSpeechAnim = useCallback((isStreaming: boolean) => {
    const queued = pendingRef.current;
    pendingRef.current = null;
    if (!queued || isStreaming) return;
    const now = Date.now();
    if (now - lastFiredAtRef.current < POST_SPEECH_ANIM_COOLDOWN_MS) return;
    lastFiredAtRef.current = now;
    isSpeechProtectedRef.current = false;
    triggerAnim(queued, 'post_speech_model');
  }, [isSpeechProtectedRef, triggerAnim]);

  return { queuePostSpeechAnim, clearPostSpeechAnim, interruptForUserAction, flushPostSpeechAnim };
}
