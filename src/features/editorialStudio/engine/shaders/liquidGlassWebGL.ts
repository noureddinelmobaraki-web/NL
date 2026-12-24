import type { EditorialStudioConfig } from '../../types/editorial.types';

const VS = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2((a_pos.x + 1.0) * 0.5, (1.0 - a_pos.y) * 0.5);
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FS = `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_textTex;
  uniform vec2 u_lensCenter;
  uniform float u_radius;
  uniform float u_envelope;
  uniform float u_time;
  uniform float u_bulge;
  uniform float u_noiseAmp;
  uniform float u_ca;
  uniform float u_sheen;
  uniform float u_lensAspect;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m; m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 uv = v_uv;
    vec2 dir = uv - u_lensCenter;
    vec2 scaledDir = vec2(dir.x * u_lensAspect, dir.y);
    float dist = length(scaledDir);
    float mask = smoothstep(u_radius, 0.0, dist);
    float organicNoise = snoise(uv * 6.0 + vec2(u_time * 1.5, 0.0));

    vec2 displacedUV = uv - dir * (u_bulge + u_noiseAmp * organicNoise) * mask * u_envelope;
    float ca = u_ca * mask * u_envelope;

    vec4 sR = texture2D(u_textTex, clamp(displacedUV + vec2(ca, 0.0), 0.0, 1.0));
    vec4 sG = texture2D(u_textTex, clamp(displacedUV, 0.0, 1.0));
    vec4 sB = texture2D(u_textTex, clamp(displacedUV - vec2(ca, 0.0), 0.0, 1.0));
    float a = clamp(max(sG.a, 0.5 * (sR.a + sB.a)), 0.0, 1.0);
    vec3 rgb = vec3(sR.r, sG.g, sB.b);

    float sheen = u_sheen * pow(mask, 3.0) * u_envelope;
    float glyphCov = smoothstep(0.06, 0.50, a);
    rgb += vec3(sheen) * glyphCov;
    float outA = clamp(a + sheen * 0.10 * glyphCov, 0.0, 1.0);
    gl_FragColor = vec4(rgb, outA);
  }
`;

interface LiquidGlassLocs {
  a_pos: number;
  u_textTex: WebGLUniformLocation | null;
  u_lensCenter: WebGLUniformLocation | null;
  u_radius: WebGLUniformLocation | null;
  u_envelope: WebGLUniformLocation | null;
  u_time: WebGLUniformLocation | null;
  u_bulge: WebGLUniformLocation | null;
  u_noiseAmp: WebGLUniformLocation | null;
  u_ca: WebGLUniformLocation | null;
  u_sheen: WebGLUniformLocation | null;
  u_lensAspect: WebGLUniformLocation | null;
}

export class LiquidGlassWebGL {
  private cv: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vs: WebGLShader | null = null;
  private fs: WebGLShader | null = null;
  private tex: WebGLTexture | null = null;
  private vbo: WebGLBuffer | null = null;
  private locs: LiquidGlassLocs | null = null;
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
    cv.width = 256;
    cv.height = 128;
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

    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.locs = {
      a_pos: gl.getAttribLocation(prog, 'a_pos'),
      u_textTex: gl.getUniformLocation(prog, 'u_textTex'),
      u_lensCenter: gl.getUniformLocation(prog, 'u_lensCenter'),
      u_radius: gl.getUniformLocation(prog, 'u_radius'),
      u_envelope: gl.getUniformLocation(prog, 'u_envelope'),
      u_time: gl.getUniformLocation(prog, 'u_time'),
      u_bulge: gl.getUniformLocation(prog, 'u_bulge'),
      u_noiseAmp: gl.getUniformLocation(prog, 'u_noiseAmp'),
      u_ca: gl.getUniformLocation(prog, 'u_ca'),
      u_sheen: gl.getUniformLocation(prog, 'u_sheen'),
      u_lensAspect: gl.getUniformLocation(prog, 'u_lensAspect'),
    };
    this.ok = true;
    return true;
  }

  public isReady(): boolean {
    return this.init();
  }

  public renderWord(
    sprite2x: HTMLCanvasElement,
    pProg: number,
    tSec: number,
    isRtl: boolean,
    cfg: EditorialStudioConfig
  ): HTMLCanvasElement {
    if (!this.init() || !this.gl || this.gl.isContextLost() || !this.cv || !this.prog || !this.locs) {
      return sprite2x;
    }
    const gl = this.gl;
    const cv = this.cv;
    const locs = this.locs;

    const w = Math.max(4, sprite2x.width);
    const h = Math.max(4, sprite2x.height);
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
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite2x);
    gl.uniform1i(locs.u_textTex, 0);

    const pClamped = Math.max(0, Math.min(1, pProg));
    const padU = 0.14;
    const lensU = isRtl
      ? (1.0 - padU) + (padU - (1.0 - padU)) * pClamped
      : padU + (1.0 - padU - padU) * pClamped;
    const env = Math.sin(pClamped * Math.PI);
    const aspect = Math.max(0.6, (w / Math.max(1, h)) * 0.62);
    const lg = cfg.liquidGlass;
    const caEff = lg.chromaticAberration * (2.6 / Math.max(0.75, w / Math.max(1, h)));

    gl.uniform2f(locs.u_lensCenter, lensU, 0.5);
    gl.uniform1f(locs.u_radius, lg.radius);
    gl.uniform1f(locs.u_envelope, env);
    gl.uniform1f(locs.u_time, tSec * Math.max(0.1, lg.flowSpeed || 1.0));
    gl.uniform1f(locs.u_bulge, lg.bulge);
    gl.uniform1f(locs.u_noiseAmp, lg.noiseAmp);
    gl.uniform1f(locs.u_ca, caEff);
    gl.uniform1f(locs.u_sheen, lg.specularIntensity);
    gl.uniform1f(locs.u_lensAspect, aspect);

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

export function getLiquidGlassWebGL(runtimeCache: Map<string, unknown>): LiquidGlassWebGL {
  const key = 'gl:liquidGlass';
  let inst = runtimeCache.get(key) as LiquidGlassWebGL | undefined;
  if (!inst) {
    inst = new LiquidGlassWebGL();
    runtimeCache.set(key, inst);
  }
  return inst;
}
