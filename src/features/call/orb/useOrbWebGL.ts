/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef, type RefObject } from 'react';
import type { AudioMeterSnapshot, CallOrbEntityMode, CallPhase } from '../callTypes';
import { resolveCallBackgroundImage } from './callBackgroundResolver';
import { computeTargetGeometry, easeBirthCurve, stepSpring } from './orbGeometry';
import { ORB_FRAGMENT_SHADER, ORB_VERTEX_SHADER } from './orbShaders';

export interface UseOrbWebGLParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  entityFrameRef: RefObject<HTMLDivElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  noteHudRef: RefObject<HTMLDivElement | null>;
  phase: CallPhase;
  entityMode: CallOrbEntityMode;
  videoAspect: number;
  artAspect: number;
  isAudioPlaying: boolean;
  audioCurrentTimeRef: RefObject<number>;
  audioVolumeRef: RefObject<number>;
  getMeterSnapshot: () => AudioMeterSnapshot;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function useOrbWebGL(params: UseOrbWebGLParams): void {
  const latestRef = useRef(params);

  useEffect(() => {
    latestRef.current = params;
  });

  useEffect(() => {
    const canvas = latestRef.current.canvasRef.current;
    if (!canvas) return undefined;

    const isCompactViewport = (): boolean =>
      Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
      window.innerWidth <= 767 ||
      document.documentElement?.getAttribute('data-nl-glass-tier') === 'lite';

    const compactAtBoot = isCompactViewport();
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: !compactAtBoot,
      premultipliedAlpha: false,
      powerPreference: compactAtBoot ? 'low-power' : 'high-performance',
    });
    if (!gl) return undefined;

    const vs = compileShader(gl, gl.VERTEX_SHADER, ORB_VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, ORB_FRAGMENT_SHADER);
    if (!vs || !fs) return undefined;

    const prog = gl.createProgram();
    if (!prog) return undefined;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return undefined;
    }
    gl.useProgram(prog);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uniformNames = [
      'uResolution', 'uBgSize', 'uHasBgTex', 'uBgTex',
      'uTime', 'uInput', 'uOutput', 'uBass', 'uMid', 'uTreble',
      'uListening', 'uThinking', 'uSpeaking', 'uConnecting', 'uReducedMotion',
      'uTransient', 'uMorph', 'uBirth', 'uEntityCenter', 'uBoxHalf', 'uCornerR',
      'uFrameBlend', 'uNoteBlend', 'uMercuryVis',
    ] as const;

    const u = Object.fromEntries(
      uniformNames.map((name) => [name, gl.getUniformLocation(prog, name)]),
    ) as Record<(typeof uniformNames)[number], WebGLUniformLocation | null>;

    gl.uniform1i(u.uBgTex, 0);

    let bgTex: WebGLTexture | null = null;
    let hasBgTex = 0;
    let bgW = 1376;
    let bgH = 768;
    let disposed = false;

    void resolveCallBackgroundImage()
      .then(({ image }) => {
        if (disposed || gl.isContextLost()) return;
        bgTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, bgTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        bgW = image.naturalWidth || 1376;
        bgH = image.naturalHeight || 768;
        hasBgTex = 1;
      })
      .catch(() => {
        /* Fallback color remains active */
      });

    const reducedMotionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedMotionMq?.matches ? 1 : 0;
    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches ? 1 : 0;
    };
    reducedMotionMq?.addEventListener?.('change', onMotionChange);

    // Track exact rendered CSS dimensions (supports h-dvh on portrait mobile & desktop resizing)
    let cssW = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth || 1));
    let cssH = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight || 1));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || window.innerWidth || 1));
      cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || window.innerHeight || 1));
      const dpr = Math.min(window.devicePixelRatio || 1, isCompactViewport() ? 1.25 : 2);
      const targetW = Math.max(1, Math.round(cssW * dpr));
      const targetH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const birthStartMs = performance.now();
    const birthDurationMs = 1450;

    // Animated physical state
    const anim = {
      input: 0, output: 0, bass: 0, mid: 0, treble: 0,
      listening: 0, thinking: 0, speaking: 0, connecting: 0,
      energyBase: 0,
      transient: 0,
      morph: 0,
      curHalfW: 124, curHalfH: 124, curCornerR: 124,
      curCenterY: cssH * 0.44,
      velHalfW: 0, velHalfH: 0, velCornerR: 0, velCenterY: 0,
      curFrameBlend: 0, curNoteBlend: 0, curMercuryVis: 1, curContentAlpha: 0,
    };

    let rafId = 0;
    let lastMs = performance.now();

    const tick = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      const t = now * 0.001;
      const cur = latestRef.current;

      const rawBirth = reducedMotion > 0.5 ? 1 : Math.min(1, (now - birthStartMs) / birthDurationMs);
      const birthVal = easeBirthCurve(rawBirth);

      const snap = cur.getMeterSnapshot();
      let bass = snap.bass ?? 0;
      let mid = snap.mid ?? 0;
      let treble = snap.treble ?? 0;
      const input = snap.inputLevel ?? 0;
      let output = snap.outputLevel ?? 0;

      // Rhythmic audio-reactive pulse for 3D Glass Musical Note while song plays
      if (cur.entityMode === 'audio' && cur.isAudioPlaying) {
        const ct = cur.audioCurrentTimeRef.current || t;
        const vol = cur.audioVolumeRef.current ?? 1;
        const kick = Math.pow(Math.abs(Math.sin(ct * 3.55)), 2.4);
        const snare = Math.pow(Math.abs(Math.sin(ct * 7.1 + 1.1)), 3.0);
        const hat = Math.abs(Math.cos(ct * 11.4));
        const sBass = (0.32 + 0.68 * kick) * vol;
        const sMid = (0.26 + 0.56 * snare) * vol;
        const sTreble = (0.22 + 0.48 * hat) * vol;
        bass = Math.max(bass, sBass);
        mid = Math.max(mid, sMid);
        treble = Math.max(treble, sTreble);
        output = Math.max(output, sBass * 0.65 + sMid * 0.35);
      }

      const meterRate = 1 - Math.exp(-12 * dt);
      anim.bass += (bass - anim.bass) * meterRate;
      anim.mid += (mid - anim.mid) * meterRate;
      anim.treble += (treble - anim.treble) * meterRate;
      anim.input += (input - anim.input) * meterRate;
      anim.output += (output - anim.output) * meterRate;

      // Asymmetric onset transient envelope (~22ms fast attack, ~220ms silky release)
      const rawEnergy = Math.min(
        1,
        Math.max(input, output) * 0.65 + bass * 0.55 + mid * 0.35 + treble * 0.2,
      );
      const baseRate = 1 - Math.exp(-4.5 * dt);
      anim.energyBase += (rawEnergy - anim.energyBase) * baseRate;
      const onsetFlux =
        Math.max(0, rawEnergy - anim.energyBase) * 2.6 +
        Math.max(0, rawEnergy - 0.62) * 0.7;
      const targetTransient = rawEnergy > 0.005 ? Math.min(1, onsetFlux) : 0;
      const transientRate =
        targetTransient > anim.transient
          ? 1 - Math.exp(-dt / 0.022)
          : 1 - Math.exp(-dt / 0.22);
      anim.transient += (targetTransient - anim.transient) * transientRate;

      const modeRate = 1 - Math.exp(-6.5 * dt);
      anim.listening += ((cur.phase === 'listening' ? 1 : 0) - anim.listening) * modeRate;
      anim.speaking += ((cur.phase === 'speaking' ? 1 : 0) - anim.speaking) * modeRate;
      anim.thinking += ((cur.phase === 'thinking' ? 1 : 0) - anim.thinking) * modeRate;
      anim.connecting += ((cur.phase === 'connecting' ? 1 : 0) - anim.connecting) * modeRate;

      // Silky frame-by-frame NL <-> Active Voice Mercury Orb morph
      const isIdle = cur.phase === 'idle' || cur.phase === 'error';
      anim.morph += ((isIdle ? 0 : 1) - anim.morph) * (1 - Math.exp(-3.4 * dt));

      const targetGeo = computeTargetGeometry({
        mode: cur.entityMode,
        vw: cssW,
        vh: cssH,
        videoAspect: cur.videoAspect,
        artAspect: cur.artAspect,
      });

      [anim.curHalfW, anim.velHalfW] = stepSpring(anim.curHalfW, anim.velHalfW, targetGeo.halfW, 42, 9.4, dt);
      [anim.curHalfH, anim.velHalfH] = stepSpring(anim.curHalfH, anim.velHalfH, targetGeo.halfH, 42, 9.4, dt);
      [anim.curCornerR, anim.velCornerR] = stepSpring(anim.curCornerR, anim.velCornerR, targetGeo.cornerR, 42, 9.4, dt);
      [anim.curCenterY, anim.velCenterY] = stepSpring(anim.curCenterY, anim.velCenterY, targetGeo.centerY, 38, 9.2, dt);

      anim.curFrameBlend += (targetGeo.frameBlend - anim.curFrameBlend) * (1 - Math.exp(-7.5 * dt));
      anim.curNoteBlend += (targetGeo.noteBlend - anim.curNoteBlend) * (1 - Math.exp(-5.2 * dt));
      anim.curMercuryVis += (targetGeo.mercuryVis - anim.curMercuryVis) * (1 - Math.exp(-8.5 * dt));
      anim.curContentAlpha += (targetGeo.contentAlpha - anim.curContentAlpha) * (1 - Math.exp(-8.0 * dt));

      // Lockstep DOM synchronization
      const cx = cssW * 0.5;
      const hoverY = Math.sin(t * 1.45) * (5.5 * (1 - anim.curFrameBlend * 0.72)) * birthVal * (1 - reducedMotion * 0.8);
      const cy = anim.curCenterY - hoverY;
      const bezel = 6;

      const frameEl = cur.entityFrameRef.current;
      if (frameEl) {
        const nextAlpha = anim.curContentAlpha * Math.min(1, birthVal);
        const nextOpacity = nextAlpha < 0.002 ? '0' : nextAlpha.toFixed(3);
        if (frameEl.style.opacity !== nextOpacity) {
          frameEl.style.opacity = nextOpacity;
        }
        if (nextAlpha >= 0.002) {
          const nextLeft = `${cx.toFixed(1)}px`;
          const nextTop = `${cy.toFixed(1)}px`;
          const nextWidth = `${Math.max(40, anim.curHalfW * 2 * birthVal - bezel * 2).toFixed(1)}px`;
          const nextHeight = `${Math.max(40, anim.curHalfH * 2 * birthVal - bezel * 2).toFixed(1)}px`;
          const nextRadius = `${Math.max(6, anim.curCornerR * birthVal - bezel * 0.6).toFixed(1)}px`;
          if (frameEl.style.left !== nextLeft) frameEl.style.left = nextLeft;
          if (frameEl.style.top !== nextTop) frameEl.style.top = nextTop;
          if (frameEl.style.width !== nextWidth) frameEl.style.width = nextWidth;
          if (frameEl.style.height !== nextHeight) frameEl.style.height = nextHeight;
          if (frameEl.style.borderRadius !== nextRadius) frameEl.style.borderRadius = nextRadius;
        }
      }

      const trigEl = cur.triggerRef.current;
      if (trigEl) {
        const nextTrigLeft = `${cx.toFixed(1)}px`;
        const nextTrigTop = `${cy.toFixed(1)}px`;
        if (trigEl.style.left !== nextTrigLeft) trigEl.style.left = nextTrigLeft;
        if (trigEl.style.top !== nextTrigTop) trigEl.style.top = nextTrigTop;
      }

      const hudEl = cur.noteHudRef.current;
      if (hudEl) {
        const hudTop = Math.min(cssH - 154, cy + anim.curHalfH * birthVal + 20);
        const nextHudTop = `${hudTop.toFixed(1)}px`;
        if (hudEl.style.top !== nextHudTop) hudEl.style.top = nextHudTop;
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uResolution, cssW, cssH);
      gl.uniform2f(u.uBgSize, bgW, bgH);
      gl.uniform1f(u.uHasBgTex, hasBgTex);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uInput, anim.input);
      gl.uniform1f(u.uOutput, anim.output);
      gl.uniform1f(u.uBass, anim.bass);
      gl.uniform1f(u.uMid, anim.mid);
      gl.uniform1f(u.uTreble, anim.treble);
      gl.uniform1f(u.uListening, anim.listening);
      gl.uniform1f(u.uThinking, anim.thinking);
      gl.uniform1f(u.uSpeaking, anim.speaking);
      gl.uniform1f(u.uConnecting, anim.connecting);
      gl.uniform1f(u.uReducedMotion, reducedMotion);
      gl.uniform1f(u.uTransient, anim.transient);
      gl.uniform1f(u.uMorph, anim.morph);
      gl.uniform1f(u.uBirth, birthVal);
      gl.uniform2f(u.uEntityCenter, cx, anim.curCenterY);
      gl.uniform2f(u.uBoxHalf, anim.curHalfW, anim.curHalfH);
      gl.uniform1f(u.uCornerR, anim.curCornerR);
      gl.uniform1f(u.uFrameBlend, anim.curFrameBlend);
      gl.uniform1f(u.uNoteBlend, anim.curNoteBlend);
      gl.uniform1f(u.uMercuryVis, anim.curMercuryVis);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!disposed && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastMs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!document.hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      reducedMotionMq?.removeEventListener?.('change', onMotionChange);
      if (!gl.isContextLost()) {
        if (bgTex) gl.deleteTexture(bgTex);
        gl.deleteBuffer(posBuf);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }, []);
}
