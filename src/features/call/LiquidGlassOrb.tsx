/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LiquidGlassOrb — High-DPI Audio-Reactive 3D Refractive Liquid-Glass Orb
 * Rendered on pure white (#FFFFFF) with raymarched Fresnel chromatic dispersion,
 * studio top-left specular gloss, organic 3D surface ripples, and Canvas 2D fallback.
 */

import { useEffect, useRef, useState } from 'react';
import type { AudioMeterSnapshot, CallPhase } from './callTypes';

export interface LiquidGlassOrbProps {
  phase: CallPhase;
  getMeterSnapshot: () => AudioMeterSnapshot;
  onActivate?: () => void;
  ariaLabel?: string;
}

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

varying vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uInput;
uniform float uOutput;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uListening;
uniform float uThinking;
uniform float uSpeaking;
uniform float uConnecting;
uniform float uReducedMotion;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float orbDisp(vec3 n) {
  float motionScale = mix(1.0, 0.18, uReducedMotion);
  float t = uTime * motionScale;

  float idleBreath = sin(t * 1.15) * 0.014;
  float listenRipple = uListening * uInput * 0.065 * sin(n.y * 6.5 - t * 4.2) * cos(n.x * 5.0 + t * 2.6);
  float thinkSwirl = uThinking * 0.042 * sin(n.x * 4.5 + n.z * 4.5 + t * 3.1) * cos(n.y * 3.8 - t * 2.2);

  float bassWave = uSpeaking * (0.025 + uBass * 0.115) * sin(n.x * 3.2 + t * 3.8) * cos(n.y * 2.9 - t * 2.5);
  float midWave = uSpeaking * (uMid * 0.075) * sin(n.z * 5.2 - t * 4.7 + n.x * 2.3);
  float trebleDetail = (uSpeaking * uTreble + uListening * uInput * 0.65) * 0.032 * (noise3(n * 3.6 + t * 1.6) - 0.5);

  float connectPulse = uConnecting * 0.022 * sin(t * 3.8 + n.y * 3.0);

  return idleBreath + listenRipple + thinkSwirl + bassWave + midWave + trebleDetail + connectPulse;
}

float mapOrb(vec3 p) {
  float r = length(p);
  if (r < 0.0001) return -0.58;
  vec3 n = p / r;
  float baseRadius = 0.56 + uSpeaking * uOutput * 0.032 - uListening * uInput * 0.014;
  return r - (baseRadius + orbDisp(n));
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0035, 0.0);
  return normalize(vec3(
    mapOrb(p + e.xyy) - mapOrb(p - e.xyy),
    mapOrb(p + e.yxy) - mapOrb(p - e.yxy),
    mapOrb(p + e.yyx) - mapOrb(p - e.yyx)
  ));
}

void main() {
  vec2 uv = (vUv - 0.5) * 2.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  uv.x *= aspect;

  // Soft studio contact shadow below the floating glass orb on pure #FFFFFF
  vec2 shadowUv = vec2(uv.x, (uv.y + 0.72) * 3.4);
  float shadowDist = length(shadowUv);
  float shadowAlpha = exp(-shadowDist * shadowDist * 3.2) * (0.085 - uSpeaking * uOutput * 0.015);
  vec3 shadowCol = vec3(0.68, 0.72, 0.80);

  vec3 ro = vec3(0.0, 0.03, 2.25);
  vec3 rd = normalize(vec3(uv, -1.75));

  float t = 0.0;
  bool hit = false;
  for (int i = 0; i < 44; i++) {
    vec3 p = ro + rd * t;
    float d = mapOrb(p);
    if (d < 0.0018) {
      hit = true;
      break;
    }
    if (t > 3.8) break;
    t += d * 0.78;
  }

  if (!hit) {
    // Subtle luminous refraction aura around the orb perimeter
    float radial = length(uv);
    float halo = exp(-pow(max(0.0, radial - 0.58), 2.0) * 18.0) * (0.06 + uSpeaking * 0.08 + uThinking * 0.07);
    vec3 haloCol = mix(vec3(0.86, 0.94, 0.99), vec3(0.92, 0.88, 0.99), 0.5 + 0.5 * sin(uTime * 1.4 + uv.x * 2.0));
    vec3 outCol = mix(haloCol, shadowCol, clamp(shadowAlpha / max(0.0001, shadowAlpha + halo), 0.0, 1.0));
    float totalAlpha = clamp(shadowAlpha + halo, 0.0, 1.0);
    gl_FragColor = vec4(outCol, totalAlpha);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n = calcNormal(p);
  vec3 v = -rd;

  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.65);

  // Chromatic dispersion & crystalline caustics across ice-silver, pearl, whisper-cyan, soft lavender, pale rose
  float motionScale = mix(1.0, 0.2, uReducedMotion);
  float phaseShift = uTime * 0.85 * motionScale + uThinking * uTime * 1.2;
  vec3 refrR = refract(rd, n, 0.74);
  vec3 refrG = refract(rd, n, 0.78);
  vec3 refrB = refract(rd, n, 0.82);

  float swirlR = sin(refrR.x * 4.4 + refrR.y * 3.8 + phaseShift);
  float swirlG = sin(refrG.y * 4.6 - refrG.z * 3.5 + phaseShift * 1.08);
  float swirlB = cos(refrB.z * 4.2 + refrB.x * 3.9 - phaseShift * 0.94);

  vec3 pearlBase = vec3(0.965, 0.976, 0.992);
  vec3 iceSilver = vec3(0.885, 0.918, 0.965);
  vec3 whisperCyan = vec3(0.765, 0.955, 0.992);
  vec3 softLavender = vec3(0.855, 0.865, 0.996);
  vec3 paleRose = vec3(0.992, 0.875, 0.945);

  float energy = clamp(uSpeaking * (0.45 + uOutput * 0.9) + uThinking * 0.7 + uListening * (0.3 + uInput * 0.8), 0.15, 1.2);
  vec3 caustic = mix(whisperCyan, softLavender, 0.5 + 0.5 * swirlG);
  caustic = mix(caustic, paleRose, 0.35 + 0.35 * swirlR);
  caustic = mix(caustic, iceSilver, 0.25 + 0.25 * swirlB);

  // Internal glass volume tint + subtle depth gradient
  float depthShade = smoothstep(-0.65, 0.65, n.y);
  vec3 bodyColor = mix(iceSilver, pearlBase, depthShade);
  bodyColor = mix(bodyColor, caustic, clamp(fresnel * 0.85 + 0.22 * energy, 0.0, 0.92));

  // Specular highlights: primary soft top-left studio key + crisp secondary rim glint
  vec3 keyLight = normalize(vec3(-0.58, 0.72, 0.65));
  vec3 rimLight = normalize(vec3(0.65, -0.45, 0.55));
  vec3 h1 = normalize(keyLight + v);
  vec3 h2 = normalize(rimLight + v);

  float specBroad = pow(max(dot(n, h1), 0.0), 26.0) * 0.35;
  float specSharp = pow(max(dot(n, h1), 0.0), 140.0) * 0.95;
  float specRim = pow(max(dot(n, h2), 0.0), 42.0) * 0.22;

  // Prismatic edge dispersion ring
  vec3 prismEdge = vec3(
    0.84 + 0.16 * sin(n.x * 5.0 + phaseShift),
    0.92 + 0.08 * cos(n.y * 5.2 - phaseShift),
    0.99
  );

  vec3 col = bodyColor;
  col = mix(col, prismEdge, fresnel * 0.55);
  col += vec3(1.0) * (specBroad + specSharp);
  col += caustic * specRim;

  // Subtle internal core glow when active
  float coreGlow = pow(ndv, 2.2) * (0.04 + uThinking * 0.12 + uSpeaking * uOutput * 0.16);
  col = mix(col, vec3(1.0), clamp(coreGlow, 0.0, 0.35));

  // Soft anti-aliased edge silhouette against #FFFFFF
  float edgeAlpha = smoothstep(0.0, 0.14, ndv + 0.06);
  float orbAlpha = mix(0.84, 0.985, clamp(fresnel * 0.6 + specSharp + 0.45, 0.0, 1.0)) * edgeAlpha;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(orbAlpha, 0.0, 1.0));
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function drawCanvas2dOrb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  phase: CallPhase,
  meter: { input: number; output: number; bass: number; mid: number; treble: number },
  reducedMotion: boolean,
) {
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const motion = reducedMotion ? 0.2 : 1;
  const baseRadius = Math.min(width, height) * 0.285;
  const dynamicScale =
    1 +
    Math.sin(time * 1.4 * motion) * 0.015 +
    (phase === 'speaking' ? meter.output * 0.09 : 0) -
    (phase === 'listening' ? meter.input * 0.03 : 0);
  const r = baseRadius * dynamicScale;

  // Delicate ground contact shadow
  ctx.save();
  ctx.translate(cx, cy + r * 1.24);
  ctx.scale(1, 0.26);
  const shadowGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.95);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.09)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Organic deformed contour path
  ctx.save();
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const ripple =
      phase === 'speaking'
        ? (meter.bass * 0.08 * Math.sin(a * 3 + time * 4 * motion) +
            meter.mid * 0.05 * Math.cos(a * 5 - time * 5 * motion)) *
          r
        : phase === 'listening'
          ? meter.input * 0.045 * Math.sin(a * 4 - time * 3.5 * motion) * r
          : phase === 'thinking'
            ? 0.03 * Math.sin(a * 3 + time * 3.2 * motion) * r
            : 0.01 * Math.sin(a * 2 + time * 1.4 * motion) * r;
    const rad = r + ripple;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.36,
    r * 0.08,
    cx,
    cy,
    r * 1.05,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.45, 'rgba(232, 241, 252, 0.94)');
  grad.addColorStop(0.78, 'rgba(208, 235, 252, 0.9)');
  grad.addColorStop(0.93, 'rgba(229, 224, 252, 0.92)');
  grad.addColorStop(1, 'rgba(249, 224, 240, 0.86)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();

  // Top-left glossy highlight
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.32, cy - r * 0.34, r * 0.22, r * 0.12, -0.65, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.restore();
}

export function LiquidGlassOrb({
  phase,
  getMeterSnapshot,
  onActivate,
  ariaLabel = 'بدء أو إدارة المكالمة',
}: LiquidGlassOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<CallPhase>(phase);
  const meterFnRef = useRef(getMeterSnapshot);
  const [useFallback2d, setUseFallback2d] = useState(false);

  phaseRef.current = phase;
  meterFnRef.current = getMeterSnapshot;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = Boolean(motionQuery?.matches);
    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
    };
    motionQuery?.addEventListener?.('change', onMotionChange);

    const smooth = {
      input: 0,
      output: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      listening: 0,
      thinking: 0,
      speaking: 0,
      connecting: 0,
    };

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(2, Math.round(rect.width * dpr));
      const targetH = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    resizeCanvas();

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resizeCanvas())
        : null;
    observer?.observe(canvas);

    let rafId = 0;
    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let quadBuffer: WebGLBuffer | null = null;
    let isContextLost = false;

    const initWebGl = (): boolean => {
      if (useFallback2d) return false;
      try {
        const ctx = canvas.getContext('webgl', {
          alpha: true,
          antialias: true,
          premultipliedAlpha: false,
          powerPreference: 'high-performance',
        });
        if (!ctx) return false;
        const prog = createProgram(ctx);
        if (!prog) return false;

        const buf = ctx.createBuffer();
        if (!buf) {
          ctx.deleteProgram(prog);
          return false;
        }
        ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
        ctx.bufferData(
          ctx.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          ctx.STATIC_DRAW,
        );

        gl = ctx;
        program = prog;
        quadBuffer = buf;
        return true;
      } catch {
        return false;
      }
    };

    const hasWebGl = initWebGl();
    if (!hasWebGl && !useFallback2d) {
      setUseFallback2d(true);
    }

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      isContextLost = true;
    };
    const handleContextRestored = () => {
      isContextLost = false;
      if (!initWebGl()) {
        setUseFallback2d(true);
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const startTime = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const elapsed = (now - startTime) * 0.001;
      const snap = meterFnRef.current();
      const curPhase = phaseRef.current;

      // Smooth exponential interpolation for liquid motion
      smooth.input += (snap.inputLevel - smooth.input) * 0.24;
      smooth.output += (snap.outputLevel - smooth.output) * 0.26;
      smooth.bass += (snap.bass - smooth.bass) * 0.24;
      smooth.mid += (snap.mid - smooth.mid) * 0.24;
      smooth.treble += (snap.treble - smooth.treble) * 0.24;

      smooth.listening += ((curPhase === 'listening' ? 1 : 0) - smooth.listening) * 0.1;
      smooth.thinking += ((curPhase === 'thinking' ? 1 : 0) - smooth.thinking) * 0.1;
      smooth.speaking += ((curPhase === 'speaking' ? 1 : 0) - smooth.speaking) * 0.14;
      smooth.connecting += ((curPhase === 'connecting' ? 1 : 0) - smooth.connecting) * 0.12;

      if (gl && program && quadBuffer && !isContextLost && !useFallback2d) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        gl.useProgram(program);
        const posLoc = gl.getAttribLocation(program, 'aPosition');
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(gl.getUniformLocation(program, 'uResolution'), canvas.width, canvas.height);
        gl.uniform1f(gl.getUniformLocation(program, 'uTime'), elapsed);
        gl.uniform1f(gl.getUniformLocation(program, 'uInput'), smooth.input);
        gl.uniform1f(gl.getUniformLocation(program, 'uOutput'), smooth.output);
        gl.uniform1f(gl.getUniformLocation(program, 'uBass'), smooth.bass);
        gl.uniform1f(gl.getUniformLocation(program, 'uMid'), smooth.mid);
        gl.uniform1f(gl.getUniformLocation(program, 'uTreble'), smooth.treble);
        gl.uniform1f(gl.getUniformLocation(program, 'uListening'), smooth.listening);
        gl.uniform1f(gl.getUniformLocation(program, 'uThinking'), smooth.thinking);
        gl.uniform1f(gl.getUniformLocation(program, 'uSpeaking'), smooth.speaking);
        gl.uniform1f(gl.getUniformLocation(program, 'uConnecting'), smooth.connecting);
        gl.uniform1f(gl.getUniformLocation(program, 'uReducedMotion'), reducedMotion ? 1.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (useFallback2d) {
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          drawCanvas2dOrb(
            ctx2d,
            canvas.width,
            canvas.height,
            elapsed,
            curPhase,
            smooth,
            reducedMotion,
          );
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      motionQuery?.removeEventListener?.('change', onMotionChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (gl) {
        if (quadBuffer) gl.deleteBuffer(quadBuffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [useFallback2d]);

  return (
    <button
      type="button"
      onClick={onActivate}
      aria-label={ariaLabel}
      className="group relative flex items-center justify-center w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] rounded-full bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 transition-transform duration-300 active:scale-[0.98] cursor-pointer"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full pointer-events-none block"
        aria-hidden="true"
      />
    </button>
  );
}
