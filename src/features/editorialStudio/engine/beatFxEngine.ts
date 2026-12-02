import type { BeatMethod, StyleRenderContext } from '../types/editorial.types';
import { clampNum, hexToRgb, normalizeHex } from '../utils/colorStudio';
import { getCoverWithOverlayCanvas } from './coverOverlaysAndFrames';

export interface BeatPresetSpec {
  id: string;
  label: string;
  method: BeatMethod;
  zoomMode: 'unit' | 'cover' | 'pulse' | 'kick' | 'ambient' | 'off';
  sensitivity: number;
  zoomStrength: number; // 0..0.35
  colorPulse: number; // 0..1
  glowStrength: number; // 0..1
  shakeStrength: number; // 0..1
  threshold: number; // 0..0.65
  punch: number; // 0.5..2.5
  smooth: number; // 0..0.92
}

export const BEAT_FX_PRESETS: Record<string, BeatPresetSpec> = {
  whisper: {
    id: 'whisper',
    label: 'همس ناعم',
    method: 'full',
    zoomMode: 'unit',
    sensitivity: 0.35,
    zoomStrength: 0.04,
    colorPulse: 0.12,
    glowStrength: 0.14,
    shakeStrength: 0.0,
    threshold: 0.16,
    punch: 1.15,
    smooth: 0.58,
  },
  subtle: {
    id: 'subtle',
    label: 'تحريري لطيف',
    method: 'bass',
    zoomMode: 'unit',
    sensitivity: 0.65,
    zoomStrength: 0.07,
    colorPulse: 0.22,
    glowStrength: 0.22,
    shakeStrength: 0.0,
    threshold: 0.14,
    punch: 1.2,
    smooth: 0.46,
  },
  balanced: {
    id: 'balanced',
    label: 'متوازن (قياسي)',
    method: 'bass',
    zoomMode: 'unit',
    sensitivity: 1.0,
    zoomStrength: 0.1,
    colorPulse: 0.35,
    glowStrength: 0.3,
    shakeStrength: 0.0,
    threshold: 0.1,
    punch: 1.25,
    smooth: 0.38,
  },
  bass_punch: {
    id: 'bass_punch',
    label: 'لكمة باس قوية',
    method: 'bass',
    zoomMode: 'unit',
    sensitivity: 1.45,
    zoomStrength: 0.15,
    colorPulse: 0.48,
    glowStrength: 0.46,
    shakeStrength: 0.18,
    threshold: 0.14,
    punch: 1.55,
    smooth: 0.26,
  },
  inner_zoom: {
    id: 'inner_zoom',
    label: 'زوم داخلي للغلاف',
    method: 'bass',
    zoomMode: 'cover',
    sensitivity: 1.25,
    zoomStrength: 0.16,
    colorPulse: 0.4,
    glowStrength: 0.34,
    shakeStrength: 0.0,
    threshold: 0.12,
    punch: 1.35,
    smooth: 0.34,
  },
  aura_glow: {
    id: 'aura_glow',
    label: 'هالة مضيئة',
    method: 'full',
    zoomMode: 'pulse',
    sensitivity: 1.15,
    zoomStrength: 0.09,
    colorPulse: 0.55,
    glowStrength: 0.82,
    shakeStrength: 0.0,
    threshold: 0.08,
    punch: 1.15,
    smooth: 0.48,
  },
  extreme: {
    id: 'extreme',
    label: 'أقصى طاقة',
    method: 'kick',
    zoomMode: 'kick',
    sensitivity: 2.0,
    zoomStrength: 0.24,
    colorPulse: 0.78,
    glowStrength: 0.88,
    shakeStrength: 0.45,
    threshold: 0.1,
    punch: 1.65,
    smooth: 0.2,
  },
};

export interface BeatSampleState {
  active: boolean;
  energy: number;
  eff: number;
  unitScale: number;
  innerZoom: number;
  brightMul: number;
  satMul: number;
  glowStrength: number;
  dxPx: number;
  dyPx: number;
}

export interface StyleAudioReactive {
  hasAudio: boolean;
  bass: number;
  rms: number;
  onset: number;
  flux: number;
  pulse: number;
  energy: number;
  onBeat: boolean;
  sampleAt: (dtSec: number) => number;
}

export interface BeatAuraSprite {
  cv: HTMLCanvasElement;
  ox: number;
  oy: number;
  side: number;
}

function smoothstepLocal(e0: number, e1: number, x: number): number {
  if (e1 <= e0) return x >= e1 ? 1.0 : 0.0;
  const u = clampNum((x - e0) / (e1 - e0), 0.0, 1.0);
  return u * u * (3.0 - 2.0 * u);
}

function computeRhythmicFallback(params: StyleRenderContext): {
  bass: number;
  mid: number;
  high: number;
  rms: number;
  onset: number;
  flux: number;
  vocalEnv: number;
} {
  const tt = Math.max(0.0, params.timeSec || 0.0);
  let wordHit = 0.0;
  let vocalEnv = 0.0;
  const cues = params.lines || [];

  for (let ci = 0; ci < cues.length; ci++) {
    const c = cues[ci];
    if (tt < c.start - 0.05 || tt > c.end + 0.22) continue;
    const env =
      smoothstepLocal(c.start - 0.04, c.start + 0.06, tt) *
      (1.0 - smoothstepLocal(c.end - 0.04, c.end + 0.18, tt));
    if (env > vocalEnv) vocalEnv = env;

    const words = c.words && c.words.length ? c.words : null;
    if (words) {
      for (let wi = 0; wi < words.length; wi++) {
        const dt = tt - Number(words[wi].start ?? c.start);
        if (dt >= 0 && dt < 0.24) {
          wordHit = Math.max(wordHit, Math.exp(-dt * 14.0));
        }
      }
    } else {
      const dt = tt - Number(c.start);
      if (dt >= 0 && dt < 0.28) {
        wordHit = Math.max(wordHit, Math.exp(-dt * 11.0));
      }
    }
  }

  const beatPhase = (tt * 2.06) % 1.0; // ~123.6 BPM synthetic groove
  const kick = Math.exp(-beatPhase * 6.5) * (0.42 + 0.58 * vocalEnv);
  const bass = clampNum(kick * 0.72 + wordHit * 0.42, 0.0, 1.0);
  const onset = clampNum(Math.max(wordHit * 0.92, kick * 0.55), 0.0, 1.0);
  const rms = clampNum(0.18 + 0.56 * vocalEnv + 0.24 * kick, 0.0, 1.0);
  const flux = clampNum(0.14 + 0.48 * wordHit + 0.28 * Math.abs(Math.sin(tt * 9.5)) * vocalEnv, 0.0, 1.0);
  const mid = clampNum(0.22 + 0.58 * vocalEnv + 0.22 * wordHit, 0.0, 1.0);
  const high = clampNum(0.14 + 0.45 * flux, 0.0, 1.0);
  return { bass, mid, high, rms, onset, flux, vocalEnv };
}

export function sampleBeatState(params: StyleRenderContext): BeatSampleState {
  const neutral: BeatSampleState = {
    active: false,
    energy: 0,
    eff: 0,
    unitScale: 1.0,
    innerZoom: 1.0,
    brightMul: 1.0,
    satMul: 1.0,
    glowStrength: 0.0,
    dxPx: 0.0,
    dyPx: 0.0,
  };
  const bfx = params.config.beatFx;
  if (!bfx || !bfx.enabled || bfx.zoomMode === 'off') return neutral;

  const ae = params.audioEnergy;
  const hasLiveAudio = ae && (ae.rms > 0.003 || ae.bass > 0.003 || ae.beatPulse > 0.003);
  const fb = hasLiveAudio ? null : computeRhythmicFallback(params);

  let raw = 0.0;
  const method = bfx.method || 'bass';
  if (hasLiveAudio) {
    if (method === 'bass') raw = ae.bass;
    else if (method === 'kick') raw = Math.max(ae.beatPulse, ae.bass * 0.92);
    else if (method === 'mid' || method === 'vocal') raw = ae.mid;
    else if (method === 'treble') raw = ae.high;
    else raw = ae.rms;
  } else if (fb) {
    if (method === 'bass') raw = fb.bass;
    else if (method === 'kick') raw = fb.onset;
    else if (method === 'mid' || method === 'vocal') raw = fb.mid;
    else if (method === 'treble') raw = fb.high;
    else raw = fb.rms;
  }

  const thr = clampNum(bfx.threshold ?? 0.1, 0.0, 0.65);
  const punch = clampNum(bfx.punch ?? 1.25, 0.5, 2.5);
  const smooth = clampNum(bfx.smooth ?? 0.38, 0.0, 0.92);
  const denom = Math.max(0.05, 1.0 - thr);
  let gated = clampNum((raw - thr) / denom, 0.0, 1.0);
  if (Math.abs(punch - 1.0) > 1e-3 && gated > 0) {
    gated = Math.pow(gated, punch);
  }

  // Per-instance attack/release smoothing stored in runtimeCache
  let e = gated;
  if (smooth > 0.005) {
    const prevObj = params.runtimeCache.get('beat:smoothState') as { t: number; val: number } | undefined;
    if (prevObj && Math.abs(params.timeSec - prevObj.t) < 0.25) {
      const atkA = 1.0 - smooth * 0.45;
      const relA = 1.0 - smooth * 0.9;
      const a = gated > prevObj.val ? atkA : relA;
      e = prevObj.val + a * (gated - prevObj.val);
    }
    params.runtimeCache.set('beat:smoothState', { t: params.timeSec, val: e });
  }
  e = clampNum(e, 0.0, 1.0);

  const master = clampNum(bfx.sensitivity ?? 1.0, 0.05, 2.5);
  const zoomAmt = clampNum(bfx.zoomStrength ?? 0.1, 0.0, 0.35);
  const zoomMode = bfx.zoomMode || 'unit';
  const colorPulse = clampNum(bfx.colorPulse ?? 0.35, 0.0, 1.0);
  const glowAmt = clampNum(bfx.glowStrength ?? 0.3, 0.0, 1.0);
  const shakeAmt = clampNum(bfx.shakeStrength ?? 0.0, 0.0, 1.0);

  const zoomDelta = Math.min(0.48, e * zoomAmt * master);
  let unitScale = 1.0;
  let innerZoom = 1.0;
  if (zoomMode === 'cover') {
    innerZoom = 1.0 + zoomDelta;
  } else if (zoomMode === 'pulse' || zoomMode === 'kick') {
    unitScale = 1.0 + zoomDelta * 0.58;
    innerZoom = 1.0 + zoomDelta * 0.58;
  } else if (zoomMode === 'ambient') {
    unitScale = 1.0 + zoomDelta * 0.35;
  } else {
    unitScale = 1.0 + zoomDelta;
  }

  const brightMul = 1.0 + Math.min(0.45, e * colorPulse * master * 0.24);
  const satMul = 1.0 + Math.min(0.75, e * colorPulse * master * 0.38);
  const glowStrength = Math.min(1.65, e * glowAmt * master * 1.15);

  let dxPx = 0.0;
  let dyPx = 0.0;
  if (shakeAmt > 0.002 && e > 0.12) {
    const shakeGate = (e - 0.12) / 0.88;
    const ampPx =
      Math.max(1, params.height || 540) *
      0.014 *
      shakeAmt *
      Math.min(1.8, e * master) *
      shakeGate;
    dxPx = ampPx * Math.sin(params.timeSec * 47.0 + 0.7);
    dyPx = ampPx * Math.cos(params.timeSec * 53.0 + 1.9);
  }

  return {
    active: true,
    energy: e,
    eff: e * master,
    unitScale,
    innerZoom,
    brightMul,
    satMul,
    glowStrength,
    dxPx,
    dyPx,
  };
}

export function sampleStyleAudioReactive(params: StyleRenderContext): StyleAudioReactive {
  const tt = Math.max(0.0, params.timeSec || 0.0);
  const bfx = params.config.beatFx;
  const gain =
    bfx && bfx.enabled ? clampNum(bfx.sensitivity ?? 1.0, 0.15, 2.4) : 1.0;

  const ae = params.audioEnergy;
  const hasAudio = Boolean(ae && (ae.rms > 0.002 || ae.bass > 0.002 || ae.beatPulse > 0.002));

  if (hasAudio) {
    const bass = clampNum(Math.pow(Math.max(0, (ae.bass - 0.06) / 0.94), 1.18) * gain, 0.0, 1.35);
    const rms = clampNum(ae.rms * (0.85 + 0.15 * gain), 0.0, 1.25);
    const onset = clampNum(Math.pow(Math.max(0, (ae.beatPulse - 0.08) / 0.92), 1.15) * gain, 0.0, 1.35);
    const flux = clampNum(Math.max(ae.high, Math.abs(ae.mid - ae.bass)) * gain, 0.0, 1.25);
    const pulse = clampNum(Math.max(bass * 0.88, onset * 0.95, bass * 0.55 + flux * 0.45), 0.0, 1.25);
    const energy = clampNum(rms * 0.62 + pulse * 0.38, 0.0, 1.25);
    const onBeat = Boolean(pulse > 0.52 || onset > 0.48);

    return {
      hasAudio: true,
      bass,
      rms,
      onset,
      flux,
      pulse,
      energy,
      onBeat,
      sampleAt: (dtSec: number) => {
        const ts = Math.max(0.0, tt + dtSec);
        const mod = 0.72 + 0.28 * Math.sin(ts * 12.8 + dtSec * 4.5);
        return clampNum((rms * 0.52 + flux * 0.3 + bass * 0.18) * mod * gain, 0.0, 1.25);
      },
    };
  }

  const fb = computeRhythmicFallback(params);
  const bass = clampNum(fb.bass * gain, 0.0, 1.15);
  const onset = clampNum(fb.onset * gain, 0.0, 1.15);
  const rms = clampNum(fb.rms * gain, 0.0, 1.1);
  const flux = clampNum(fb.flux * gain, 0.0, 1.1);
  const pulse = clampNum(Math.max(bass, onset * 0.9), 0.0, 1.15);
  const energy = clampNum(rms * 0.62 + pulse * 0.38, 0.0, 1.15);
  const onBeat = Boolean(pulse > 0.52 || onset > 0.48);

  return {
    hasAudio: false,
    bass,
    rms,
    onset,
    flux,
    pulse,
    energy,
    onBeat,
    sampleAt: (dtSec: number) => {
      const ts = Math.max(0.0, tt + dtSec);
      const bp = (ts * 2.06) % 1.0;
      return clampNum((0.2 + 0.52 * fb.vocalEnv + 0.28 * Math.exp(-bp * 6.0)) * gain, 0.0, 1.1);
    },
  };
}

export function getBeatAuraSprite(
  sidePx: number,
  tintHex: string,
  S: number,
  runtimeCache: Map<string, unknown>
): BeatAuraSprite {
  let cache = runtimeCache.get('beat:auraCache') as Map<string, BeatAuraSprite> | undefined;
  if (!cache) {
    cache = new Map();
    runtimeCache.set('beat:auraCache', cache);
  }

  const side = Math.max(16, Math.round(sidePx / 4) * 4);
  const hex = normalizeHex(tintHex, '#D6B882');
  const key = `${side}|${hex}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const rgb = hexToRgb(hex);
  const pad = Math.max(28, Math.round(side * 0.24));
  const tw = side + pad * 2;
  const th = side + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = tw;
  cv.height = th;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const off = tw + 400;
    const inset = Math.max(2, Math.round(4 * S));
    ctx.save();
    ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.62)`;
    ctx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},0.75)`;
    ctx.shadowBlur = Math.max(14, side * 0.14);
    ctx.shadowOffsetX = -off;
    ctx.shadowOffsetY = 0;
    ctx.fillRect(pad - inset + off, pad - inset, side + inset * 2, side + inset * 2);
    ctx.restore();
  }

  const entry: BeatAuraSprite = { cv, ox: pad + side * 0.5, oy: pad + side * 0.5, side };
  cache.set(key, entry);
  if (cache.size > 24) {
    const fk = cache.keys().next().value;
    if (fk !== undefined) cache.delete(fk);
  }
  return entry;
}

export function getCoverBeatCompositeCanvas(
  coverSrc: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
  side: number,
  params: StyleRenderContext,
  beat: BeatSampleState
): HTMLCanvasElement | HTMLImageElement | HTMLVideoElement {
  const needsInner = Boolean(beat && beat.active && beat.innerZoom > 1.001);
  const needsGrade = Boolean(beat && beat.active && (beat.brightMul > 1.002 || beat.satMul > 1.002));
  if (!needsInner && !needsGrade) {
    return getCoverWithOverlayCanvas(coverSrc, side, params);
  }

  const sPx = Math.max(16, Math.round(side));
  let bcv = params.runtimeCache.get('beat:coverGradeCv') as HTMLCanvasElement | undefined;
  if (!bcv) {
    bcv = document.createElement('canvas');
    params.runtimeCache.set('beat:coverGradeCv', bcv);
  }
  if (bcv.width !== sPx || bcv.height !== sPx) {
    bcv.width = sPx;
    bcv.height = sPx;
  }
  const bctx = bcv.getContext('2d');
  if (!bctx) return coverSrc;

  const sw =
    coverSrc instanceof HTMLImageElement
      ? coverSrc.naturalWidth || coverSrc.width || sPx
      : coverSrc instanceof HTMLVideoElement
      ? coverSrc.videoWidth || sPx
      : coverSrc.width || sPx;
  const sh =
    coverSrc instanceof HTMLImageElement
      ? coverSrc.naturalHeight || coverSrc.height || sPx
      : coverSrc instanceof HTMLVideoElement
      ? coverSrc.videoHeight || sPx
      : coverSrc.height || sPx;

  const z = needsInner ? Math.min(1.85, beat.innerZoom) : 1.0;
  const cw = sw / z;
  const ch = sh / z;
  const sx = (sw - cw) * 0.5;
  const sy = (sh - ch) * 0.5;

  const cov = params.config.cover;
  const hasActiveOv = Boolean(
    cov.overlayId && cov.overlayId !== 'none' && cov.overlayOpacity > 0.005 && params.overlayImage
  );

  bctx.save();
  bctx.globalCompositeOperation = 'source-over';
  bctx.globalAlpha = 1.0;
  bctx.clearRect(0, 0, sPx, sPx);
  if (needsGrade && !hasActiveOv) {
    bctx.filter = `brightness(${beat.brightMul.toFixed(3)}) saturate(${beat.satMul.toFixed(3)})`;
  }
  bctx.drawImage(coverSrc, sx, sy, cw, ch, 0, 0, sPx, sPx);
  bctx.restore();

  if (!hasActiveOv) return bcv;

  const withOv = getCoverWithOverlayCanvas(bcv, sPx, params);
  if (!needsGrade) return withOv;
  if (withOv === bcv) {
    bctx.save();
    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = 1.0;
    bctx.clearRect(0, 0, sPx, sPx);
    bctx.filter = `brightness(${beat.brightMul.toFixed(3)}) saturate(${beat.satMul.toFixed(3)})`;
    bctx.drawImage(coverSrc, sx, sy, cw, ch, 0, 0, sPx, sPx);
    bctx.restore();
    return bcv;
  }

  bctx.save();
  bctx.globalCompositeOperation = 'source-over';
  bctx.globalAlpha = 1.0;
  bctx.clearRect(0, 0, sPx, sPx);
  bctx.filter = `brightness(${beat.brightMul.toFixed(3)}) saturate(${beat.satMul.toFixed(3)})`;
  bctx.drawImage(withOv, 0, 0, sPx, sPx);
  bctx.restore();
  return bcv;
}
