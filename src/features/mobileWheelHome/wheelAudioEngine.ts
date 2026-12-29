/**
 * Zero-asset Web Audio API cinematic spatial DSP engine for the Mobile Wheel Home.
 * Aesthetic: heavy, calm, vacuum-glass and gravitational space mechanics
 * (zero musical scale beeps, zero harsh square/sawtooth UI tones).
 * Lazily instantiates AudioContext on user gesture, syncs with audioManager mute,
 * and auto-suspends to 0% idle CPU when the wheel is at rest or hidden.
 */

import { audioManager } from '../../audio/audioManager';

export type WheelSpinState = 'idle' | 'spooling' | 'braking';

const EPS = 0.0001; // -80 dB floor for click-free exponential/target ramps
const NOISE_DURATION_SEC = 3.0;
const NOISE_XFADE_SEC = 0.12;
const MAX_CONCURRENT_VOICES = 10;
const DETENT_MIN_INTERVAL_MS = 40;
const MAX_WHEEL_SPEED = 62.0;
const IDLE_SPEED_THRESHOLD = 0.15;
const SUSPEND_DELAY_MS = 450;

const TAU_ACTIVE = 0.055;
const TAU_SPOOLING = 0.042;
const TAU_BRAKING = 0.09;
const TAU_IDLE = 0.08;

type WebKitAudioContextCtor = typeof AudioContext;
type GyroEnginePhase = 'uninitialized' | 'active' | 'ramping_down' | 'suspended';

interface SharedAudioBus {
  ctx: AudioContext;
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
  noiseBuffer: AudioBuffer;
}

let sharedBus: SharedAudioBus | null = null;
let muteUnsub: (() => void) | null = null;
let visibilityBound = false;
let hasUserGesture = false;
let isSilencedByContext = false;
let activeVoices = 0;
let lastDetentMs = 0;
let sfxGuardUntilMs = 0;
let activeBrakeFade: (() => void) | null = null;
const activeScheduledSources = new Set<AudioScheduledSourceNode>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function markSfxActivity(durationMs: number): void {
  const until = nowMs() + durationMs;
  if (until > sfxGuardUntilMs) sfxGuardUntilMs = until;
}

function isTabHidden(): boolean {
  return typeof document !== 'undefined' && Boolean(document.hidden);
}

function resolveAudioCtor(): WebKitAudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: WebKitAudioContextCtor;
    webkitAudioContext?: WebKitAudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function getSfxGainScale(): number {
  if (audioManager.hasActiveSuppressor('call_session_active')) return 0.2;
  const introActive =
    typeof audioManager.isSourceActive === 'function' && audioManager.isSourceActive('intro');
  return introActive ? 0.68 : 1.0;
}

/**
 * Generates a seamless 3-second stereo pink+brown hybrid noise buffer
 * with equal-power head/tail crossfade (zero loop seam, zero per-hit GC churn).
 */
function buildSeamlessSpaceNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate || 44100;
  const loopLen = Math.max(128, Math.floor(sr * NOISE_DURATION_SEC));
  const xfadeLen = Math.min(Math.floor(loopLen * 0.25), Math.max(16, Math.floor(sr * NOISE_XFADE_SEC)));
  const totalLen = loopLen + xfadeLen;
  const buffer = ctx.createBuffer(2, loopLen, sr);

  for (let ch = 0; ch < 2; ch += 1) {
    const out = buffer.getChannelData(ch);
    const tail = new Float32Array(xfadeLen);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let brown = 0;

    for (let i = 0; i < totalLen; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
      b6 = white * 0.115926;

      brown = (brown + 0.02 * white) / 1.02;
      const sample = pink * 0.62 + brown * 1.45;

      if (i < loopLen) {
        out[i] = sample;
      } else {
        tail[i - loopLen] = sample;
      }
    }

    const invLen = 1 / xfadeLen;
    for (let i = 0; i < xfadeLen; i += 1) {
      const phase = i * invLen * (Math.PI * 0.5);
      out[i] = out[i] * Math.sin(phase) + tail[i] * Math.cos(phase);
    }

    let peak = 0.001;
    for (let i = 0; i < loopLen; i += 1) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const normGain = 0.72 / peak;
    for (let i = 0; i < loopLen; i += 1) {
      out[i] *= normGain;
    }
  }

  return buffer;
}

function syncMasterBusGain(immediate = false): void {
  if (!sharedBus) return;
  const { ctx, masterGain } = sharedBus;
  const muted = audioManager.isMuted() || isSilencedByContext || isTabHidden();
  const target = muted ? EPS : 0.95;
  const now = ctx.currentTime;
  try {
    masterGain.gain.cancelScheduledValues(now);
    if (immediate) {
      masterGain.gain.setValueAtTime(target, now);
    } else {
      masterGain.gain.setTargetAtTime(target, now, 0.014);
    }
  } catch {
    /* ignore AudioParam errors on mocked/closed contexts */
  }
}

function stopAllOneShotSources(): void {
  for (const src of activeScheduledSources) {
    try {
      src.stop();
      src.disconnect();
    } catch {
      /* already stopped or mocked */
    }
  }
  activeScheduledSources.clear();
  activeVoices = 0;
  activeBrakeFade = null;
}

function installGlobalAudioGuards(): void {
  if (typeof window === 'undefined') return;
  if (!muteUnsub && typeof audioManager.subscribeMuted === 'function') {
    muteUnsub = audioManager.subscribeMuted(() => {
      const muted = audioManager.isMuted();
      syncMasterBusGain(muted);
      if (muted) {
        stopAllOneShotSources();
        sharedGyroEngine.silenceImmediate();
      }
    });
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        silenceWheelAudio(true);
      } else {
        isSilencedByContext = false;
        syncMasterBusGain(false);
      }
    });
  }
}

function ensureAudioBus(allowCreate: boolean): SharedAudioBus | null {
  if (typeof window === 'undefined') return null;
  installGlobalAudioGuards();
  try {
    if (sharedBus && sharedBus.ctx.state === 'closed') {
      sharedGyroEngine.dispose();
      sharedBus = null;
      activeScheduledSources.clear();
      activeVoices = 0;
    }
    if (!sharedBus) {
      if (!allowCreate) return null;
      const AudioCtor = resolveAudioCtor();
      if (!AudioCtor) return null;

      const ctx = new AudioCtor();
      const masterGain = ctx.createGain();
      const initialMuted = audioManager.isMuted() || isSilencedByContext || isTabHidden();
      masterGain.gain.setValueAtTime(initialMuted ? EPS : 0.95, ctx.currentTime);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      sharedBus = {
        ctx,
        masterGain,
        compressor,
        noiseBuffer: buildSeamlessSpaceNoiseBuffer(ctx),
      };
    }
    return sharedBus;
  } catch {
    return null;
  }
}

function resumeContextSafe(ctx: AudioContext): void {
  try {
    const state = ctx.state as string; // handles iOS Safari 'interrupted'
    if ((state === 'suspended' || state === 'interrupted') && typeof ctx.resume === 'function') {
      const res = ctx.resume();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          /* ignore autoplay rejection */
        });
      }
    }
  } catch {
    /* ignore */
  }
}

/**
 * Call synchronously inside pointerdown / wheel / keydown gesture handlers
 * to unlock Web Audio cleanly across Chrome, Firefox, and iOS Safari.
 */
export function unlockWheelAudio(): void {
  hasUserGesture = true;
  if (isTabHidden()) return;
  const bus = ensureAudioBus(true);
  if (!bus) return;
  isSilencedByContext = false;
  resumeContextSafe(bus.ctx);
  syncMasterBusGain(true);
}

/**
 * Silences active wheel voices and continuous gyro audio without permanently
 * closing the shared singleton AudioContext (used by timeFreezeController).
 */
export function silenceWheelAudio(suspendContext = false): void {
  isSilencedByContext = suspendContext;
  stopAllOneShotSources();
  sharedGyroEngine.silenceImmediate();
  syncMasterBusGain(true);

  if (suspendContext && sharedBus && sharedBus.ctx.state === 'running') {
    try {
      if (typeof sharedBus.ctx.suspend === 'function') {
        const res = sharedBus.ctx.suspend();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            /* ignore */
          });
        }
      }
    } catch {
      /* ignore */
    }
  }
}

function getPlayableBus(enabled: boolean, allowAutoCreate = false): SharedAudioBus | null {
  if (!enabled || isTabHidden() || audioManager.isMuted()) return null;
  if (!hasUserGesture && !allowAutoCreate) return null;
  isSilencedByContext = false;
  const bus = ensureAudioBus(allowAutoCreate || hasUserGesture);
  if (!bus) return null;
  resumeContextSafe(bus.ctx);
  if (bus.ctx.state !== 'running') return null;
  syncMasterBusGain(true);
  return bus;
}

function createNoiseSource(bus: SharedAudioBus): AudioBufferSourceNode {
  const src = bus.ctx.createBufferSource();
  src.buffer = bus.noiseBuffer;
  src.loop = true;
  return src;
}

function randomNoiseOffset(): number {
  return Math.random() * (NOISE_DURATION_SEC * 0.7);
}

function makeVoiceReleaser(
  sources: AudioScheduledSourceNode[],
  allNodes: AudioNode[],
): () => void {
  for (let i = 0; i < sources.length; i += 1) {
    activeScheduledSources.add(sources[i]);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeVoices = Math.max(0, activeVoices - 1);
    for (let i = 0; i < sources.length; i += 1) {
      activeScheduledSources.delete(sources[i]);
    }
    for (let i = 0; i < allNodes.length; i += 1) {
      try {
        allNodes[i].disconnect();
      } catch {
        /* ignore */
      }
    }
  };
}

/**
 * 1. Soft magnetic / gravitational detent tick on slice change.
 *    Warm sub-bass thump (55-90 Hz) + bandpassed crystalline air tick (1850-3150 Hz).
 *    Zero musical notes; rate-limited to 40 ms minimum spacing on rapid spins.
 */
export function playSpaceDetent(intensity = 1, enabled = true): void {
  if (!enabled || audioManager.isMuted() || activeVoices >= MAX_CONCURRENT_VOICES) return;
  const tMs = nowMs();
  if (tMs - lastDetentMs < DETENT_MIN_INTERVAL_MS) return;
  lastDetentMs = tMs;

  try {
    const bus = getPlayableBus(enabled, false);
    if (!bus) return;
    const { ctx, masterGain } = bus;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const k = clamp(intensity, 0.25, 1.0);

    activeVoices += 1;
    markSfxActivity(90);

    // Layer A: Warm gravitational sub-bass thump
    const subOsc = ctx.createOscillator();
    const subLpf = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(80 + 10 * k, now);
    subOsc.frequency.exponentialRampToValueAtTime(55 + 4 * k, now + 0.042);

    subLpf.type = 'lowpass';
    subLpf.frequency.setValueAtTime(145, now);
    subLpf.Q.setValueAtTime(0.7, now);

    subGain.gain.setValueAtTime(EPS, now);
    subGain.gain.linearRampToValueAtTime(0.038 * scale * k, now + 0.003);
    subGain.gain.setTargetAtTime(EPS, now + 0.004, 0.013);

    subOsc.connect(subLpf);
    subLpf.connect(subGain);
    subGain.connect(masterGain);

    // Layer B: Soft bandpassed crystalline air tick
    const tickNoise = createNoiseSource(bus);
    const tickBpf = ctx.createBiquadFilter();
    const tickGain = ctx.createGain();

    const tickStart = 2050 + Math.random() * 520;
    const tickEnd = clamp(tickStart + (Math.random() > 0.5 ? 420 : -210), 1850, 3150);
    tickBpf.type = 'bandpass';
    tickBpf.Q.setValueAtTime(3.8, now);
    tickBpf.frequency.setValueAtTime(tickStart, now);
    tickBpf.frequency.exponentialRampToValueAtTime(tickEnd, now + 0.036);

    tickGain.gain.setValueAtTime(EPS, now);
    tickGain.gain.linearRampToValueAtTime(0.014 * scale * k, now + 0.002);
    tickGain.gain.exponentialRampToValueAtTime(EPS, now + 0.038);

    tickNoise.connect(tickBpf);
    tickBpf.connect(tickGain);
    tickGain.connect(masterGain);

    const release = makeVoiceReleaser(
      [subOsc, tickNoise],
      [subOsc, subLpf, subGain, tickNoise, tickBpf, tickGain],
    );
    subOsc.onended = release;

    tickNoise.start(now, randomNoiseOffset());
    subOsc.start(now);
    tickNoise.stop(now + 0.045);
    subOsc.stop(now + 0.062);
  } catch {
    /* ignore audio errors */
  }
}

/**
 * 2. Calm vacuum-glass airlock harmonic swell when opening or closing a world.
 *    Gentle filtered air sweep + warm open-fifth sub-pad (~280 ms).
 */
export function playWorldPortal(opening: boolean, enabled = true): void {
  if (!enabled || audioManager.isMuted() || activeVoices >= MAX_CONCURRENT_VOICES) return;
  try {
    const bus = getPlayableBus(enabled, false);
    if (!bus) return;
    const { ctx, masterGain } = bus;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const duration = opening ? 0.29 : 0.26;

    activeVoices += 1;
    markSfxActivity(380);

    // Layer A: Vacuum-glass filtered noise airlock sweep
    const airSrc = createNoiseSource(bus);
    const airBpf = ctx.createBiquadFilter();
    const airGain = ctx.createGain();

    airBpf.type = 'bandpass';
    airBpf.Q.setValueAtTime(1.8, now);
    if (opening) {
      airBpf.frequency.setValueAtTime(320, now);
      airBpf.frequency.exponentialRampToValueAtTime(1650, now + duration * 0.9);
    } else {
      airBpf.frequency.setValueAtTime(1450, now);
      airBpf.frequency.exponentialRampToValueAtTime(290, now + duration * 0.9);
    }

    airGain.gain.setValueAtTime(EPS, now);
    airGain.gain.linearRampToValueAtTime((opening ? 0.019 : 0.015) * scale, now + (opening ? 0.065 : 0.045));
    airGain.gain.setTargetAtTime(EPS, now + (opening ? 0.095 : 0.075), 0.055);

    airSrc.connect(airBpf);
    airBpf.connect(airGain);
    airGain.connect(masterGain);

    // Layer B: Warm open-fifth gravitational sub-pad (D2 / A2)
    const rootOsc = ctx.createOscillator();
    const fifthOsc = ctx.createOscillator();
    const padLpf = ctx.createBiquadFilter();
    const rootGain = ctx.createGain();
    const fifthGain = ctx.createGain();
    const padOutGain = ctx.createGain();

    rootOsc.type = 'sine';
    fifthOsc.type = 'sine';

    if (opening) {
      rootOsc.frequency.setValueAtTime(69.3, now);
      rootOsc.frequency.exponentialRampToValueAtTime(73.42, now + duration * 0.85);
      fifthOsc.frequency.setValueAtTime(103.83, now);
      fifthOsc.frequency.exponentialRampToValueAtTime(110.0, now + duration * 0.85);
    } else {
      rootOsc.frequency.setValueAtTime(73.42, now);
      rootOsc.frequency.exponentialRampToValueAtTime(65.41, now + duration * 0.85);
      fifthOsc.frequency.setValueAtTime(110.0, now);
      fifthOsc.frequency.exponentialRampToValueAtTime(98.0, now + duration * 0.85);
    }

    padLpf.type = 'lowpass';
    padLpf.frequency.setValueAtTime(260, now);
    padLpf.Q.setValueAtTime(0.6, now);

    rootGain.gain.setValueAtTime(0.65, now);
    fifthGain.gain.setValueAtTime(0.35, now);

    padOutGain.gain.setValueAtTime(EPS, now);
    padOutGain.gain.linearRampToValueAtTime((opening ? 0.040 : 0.032) * scale, now + (opening ? 0.08 : 0.045));
    padOutGain.gain.setTargetAtTime(EPS, now + (opening ? 0.11 : 0.08), 0.058);

    rootOsc.connect(rootGain);
    fifthOsc.connect(fifthGain);
    rootGain.connect(padLpf);
    fifthGain.connect(padLpf);
    padLpf.connect(padOutGain);
    padOutGain.connect(masterGain);

    const stopAt = now + duration + 0.07;
    const release = makeVoiceReleaser(
      [airSrc, rootOsc, fifthOsc],
      [airSrc, airBpf, airGain, rootOsc, fifthOsc, rootGain, fifthGain, padLpf, padOutGain],
    );
    rootOsc.onended = release;

    airSrc.start(now, randomNoiseOffset());
    rootOsc.start(now);
    fifthOsc.start(now);
    airSrc.stop(stopAt);
    rootOsc.stop(stopAt);
    fifthOsc.stop(stopAt);
  } catch {
    /* ignore audio errors */
  }
}

/**
 * 3. Serene cosmic warp resonance when launching a destination.
 *    Deep warm sub-pulse + shimmering high-pass air tail + soft non-melodic halo (~360 ms).
 */
export function playSpaceLaunch(enabled = true): void {
  if (!enabled || audioManager.isMuted() || activeVoices >= MAX_CONCURRENT_VOICES) return;
  try {
    // Destination launch is always triggered by a click/tap, so unlock cleanly if needed
    hasUserGesture = true;
    const bus = getPlayableBus(enabled, true);
    if (!bus) return;
    const { ctx, masterGain } = bus;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const duration = 0.36;

    activeVoices += 1;
    markSfxActivity(480);

    // Layer A: Deep warm sub-pulse (82 Hz -> 42 Hz) + subtle fifth warmth
    const subOsc = ctx.createOscillator();
    const fifthOsc = ctx.createOscillator();
    const subMix = ctx.createGain();
    const fifthMix = ctx.createGain();
    const subLpf = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(82, now);
    subOsc.frequency.exponentialRampToValueAtTime(42, now + duration * 0.94);

    fifthOsc.type = 'sine';
    fifthOsc.frequency.setValueAtTime(123, now);
    fifthOsc.frequency.exponentialRampToValueAtTime(63, now + duration * 0.94);

    subMix.gain.setValueAtTime(0.74, now);
    fifthMix.gain.setValueAtTime(0.26, now);

    subLpf.type = 'lowpass';
    subLpf.frequency.setValueAtTime(190, now);
    subLpf.Q.setValueAtTime(0.85, now);

    subGain.gain.setValueAtTime(EPS, now);
    subGain.gain.linearRampToValueAtTime(0.064 * scale, now + 0.018);
    subGain.gain.setTargetAtTime(EPS, now + 0.042, 0.076);

    subOsc.connect(subMix);
    fifthOsc.connect(fifthMix);
    subMix.connect(subLpf);
    fifthMix.connect(subLpf);
    subLpf.connect(subGain);
    subGain.connect(masterGain);

    // Layer B: Shimmering band-limited air tail
    const airSrc = createNoiseSource(bus);
    const airHpf = ctx.createBiquadFilter();
    const airLpf = ctx.createBiquadFilter();
    const airGain = ctx.createGain();

    airHpf.type = 'highpass';
    airHpf.frequency.setValueAtTime(2200, now);
    airHpf.frequency.exponentialRampToValueAtTime(4200, now + duration);
    airHpf.Q.setValueAtTime(0.7, now);

    airLpf.type = 'lowpass';
    airLpf.frequency.setValueAtTime(7400, now);

    airGain.gain.setValueAtTime(EPS, now);
    airGain.gain.setValueAtTime(EPS, now + 0.02);
    airGain.gain.linearRampToValueAtTime(0.013 * scale, now + 0.072);
    airGain.gain.setTargetAtTime(EPS, now + 0.095, 0.070);

    airSrc.connect(airHpf);
    airHpf.connect(airLpf);
    airLpf.connect(airGain);
    airGain.connect(masterGain);

    // Layer C: Gentle spatial halo (0.77 Hz beating sine pair, low-passed at 420 Hz)
    const haloA = ctx.createOscillator();
    const haloB = ctx.createOscillator();
    const haloLpf = ctx.createBiquadFilter();
    const haloGain = ctx.createGain();

    haloA.type = 'sine';
    haloB.type = 'sine';
    haloA.frequency.setValueAtTime(146.83, now);
    haloB.frequency.setValueAtTime(147.6, now);

    haloLpf.type = 'lowpass';
    haloLpf.frequency.setValueAtTime(420, now);
    haloLpf.Q.setValueAtTime(0.5, now);

    haloGain.gain.setValueAtTime(EPS, now);
    haloGain.gain.linearRampToValueAtTime(0.011 * scale, now + 0.042);
    haloGain.gain.setTargetAtTime(EPS, now + 0.095, 0.078);

    haloA.connect(haloLpf);
    haloB.connect(haloLpf);
    haloLpf.connect(haloGain);
    haloGain.connect(masterGain);

    const stopAt = now + duration + 0.09;
    const release = makeVoiceReleaser(
      [airSrc, subOsc, fifthOsc, haloA, haloB],
      [
        subOsc, fifthOsc, subMix, fifthMix, subLpf, subGain,
        airSrc, airHpf, airLpf, airGain,
        haloA, haloB, haloLpf, haloGain,
      ],
    );
    subOsc.onended = release;

    airSrc.start(now, randomNoiseOffset());
    subOsc.start(now);
    fifthOsc.start(now);
    haloA.start(now);
    haloB.start(now);

    airSrc.stop(stopAt);
    subOsc.stop(stopAt);
    fifthOsc.stop(stopAt);
    haloA.stop(stopAt);
    haloB.stop(stopAt);
  } catch {
    /* ignore audio errors */
  }
}

/**
 * 4. Smooth low-frequency gravitational deceleration thrum when braking a fast spin.
 *    Singleton voice with click-free crossfade if re-triggered while active.
 */
export function playMagneticBrake(intensity = 1, enabled = true): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    const bus = getPlayableBus(enabled, false);
    if (!bus) return;
    const { ctx, masterGain } = bus;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const k = clamp(intensity, 0.3, 1.0);
    const duration = 0.22;

    if (activeBrakeFade) {
      activeBrakeFade();
      activeBrakeFade = null;
    }

    activeVoices += 1;
    markSfxActivity(300);

    // Layer A: Decelerating magnetic coil sub-thrum
    const thrumOsc = ctx.createOscillator();
    const overtoneOsc = ctx.createOscillator();
    const overtoneMix = ctx.createGain();
    const brakeLpf = ctx.createBiquadFilter();
    const brakeGain = ctx.createGain();

    thrumOsc.type = 'sine';
    thrumOsc.frequency.setValueAtTime(68 + 8 * k, now);
    thrumOsc.frequency.exponentialRampToValueAtTime(36, now + duration);

    overtoneOsc.type = 'sine';
    overtoneOsc.frequency.setValueAtTime(102 + 12 * k, now);
    overtoneOsc.frequency.exponentialRampToValueAtTime(54, now + duration);
    overtoneMix.gain.setValueAtTime(0.32, now);

    brakeLpf.type = 'lowpass';
    brakeLpf.Q.setValueAtTime(1.6, now);
    brakeLpf.frequency.setValueAtTime(180, now);
    brakeLpf.frequency.exponentialRampToValueAtTime(78, now + duration);

    brakeGain.gain.setValueAtTime(EPS, now);
    brakeGain.gain.linearRampToValueAtTime(0.044 * scale * k, now + 0.022);
    brakeGain.gain.setTargetAtTime(EPS, now + 0.038, 0.052);

    thrumOsc.connect(brakeLpf);
    overtoneOsc.connect(overtoneMix);
    overtoneMix.connect(brakeLpf);
    brakeLpf.connect(brakeGain);
    brakeGain.connect(masterGain);

    // Layer B: Muffled low-pass magnetic air drag
    const dragSrc = createNoiseSource(bus);
    const dragLpf = ctx.createBiquadFilter();
    const dragGain = ctx.createGain();

    dragLpf.type = 'lowpass';
    dragLpf.Q.setValueAtTime(1.1, now);
    dragLpf.frequency.setValueAtTime(320, now);
    dragLpf.frequency.exponentialRampToValueAtTime(110, now + duration);

    dragGain.gain.setValueAtTime(EPS, now);
    dragGain.gain.linearRampToValueAtTime(0.013 * scale * k, now + 0.02);
    dragGain.gain.setTargetAtTime(EPS, now + 0.035, 0.048);

    dragSrc.connect(dragLpf);
    dragLpf.connect(dragGain);
    dragGain.connect(masterGain);

    const stopAt = now + duration + 0.07;
    const release = makeVoiceReleaser(
      [dragSrc, thrumOsc, overtoneOsc],
      [thrumOsc, overtoneOsc, overtoneMix, brakeLpf, brakeGain, dragSrc, dragLpf, dragGain],
    );

    const fadeOutNow = () => {
      const t = ctx.currentTime;
      try {
        brakeGain.gain.cancelScheduledValues(t);
        brakeGain.gain.setTargetAtTime(EPS, t, 0.008);
        dragGain.gain.cancelScheduledValues(t);
        dragGain.gain.setTargetAtTime(EPS, t, 0.008);
        thrumOsc.stop(t + 0.04);
        overtoneOsc.stop(t + 0.04);
        dragSrc.stop(t + 0.04);
      } catch {
        /* ignore */
      }
    };
    activeBrakeFade = fadeOutNow;

    thrumOsc.onended = () => {
      if (activeBrakeFade === fadeOutNow) activeBrakeFade = null;
      release();
    };

    dragSrc.start(now, randomNoiseOffset());
    thrumOsc.start(now);
    overtoneOsc.start(now);
    dragSrc.stop(stopAt);
    thrumOsc.stop(stopAt);
    overtoneOsc.stop(stopAt);
  } catch {
    /* ignore audio errors */
  }
}

/**
 * Zero-allocation, velocity-coupled continuous space-gyroscope Web Audio engine.
 * Single persistent pooled graph created lazily on first spinning frame after gesture.
 */
class WheelGyroAudioEngine {
  private ctx: AudioContext | null = null;
  private phase: GyroEnginePhase = 'uninitialized';
  private suspendTimer: number | null = null;

  private gyroBusGain: GainNode | null = null;
  private noiseSrc: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;

  private lfoOsc: OscillatorNode | null = null;
  private lfoFilterDepth: GainNode | null = null;
  private lfoPanDepth: GainNode | null = null;

  private subOsc: OscillatorNode | null = null;
  private subLowpass: BiquadFilterNode | null = null;
  private subGain: GainNode | null = null;

  private airOsc: OscillatorNode | null = null;
  private airGain: GainNode | null = null;

  private ensureGraph(bus: SharedAudioBus): boolean {
    if (this.phase !== 'uninitialized' && this.ctx === bus.ctx && bus.ctx.state !== 'closed') {
      return true;
    }
    this.dispose();

    try {
      const { ctx, masterGain, noiseBuffer } = bus;
      const now = ctx.currentTime;
      this.ctx = ctx;

      const gyroBusGain = ctx.createGain();
      gyroBusGain.gain.setValueAtTime(EPS, now);
      gyroBusGain.connect(masterGain);
      this.gyroBusGain = gyroBusGain;

      // Layer 1: Seamless 3s looping pink/brown noise -> modulated bandpass -> stereo panner
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(120, now);
      noiseFilter.Q.setValueAtTime(2.4, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(EPS, now);

      const stereoPanner =
        typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (stereoPanner) {
        stereoPanner.pan.setValueAtTime(0, now);
        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(stereoPanner);
        stereoPanner.connect(gyroBusGain);
      } else {
        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(gyroBusGain);
      }

      // Orbital LFO (filter shimmer + gentle stereo sway)
      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(0.35, now);

      const lfoFilterDepth = ctx.createGain();
      lfoFilterDepth.gain.setValueAtTime(14, now);
      lfoOsc.connect(lfoFilterDepth);
      lfoFilterDepth.connect(noiseFilter.frequency);

      let lfoPanDepth: GainNode | null = null;
      if (stereoPanner) {
        lfoPanDepth = ctx.createGain();
        lfoPanDepth.gain.setValueAtTime(0.0, now);
        lfoOsc.connect(lfoPanDepth);
        lfoPanDepth.connect(stereoPanner.pan);
      }

      // Layer 2: Deep gravitational sub-harmonic hum (46-78 Hz -> LP 140 Hz)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(46, now);

      const subLowpass = ctx.createBiquadFilter();
      subLowpass.type = 'lowpass';
      subLowpass.frequency.setValueAtTime(140, now);
      subLowpass.Q.setValueAtTime(0.9, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(EPS, now);

      subOsc.connect(subLowpass);
      subLowpass.connect(subGain);
      subGain.connect(gyroBusGain);

      // Layer 3: Soft crystalline air harmonic on fast spins (D5 -> D6)
      const airOsc = ctx.createOscillator();
      airOsc.type = 'sine';
      airOsc.frequency.setValueAtTime(587.33, now);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(EPS, now);

      airOsc.connect(airGain);
      airGain.connect(gyroBusGain);

      noiseSrc.start(now);
      lfoOsc.start(now);
      subOsc.start(now);
      airOsc.start(now);

      this.noiseSrc = noiseSrc;
      this.noiseFilter = noiseFilter;
      this.noiseGain = noiseGain;
      this.stereoPanner = stereoPanner;
      this.lfoOsc = lfoOsc;
      this.lfoFilterDepth = lfoFilterDepth;
      this.lfoPanDepth = lfoPanDepth;
      this.subOsc = subOsc;
      this.subLowpass = subLowpass;
      this.subGain = subGain;
      this.airOsc = airOsc;
      this.airGain = airGain;

      this.phase = 'suspended';
      return true;
    } catch {
      this.dispose();
      return false;
    }
  }

  private cancelSuspendTimer(): void {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  private scheduleSuspend(): void {
    this.cancelSuspendTimer();
    if (typeof window === 'undefined') return;
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null;
      if (this.phase !== 'ramping_down' || !this.ctx) return;

      const remainingMs = sfxGuardUntilMs - nowMs();
      if (remainingMs > 0) {
        this.suspendTimer = window.setTimeout(() => {
          this.suspendTimer = null;
          if (this.phase !== 'ramping_down' || !this.ctx) return;
          if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
            const res = this.ctx.suspend();
            if (res && typeof res.catch === 'function') res.catch(() => {});
          }
          this.phase = 'suspended';
        }, remainingMs + 25);
        return;
      }

      if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        const res = this.ctx.suspend();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      this.phase = 'suspended';
    }, SUSPEND_DELAY_MS);
  }

  public silenceImmediate(): void {
    this.cancelSuspendTimer();
    if (this.phase === 'uninitialized' || !this.ctx || this.ctx.state === 'closed') return;
    try {
      const now = this.ctx.currentTime;
      this.gyroBusGain?.gain.cancelScheduledValues(now);
      this.gyroBusGain?.gain.setTargetAtTime(EPS, now, 0.018);
      this.noiseGain?.gain.setTargetAtTime(EPS, now, 0.018);
      this.subGain?.gain.setTargetAtTime(EPS, now, 0.018);
      this.airGain?.gain.setTargetAtTime(EPS, now, 0.018);
      this.phase = 'suspended';
    } catch {
      /* ignore */
    }
  }

  public update(
    speed: number,
    spinIntensity: number,
    spinState: WheelSpinState,
    enabled: boolean,
  ): void {
    const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 0;
    const isSilent =
      !enabled ||
      !hasUserGesture ||
      isTabHidden() ||
      audioManager.isMuted() ||
      safeSpeed < IDLE_SPEED_THRESHOLD;

    if (isSilent) {
      if (this.phase === 'uninitialized' || this.phase === 'suspended' || this.phase === 'ramping_down') {
        return;
      }
      const ctx = this.ctx;
      if (!ctx || ctx.state === 'closed') {
        this.phase = 'uninitialized';
        return;
      }
      try {
        const now = ctx.currentTime;
        this.gyroBusGain!.gain.setTargetAtTime(EPS, now, TAU_IDLE);
        this.noiseGain!.gain.setTargetAtTime(EPS, now, TAU_IDLE);
        this.subGain!.gain.setTargetAtTime(EPS, now, TAU_IDLE);
        this.airGain!.gain.setTargetAtTime(EPS, now, TAU_IDLE);
        this.phase = 'ramping_down';
        this.scheduleSuspend();
      } catch {
        /* ignore */
      }
      return;
    }

    const bus = ensureAudioBus(true);
    if (!bus || !this.ensureGraph(bus)) return;

    if (this.phase === 'ramping_down' || this.phase === 'suspended') {
      this.cancelSuspendTimer();
      resumeContextSafe(bus.ctx);
      this.phase = 'active';
    }
    if (bus.ctx.state !== 'running') return;

    try {
      const now = bus.ctx.currentTime;
      const normSpeed = safeSpeed > MAX_WHEEL_SPEED ? 1 : safeSpeed / MAX_WHEEL_SPEED;
      const intensity = clamp(spinIntensity, 0, 1);
      const scale = getSfxGainScale();

      let tau = TAU_ACTIVE;
      let qOffset = 0;
      let subWeight = 1;
      if (spinState === 'spooling') {
        tau = TAU_SPOOLING;
        qOffset = 0.8;
      } else if (spinState === 'braking') {
        tau = TAU_BRAKING;
        qOffset = -0.5;
        subWeight = 1.15;
      }

      // 1. Resonant bandpass noise sweep (120..920 Hz) + orbital LFO
      const bpFreq = 120 + 800 * Math.pow(normSpeed, 0.85);
      const bpQ = Math.max(0.7, 2.4 + 2.6 * normSpeed + qOffset);
      const noiseLvl = Math.max(EPS, 0.090 * Math.pow(normSpeed, 0.7));
      this.noiseFilter!.frequency.setTargetAtTime(bpFreq, now, tau);
      this.noiseFilter!.Q.setTargetAtTime(bpQ, now, tau);
      this.noiseGain!.gain.setTargetAtTime(noiseLvl, now, tau);

      this.lfoOsc!.frequency.setTargetAtTime(0.35 + 2.1 * normSpeed, now, 0.12);
      this.lfoFilterDepth!.gain.setTargetAtTime(14 + 48 * normSpeed, now, 0.12);
      if (this.lfoPanDepth) {
        this.lfoPanDepth.gain.setTargetAtTime(0.16 + 0.28 * intensity, now, 0.12);
      }

      // 2. Deep gravitational sub-harmonic hum (46..78 Hz -> LP 140 Hz)
      const subFreq = 46 + 32 * normSpeed;
      const subLvl = Math.max(EPS, 0.072 * Math.pow(normSpeed, 0.55) * subWeight);
      this.subOsc!.frequency.setTargetAtTime(subFreq, now, tau);
      this.subGain!.gain.setTargetAtTime(subLvl, now, tau);

      // 3. Soft crystalline air harmonic (fast-spin only)
      const airDrive = intensity > 0.12 ? (intensity - 0.12) / 0.88 : 0;
      const airFreq = 587.33 + 587.33 * intensity;
      const airLvl = airDrive > 0 ? Math.max(EPS, 0.020 * Math.pow(airDrive, 1.7)) : EPS;
      this.airOsc!.frequency.setTargetAtTime(airFreq, now, 0.08);
      this.airGain!.gain.setTargetAtTime(airLvl, now, 0.08);

      // 4. Master gyro bus scaled by call / intro ducking
      this.gyroBusGain!.gain.setTargetAtTime(Math.max(EPS, scale), now, tau);
    } catch {
      /* ignore */
    }
  }

  public dispose(): void {
    this.cancelSuspendTimer();
    try {
      this.noiseSrc?.stop();
      this.lfoOsc?.stop();
      this.subOsc?.stop();
      this.airOsc?.stop();
      this.noiseSrc?.disconnect();
      this.noiseFilter?.disconnect();
      this.noiseGain?.disconnect();
      this.stereoPanner?.disconnect();
      this.lfoOsc?.disconnect();
      this.lfoFilterDepth?.disconnect();
      this.lfoPanDepth?.disconnect();
      this.subOsc?.disconnect();
      this.subLowpass?.disconnect();
      this.subGain?.disconnect();
      this.airOsc?.disconnect();
      this.airGain?.disconnect();
      this.gyroBusGain?.disconnect();
    } catch {
      /* ignore teardown errors on closed context */
    }
    this.noiseSrc = null;
    this.noiseFilter = null;
    this.noiseGain = null;
    this.stereoPanner = null;
    this.lfoOsc = null;
    this.lfoFilterDepth = null;
    this.lfoPanDepth = null;
    this.subOsc = null;
    this.subLowpass = null;
    this.subGain = null;
    this.airOsc = null;
    this.airGain = null;
    this.gyroBusGain = null;
    this.ctx = null;
    this.phase = 'uninitialized';
  }
}

const sharedGyroEngine = new WheelGyroAudioEngine();

export function updateWheelSpinAudio(
  speed: number,
  spinIntensity: number,
  spinState: WheelSpinState,
  enabled: boolean,
): void {
  sharedGyroEngine.update(speed, spinIntensity, spinState, enabled);
}

export function disposeSpinAudio(): void {
  sharedGyroEngine.dispose();
}

/* --- Backward-compatible aliases (replaces legacy musical notes/chords everywhere) --- */

export function playWheelNote(_sliceIdx: number, enabled: boolean): void {
  playSpaceDetent(0.9, enabled);
}

export function playExpandSound(opening: boolean, enabled: boolean): void {
  playWorldPortal(opening, enabled);
}

export function playLaunchChord(enabled: boolean): void {
  playSpaceLaunch(enabled);
}

/**
 * Subtle GTA / Red Dead style low-pass slow-mo whoosh for Time-Freeze engage/release.
 * Preserved intact for timeFreezeController.ts, routed through the shared master bus.
 */
export function playTimeFreezeWhoosh(freezing: boolean, enabled: boolean): void {
  if (!enabled || audioManager.isMuted()) return;
  try {
    hasUserGesture = true;
    const bus = getPlayableBus(enabled, true);
    if (!bus) return;
    const { ctx, masterGain } = bus;
    const now = ctx.currentTime;
    const scale = getSfxGainScale();
    const duration = freezing ? 0.21 : 0.16;

    markSfxActivity(260);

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
    gain.connect(masterGain);

    const release = makeVoiceReleaser([osc, subOsc], [osc, subOsc, filter, gain]);
    osc.onended = release;

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + duration + 0.015);
    subOsc.stop(now + duration + 0.015);
  } catch {
    /* ignore audio errors */
  }
}
