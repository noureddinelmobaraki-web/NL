/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Autonomous Living-Presence Engine for Elohim Concierge (zero LLM calls):
 * - Genuine long-wait choreography (> 2.2s waiting_think -> 6.8s curious_lean)
 *   armed strictly while `isThinking && !hasFirstToken`
 * - Genuine long-inactivity escalation (28s hair_tuck_idle -> 55s soft_yawn_idle
 *   -> 85s curious_lean -> 55s maintenance loop)
 * - Single idempotent network-aware idle prewarm via `scheduleElohimPrewarm`
 */

import { useCallback, useEffect, useRef } from 'react';
import {
  scheduleElohimPrewarm,
  type ElohimAnimId,
  type ElohimAnimPriority,
} from './elohimAnimations';

export interface ElohimAutonomousLifeOptions {
  isThinking: boolean;
  hasFirstToken: boolean;
  isSpeaking: boolean;
  isVoiceCallActive: boolean;
  isIntroRunning: boolean;
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void;
}

const THINK_STAGE_1_MS = 2200;
const THINK_STAGE_2_MS = 6800;
const IDLE_POLL_MS = 2000;
const IDLE_STAGE_1_MS = 28000;
const IDLE_STAGE_2_MS = 55000;
const IDLE_STAGE_3_MS = 85000;
const IDLE_MAINTENANCE_MS = 55000;

const MAINTENANCE_POOL: readonly ElohimAnimId[] = [
  'hair_tuck_idle',
  'soft_yawn_idle',
  'curious_lean',
];

function isReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function pickNonRepeating(
  pool: readonly ElohimAnimId[],
  lastAnim: ElohimAnimId | null,
): ElohimAnimId {
  const candidates = pool.length > 1 && lastAnim ? pool.filter((id) => id !== lastAnim) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function useElohimAutonomousLife({
  isThinking,
  hasFirstToken,
  isSpeaking,
  isVoiceCallActive,
  isIntroRunning,
  triggerAnim,
}: ElohimAutonomousLifeOptions): void {
  const lastActivityAtRef = useRef<number>(Date.now());
  const idleStageRef = useRef<0 | 1 | 2 | 3>(0);
  const lastLongIdleAtRef = useRef<number>(0);
  const lastAutoAnimRef = useRef<ElohimAnimId | null>(null);
  const busyRef = useRef(false);
  busyRef.current = isThinking || isSpeaking || isVoiceCallActive || isIntroRunning;

  const markActivity = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    idleStageRef.current = 0;
  }, []);

  // Single idempotent network-aware idle prewarm
  useEffect(() => {
    scheduleElohimPrewarm();
  }, []);

  // 1. Genuine Long-Wait Choreography (> 2.2s waiting_think, 6.8s curious_lean)
  useEffect(() => {
    markActivity();
    if (!isThinking || hasFirstToken || typeof window === 'undefined' || isReducedMotion()) return;
    const t1 = window.setTimeout(() => {
      lastAutoAnimRef.current = 'waiting_think';
      triggerAnim('waiting_think', 'long_wait');
    }, THINK_STAGE_1_MS);
    const t2 = window.setTimeout(() => {
      lastAutoAnimRef.current = 'curious_lean';
      triggerAnim('curious_lean', 'long_wait');
    }, THINK_STAGE_2_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isThinking, hasFirstToken, markActivity, triggerAnim]);

  // 2. Global user activity tracking + Long-Inactivity Escalation (28s / 55s / 85s)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onActivity = () => markActivity();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });

    const intervalId = window.setInterval(() => {
      if (document.hidden || busyRef.current || isReducedMotion()) return;
      const now = Date.now();
      const idleMs = now - lastActivityAtRef.current;
      const stage = idleStageRef.current;
      if (stage === 0 && idleMs >= IDLE_STAGE_1_MS) {
        lastAutoAnimRef.current = 'hair_tuck_idle';
        idleStageRef.current = 1;
        triggerAnim('hair_tuck_idle', 'long_idle');
      } else if (stage === 1 && idleMs >= IDLE_STAGE_2_MS) {
        lastAutoAnimRef.current = 'soft_yawn_idle';
        idleStageRef.current = 2;
        triggerAnim('soft_yawn_idle', 'long_idle');
      } else if (stage === 2 && idleMs >= IDLE_STAGE_3_MS) {
        lastAutoAnimRef.current = 'curious_lean';
        idleStageRef.current = 3;
        lastLongIdleAtRef.current = now;
        triggerAnim('curious_lean', 'long_idle');
      } else if (stage === 3 && now - lastLongIdleAtRef.current >= IDLE_MAINTENANCE_MS) {
        const pick = pickNonRepeating(MAINTENANCE_POOL, lastAutoAnimRef.current);
        lastAutoAnimRef.current = pick;
        lastLongIdleAtRef.current = now;
        triggerAnim(pick, 'long_idle');
      }
    }, IDLE_POLL_MS);

    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.clearInterval(intervalId);
    };
  }, [markActivity, triggerAnim]);
}
