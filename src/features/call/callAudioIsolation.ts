/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Media-Aware Ducking Coordinator for NL Live Voice Calls.
 * - Tracks playing `<audio>` and `<video>` elements across the document (excluding
 *   Elohim's own SFX / call-owned elements marked `data-nl-call-sfx` or `data-nl-call-media`).
 * - Stores each element's original user volume in a `WeakMap` before ducking so
 *   every element restores to its exact pre-call volume on call end or Full Listen mode.
 * - Smooth ~200ms volume envelope:
 *     * `phase === 'speaking'` or user speech energy > 0.10 -> 0.08
 *     * `phase === 'listening'` / `'thinking'` (quiet)       -> 0.28
 *     * `fullListenMode === true` or call inactive           -> restore exact original volume
 */

import { audioManager } from '../../audio/audioManager';
import { isOrbAudioCurrentlyPlaying } from './callOrbAudioController';
import type { CallPhase } from './callTypes';

export const ISOLATION_SPEAKING_DUCK_VOLUME = 0.08;
export const ISOLATION_LISTENING_DUCK_VOLUME = 0.28;
export const ISOLATION_USER_SPEECH_THRESHOLD = 0.10;

const originalVolumes = new WeakMap<HTMLMediaElement, number>();
const trackedElements = new Set<HTMLMediaElement>();

const CANDIDATE_CACHE_TTL_MS = 1000;

let coordinatorIntervalId: ReturnType<typeof setInterval> | null = null;
let lastFrameMs = 0;
let isCoordinatorRunning = false;
let cachedCandidateElements: HTMLMediaElement[] = [];
let lastCandidateRefreshMs = 0;
let candidateListenersAttached = false;

const invalidateCandidateCache = (): void => {
  lastCandidateRefreshMs = 0;
};

export interface AudioIsolationStateInput {
  isCallActive: boolean;
  phase: CallPhase;
  fullListenMode: boolean;
  inputLevel: number;
  smartAudioIsolation: boolean;
}

function isExcludedMediaElement(el: HTMLMediaElement): boolean {
  if (el.getAttribute('data-nl-call-sfx') === 'true') return true;
  if (el.getAttribute('data-nl-call-media') === 'true') return true;
  if (el.getAttribute('data-nl-call-preview') === 'true') return true;
  // Ignore muted preview elements (e.g., local camera preview)
  if (el.muted && el.srcObject) return true;
  return false;
}

function isMediaElementActivelyPlaying(el: HTMLMediaElement): boolean {
  if (el.paused || el.ended) return false;
  if (el.muted) return false;
  return true;
}

function collectCandidateMediaElements(): HTMLMediaElement[] {
  const seen = new Set<HTMLMediaElement>();
  const list: HTMLMediaElement[] = [];
  const pushIfValid = (el: HTMLMediaElement) => {
    if (seen.has(el) || isExcludedMediaElement(el)) return;
    seen.add(el);
    list.push(el);
  };
  if (typeof document !== 'undefined') {
    const nodes = document.querySelectorAll<HTMLMediaElement>('audio, video');
    for (let i = 0; i < nodes.length; i += 1) {
      pushIfValid(nodes[i]);
    }
  }
  for (const el of audioManager.getRegisteredElements()) {
    pushIfValid(el);
  }
  return list;
}

function getCachedCandidateMediaElements(nowMs: number): HTMLMediaElement[] {
  if (lastCandidateRefreshMs === 0 || nowMs - lastCandidateRefreshMs >= CANDIDATE_CACHE_TTL_MS) {
    cachedCandidateElements = collectCandidateMediaElements();
    lastCandidateRefreshMs = nowMs;
  }
  return cachedCandidateElements;
}

/**
 * Returns true if any site `<audio>` / `<video>` element OR the Call Orb's own audio track
 * is actively playing audio right now.
 */
export function isAnySiteMediaPlaying(): boolean {
  if (isOrbAudioCurrentlyPlaying()) return true;
  if (typeof document === 'undefined') return false;
  const nodes = document.querySelectorAll<HTMLMediaElement>('audio, video');
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (isExcludedMediaElement(el)) continue;
    if (isMediaElementActivelyPlaying(el)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes the target ducked volume for external site media during an active call.
 */
export function computeIsolationTargetVolume(
  state: AudioIsolationStateInput,
  originalVolume: number,
): number {
  if (!state.isCallActive || state.fullListenMode || !state.smartAudioIsolation) {
    return originalVolume;
  }
  if (
    state.phase === 'speaking' ||
    state.inputLevel > ISOLATION_USER_SPEECH_THRESHOLD
  ) {
    return Math.min(originalVolume, ISOLATION_SPEAKING_DUCK_VOLUME);
  }
  if (state.phase === 'listening' || state.phase === 'thinking' || state.phase === 'connecting') {
    return Math.min(originalVolume, ISOLATION_LISTENING_DUCK_VOLUME);
  }
  return originalVolume;
}

/**
 * Restores every tracked `<audio>` / `<video>` element to its exact pre-call original volume
 * and clears tracking metadata.
 */
export function restoreAllDuckedSiteMedia(): void {
  for (const el of Array.from(trackedElements)) {
    const orig = originalVolumes.get(el);
    if (typeof orig === 'number' && Number.isFinite(orig)) {
      try {
        el.volume = Math.max(0, Math.min(1, orig));
      } catch {
        /* ignore detached or read-only volume errors */
      }
    }
    originalVolumes.delete(el);
    trackedElements.delete(el);
  }
}

/**
 * Performs a single ducking step across all playing document `<audio>` / `<video>` elements.
 * When `immediate` is true (e.g., unit tests or state transitions), snaps directly to target;
 * otherwise applies a smooth ~200ms exponential ramp (`exp(-15 * dt)` -> 95% settled in 200ms).
 */
export function applySiteMediaDuckingStep(
  state: AudioIsolationStateInput,
  dtSeconds = 0.016,
  immediate = false,
  cachedElements?: HTMLMediaElement[],
): void {
  if (!state.isCallActive || state.fullListenMode || !state.smartAudioIsolation) {
    if (trackedElements.size > 0) {
      restoreAllDuckedSiteMedia();
    }
    return;
  }

  const elements = cachedElements ?? collectCandidateMediaElements();
  const activeSet = new Set<HTMLMediaElement>();

  for (const el of elements) {
    const playing = isMediaElementActivelyPlaying(el);
    if (playing) {
      activeSet.add(el);
      if (!originalVolumes.has(el)) {
        const currentVol = Number.isFinite(el.volume) ? Math.max(0, Math.min(1, el.volume)) : 1;
        originalVolumes.set(el, currentVol);
        trackedElements.add(el);
      }
      const orig = originalVolumes.get(el) ?? 1;
      const targetVol = computeIsolationTargetVolume(state, orig);
      const nextVol = immediate
        ? targetVol
        : el.volume + (targetVol - el.volume) * (1 - Math.exp(-15 * Math.max(0.001, Math.min(0.1, dtSeconds))));
      try {
        el.volume = Math.max(0, Math.min(1, nextVol));
      } catch {
        /* ignore */
      }
    }
  }

  // Restore any tracked element that is no longer actively playing (paused, ended, or detached)
  for (const el of Array.from(trackedElements)) {
    if (!activeSet.has(el)) {
      const orig = originalVolumes.get(el);
      if (typeof orig === 'number' && Number.isFinite(orig)) {
        try {
          el.volume = Math.max(0, Math.min(1, orig));
        } catch {
          /* ignore */
        }
      }
      originalVolumes.delete(el);
      trackedElements.delete(el);
    }
  }
}

/**
 * Starts the continuous media-aware ducking coordinator loop.
 * Returns a cleanup callback that stops the loop and restores all media volumes.
 */
export function startCallAudioIsolationCoordinator(
  getState: () => AudioIsolationStateInput,
): () => void {
  if (isCoordinatorRunning) {
    stopCallAudioIsolationCoordinator();
  }
  isCoordinatorRunning = true;
  lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  lastCandidateRefreshMs = 0;

  if (typeof document !== 'undefined' && !candidateListenersAttached) {
    document.addEventListener('play', invalidateCandidateCache, true);
    document.addEventListener('pause', invalidateCandidateCache, true);
    document.addEventListener('ended', invalidateCandidateCache, true);
    candidateListenersAttached = true;
  }

  coordinatorIntervalId = setInterval(() => {
    if (!isCoordinatorRunning) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const state = getState();
    if (!state.isCallActive || state.fullListenMode || !state.smartAudioIsolation) {
      if (trackedElements.size > 0) {
        restoreAllDuckedSiteMedia();
      }
      return;
    }

    applySiteMediaDuckingStep(state, dt, false, getCachedCandidateMediaElements(nowMs));
  }, 100);

  return () => {
    stopCallAudioIsolationCoordinator();
  };
}

export function stopCallAudioIsolationCoordinator(): void {
  isCoordinatorRunning = false;
  if (coordinatorIntervalId !== null) {
    clearInterval(coordinatorIntervalId);
    coordinatorIntervalId = null;
  }
  if (typeof document !== 'undefined' && candidateListenersAttached) {
    document.removeEventListener('play', invalidateCandidateCache, true);
    document.removeEventListener('pause', invalidateCandidateCache, true);
    document.removeEventListener('ended', invalidateCandidateCache, true);
    candidateListenersAttached = false;
  }
  cachedCandidateElements = [];
  lastCandidateRefreshMs = 0;
  restoreAllDuckedSiteMedia();
}
