/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure deterministic motion, keyframe, 2D object-track, parallax, and transition math.
 * Zero eval() — purely mathematical easing and interpolation over declarative JSON specs.
 */

import type {
  ClipTransform,
  EasingType,
  MotionKeyframe,
  ObjectTrackPath,
  TransitionRecipe,
  VidProjectState,
} from './vidEdit.types';

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function evaluateEasing(
  rawT: number,
  easing: EasingType = 'linear',
  springStiffness?: number,
  springDamping?: number,
): number {
  const t = clamp01(rawT);
  switch (easing) {
    case 'linear':
      return t;
    case 'easeInOut':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'spring': {
      // Underdamped spring curve hitting 1 cleanly
      if (t === 0 || t === 1) return t;
      const damp = Math.max(3, Math.min(20, (springDamping ?? 16) / 2.4));
      const freq = Math.max(2.0, Math.min(7.5, Math.sqrt(springStiffness ?? 180) * 0.26));
      const decay = Math.exp(-damp * t);
      return 1 - decay * Math.cos(t * Math.PI * freq);
    }
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (t < 1 / d1) {
        return n1 * t * t;
      }
      if (t < 2 / d1) {
        const u = t - 1.5 / d1;
        return n1 * u * u + 0.75;
      }
      if (t < 2.5 / d1) {
        const u = t - 2.25 / d1;
        return n1 * u * u + 0.9375;
      }
      const u = t - 2.625 / d1;
      return n1 * u * u + 0.984375;
    }
    case 'elastic': {
      if (t === 0 || t === 1) return t;
      const c4 = (2 * Math.PI) / 3;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    }
    default:
      return t;
  }
}

export interface InterpolatedTransform extends ClipTransform {
  blur: number;
  skewX: number;
}

export function interpolateKeyframes(
  keyframes: MotionKeyframe[],
  localTimeSec: number,
  base: ClipTransform,
  clipDurationSec = 4,
): InterpolatedTransform {
  const fallback: InterpolatedTransform = { ...base, blur: 0, skewX: 0 };
  if (!keyframes || keyframes.length === 0) return fallback;

  const dur = Math.max(0.1, clipDurationSec);
  const resolvedList = keyframes
    .map((kf) => ({
      ...kf,
      resolvedT: kf.tNorm !== undefined ? clamp01(kf.tNorm) * dur : kf.tSec,
    }))
    .sort((a, b) => a.resolvedT - b.resolvedT);

  const first = resolvedList[0];
  const last = resolvedList[resolvedList.length - 1];

  const resolveKf = (kf: MotionKeyframe): InterpolatedTransform => ({
    x: kf.x ?? base.x,
    y: kf.y ?? base.y,
    scale: kf.scale ?? base.scale,
    rotation: kf.rotation ?? base.rotation,
    opacity: kf.opacity ?? base.opacity,
    parallaxDepth: base.parallaxDepth,
    blur: kf.blur ?? 0,
    skewX: kf.skewX ?? 0,
  });

  if (localTimeSec <= first.resolvedT) return resolveKf(first);
  if (localTimeSec >= last.resolvedT) return resolveKf(last);

  for (let i = 0; i < resolvedList.length - 1; i++) {
    const a = resolvedList[i];
    const b = resolvedList[i + 1];
    if (localTimeSec >= a.resolvedT && localTimeSec <= b.resolvedT) {
      const span = Math.max(1e-5, b.resolvedT - a.resolvedT);
      const rawT = (localTimeSec - a.resolvedT) / span;
      const easedT = evaluateEasing(
        rawT,
        b.easing ?? a.easing ?? 'easeInOut',
        b.springStiffness ?? a.springStiffness,
        b.springDamping ?? a.springDamping,
      );
      const ra = resolveKf(a);
      const rb = resolveKf(b);
      return {
        x: lerp(ra.x, rb.x, easedT),
        y: lerp(ra.y, rb.y, easedT),
        scale: lerp(ra.scale, rb.scale, easedT),
        rotation: lerp(ra.rotation, rb.rotation, easedT),
        opacity: clamp01(lerp(ra.opacity, rb.opacity, easedT)),
        parallaxDepth: base.parallaxDepth,
        blur: Math.max(0, lerp(ra.blur, rb.blur, easedT)),
        skewX: lerp(ra.skewX, rb.skewX, easedT),
      };
    }
  }

  return resolveKf(last);
}

export interface InterpolatedTrackPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  scale: number;
  confidence: number;
}

export function interpolateTrackPoint(
  track: ObjectTrackPath | undefined,
  timelineSec: number,
): InterpolatedTrackPoint | null {
  if (!track || track.samples.length === 0) return null;
  const samples = track.samples;
  if (timelineSec <= samples[0].tSec) {
    const s = samples[0];
    return { x: s.x, y: s.y, scale: s.scale, confidence: s.confidence };
  }
  const last = samples[samples.length - 1];
  if (timelineSec >= last.tSec) {
    return { x: last.x, y: last.y, scale: last.scale, confidence: last.confidence };
  }

  // Binary search for bracketing samples
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].tSec <= timelineSec) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(1e-5, b.tSec - a.tSec);
  const t = clamp01((timelineSec - a.tSec) / span);
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    scale: lerp(a.scale, b.scale, t),
    confidence: lerp(a.confidence, b.confidence, t),
  };
}

export interface TransitionFrameState {
  opacityMul: number;
  offsetX: number; // normalized (-1..1)
  offsetY: number; // normalized (-1..1)
  scaleMul: number;
  flashAlpha: number; // 0..1 flash overlay
  flashColor: string;
  rgbSplitBoost: number; // 0..1
  blurBoost: number; // px
}

function applySingleTransition(
  recipe: TransitionRecipe,
  progress: number, // 0 = edge (invisible/transitioned), 1 = settled
  isOut: boolean,
): TransitionFrameState {
  const p = clamp01(progress);
  const easedP = recipe.easing ? evaluateEasing(p, recipe.easing) : p;
  const inv = 1 - p;
  const dir = recipe.direction ?? 'left';
  const signX = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  const signY = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  const customRgb = recipe.rgbSplit ? inv * recipe.rgbSplit : 0;
  const flashColor = recipe.flashColor || '#ffffff';

  switch (recipe.type) {
    case 'fade':
      return {
        opacityMul: clamp01(easedP),
        offsetX: 0,
        offsetY: 0,
        scaleMul: 1,
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: customRgb,
        blurBoost: 0,
      };
    case 'zoom':
      return {
        opacityMul: clamp01(p),
        offsetX: 0,
        offsetY: 0,
        scaleMul: isOut ? lerp(1.35, 1, easedP) : lerp(0.75, 1, easedP),
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: customRgb,
        blurBoost: inv * 4,
      };
    case 'slide': {
      const eased = evaluateEasing(p, recipe.easing ?? 'easeInOut');
      const rem = 1 - eased;
      return {
        opacityMul: 1,
        offsetX: (signX || (isOut ? -1 : 1)) * rem,
        offsetY: signY * rem,
        scaleMul: 1,
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: customRgb,
        blurBoost: 0,
      };
    }
    case 'whip_pan': {
      const eased = evaluateEasing(p, recipe.easing ?? 'easeInOut');
      const rem = 1 - eased;
      return {
        opacityMul: clamp01(p * 1.4),
        offsetX: (signX || 1) * rem * 1.15,
        offsetY: signY * rem * 1.15,
        scaleMul: 1 + rem * 0.08,
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: Math.max(customRgb, rem * 0.25),
        blurBoost: rem * 18,
      };
    }
    case 'flash':
      return {
        opacityMul: 1,
        offsetX: 0,
        offsetY: 0,
        scaleMul: 1,
        flashAlpha: Math.pow(inv, 1.5) * 0.92,
        flashColor,
        rgbSplitBoost: customRgb,
        blurBoost: inv * 3,
      };
    case 'glitch_rgb':
      return {
        opacityMul: clamp01(p * 1.3),
        offsetX: Math.sin(inv * 28) * inv * 0.04,
        offsetY: Math.cos(inv * 22) * inv * 0.02,
        scaleMul: 1 + inv * 0.04,
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: Math.max(customRgb, inv * 0.9),
        blurBoost: 0,
      };
    case 'blur_dissolve':
      return {
        opacityMul: clamp01(easedP),
        offsetX: 0,
        offsetY: 0,
        scaleMul: lerp(1.06, 1, easedP),
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: customRgb,
        blurBoost: inv * 20,
      };
    case 'none':
    default:
      return {
        opacityMul: 1,
        offsetX: 0,
        offsetY: 0,
        scaleMul: 1,
        flashAlpha: 0,
        flashColor,
        rgbSplitBoost: 0,
        blurBoost: 0,
      };
  }
}

export function computeTransitionEffect(
  transitionIn: TransitionRecipe,
  transitionOut: TransitionRecipe,
  localTimeSec: number,
  clipDurationSec: number,
): TransitionFrameState {
  const result: TransitionFrameState = {
    opacityMul: 1,
    offsetX: 0,
    offsetY: 0,
    scaleMul: 1,
    flashAlpha: 0,
    flashColor: '#ffffff',
    rgbSplitBoost: 0,
    blurBoost: 0,
  };

  if (transitionIn.type !== 'none' && transitionIn.durationSec > 0) {
    const dur = Math.min(clipDurationSec * 0.5, transitionIn.durationSec);
    if (localTimeSec < dur) {
      const s = applySingleTransition(transitionIn, localTimeSec / Math.max(1e-4, dur), false);
      result.opacityMul *= s.opacityMul;
      result.offsetX += s.offsetX;
      result.offsetY += s.offsetY;
      result.scaleMul *= s.scaleMul;
      if (s.flashAlpha >= result.flashAlpha) {
        result.flashAlpha = s.flashAlpha;
        result.flashColor = s.flashColor;
      }
      result.rgbSplitBoost = Math.max(result.rgbSplitBoost, s.rgbSplitBoost);
      result.blurBoost += s.blurBoost;
    }
  }

  if (transitionOut.type !== 'none' && transitionOut.durationSec > 0) {
    const dur = Math.min(clipDurationSec * 0.5, transitionOut.durationSec);
    const remaining = clipDurationSec - localTimeSec;
    if (remaining < dur) {
      const s = applySingleTransition(transitionOut, remaining / Math.max(1e-4, dur), true);
      result.opacityMul *= s.opacityMul;
      result.offsetX += s.offsetX;
      result.offsetY += s.offsetY;
      result.scaleMul *= s.scaleMul;
      if (s.flashAlpha >= result.flashAlpha) {
        result.flashAlpha = s.flashAlpha;
        result.flashColor = s.flashColor;
      }
      result.rgbSplitBoost = Math.max(result.rgbSplitBoost, s.rgbSplitBoost);
      result.blurBoost += s.blurBoost;
    }
  }

  return result;
}

/**
 * 2.5D depth parallax offset: background (depth < 0.5) moves slower while
 * foreground cutouts (depth > 0.5) drift more prominently across clip lifetime.
 */
export function computeParallaxOffset(
  localTimeSec: number,
  clipDurationSec: number,
  parallaxDepth: number,
): { offsetX: number; offsetY: number; scaleBoost: number } {
  if (!parallaxDepth || Math.abs(parallaxDepth) < 1e-4) {
    return { offsetX: 0, offsetY: 0, scaleBoost: 1 };
  }
  const progress = clamp01(localTimeSec / Math.max(0.1, clipDurationSec));
  const centered = progress - 0.5; // -0.5 .. +0.5
  return {
    offsetX: centered * parallaxDepth * 0.09,
    offsetY: Math.sin(progress * Math.PI) * parallaxDepth * 0.025,
    scaleBoost: 1 + progress * Math.abs(parallaxDepth) * 0.08,
  };
}

export function computeProjectDuration(project: VidProjectState): number {
  let maxEnd = 0;
  for (const clip of project.mediaClips) {
    maxEnd = Math.max(maxEnd, clip.startSec + clip.durationSec);
  }
  for (const clip of project.audioClips) {
    maxEnd = Math.max(maxEnd, clip.startSec + clip.durationSec);
  }
  for (const clip of project.overlayClips) {
    maxEnd = Math.max(maxEnd, clip.startSec + clip.durationSec);
  }
  return Math.max(5, Math.ceil(maxEnd * 10) / 10);
}
