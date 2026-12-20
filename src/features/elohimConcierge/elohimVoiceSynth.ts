/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Web Audio gapless voice loop controller playing `elohim_talk.mp3` via
 * `AudioBufferSourceNode` with click-free 25ms linear gain fades, iOS Safari
 * `audioSession` unlock, and `audioManager` mute/call-suppression guards.
 */

import { audioManager } from '../../audio/audioManager';

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: { type: string };
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const TALK_URL = `${import.meta.env.BASE_URL}assets/elohim/elohim_talk.mp3`;
const LOOP_GAIN = 0.52;
const FADE_SEC = 0.025;
const STOP_CLEANUP_MS = 35;

function disconnectNode(node: AudioNode | null): void {
  if (!node) return;
  try { node.disconnect(); } catch { /* noop */ }
}

function stopAndDisconnect(source: AudioBufferSourceNode | null, gain: GainNode | null): void {
  if (source) {
    try { source.stop(); } catch { /* noop */ }
    disconnectNode(source);
  }
  disconnectNode(gain);
}

export class ElohimVoiceSynth {
  private ctx: AudioContext | null = null;
  private talkBuffer: AudioBuffer | null = null;
  private rawAudioPromise: Promise<ArrayBuffer | null> | null = null;
  private decodePromise: Promise<AudioBuffer | null> | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;
  private stopTimer: number | null = null;
  private wantTalking = false;
  private localMuted = false;
  private disposed = false;
  private readonly unsubMuted: () => void;
  private readonly onVisibilityChange: () => void;

  constructor(initialMuted = false) {
    this.localMuted = initialMuted;
    this.unsubMuted = audioManager.subscribeMuted(() => {
      if (audioManager.isMuted()) this.stopImmediately();
    });
    this.onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.stopImmediately();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.prefetchRawAudio();
  }

  private prefetchRawAudio(): Promise<ArrayBuffer | null> {
    if (this.rawAudioPromise) return this.rawAudioPromise;
    if (typeof fetch !== 'function') {
      this.rawAudioPromise = Promise.resolve(null);
      return this.rawAudioPromise;
    }
    this.rawAudioPromise = fetch(TALK_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    return this.rawAudioPromise;
  }

  private isBlocked(): boolean {
    if (this.disposed || this.localMuted || audioManager.isMuted()) return true;
    if (
      audioManager.hasActiveSuppressor('call_session_active') ||
      audioManager.hasActiveSuppressor('call_page_open')
    ) {
      return true;
    }
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;

    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      try { nav.audioSession.type = 'playback'; } catch { /* noop */ }
    }

    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
      if (!AudioCtor) return null;
      try { this.ctx = new AudioCtor(); } catch { return null; }
    }

    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureDecodedBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (this.talkBuffer) return Promise.resolve(this.talkBuffer);
    if (this.decodePromise) return this.decodePromise;

    this.decodePromise = (async () => {
      const raw = await this.prefetchRawAudio();
      if (!raw || this.disposed) return null;
      try {
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        if (!this.disposed) this.talkBuffer = decoded;
        return this.talkBuffer;
      } catch {
        return null;
      } finally {
        this.decodePromise = null;
      }
    })();
    return this.decodePromise;
  }

  private clearStopTimer(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
  }

  private spawnLoop(ctx: AudioContext, buffer: AudioBuffer): void {
    if (this.activeSource || this.isBlocked() || !this.wantTalking || ctx.state !== 'running') return;

    this.clearStopTimer();
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.setValueAtTime(0.97 + Math.random() * 0.06, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(LOOP_GAIN, now + FADE_SEC);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);

    this.activeSource = source;
    this.activeGain = gain;
  }

  public unlock(): void {
    if (this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const kick = () => {
      void this.ensureDecodedBuffer(ctx).then((buf) => {
        if (buf && this.wantTalking && !this.isBlocked()) this.spawnLoop(ctx, buf);
      });
    };
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void ctx.resume().then(kick).catch(() => {});
    } else {
      kick();
    }
  }

  public setMuted(muted: boolean): void {
    this.localMuted = muted;
    if (muted) this.stopTalkingLoop();
    else if (this.wantTalking) this.unlock();
  }

  public isMuted(): boolean {
    return this.localMuted || audioManager.isMuted();
  }

  public startTalkingLoop(): void {
    this.wantTalking = true;
    if (this.isBlocked()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.talkBuffer && ctx.state === 'running') {
      this.spawnLoop(ctx, this.talkBuffer);
      return;
    }
    void this.ensureDecodedBuffer(ctx).then((buf) => {
      if (buf && this.wantTalking && !this.isBlocked() && ctx.state === 'running') {
        this.spawnLoop(ctx, buf);
      }
    });
  }

  public stopTalkingLoop(): void {
    this.wantTalking = false;
    const source = this.activeSource;
    const gain = this.activeGain;
    const ctx = this.ctx;
    if (!source || !gain || !ctx) return;

    this.activeSource = null;
    this.activeGain = null;
    this.clearStopTimer();

    const now = ctx.currentTime;
    try {
      const currentVal = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(currentVal, now);
      gain.gain.linearRampToValueAtTime(0, now + FADE_SEC);
    } catch { /* noop */ }

    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = null;
      stopAndDisconnect(source, gain);
    }, STOP_CLEANUP_MS);
  }

  public stopImmediately(): void {
    this.wantTalking = false;
    this.clearStopTimer();
    const source = this.activeSource;
    const gain = this.activeGain;
    this.activeSource = null;
    this.activeGain = null;

    if (gain && this.ctx) {
      try {
        gain.gain.cancelScheduledValues(this.ctx.currentTime);
        gain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch { /* noop */ }
    }
    stopAndDisconnect(source, gain);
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
      this.talkBuffer = null;
      void toClose.close().catch(() => {});
    }
  }
}
