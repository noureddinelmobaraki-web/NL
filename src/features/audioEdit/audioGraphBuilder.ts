/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Web Audio FX Graph Builder — shared identically by:
 * 1) Live Real-Time Preview (`AudioContext`) with zero-click parameter updates & A/B bypass
 * 2) Deterministic Offline Master Render (`OfflineAudioContext`)
 */

import {
  EQ_BAND_FREQUENCIES,
  type AudioEditParams,
  type ReverbRoomType,
} from './audioEdit.types';

/**
 * Generates a rich stereo procedural Impulse Response for `ConvolverNode`
 * (Zero external audio files required, 100% deterministic).
 */
export function buildProceduralReverbIR(
  ctx: BaseAudioContext,
  room: ReverbRoomType,
  decaySec: number,
  preDelayMs: number,
  dampingPct: number,
): AudioBuffer {
  const sr = ctx.sampleRate;
  const roomMult =
    room === 'room'
      ? 0.65
      : room === 'studio'
        ? 0.85
        : room === 'plate'
          ? 1.05
          : room === 'hall'
            ? 1.35
            : 1.85;
  const effectiveDecay = Math.max(0.25, Math.min(9.0, decaySec * roomMult));
  const preDelaySamples = Math.round((Math.max(0, Math.min(150, preDelayMs)) / 1000) * sr);
  const tailSamples = Math.round(effectiveDecay * sr);
  const totalLen = Math.max(256, preDelaySamples + tailSamples);
  const ir = ctx.createBuffer(2, totalLen, sr);

  // Deterministic PRNG (Mulberry32) so offline & live IRs match cleanly
  let seed =
    room === 'room'
      ? 1013
      : room === 'studio'
        ? 2027
        : room === 'plate'
          ? 3037
          : room === 'hall'
            ? 4049
            : 5051;
  const nextRand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };

  const dampAlpha = 0.08 + (1 - Math.max(0, Math.min(100, dampingPct)) / 100) * 0.82;

  for (let c = 0; c < 2; c++) {
    const data = ir.getChannelData(c);
    let lpState = 0;
    for (let i = 0; i < tailSamples; i++) {
      const t = i / tailSamples;
      const env = Math.pow(1 - t, 2.65);
      // Early reflection density boost
      const earlyBoost = i < sr * 0.045 ? 1.28 : 1.0;
      const raw = nextRand() * env * earlyBoost;
      lpState = lpState + dampAlpha * (raw - lpState);
      data[preDelaySamples + i] = lpState * 0.6;
    }
  }

  return ir;
}

/**
 * Generates a soft-clipping tube warmth or bitcrushed distortion curve for `WaveShaperNode`.
 */
export function buildWaveshaperCurve(
  warmthPct: number,
  distortionEnabled: boolean,
  distortionDrivePct: number,
  bitcrushDepth: number,
): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const totalDrive =
    (Math.max(0, warmthPct) / 100) * 2.4 +
    (distortionEnabled ? (Math.max(0, distortionDrivePct) / 100) * 14 : 0);
  const crushSteps =
    distortionEnabled && bitcrushDepth < 16
      ? Math.pow(2, Math.max(3, Math.min(15, Math.round(bitcrushDepth))) - 1)
      : 0;

  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    let y = x;
    if (totalDrive > 0.05) {
      const k = 1 + totalDrive;
      y = Math.tanh(x * k) / Math.tanh(k);
    }
    if (crushSteps > 0) {
      y = Math.round(y * crushSteps) / crushSteps;
    }
    curve[i] = Math.max(-1, Math.min(1, y));
  }
  return curve;
}

export interface BuiltAudioGraph {
  input: GainNode;
  output: GainNode;
  updateParams: (params: AudioEditParams, bypassed: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the full professional Audio DSP chain inside any `BaseAudioContext`
 * (`AudioContext` for live monitoring or `OfflineAudioContext` for deterministic export).
 */
export function buildStudioAudioGraph(
  ctx: BaseAudioContext,
  initialParams: AudioEditParams,
  initialBypassed = false,
): BuiltAudioGraph {
  const input = ctx.createGain();
  const output = ctx.createGain();

  // Direct bypass path (for instant glitch-free A/B compare)
  const bypassGain = ctx.createGain();
  const wetChainMasterGain = ctx.createGain();
  input.connect(bypassGain);
  bypassGain.connect(output);

  // 1. Input Cleanup (HPF + LPF)
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.Q.value = 0.707;

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.Q.value = 0.707;

  // 2. Vocal Timbre / Formant Tract Shaper (F1, F2, F3 + Sub-Bass + Air + De-Esser)
  const formantF1 = ctx.createBiquadFilter();
  formantF1.type = 'peaking';
  formantF1.Q.value = 2.0;

  const formantF2 = ctx.createBiquadFilter();
  formantF2.type = 'peaking';
  formantF2.Q.value = 2.2;

  const formantF3 = ctx.createBiquadFilter();
  formantF3.type = 'peaking';
  formantF3.Q.value = 2.4;

  const subBassShelf = ctx.createBiquadFilter();
  subBassShelf.type = 'lowshelf';
  subBassShelf.frequency.value = 95;

  const airShelf = ctx.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 9500;

  const deEsserDip = ctx.createBiquadFilter();
  deEsserDip.type = 'peaking';
  deEsserDip.frequency.value = 6800;
  deEsserDip.Q.value = 3.2;

  // 3. 10-Band Parametric EQ
  const eqFilters = EQ_BAND_FREQUENCIES.map((freq, idx) => {
    const f = ctx.createBiquadFilter();
    f.type = idx === 0 ? 'lowshelf' : idx === EQ_BAND_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
    f.frequency.value = freq;
    f.Q.value = 1.35;
    f.gain.value = 0;
    return f;
  });

  // 4. Tube Warmth / Distortion / Bitcrusher + Lo-Fi bandpass flavor
  const shaper = ctx.createWaveShaper();
  shaper.oversample = '2x';
  const lofiFilterNode = ctx.createBiquadFilter();
  lofiFilterNode.type = 'lowpass';
  lofiFilterNode.frequency.value = 20000;

  // 5. Dynamics Compressor + Makeup Gain
  const compressor = ctx.createDynamicsCompressor();
  const compMakeup = ctx.createGain();

  // 6. Modulation: Chorus (short modulated delay) & Phaser (swept allpass chain)
  const chorusDry = ctx.createGain();
  const chorusWet = ctx.createGain();
  const chorusDelay = ctx.createDelay(0.1);
  chorusDelay.delayTime.value = 0.018;
  const chorusLfo = ctx.createOscillator();
  chorusLfo.type = 'sine';
  chorusLfo.frequency.value = 1.1;
  const chorusLfoGain = ctx.createGain();
  chorusLfoGain.gain.value = 0;
  chorusLfo.connect(chorusLfoGain);
  chorusLfoGain.connect(chorusDelay.delayTime);

  const phaserSum = ctx.createGain();
  const phaserDry = ctx.createGain();
  const phaserWet = ctx.createGain();
  const phaserStages = [0, 1, 2, 3].map((i) => {
    const ap = ctx.createBiquadFilter();
    ap.type = 'allpass';
    ap.frequency.value = 400 + i * 650;
    ap.Q.value = 1.2;
    return ap;
  });
  const phaserLfo = ctx.createOscillator();
  phaserLfo.type = 'sine';
  phaserLfo.frequency.value = 0.6;
  const phaserLfoGain = ctx.createGain();
  phaserLfoGain.gain.value = 0;
  phaserLfo.connect(phaserLfoGain);
  for (const ap of phaserStages) {
    phaserLfoGain.connect(ap.frequency);
  }

  // 7. Stereo Width (Mid-Side matrix) + Pan + 8D Spatial Auto-Pan
  const msSplitter = ctx.createChannelSplitter(2);
  const msMerger = ctx.createChannelMerger(2);
  const lToL = ctx.createGain();
  const rToL = ctx.createGain();
  const lToR = ctx.createGain();
  const rToR = ctx.createGain();

  const panner = ctx.createStereoPanner();
  const spatial8dLfo = ctx.createOscillator();
  spatial8dLfo.type = 'sine';
  spatial8dLfo.frequency.value = 0.16;
  const spatial8dDepth = ctx.createGain();
  spatial8dDepth.gain.value = 0;
  spatial8dLfo.connect(spatial8dDepth);
  spatial8dDepth.connect(panner.pan);

  // 8. Stereo / Ping-Pong Delay
  const delayDry = ctx.createGain();
  const delayWet = ctx.createGain();
  const delayL = ctx.createDelay(2.0);
  const delayR = ctx.createDelay(2.0);
  const delayFbL = ctx.createGain();
  const delayFbR = ctx.createGain();
  const delayMerge = ctx.createChannelMerger(2);
  const delaySum = ctx.createGain();

  // 9. Studio Reverb (ConvolverNode)
  const reverbDry = ctx.createGain();
  const reverbWet = ctx.createGain();
  const convolver = ctx.createConvolver();
  const reverbSum = ctx.createGain();

  // 10. Brickwall Safety Limiter & Master Output Gain
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1.0;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.06;

  // Wire serial core chain
  input.connect(hpf);
  hpf.connect(lpf);
  lpf.connect(formantF1);
  formantF1.connect(formantF2);
  formantF2.connect(formantF3);
  formantF3.connect(subBassShelf);
  subBassShelf.connect(airShelf);
  airShelf.connect(deEsserDip);

  let cursor: AudioNode = deEsserDip;
  for (const eq of eqFilters) {
    cursor.connect(eq);
    cursor = eq;
  }
  cursor.connect(shaper);
  shaper.connect(lofiFilterNode);
  lofiFilterNode.connect(compressor);
  compressor.connect(compMakeup);

  // Chorus parallel
  compMakeup.connect(chorusDry);
  compMakeup.connect(chorusDelay);
  chorusDelay.connect(chorusWet);

  const afterChorus = ctx.createGain();
  chorusDry.connect(afterChorus);
  chorusWet.connect(afterChorus);

  // Phaser parallel
  afterChorus.connect(phaserDry);
  afterChorus.connect(phaserStages[0]);
  phaserStages[0].connect(phaserStages[1]);
  phaserStages[1].connect(phaserStages[2]);
  phaserStages[2].connect(phaserStages[3]);
  phaserStages[3].connect(phaserWet);
  phaserDry.connect(phaserSum);
  phaserWet.connect(phaserSum);

  // Mid-Side Stereo Width matrix
  phaserSum.connect(msSplitter);
  msSplitter.connect(lToL, 0);
  msSplitter.connect(rToL, 1);
  msSplitter.connect(lToR, 0);
  msSplitter.connect(rToR, 1);
  lToL.connect(msMerger, 0, 0);
  rToL.connect(msMerger, 0, 0);
  lToR.connect(msMerger, 0, 1);
  rToR.connect(msMerger, 0, 1);
  msMerger.connect(panner);

  // Delay (Stereo / Ping-Pong feedback loop)
  panner.connect(delayDry);
  panner.connect(delayL);
  delayL.connect(delayFbL);
  delayFbL.connect(delayR);
  delayR.connect(delayFbR);
  delayFbR.connect(delayL);
  delayL.connect(delayMerge, 0, 0);
  delayR.connect(delayMerge, 0, 1);
  delayMerge.connect(delayWet);
  delayDry.connect(delaySum);
  delayWet.connect(delaySum);

  // Reverb parallel
  delaySum.connect(reverbDry);
  delaySum.connect(convolver);
  convolver.connect(reverbWet);
  reverbDry.connect(reverbSum);
  reverbWet.connect(reverbSum);

  // Limiter -> Wet Master -> Output
  reverbSum.connect(limiter);
  limiter.connect(wetChainMasterGain);
  wetChainMasterGain.connect(output);

  // Start LFOs safely
  try {
    chorusLfo.start(0);
    phaserLfo.start(0);
    spatial8dLfo.start(0);
  } catch {
    // ignore if already started
  }

  let lastReverbSignature = '';
  let lastShaperSignature = '';

  const setParam = (param: AudioParam, val: number) => {
    const safeVal = Number.isFinite(val) ? val : 0;
    try {
      param.setTargetAtTime(safeVal, ctx.currentTime, 0.015);
    } catch {
      param.value = safeVal;
    }
  };

  const updateParams = (params: AudioEditParams, bypassed: boolean) => {
    const { fx, pitch } = params;

    // A/B Bypass routing
    const masterGainLinear = Math.pow(10, Math.max(-24, Math.min(12, params.masterGainDb)) / 20);
    setParam(bypassGain.gain, bypassed ? 1 : 0);
    setParam(wetChainMasterGain.gain, bypassed ? 0 : masterGainLinear);

    // HPF / LPF
    setParam(hpf.frequency, fx.hpfEnabled ? Math.max(20, Math.min(500, fx.hpfFreqHz)) : 12);
    setParam(lpf.frequency, fx.lpfEnabled ? Math.max(1200, Math.min(20000, fx.lpfFreqHz)) : 20000);

    // Formant / Vocal Tract Modeling
    const fShift = Math.max(-100, Math.min(100, pitch.formantShift)) / 100; // -1..+1
    const fScale = Math.pow(2, fShift * 0.55);
    setParam(formantF1.frequency, Math.max(180, Math.min(1400, 520 * fScale)));
    setParam(formantF1.gain, Math.abs(fShift) < 0.02 ? 0 : fShift < 0 ? Math.abs(fShift) * 5.5 : -fShift * 3.5);
    setParam(formantF2.frequency, Math.max(700, Math.min(3800, 1550 * fScale)));
    setParam(formantF2.gain, Math.abs(fShift) < 0.02 ? 0 : fShift * 5.2);
    setParam(formantF3.frequency, Math.max(1800, Math.min(6200, 2950 * fScale)));
    setParam(formantF3.gain, Math.abs(fShift) < 0.02 ? 0 : fShift * 4.5);

    // Sub-Bass, Air, De-Esser
    setParam(subBassShelf.gain, (Math.max(0, Math.min(100, pitch.subBass)) / 100) * 10);
    setParam(airShelf.gain, (Math.max(0, Math.min(100, pitch.airPresence)) / 100) * 9.5);
    setParam(deEsserDip.gain, -(Math.max(0, Math.min(100, pitch.deEsser)) / 100) * 9.0);

    // 10-Band EQ
    for (let i = 0; i < eqFilters.length; i++) {
      const db = fx.eqEnabled ? Math.max(-12, Math.min(12, fx.eqBands[i] ?? 0)) : 0;
      setParam(eqFilters[i].gain, db);
    }

    // Warmth / Distortion / Bitcrusher
    const shaperSig = `${Math.round(pitch.warmth)}_${fx.distortionEnabled ? 1 : 0}_${Math.round(fx.distortionDrive)}_${Math.round(fx.bitcrushDepth)}`;
    if (shaperSig !== lastShaperSignature) {
      lastShaperSignature = shaperSig;
      shaper.curve = buildWaveshaperCurve(
        pitch.warmth,
        fx.distortionEnabled,
        fx.distortionDrive,
        fx.bitcrushDepth,
      );
    }
    setParam(lofiFilterNode.frequency, fx.distortionEnabled && fx.lofiFilter ? 3600 : 20000);

    // Compressor
    if (fx.compressorEnabled) {
      setParam(compressor.threshold, Math.max(-50, Math.min(0, fx.compThresholdDb)));
      setParam(compressor.ratio, Math.max(1, Math.min(20, fx.compRatio)));
      setParam(compressor.attack, Math.max(0.001, Math.min(0.2, fx.compAttackMs / 1000)));
      setParam(compressor.release, Math.max(0.03, Math.min(1.0, fx.compReleaseMs / 1000)));
      setParam(compMakeup.gain, Math.pow(10, Math.max(0, Math.min(18, fx.compMakeupDb)) / 20));
    } else {
      setParam(compressor.threshold, 0);
      setParam(compressor.ratio, 1);
      setParam(compMakeup.gain, 1);
    }

    // Chorus
    if (fx.chorusEnabled) {
      const depth = Math.max(0, Math.min(100, fx.chorusDepth)) / 100;
      setParam(chorusDry.gain, 0.78);
      setParam(chorusWet.gain, 0.45 * depth + 0.12);
      setParam(chorusLfoGain.gain, 0.002 + depth * 0.006);
    } else {
      setParam(chorusDry.gain, 1);
      setParam(chorusWet.gain, 0);
      setParam(chorusLfoGain.gain, 0);
    }

    // Phaser
    if (fx.phaserEnabled) {
      setParam(phaserDry.gain, 0.72);
      setParam(phaserWet.gain, 0.58);
      setParam(phaserLfo.frequency, Math.max(0.1, Math.min(5.0, fx.phaserRateHz)));
      setParam(phaserLfoGain.gain, 550);
    } else {
      setParam(phaserDry.gain, 1);
      setParam(phaserWet.gain, 0);
      setParam(phaserLfoGain.gain, 0);
    }

    // Stereo Width (Mid-Side gain matrix: width=0 mono, 100 unity, 200 ultra wide)
    const w = Math.max(0, Math.min(200, fx.stereoWidth)) / 100;
    const same = 0.5 * (1 + w);
    const cross = 0.5 * (1 - w);
    setParam(lToL.gain, same);
    setParam(rToL.gain, cross);
    setParam(lToR.gain, cross);
    setParam(rToR.gain, same);

    // Pan & 8D Spatial Auto-Pan
    const basePan = Math.max(-1, Math.min(1, fx.pan / 100));
    setParam(panner.pan, fx.spatial8dEnabled ? 0 : basePan);
    setParam(spatial8dLfo.frequency, Math.max(0.05, Math.min(1.0, fx.spatial8dSpeedHz)));
    setParam(spatial8dDepth.gain, fx.spatial8dEnabled ? 0.9 : 0);

    // Delay
    if (fx.delayEnabled) {
      const dt = Math.max(0.04, Math.min(1.5, fx.delayTimeMs / 1000));
      const fb = Math.max(0, Math.min(0.85, fx.delayFeedback / 100));
      const mix = Math.max(0, Math.min(1, fx.delayMix / 100));
      setParam(delayL.delayTime, dt);
      setParam(delayR.delayTime, fx.delayPingPong ? dt * 0.75 : dt);
      setParam(delayFbL.gain, fb);
      setParam(delayFbR.gain, fx.delayPingPong ? fb : fb * 0.85);
      setParam(delayDry.gain, 1 - mix * 0.45);
      setParam(delayWet.gain, mix);
    } else {
      setParam(delayDry.gain, 1);
      setParam(delayWet.gain, 0);
      setParam(delayFbL.gain, 0);
      setParam(delayFbR.gain, 0);
    }

    // Reverb
    if (fx.reverbEnabled) {
      const irSig = `${fx.reverbRoom}_${fx.reverbDecaySec.toFixed(1)}_${Math.round(fx.reverbPreDelayMs)}_${Math.round(fx.reverbDamping)}`;
      if (irSig !== lastReverbSignature) {
        lastReverbSignature = irSig;
        convolver.buffer = buildProceduralReverbIR(
          ctx,
          fx.reverbRoom,
          fx.reverbDecaySec,
          fx.reverbPreDelayMs,
          fx.reverbDamping,
        );
      }
      const mix = Math.max(0, Math.min(1, fx.reverbMix / 100));
      setParam(reverbDry.gain, 1 - mix * 0.55);
      setParam(reverbWet.gain, mix);
    } else {
      setParam(reverbDry.gain, 1);
      setParam(reverbWet.gain, 0);
    }

    // Limiter
    setParam(limiter.threshold, fx.limiterEnabled ? -1.0 : 0);
    setParam(limiter.ratio, fx.limiterEnabled ? 20 : 1);
  };

  updateParams(initialParams, initialBypassed);

  const dispose = () => {
    try {
      chorusLfo.stop();
      phaserLfo.stop();
      spatial8dLfo.stop();
    } catch {
      // ignore
    }
    try {
      input.disconnect();
      output.disconnect();
    } catch {
      // ignore
    }
  };

  return { input, output, updateParams, dispose };
}
