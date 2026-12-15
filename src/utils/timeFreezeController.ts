/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Centralized GTA 5 / Red Dead style two-stage Time-Freeze controller.
 *
 * Stage 1 (0ms -> 180ms): Time-dilation warp — slows active Web Animations
 * and live <video> playback inside `.nl-time-freeze-stage`, pauses them at
 * 160ms, and activates GPU scale/desaturate warp via `data-nl-time-freeze`.
 *
 * Stage 2 (180ms+): Deep freeze — sets `data-nl-deep-freeze="true"` so the
 * browser can skip background layout/paint (`contain: strict; content-visibility: hidden`)
 * and notifies JS/WebGL/RAF loops via `useTimeFreeze()` + `nl:time-freeze`.
 */

import { playTimeFreezeWhoosh } from '../features/mobileWheelHome/wheelAudioEngine';
import { loadPrefs } from './userPrefs';

export type TimeFreezePhase = 'idle' | 'warping' | 'deep';

export interface TimeFreezeSnapshot {
  readonly frozen: boolean;
  readonly phase: TimeFreezePhase;
}

export type TimeFreezeListener = (snapshot: TimeFreezeSnapshot) => void;

interface SavedAnimation {
  anim: Animation;
  originalRate: number;
}

interface SavedVideo {
  video: HTMLVideoElement;
  originalRate: number;
}

const PAUSE_MEDIA_DELAY_MS = 160;
const DEEP_FREEZE_DELAY_MS = 180;

let currentSnapshot: TimeFreezeSnapshot = Object.freeze({
  frozen: false,
  phase: 'idle',
});

const listeners = new Set<TimeFreezeListener>();
let savedAnimations: SavedAnimation[] = [];
let savedVideos: SavedVideo[] = [];
let trackedVideos = new WeakSet<HTMLVideoElement>();
let pauseTimer: number | null = null;
let deepFreezeTimer: number | null = null;

function isWhooshAllowed(playAudio?: boolean): boolean {
  if (playAudio === false) return false;
  try {
    const prefs = loadPrefs();
    if (prefs.audioIntent === 'user-paused' || prefs.lastVolume <= 0) {
      return false;
    }
    const wheelMuted = localStorage.getItem('nl_wheel_sound_v1');
    if (wheelMuted === 'off' || wheelMuted === '0' || wheelMuted === 'false') {
      return false;
    }
  } catch {
    /* ignore storage errors */
  }
  return true;
}

function notifySubscribers(): void {
  listeners.forEach((listener) => {
    try {
      listener(currentSnapshot);
    } catch {
      /* isolate subscriber errors */
    }
  });
}

function updateSnapshot(frozen: boolean, phase: TimeFreezePhase): void {
  if (currentSnapshot.frozen === frozen && currentSnapshot.phase === phase) {
    return;
  }
  currentSnapshot = Object.freeze({ frozen, phase });
  notifySubscribers();
}

function dispatchFreezeEvent(frozen: boolean, phase: TimeFreezePhase): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent('nl:time-freeze', {
        detail: { frozen, phase },
      }),
    );
  } catch {
    /* ignore CustomEvent dispatch errors */
  }
}

function getStageElements(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll<HTMLElement>('.nl-time-freeze-stage'));
}

function clearPendingTimers(): void {
  if (pauseTimer !== null) {
    clearTimeout(pauseTimer);
    pauseTimer = null;
  }
  if (deepFreezeTimer !== null) {
    clearTimeout(deepFreezeTimer);
    deepFreezeTimer = null;
  }
}

export function isTimeFrozen(): boolean {
  return currentSnapshot.frozen;
}

export function getTimeFreezePhase(): TimeFreezePhase {
  return currentSnapshot.phase;
}

export function getTimeFreezeSnapshot(): TimeFreezeSnapshot {
  return currentSnapshot;
}

export function subscribeTimeFreeze(listener: TimeFreezeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export interface BeginTimeFreezeOptions {
  playAudio?: boolean;
}

export function beginTimeFreeze(options: BeginTimeFreezeOptions = {}): void {
  if (currentSnapshot.frozen) {
    return;
  }

  clearPendingTimers();

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-nl-time-freeze', 'true');
    root.setAttribute('data-island-open', 'true');
    root.removeAttribute('data-nl-deep-freeze');

    const stages = getStageElements();
    for (const stage of stages) {
      stage.removeAttribute('data-nl-deep-freeze');
      try {
        (stage as HTMLElement & { inert: boolean }).inert = true;
      } catch {
        /* ignore inert unsupported */
      }

      // Stage 1A: Slow active Web Animations inside stage
      try {
        if (typeof stage.getAnimations === 'function') {
          const animations = stage.getAnimations({ subtree: true });
          for (const anim of animations) {
            if (anim.playState === 'running') {
              const originalRate =
                typeof anim.playbackRate === 'number' && Number.isFinite(anim.playbackRate)
                  ? anim.playbackRate
                  : 1;
              savedAnimations.push({ anim, originalRate });
              try {
                if (typeof anim.updatePlaybackRate === 'function') {
                  anim.updatePlaybackRate(0.15);
                } else {
                  anim.playbackRate = 0.15;
                }
              } catch {
                /* ignore animation rate error */
              }
            }
          }
        }
      } catch {
        /* ignore getAnimations errors */
      }

      // Stage 1B: Slow active <video> elements inside stage
      try {
        const videos = stage.querySelectorAll<HTMLVideoElement>('video');
        for (const video of videos) {
          if (!video.paused && !video.ended && !trackedVideos.has(video)) {
            trackedVideos.add(video);
            const originalRate =
              typeof video.playbackRate === 'number' && Number.isFinite(video.playbackRate)
                ? video.playbackRate
                : 1;
            savedVideos.push({ video, originalRate });
            try {
              video.playbackRate = 0.25;
            } catch {
              /* ignore playbackRate errors */
            }
          }
        }
      } catch {
        /* ignore video query errors */
      }
    }
  }

  if (isWhooshAllowed(options.playAudio)) {
    playTimeFreezeWhoosh(true, true);
  }

  updateSnapshot(true, 'warping');
  dispatchFreezeEvent(true, 'warping');

  // At 160ms, pause the slowed animations and videos cleanly
  pauseTimer = window.setTimeout(() => {
    pauseTimer = null;
    if (!currentSnapshot.frozen) return;

    for (const entry of savedAnimations) {
      try {
        entry.anim.pause();
      } catch {
        /* ignore */
      }
    }
    for (const entry of savedVideos) {
      try {
        entry.video.pause();
      } catch {
        /* ignore */
      }
    }
  }, PAUSE_MEDIA_DELAY_MS);

  // Stage 2 (180ms+): Deep freeze — halt background layout/paint & loops
  deepFreezeTimer = window.setTimeout(() => {
    deepFreezeTimer = null;
    if (!currentSnapshot.frozen) return;

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-nl-deep-freeze', 'true');
      const stages = getStageElements();
      for (const stage of stages) {
        stage.setAttribute('data-nl-deep-freeze', 'true');
      }
    }

    updateSnapshot(true, 'deep');
    dispatchFreezeEvent(true, 'deep');
  }, DEEP_FREEZE_DELAY_MS);
}

export interface EndTimeFreezeOptions {
  /** Skip resuming previously playing videos when navigating to a new page. */
  navigated?: boolean;
  playAudio?: boolean;
}

export function endTimeFreeze(options: EndTimeFreezeOptions = {}): void {
  const wasFrozen = currentSnapshot.frozen;
  clearPendingTimers();

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.removeAttribute('data-nl-time-freeze');
    root.removeAttribute('data-island-open');
    root.removeAttribute('data-nl-deep-freeze');

    const stages = getStageElements();
    for (const stage of stages) {
      stage.removeAttribute('data-nl-deep-freeze');
      try {
        (stage as HTMLElement & { inert: boolean }).inert = false;
      } catch {
        /* ignore */
      }
    }
  }

  const animationsToRestore = savedAnimations;
  savedAnimations = [];
  for (const { anim, originalRate } of animationsToRestore) {
    try {
      if (typeof anim.updatePlaybackRate === 'function') {
        anim.updatePlaybackRate(originalRate);
      } else {
        anim.playbackRate = originalRate;
      }
      if (!options.navigated && anim.playState === 'paused') {
        anim.play();
      }
    } catch {
      /* ignore disconnected/finished animation errors */
    }
  }

  const videosToRestore = savedVideos;
  savedVideos = [];
  trackedVideos = new WeakSet<HTMLVideoElement>();
  for (const { video, originalRate } of videosToRestore) {
    try {
      video.playbackRate = originalRate;
      if (!options.navigated && video.isConnected && !video.ended) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            /* ignore autoplay resume rejection */
          });
        }
      }
    } catch {
      /* ignore video restore errors */
    }
  }

  if (wasFrozen && !options.navigated && isWhooshAllowed(options.playAudio)) {
    playTimeFreezeWhoosh(false, true);
  }

  updateSnapshot(false, 'idle');
  if (wasFrozen) {
    dispatchFreezeEvent(false, 'idle');
  }
}

/** Test utility to reset controller state cleanly between test cases. */
export function resetTimeFreezeForTests(): void {
  endTimeFreeze({ navigated: true, playAudio: false });
}
