/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dual-Deck Seamless Equal-Power Crossfade Audio Player for Cloudflare R2
 * Opus WebM (primary) + AAC M4A (fallback) with strict true-peak headroom cap.
 * Zero hls.js dependency; zero invalid HTMLAudioElement properties.
 */

import { HALLUCINATION_AUDIO_SOURCES } from './actRegistry';

type DeckSlot = 'A' | 'B';

function createNativeAudioDeck(): HTMLAudioElement {
  const audio = document.createElement('audio');
  audio.preload = 'auto';
  audio.loop = false;
  audio.volume = 0;

  const opusSource = document.createElement('source');
  opusSource.src = HALLUCINATION_AUDIO_SOURCES.primaryWebm;
  opusSource.type = 'audio/webm; codecs=opus';

  const aacSource = document.createElement('source');
  aacSource.src = HALLUCINATION_AUDIO_SOURCES.fallbackM4a;
  aacSource.type = 'audio/mp4';

  audio.appendChild(opusSource);
  audio.appendChild(aacSource);
  return audio;
}

function teardownAudioDeck(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
  } catch {
    /* ignore */
  }
  while (audio.firstChild) {
    audio.removeChild(audio.firstChild);
  }
  try {
    audio.removeAttribute('src');
    audio.load();
  } catch {
    /* ignore */
  }
}

export class SeamlessDualDeckAudio {
  private deckA: HTMLAudioElement | null = null;
  private deckB: HTMLAudioElement | null = null;
  private activeSlot: DeckSlot = 'A';
  private crossfading = false;
  private crossfadeElapsed = 0;

  private masterEnvelope = 0;
  private fadeMode: 'in' | 'sustain' | 'out' | 'stopped' = 'stopped';
  private onFadeOutDone: (() => void) | null = null;

  private paused = false;
  private disposed = false;
  private prewarmed = false;
  private needsGestureUnlock = false;
  private virtualTimeSec = 0;

  private readonly durationSec: number;
  private readonly truePeakGainCap: number;
  private readonly loopCrossfadeSec: number;
  private readonly fadeInSec: number;
  private readonly fadeOutSec: number;

  constructor(overrides?: {
    durationSec?: number;
    truePeakGainCap?: number;
    loopCrossfadeSec?: number;
  }) {
    this.durationSec = overrides?.durationSec ?? HALLUCINATION_AUDIO_SOURCES.durationSec;
    this.truePeakGainCap = Math.min(
      0.78,
      overrides?.truePeakGainCap ?? HALLUCINATION_AUDIO_SOURCES.truePeakGainCap,
    );
    this.loopCrossfadeSec =
      overrides?.loopCrossfadeSec ?? HALLUCINATION_AUDIO_SOURCES.loopCrossfadeSec;
    this.fadeInSec = HALLUCINATION_AUDIO_SOURCES.fadeInSec;
    this.fadeOutSec = HALLUCINATION_AUDIO_SOURCES.fadeOutSec;
  }

  private ensureDecks(): void {
    if (!this.deckA) this.deckA = createNativeAudioDeck();
    if (!this.deckB) this.deckB = createNativeAudioDeck();
  }

  /**
   * Silently pre-buffers Deck A while paused (called at t = 50.0s) so
   * playback starts instantaneously at t = 60.0s with zero network stall.
   */
  prewarm(): void {
    if (this.disposed || this.prewarmed) return;
    this.prewarmed = true;
    this.ensureDecks();
    if (this.deckA) {
      this.deckA.volume = 0;
      try {
        this.deckA.load();
      } catch {
        /* ignore */
      }
    }
    if (this.deckB) {
      this.deckB.volume = 0;
    }
  }

  private getActiveDeck(): HTMLAudioElement | null {
    return this.activeSlot === 'A' ? this.deckA : this.deckB;
  }

  private getStandbyDeck(): HTMLAudioElement | null {
    return this.activeSlot === 'A' ? this.deckB : this.deckA;
  }

  private applySafeVolume(deck: HTMLAudioElement | null, gain01: number): void {
    if (!deck) return;
    const clamped = Math.max(0, Math.min(this.truePeakGainCap, gain01 * this.truePeakGainCap));
    if (Math.abs(deck.volume - clamped) > 0.001) {
      deck.volume = clamped;
    }
  }

  private playDeckSafely(deck: HTMLAudioElement): void {
    try {
      const p = deck.play();
      if (p && typeof p.catch === 'function') {
        p.then(() => {
          this.needsGestureUnlock = false;
        }).catch(() => {
          this.needsGestureUnlock = true;
        });
      }
    } catch {
      this.needsGestureUnlock = true;
    }
  }

  start(): void {
    if (this.disposed) return;
    this.ensureDecks();
    this.activeSlot = 'A';
    this.crossfading = false;
    this.crossfadeElapsed = 0;
    this.masterEnvelope = 0;
    this.fadeMode = 'in';
    this.onFadeOutDone = null;
    this.virtualTimeSec = 0;
    this.paused = false;

    const active = this.getActiveDeck();
    const standby = this.getStandbyDeck();
    if (standby) {
      try {
        standby.pause();
        standby.currentTime = 0;
      } catch {
        /* ignore */
      }
      this.applySafeVolume(standby, 0);
    }
    if (active) {
      try {
        active.currentTime = 0;
      } catch {
        /* ignore */
      }
      this.applySafeVolume(active, 0);
      this.playDeckSafely(active);
    }
  }

  isAudioBlocked(): boolean {
    return this.needsGestureUnlock;
  }

  unlockFromGesture(): void {
    if (this.disposed || this.paused || this.fadeMode === 'stopped') return;
    const active = this.getActiveDeck();
    if (active && active.paused) {
      this.playDeckSafely(active);
    }
    if (this.crossfading) {
      const standby = this.getStandbyDeck();
      if (standby && standby.paused) {
        this.playDeckSafely(standby);
      }
    }
  }

  beginFadeOut(onDone?: () => void): void {
    if (this.disposed) {
      onDone?.();
      return;
    }
    this.onFadeOutDone = onDone ?? null;
    if (this.fadeMode === 'stopped' || this.masterEnvelope <= 0.002) {
      this.fadeMode = 'stopped';
      this.masterEnvelope = 0;
      this.stopDecksImmediate();
      const cb = this.onFadeOutDone;
      this.onFadeOutDone = null;
      cb?.();
      return;
    }
    this.fadeMode = 'out';
  }

  setPaused(nextPaused: boolean): void {
    if (this.disposed || this.paused === nextPaused) return;
    this.paused = nextPaused;
    const active = this.getActiveDeck();
    const standby = this.getStandbyDeck();
    if (nextPaused) {
      try {
        active?.pause();
        standby?.pause();
      } catch {
        /* ignore */
      }
    } else if (this.fadeMode !== 'stopped') {
      if (active) this.playDeckSafely(active);
      if (this.crossfading && standby) this.playDeckSafely(standby);
    }
  }

  getMasterEnvelope(): number {
    return this.masterEnvelope;
  }

  getCurrentTimeSec(): number {
    const active = this.getActiveDeck();
    if (active && !active.paused && Number.isFinite(active.currentTime) && active.currentTime > 0) {
      return active.currentTime;
    }
    return this.virtualTimeSec % this.durationSec;
  }

  tick(dt: number): number {
    if (this.disposed || this.paused || this.fadeMode === 'stopped') {
      return this.getCurrentTimeSec();
    }

    // Advance master fade envelope
    if (this.fadeMode === 'in') {
      this.masterEnvelope = Math.min(1, this.masterEnvelope + dt / Math.max(0.1, this.fadeInSec));
      if (this.masterEnvelope >= 1) this.fadeMode = 'sustain';
    } else if (this.fadeMode === 'out') {
      this.masterEnvelope = Math.max(0, this.masterEnvelope - dt / Math.max(0.1, this.fadeOutSec));
      if (this.masterEnvelope <= 0.001) {
        this.masterEnvelope = 0;
        this.fadeMode = 'stopped';
        this.stopDecksImmediate();
        const cb = this.onFadeOutDone;
        this.onFadeOutDone = null;
        cb?.();
        return this.virtualTimeSec % this.durationSec;
      }
    }

    const active = this.getActiveDeck();
    const standby = this.getStandbyDeck();
    if (active && !active.paused && Number.isFinite(active.currentTime)) {
      this.virtualTimeSec = active.currentTime;
    } else {
      this.virtualTimeSec = (this.virtualTimeSec + dt) % this.durationSec;
    }

    const effectiveDur =
      active && Number.isFinite(active.duration) && active.duration > 10
        ? Math.min(active.duration, this.durationSec)
        : this.durationSec;

    // Trigger equal-power dual-deck loop crossfade loopCrossfadeSec before track end
    if (
      !this.crossfading &&
      this.fadeMode !== 'out' &&
      active &&
      !active.paused &&
      active.currentTime >= Math.max(0, effectiveDur - this.loopCrossfadeSec)
    ) {
      this.crossfading = true;
      this.crossfadeElapsed = 0;
      if (standby) {
        try {
          standby.currentTime = 0;
        } catch {
          /* ignore */
        }
        this.applySafeVolume(standby, 0);
        this.playDeckSafely(standby);
      }
    }

    const eqPowerEnv = Math.sin(this.masterEnvelope * Math.PI * 0.5);

    if (this.crossfading) {
      this.crossfadeElapsed += dt;
      const u = Math.max(0, Math.min(1, this.crossfadeElapsed / Math.max(0.1, this.loopCrossfadeSec)));
      const fadeOutGain = Math.cos(u * Math.PI * 0.5);
      const fadeInGain = Math.sin(u * Math.PI * 0.5);

      this.applySafeVolume(active, fadeOutGain * eqPowerEnv);
      this.applySafeVolume(standby, fadeInGain * eqPowerEnv);

      if (u >= 1) {
        if (active) {
          try {
            active.pause();
            active.currentTime = 0;
          } catch {
            /* ignore */
          }
          this.applySafeVolume(active, 0);
        }
        this.activeSlot = this.activeSlot === 'A' ? 'B' : 'A';
        this.crossfading = false;
        this.crossfadeElapsed = 0;
      }
    } else {
      this.applySafeVolume(active, eqPowerEnv);
      this.applySafeVolume(standby, 0);
    }

    return this.getCurrentTimeSec();
  }

  private stopDecksImmediate(): void {
    this.crossfading = false;
    this.crossfadeElapsed = 0;
    for (const d of [this.deckA, this.deckB]) {
      if (!d) continue;
      this.applySafeVolume(d, 0);
      try {
        d.pause();
        d.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fadeMode = 'stopped';
    this.masterEnvelope = 0;
    this.onFadeOutDone = null;
    teardownAudioDeck(this.deckA);
    teardownAudioDeck(this.deckB);
    this.deckA = null;
    this.deckB = null;
  }
}
