/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.0 WebGL1 natural black hair renderer with calm idle wind, passive cursor-sweep
 * parting/sway, smooth emerald fog Light-Wrap lerping, and graceful <img> fallback.
 */

import { type RefObject, useEffect, useRef, useState } from 'react';
import { ELOHIM_FOG_DEFAULT } from './elohimFogShaders';
import {
  buildHairGridGeometry, compileHairShader, createHairTexture,
  HAIR_FRAGMENT_SHADER, HAIR_VERTEX_SHADER,
} from './elohimHairShaders';
import { ELOHIM_HAIR_ASSETS } from './elohimSpriteManifest';

export interface UseElohimHairWebGLOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  rigRef: RefObject<HTMLDivElement | null>;
  assetBase: string;
  hairStackReady: boolean;
  isSpriteVisible: boolean;
  prefersReducedMotion: boolean;
  fogLightWrap?: number;
}

export interface UseElohimHairWebGLResult {
  isWebGLActive: boolean;
}

interface Uniforms {
  uTime: WebGLUniformLocation | null; uWind: WebGLUniformLocation | null;
  uPointerWind: WebGLUniformLocation | null; uPointerPos: WebGLUniformLocation | null;
  uTexBlack: WebGLUniformLocation | null; uFogLightWrap: WebGLUniformLocation | null;
  uFogTint: WebGLUniformLocation | null;
}

interface GlResources {
  gl: WebGLRenderingContext; program: WebGLProgram; vbo: WebGLBuffer;
  ibo: WebGLBuffer; texBlack: WebGLTexture; indexCount: number; u: Uniforms;
}

const BASE_WIND = 0.019;
const MAX_PTR_WIND = 0.045;

function loadHairImage(url: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const img = new Image();
  img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = url;
  if (typeof img.decode === 'function') {
    return img.decode().then(() => (img.naturalWidth > 0 ? img : null)).catch(() => null);
  }
  return new Promise<HTMLImageElement | null>((resolve) => {
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
  });
}

function initGlResources(canvas: HTMLCanvasElement, initialWrap: number): GlResources | null {
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: true, antialias: true,
    preserveDrawingBuffer: true, powerPreference: 'low-power',
  });
  if (!gl) return null;
  const vs = compileHairShader(gl, gl.VERTEX_SHADER, HAIR_VERTEX_SHADER);
  const fs = compileHairShader(gl, gl.FRAGMENT_SHADER, HAIR_FRAGMENT_SHADER);
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const program = gl.createProgram();
  if (!program) { gl.deleteShader(vs); gl.deleteShader(fs); return null; }
  gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }

  const { vertices, indices } = buildHairGridGeometry();
  const vbo = gl.createBuffer(); const ibo = gl.createBuffer(); const texBlack = createHairTexture(gl);
  if (!vbo || !ibo || !texBlack) {
    if (vbo) gl.deleteBuffer(vbo); if (ibo) gl.deleteBuffer(ibo);
    if (texBlack) gl.deleteTexture(texBlack); gl.deleteProgram(program); return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(program, 'aPos'); const aUv = gl.getAttribLocation(program, 'aUv');
  gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

  const loc = (n: string) => gl.getUniformLocation(program, n);
  const u: Uniforms = {
    uTime: loc('uTime'), uWind: loc('uWind'), uPointerWind: loc('uPointerWind'),
    uPointerPos: loc('uPointerPos'), uTexBlack: loc('uTexBlack'),
    uFogLightWrap: loc('uFogLightWrap'), uFogTint: loc('uFogTint'),
  };
  gl.uniform1i(u.uTexBlack, 0);
  gl.uniform3f(u.uFogTint, 0.16, 0.72, 0.48); gl.uniform1f(u.uFogLightWrap, initialWrap);
  gl.uniform1f(u.uPointerWind, 0); gl.uniform2f(u.uPointerPos, 0.5, 0.3);
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, program, vbo, ibo, texBlack, indexCount: indices.length, u };
}

export function useElohimHairWebGL({
  canvasRef, rigRef, assetBase, hairStackReady, isSpriteVisible, prefersReducedMotion,
  fogLightWrap = ELOHIM_FOG_DEFAULT.lightWrap,
}: UseElohimHairWebGLOptions): UseElohimHairWebGLResult {
  const [glReady, setGlReady] = useState(false);
  const [restoreGen, setRestoreGen] = useState(0);
  const fogWrapRef = useRef(fogLightWrap);
  const shouldPause = isSpriteVisible || prefersReducedMotion || !hairStackReady;
  const pausedRef = useRef(shouldPause);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => { fogWrapRef.current = fogLightWrap; }, [fogLightWrap]);
  useEffect(() => { pausedRef.current = shouldPause; if (!shouldPause) wakeRef.current?.(); }, [shouldPause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (typeof window === 'undefined' || !canvas || !hairStackReady || prefersReducedMotion) {
      const id = window.setTimeout(() => setGlReady(false), 0);
      return () => window.clearTimeout(id);
    }
    const res = initGlResources(canvas, fogWrapRef.current);
    if (!res) {
      const id = window.setTimeout(() => setGlReady(false), 0);
      return () => window.clearTimeout(id);
    }

    let disposed = false; let rafId = 0; let blackLoaded = false;
    let simTime = 0; let prevNow = performance.now(); let currentWrap = fogWrapRef.current;
    const ptr = { x: 0.5, y: 0.3, lastX: 0.5, lastT: 0, hasLast: false, vx: 0, wind: 0 };

    const drawFrame = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || pausedRef.current || res.gl.isContextLost()) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now; simTime += dt;

      ptr.vx *= Math.exp(-6.5 * dt);
      if (Math.abs(ptr.vx) < 0.0001) ptr.vx = 0;
      const targetWind = Math.max(-MAX_PTR_WIND, Math.min(MAX_PTR_WIND, ptr.vx));
      ptr.wind += (targetWind - ptr.wind) * (1 - Math.exp(-12.0 * dt));
      if (Math.abs(ptr.wind) < 0.0001 && ptr.vx === 0) ptr.wind = 0;
      currentWrap += (fogWrapRef.current - currentWrap) * (1 - Math.exp(-6.0 * dt));

      res.gl.clear(res.gl.COLOR_BUFFER_BIT);
      res.gl.uniform1f(res.u.uTime, simTime);
      res.gl.uniform1f(res.u.uWind, BASE_WIND);
      res.gl.uniform1f(res.u.uPointerWind, ptr.wind);
      res.gl.uniform2f(res.u.uPointerPos, ptr.x, ptr.y);
      res.gl.uniform1f(res.u.uFogLightWrap, currentWrap);
      res.gl.drawElements(res.gl.TRIANGLES, res.indexCount, res.gl.UNSIGNED_SHORT, 0);
      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (disposed || rafId || !blackLoaded || document.hidden || pausedRef.current) return;
      prevNow = performance.now();
      rafId = window.requestAnimationFrame(drawFrame);
    };
    wakeRef.current = startLoop;

    const rigEl = rigRef.current;
    const onPointerMove = (e: PointerEvent) => {
      if (!rigEl || disposed || pausedRef.current) return;
      const rect = rigEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const now = performance.now();
      const hairProx = Math.max(0, Math.min(1, 1 - Math.max(0, ny - 0.62) / 0.38));
      if (ptr.hasLast && hairProx > 0) {
        const rawVx = (nx - ptr.lastX) / Math.max(0.008, (now - ptr.lastT) / 1000);
        ptr.vx = Math.max(-MAX_PTR_WIND, Math.min(MAX_PTR_WIND, ptr.vx * 0.5 + rawVx * 0.022 * hairProx));
      }
      ptr.x = nx; ptr.y = ny; ptr.lastX = nx; ptr.lastT = now; ptr.hasLast = true;
    };
    const onPointerLeave = () => { ptr.hasLast = false; };

    void loadHairImage(`${assetBase}${ELOHIM_HAIR_ASSETS.hairBlack}`).then((img) => {
      if (!img || disposed || res.gl.isContextLost()) return;
      res.gl.activeTexture(res.gl.TEXTURE0); res.gl.bindTexture(res.gl.TEXTURE_2D, res.texBlack);
      res.gl.pixelStorei(res.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      res.gl.texImage2D(res.gl.TEXTURE_2D, 0, res.gl.RGBA, res.gl.RGBA, res.gl.UNSIGNED_BYTE, img);
      blackLoaded = true; setGlReady(true); startLoop();
    });

    const onVis = () => { if (!document.hidden) startLoop(); };
    const onLost = (e: Event) => {
      e.preventDefault();
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      setGlReady(false);
    };
    const onRestored = () => { if (!disposed) setRestoreGen((g) => g + 1); };

    document.addEventListener('visibilitychange', onVis);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    rigEl?.addEventListener('pointermove', onPointerMove, { passive: true });
    rigEl?.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      disposed = true; wakeRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      rigEl?.removeEventListener('pointermove', onPointerMove);
      rigEl?.removeEventListener('pointerleave', onPointerLeave);
      if (!res.gl.isContextLost()) {
        res.gl.deleteTexture(res.texBlack); res.gl.deleteBuffer(res.vbo);
        res.gl.deleteBuffer(res.ibo); res.gl.deleteProgram(res.program);
      }
    };
  }, [canvasRef, rigRef, assetBase, hairStackReady, prefersReducedMotion, restoreGen]);

  return { isWebGLActive: glReady && hairStackReady && !prefersReducedMotion };
}
