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
} from './callSessionStore';

export const SILENCE_WARNING_AFTER_MS = 100_000;
export const SILENCE_TIMEOUT_MS = 120_000;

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

  const silenceTimerId = window.setInterval(checkSilence, 1000);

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
      void store.endCall('media_playback');
    }
  });

  let prevMusicPlaying = useMusicStore.getState().isPlaying;
  const unsubMusic = useMusicStore.subscribe((musicState) => {
    const started = musicState.isPlaying && !prevMusicPlaying;
    prevMusicPlaying = musicState.isPlaying;
    if (!started) return;
    const store = useCallSessionStore.getState();
    if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
      void store.endCall('media_playback');
    }
  });

  const onMediaPlayCapture = (ev: Event) => {
    const target = ev.target;
    if (!(target instanceof HTMLMediaElement)) return;
    if (target.closest('[data-nl-call-media="true"]')) return;
    const store = useCallSessionStore.getState();
    if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
      void store.endCall('media_playback');
    }
  };
  document.addEventListener('play', onMediaPlayCapture, true);

  return () => {
    window.clearInterval(silenceTimerId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    unsubAudio();
    unsubMusic();
    document.removeEventListener('play', onMediaPlayCapture, true);
  };
}
