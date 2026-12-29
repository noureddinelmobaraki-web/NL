/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin Image & Live Video backdrop texture controller for WebGL 2 `uBgTex`,
 * defaulting to the NASA JWST First Deep Field space photograph.
 */

import {
  clampVeilOpacity,
  type PageBackgroundEntry,
} from '../../shared/pageBackgroundsClient';
import {
  WHEEL_3D_DEFAULT_SPACE_BG,
  WHEEL_3D_DEFAULT_SPACE_FALLBACK_URL,
  resolveWheel3DAssetUrl,
} from './wheel3dPalette';
import type { Wheel3DEngineState } from './wheel3dTypes';

export interface Wheel3DBackdropController {
  bgTex: WebGLTexture;
  applyBgEntry: (entry: PageBackgroundEntry | null) => void;
  syncVideoFrame: (shouldSkip: boolean) => void;
  dispose: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createWheel3DBackdropController(
  gl: WebGL2RenderingContext,
  getEngine: () => Wheel3DEngineState,
  isDisposed: () => boolean,
): Wheel3DBackdropController {
  const bgTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, bgTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([8, 12, 26, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  let bgVideoEl: HTMLVideoElement | null = null;
  let bgVideoTainted = false;
  let lastUploadedVideoTime = -1;

  const teardownBgVideo = () => {
    if (!bgVideoEl) return;
    try {
      bgVideoEl.pause();
      bgVideoEl.removeAttribute('src');
      bgVideoEl.load();
    } catch {
      /* ignore */
    }
    bgVideoEl = null;
    bgVideoTainted = false;
    lastUploadedVideoTime = -1;
  };

  const uploadImageToBgTex = (img: HTMLImageElement) => {
    if (isDisposed()) return;
    const e = getEngine();
    try {
      e.bgAspect =
        (img.naturalWidth || img.width || 16) / Math.max(1, img.naturalHeight || img.height || 9);
      gl.bindTexture(gl.TEXTURE_2D, bgTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      e.bgEnabled = !e.isOverlay;
    } catch {
      e.bgEnabled = false;
    }
  };

  const loadBgImage = (url: string, fallbackUrl?: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => uploadImageToBgTex(img);
    img.onerror = () => {
      if (fallbackUrl && url !== fallbackUrl) {
        loadBgImage(fallbackUrl);
      } else {
        getEngine().bgEnabled = false;
      }
    };
    img.src = url;
  };

  const applyBgEntry = (entry: PageBackgroundEntry | null) => {
    teardownBgVideo();
    const e = getEngine();
    if (e.isOverlay) {
      e.bgEnabled = false;
      return;
    }
    if (entry && entry.url) {
      const veil = clampVeilOpacity(entry.veilOpacity ?? 0.58);
      e.bgExposure = Math.max(0.30, Math.min(1.25, 1.28 - veil * 0.72));
      if (entry.mediaType === 'video') {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.src = entry.url;
        vid.onloadedmetadata = () => {
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            getEngine().bgAspect = vid.videoWidth / vid.videoHeight;
          }
        };
        vid.onerror = () => {
          teardownBgVideo();
          loadBgImage(
            resolveWheel3DAssetUrl(WHEEL_3D_DEFAULT_SPACE_BG),
            WHEEL_3D_DEFAULT_SPACE_FALLBACK_URL,
          );
        };
        bgVideoEl = vid;
        lastUploadedVideoTime = -1;
        e.bgEnabled = true;
        if (!prefersReducedMotion()) {
          vid.play().catch(() => {
            /* autoplay policy fallback */
          });
        }
      } else {
        loadBgImage(entry.url, resolveWheel3DAssetUrl(WHEEL_3D_DEFAULT_SPACE_BG));
      }
    } else {
      e.bgExposure = 0.84;
      loadBgImage(
        resolveWheel3DAssetUrl(WHEEL_3D_DEFAULT_SPACE_BG),
        WHEEL_3D_DEFAULT_SPACE_FALLBACK_URL,
      );
    }
  };

  const syncVideoFrame = (shouldSkip: boolean) => {
    if (!bgVideoEl) return;
    if (shouldSkip || prefersReducedMotion()) {
      if (!bgVideoEl.paused) bgVideoEl.pause();
      if (lastUploadedVideoTime < 0 && bgVideoEl.readyState >= 2 && !bgVideoTainted) {
        try {
          gl.bindTexture(gl.TEXTURE_2D, bgTex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bgVideoEl);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          lastUploadedVideoTime = bgVideoEl.currentTime;
        } catch {
          bgVideoTainted = true;
          getEngine().bgEnabled = false;
        }
      }
      return;
    }
    if (bgVideoEl.paused && !bgVideoTainted) {
      bgVideoEl.play().catch(() => {
        /* ignore */
      });
    }
    if (
      !bgVideoTainted &&
      bgVideoEl.readyState >= 2 &&
      bgVideoEl.currentTime !== lastUploadedVideoTime
    ) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, bgTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bgVideoEl);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        lastUploadedVideoTime = bgVideoEl.currentTime;
      } catch {
        bgVideoTainted = true;
        getEngine().bgEnabled = false;
      }
    }
  };

  const dispose = () => {
    teardownBgVideo();
    gl.deleteTexture(bgTex);
  };

  return { bgTex, applyBgEntry, syncVideoFrame, dispose };
}
