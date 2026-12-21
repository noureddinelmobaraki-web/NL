/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.1 WebGL1 GLSL ES 1.00 single-portrait masked hair shader:
 * Renders `base_idle.webp` with per-pixel `hair_mask.webp` gated breeze +
 * cursor-sweep UV warp, smooth `uWindEnvelope` continuity ramp, Kajiya-Kay
 * hair sheen, and emerald fog Light-Wrap with 0.0px face/eye/mouth displacement.
 */

export const HAIR_VERTEX_SHADER = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const HAIR_FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexBase;
uniform sampler2D uTexMask;
uniform float uTime;
uniform float uWind;
uniform float uWindEnvelope;
uniform float uPointerWind;
uniform vec2 uPointerPos;
uniform float uFogLightWrap;
uniform vec3 uFogTint;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float strandNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  float mask = texture2D(uTexMask, vUv).r;
  float flex = smoothstep(0.14, 0.96, vUv.y);
  float flex2 = flex * flex;
  float tailId = floor(min(vUv.x * 5.0, 4.0));
  float phase = tailId * 1.37 + (vUv.x - 0.5) * 3.1;
  float outerEdge = smoothstep(0.20, 0.48, abs(vUv.x - 0.5));

  float w1 = sin(uTime * 1.85 + phase + vUv.y * 2.8);
  float w2 = cos(uTime * 3.25 - phase * 0.7 + vUv.y * 4.6) * 0.42;
  float wisp = sin(uTime * 4.60 + vUv.y * 7.2 + tailId * 2.1) * 0.28 * outerEdge;
  float idleDx = (w1 + w2 + wisp) * uWind * flex2 * (1.0 + outerEdge * 0.45);

  vec2 d = vUv - uPointerPos;
  float falloff = exp(-dot(d * vec2(1.6, 1.1), d * vec2(1.6, 1.1)) * 5.5);
  float partSign = sign(d.x + (d.x == 0.0 ? 1.0 : 0.0));
  float sweepDx = (uPointerWind * 0.85 + partSign * abs(uPointerWind) * 0.35) * falloff * flex;

  float dx = (idleDx + sweepDx) * uWindEnvelope;
  float dy = -abs(dx) * 0.22 * flex;
  vec2 offset = vec2(dx, dy) * mask;
  vec2 candUv = clamp(vUv - offset, 0.0, 1.0);
  float candMask = texture2D(uTexMask, candUv).r;
  float safePull = smoothstep(0.06, 0.46, candMask);
  vec2 srcUv = clamp(vUv - offset * safePull, 0.0, 1.0);

  vec4 tex = texture2D(uTexBase, srcUv);
  if (tex.a < 0.004) discard;

  float hairWeight = mask * safePull;
  vec3 rgb = tex.rgb;

  if (hairWeight > 0.01) {
    float strand = strandNoise(vec2(srcUv.x * 190.0, srcUv.y * 7.5));
    float L = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 T = normalize(vec3((srcUv.x - 0.5) * 0.36 + dx * 2.4, 1.0, (strand - 0.5) * 0.22));
    vec3 N = normalize(vec3((srcUv.x - 0.5) * 0.55, -(srcUv.y - 0.32) * 0.45, 0.85));
    vec3 H = normalize(vec3(0.18, 0.42, 0.89));

    vec3 T1 = normalize(T + N * (-0.12 + (strand - 0.5) * 0.14));
    vec3 T2 = normalize(T + N * (0.10 + (strand - 0.5) * 0.18));
    float th1 = clamp(dot(T1, H), -1.0, 1.0);
    float th2 = clamp(dot(T2, H), -1.0, 1.0);
    float specR = pow(sqrt(max(0.0, 1.0 - th1 * th1)), 72.0);
    float specTRT = pow(sqrt(max(0.0, 1.0 - th2 * th2)), 20.0);
    float sheenBand = smoothstep(0.06, 0.22, srcUv.y) * (1.0 - smoothstep(0.68, 0.96, srcUv.y) * 0.45);
    float darkMask = 0.35 + 0.65 * smoothstep(0.05, 0.35, L);
    vec3 spec = (vec3(0.85, 0.88, 0.96) * specR * 0.24 + vec3(0.35, 0.42, 0.58) * specTRT * 0.12) * sheenBand * darkMask;
    rgb = clamp(rgb + spec * hairWeight, 0.0, 1.0);
  }

  float fringe = smoothstep(0.02, 0.52, tex.a) * (1.0 - smoothstep(0.42, 0.96, tex.a));
  float outerHalo = smoothstep(0.16, 0.46, abs(srcUv.x - 0.5)) * 0.42 + 0.58;
  vec3 wrap = uFogTint * (fringe * uFogLightWrap * outerHalo);
  rgb = clamp(rgb + wrap * (1.0 - rgb * 0.45), 0.0, 1.0);
  float tipMist = smoothstep(0.64, 0.98, srcUv.y) * 0.32 * min(uFogLightWrap, 1.2) * hairWeight;
  rgb = mix(rgb, uFogTint * 0.50, tipMist);

  gl_FragColor = vec4(rgb * tex.a, tex.a);
}
`;

export function buildHairQuadGeometry(): { vertices: Float32Array; indices: Uint16Array } {
  const vertices = new Float32Array([
    -1.0,  1.0, 0.0, 0.0,
     1.0,  1.0, 1.0, 0.0,
    -1.0, -1.0, 0.0, 1.0,
     1.0, -1.0, 1.0, 1.0,
  ]);
  const indices = new Uint16Array([0, 2, 1, 1, 2, 3]);
  return { vertices, indices };
}

export function compileHairShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
  return sh;
}

export function createHairTexture(gl: WebGLRenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  return tex;
}
