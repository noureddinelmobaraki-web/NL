import type { EditorialStudioConfig } from '../../types/editorial.types';
import { clampNum } from '../../utils/colorStudio';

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
  uniform sampler2D u_sceneTex;
  uniform sampler2D u_outroSigTex;
  uniform vec2 u_texel;
  uniform float u_grainSeed;
  uniform float u_grainOpacity;
  uniform int u_grainMode;
  uniform float u_bloomThresh;
  uniform float u_bloomIntensity;
  uniform float u_vignette;
  uniform float u_fadeInBlack;
  uniform float u_fadeOutWhite;
  uniform float u_outroSigAlpha;
  uniform vec4 u_outroSigRect;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 extractBright(vec3 c) {
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float factor = max(0.0, lum - u_bloomThresh) / max(0.001, 1.0 - u_bloomThresh);
    return c * factor;
  }

  vec3 blendOverlay(vec3 base, float g) {
    vec3 gv = vec3(g);
    return mix(2.0 * base * gv, 1.0 - 2.0 * (1.0 - base) * (1.0 - gv), step(0.5, base));
  }

  vec3 blendSoftLight(vec3 base, float g) {
    vec3 gv = vec3(g);
    return (1.0 - 2.0 * gv) * base * base + 2.0 * gv * base;
  }

  void main() {
    vec3 col = texture2D(u_sceneTex, v_uv).rgb;

    // 1. Subtle Halation / Bloom
    if (u_bloomIntensity > 0.001) {
      vec3 bSum = extractBright(col) * 0.18;
      float r1 = 4.0, r2 = 10.0;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(r1, 0.0) * u_texel).rgb) * 0.08;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(-r1, 0.0) * u_texel).rgb) * 0.08;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(0.0, r1) * u_texel).rgb) * 0.08;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(0.0, -r1) * u_texel).rgb) * 0.08;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(r2, r2) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(-r2, r2) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(r2, -r2) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(-r2, -r2) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(r2 * 1.4, 0.0) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(-r2 * 1.4, 0.0) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(0.0, r2 * 1.4) * u_texel).rgb) * 0.0625;
      bSum += extractBright(texture2D(u_sceneTex, v_uv + vec2(0.0, -r2 * 1.4) * u_texel).rgb) * 0.0625;
      col += bSum * (u_bloomIntensity * 2.2);
    }

    // 2. Monochromatic 35mm Luma Film Grain updated at 24 FPS cadence
    if (u_grainOpacity > 0.0005) {
      vec2 px = floor(v_uv / u_texel);
      float n1 = hash12(px + vec2(u_grainSeed * 17.31, u_grainSeed * 31.17));
      float n2 = hash12(px + vec2(u_grainSeed * 43.73 + 11.0, u_grainSeed * 19.41 + 7.0));
      float monoGrain = clamp(0.5 + (n1 - n2) * 0.5, 0.0, 1.0);
      vec3 blended = (u_grainMode == 1) ? blendSoftLight(col, monoGrain) : blendOverlay(col, monoGrain);
      vec3 lumaDelta = vec3((monoGrain - 0.5) * 0.36);
      vec3 grainOut = mix(blended, clamp(col + lumaDelta, 0.0, 1.0), 0.35);
      col = mix(col, grainOut, u_grainOpacity);
    }

    // 3. Optical Vignette
    if (u_vignette > 0.001) {
      vec2 vc = (v_uv - 0.5) * 2.0;
      float dist = length(vc) / 1.41421356;
      float vig = 1.0 - u_vignette * pow(smoothstep(0.35, 1.0, dist), 1.4);
      col *= vig;
    }

    // 4. Master Fade In from Black
    if (u_fadeInBlack > 0.0005) {
      col *= (1.0 - clamp(u_fadeInBlack, 0.0, 1.0));
    }

    // 5. Master Fade Out to Pure White + Black Signature with 3-Zone Black Glow
    if (u_fadeOutWhite > 0.0005) {
      col = mix(col, vec3(1.0), clamp(u_fadeOutWhite, 0.0, 1.0));
    }
    if (u_outroSigAlpha > 0.0005 && u_outroSigRect.z > 0.001 && u_outroSigRect.w > 0.001) {
      vec2 sigUV = (v_uv - u_outroSigRect.xy) / u_outroSigRect.zw;
      if (sigUV.x >= 0.0 && sigUV.x <= 1.0 && sigUV.y >= 0.0 && sigUV.y <= 1.0) {
        float sigA = texture2D(u_outroSigTex, sigUV).a * clamp(u_outroSigAlpha, 0.0, 1.0);
        col *= (1.0 - sigA);
      }
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export interface MasterFadeState {
  inActive: boolean;
  uIn: number;
  blackAlpha: number;
  inBlurNorm: number;
  inBlurPx: number;
  outActive: boolean;
  uOut: number;
  whiteAlpha: number;
  sigAlpha: number;
}

export interface OutroSignatureSprite {
  key: string;
  canvas: HTMLCanvasElement;
  w1: number;
  h1: number;
  x0: number;
  y0: number;
}

interface OpticalPostLocs {
  a_pos: number;
  u_sceneTex: WebGLUniformLocation | null;
  u_outroSigTex: WebGLUniformLocation | null;
  u_texel: WebGLUniformLocation | null;
  u_grainSeed: WebGLUniformLocation | null;
  u_grainOpacity: WebGLUniformLocation | null;
  u_grainMode: WebGLUniformLocation | null;
  u_bloomThresh: WebGLUniformLocation | null;
  u_bloomIntensity: WebGLUniformLocation | null;
  u_vignette: WebGLUniformLocation | null;
  u_fadeInBlack: WebGLUniformLocation | null;
  u_fadeOutWhite: WebGLUniformLocation | null;
  u_outroSigAlpha: WebGLUniformLocation | null;
  u_outroSigRect: WebGLUniformLocation | null;
}

export class Optical35mmWebGL {
  private glCv: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vs: WebGLShader | null = null;
  private fs: WebGLShader | null = null;
  private tex: WebGLTexture | null = null;
  private sigTex: WebGLTexture | null = null;
  private vbo: WebGLBuffer | null = null;
  private locs: OpticalPostLocs | null = null;
  private lastSigKey = '';
  private ok = false;
  private attempted = false;
  private onContextLost: ((e: Event) => void) | null = null;
  private onContextRestored: (() => void) | null = null;

  private detachContextListeners(): void {
    if (this.glCv) {
      if (this.onContextLost) {
        this.glCv.removeEventListener('webglcontextlost', this.onContextLost, false);
      }
      if (this.onContextRestored) {
        this.glCv.removeEventListener('webglcontextrestored', this.onContextRestored, false);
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
    cv.width = 1280;
    cv.height = 720;
    this.glCv = cv;

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      this.ok = false;
      this.lastSigKey = '';
    };
    this.onContextRestored = () => {
      this.ok = false;
      this.attempted = false;
      this.lastSigKey = '';
    };
    cv.addEventListener('webglcontextlost', this.onContextLost, false);
    cv.addEventListener('webglcontextrestored', this.onContextRestored, false);

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = cv.getContext('webgl', {
        alpha: false,
        antialias: false,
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

    this.tex = mkTex();
    this.sigTex = mkTex();
    const dummy = new Uint8Array([0, 0, 0, 0]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummy);

    this.locs = {
      a_pos: gl.getAttribLocation(prog, 'a_pos'),
      u_sceneTex: gl.getUniformLocation(prog, 'u_sceneTex'),
      u_outroSigTex: gl.getUniformLocation(prog, 'u_outroSigTex'),
      u_texel: gl.getUniformLocation(prog, 'u_texel'),
      u_grainSeed: gl.getUniformLocation(prog, 'u_grainSeed'),
      u_grainOpacity: gl.getUniformLocation(prog, 'u_grainOpacity'),
      u_grainMode: gl.getUniformLocation(prog, 'u_grainMode'),
      u_bloomThresh: gl.getUniformLocation(prog, 'u_bloomThresh'),
      u_bloomIntensity: gl.getUniformLocation(prog, 'u_bloomIntensity'),
      u_vignette: gl.getUniformLocation(prog, 'u_vignette'),
      u_fadeInBlack: gl.getUniformLocation(prog, 'u_fadeInBlack'),
      u_fadeOutWhite: gl.getUniformLocation(prog, 'u_fadeOutWhite'),
      u_outroSigAlpha: gl.getUniformLocation(prog, 'u_outroSigAlpha'),
      u_outroSigRect: gl.getUniformLocation(prog, 'u_outroSigRect'),
    };
    this.ok = true;
    return true;
  }

  public presentTo2D(
    targetCtx: CanvasRenderingContext2D,
    sceneCanvas: HTMLCanvasElement,
    width: number,
    height: number,
    tSec: number,
    cfg: EditorialStudioConfig,
    fadeSt?: MasterFadeState | null,
    sigSp?: OutroSignatureSprite | null
  ): void {
    const fState: MasterFadeState = fadeSt || {
      inActive: false,
      uIn: 1.0,
      blackAlpha: 0.0,
      inBlurNorm: 0.0,
      inBlurPx: 0.0,
      outActive: false,
      uOut: 0.0,
      whiteAlpha: 0.0,
      sigAlpha: 0.0,
    };

    const opt = cfg.optical35mm;
    const opticalOn = opt.enabled;

    if (this.init() && this.gl && !this.gl.isContextLost() && this.glCv && this.prog && this.locs) {
      const gl = this.gl;
      const glCv = this.glCv;
      const locs = this.locs;
      const w = Math.max(4, Math.round(width));
      const h = Math.max(4, Math.round(height));
      if (glCv.width !== w || glCv.height !== h) {
        glCv.width = w;
        glCv.height = h;
      }

      gl.viewport(0, 0, w, h);
      gl.useProgram(this.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.enableVertexAttribArray(locs.a_pos);
      gl.vertexAttribPointer(locs.a_pos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);
      gl.uniform1i(locs.u_sceneTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sigTex);
      if (sigSp && sigSp.key !== this.lastSigKey) {
        this.lastSigKey = sigSp.key;
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sigSp.canvas);
      }
      gl.uniform1i(locs.u_outroSigTex, 1);

      gl.uniform2f(locs.u_texel, 1.0 / w, 1.0 / h);
      const grainStep = Math.floor(Math.max(0, tSec) * Math.max(1, opt.grainFps || 24)) % 1000;
      const blurDamp = 1.0 - clampNum(fState.inBlurNorm || 0.0, 0.0, 1.0) * 0.85;
      gl.uniform1f(locs.u_grainSeed, grainStep + 1.0);
      gl.uniform1f(locs.u_grainOpacity, opticalOn ? opt.grainIntensity * blurDamp : 0.0);
      gl.uniform1i(locs.u_grainMode, opt.grainBlendMode === 'soft-light' ? 1 : 0);
      gl.uniform1f(locs.u_bloomThresh, opt.bloomThreshold || 0.85);
      gl.uniform1f(locs.u_bloomIntensity, opticalOn ? opt.halationStrength : 0.0);
      gl.uniform1f(locs.u_vignette, opticalOn ? opt.vignetteStrength : 0.0);
      gl.uniform1f(locs.u_fadeInBlack, fState.blackAlpha || 0.0);
      gl.uniform1f(locs.u_fadeOutWhite, fState.whiteAlpha || 0.0);
      gl.uniform1f(locs.u_outroSigAlpha, fState.sigAlpha || 0.0);
      if (sigSp) {
        gl.uniform4f(locs.u_outroSigRect, sigSp.x0 / w, sigSp.y0 / h, sigSp.w1 / w, sigSp.h1 / h);
      } else {
        gl.uniform4f(locs.u_outroSigRect, 0.0, 0.0, 0.0, 0.0);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      targetCtx.save();
      targetCtx.globalCompositeOperation = 'source-over';
      targetCtx.globalAlpha = 1.0;
      targetCtx.drawImage(glCv, 0, 0, width, height);
      targetCtx.restore();
      return;
    }

    // Clean Canvas 2D fallback when WebGL is unavailable
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.globalAlpha = 1.0;
    if (sceneCanvas !== targetCtx.canvas) {
      targetCtx.drawImage(sceneCanvas, 0, 0, width, height);
    }
    if (opticalOn && opt.vignetteStrength > 0.005) {
      const vg = targetCtx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.5,
        Math.hypot(width, height) * 0.55
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${clampNum(opt.vignetteStrength * 1.4, 0, 0.85).toFixed(3)})`);
      targetCtx.fillStyle = vg;
      targetCtx.fillRect(0, 0, width, height);
    }
    if (fState.blackAlpha > 0.001) {
      targetCtx.globalAlpha = fState.blackAlpha;
      targetCtx.fillStyle = '#000000';
      targetCtx.fillRect(0, 0, width, height);
    }
    if (fState.whiteAlpha > 0.001) {
      targetCtx.globalAlpha = fState.whiteAlpha;
      targetCtx.fillStyle = '#ffffff';
      targetCtx.fillRect(0, 0, width, height);
    }
    if (sigSp && fState.sigAlpha > 0.001) {
      targetCtx.globalAlpha = fState.sigAlpha;
      targetCtx.drawImage(sigSp.canvas, sigSp.x0, sigSp.y0, sigSp.w1, sigSp.h1);
    }
    targetCtx.restore();
  }

  public dispose(): void {
    this.detachContextListeners();
    if (this.gl && !this.gl.isContextLost()) {
      if (this.tex) this.gl.deleteTexture(this.tex);
      if (this.sigTex) this.gl.deleteTexture(this.sigTex);
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.prog) this.gl.deleteProgram(this.prog);
      if (this.vs) this.gl.deleteShader(this.vs);
      if (this.fs) this.gl.deleteShader(this.fs);
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.tex = null;
    this.sigTex = null;
    this.vbo = null;
    this.prog = null;
    this.vs = null;
    this.fs = null;
    this.gl = null;
    if (this.glCv) {
      this.glCv.width = 0;
      this.glCv.height = 0;
    }
    this.glCv = null;
    this.locs = null;
    this.lastSigKey = '';
    this.ok = false;
    this.attempted = false;
  }
}

export function getOptical35mmWebGL(runtimeCache: Map<string, unknown>): Optical35mmWebGL {
  const key = 'gl:optical35mm';
  let inst = runtimeCache.get(key) as Optical35mmWebGL | undefined;
  if (!inst) {
    inst = new Optical35mmWebGL();
    runtimeCache.set(key, inst);
  }
  return inst;
}
