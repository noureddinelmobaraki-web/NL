/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.0 Submerged Dual-Layer Silent Hill volumetric fog WebGL1 GLSL ES 1.00 shaders,
 * custom backdrop media blending (uHasMedia), default cinema config, concierge
 * state modifiers, and device-tier detection.
 */

import type { ElohimStageState } from './elohimTypes';

export type FogDeviceTier = 'high' | 'low' | 'reduced';

export interface ElohimFogConfig {
  readonly backDensity: number;
  readonly frontDensity: number;
  readonly lightGlow: number;
  readonly lightWrap: number;
  readonly speed: number;
}

export interface FogStateModifier {
  readonly backDensityMul: number;
  readonly frontDensityMul: number;
  readonly lightGlowMul: number;
  readonly lightWrapMul: number;
  readonly speedMul: number;
  readonly pulseAmp: number;
  readonly pulseHz: number;
  readonly faceClearScale: number;
}

interface NavigatorWithDeviceMemory extends Navigator {
  readonly deviceMemory?: number;
  readonly connection?: { readonly saveData?: boolean };
}

export const ELOHIM_FOG_DEFAULT: Readonly<ElohimFogConfig> = {
  backDensity: 1.18,
  frontDensity: 1.24,
  lightGlow: 1.15,
  lightWrap: 1.38,
  speed: 1.00,
};

export const FOG_STATE_MODIFIERS: Readonly<Record<ElohimStageState, FogStateModifier>> = {
  idle: { backDensityMul: 1.00, frontDensityMul: 1.00, lightGlowMul: 1.00, lightWrapMul: 1.00, speedMul: 1.00, pulseAmp: 0.03, pulseHz: 0.22, faceClearScale: 1.00 },
  listening: { backDensityMul: 0.94, frontDensityMul: 0.86, lightGlowMul: 1.08, lightWrapMul: 1.08, speedMul: 0.88, pulseAmp: 0.04, pulseHz: 0.35, faceClearScale: 1.18 },
  thinking: { backDensityMul: 1.14, frontDensityMul: 1.10, lightGlowMul: 0.94, lightWrapMul: 1.02, speedMul: 1.30, pulseAmp: 0.05, pulseHz: 0.45, faceClearScale: 1.02 },
  speaking: { backDensityMul: 1.05, frontDensityMul: 0.92, lightGlowMul: 1.24, lightWrapMul: 1.22, speedMul: 1.10, pulseAmp: 0.14, pulseHz: 1.35, faceClearScale: 1.14 },
};

export const FOG_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Sine-free Dave Hoskins hash12 avoids precision divergence across Mali, Adreno, and iOS GPUs.
const FOG_NOISE_LIB = `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);
float fbm4(vec2 p) {
  float s = 0.0; float a = 0.5;
#ifdef LOW_TIER
  for (int i = 0; i < 2; i++) { s += a * vnoise(p); p = ROT * p * 2.04 + vec2(19.3, 37.1); a *= 0.5; }
  return s * 1.25;
#else
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = ROT * p * 2.04 + vec2(19.3, 37.1); a *= 0.5; }
  return s;
#endif
}
float warpedFog(vec2 p, float t) {
  vec2 q = vec2(fbm4(p + vec2(t * 0.06, t * 0.02)), fbm4(p + vec2(5.2, 1.3) + vec2(-t * 0.05, t * 0.03)));
#ifdef LOW_TIER
  return fbm4(p + 1.95 * q + vec2(1.7, 9.2) + vec2(t * 0.08, -t * 0.02));
#else
  vec2 r = vec2(
    fbm4(p + 2.2 * q + vec2(1.7, 9.2) + vec2(t * 0.09, -t * 0.02)),
    fbm4(p + 2.2 * q + vec2(8.3, 2.8) + vec2(-t * 0.07, t * 0.04))
  );
  return fbm4(p + 1.85 * r);
#endif
}`;

export const FOG_BACK_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform float uDensity;
uniform float uLight;
uniform float uRayBoost;
uniform float uHasMedia;
${FOG_NOISE_LIB}
void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec3 baseCol = mix(vec3(0.012, 0.020, 0.017), vec3(0.026, 0.048, 0.039), smoothstep(0.95, 0.15, length(p)));
  vec2 dL = (uv - vec2(0.50, 0.54)) * vec2(aspect, 1.0);
  float distL = length(dL);
  float cloudFar = smoothstep(0.28, 0.82, warpedFog(p * 1.55 + vec2(uTime * 0.035, 0.0), uTime * 0.75));
  float cloudNear = smoothstep(0.32, 0.86, warpedFog(p * 2.35 + vec2(-uTime * 0.055, uTime * 0.015), uTime * 1.05));
  float angle = atan(dL.y, dL.x);
  float rays = 0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.25) * cos(angle * 4.0 - uTime * 0.18);
  float rayMask = exp(-distL * 2.8) * (0.72 + 0.28 * rays) * max(0.0, uRayBoost);
  float coreGlow = exp(-distL * distL * 5.2) * uLight;
  float wideGlow = exp(-distL * distL * 1.65) * uLight;
  vec3 fogDarkCol = vec3(0.045, 0.092, 0.074);
  vec3 fogLitCol = vec3(0.150, 0.455, 0.325);
  vec3 lightCoreCol = vec3(0.340, 0.840, 0.610);
  float density = clamp((cloudFar * 0.65 + cloudNear * 0.55) * uDensity, 0.0, 1.25);
  vec3 scattered = mix(fogDarkCol, fogLitCol, clamp(wideGlow * 1.15 + rayMask * 0.45, 0.0, 1.0));
  vec3 col = baseCol + scattered * density * 0.74;
  col += lightCoreCol * coreGlow * (0.28 + 0.52 * cloudNear * uDensity);
  col += fogLitCol * rayMask * 0.26 * uLight * (0.4 + 0.6 * cloudFar);
  col = clamp(col, 0.0, 1.0);
  float hasMedia = clamp(uHasMedia, 0.0, 1.0);
  float mediaAlpha = clamp(0.38 + density * 0.24 + wideGlow * 0.10, 0.38, 0.72);
  float outAlpha = mix(1.0, mediaAlpha, hasMedia);
  gl_FragColor = vec4(col * outAlpha, outAlpha);
}`;

export const FOG_FRONT_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform float uDensity;
uniform float uLight;
uniform float uFaceClear;
${FOG_NOISE_LIB}
void main() {
  if (uDensity <= 0.001) { gl_FragColor = vec4(0.0); return; }
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float wisp1 = warpedFog(p * 1.95 + vec2(uTime * 0.09, -uTime * 0.012), uTime * 1.18);
  float wisp2 = fbm4(p * 3.65 + vec2(-uTime * 0.125, uTime * 0.022));
  float cloud = smoothstep(0.28, 0.80, wisp1 * 0.68 + wisp2 * 0.32);

  // Soft organic face-clearance window keeps eyes, nose, and lips hauntingly legible.
  vec2 faceOff = (uv - vec2(0.50, 0.57)) * vec2(aspect * 1.24, 1.42);
  float faceWarp = (wisp2 - 0.5) * 0.075;
  float faceDist = length(faceOff) + faceWarp;
  float fcScale = max(0.65, uFaceClear);
  float faceClear = smoothstep(0.115 * fcScale, 0.36 * fcScale, faceDist);

  // Creeping mist envelopes bottom torso, shoulders, neck edges, and outer hair silhouette.
  float bottomBank = smoothstep(0.68, 0.02, uv.y);
  float shoulderBand = exp(-pow((uv.y - 0.35) * 4.0, 2.0)) * smoothstep(0.07, 0.34, abs(uv.x - 0.5));
  float sideCreep = smoothstep(0.11, 0.44, abs(uv.x - 0.5));
  float hairHalo = smoothstep(0.24, 0.54, length((uv - vec2(0.50, 0.54)) * vec2(aspect * 1.10, 1.06)));
  float spatialMask = clamp(bottomBank * 0.92 + shoulderBand * 0.68 + sideCreep * 0.62 + hairHalo * 0.42, 0.0, 1.0);
  float alpha = clamp(cloud * spatialMask * faceClear * 0.72 * uDensity, 0.0, 0.86);

  float nearLight = exp(-length((uv - vec2(0.50, 0.52)) * vec2(aspect, 1.0)) * 2.0) * uLight;
  float rimWrap = smoothstep(0.14, 0.40, faceDist) * (1.0 - smoothstep(0.38, 0.68, faceDist)) * uLight;
  vec3 mistDark = vec3(0.055, 0.105, 0.088);
  vec3 mistLit = vec3(0.245, 0.640, 0.470);
  vec3 mistCol = mix(mistDark, mistLit, clamp(nearLight * 0.78 + rimWrap * 0.46, 0.0, 1.0));
  gl_FragColor = vec4(mistCol * alpha, alpha);
}`;

export function withFogTierDefine(fragmentSource: string, tier: FogDeviceTier): string {
  return tier === 'low' ? `#define LOW_TIER\n${fragmentSource}` : fragmentSource;
}

export function getFogDeviceTier(prefersReducedMotion?: boolean): FogDeviceTier {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'reduced';
  if (prefersReducedMotion) return 'reduced';
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'reduced';
  }
  if (
    typeof document !== 'undefined' &&
    document.documentElement?.getAttribute('data-nl-glass-tier') === 'lite'
  ) {
    return 'low';
  }
  if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
    return 'low';
  }
  const nav = navigator as NavigatorWithDeviceMemory;
  if (nav.connection?.saveData) {
    return 'low';
  }
  const touchPoints = typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;
  if (touchPoints > 1) {
    return 'low';
  }
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  return cores <= 4 || memory <= 4 ? 'low' : 'high';
}
