/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Centralized GTA 5 / Red Dead style two-stage Time-Freeze controller.
 *
 * Stage 1 (0ms -> 180ms): Time-dilation warp — slows active Web Animations
 * and live <video> playback across all freezable document.body roots
 * (including portaled full-screen pages), pauses <audio>, suppresses
 * background audio via audioManager, broadcasts YouTube/Vimeo iframe pause
 * commands, guards late .play() events in capture phase, and pauses slowed
 * videos/animations at 160ms.
 *
 * Stage 2 (180ms+): Deep freeze — sets `data-nl-deep-freeze="true"` so the
 * browser constrains layout/style on background trees while keeping the
 * frozen frame visible behind the translucent wheel, and notifies JS/WebGL/RAF
 * loops via `useTimeFreeze()` + `nl:time-freeze`.
 */

import { audioManager } from '../audio/audioManager';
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

interface SavedMedia {
  media: HTMLMediaElement;
  originalRate: number;
  isVideo: boolean;
}

interface SavedIframe {
  iframe: HTMLIFrameElement;
  provider: 'youtube' | 'vimeo';
}

const PAUSE_MEDIA_DELAY_MS = 160;
const DEEP_FREEZE_DELAY_MS = 180;
const AUDIO_SUPPRESSION_REASON = 'time_freeze';

let currentSnapshot: TimeFreezeSnapshot = Object.freeze({
  frozen: false,
  phase: 'idle',
});

const listeners = new Set<TimeFreezeListener>();
let savedAnimations: SavedAnimation[] = [];
let savedMedia: SavedMedia[] = [];
let savedIframes: SavedIframe[] = [];
let frozenRoots: HTMLElement[] = [];
let trackedMedia = new WeakSet<HTMLMediaElement>();
let pauseTimer: number | null = null;
let deepFreezeTimer: number | null = null;
let playCaptureAttached = false;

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

function getFreezableRoots(): HTMLElement[] {
  if (typeof document === 'undefined' || !document.body) return [];
  const roots: HTMLElement[] = [];
  for (const el of Array.from(document.body.children)) {
    if (
      el instanceof HTMLElement &&
      !el.matches('.nl-gta-wheel-overlay, .nl-wheel-dock-bar') &&
      !el.hasAttribute('data-nl-agent-ignore')
    ) {
      roots.push(el);
    }
  }
  return roots;
}

function getStageElements(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll<HTMLElement>('.nl-time-freeze-stage'));
}

function isExcludedMediaElement(el: Element): boolean {
  if (el.matches('[data-nl-call-media="true"]')) return true;
  if (
    typeof el.closest === 'function' &&
    el.closest('.nl-gta-wheel-overlay, .nl-wheel-dock-bar, [data-nl-call-media="true"]')
  ) {
    return true;
  }
  return false;
}

function detectIframeProvider(iframe: HTMLIFrameElement): 'youtube' | 'vimeo' | null {
  const src = (iframe.getAttribute('src') || iframe.src || '').toLowerCase();
  if (!src) return null;
  if (
    src.includes('youtube.com/embed') ||
    src.includes('youtube-nocookie.com/embed') ||
    src.includes('youtu.be/')
  ) {
    return 'youtube';
  }
  if (src.includes('player.vimeo.com/video') || src.includes('vimeo.com/')) {
    return 'vimeo';
  }
  return null;
}

function sendIframeMediaCommand(
  iframe: HTMLIFrameElement,
  provider: 'youtube' | 'vimeo',
  action: 'pause' | 'play',
): void {
  try {
    const targetWindow = iframe.contentWindow;
    if (!targetWindow) return;
    if (provider === 'youtube') {
      targetWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: action === 'pause' ? 'pauseVideo' : 'playVideo',
          args: '',
        }),
        '*',
      );
    } else {
      targetWindow.postMessage(
        JSON.stringify({
          method: action === 'pause' ? 'pause' : 'play',
        }),
        '*',
      );
    }
  } catch {
    /* ignore cross-origin postMessage errors */
  }
}

function onDocumentPlayCapture(event: Event): void {
  if (!currentSnapshot.frozen) return;
  const target = event.target;
  if (!(target instanceof HTMLMediaElement)) return;
  if (isExcludedMediaElement(target)) return;

  if (!trackedMedia.has(target)) {
    trackedMedia.add(target);
    const originalRate =
      typeof target.playbackRate === 'number' && Number.isFinite(target.playbackRate)
        ? target.playbackRate
        : 1;
    savedMedia.push({
      media: target,
      originalRate,
      isVideo: target.tagName === 'VIDEO',
    });
  }

  try {
    target.pause();
  } catch {
    /* ignore pause errors */
  }
}

function attachPlayCapture(): void {
  if (playCaptureAttached || typeof document === 'undefined') return;
  document.addEventListener('play', onDocumentPlayCapture, true);
  playCaptureAttached = true;
}

function detachPlayCapture(): void {
  if (!playCaptureAttached || typeof document === 'undefined') return;
  document.removeEventListener('play', onDocumentPlayCapture, true);
  playCaptureAttached = false;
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

  try {
    audioManager.suppressBg(AUDIO_SUPPRESSION_REASON);
  } catch {
    /* ignore audioManager errors */
  }

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-nl-time-freeze', 'true');
    root.setAttribute('data-island-open', 'true');
    root.removeAttribute('data-nl-deep-freeze');

    attachPlayCapture();

    const roots = getFreezableRoots();
    frozenRoots = roots;

    for (const el of roots) {
      el.removeAttribute('data-nl-deep-freeze');
      try {
        (el as HTMLElement & { inert: boolean }).inert = true;
      } catch {
        /* ignore inert unsupported */
      }

      // Stage 1A: Slow active Web Animations across every freezable root (including portaled pages)
      try {
        if (typeof el.getAnimations === 'function') {
          const animations = el.getAnimations({ subtree: true });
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
    }

    for (const stage of getStageElements()) {
      stage.removeAttribute('data-nl-deep-freeze');
      try {
        (stage as HTMLElement & { inert: boolean }).inert = true;
      } catch {
        /* ignore inert unsupported */
      }
    }

    // Stage 1B: Scan all <video> and <audio> elements across the document (excluding wheel & active call)
    try {
      const mediaElements = document.querySelectorAll<HTMLMediaElement>('video, audio');
      for (const media of mediaElements) {
        if (isExcludedMediaElement(media)) continue;
        if (!media.paused && !media.ended && !trackedMedia.has(media)) {
          trackedMedia.add(media);
          const originalRate =
            typeof media.playbackRate === 'number' && Number.isFinite(media.playbackRate)
              ? media.playbackRate
              : 1;
          const isVideo = media.tagName === 'VIDEO';
          savedMedia.push({ media, originalRate, isVideo });
          if (isVideo) {
            try {
              media.playbackRate = 0.25;
            } catch {
              /* ignore playbackRate errors */
            }
          } else {
            try {
              media.pause();
            } catch {
              /* ignore audio pause errors */
            }
          }
        }
      }
    } catch {
      /* ignore media query errors */
    }

    // Stage 1C: Pause YouTube and Vimeo iframes outside the wheel
    try {
      const iframes = document.querySelectorAll<HTMLIFrameElement>('iframe');
      for (const iframe of iframes) {
        if (isExcludedMediaElement(iframe)) continue;
        const provider = detectIframeProvider(iframe);
        if (!provider) continue;
        savedIframes.push({ iframe, provider });
        sendIframeMediaCommand(iframe, provider, 'pause');
      }
    } catch {
      /* ignore iframe query errors */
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
    for (const entry of savedMedia) {
      try {
        entry.media.pause();
      } catch {
        /* ignore */
      }
    }
  }, PAUSE_MEDIA_DELAY_MS);

  // Stage 2 (180ms+): Deep freeze — constrain layout/style & halt RAF loops while keeping frozen frame visible
  deepFreezeTimer = window.setTimeout(() => {
    deepFreezeTimer = null;
    if (!currentSnapshot.frozen) return;

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-nl-deep-freeze', 'true');
      for (const el of frozenRoots) {
        if (el.isConnected) {
          el.setAttribute('data-nl-deep-freeze', 'true');
        }
      }
      for (const stage of getStageElements()) {
        stage.setAttribute('data-nl-deep-freeze', 'true');
      }
    }

    updateSnapshot(true, 'deep');
    dispatchFreezeEvent(true, 'deep');
  }, DEEP_FREEZE_DELAY_MS);
}

export interface EndTimeFreezeOptions {
  /** Skip resuming previously playing media when navigating to a new page. */
  navigated?: boolean;
  playAudio?: boolean;
}

export function endTimeFreeze(options: EndTimeFreezeOptions = {}): void {
  const wasFrozen = currentSnapshot.frozen;
  clearPendingTimers();
  detachPlayCapture();

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.removeAttribute('data-nl-time-freeze');
    root.removeAttribute('data-island-open');
    root.removeAttribute('data-nl-deep-freeze');

    const rootsToRestore = new Set<HTMLElement>([
      ...frozenRoots,
      ...getFreezableRoots(),
      ...getStageElements(),
    ]);
    frozenRoots = [];
    for (const el of rootsToRestore) {
      el.removeAttribute('data-nl-deep-freeze');
      try {
        (el as HTMLElement & { inert: boolean }).inert = false;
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

  const mediaToRestore = savedMedia;
  savedMedia = [];
  trackedMedia = new WeakSet<HTMLMediaElement>();
  for (const { media, originalRate } of mediaToRestore) {
    try {
      media.playbackRate = originalRate;
      if (!options.navigated && media.isConnected && !media.ended) {
        const playPromise = media.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            /* ignore autoplay resume rejection */
          });
        }
      }
    } catch {
      /* ignore media restore errors */
    }
  }

  const iframesToRestore = savedIframes;
  savedIframes = [];
  if (!options.navigated) {
    for (const { iframe, provider } of iframesToRestore) {
      if (iframe.isConnected) {
        sendIframeMediaCommand(iframe, provider, 'play');
      }
    }
  }

  try {
    audioManager.releaseBg(AUDIO_SUPPRESSION_REASON);
  } catch {
    /* ignore audioManager errors */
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
