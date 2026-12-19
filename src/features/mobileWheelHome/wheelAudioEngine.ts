/**
 * Zero-asset Web Audio API pentatonic synthesizer for the Mobile Wheel Home.
 * Lazily instantiates AudioContext on first user gesture and safely swallows
 * all audio restrictions across iOS Safari and Android WebView.
 */

import { audioManager } from '../../audio/audioManager';

const SLICE_NOTES = [293.66, 329.63, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25] as const;

let sharedAudioCtx: AudioContext | null = null;

function getSfxGainScale(): number {
  return audioManager.hasActiveSuppressor('call_session_active') ? 0.2 : 1;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const AudioCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {
        /* ignore autoplay policy rejection */
      });
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playWheelNote(sliceIdx: number, enabled: boolean): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();

    // Layer 1: crisp triangle click transient (190Hz -> 55Hz over 25ms)
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(190, now);
    clickOsc.frequency.exponentialRampToValueAtTime(55, now + 0.025);
    clickGain.gain.setValueAtTime(0.085 * scale, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.025);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.028);

    // Layer 2: warm sine pentatonic musical note (smooth 115ms decay)
    const noteCount = SLICE_NOTES.length;
    const noteFreq = SLICE_NOTES[((sliceIdx % noteCount) + noteCount) % noteCount];
    const toneOsc = ctx.createOscillator();
    const toneGain = ctx.createGain();
    toneOsc.type = 'sine';
    toneOsc.frequency.setValueAtTime(noteFreq, now);
    toneGain.gain.setValueAtTime(0.055 * scale, now);
    toneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.115);
    toneOsc.connect(toneGain);
    toneGain.connect(ctx.destination);
    toneOsc.start(now);
    toneOsc.stop(now + 0.12);
  } catch {
    /* ignore audio errors */
  }
}

export function playExpandSound(opening: boolean, enabled: boolean): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 320 : 460, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 520 : 280, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045 * scale, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.115);
  } catch {
    /* ignore audio errors */
  }
}

export function playLaunchChord(enabled: boolean): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const triad = [440, 554.37, 659.25] as const;

    triad.forEach((freq, index) => {
      const start = now + index * 0.025;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.036 * scale, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  } catch {
    /* ignore audio errors */
  }
}

/**
 * Subtle GTA / Red Dead style low-pass slow-mo whoosh for Time-Freeze engage/release.
 */
export function playTimeFreezeWhoosh(freezing: boolean, enabled: boolean): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const duration = freezing ? 0.21 : 0.16;

    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    subOsc.type = 'sine';
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.4, now);

    if (freezing) {
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + duration);
      subOsc.frequency.setValueAtTime(98, now);
      subOsc.frequency.exponentialRampToValueAtTime(38, now + duration);
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.exponentialRampToValueAtTime(125, now + duration);
    } else {
      osc.frequency.setValueAtTime(60, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + duration);
      subOsc.frequency.setValueAtTime(42, now);
      subOsc.frequency.exponentialRampToValueAtTime(96, now + duration);
      filter.frequency.setValueAtTime(150, now);
      filter.frequency.exponentialRampToValueAtTime(580, now + duration);
    }

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime((freezing ? 0.042 : 0.032) * scale, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + duration + 0.015);
    subOsc.stop(now + duration + 0.015);
  } catch {
    /* ignore audio errors */
  }
}
