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
export const CALL_SFX_FADE_OUT_SEC = 0.4;
export const CALL_SFX_LIGHT_COOLDOWN_MS = 8_000;
export const CALL_SFX_STANDARD_COOLDOWN_MS = 22_000;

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
  skippedReason?: CallSfxSkipReason;
}

export interface PlayCallSfxOptions {
  now?: number;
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
 * so the LiquidGlassOrb ripples organically in response.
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
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
      activeHtmlAudio.removeAttribute('src');
    } catch {
      /* ignore */
    }
    activeHtmlAudio = null;
  }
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
 * and active orb audio/video clash prevention.
 */
export function evaluateCallSfxGuard(
  rawId: unknown,
  now = Date.now(),
): { allowed: true; entry: CallSfxEntry } | { allowed: false; reason: CallSfxSkipReason } {
  if (!isCallSfxId(rawId)) {
    return { allowed: false, reason: 'unknown_id' };
  }

  const activeMedia = useCallSessionStore.getState().activeMedia;
  if (activeMedia?.kind === 'audio' || activeMedia?.kind === 'video') {
    return { allowed: false, reason: 'active_media_playing' };
  }

  const entry = CALL_SFX_BY_ID[rawId];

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

  return { allowed: true, entry };
}

async function fetchAndDecodeBuffer(
  ctx: AudioContext,
  entry: CallSfxEntry,
): Promise<AudioBuffer> {
  const cached = decodedBufferCache.get(entry.id);
  if (cached) return cached;

  const url = resolveCallSfxAssetUrl(entry.file);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`SFX fetch failed (${res.status}) for ${entry.id}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  decodedBufferCache.set(entry.id, decoded);
  return decoded;
}

function playViaHtmlAudioFallback(entry: CallSfxEntry): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(false);
      return;
    }

    stopActiveSfx();
    const audio = new Audio(resolveCallSfxAssetUrl(entry.file));
    audio.setAttribute('data-nl-call-media', 'true');
    audio.preload = 'auto';
    audio.volume = CALL_SFX_GAIN;
    activeHtmlAudio = audio;

    const maxPlayMs = Math.max(250, Math.round(entry.maxPlaySec * 1000));
    const fadeMs = Math.min(Math.round(CALL_SFX_FADE_OUT_SEC * 1000), Math.floor(maxPlayMs * 0.5));
    const fadeStartMs = Math.max(0, maxPlayMs - fadeMs);

    const scheduleFadeOut = () => {
      if (typeof window === 'undefined') return;
      activeStopTimerId = window.setTimeout(() => {
        const startFade = performance.now();
        activeFadeIntervalId = window.setInterval(() => {
          const elapsed = performance.now() - startFade;
          const t = Math.min(1, elapsed / Math.max(1, fadeMs));
          if (activeHtmlAudio === audio) {
            audio.volume = Math.max(0, CALL_SFX_GAIN * (1 - t));
          }
          if (t >= 1) {
            if (activeHtmlAudio === audio) {
              stopActiveSfx();
            } else {
              clearActiveTimers();
            }
          }
        }, 25);
      }, fadeStartMs);
    };

    audio.onended = () => {
      if (activeHtmlAudio === audio) {
        stopActiveSfx();
      }
    };

    audio
      .play()
      .then(() => {
        emitSfxPulse(entry);
        scheduleFadeOut();
        resolve(true);
      })
      .catch(() => {
        if (activeHtmlAudio === audio) {
          stopActiveSfx();
        }
        resolve(false);
      });
  });
}

async function playViaWebAudio(entry: CallSfxEntry): Promise<boolean> {
  const ctx = ensureSfxAudioContext();
  if (!ctx) return false;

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

  source.onended = () => {
    if (activeSourceNode === source) {
      activeSourceNode = null;
      activeGainNode = null;
    }
    try {
      source.disconnect();
      gain.disconnect();
    } catch {
      /* ignore */
    }
  };

  source.start(now);
  source.stop(endTime + 0.02);
  emitSfxPulse(entry);
  return true;
}

/**
 * Plays one of the 22 contextual sound effects if all cooldown, anti-repeat,
 * and media-clash guards pass.
 */
export async function playCallSfx(
  rawId: unknown,
  options?: PlayCallSfxOptions,
): Promise<PlayCallSfxResult> {
  const now = options?.now ?? Date.now();
  const check = evaluateCallSfxGuard(rawId, now);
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
    return { ok: true, id: entry.id };
  }

  try {
    const playedWebAudio = await playViaWebAudio(entry);
    if (playedWebAudio) {
      return { ok: true, id: entry.id };
    }
  } catch {
    // Browser rejected decodeAudioData for .opus or fetch failed — fall through to <audio>
  }

  const playedFallback = await playViaHtmlAudioFallback(entry);
  if (playedFallback) {
    return { ok: true, id: entry.id };
  }

  return {
    ok: false,
    id: entry.id,
    skippedReason: 'playback_failed',
  };
}
