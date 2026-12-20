/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * WebGL1 GLSL ES 1.00 5-Tail Wind Mesh + Multi-Tonal Kajiya-Kay Dual-Lobe PBR
 * shaders, grid geometry builder, and natural dye presets for Elohim hair rig.
 */

import type { ElohimHairMode } from './elohimTypes';

export const HAIR_MESH_COLS = 18;
export const HAIR_MESH_ROWS = 28;

export interface HairColorPreset {
  readonly useBlack: number;
  readonly root: readonly [number, number, number];
  readonly mid: readonly [number, number, number];
  readonly tip: readonly [number, number, number];
  readonly s1: readonly [number, number, number];
  readonly s2: readonly [number, number, number];
}

export const HAIR_COLOR_PRESETS: Readonly<Record<ElohimHairMode, HairColorPreset>> = {
  black: {
    useBlack: 1,
    root: [0.06, 0.06, 0.08],
    mid: [0.14, 0.14, 0.17],
    tip: [0.09, 0.09, 0.12],
    s1: [0.85, 0.88, 0.96],
    s2: [0.35, 0.42, 0.58],
  },
  white: {
    useBlack: 0,
    root: [0.34, 0.36, 0.43],
    mid: [0.76, 0.79, 0.86],
    tip: [0.60, 0.64, 0.74],
    s1: [0.96, 0.98, 1.00],
    s2: [0.66, 0.75, 0.95],
  },
  neon_gold: {
    useBlack: 0,
    root: [0.38, 0.23, 0.08],
    mid: [0.90, 0.71, 0.31],
    tip: [0.74, 0.52, 0.19],
    s1: [1.00, 0.96, 0.86],
    s2: [0.98, 0.72, 0.24],
  },
  crimson: {
    useBlack: 0,
    root: [0.16, 0.02, 0.04],
    mid: [0.74, 0.10, 0.16],
    tip: [0.46, 0.05, 0.10],
    s1: [1.00, 0.88, 0.88],
    s2: [0.94, 0.20, 0.26],
  },
};

export const HAIR_VERTEX_SHADER = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform float uTime;
uniform float uWind;
varying vec2 vUv;
varying float vBend;

void main() {
  float flex = smoothstep(0.14, 0.96, aUv.y);
  float flex2 = flex * flex;
  float tailId = floor(min(aUv.x * 5.0, 4.0));
  float phase = tailId * 1.37 + (aUv.x - 0.5) * 3.1;
  float outerEdge = smoothstep(0.20, 0.48, abs(aUv.x - 0.5));
  float w1 = sin(uTime * 1.85 + phase + aUv.y * 2.8);
  float w2 = cos(uTime * 3.25 - phase * 0.7 + aUv.y * 4.6) * 0.42;
  float wisp = sin(uTime * 4.60 + aUv.y * 7.2 + tailId * 2.1) * 0.28 * outerEdge;
  float dx = (w1 + w2 + wisp) * uWind * flex2 * (1.0 + outerEdge * 0.45);
  float dy = abs(dx) * 0.24 * flex;
  vUv = aUv;
  vBend = dx;
  gl_Position = vec4(aPos.x + dx, aPos.y + dy, 0.0, 1.0);
}
`;

export const HAIR_FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexBlack;
uniform sampler2D uTexWhite;
uniform float uUseBlack;
uniform vec3 uRootCol;
uniform vec3 uMidCol;
uniform vec3 uTipCol;
uniform vec3 uSpec1;
uniform vec3 uSpec2;
varying vec2 vUv;
varying float vBend;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float strandNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec4 tex = uUseBlack > 0.5 ? texture2D(uTexBlack, vUv) : texture2D(uTexWhite, vUv);
  if (tex.a < 0.004) discard;

  float strand = strandNoise(vec2(vUv.x * 190.0, vUv.y * 7.5));
  float L = uUseBlack > 0.5 ? dot(tex.rgb, vec3(0.299, 0.587, 0.114)) : tex.r;
  float crevice = smoothstep(0.14, 0.58, L);

  vec3 T = normalize(vec3((vUv.x - 0.5) * 0.36 + vBend * 1.4, 1.0, (strand - 0.5) * 0.22));
  vec3 N = normalize(vec3((vUv.x - 0.5) * 0.55, -(vUv.y - 0.32) * 0.45, 0.85));
  vec3 H = normalize(vec3(0.18, 0.42, 0.89));

  vec3 T1 = normalize(T + N * (-0.12 + (strand - 0.5) * 0.14));
  vec3 T2 = normalize(T + N * (0.10 + (strand - 0.5) * 0.18));
  float th1 = clamp(dot(T1, H), -1.0, 1.0);
  float th2 = clamp(dot(T2, H), -1.0, 1.0);
  float specR = pow(sqrt(max(0.0, 1.0 - th1 * th1)), 72.0);
  float specTRT = pow(sqrt(max(0.0, 1.0 - th2 * th2)), 20.0);
  float sheenBand = smoothstep(0.06, 0.22, vUv.y) * (1.0 - smoothstep(0.68, 0.96, vUv.y) * 0.45);

  vec3 baseCol;
  vec3 spec;
  if (uUseBlack > 0.5) {
    baseCol = tex.rgb;
    float darkMask = 0.35 + 0.65 * smoothstep(0.05, 0.35, L);
    spec = (uSpec1 * specR * 0.28 + uSpec2 * specTRT * 0.14) * sheenBand * darkMask;
  } else {
    vec3 dye = mix(uRootCol, uMidCol, smoothstep(0.06, 0.46, vUv.y));
    dye = mix(dye, uTipCol, smoothstep(0.46, 0.94, vUv.y));
    float shade = clamp((0.26 + 0.88 * L) * (0.62 + 0.38 * crevice) * (0.90 + 0.20 * strand), 0.10, 1.15);
    baseCol = dye * shade;
    spec = (uSpec1 * specR * 0.44 + uSpec2 * specTRT * 0.28) * sheenBand * crevice;
  }

  gl_FragColor = vec4(clamp(baseCol + spec, 0.0, 1.0) * tex.a, tex.a);
}
`;

export function buildHairGridGeometry(
  cols: number = HAIR_MESH_COLS,
  rows: number = HAIR_MESH_ROWS,
): { vertices: Float32Array; indices: Uint16Array } {
  const vertices = new Float32Array((cols + 1) * (rows + 1) * 4);
  let v = 0;
  for (let r = 0; r <= rows; r++) {
    const ty = r / rows;
    const py = 1.0 - 2.0 * ty;
    for (let c = 0; c <= cols; c++) {
      const tx = c / cols;
      vertices[v++] = tx * 2.0 - 1.0;
      vertices[v++] = py;
      vertices[v++] = tx;
      vertices[v++] = ty;
    }
  }
  const indices = new Uint16Array(cols * rows * 6);
  let idx = 0;
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices[idx++] = i0; indices[idx++] = i2; indices[idx++] = i1;
      indices[idx++] = i1; indices[idx++] = i2; indices[idx++] = i3;
    }
  }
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
