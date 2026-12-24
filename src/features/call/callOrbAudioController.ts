/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent Orb Audio Controller for `/NL/call` & Floating Call Bubble.
 * - Owns a singleton CORS-free `<audio data-nl-call-media="true">` element so songs keep playing
 *   seamlessly when minimizing `/call` to the floating bubble or switching into Full Listen mode.
 * - Dynamically attaches `hls.js` for Personal R2 `.m3u8` audio streams (with Safari native fallback)
 *   and destroys HLS instances cleanly on track change or close.
 * - Runs smooth ~250ms automatic audio ducking:
 *     * `fullListenMode === true`               -> 1.00
 *     * `phase === 'speaking'` or mic energy high -> 0.08
 *     * `phase === 'listening'` / `'idle'`        -> 0.28
 */

import type Hls from 'hls.js';
import type { CallOrbAudioPayload } from './callTypes';
import { getCallMeterSnapshot, useCallSessionStore } from './callSessionLite';

export const ORB_DUCKED_VOLUME = 0.08;
export const ORB_IDLE_VOLUME = 0.28;
export const ORB_FULL_LISTEN_VOLUME = 1.0;
export const ORB_MIC_DUCK_THRESHOLD = 0.08;

let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioHls: Hls | null = null;
let loadedAudioUrl: string | null = null;
let currentSmoothedVolume = ORB_IDLE_VOLUME;
let duckRafId = 0;
let duckWakeUnsub: (() => void) | null = null;
let lastDuckMs = 0;
let loadGeneration = 0;

type PlayingListener = (playing: boolean) => void;
const playingListeners = new Set<PlayingListener>();

function emitPlaying(playing: boolean): void {
  for (const listener of playingListeners) {
    try {
      listener(playing);
    } catch {
      /* ignore listener errors */
    }
  }
}

export function subscribeOrbAudioPlaying(listener: PlayingListener): () => void {
  playingListeners.add(listener);
  return () => {
    playingListeners.delete(listener);
  };
}

export function getOrbAudioElement(): HTMLAudioElement | null {
  if (typeof document === 'undefined') return null;
  if (!sharedAudioEl) {
    const el = document.createElement('audio');
    el.preload = 'auto';
    el.setAttribute('data-nl-call-media', 'true');
    el.volume = ORB_IDLE_VOLUME;
    el.addEventListener('play', () => emitPlaying(true));
    el.addEventListener('pause', () => emitPlaying(false));
    el.addEventListener('ended', () => emitPlaying(false));
    sharedAudioEl = el;
  }
  return sharedAudioEl;
}

export function isOrbAudioCurrentlyPlaying(): boolean {
  return Boolean(sharedAudioEl && !sharedAudioEl.paused && !sharedAudioEl.ended);
}

export function getOrbAudioCurrentTime(): number {
  return sharedAudioEl?.currentTime || 0;
}

export function getOrbAudioCurrentVolume(): number {
  return currentSmoothedVolume;
}

function destroyAudioHls(): void {
  if (sharedAudioHls) {
    try {
      sharedAudioHls.stopLoad();
      sharedAudioHls.detachMedia();
      sharedAudioHls.destroy();
    } catch {
      /* ignore teardown errors */
    }
    sharedAudioHls = null;
  }
}

function clearDuckWakeSub(): void {
  if (duckWakeUnsub) {
    duckWakeUnsub();
    duckWakeUnsub = null;
  }
}

function stopDuckLoop(): void {
  clearDuckWakeSub();
  if (duckRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(duckRafId);
  }
  duckRafId = 0;
}

/**
 * Computes the target ducked volume for any active orb audio or video element.
 */
export function computeOrbDuckTargetVolume(params: {
  phase: string;
  fullListenMode: boolean;
  inputLevel: number;
}): number {
  if (params.fullListenMode) return ORB_FULL_LISTEN_VOLUME;
  if (params.phase === 'speaking' || params.inputLevel >= ORB_MIC_DUCK_THRESHOLD) {
    return ORB_DUCKED_VOLUME;
  }
  return ORB_IDLE_VOLUME;
}

function ensureDuckLoopRunning(): void {
  if (duckRafId || typeof requestAnimationFrame !== 'function') return;
  lastDuckMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const step = (now: number) => {
    const store = useCallSessionStore.getState();
    if (store.activeMedia?.kind !== 'audio' || !sharedAudioEl) {
      duckRafId = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastDuckMs) / 1000));
    lastDuckMs = now;

    const meter = getCallMeterSnapshot();
    const targetVol = computeOrbDuckTargetVolume({
      phase: store.phase,
      fullListenMode: store.fullListenMode,
      inputLevel: store.muted ? 0 : meter.inputLevel,
    });

    if (
      (store.phase === 'idle' || store.phase === 'error') &&
      Math.abs(targetVol - currentSmoothedVolume) < 0.003
    ) {
      currentSmoothedVolume = targetVol;
      sharedAudioEl.volume = Math.min(1, Math.max(0.02, targetVol));
      duckRafId = 0;
      if (!duckWakeUnsub) {
        duckWakeUnsub = useCallSessionStore.subscribe((next) => {
          if (next.activeMedia?.kind !== 'audio' || !sharedAudioEl) {
            clearDuckWakeSub();
            return;
          }
          const nextTarget = computeOrbDuckTargetVolume({
            phase: next.phase,
            fullListenMode: next.fullListenMode,
            inputLevel: 0,
          });
          if (
            (next.phase !== 'idle' && next.phase !== 'error') ||
            Math.abs(nextTarget - currentSmoothedVolume) >= 0.003
          ) {
            clearDuckWakeSub();
            ensureDuckLoopRunning();
          }
        });
      }
      return;
    }

    // ~250ms smooth ramp (exp(-12 * 0.25) ~= 0.05 -> 95% settled in ~250ms)
    currentSmoothedVolume += (targetVol - currentSmoothedVolume) * (1 - Math.exp(-12 * dt));
    sharedAudioEl.volume = Math.min(1, Math.max(0.02, currentSmoothedVolume));

    duckRafId = requestAnimationFrame(step);
  };

  duckRafId = requestAnimationFrame(step);
}

export function stopOrbAudioPlayback(): void {
  loadGeneration += 1;
  stopDuckLoop();
  destroyAudioHls();
  loadedAudioUrl = null;
  if (sharedAudioEl) {
    try {
      sharedAudioEl.pause();
      sharedAudioEl.removeAttribute('src');
      sharedAudioEl.load();
    } catch {
      /* ignore */
    }
  }
  emitPlaying(false);
}

export function toggleOrbAudioPlayback(): void {
  const audio = getOrbAudioElement();
  if (!audio) return;
  if (audio.paused) {
    void audio
      .play()
      .then(() => emitPlaying(true))
      .catch(() => {});
  } else {
    audio.pause();
    emitPlaying(false);
  }
}

export function syncOrbAudioWithPayload(media: CallOrbAudioPayload | null): void {
  if (!media) {
    stopOrbAudioPlayback();
    return;
  }

  const audio = getOrbAudioElement();
  if (!audio) return;

  ensureDuckLoopRunning();

  if (loadedAudioUrl === media.url) {
    if (media.autoplay !== false && audio.paused) {
      void audio
        .play()
        .then(() => emitPlaying(true))
        .catch(() => emitPlaying(false));
    }
    return;
  }

  const myGen = ++loadGeneration;
  destroyAudioHls();
  loadedAudioUrl = media.url;

  const store = useCallSessionStore.getState();
  const initialTarget = computeOrbDuckTargetVolume({
    phase: store.phase,
    fullListenMode: store.fullListenMode,
    inputLevel: store.muted ? 0 : getCallMeterSnapshot().inputLevel,
  });
  currentSmoothedVolume = initialTarget;
  audio.volume = initialTarget;

  const startPlayback = () => {
    if (myGen !== loadGeneration) return;
    if (media.autoplay !== false) {
      void audio
        .play()
        .then(() => {
          if (myGen === loadGeneration) emitPlaying(true);
        })
        .catch(() => {
          if (myGen === loadGeneration) emitPlaying(false);
        });
    }
  };

  const isHls = /\.m3u8(\?|$)/i.test(media.url);
  if (isHls) {
    void import('hls.js')
      .then(({ default: HlsCtor }) => {
        if (myGen !== loadGeneration) return;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({ enableWorker: true, lowLatencyMode: false });
          sharedAudioHls = hls;
          hls.loadSource(media.url);
          hls.attachMedia(audio);
          hls.on(HlsCtor.Events.MANIFEST_PARSED, startPlayback);
          hls.on(HlsCtor.Events.ERROR, (_, data) => {
            if (data.fatal && myGen === loadGeneration) {
              emitPlaying(false);
            }
          });
        } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
          audio.src = media.url;
          audio.load();
          startPlayback();
        } else {
          audio.src = media.url;
          audio.load();
          startPlayback();
        }
      })
      .catch(() => {
        if (myGen !== loadGeneration) return;
        audio.src = media.url;
        audio.load();
        startPlayback();
      });
    return;
  }

  audio.src = media.url;
  audio.load();
  startPlayback();
}
