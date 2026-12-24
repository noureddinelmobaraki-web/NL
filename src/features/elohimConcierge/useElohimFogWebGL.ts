/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.0 Dual-layer Silent Hill WebGL1 fog renderer driven by a single shared rAF loop.
 * Smooth custom-backdrop blending (uHasMedia), adaptive FPS limiting, visibility
 * auto-pause, context-loss recovery, and zero per-frame React re-renders.
 */

import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  ELOHIM_FOG_DEFAULT, FOG_BACK_FS, FOG_FRONT_FS, FOG_STATE_MODIFIERS, FOG_VS,
  type FogDeviceTier, getFogDeviceTier, withFogTierDefine,
} from './elohimFogShaders';
import type { ElohimStageState } from './elohimTypes';

export interface UseElohimFogWebGLOptions {
  backCanvasRef: RefObject<HTMLCanvasElement | null>;
  frontCanvasRef: RefObject<HTMLCanvasElement | null>;
  stageState?: ElohimStageState;
  hasCustomBackdrop?: boolean;
  prefersReducedMotion?: boolean;
}

export interface UseElohimFogWebGLResult {
  webglActive: boolean;
  deviceTier: FogDeviceTier;
}

interface FogPassResources {
  gl: WebGLRenderingContext; program: WebGLProgram; vbo: WebGLBuffer;
  width: number; height: number;
  uTime: WebGLUniformLocation | null; uRes: WebGLUniformLocation | null;
  uDensity: WebGLUniformLocation | null; uLight: WebGLUniformLocation | null;
  uExtra: WebGLUniformLocation | null; uHasMedia: WebGLUniformLocation | null;
}

interface LerpState {
  backDensity: number; frontDensity: number; lightGlow: number; speed: number;
  faceClear: number; pulseAmp: number; pulseHz: number; hasMedia: number;
}

const FULLSCREEN_TRI = new Float32Array([-1, -1, 3, -1, -1, 3]);
const LERP_RATE = 4.2;
const MEDIA_LERP_RATE = 3.6;

function compileFogShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
  return sh;
}

function initFogPass(
  canvas: HTMLCanvasElement, fsSrc: string, extraName: string,
  width: number, height: number, bindHasMedia: boolean,
): FogPassResources | null {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: true, antialias: false,
    depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power',
  });
  if (!gl) return null;
  const vs = compileFogShader(gl, gl.VERTEX_SHADER, FOG_VS);
  const fs = compileFogShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return null; }
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
  const vbo = gl.createBuffer();
  if (!vbo) { gl.deleteProgram(program); return null; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRI, gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  const loc = (n: string) => gl.getUniformLocation(program, n);
  return {
    gl, program, vbo, width, height,
    uTime: loc('uTime'), uRes: loc('uRes'), uDensity: loc('uDensity'),
    uLight: loc('uLight'), uExtra: loc(extraName),
    uHasMedia: bindHasMedia ? loc('uHasMedia') : null,
  };
}

function disposeFogPass(pass: FogPassResources | null): void {
  if (!pass || pass.gl.isContextLost()) return;
  pass.gl.deleteBuffer(pass.vbo);
  pass.gl.deleteProgram(pass.program);
  pass.gl.getExtension('WEBGL_lose_context')?.loseContext();
}

const expLerp = (cur: number, target: number, alpha: number): number => cur + (target - cur) * alpha;

function drawPass(
  pass: FogPassResources, fogTime: number, density: number,
  light: number, extra: number, hasMedia: number, clear: boolean,
): void {
  if (clear) pass.gl.clear(pass.gl.COLOR_BUFFER_BIT);
  pass.gl.uniform1f(pass.uTime, fogTime);
  pass.gl.uniform2f(pass.uRes, pass.width, pass.height);
  pass.gl.uniform1f(pass.uDensity, density);
  pass.gl.uniform1f(pass.uLight, light);
  pass.gl.uniform1f(pass.uExtra, extra);
  if (pass.uHasMedia) pass.gl.uniform1f(pass.uHasMedia, hasMedia);
  pass.gl.drawArrays(pass.gl.TRIANGLES, 0, 3);
}

export function useElohimFogWebGL({
  backCanvasRef, frontCanvasRef, stageState = 'idle',
  hasCustomBackdrop = false, prefersReducedMotion = false,
}: UseElohimFogWebGLOptions): UseElohimFogWebGLResult {
  const [webglFailed, setWebglFailed] = useState(false);
  const [restoreGen, setRestoreGen] = useState(0);
  const deviceTier = useMemo(() => getFogDeviceTier(prefersReducedMotion), [prefersReducedMotion]);
  const enabled = deviceTier !== 'reduced';
  const stateRef = useRef<ElohimStageState>(stageState);
  const hasMediaRef = useRef<number>(hasCustomBackdrop ? 1 : 0);

  useEffect(() => { stateRef.current = stageState; }, [stageState]);
  useEffect(() => { hasMediaRef.current = hasCustomBackdrop ? 1 : 0; }, [hasCustomBackdrop]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const backCanvas = backCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    if (!backCanvas || !frontCanvas) return;

    const width = deviceTier === 'high' ? 320 : 240;
    const height = deviceTier === 'high' ? 240 : 180;
    const minFrameMs = deviceTier === 'high' ? 1000 / 60 : 1000 / 30;
    const backPass = initFogPass(backCanvas, withFogTierDefine(FOG_BACK_FS, deviceTier), 'uRayBoost', width, height, true);
    const frontPass = initFogPass(frontCanvas, withFogTierDefine(FOG_FRONT_FS, deviceTier), 'uFaceClear', width, height, false);
    if (!backPass || !frontPass) {
      disposeFogPass(backPass); disposeFogPass(frontPass);
      const id = window.setTimeout(() => setWebglFailed(true), 0);
      return () => window.clearTimeout(id);
    }

    const m0 = FOG_STATE_MODIFIERS[stateRef.current];
    const cur: LerpState = {
      backDensity: ELOHIM_FOG_DEFAULT.backDensity * m0.backDensityMul,
      frontDensity: ELOHIM_FOG_DEFAULT.frontDensity * m0.frontDensityMul,
      lightGlow: ELOHIM_FOG_DEFAULT.lightGlow * m0.lightGlowMul,
      speed: ELOHIM_FOG_DEFAULT.speed * m0.speedMul,
      faceClear: m0.faceClearScale, pulseAmp: m0.pulseAmp,
      pulseHz: m0.pulseHz, hasMedia: hasMediaRef.current,
    };

    let disposed = false; let rafId = 0; let fogTime = 0; let wallTime = 0;
    let prevNow = performance.now(); let lastDrawAt = 0;

    const drawFrame = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || backPass.gl.isContextLost() || frontPass.gl.isContextLost()) return;
      if (now - lastDrawAt < minFrameMs * 0.92) { rafId = window.requestAnimationFrame(drawFrame); return; }
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
      prevNow = now; lastDrawAt = now;

      const mod = FOG_STATE_MODIFIERS[stateRef.current];
      const a = 1 - Math.exp(-LERP_RATE * dt);
      const am = 1 - Math.exp(-MEDIA_LERP_RATE * dt);
      cur.backDensity = expLerp(cur.backDensity, ELOHIM_FOG_DEFAULT.backDensity * mod.backDensityMul, a);
      cur.frontDensity = expLerp(cur.frontDensity, ELOHIM_FOG_DEFAULT.frontDensity * mod.frontDensityMul, a);
      cur.lightGlow = expLerp(cur.lightGlow, ELOHIM_FOG_DEFAULT.lightGlow * mod.lightGlowMul, a);
      cur.speed = expLerp(cur.speed, ELOHIM_FOG_DEFAULT.speed * mod.speedMul, a);
      cur.faceClear = expLerp(cur.faceClear, mod.faceClearScale, a);
      cur.pulseAmp = expLerp(cur.pulseAmp, mod.pulseAmp, a);
      cur.pulseHz = expLerp(cur.pulseHz, mod.pulseHz, a);
      cur.hasMedia = expLerp(cur.hasMedia, hasMediaRef.current, am);

      fogTime = (fogTime + dt * cur.speed) % 3600;
      wallTime = (wallTime + dt) % 3600;
      const pulse = 1 + Math.sin(wallTime * cur.pulseHz * Math.PI * 2) * cur.pulseAmp;
      const liveLight = cur.lightGlow * pulse;
      const rayBoost = 1 + Math.max(0, pulse - 1) * 2.2;

      drawPass(backPass, fogTime, cur.backDensity, liveLight, rayBoost, cur.hasMedia, cur.hasMedia > 0.001);
      drawPass(frontPass, fogTime, cur.frontDensity, liveLight, cur.faceClear, 0, true);
      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (disposed || rafId || document.hidden) return;
      prevNow = performance.now();
      rafId = window.requestAnimationFrame(drawFrame);
    };
    const onVis = () => {
      if (document.hidden && rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      else if (!document.hidden) startLoop();
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      setWebglFailed(true);
    };
    const onRestored = () => { if (!disposed) { setWebglFailed(false); setRestoreGen((g) => g + 1); } };

    document.addEventListener('visibilitychange', onVis);
    backCanvas.addEventListener('webglcontextlost', onLost);
    frontCanvas.addEventListener('webglcontextlost', onLost);
    backCanvas.addEventListener('webglcontextrestored', onRestored);
    frontCanvas.addEventListener('webglcontextrestored', onRestored);
    startLoop();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      backCanvas.removeEventListener('webglcontextlost', onLost);
      frontCanvas.removeEventListener('webglcontextlost', onLost);
      backCanvas.removeEventListener('webglcontextrestored', onRestored);
      frontCanvas.removeEventListener('webglcontextrestored', onRestored);
      disposeFogPass(backPass); disposeFogPass(frontPass);
    };
  }, [backCanvasRef, frontCanvasRef, enabled, deviceTier, restoreGen]);

  return { webglActive: enabled && !webglFailed, deviceTier };
}
