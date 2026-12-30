/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * WebGL 2 shader compilation, uniform location caching, 0.75x refraction FBO,
 * static floor/vortex VAOs, and SAQL packed mesh upload for the NL 3D Optical Wheel.
 */

import { buildVortexVao, type ProceduralMeshHandle } from './wheel3dMath';
import {
  BG_FS,
  FLOOR_FS,
  FLOOR_VS,
  FS_TRI_VS,
  HEAD_FS,
  HEAD_VS,
  MAIN_FS,
  MAIN_VS,
  TUBE_FS,
  TUBE_VS,
  VORTEX_FS,
  VORTEX_VS,
} from './wheel3dShaders';
import {
  b64ToBuf,
  loadPackedSceneOnce,
  type GpuAssetHandle,
  type PackedAsset,
} from './wheel3dTypes';

const BG_UNIFORMS = [
  'uBgTex', 'uBgEnabled', 'uBgExposure', 'uBgAspect', 'uViewAspect', 'uYaw', 'uPitch', 'uOverlayAlpha',
  'uWheelCenter', 'uWheelRadius', 'uWheelAngle', 'uDragTwist', 'uMassPulse', 'uTime',
  'uHallucination', 'uBass', 'uMid', 'uHigh', 'uDropPulse', 'uHueShift', 'uIsFboPass',
] as const;

const MAIN_UNIFORMS = [
  'uModel', 'uView', 'uVP', 'uProj', 'uSceneTex', 'uBgTex', 'uInvRes',
  'uCam', 'uBaseColor', 'uTint', 'uSigma', 'uRough', 'uMetal', 'uActive', 'uHover',
  'uTime', 'uAlphaOverride', 'uBgEnabled', 'uBgExposure', 'uWheelAngle', 'uSpinIntensity',
  'uHallucination', 'uBass', 'uMid', 'uHigh', 'uDropPulse', 'uHueShift', 'uWedgePhase',
  'uMatKind', 'uGlassPass',
] as const;

const FLOOR_UNIFORMS = [
  'uVP', 'uTime', 'uSpeed', 'uWheelAngle', 'uSpinIntensity', 'uActiveRgb',
] as const;

const VORTEX_UNIFORMS = [
  'uModel', 'uVP', 'uTime', 'uWheelAngle', 'uSpinIntensity', 'uSpinDir', 'uActiveRgb',
] as const;

const TUBE_UNIFORMS = [
  'uModel', 'uVP', 'uCam', 'uColor', 'uTime', 'uProgress', 'uHot', 'uDim',
] as const;

const HEAD_UNIFORMS = [
  'uVP', 'uCenterWorld', 'uCamRight', 'uCamUp', 'uSize', 'uPortalOrigin', 'uPortalNormal',
  'uAtlasA', 'uAtlasB', 'uRectA', 'uRectB', 'uBlend', 'uAlpha', 'uClipY',
  'uTime', 'uHallucination', 'uBass', 'uDropPulse', 'uHueShift', 'uEffectMixA', 'uEffectMixB', 'uBurst',
] as const;

export type BgUniformLocs = Record<(typeof BG_UNIFORMS)[number], WebGLUniformLocation | null>;
export type MainUniformLocs = Record<(typeof MAIN_UNIFORMS)[number], WebGLUniformLocation | null>;
export type FloorUniformLocs = Record<(typeof FLOOR_UNIFORMS)[number], WebGLUniformLocation | null>;
export type VortexUniformLocs = Record<(typeof VORTEX_UNIFORMS)[number], WebGLUniformLocation | null>;
export type TubeUniformLocs = Record<(typeof TUBE_UNIFORMS)[number], WebGLUniformLocation | null>;
export type HeadUniformLocs = Record<(typeof HEAD_UNIFORMS)[number], WebGLUniformLocation | null>;

export interface Wheel3DGlResources {
  progBg: WebGLProgram;
  progMain: WebGLProgram;
  progFloor: WebGLProgram;
  progVortex: WebGLProgram;
  progTube: WebGLProgram;
  progHead: WebGLProgram;
  locBg: BgUniformLocs;
  locMain: MainUniformLocs;
  locFloor: FloorUniformLocs;
  locVortex: VortexUniformLocs;
  locTube: TubeUniformLocs;
  locHead: HeadUniformLocs;
  refractFbo: WebGLFramebuffer;
  refractTex: WebGLTexture;
  refractDepth: WebGLRenderbuffer;
  emptyVao: WebGLVertexArrayObject;
  floorVao: WebGLVertexArrayObject;
  headQuadVao: WebGLVertexArrayObject;
  vortexMesh: ProceduralMeshHandle;
  gpuAssets: Record<string, GpuAssetHandle>;
  getFboSize: () => { w: number; h: number };
  isAssetsReady: () => boolean;
  resizeRefractFBO: (mainW: number, mainH: number) => void;
  uploadPackedAsset: (key: string, asset: PackedAsset) => boolean;
  deletePackedAsset: (key: string) => void;
  hasGpuAsset: (key: string) => boolean;
  dispose: () => void;
}

export function createWheel3DGlResources(
  gl: WebGL2RenderingContext,
  isDisposed: () => boolean,
): Wheel3DGlResources {
  const compile = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`Shader error: ${log}`);
    }
    return s;
  };

  const link = (vs: string, fs: string): WebGLProgram => {
    const p = gl.createProgram()!;
    const sv = compile(gl.VERTEX_SHADER, vs);
    const sf = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, sv);
    gl.attachShader(p, sf);
    gl.linkProgram(p);
    gl.deleteShader(sv);
    gl.deleteShader(sf);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error(`Program link error: ${log}`);
    }
    return p;
  };

  const cacheLocs = <T extends string>(prog: WebGLProgram, names: readonly T[]) => {
    const out = {} as Record<T, WebGLUniformLocation | null>;
    for (const n of names) out[n] = gl.getUniformLocation(prog, n);
    return out;
  };

  const progBg = link(FS_TRI_VS, BG_FS);
  const progMain = link(MAIN_VS, MAIN_FS);
  const progFloor = link(FLOOR_VS, FLOOR_FS);
  const progVortex = link(VORTEX_VS, VORTEX_FS);
  const progTube = link(TUBE_VS, TUBE_FS);
  const progHead = link(HEAD_VS, HEAD_FS);

  const locBg = cacheLocs(progBg, BG_UNIFORMS);
  const locMain = cacheLocs(progMain, MAIN_UNIFORMS);
  const locFloor = cacheLocs(progFloor, FLOOR_UNIFORMS);
  const locVortex = cacheLocs(progVortex, VORTEX_UNIFORMS);
  const locTube = cacheLocs(progTube, TUBE_UNIFORMS);
  const locHead = cacheLocs(progHead, HEAD_UNIFORMS);

  const refractFbo = gl.createFramebuffer()!;
  const refractTex = gl.createTexture()!;
  const refractDepth = gl.createRenderbuffer()!;
  let fboW = 1;
  let fboH = 1;
  const fboScale = 0.75;

  const resizeRefractFBO = (mainW: number, mainH: number) => {
    const nw = Math.max(64, Math.floor(mainW * fboScale));
    const nh = Math.max(64, Math.floor(mainH * fboScale));
    if (nw === fboW && nh === fboH) return;
    fboW = nw;
    fboH = nh;
    gl.bindTexture(gl.TEXTURE_2D, refractTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindRenderbuffer(gl.RENDERBUFFER, refractDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, fboW, fboH);

    gl.bindFramebuffer(gl.FRAMEBUFFER, refractFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, refractTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, refractDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  const emptyVao = gl.createVertexArray()!;
  const floorVao = gl.createVertexArray()!;
  gl.bindVertexArray(floorVao);
  const floorBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const headQuadVao = gl.createVertexArray()!;
  gl.bindVertexArray(headQuadVao);
  const headQuadBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, headQuadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const vortexMesh = buildVortexVao(gl);

  const gpuAssets: Record<string, GpuAssetHandle> = {};
  const coreAssetKeys = new Set<string>([
    'wedge',
    'hub',
    'dockKey',
    'art0',
    'art1',
    'art2',
    'art3',
    'art4',
    'art5',
    'art6',
  ]);
  let assetsReady = false;

  const hasGpuAsset = (key: string): boolean =>
    Object.prototype.hasOwnProperty.call(gpuAssets, key);

  const deletePackedAsset = (key: string): void => {
    if (coreAssetKeys.has(key)) return;
    const existing = gpuAssets[key];
    if (!existing) return;
    gl.deleteVertexArray(existing.vao);
    for (const b of existing.buffers) gl.deleteBuffer(b);
    delete gpuAssets[key];
  };

  const uploadPackedAsset = (key: string, a: PackedAsset): boolean => {
    if (isDisposed() || !key || !a || !a.p || !a.n || !a.i || !Array.isArray(a.subs) || a.nv <= 0) {
      return false;
    }
    if (hasGpuAsset(key)) {
      return true;
    }
    const pI16 = new Int16Array(b64ToBuf(a.p));
    const nI8 = new Int8Array(b64ToBuf(a.n));
    const idx = new Uint16Array(b64ToBuf(a.i));
    const pos = new Float32Array(pI16.length);
    const nrm = new Float32Array(nI8.length);
    for (let i = 0; i < a.nv; i += 1) {
      pos[i * 3 + 0] = a.mn[0] + ((pI16[i * 3 + 0] / 32767) * 0.5 + 0.5) * a.sc[0];
      pos[i * 3 + 1] = a.mn[1] + ((pI16[i * 3 + 1] / 32767) * 0.5 + 0.5) * a.sc[1];
      pos[i * 3 + 2] = a.mn[2] + ((pI16[i * 3 + 2] / 32767) * 0.5 + 0.5) * a.sc[2];
      nrm[i * 3 + 0] = nI8[i * 3 + 0] / 127;
      nrm[i * 3 + 1] = nI8[i * 3 + 1] / 127;
      nrm[i * 3 + 2] = nI8[i * 3 + 2] / 127;
    }
    const vao = gl.createVertexArray();
    if (!vao) return false;
    gl.bindVertexArray(vao);
    const bp = gl.createBuffer();
    const bn = gl.createBuffer();
    const bi = gl.createBuffer();
    if (!bp || !bn || !bi) {
      gl.bindVertexArray(null);
      gl.deleteVertexArray(vao);
      if (bp) gl.deleteBuffer(bp);
      if (bn) gl.deleteBuffer(bn);
      if (bi) gl.deleteBuffer(bi);
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bp);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, bn);
    gl.bufferData(gl.ARRAY_BUFFER, nrm, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    gpuAssets[key] = { vao, subs: a.subs, buffers: [bp, bn, bi] };
    return true;
  };

  loadPackedSceneOnce()
    .then((scene) => {
      if (isDisposed()) return;
      for (const [key, a] of Object.entries(scene)) {
        coreAssetKeys.add(key);
        uploadPackedAsset(key, a);
      }
      assetsReady = true;
    })
    .catch(() => {
      /* non-fatal if asset unavailable during test */
    });

  const dispose = () => {
    for (const [key, a] of Object.entries(gpuAssets)) {
      gl.deleteVertexArray(a.vao);
      for (const b of a.buffers) gl.deleteBuffer(b);
      delete gpuAssets[key];
    }
    gl.deleteVertexArray(vortexMesh.vao);
    for (const b of vortexMesh.buffers) gl.deleteBuffer(b);
    gl.deleteVertexArray(headQuadVao);
    gl.deleteBuffer(headQuadBuf);
    gl.deleteVertexArray(floorVao);
    gl.deleteBuffer(floorBuf);
    gl.deleteVertexArray(emptyVao);
    gl.deleteFramebuffer(refractFbo);
    gl.deleteTexture(refractTex);
    gl.deleteRenderbuffer(refractDepth);
    gl.deleteProgram(progBg);
    gl.deleteProgram(progMain);
    gl.deleteProgram(progFloor);
    gl.deleteProgram(progVortex);
    gl.deleteProgram(progTube);
    gl.deleteProgram(progHead);
  };

  return {
    progBg,
    progMain,
    progFloor,
    progVortex,
    progTube,
    progHead,
    locBg,
    locMain,
    locFloor,
    locVortex,
    locTube,
    locHead,
    refractFbo,
    refractTex,
    refractDepth,
    emptyVao,
    floorVao,
    headQuadVao,
    vortexMesh,
    gpuAssets,
    getFboSize: () => ({ w: fboW, h: fboH }),
    isAssetsReady: () => assetsReady,
    resizeRefractFBO,
    uploadPackedAsset,
    deletePackedAsset,
    hasGpuAsset,
    dispose,
  };
}
