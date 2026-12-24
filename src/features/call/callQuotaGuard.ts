/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Smart Quota-Protection Auto-Shutdown Guard:
 * 1. Terminates floating voice calls on real media playback (music, cinema, anime, audio/video tags).
 * 2. Terminates inactive voice calls after 120s of silence (with gentle 20s warning countdown).
 * 3. Drift-proof clock comparison (`Date.now() - lastActivityAt`) checked every 1s & visibilitychange.
 */

import { audioManager, type AudioSource } from '../../audio/audioManager';
import { useMusicStore } from '../music/store/musicStore';
import {
  isCallPhaseActive,
  resumeActiveCallAudioContexts,
  useCallSessionStore,
  type CallViewMode,
} from './callSessionLite';

export const SILENCE_WARNING_AFTER_MS = 100_000;
export const SILENCE_TIMEOUT_MS = 120_000;
export const AGENT_PLAYBACK_GRACE_MS = 2_500;

let agentPlaybackGraceUntilMs = 0;
let pendingGraceTimerId: number | null = null;

/**
 * Records that the hands-free voice agent just clicked a Play/Watch control,
 * granting a 2.5s grace window so the agent can finish its brief farewell
 * before the floating call auto-closes on media playback.
 */
export function markAgentInitiatedPlayback(now = Date.now()): void {
  agentPlaybackGraceUntilMs = Math.max(agentPlaybackGraceUntilMs, now + AGENT_PLAYBACK_GRACE_MS);
}

export function getAgentPlaybackGraceRemainingMs(now = Date.now()): number {
  return Math.max(0, agentPlaybackGraceUntilMs - now);
}

export function resetAgentPlaybackGrace(): void {
  agentPlaybackGraceUntilMs = 0;
  if (pendingGraceTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingGraceTimerId);
    pendingGraceTimerId = null;
  }
}

export function scheduleGracefulMediaPlaybackEnd(
  endFn: () => void | Promise<void>,
  now = Date.now(),
): () => void {
  const remaining = getAgentPlaybackGraceRemainingMs(now);
  if (remaining <= 0) {
    void endFn();
    return () => {};
  }

  if (typeof window === 'undefined') {
    void endFn();
    return () => {};
  }

  if (pendingGraceTimerId !== null) {
    window.clearTimeout(pendingGraceTimerId);
  }

  const timerId = window.setTimeout(() => {
    if (pendingGraceTimerId === timerId) {
      pendingGraceTimerId = null;
    }
    agentPlaybackGraceUntilMs = 0;
    void endFn();
  }, remaining);
  pendingGraceTimerId = timerId;

  return () => {
    if (pendingGraceTimerId === timerId) {
      window.clearTimeout(timerId);
      pendingGraceTimerId = null;
    }
  };
}

export function evaluateSilenceTimeout(
  lastActivityAt: number,
  now = Date.now(),
): { warningSecondsLeft: number | null; expired: boolean } {
  const elapsedMs = Math.max(0, now - lastActivityAt);
  if (elapsedMs >= SILENCE_TIMEOUT_MS) {
    return { warningSecondsLeft: null, expired: true };
  }
  if (elapsedMs >= SILENCE_WARNING_AFTER_MS) {
    const remainingSec = Math.max(1, Math.ceil((SILENCE_TIMEOUT_MS - elapsedMs) / 1000));
    return { warningSecondsLeft: remainingSec, expired: false };
  }
  return { warningSecondsLeft: null, expired: false };
}

export function shouldTerminateOnAudioSource(
  source: AudioSource | null,
  viewMode: CallViewMode,
  callActive: boolean,
): boolean {
  if (!callActive || viewMode !== 'floating') return false;
  if (!source || source === 'bg' || source === 'intro') return false;
  return true;
}

export function startCallQuotaGuard(): () => void {
  const triggerGracefulMediaEnd = () => {
    scheduleGracefulMediaPlaybackEnd(() => {
      const store = useCallSessionStore.getState();
      if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
        void store.endCall('media_playback');
      }
    });
  };

  const checkSilence = () => {
    const store = useCallSessionStore.getState();
    if (!isCallPhaseActive(store.phase)) {
      if (store.silenceWarningSecondsLeft !== null) {
        store.setSilenceWarningSecondsLeft(null);
      }
      return;
    }

    const result = evaluateSilenceTimeout(store.lastActivityAt, Date.now());
    if (result.expired) {
      void store.endCall('silence');
      return;
    }
    if (store.silenceWarningSecondsLeft !== result.warningSecondsLeft) {
      store.setSilenceWarningSecondsLeft(result.warningSecondsLeft);
    }
  };

  let silenceTimerId: number | null = null;
  const syncSilenceTimer = () => {
    const active = isCallPhaseActive(useCallSessionStore.getState().phase);
    if (active && silenceTimerId === null) {
      silenceTimerId = window.setInterval(checkSilence, 1000);
    } else if (!active && silenceTimerId !== null) {
      window.clearInterval(silenceTimerId);
      silenceTimerId = null;
    }
  };
  syncSilenceTimer();
  const unsubCallPhase = useCallSessionStore.subscribe(syncSilenceTimer);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkSilence();
      const store = useCallSessionStore.getState();
      if (isCallPhaseActive(store.phase)) {
        void resumeActiveCallAudioContexts();
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const unsubAudio = audioManager.subscribeActive(() => {
    const source = audioManager.getCurrentActive();
    const store = useCallSessionStore.getState();
    if (shouldTerminateOnAudioSource(source, store.viewMode, isCallPhaseActive(store.phase))) {
      triggerGracefulMediaEnd();
    }
  });

  let prevMusicPlaying = useMusicStore.getState().isPlaying;
  const unsubMusic = useMusicStore.subscribe((musicState) => {
    const started = musicState.isPlaying && !prevMusicPlaying;
    prevMusicPlaying = musicState.isPlaying;
    if (!started) return;
    const store = useCallSessionStore.getState();
    if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
      triggerGracefulMediaEnd();
    }
  });

  const onMediaPlayCapture = (ev: Event) => {
    const target = ev.target;
    if (!(target instanceof HTMLMediaElement)) return;
    if (target.muted || target.volume === 0 || target.id === 'bg-audio') return;
    if (target.closest('[data-nl-call-media="true"]')) return;
    if (target.closest('[data-nl-call-sfx="true"]')) return;
    if (target.closest('[data-nl-call-preview="true"]')) return;
    const store = useCallSessionStore.getState();
    if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
      triggerGracefulMediaEnd();
    }
  };
  document.addEventListener('play', onMediaPlayCapture, true);

  return () => {
    unsubCallPhase();
    if (silenceTimerId !== null) {
      window.clearInterval(silenceTimerId);
      silenceTimerId = null;
    }
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubAudio();
    unsubMusic();
    document.removeEventListener('play', onMediaPlayCapture, true);
    resetAgentPlaybackGrace();
  };
}
