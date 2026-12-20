/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Autonomous Living-Presence Engine for Elohim Concierge (zero LLM calls):
 * - Thinking/waiting choreography (350ms waiting_think -> 5400ms curious_lean)
 * - Graduated long-inactivity escalation (15s -> 36s -> 65s crazy_glass_knock -> 45s loop)
 * - Typing attentiveness on long paused drafts (1200ms pause, 45s cooldown)
 * - Voice pill hover/focus glance (450ms dwell -> look_voice_btn, 20s cooldown)
 */

import { useCallback, useEffect, useRef } from 'react';
import { preloadElohimAnim, type ElohimAnimId, type ElohimAnimPriority } from './elohimAnimations';

interface IdleCallbackWindow {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  cancelIdleCallback?: (id: number) => void;
}

export interface ElohimAutonomousLifeOptions {
  isThinking: boolean;
  isSpeaking: boolean;
  isVoiceCallActive: boolean;
  isIntroRunning: boolean;
  draftText: string;
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void;
}

const THINK_STAGE_1_MS = 350;
const THINK_STAGE_2_MS = 5400;
const IDLE_POLL_MS = 2000;
const IDLE_STAGE_1_MS = 15000;
const IDLE_STAGE_2_MS = 36000;
const IDLE_STAGE_3_MS = 65000;
const IDLE_MAINTENANCE_MS = 45000;
const TYPING_MIN_LEN = 22;
const TYPING_PAUSE_MS = 1200;
const TYPING_COOLDOWN_MS = 45000;
const VOICE_HOVER_DWELL_MS = 450;
const VOICE_HOVER_COOLDOWN_MS = 20000;

const STAGE_1_POOL: readonly ElohimAnimId[] = ['hair_tuck_idle', 'curious_lean', 'sigh_shrug'];
const STAGE_2_POOL: readonly ElohimAnimId[] = ['soft_yawn_idle', 'waiting_think'];
const MAINTENANCE_POOL: readonly ElohimAnimId[] = ['hair_tuck_idle', 'sigh_shrug', 'soft_yawn_idle'];

function isReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function pickNonRepeating(pool: readonly ElohimAnimId[], lastAnim: ElohimAnimId | null): ElohimAnimId {
  const candidates = pool.length > 1 && lastAnim ? pool.filter((id) => id !== lastAnim) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function useElohimAutonomousLife({
  isThinking, isSpeaking, isVoiceCallActive, isIntroRunning, draftText, triggerAnim,
}: ElohimAutonomousLifeOptions) {
  const lastActivityAtRef = useRef<number>(Date.now());
  const idleStageRef = useRef<0 | 1 | 2 | 3>(0);
  const lastLongIdleAtRef = useRef<number>(0);
  const lastAutoAnimRef = useRef<ElohimAnimId | null>(null);
  const lastTypingCueAtRef = useRef<number>(0);
  const lastVoiceHoverAtRef = useRef<number>(0);
  const voiceHoverTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  busyRef.current = isThinking || isSpeaking || isVoiceCallActive || isIntroRunning;

  const markActivity = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    idleStageRef.current = 0;
  }, []);

  // 1. Thinking / Waiting Choreography (350ms -> waiting_think, 5400ms -> curious_lean)
  useEffect(() => {
    markActivity();
    if (!isThinking || typeof window === 'undefined' || isReducedMotion()) return;
    const t1 = window.setTimeout(() => { lastAutoAnimRef.current = 'waiting_think'; triggerAnim('waiting_think', 'ui'); }, THINK_STAGE_1_MS);
    const t2 = window.setTimeout(() => { lastAutoAnimRef.current = 'curious_lean'; triggerAnim('curious_lean', 'ui'); }, THINK_STAGE_2_MS);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [isThinking, markActivity, triggerAnim]);

  // 2. Global user activity tracking + Long-Inactivity Escalation (2s poll)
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
        const pick = pickNonRepeating(STAGE_1_POOL, lastAutoAnimRef.current);
        lastAutoAnimRef.current = pick; idleStageRef.current = 1; triggerAnim(pick, 'idle');
      } else if (stage === 1 && idleMs >= IDLE_STAGE_2_MS) {
        const pick = pickNonRepeating(STAGE_2_POOL, lastAutoAnimRef.current);
        lastAutoAnimRef.current = pick; idleStageRef.current = 2; triggerAnim(pick, 'idle');
      } else if (stage === 2 && idleMs >= IDLE_STAGE_3_MS) {
        lastAutoAnimRef.current = 'crazy_glass_knock'; idleStageRef.current = 3; lastLongIdleAtRef.current = now;
        triggerAnim('crazy_glass_knock', 'idle');
      } else if (stage === 3 && now - lastLongIdleAtRef.current >= IDLE_MAINTENANCE_MS) {
        const pick = pickNonRepeating(MAINTENANCE_POOL, lastAutoAnimRef.current);
        lastAutoAnimRef.current = pick; lastLongIdleAtRef.current = now; triggerAnim(pick, 'idle');
      }
    }, IDLE_POLL_MS);

    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('touchstart', onActivity);
      window.clearInterval(intervalId);
    };
  }, [markActivity, triggerAnim]);

  // 3. Typing Attentiveness: long draft paused >= 1200ms (max once per 45s)
  useEffect(() => {
    markActivity();
    if (typeof window === 'undefined' || isReducedMotion() || isThinking || isSpeaking || isVoiceCallActive || isIntroRunning) return;
    if (draftText.trim().length < TYPING_MIN_LEN) return;
    const timerId = window.setTimeout(() => {
      if (document.hidden || busyRef.current) return;
      const now = Date.now();
      if (now - lastTypingCueAtRef.current < TYPING_COOLDOWN_MS) return;
      lastTypingCueAtRef.current = now;
      lastAutoAnimRef.current = 'curious_lean';
      triggerAnim('curious_lean', 'idle');
    }, TYPING_PAUSE_MS);
    return () => window.clearTimeout(timerId);
  }, [draftText, isThinking, isSpeaking, isVoiceCallActive, isIntroRunning, markActivity, triggerAnim]);

  // 4. Voice Button Hover / Focus Glance (450ms dwell -> look_voice_btn, 20s cooldown)
  const onVoiceButtonHoverEnd = useCallback(() => {
    if (voiceHoverTimerRef.current !== null) { window.clearTimeout(voiceHoverTimerRef.current); voiceHoverTimerRef.current = null; }
  }, []);

  const onVoiceButtonHoverStart = useCallback(() => {
    if (typeof window === 'undefined' || isReducedMotion() || busyRef.current) return;
    if (Date.now() - lastVoiceHoverAtRef.current < VOICE_HOVER_COOLDOWN_MS) return;
    onVoiceButtonHoverEnd();
    voiceHoverTimerRef.current = window.setTimeout(() => {
      voiceHoverTimerRef.current = null;
      if (document.hidden || busyRef.current || isReducedMotion()) return;
      lastVoiceHoverAtRef.current = Date.now();
      lastAutoAnimRef.current = 'look_voice_btn';
      triggerAnim('look_voice_btn', 'ui');
    }, VOICE_HOVER_DWELL_MS);
  }, [onVoiceButtonHoverEnd, triggerAnim]);

  useEffect(() => onVoiceButtonHoverEnd, [onVoiceButtonHoverEnd]);
  return { onVoiceButtonHoverStart, onVoiceButtonHoverEnd };
}

export function useElohimIntroAnims(
  introActive: boolean, introIndex: number, isLiveCallActive: boolean,
  triggerAnim: (id: ElohimAnimId, priority?: ElohimAnimPriority) => void,
): void {
  const lastIntroRef = useRef(-1);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as IdleCallbackWindow;
    let cancelled = false;
    const warm = () => { if (!cancelled) { void preloadElohimAnim('soft_welcome_smile'); void preloadElohimAnim('look_voice_btn'); } };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warm, { timeout: 1500 });
      return () => { cancelled = true; win.cancelIdleCallback?.(id); };
    }
    const id = window.setTimeout(warm, 800);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, []);

  useEffect(() => {
    if (!introActive || isLiveCallActive || lastIntroRef.current === introIndex) return;
    lastIntroRef.current = introIndex;
    if (introIndex === 0) {
      let tid: number | null = null;
      const rid = window.requestAnimationFrame(() => { tid = window.setTimeout(() => triggerAnim('soft_welcome_smile', 'ui'), 180); });
      return () => { window.cancelAnimationFrame(rid); if (tid !== null) window.clearTimeout(tid); };
    }
    if (introIndex === 2) triggerAnim('look_voice_btn', 'ui');
    return undefined;
  }, [introActive, introIndex, isLiveCallActive, triggerAnim]);
}
