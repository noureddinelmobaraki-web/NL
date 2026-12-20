/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Isolated WebAudio formant RPG voice synthesizer for Elohim Concierge.
 * Uses a dedicated AudioContext + masterGain (0.55) + DynamicsCompressorNode,
 * guarded by `audioManager` mute/call-suppression state and page visibility.
 */

import { audioManager } from '../../audio/audioManager';

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: { type: string };
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const EPS = 0.0001;
const MASTER_LEVEL = 0.55;
const ATTACK_SEC = 0.009;
const RELEASE_TAU_SEC = 0.014;
const SUSTAIN_SEC = 0.044;
const GLIDE_SEC = 0.02;
const ONSET_GLIDE_RATIO = Math.pow(2, -0.7 / 12);
const MIN_BLIP_GAP_MS = 46;

const MIDI_SCALE: readonly number[] = [62, 64, 67, 69];

const VOWEL_FORMANTS: readonly (readonly [number, number])[] = [
  [800 * 0.9, 1200 * 0.9],
  [600 * 0.9, 1700 * 0.9],
  [350 * 0.9, 800 * 0.9],
  [400 * 0.9, 2200 * 0.9],
  [300 * 0.9, 2600 * 0.9],
];

const SILENT_CHAR_RE = /^[\s.,!?;:،؛؟…\-–—()[\]{}"'«»/\\|]+$/;

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function hashCharCode(code: number): number {
  return ((code * 2654435761) >>> 0);
}

export class ElohimVoiceSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeOscillators = new Set<OscillatorNode>();
  private localMuted = false;
  private disposed = false;
  private lastBlipMs = 0;
  private readonly unsubMuted: () => void;
  private readonly onVisibilityChange: () => void;

  constructor(initialMuted = false) {
    this.localMuted = initialMuted;
    this.unsubMuted = audioManager.subscribeMuted(() => {
      if (audioManager.isMuted()) {
        this.stopImmediately();
      }
    });
    this.onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.stopImmediately();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  public setMuted(muted: boolean): void {
    this.localMuted = muted;
    if (muted) {
      this.stopImmediately();
    } else if (this.ctx && this.masterGain && !this.isBlocked()) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(MASTER_LEVEL, now, 0.012);
    }
  }

  public isMuted(): boolean {
    return this.localMuted || audioManager.isMuted();
  }

  private isBlocked(): boolean {
    if (this.disposed || this.localMuted) return true;
    if (audioManager.isMuted()) return true;
    if (
      audioManager.hasActiveSuppressor('call_session_active') ||
      audioManager.hasActiveSuppressor('call_page_open')
    ) {
      return true;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return true;
    }
    return false;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;

    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // Ignore browsers where audioSession is read-only
      }
    }

    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!AudioCtor) return null;

      try {
        const ctx = new AudioCtor();
        const master = ctx.createGain();
        master.gain.setValueAtTime(MASTER_LEVEL, ctx.currentTime);

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14, ctx.currentTime);
        comp.knee.setValueAtTime(12, ctx.currentTime);
        comp.ratio.setValueAtTime(8, ctx.currentTime);
        comp.attack.setValueAtTime(0.003, ctx.currentTime);
        comp.release.setValueAtTime(0.12, ctx.currentTime);

        master.connect(comp);
        comp.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
      } catch {
        return null;
      }
    }

    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  public unlock(): void {
    if (this.isBlocked()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(MASTER_LEVEL, now);
  }

  public blip(char: string): void {
    if (!char || SILENT_CHAR_RE.test(char) || this.isBlocked()) return;

    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastBlipMs < MIN_BLIP_GAP_MS) return;
    this.lastBlipMs = perfNow;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const h = hashCharCode(char.charCodeAt(0));
    const midi = MIDI_SCALE[h % MIDI_SCALE.length];
    const [f1, f2] = VOWEL_FORMANTS[(h >>> 4) % VOWEL_FORMANTS.length];
    const targetHz = midiToHz(midi);
    const startHz = targetHz * ONSET_GLIDE_RATIO;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(targetHz, now + GLIDE_SEC);

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(f1, now);
    bp1.Q.setValueAtTime(4.6, now);

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(f2, now);
    bp2.Q.setValueAtTime(5.0, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2950, now);
    lp.Q.setValueAtTime(0.707, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(EPS, now);
    env.gain.exponentialRampToValueAtTime(0.24, now + ATTACK_SEC);
    const releaseStart = now + ATTACK_SEC + SUSTAIN_SEC;
    env.gain.setTargetAtTime(EPS, releaseStart, RELEASE_TAU_SEC);

    osc.connect(bp1);
    osc.connect(bp2);
    bp1.connect(lp);
    bp2.connect(lp);
    lp.connect(env);
    env.connect(this.masterGain);

    this.activeOscillators.add(osc);
    osc.onended = () => {
      this.activeOscillators.delete(osc);
      try {
        osc.disconnect();
        bp1.disconnect();
        bp2.disconnect();
        lp.disconnect();
        env.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };

    osc.start(now);
    osc.stop(releaseStart + RELEASE_TAU_SEC * 5);
  }

  public stopImmediately(): void {
    const ctx = this.ctx;
    if (ctx && this.masterGain) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(EPS, now);
    }

    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
      } catch {
        // Oscillator already stopped
      }
    }
    this.activeOscillators.clear();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopImmediately();
    this.unsubMuted();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      void toClose.close().catch(() => {});
    }
  }
}
