interface WebkitAudioWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

class BattleSfxSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') {
      return null;
    }
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const win = window as unknown as WebkitAudioWindow;
    const AudioCtx = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freqHz: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    slideToHz?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const start = ctx.currentTime + delaySec;
      const stop = start + durationSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqHz, start);
      if (slideToHz && slideToHz > 0) {
        osc.frequency.exponentialRampToValueAtTime(slideToHz, stop);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(stop + 0.01);
    } catch {
      // Ignore Web Audio scheduling errors
    }
  }

  playSwitchSide(): void {
    this.playTone(520, 0.075, 'triangle', 0.055, 0, 740);
  }

  playVoteLock(): void {
    this.playTone(587.33, 0.09, 'sine', 0.08, 0);
    this.playTone(880, 0.14, 'triangle', 0.085, 0.055);
  }

  playUpset(): void {
    this.playTone(311.13, 0.11, 'sawtooth', 0.06, 0, 466.16);
    this.playTone(622.25, 0.18, 'triangle', 0.075, 0.08, 932.33);
  }

  playChampionFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(freq, idx === notes.length - 1 ? 0.34 : 0.16, 'triangle', 0.08, idx * 0.085);
    });
  }
}

export const battleSfxSynth = new BattleSfxSynth();
