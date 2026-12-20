/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Deterministic 1.0x real-time rAF player for Elohim's 6x6 HD WebP sprite-sheet
 * animations with 6-level priority arbitration, double speech-protection gate,
 * LRU texture pinning, selective cancellation, and `document.hidden` pause/resume.
 */

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  ELOHIM_ANIMATIONS,
  loadElohimAnim,
  pinElohimAnim,
  unpinElohimAnim,
  type ElohimAnimId,
  type ElohimAnimPriority,
  type ElohimAnimSpec,
} from './elohimAnimations';

export interface ActiveElohimSpriteAnim {
  readonly spec: ElohimAnimSpec;
  readonly frameIndex: number;
  readonly resolvedUrl: string;
  readonly isDecoded: boolean;
  readonly priority: ElohimAnimPriority;
}

export interface UseElohimSpriteAnimOptions {
  isSpeechProtectedRef: RefObject<boolean>;
}

const PRIORITY_RANK: Readonly<Record<ElohimAnimPriority, number>> = {
  long_idle: 1,
  long_wait: 2,
  post_speech_model: 3,
  call_explicit: 4,
  sfx: 5,
  easter_egg: 5,
};

const SPEECH_PROTECTED_MAX_RANK = 3;

function isReducedMotionPreferred(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

interface PlaybackState {
  spec: ElohimAnimSpec;
  resolvedUrl: string;
  priority: ElohimAnimPriority;
  startMs: number;
  pausedElapsedMs: number | null;
  lastFrame: number;
}

export function useElohimSpriteAnim({ isSpeechProtectedRef }: UseElohimSpriteAnimOptions) {
  const [activeSpriteAnim, setActiveSpriteAnim] = useState<ActiveElohimSpriteAnim | null>(null);
  const rafRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);
  const activePriorityRef = useRef(0);
  const pendingPriorityRef = useRef(0);
  const playbackRef = useRef<PlaybackState | null>(null);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearActive = useCallback(() => {
    stopRaf();
    const prevId = playbackRef.current?.spec.id;
    playbackRef.current = null;
    activePriorityRef.current = 0;
    if (prevId) unpinElohimAnim(prevId);
    setActiveSpriteAnim(null);
  }, [stopRaf]);

  const cancelByMaxPriority = useCallback(
    (maxPriority: ElohimAnimPriority) => {
      const maxRank = PRIORITY_RANK[maxPriority];
      if (pendingPriorityRef.current > 0 && pendingPriorityRef.current <= maxRank) {
        reqIdRef.current += 1;
        pendingPriorityRef.current = 0;
      }
      if (activePriorityRef.current > 0 && activePriorityRef.current <= maxRank) {
        clearActive();
      }
    },
    [clearActive],
  );

  const cancelIdleOrUiAnim = useCallback(() => {
    cancelByMaxPriority('long_wait');
  }, [cancelByMaxPriority]);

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
      if (pb.pausedElapsedMs !== null) {
        pb.startMs = now - pb.pausedElapsedMs;
        pb.pausedElapsedMs = null;
      }

      const elapsed = Math.max(0, now - pb.startMs);
      const nextFrame = Math.floor((elapsed / pb.spec.durationMs) * pb.spec.frames);
      if (nextFrame >= pb.spec.frames) { clearActive(); return; }
      if (nextFrame !== pb.lastFrame) {
        pb.lastFrame = nextFrame;
        setActiveSpriteAnim({
          spec: pb.spec,
          frameIndex: nextFrame,
          resolvedUrl: pb.resolvedUrl,
          isDecoded: true,
          priority: pb.priority,
        });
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
        if (pb.pausedElapsedMs !== null) {
          pb.startMs = performance.now() - pb.pausedElapsedMs;
          pb.pausedElapsedMs = null;
        }
        rafRef.current = window.requestAnimationFrame(stepFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reqIdRef.current += 1;
      stopRaf();
      const prevId = playbackRef.current?.spec.id;
      playbackRef.current = null;
      activePriorityRef.current = 0;
      pendingPriorityRef.current = 0;
      if (prevId) unpinElohimAnim(prevId);
    };
  }, [stepFrame, stopRaf]);

  const triggerAnim = useCallback(
    (id: ElohimAnimId, priority: ElohimAnimPriority = 'post_speech_model') => {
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

        stopRaf();
        const prevId = playbackRef.current?.spec.id;
        if (prevId && prevId !== id) unpinElohimAnim(prevId);
        pinElohimAnim(id);

        activePriorityRef.current = nextRank;
        const isHidden = typeof document !== 'undefined' && document.hidden;
        playbackRef.current = {
          spec,
          resolvedUrl: sheet.resolvedUrl,
          priority,
          startMs: performance.now(),
          pausedElapsedMs: isHidden ? 0 : null,
          lastFrame: 0,
        };
        setActiveSpriteAnim({
          spec,
          frameIndex: 0,
          resolvedUrl: sheet.resolvedUrl,
          isDecoded: true,
          priority,
        });
        if (!isHidden) rafRef.current = window.requestAnimationFrame(stepFrame);
      });
    },
    [isSpeechProtectedRef, stepFrame, stopRaf],
  );

  return {
    activeSpec: activeSpriteAnim?.spec ?? null,
    frameIndex: activeSpriteAnim?.frameIndex ?? 0,
    activeSpriteAnim,
    triggerAnim,
    cancelByMaxPriority,
    cancelIdleOrUiAnim,
    cancelAnim,
  };
}

const POST_SPEECH_ANIM_COOLDOWN_MS = 4000;

export function usePostSpeechAnimQueue(
  isSpeechProtectedRef: RefObject<boolean>,
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void,
  cancelIdleOrUiAnim: () => void,
) {
  const pendingRef = useRef<ElohimAnimId | null>(null);
  const lastFiredAtRef = useRef(0);

  const queuePostSpeechAnim = useCallback((id: ElohimAnimId) => {
    if (pendingRef.current === null) pendingRef.current = id;
  }, []);
  const clearPostSpeechAnim = useCallback(() => { pendingRef.current = null; }, []);
  const interruptForUserAction = useCallback(() => {
    pendingRef.current = null;
    cancelIdleOrUiAnim();
  }, [cancelIdleOrUiAnim]);

  const flushPostSpeechAnim = useCallback(
    (isStreaming: boolean) => {
      const queued = pendingRef.current;
      pendingRef.current = null;
      if (!queued || isStreaming) return;
      const now = Date.now();
      if (now - lastFiredAtRef.current < POST_SPEECH_ANIM_COOLDOWN_MS) return;
      lastFiredAtRef.current = now;
      isSpeechProtectedRef.current = false;
      triggerAnim(queued, 'post_speech_model');
    },
    [isSpeechProtectedRef, triggerAnim],
  );

  return { queuePostSpeechAnim, clearPostSpeechAnim, interruptForUserAction, flushPostSpeechAnim };
}
