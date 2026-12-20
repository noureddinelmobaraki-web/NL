/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * WebGL1 5-Tail Wind + Kajiya-Kay PBR hair renderer for Elohim Concierge V5.5.
 * Graceful fallback to static `<img>` on unsupported devices or WebGL context loss.
 */

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  buildHairGridGeometry, compileHairShader, createHairTexture,
  HAIR_COLOR_PRESETS, HAIR_FRAGMENT_SHADER, HAIR_VERTEX_SHADER,
} from './elohimHairShaders';
import { ELOHIM_HAIR_ASSETS } from './elohimSpriteManifest';
import type { ElohimHairMode } from './elohimTypes';

export interface UseElohimHairWebGLOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  assetBase: string;
  hairMode: ElohimHairMode;
  hairStackReady: boolean;
  isSpriteVisible: boolean;
  isBaldActive: boolean;
  prefersReducedMotion: boolean;
}

export interface UseElohimHairWebGLResult {
  isWebGLActive: boolean;
  triggerGust: (strength?: number) => void;
}

interface Uniforms {
  uTime: WebGLUniformLocation | null;
  uWind: WebGLUniformLocation | null;
  uTexBlack: WebGLUniformLocation | null;
  uTexWhite: WebGLUniformLocation | null;
  uUseBlack: WebGLUniformLocation | null;
  uRootCol: WebGLUniformLocation | null;
  uMidCol: WebGLUniformLocation | null;
  uTipCol: WebGLUniformLocation | null;
  uSpec1: WebGLUniformLocation | null;
  uSpec2: WebGLUniformLocation | null;
}

interface GlResources {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  texBlack: WebGLTexture;
  texWhite: WebGLTexture;
  indexCount: number;
  u: Uniforms;
}

const BASE_WIND = 0.019;
const MAX_GUST = 0.048;

function loadHairImage(url: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.src = url;
  if (typeof img.decode === 'function') {
    return img.decode().then(() => (img.naturalWidth > 0 ? img : null)).catch(() => null);
  }
  return new Promise<HTMLImageElement | null>((resolve) => {
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
  });
}

function initGlResources(canvas: HTMLCanvasElement): GlResources | null {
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
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  const texBlack = createHairTexture(gl);
  const texWhite = createHairTexture(gl);
  if (!vbo || !ibo || !texBlack || !texWhite) {
    if (vbo) gl.deleteBuffer(vbo); if (ibo) gl.deleteBuffer(ibo);
    if (texBlack) gl.deleteTexture(texBlack); if (texWhite) gl.deleteTexture(texWhite);
    gl.deleteProgram(program); return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(program, 'aPos');
  const aUv = gl.getAttribLocation(program, 'aUv');
  gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

  const loc = (name: string) => gl.getUniformLocation(program, name);
  const u: Uniforms = {
    uTime: loc('uTime'), uWind: loc('uWind'), uTexBlack: loc('uTexBlack'), uTexWhite: loc('uTexWhite'),
    uUseBlack: loc('uUseBlack'), uRootCol: loc('uRootCol'), uMidCol: loc('uMidCol'),
    uTipCol: loc('uTipCol'), uSpec1: loc('uSpec1'), uSpec2: loc('uSpec2'),
  };
  gl.uniform1i(u.uTexBlack, 0); gl.uniform1i(u.uTexWhite, 1);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, program, vbo, ibo, texBlack, texWhite, indexCount: indices.length, u };
}

function uploadPreset(res: GlResources, mode: ElohimHairMode): void {
  const { gl, u } = res;
  const p = HAIR_COLOR_PRESETS[mode];
  gl.uniform1f(u.uUseBlack, p.useBlack);
  gl.uniform3f(u.uRootCol, p.root[0], p.root[1], p.root[2]);
  gl.uniform3f(u.uMidCol, p.mid[0], p.mid[1], p.mid[2]);
  gl.uniform3f(u.uTipCol, p.tip[0], p.tip[1], p.tip[2]);
  gl.uniform3f(u.uSpec1, p.s1[0], p.s1[1], p.s1[2]);
  gl.uniform3f(u.uSpec2, p.s2[0], p.s2[1], p.s2[2]);
}

export function useElohimHairWebGL({
  canvasRef, assetBase, hairMode, hairStackReady, isSpriteVisible, isBaldActive, prefersReducedMotion,
}: UseElohimHairWebGLOptions): UseElohimHairWebGLResult {
  const [glReady, setGlReady] = useState(false);
  const [restoreGen, setRestoreGen] = useState(0);
  const modeRef = useRef<ElohimHairMode>(hairMode);
  const pausedRef = useRef(isSpriteVisible || isBaldActive || prefersReducedMotion || !hairStackReady);
  const gustRef = useRef(0);
  const resRef = useRef<GlResources | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);

  const shouldPause = isSpriteVisible || isBaldActive || prefersReducedMotion || !hairStackReady;
  useEffect(() => {
    modeRef.current = hairMode;
    if (resRef.current) uploadPreset(resRef.current, hairMode);
  }, [hairMode]);

  useEffect(() => {
    pausedRef.current = shouldPause;
    if (!shouldPause) wakeRef.current?.();
  }, [shouldPause]);

  const triggerGust = useCallback((strength = 1) => {
    gustRef.current = Math.min(MAX_GUST, gustRef.current + Math.max(0.2, strength) * 0.022);
    wakeRef.current?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (typeof window === 'undefined' || !canvas || !hairStackReady || prefersReducedMotion) {
      const id = window.setTimeout(() => setGlReady(false), 0);
      return () => window.clearTimeout(id);
    }
    const res = initGlResources(canvas);
    if (!res) {
      const id = window.setTimeout(() => setGlReady(false), 0);
      return () => window.clearTimeout(id);
    }
    resRef.current = res;
    uploadPreset(res, modeRef.current);

    let disposed = false; let rafId = 0; let blackLoaded = false; let whiteLoaded = false;
    let simTime = 0; let prevNow = performance.now();

    const drawFrame = (now: number) => {
      rafId = 0;
      if (disposed || document.hidden || pausedRef.current || res.gl.isContextLost()) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now; simTime += dt;
      gustRef.current *= Math.exp(-2.8 * dt);
      if (gustRef.current < 0.0002) gustRef.current = 0;
      res.gl.clear(res.gl.COLOR_BUFFER_BIT);
      res.gl.uniform1f(res.u.uTime, simTime);
      res.gl.uniform1f(res.u.uWind, BASE_WIND + gustRef.current);
      res.gl.drawElements(res.gl.TRIANGLES, res.indexCount, res.gl.UNSIGNED_SHORT, 0);
      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (disposed || rafId || !blackLoaded || document.hidden || pausedRef.current) return;
      prevNow = performance.now();
      rafId = window.requestAnimationFrame(drawFrame);
    };
    wakeRef.current = startLoop;

    const uploadTex = (unit: number, tex: WebGLTexture, img: HTMLImageElement) => {
      if (disposed || res.gl.isContextLost()) return;
      res.gl.activeTexture(unit); res.gl.bindTexture(res.gl.TEXTURE_2D, tex);
      res.gl.pixelStorei(res.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      res.gl.texImage2D(res.gl.TEXTURE_2D, 0, res.gl.RGBA, res.gl.RGBA, res.gl.UNSIGNED_BYTE, img);
    };

    void loadHairImage(`${assetBase}${ELOHIM_HAIR_ASSETS.hairBlack}`).then((img) => {
      if (!img || disposed) return;
      uploadTex(res.gl.TEXTURE0, res.texBlack, img); blackLoaded = true;
      if (modeRef.current === 'black' || whiteLoaded) { setGlReady(true); startLoop(); }
    });
    void loadHairImage(`${assetBase}${ELOHIM_HAIR_ASSETS.hairWhite}`).then((img) => {
      if (!img || disposed) return;
      uploadTex(res.gl.TEXTURE1, res.texWhite, img); whiteLoaded = true;
      if (blackLoaded) { setGlReady(true); startLoop(); }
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

    return () => {
      disposed = true; wakeRef.current = null; resRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (!res.gl.isContextLost()) {
        res.gl.deleteTexture(res.texBlack); res.gl.deleteTexture(res.texWhite);
        res.gl.deleteBuffer(res.vbo); res.gl.deleteBuffer(res.ibo); res.gl.deleteProgram(res.program);
      }
    };
  }, [canvasRef, assetBase, hairStackReady, prefersReducedMotion, restoreGen]);

  return { isWebGLActive: glReady && hairStackReady && !prefersReducedMotion, triggerGust };
}
