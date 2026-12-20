/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Choreography hook for Elohim's sprite-sheet animations:
 * - Idle-time warm-up of ONLY `soft_welcome_smile` and `look_voice_btn` (zero LCP impact)
 * - Intro Line 1 (`soft_welcome_smile`) & Line 3 (`look_voice_btn`) triggers
 * - Thinking state (`waiting_think`) trigger
 * - Living Idle Timer (18s hair_tuck/curious_lean, 45s soft_yawn/crazy_glass_knock)
 */

import { useEffect, useRef } from 'react';
import {
  preloadElohimAnim,
  type ElohimAnimId,
  type ElohimAnimPriority,
} from './elohimAnimations';
import type { ElohimStageState } from './elohimTypes';

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

export interface ElohimChoreographyParams {
  introActive: boolean;
  introIndex: number;
  effectiveStageState: ElohimStageState;
  isTyping: boolean;
  isLiveCallActive: boolean;
  inputValue: string;
  lineKey: number;
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void;
}

const IDLE_TIER_1_MS = 18000;
const IDLE_TIER_2_MS = 45000;
const IDLE_TIER_1_ANIMS: readonly ElohimAnimId[] = ['hair_tuck_idle', 'curious_lean'];
const IDLE_TIER_2_ANIMS: readonly ElohimAnimId[] = ['soft_yawn_idle', 'crazy_glass_knock'];

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function useElohimChoreography({
  introActive,
  introIndex,
  effectiveStageState,
  isTyping,
  isLiveCallActive,
  inputValue,
  lineKey,
  triggerAnim,
}: ElohimChoreographyParams): void {
  const prevThinkingRef = useRef(false);
  const lastIntroTriggerRef = useRef(-1);

  // Warm ONLY the 2 intro UI sheets during browser idle time after first paint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as IdleCallbackWindow;
    let cancelled = false;
    const warmIntroSheets = () => {
      if (cancelled) return;
      void preloadElohimAnim('soft_welcome_smile');
      void preloadElohimAnim('look_voice_btn');
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(warmIntroSheets, { timeout: 1500 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timerId = window.setTimeout(warmIntroSheets, 800);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  // Intro choreography: Line 1 -> soft_welcome_smile, Line 3 -> look_voice_btn
  useEffect(() => {
    if (!introActive || isLiveCallActive) return;
    if (lastIntroTriggerRef.current === introIndex) return;
    lastIntroTriggerRef.current = introIndex;
    if (introIndex === 0) {
      triggerAnim('soft_welcome_smile', 'ui');
    } else if (introIndex === 2) {
      triggerAnim('look_voice_btn', 'ui');
    }
  }, [introActive, introIndex, isLiveCallActive, triggerAnim]);

  // Thinking state choreography: entering 'thinking' -> waiting_think
  useEffect(() => {
    const isThinking = effectiveStageState === 'thinking';
    if (isThinking && !prevThinkingRef.current) {
      triggerAnim('waiting_think', 'ui');
    }
    prevThinkingRef.current = isThinking;
  }, [effectiveStageState, triggerAnim]);

  // Living idle timer: only when truly idle, not typing, and not in a live voice call
  useEffect(() => {
    const idleEligible = effectiveStageState === 'idle' && !isTyping && !isLiveCallActive;
    if (!idleEligible || typeof window === 'undefined') return;

    let t1: number | null = null;
    let t2: number | null = null;

    const clearTimers = () => {
      if (t1 !== null) {
        window.clearTimeout(t1);
        t1 = null;
      }
      if (t2 !== null) {
        window.clearTimeout(t2);
        t2 = null;
      }
    };

    const scheduleIdleTimers = () => {
      clearTimers();
      t1 = window.setTimeout(() => {
        if (!document.hidden) triggerAnim(pickRandom(IDLE_TIER_1_ANIMS), 'idle');
      }, IDLE_TIER_1_MS);
      t2 = window.setTimeout(() => {
        if (!document.hidden) triggerAnim(pickRandom(IDLE_TIER_2_ANIMS), 'idle');
      }, IDLE_TIER_2_MS);
    };

    scheduleIdleTimers();
    const onUserActivity = () => scheduleIdleTimers();
    window.addEventListener('pointerdown', onUserActivity, { passive: true });
    window.addEventListener('keydown', onUserActivity, { passive: true });

    return () => {
      clearTimers();
      window.removeEventListener('pointerdown', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
    };
  }, [effectiveStageState, isTyping, isLiveCallActive, inputValue, lineKey, triggerAnim]);
}
