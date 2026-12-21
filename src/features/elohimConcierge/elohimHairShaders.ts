/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.0 WebGL1 GLSL ES 1.00 natural black hair 5-tail idle wind + cursor-sweep
 * breeze mesh, Kajiya-Kay sheen, emerald fog Light-Wrap, and grid geometry builder.
 */

export const HAIR_MESH_COLS = 18;
export const HAIR_MESH_ROWS = 28;

export const HAIR_VERTEX_SHADER = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform float uTime;
uniform float uWind;
uniform float uPointerWind;
uniform vec2 uPointerPos;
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
  float idleDx = (w1 + w2 + wisp) * uWind * flex2 * (1.0 + outerEdge * 0.45);

  vec2 d = aUv - uPointerPos;
  float falloff = exp(-dot(d * vec2(1.6, 1.1), d * vec2(1.6, 1.1)) * 5.5);
  float partSign = sign(d.x + (d.x == 0.0 ? 1.0 : 0.0));
  float sweepDx = (uPointerWind * 0.85 + partSign * abs(uPointerWind) * 0.35) * falloff * flex;

  float dx = idleDx + sweepDx;
  float dy = abs(dx) * 0.24 * flex;
  vUv = aUv;
  vBend = dx;
  gl_Position = vec4(aPos.x + dx, aPos.y + dy, 0.0, 1.0);
}
`;

export const HAIR_FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexBlack;
uniform float uFogLightWrap;
uniform vec3 uFogTint;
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
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec4 tex = texture2D(uTexBlack, vUv);
  if (tex.a < 0.004) discard;

  float strand = strandNoise(vec2(vUv.x * 190.0, vUv.y * 7.5));
  float L = dot(tex.rgb, vec3(0.299, 0.587, 0.114));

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
  float darkMask = 0.35 + 0.65 * smoothstep(0.05, 0.35, L);

  vec3 spec = (vec3(0.85, 0.88, 0.96) * specR * 0.28 + vec3(0.35, 0.42, 0.58) * specTRT * 0.14) * sheenBand * darkMask;
  vec3 rgb = clamp(tex.rgb + spec, 0.0, 1.0);

  float softAlpha = smoothstep(0.03, 0.94, tex.a);
  float fringe = smoothstep(0.02, 0.52, tex.a) * (1.0 - smoothstep(0.42, 0.95, tex.a));
  float outerHalo = smoothstep(0.16, 0.46, abs(vUv.x - 0.5)) * 0.42 + 0.58;
  vec3 wrap = uFogTint * (fringe * uFogLightWrap * outerHalo);
  rgb = clamp(rgb + wrap * (1.0 - rgb * 0.45), 0.0, 1.0);
  float tipMist = smoothstep(0.64, 0.98, vUv.y) * 0.36 * min(uFogLightWrap, 1.2);
  rgb = mix(rgb, uFogTint * 0.50, tipMist);

  gl_FragColor = vec4(rgb * softAlpha, softAlpha);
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
