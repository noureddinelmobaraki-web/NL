/**
 * Zero-asset Web Audio API pentatonic synthesizer for the Mobile Wheel Home.
 * Lazily instantiates AudioContext on first user gesture and safely swallows
 * all audio restrictions across iOS Safari and Android WebView.
 */

const SLICE_NOTES = [293.66, 329.63, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25] as const;

let sharedAudioCtx: AudioContext | null = null;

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
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Layer 1: crisp triangle click transient (190Hz -> 55Hz over 25ms)
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(190, now);
    clickOsc.frequency.exponentialRampToValueAtTime(55, now + 0.025);
    clickGain.gain.setValueAtTime(0.085, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.025);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.028);

    // Layer 2: warm sine pentatonic musical note (smooth 115ms decay)
    const noteFreq = SLICE_NOTES[((sliceIdx % 8) + 8) % 8];
    const toneOsc = ctx.createOscillator();
    const toneGain = ctx.createGain();
    toneOsc.type = 'sine';
    toneOsc.frequency.setValueAtTime(noteFreq, now);
    toneGain.gain.setValueAtTime(0.055, now);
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
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 320 : 460, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 520 : 280, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.018);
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
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const triad = [440, 554.37, 659.25] as const;

    triad.forEach((freq, index) => {
      const start = now + index * 0.025;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.036, start + 0.02);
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
