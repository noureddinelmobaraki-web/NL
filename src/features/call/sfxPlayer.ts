/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-lag Contextual Sound Effect Player for NL Live Call (`/NL/call`).
 * - Web Audio `AudioContext` + `decodeAudioData` with per-ID `AudioBuffer` cache
 * - Automatic HTML `<audio>` fallback when a browser rejects `.opus` Web Audio decoding
 * - Calibrated gain (`0.52`) + smooth 400ms linear fade-out at `maxPlaySec`
 * - Anti-spam guards: no consecutive repeats, 8s/22s cooldowns (`opening_greeting` exempt on turn 1),
 *   and automatic skip while orb audio/video media is playing
 * - Orb visual pulse signal for subtle crystal ripple feedback
 */

import { useCallSessionStore } from './callSessionStore';
import {
  CALL_SFX_BY_ID,
  isCallSfxId,
  resolveCallSfxAssetUrl,
  type CallSfxEntry,
  type CallSfxId,
} from './sfxCatalog';

export const CALL_SFX_GAIN = 0.52;
export const CALL_SFX_FADE_OUT_SEC = 0.35;
export const CALL_SFX_SAFETY_BUFFER_MS = 1_500;
export const CALL_SFX_FETCH_TIMEOUT_MS = 4_000;
export const CALL_SFX_LIGHT_COOLDOWN_MS = 4_000;
export const CALL_SFX_STANDARD_COOLDOWN_MS = 12_000;

export type CallSfxSkipReason =
  | 'unknown_id'
  | 'active_media_playing'
  | 'duplicate_consecutive'
  | 'cooldown_active'
  | 'audio_unavailable'
  | 'playback_failed';

export interface PlayCallSfxResult {
  ok: boolean;
  id?: CallSfxId;
  durationSec?: number;
  alreadyExpressed?: string;
  skippedReason?: CallSfxSkipReason;
}

export interface PlayCallSfxOptions {
  now?: number;
  /** Set true when the caller explicitly asked to hear/replay an SFX; bypasses cooldown & consecutive-repeat guards. */
  explicitRequest?: boolean;
  /** Internal test hook to skip actual audio decoding/playback when verifying guard logic. */
  dryRun?: boolean;
}

type SfxPulseListener = (id: CallSfxId) => void;

const decodedBufferCache = new Map<CallSfxId, AudioBuffer>();
const pulseListeners = new Set<SfxPulseListener>();

let sfxAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeGainNode: GainNode | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeStopTimerId: number | null = null;
let activeFadeIntervalId: number | null = null;
let activeSafetyTimerId: number | null = null;
let activePlaybackResolve: (() => void) | null = null;

// Guard state
let lastPlayedId: CallSfxId | null = null;
let lastPlayedAtMs = 0;
let hasPlayedAnyInSession = false;

// Visual pulse envelope for LiquidGlassOrb
let lastPulseAtMs = 0;
let lastPulseDurationMs = 700;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function ensureSfxAudioContext(): AudioContext | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;
  if (!sfxAudioCtx || sfxAudioCtx.state === 'closed') {
    try {
      sfxAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sfxAudioCtx;
}

function clearActiveTimers(): void {
  if (typeof window === 'undefined') return;
  if (activeStopTimerId !== null) {
    window.clearTimeout(activeStopTimerId);
    activeStopTimerId = null;
  }
  if (activeFadeIntervalId !== null) {
    window.clearInterval(activeFadeIntervalId);
    activeFadeIntervalId = null;
  }
  if (activeSafetyTimerId !== null) {
    window.clearTimeout(activeSafetyTimerId);
    activeSafetyTimerId = null;
  }
}

function settleActivePlayback(): void {
  const resolver = activePlaybackResolve;
  activePlaybackResolve = null;
  if (resolver) {
    try {
      resolver();
    } catch {
      /* ignore */
    }
  }
}

function emitSfxPulse(entry: CallSfxEntry): void {
  lastPulseAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  lastPulseDurationMs = Math.min(1100, Math.max(450, Math.round(entry.maxPlaySec * 320)));
  for (const listener of pulseListeners) {
    try {
      listener(entry.id);
    } catch {
      /* ignore listener error */
    }
  }
}

export function subscribeSfxPulse(listener: SfxPulseListener): () => void {
  pulseListeners.add(listener);
  return () => {
    pulseListeners.delete(listener);
  };
}

/**
 * Returns a smoothly decaying [0..1] visual energy impulse whenever an SFX fires
 * so the call orb ripples organically in response.
 */
export function getSfxPulseLevel(): number {
  if (lastPulseAtMs <= 0) return 0;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = now - lastPulseAtMs;
  if (elapsed < 0 || elapsed >= lastPulseDurationMs) return 0;
  const progress = elapsed / lastPulseDurationMs;
  // Crisp attack + smooth exponential decay
  const attack = Math.min(1, elapsed / 75);
  const decay = Math.pow(1 - progress, 1.85);
  return Math.max(0, Math.min(1, attack * decay * 0.72));
}

export function stopActiveSfx(): void {
  clearActiveTimers();
  if (activeSourceNode) {
    try {
      activeSourceNode.onended = null;
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {
      /* ignore already stopped */
    }
    activeSourceNode = null;
  }
  if (activeGainNode) {
    try {
      activeGainNode.disconnect();
    } catch {
      /* ignore */
    }
    activeGainNode = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
      activeHtmlAudio.removeAttribute('src');
    } catch {
      /* ignore */
    }
    activeHtmlAudio = null;
  }
  settleActivePlayback();
}

/**
 * Resets per-call anti-repeat and cooldown guards (called when a call session starts or ends).
 */
export function resetCallSfxSession(): void {
  stopActiveSfx();
  lastPlayedId = null;
  lastPlayedAtMs = 0;
  hasPlayedAnyInSession = false;
  lastPulseAtMs = 0;
}

/**
 * Pure guard evaluation for anti-spam, duplicate suppression, cooldown windows,
 * and active audio/video media clash prevention.
 */
export function evaluateCallSfxGuard(
  rawId: unknown,
  now = Date.now(),
  explicitRequest = false,
): { allowed: true; entry: CallSfxEntry } | { allowed: false; reason: CallSfxSkipReason } {
  if (!isCallSfxId(rawId)) {
    return { allowed: false, reason: 'unknown_id' };
  }

  const activeMedia = useCallSessionStore.getState().activeMedia;
  if (activeMedia?.kind === 'audio' || activeMedia?.kind === 'video') {
    return { allowed: false, reason: 'active_media_playing' };
  }

  const entry = CALL_SFX_BY_ID[rawId];

  if (!explicitRequest) {
    if (lastPlayedId === entry.id) {
      return { allowed: false, reason: 'duplicate_consecutive' };
    }

    // Opening greeting is exempt from cooldown on turn 1 (first SFX of the call)
    const isTurnOneGreeting = entry.cooldownCategory === 'greeting' && !hasPlayedAnyInSession;
    if (!isTurnOneGreeting && hasPlayedAnyInSession) {
      const requiredCooldown =
        entry.cooldownCategory === 'light'
          ? CALL_SFX_LIGHT_COOLDOWN_MS
          : CALL_SFX_STANDARD_COOLDOWN_MS;
      if (now - lastPlayedAtMs < requiredCooldown) {
        return { allowed: false, reason: 'cooldown_active' };
      }
    }
  }

  return { allowed: true, entry };
}

async function fetchAndDecodeBuffer(
  ctx: AudioContext,
  entry: CallSfxEntry,
): Promise<AudioBuffer> {
  const cached = decodedBufferCache.get(entry.id);
  if (cached) return cached;

  const url = resolveCallSfxAssetUrl(entry.file);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), CALL_SFX_FETCH_TIMEOUT_MS)
      : null;

  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) {
      throw new Error(`SFX fetch failed (${res.status}) for ${entry.id}`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    decodedBufferCache.set(entry.id, decoded);
    return decoded;
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

function playViaHtmlAudioFallback(
  entry: CallSfxEntry,
): Promise<{ ok: boolean; durationSec: number }> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve({ ok: false, durationSec: 0 });
      return;
    }

    stopActiveSfx();
    const audio = new Audio(resolveCallSfxAssetUrl(entry.file));
    audio.setAttribute('data-nl-call-media', 'true');
    audio.preload = 'auto';
    audio.volume = CALL_SFX_GAIN;
    activeHtmlAudio = audio;

    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let settled = false;
    let playbackStarted = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (activePlaybackResolve === finishFromStop) {
        activePlaybackResolve = null;
      }
      clearActiveTimers();
      if (activeHtmlAudio === audio) {
        try {
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.currentTime = 0;
          audio.removeAttribute('src');
        } catch {
          /* ignore */
        }
        activeHtmlAudio = null;
      }
      const elapsedSec = Math.max(
        0,
        Math.round((((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt) / 1000) * 100) /
          100,
      );
      resolve({ ok, durationSec: ok ? Math.min(entry.maxPlaySec, elapsedSec || entry.maxPlaySec) : 0 });
    };

    const finishFromStop = () => {
      finish(playbackStarted);
    };

    activePlaybackResolve = finishFromStop;

    const maxPlayMs = Math.max(250, Math.round(entry.maxPlaySec * 1000));
    const fadeMs = Math.min(Math.round(CALL_SFX_FADE_OUT_SEC * 1000), Math.floor(maxPlayMs * 0.5));
    const fadeStartMs = Math.max(0, maxPlayMs - fadeMs);
    const safetyTimeoutMs = Math.round(entry.maxPlaySec * 1000) + CALL_SFX_SAFETY_BUFFER_MS;

    const scheduleFadeOut = () => {
      if (typeof window === 'undefined') return;
      if (activeSafetyTimerId !== null) {
        window.clearTimeout(activeSafetyTimerId);
        activeSafetyTimerId = null;
      }
      activeStopTimerId = window.setTimeout(() => {
        const startFade = performance.now();
        activeFadeIntervalId = window.setInterval(() => {
          const elapsed = performance.now() - startFade;
          const t = Math.min(1, elapsed / Math.max(1, fadeMs));
          if (activeHtmlAudio === audio) {
            audio.volume = Math.max(0, CALL_SFX_GAIN * (1 - t));
          }
          if (t >= 1) {
            finish(true);
          }
        }, 25);
      }, fadeStartMs);

      activeSafetyTimerId = window.setTimeout(() => {
        finish(true);
      }, safetyTimeoutMs);
    };

    audio.onended = () => {
      finish(true);
    };

    audio.onerror = () => {
      finish(playbackStarted);
    };

    // Guard against mobile autoplay/buffering stalls where audio.play() never settles
    if (typeof window !== 'undefined') {
      activeSafetyTimerId = window.setTimeout(() => {
        finish(playbackStarted);
      }, safetyTimeoutMs);
    }

    audio
      .play()
      .then(() => {
        if (settled) return;
        playbackStarted = true;
        emitSfxPulse(entry);
        scheduleFadeOut();
      })
      .catch(() => {
        finish(false);
      });
  });
}

async function playViaWebAudio(
  entry: CallSfxEntry,
): Promise<{ ok: boolean; durationSec: number }> {
  const ctx = ensureSfxAudioContext();
  if (!ctx) return { ok: false, durationSec: 0 };

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      /* continue and let decode/start decide */
    }
  }

  const buffer = await fetchAndDecodeBuffer(ctx, entry);
  stopActiveSfx();

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gain = ctx.createGain();
  const playDuration = Math.min(buffer.duration || entry.durationSec, entry.maxPlaySec);
  const fadeDuration = Math.min(CALL_SFX_FADE_OUT_SEC, Math.max(0.05, playDuration * 0.4));
  const now = ctx.currentTime;
  const fadeStart = now + Math.max(0, playDuration - fadeDuration);
  const endTime = now + playDuration;

  gain.gain.setValueAtTime(CALL_SFX_GAIN, now);
  if (fadeStart > now) {
    gain.gain.setValueAtTime(CALL_SFX_GAIN, fadeStart);
  }
  gain.gain.linearRampToValueAtTime(0.0001, endTime);

  source.connect(gain);
  gain.connect(ctx.destination);

  activeSourceNode = source;
  activeGainNode = gain;

  return new Promise<{ ok: boolean; durationSec: number }>((resolve) => {
    let settled = false;
    const roundedDur = Math.round(playDuration * 100) / 100;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (activePlaybackResolve === finish) {
        activePlaybackResolve = null;
      }
      clearActiveTimers();
      if (activeSourceNode === source) {
        activeSourceNode = null;
        activeGainNode = null;
      }
      try {
        source.onended = null;
        source.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
      resolve({ ok: true, durationSec: roundedDur });
    };

    activePlaybackResolve = finish;

    source.onended = () => {
      finish();
    };

    if (typeof window !== 'undefined') {
      const safetyTimeoutMs = Math.round(entry.maxPlaySec * 1000) + CALL_SFX_SAFETY_BUFFER_MS;
      activeSafetyTimerId = window.setTimeout(() => {
        try {
          source.stop();
        } catch {
          /* ignore */
        }
        finish();
      }, safetyTimeoutMs);
    }

    try {
      source.start(now);
      source.stop(endTime + 0.02);
      emitSfxPulse(entry);
    } catch {
      if (activePlaybackResolve === finish) {
        activePlaybackResolve = null;
      }
      clearActiveTimers();
      activeSourceNode = null;
      activeGainNode = null;
      settled = true;
      resolve({ ok: false, durationSec: 0 });
    }
  });
}

/**
 * Plays one of the 22 contextual sound effects synchronously (resolving ONLY when
 * playback finishes or is interrupted) if all cooldown, anti-repeat, and media-clash guards pass.
 */
export async function playCallSfx(
  rawId: unknown,
  options?: PlayCallSfxOptions,
): Promise<PlayCallSfxResult> {
  const now = options?.now ?? Date.now();
  const check = evaluateCallSfxGuard(rawId, now, options?.explicitRequest === true);
  if (!check.allowed) {
    return {
      ok: false,
      id: isCallSfxId(rawId) ? rawId : undefined,
      skippedReason: check.reason,
    };
  }

  const { entry } = check;
  // Stamp guard state immediately so rapid concurrent tool calls cannot bypass cooldown
  lastPlayedId = entry.id;
  lastPlayedAtMs = now;
  hasPlayedAnyInSession = true;

  if (options?.dryRun) {
    emitSfxPulse(entry);
    return {
      ok: true,
      id: entry.id,
      durationSec: entry.maxPlaySec,
      alreadyExpressed: entry.alreadyExpressed,
    };
  }

  try {
    const webResult = await playViaWebAudio(entry);
    if (webResult.ok) {
      return {
        ok: true,
        id: entry.id,
        durationSec: webResult.durationSec,
        alreadyExpressed: entry.alreadyExpressed,
      };
    }
  } catch {
    // Browser rejected decodeAudioData for .opus or fetch failed — fall through to <audio>
  }

  const fallbackResult = await playViaHtmlAudioFallback(entry);
  if (fallbackResult.ok) {
    return {
      ok: true,
      id: entry.id,
      durationSec: fallbackResult.durationSec,
      alreadyExpressed: entry.alreadyExpressed,
    };
  }

  return {
    ok: false,
    id: entry.id,
    skippedReason: 'playback_failed',
  };
}
