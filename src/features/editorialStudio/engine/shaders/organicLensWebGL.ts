import type { EditorialStudioConfig } from '../../types/editorial.types';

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
  uniform float u_time;
  uniform float u_aspect;
  uniform float u_active;
  uniform vec2  u_lensCenter;
  uniform vec2  u_lensRadius;
  uniform float u_envelope;
  uniform float u_bulgeStrength;
  uniform float u_caStrength;
  uniform float u_noiseScale;
  uniform float u_sheenScale;
  uniform float u_isInterrupt;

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

  void main() {
    vec2 uv = v_uv;

    vec2 rel = (uv - u_lensCenter) / max(u_lensRadius, vec2(0.001));
    float organicNoise = snoise(uv * vec2(14.0, 18.0) + vec2(u_time * 2.2, -u_time * 1.4));
    float organicNoise2 = snoise(uv * vec2(26.0, 22.0) - vec2(u_time * 1.6, u_time * 2.0));

    float dist = length(rel + vec2(organicNoise * 0.22, organicNoise2 * 0.25) * u_noiseScale);
    float lensMask = smoothstep(1.15, 0.0, dist) * u_active * u_envelope;

    vec2 dir = uv - u_lensCenter;
    vec2 liquidFlow = vec2(organicNoise, organicNoise2) * (0.0045 * u_noiseScale) * lensMask;
    float bulgeFactor = u_bulgeStrength * (1.0 + 0.45 * u_noiseScale * organicNoise);
    vec2 displacedUV = clamp(uv - dir * bulgeFactor * lensMask + liquidFlow, 0.0, 1.0);

    float edgeRing = smoothstep(0.15, 0.85, dist) * lensMask;
    vec2 caOffset = vec2(u_caStrength * (0.6 + 0.8 * edgeRing), u_caStrength * 0.35 * organicNoise) * lensMask;

    vec4 sR = texture2D(u_tex, clamp(displacedUV + caOffset, 0.0, 1.0));
    vec4 sG = texture2D(u_tex, displacedUV);
    vec4 sB = texture2D(u_tex, clamp(displacedUV - caOffset, 0.0, 1.0));

    vec3 col = vec3(sR.r, sG.g, sB.b);
    float alpha = max(max(sR.a, sG.a), sB.a);

    float specular = pow(max(0.0, 1.0 - dist), 3.0) * lensMask * u_sheenScale;
    float sheenWave = smoothstep(0.2, 0.85, organicNoise * 0.5 + 0.5) * specular;
    col += vec3(0.98, 0.96, 0.92) * (0.22 * specular + 0.18 * sheenWave) * alpha;

    vec4 blur1 = texture2D(u_tex, clamp(displacedUV + vec2(0.0025, 0.0025), 0.0, 1.0));
    vec4 blur2 = texture2D(u_tex, clamp(displacedUV - vec2(0.0025, 0.0025), 0.0, 1.0));
    float halo = (blur1.a + blur2.a) * 0.5 * lensMask * (0.18 * u_sheenScale);
    col = mix(col, vec3(0.95, 0.93, 0.90), halo * (1.0 - alpha));
    alpha = clamp(alpha + halo, 0.0, 1.0);

    float vMask = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.82, uv.y);
    float finalMask = mix(vMask, 1.0, u_isInterrupt);

    gl_FragColor = vec4(col, alpha * finalMask);
  }
`;

export interface OrganicLensParams {
  time: number;
  active: number;
  lensCenterX: number;
  lensCenterY: number;
  lensRadiusX: number;
  lensRadiusY: number;
  envelope: number;
  isInterrupt: number;
}

interface OrganicLensLocs {
  a_pos: number;
  u_tex: WebGLUniformLocation | null;
  u_time: WebGLUniformLocation | null;
  u_aspect: WebGLUniformLocation | null;
  u_active: WebGLUniformLocation | null;
  u_lensCenter: WebGLUniformLocation | null;
  u_lensRadius: WebGLUniformLocation | null;
  u_envelope: WebGLUniformLocation | null;
  u_bulgeStrength: WebGLUniformLocation | null;
  u_caStrength: WebGLUniformLocation | null;
  u_noiseScale: WebGLUniformLocation | null;
  u_sheenScale: WebGLUniformLocation | null;
  u_isInterrupt: WebGLUniformLocation | null;
}

export class OrganicLensWebGL {
  private cv: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vs: WebGLShader | null = null;
  private fs: WebGLShader | null = null;
  private tex: WebGLTexture | null = null;
  private vbo: WebGLBuffer | null = null;
  private locs: OrganicLensLocs | null = null;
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
        premultipliedAlpha: false,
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

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.locs = {
      a_pos: gl.getAttribLocation(prog, 'a_pos'),
      u_tex: gl.getUniformLocation(prog, 'u_tex'),
      u_time: gl.getUniformLocation(prog, 'u_time'),
      u_aspect: gl.getUniformLocation(prog, 'u_aspect'),
      u_active: gl.getUniformLocation(prog, 'u_active'),
      u_lensCenter: gl.getUniformLocation(prog, 'u_lensCenter'),
      u_lensRadius: gl.getUniformLocation(prog, 'u_lensRadius'),
      u_envelope: gl.getUniformLocation(prog, 'u_envelope'),
      u_bulgeStrength: gl.getUniformLocation(prog, 'u_bulgeStrength'),
      u_caStrength: gl.getUniformLocation(prog, 'u_caStrength'),
      u_noiseScale: gl.getUniformLocation(prog, 'u_noiseScale'),
      u_sheenScale: gl.getUniformLocation(prog, 'u_sheenScale'),
      u_isInterrupt: gl.getUniformLocation(prog, 'u_isInterrupt'),
    };
    this.ok = true;
    return true;
  }

  public isReady(): boolean {
    return this.init();
  }

  public renderViewport(
    textCanvas: HTMLCanvasElement,
    params: OrganicLensParams,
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
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
    gl.uniform1i(locs.u_tex, 0);

    const lg = cfg.liquidGlass;
    gl.uniform1f(locs.u_time, (params.time || 0.0) * Math.max(0.1, lg.flowSpeed || 1.0));
    gl.uniform1f(locs.u_aspect, w / Math.max(1, h));
    gl.uniform1f(locs.u_active, params.active || 0.0);
    gl.uniform2f(locs.u_lensCenter, params.lensCenterX ?? 0.5, params.lensCenterY ?? 0.5);
    gl.uniform2f(locs.u_lensRadius, params.lensRadiusX ?? 0.14, params.lensRadiusY ?? 0.06);
    gl.uniform1f(locs.u_envelope, params.envelope || 0.0);
    gl.uniform1f(locs.u_bulgeStrength, lg.bulge * (0.28 / 0.18));
    gl.uniform1f(locs.u_caStrength, lg.chromaticAberration * (0.0045 / 0.0025));
    gl.uniform1f(locs.u_noiseScale, lg.noiseAmp / 0.07);
    gl.uniform1f(locs.u_sheenScale, lg.specularIntensity / 0.15);
    gl.uniform1f(locs.u_isInterrupt, params.isInterrupt || 0.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  }

  public dispose(): void {
    this.detachContextListeners();
    if (this.gl && !this.gl.isContextLost()) {
      if (this.tex) this.gl.deleteTexture(this.tex);
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.prog) this.gl.deleteProgram(this.prog);
      if (this.vs) this.gl.deleteShader(this.vs);
      if (this.fs) this.gl.deleteShader(this.fs);
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.tex = null;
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

export function getOrganicLensWebGL(runtimeCache: Map<string, unknown>): OrganicLensWebGL {
  const key = 'gl:organicLens';
  let inst = runtimeCache.get(key) as OrganicLensWebGL | undefined;
  if (!inst) {
    inst = new OrganicLensWebGL();
    runtimeCache.set(key, inst);
  }
  return inst;
}
