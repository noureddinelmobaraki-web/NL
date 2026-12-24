import type { EditorialStudioConfig } from '../../types/editorial.types';
import { hexToRgb } from '../../utils/colorStudio';

const VS = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FS = `
  precision highp float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform sampler2D u_bgTex;
  uniform float u_time;
  uniform float u_aspect;
  uniform float u_envelope;
  uniform vec2  u_lensCenter;
  uniform vec2  u_lensHalfSize;
  uniform vec2  u_sweepPos;
  uniform float u_wordProgress;
  uniform float u_liquidAmp;
  uniform float u_rippleAmp;
  uniform float u_lensZoom;
  uniform float u_gloss;
  uniform float u_isInterrupt;
  uniform float u_velStretch;
  uniform vec3  u_inkColor;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  float sdLiquidDrop(vec2 pA, vec2 cA, vec2 hA, vec2 sA) {
    vec2 q = pA - cA;
    float nEdge = snoise(q * 3.8 + vec2(u_time * 0.85, -u_time * 0.55));
    float boundaryWave = nEdge * 0.0028 * u_rippleAmp;

    float radius = min(hA.x, hA.y) * 0.96;
    float dMain = sdRoundedBox(q, hA, radius);

    vec2 lobePos = mix(cA, sA, 0.55) + vec2(0.0, nEdge * 0.003 * u_rippleAmp);
    float lobeR = hA.y * (0.82 + 0.08 * sin(u_wordProgress * 3.14159));
    float dLobe = length(pA - lobePos) - lobeR;

    float mergeK = 0.028 + 0.016 * u_velStretch;
    return smin(dMain, dLobe, mergeK) + boundaryWave;
  }

  float glassHeight(vec2 pA, vec2 cA, vec2 hA, vec2 sA, out float dOut) {
    float d = sdLiquidDrop(pA, cA, hA, sA);
    dOut = d;

    float rimW = max(hA.y * 0.42, 0.018);
    float edgeT = clamp(-d / rimW, 0.0, 1.0);

    float invE = 1.0 - edgeT;
    float bevel = sqrt(max(0.0, 1.0 - invE * invE));

    vec2 normQ = (pA - cA) / max(hA, vec2(0.001));
    float gentleDome = max(0.0, 1.0 - dot(normQ, normQ) * 0.28) * 0.16;

    float flow = snoise(pA * 4.4 + vec2(u_time * 1.05, -u_time * 0.65));
    float sweepDx = (pA.x - sA.x) / max(hA.x * 0.72, 0.045);
    float sweepPulse = exp(-sweepDx * sweepDx * 2.0) * sin(u_wordProgress * 3.14159);
    float liquidWave = (flow * 0.048 + sweepPulse * 0.055) * u_rippleAmp;

    float innerWeight = smoothstep(0.0, 0.55, edgeT);
    return bevel * 0.80 + (gentleDome + liquidWave) * innerWeight;
  }

  vec4 overPM(vec4 top, vec4 bottom) {
    return top + bottom * (1.0 - top.a);
  }

  void main() {
    vec2 uv = v_uv;
    vec2 pA = vec2(uv.x * u_aspect, uv.y);
    vec2 cA = vec2(u_lensCenter.x * u_aspect, u_lensCenter.y);
    vec2 hA = vec2(u_lensHalfSize.x * u_aspect, u_lensHalfSize.y);
    vec2 sA = vec2(u_sweepPos.x * u_aspect, u_sweepPos.y);

    float dCenter;
    glassHeight(pA, cA, hA, sA, dCenter);

    float eps = 0.0032;
    float dTmp;
    float hR = glassHeight(pA + vec2(eps, 0.0), cA, hA, sA, dTmp);
    float hL = glassHeight(pA - vec2(eps, 0.0), cA, hA, sA, dTmp);
    float hD = glassHeight(pA + vec2(0.0, eps), cA, hA, sA, dTmp);
    float hU = glassHeight(pA - vec2(0.0, eps), cA, hA, sA, dTmp);

    float zScale = 0.026;
    vec3 N = normalize(vec3(
      (hL - hR) / (2.0 * eps) * zScale,
      (hU - hD) / (2.0 * eps) * zScale,
      1.0
    ));

    float insideMask = smoothstep(0.0028, -0.0028, dCenter) * u_envelope;
    float rimW = max(hA.y * 0.42, 0.018);
    float edgeT = clamp(-dCenter / rimW, 0.0, 1.0);
    float rimBand = smoothstep(0.75, 0.0, edgeT) * insideMask;

    float shadowA = smoothstep(0.032, -0.003, dCenter) * (1.0 - insideMask) * u_envelope * 0.36;
    vec4 comp = vec4(vec3(0.008, 0.008, 0.012) * shadowA, shadowA);

    vec2 envUV = clamp(uv - vec2(N.x / u_aspect, N.y) * 0.18, 0.0, 1.0);
    vec3 envRefract = texture2D(u_bgTex, envUV).rgb;

    float cNoise = snoise(pA * 6.5 + N.xy * 1.4 + vec2(u_time * 0.9, -u_time * 0.6));
    float caustic = pow(clamp(cNoise * 0.5 + 0.5, 0.0, 1.0), 2.8) * insideMask;

    vec3 crystalTint = mix(vec3(0.065, 0.068, 0.075), vec3(0.15, 0.148, 0.145), rimBand);
    vec3 glassRGB = crystalTint
                  + envRefract * 0.85
                  + vec3(0.92, 0.89, 0.84) * caustic * 0.10 * u_gloss;

    float innerRimLine = smoothstep(0.26, 0.07, edgeT) * smoothstep(0.0, 0.06, edgeT) * insideMask;
    glassRGB += vec3(0.95, 0.94, 0.92) * innerRimLine * 0.18 * u_gloss;

    float glassA = insideMask * mix(0.38, 0.64, rimBand);
    comp = overPM(vec4(glassRGB * glassA, glassA), comp);

    vec2 magOffset = (uv - u_lensCenter) * (-u_lensZoom * insideMask * smoothstep(0.0, 0.45, edgeT));

    vec2 rawRefract = -vec2(N.x / u_aspect, N.y) * (u_liquidAmp * 2.2) * insideMask;
    float rLen = length(rawRefract);
    vec2 safeRefract = (rLen > 0.0042) ? (rawRefract * (0.0042 / rLen)) : rawRefract;

    float gentleWave = snoise(pA * 6.0 + vec2(u_time * 1.35, -u_time * 0.8));
    vec2 fluidFlex = vec2(gentleWave, -gentleWave * 0.5) * (u_liquidAmp * 0.42) * u_rippleAmp * insideMask;

    vec2 textUV = clamp(uv + magOffset + safeRefract + fluidFlex, 0.0, 1.0);

    vec4 textSample = texture2D(u_tex, textUV);
    float textAlpha = textSample.a;
    vec3 srcRGB = (textAlpha > 0.004) ? clamp(textSample.rgb / max(textAlpha, 0.004), 0.0, 1.0) : u_inkColor;
    float isCustom = clamp(length(srcRGB - u_inkColor) * 4.0, 0.0, 1.0);
    vec3 litDef = mix(u_inkColor, vec3(0.99, 0.985, 0.97), insideMask * 0.75);
    vec3 litCus = mix(srcRGB, min(srcRGB * 1.18 + vec3(0.08), vec3(1.0)), insideMask * 0.45);
    vec3 finalInk = mix(litDef, litCus, isCustom);

    float haloA = (
      texture2D(u_tex, clamp(textUV + vec2(0.0018, 0.0018), 0.0, 1.0)).a +
      texture2D(u_tex, clamp(textUV - vec2(0.0018, 0.0018), 0.0, 1.0)).a +
      texture2D(u_tex, clamp(textUV + vec2(-0.0018, 0.0018), 0.0, 1.0)).a +
      texture2D(u_tex, clamp(textUV + vec2(0.0018, -0.0018), 0.0, 1.0)).a
    ) * 0.25 * insideMask * 0.16;

    comp = overPM(vec4(vec3(0.95, 0.93, 0.89) * haloA, haloA), comp);
    comp = overPM(vec4(finalInk * textAlpha, textAlpha), comp);

    vec3 V = vec3(0.0, 0.0, 1.0);
    float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 3.2) * insideMask;

    vec3 L1 = normalize(vec3(-0.46, -0.76, 0.46));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 64.0) * insideMask;

    vec3 L2 = normalize(vec3(0.52, 0.72, 0.46));
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0) * insideMask;

    float topArc = smoothstep(0.02, -0.30, N.y) * rimBand * 0.28;

    vec3 specColor = vec3(0.98, 0.98, 0.99) * (spec1 * 0.95 + fresnel * 0.52 + topArc)
                   + vec3(0.94, 0.88, 0.78) * (spec2 * 0.50 + fresnel * 0.16);

    float specA = clamp((spec1 * 0.78 + spec2 * 0.36 + fresnel * 0.52 + topArc) * u_gloss, 0.0, 0.76);
    specA *= mix(1.0, 0.24, textAlpha);

    comp = overPM(vec4(specColor * u_gloss * mix(1.0, 0.24, textAlpha), specA), comp);

    float vMask = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.82, uv.y);
    float finalMask = mix(vMask, 1.0, u_isInterrupt);

    gl_FragColor = clamp(comp * finalMask, 0.0, 1.0);
  }
`;

export interface CrystalMeniscusParams {
  time: number;
  envelope: number;
  lensCX: number;
  lensCY: number;
  lensHW: number;
  lensHH: number;
  sweepX: number;
  sweepY: number;
  wordProgress: number;
  isInterrupt: number;
  velStretch: number;
}

interface CrystalMeniscusLocs {
  a_pos: number;
  u_tex: WebGLUniformLocation | null;
  u_bgTex: WebGLUniformLocation | null;
  u_time: WebGLUniformLocation | null;
  u_aspect: WebGLUniformLocation | null;
  u_envelope: WebGLUniformLocation | null;
  u_lensCenter: WebGLUniformLocation | null;
  u_lensHalfSize: WebGLUniformLocation | null;
  u_sweepPos: WebGLUniformLocation | null;
  u_wordProgress: WebGLUniformLocation | null;
  u_liquidAmp: WebGLUniformLocation | null;
  u_rippleAmp: WebGLUniformLocation | null;
  u_lensZoom: WebGLUniformLocation | null;
  u_gloss: WebGLUniformLocation | null;
  u_isInterrupt: WebGLUniformLocation | null;
  u_velStretch: WebGLUniformLocation | null;
  u_inkColor: WebGLUniformLocation | null;
}

function buildStudioEnvCanvas(): HTMLCanvasElement {
  const envCv = document.createElement('canvas');
  envCv.width = 256;
  envCv.height = 256;
  const eCtx = envCv.getContext('2d');
  if (!eCtx) return envCv;
  eCtx.fillStyle = '#08080a';
  eCtx.fillRect(0, 0, 256, 256);

  const g1 = eCtx.createRadialGradient(64, 54, 6, 80, 74, 155);
  g1.addColorStop(0, 'rgba(242, 234, 220, 0.28)');
  g1.addColorStop(0.5, 'rgba(150, 140, 124, 0.10)');
  g1.addColorStop(1, 'rgba(8, 8, 10, 0.0)');
  eCtx.fillStyle = g1;
  eCtx.fillRect(0, 0, 256, 256);

  const g2 = eCtx.createRadialGradient(204, 198, 6, 196, 190, 130);
  g2.addColorStop(0, 'rgba(215, 222, 232, 0.18)');
  g2.addColorStop(0.5, 'rgba(90, 96, 108, 0.07)');
  g2.addColorStop(1, 'rgba(8, 8, 10, 0.0)');
  eCtx.fillStyle = g2;
  eCtx.fillRect(0, 0, 256, 256);
  return envCv;
}

export class CrystalMeniscusWebGL {
  private cv: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vs: WebGLShader | null = null;
  private fs: WebGLShader | null = null;
  private textTex: WebGLTexture | null = null;
  private bgTex: WebGLTexture | null = null;
  private vbo: WebGLBuffer | null = null;
  private locs: CrystalMeniscusLocs | null = null;
  private ok = false;
  private attempted = false;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;

  private detachContextListeners(): void {
    if (this.cv) {
      if (this.onContextLost) {
        this.cv.removeEventListener('webglcontextlost', this.onContextLost, false);
      }
      if (this.onContextRestored) {
        this.cv.removeEventListener('webglcontextrestored', this.onContextRestored, false);
      }
    }
    this.onContextLost = null;
    this.onContextRestored = null;
  }

  public init(): boolean {
    if (this.ok && this.gl && !this.gl.isContextLost()) return true;
    if (this.gl?.isContextLost()) {
      this.ok = false;
      return false;
    }
    if (this.attempted) return false;
    this.attempted = true;

    this.detachContextListeners();
    const cv = document.createElement('canvas');
    cv.width = 640;
    cv.height = 720;
    this.cv = cv;

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.ok = false;
    };
    this.onContextRestored = () => {
      this.ok = false;
      this.attempted = false;
    };
    cv.addEventListener('webglcontextlost', this.onContextLost, false);
    cv.addEventListener('webglcontextrestored', this.onContextRestored, false);

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = cv.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
    } catch {
      gl = null;
    }
    if (!gl || gl.isContextLost()) return false;
    this.gl = gl;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl!.createShader(type);
      if (!sh) return null;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(sh);
        return null;
      }
      return sh;
    };

    this.vs = compile(gl.VERTEX_SHADER, VS);
    this.fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!this.vs || !this.fs) return false;

    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, this.vs);
    gl.attachShader(prog, this.fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
    }
    this.prog = prog;

    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const mkTex = (): WebGLTexture | null => {
      const t = gl!.createTexture();
      gl!.bindTexture(gl!.TEXTURE_2D, t);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      return t;
    };

    this.textTex = mkTex();
    this.bgTex = mkTex();
    const envCv = buildStudioEnvCanvas();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, envCv);

    this.locs = {
      a_pos: gl.getAttribLocation(prog, 'a_pos'),
      u_tex: gl.getUniformLocation(prog, 'u_tex'),
      u_bgTex: gl.getUniformLocation(prog, 'u_bgTex'),
      u_time: gl.getUniformLocation(prog, 'u_time'),
      u_aspect: gl.getUniformLocation(prog, 'u_aspect'),
      u_envelope: gl.getUniformLocation(prog, 'u_envelope'),
      u_lensCenter: gl.getUniformLocation(prog, 'u_lensCenter'),
      u_lensHalfSize: gl.getUniformLocation(prog, 'u_lensHalfSize'),
      u_sweepPos: gl.getUniformLocation(prog, 'u_sweepPos'),
      u_wordProgress: gl.getUniformLocation(prog, 'u_wordProgress'),
      u_liquidAmp: gl.getUniformLocation(prog, 'u_liquidAmp'),
      u_rippleAmp: gl.getUniformLocation(prog, 'u_rippleAmp'),
      u_lensZoom: gl.getUniformLocation(prog, 'u_lensZoom'),
      u_gloss: gl.getUniformLocation(prog, 'u_gloss'),
      u_isInterrupt: gl.getUniformLocation(prog, 'u_isInterrupt'),
      u_velStretch: gl.getUniformLocation(prog, 'u_velStretch'),
      u_inkColor: gl.getUniformLocation(prog, 'u_inkColor'),
    };
    this.ok = true;
    return true;
  }

  public isReady(): boolean {
    return this.init();
  }

  public renderViewport(
    textCanvas: HTMLCanvasElement,
    params: CrystalMeniscusParams,
    cfg: EditorialStudioConfig
  ): HTMLCanvasElement {
    if (!this.init() || !this.gl || this.gl.isContextLost() || !this.cv || !this.prog || !this.locs) {
      return textCanvas;
    }
    const gl = this.gl;
    const cv = this.cv;
    const locs = this.locs;

    const w = Math.max(4, textCanvas.width);
    const h = Math.max(4, textCanvas.height);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.enableVertexAttribArray(locs.a_pos);
    gl.vertexAttribPointer(locs.a_pos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);

    const rgb = hexToRgb(cfg.typography.textColor || '#F2EFE9');
    const lg = cfg.liquidGlass;
    gl.uniform1i(locs.u_tex, 0);
    gl.uniform1i(locs.u_bgTex, 1);
    gl.uniform1f(locs.u_time, (params.time || 0.0) * Math.max(0.1, lg.flowSpeed || 1.0));
    gl.uniform1f(locs.u_aspect, w / Math.max(1, h));
    gl.uniform1f(locs.u_envelope, params.envelope || 0.0);
    gl.uniform2f(locs.u_lensCenter, params.lensCX ?? 0.5, params.lensCY ?? 0.5);
    gl.uniform2f(locs.u_lensHalfSize, params.lensHW ?? 0.14, params.lensHH ?? 0.05);
    gl.uniform2f(locs.u_sweepPos, params.sweepX ?? 0.5, params.sweepY ?? 0.5);
    gl.uniform1f(locs.u_wordProgress, params.wordProgress ?? 0.0);
    gl.uniform1f(locs.u_liquidAmp, (lg.bulge / 0.18) * 0.0026);
    gl.uniform1f(locs.u_rippleAmp, (lg.noiseAmp / 0.07) * 0.85);
    gl.uniform1f(locs.u_lensZoom, (lg.bulge / 0.18) * 0.055);
    gl.uniform1f(locs.u_gloss, (lg.specularIntensity / 0.15) * 0.95);
    gl.uniform1f(locs.u_isInterrupt, params.isInterrupt || 0.0);
    gl.uniform1f(locs.u_velStretch, params.velStretch || 0.0);
    gl.uniform3f(locs.u_inkColor, rgb.r / 255.0, rgb.g / 255.0, rgb.b / 255.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  }

  public dispose(): void {
    this.detachContextListeners();
    if (this.gl && !this.gl.isContextLost()) {
      if (this.textTex) this.gl.deleteTexture(this.textTex);
      if (this.bgTex) this.gl.deleteTexture(this.bgTex);
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.prog) this.gl.deleteProgram(this.prog);
      if (this.vs) this.gl.deleteShader(this.vs);
      if (this.fs) this.gl.deleteShader(this.fs);
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.textTex = null;
    this.bgTex = null;
    this.vbo = null;
    this.prog = null;
    this.vs = null;
    this.fs = null;
    this.gl = null;
    if (this.cv) {
      this.cv.width = 0;
      this.cv.height = 0;
    }
    this.cv = null;
    this.locs = null;
    this.ok = false;
    this.attempted = false;
  }
}

export function getCrystalMeniscusWebGL(runtimeCache: Map<string, unknown>): CrystalMeniscusWebGL {
  const key = 'gl:crystalMeniscus';
  let inst = runtimeCache.get(key) as CrystalMeniscusWebGL | undefined;
  if (!inst) {
    inst = new CrystalMeniscusWebGL();
    runtimeCache.set(key, inst);
  }
  return inst;
}
