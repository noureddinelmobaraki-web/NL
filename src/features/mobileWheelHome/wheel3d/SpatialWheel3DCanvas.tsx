/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * SpatialWheel3DCanvas — Pure WebGL 2 Photorealistic Borosilicate Optical Crystal
 * 3D Radial Wheel Host Component for Home (`/`) and Dynamic Island (`mode="overlay"`).
 * Renders all 47 original bespoke SVG Spirit Cards projected at the 3D conduit endpoints
 * with zero prototype/debug docks and locked 60 FPS performance.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MobileWheelIcon } from '../MobileWheelIcon';
import { isNativeMultiTabClick, resolveWheelDestinationHref } from '../wheelDestinationLink';
import {
  prefetchSpiritSlice,
  useSpiritSliceLoader,
} from '../spiritCards/hooks/useSpiritSliceLoader';
import { resolveSpiritPalette } from '../spiritCards/spiritCardTypes';
import '../spiritCards/spiritCards.css';
import { playWorldPortal, silenceWheelAudio, unlockWheelAudio } from '../wheelAudioEngine';
import { M4 } from './wheel3dMath';
import { resolveWorldVisual } from './wheel3dPalette';
import { createWheel3DBackdropController } from './wheel3dBackdropMedia';
import { createWheel3DGlResources } from './wheel3dGlSetup';
import { attachWheel3DInteractions } from './wheel3dInteraction';
import { createWheel3DLayoutManager } from './wheel3dLayoutBuilder';
import { createWheel3DRenderer } from './wheel3dRenderer';
import {
  createIdleHallucinationState,
  type HallucinationControllerHandle,
  type SpatialWheel3DCanvasProps,
  type Wheel3DEngineState,
  type WheelMorphGlApi,
} from './wheel3dTypes';
import './spatialWheel3d.css';

export type { SpatialWheel3DCanvasProps } from './wheel3dTypes';

export const SpatialWheel3DCanvas: React.FC<SpatialWheel3DCanvasProps> = React.memo(
  ({
    slices,
    activeIdx,
    onActiveIdxChange,
    isDesktop,
    isOverlay,
    isInteractive,
    paused,
    isAdminUser,
    hiddenOrbSet,
    backgroundEntry,
    onWarmItem,
    onLaunchItem,
    onCloseOverlay,
    onWebglReadyChange,
    onWorldOpenChange,
    closeWorldSignal = 0,
  }) => {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const cardElsRef = useRef<Array<HTMLAnchorElement | null>>([]);
    const wakeRef = useRef<(() => void) | null>(null);
    const hallucinationCtrlRef = useRef<HallucinationControllerHandle | null>(null);
    const lastEmittedIdxRef = useRef<number>(slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0);

    const emitActiveIdx = useCallback(
      (nextIdx: number) => {
        lastEmittedIdxRef.current = nextIdx;
        onActiveIdxChange(nextIdx);
      },
      [onActiveIdxChange],
    );
    const [isWorldOpen, setIsWorldOpen] = useState(false);
    const [hoverSlot, setHoverSlot] = useState(-1);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const toastTimerRef = useRef<number | null>(null);

    const showToast = useCallback((msg: string) => {
      setToastMsg(msg);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToastMsg(null);
      }, 2100);
    }, []);

    useEffect(() => {
      return () => {
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      };
    }, []);

    const safeIdx = slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0;
    const activeSlice = slices[safeIdx] ?? null;
    const activeVisual = useMemo(
      () =>
        activeSlice
          ? resolveWorldVisual(activeSlice.id, safeIdx)
          : resolveWorldVisual('watch', 0),
      [activeSlice, safeIdx],
    );

    // Lazy-load the active world's bespoke SVG Spirit Cards & prefetch adjacent worlds
    const { registry: spiritRegistry } = useSpiritSliceLoader(activeSlice?.id);
    useEffect(() => {
      if (slices.length < 2) return;
      const nextSlice = slices[(safeIdx + 1) % slices.length];
      const prevSlice = slices[(safeIdx - 1 + slices.length) % slices.length];
      prefetchSpiritSlice(nextSlice?.id);
      prefetchSpiritSlice(prevSlice?.id);
    }, [safeIdx, slices]);

    const handleSetIsWorldOpen = useCallback(
      (open: boolean, silent = false) => {
        setIsWorldOpen((prev) => {
          if (!silent && prev !== open) {
            playWorldPortal(open, true);
          }
          return open;
        });
        onWorldOpenChange?.(open);
      },
      [onWorldOpenChange],
    );

    const engineRef = useRef<Wheel3DEngineState>({
      slices,
      activeIdx: safeIdx,
      isOpen: false,
      isMobile: !isDesktop,
      isOverlay,
      isInteractive,
      paused,
      hoverWedge: -1,
      hoverSlot: -1,
      dive: 0.0,
      diveVel: 0.0,
      wheelAngle: Math.PI,
      wheelVel: 0.0,
      smoothedSpin: 0.0,
      lastSpinDir: 1.0,
      snapTarget: null,
      hubGearAngle: 0.0,
      spinState: 'idle',
      spacetimeTwist: 0.0,
      spacetimeTwistVel: 0.0,
      spacetimeMass: 0.35,
      spacetimePhase: 0.0,
      introActive: !isOverlay,
      introElapsed: 0.0,
      switchDir: 1.0,
      userYaw: 0.0,
      userPitchOff: 0.0,
      userDistOff: 0.0,
      targetUserYaw: 0.0,
      targetUserPitchOff: 0.0,
      targetUserDistOff: 0.0,
      orbitYawVel: 0.0,
      orbitPitchVel: 0.0,
      panX: 0.0,
      panY: 0.0,
      targetPanX: 0.0,
      targetPanY: 0.0,
      lastInvWheelVP: M4.ident(),
      liftHeights: new Float32Array(7),
      bgEnabled: !isOverlay,
      bgExposure: 0.84,
      bgAspect: 16 / 9,
      dragMode: null,
      hubSpinChargeSec: 0,
      hubSpinGraceSec: 0,
      hallucinationPhase: 'idle',
      hallucinationActive: false,
      hallucinationLoading: false,
      hallucination: createIdleHallucinationState(),
      hallucinationUnwinding: false,
      hallucinationUnwindYaw: 0,
      hallucinationUnwindYawVel: 0,
      hallucinationUnwindPitch: 0,
      hallucinationUnwindPitchVel: 0,
      hallucinationUnwindRoll: 0,
      hallucinationUnwindRollVel: 0,
      hallucinationUnwindZoom: 0,
      hallucinationUnwindZoomVel: 0,
      hallucinationUnwindWTiltX: 0,
      hallucinationUnwindWTiltXVel: 0,
      hallucinationUnwindWYaw: 0,
      hallucinationUnwindWYawVel: 0,
      hallucinationUnwindWRoll: 0,
      hallucinationUnwindWRollVel: 0,
      onActiveIdxChange: emitActiveIdx,
      onLaunchItem,
      onWarmItem,
      onCloseOverlay,
      onPrewarmHallucination: undefined,
      onAbortPrewarmHallucination: undefined,
      onTriggerHallucination: undefined,
      stepHallucinationFn: null,
      showToast,
      setIsWorldOpen: handleSetIsWorldOpen,
      setHoverSlot,
      rebuildLayoutsFn: null,
      applyBgFn: null,
    });

    const st = engineRef.current;
    st.slices = slices;
    st.isMobile = !isDesktop;
    st.isOverlay = isOverlay;
    st.isInteractive = isInteractive;
    st.paused = paused;
    st.hoverSlot = hoverSlot;
    st.onActiveIdxChange = emitActiveIdx;
    st.onLaunchItem = onLaunchItem;
    st.onWarmItem = onWarmItem;
    st.onCloseOverlay = onCloseOverlay;
    st.showToast = showToast;
    st.setIsWorldOpen = handleSetIsWorldOpen;
    st.setHoverSlot = setHoverSlot;

    const sliceCount = Math.max(1, slices.length);
    const stepRad = (Math.PI * 2) / sliceCount;

    const snapAngleForWorld = useCallback(
      (idx: number, currentAngle: number) => {
        const base = Math.PI - idx * stepRad;
        let diff = (base - currentAngle) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return currentAngle + diff;
      },
      [stepRad],
    );

    const resetCamera = useCallback(() => {
      const e = engineRef.current;
      e.targetUserYaw = 0.0;
      e.targetUserPitchOff = 0.0;
      e.targetUserDistOff = 0.0;
      e.targetPanX = 0.0;
      e.targetPanY = 0.0;
      e.orbitYawVel = 0.0;
      e.orbitPitchVel = 0.0;
    }, []);

    const selectWorld = useCallback(
      (idx: number, autoOpen = true) => {
        const e = engineRef.current;
        const count = Math.max(1, e.slices.length);
        const next = ((idx % count) + count) % count;
        e.activeIdx = next;
        e.spinState = 'idle';
        e.wheelVel = 0;
        const targetA = snapAngleForWorld(next, e.wheelAngle);
        e.switchDir = targetA >= e.wheelAngle ? 1.0 : -1.0;
        e.snapTarget = targetA;
        emitActiveIdx(next);
        if (autoOpen) {
          e.isOpen = true;
          handleSetIsWorldOpen(true);
          resetCamera();
        }
        wakeRef.current?.();
      },
      [emitActiveIdx, handleSetIsWorldOpen, resetCamera, snapAngleForWorld],
    );

    const closeWorld = useCallback(() => {
      const e = engineRef.current;
      if (!e.isOpen) return;
      e.switchDir = -1.0;
      e.isOpen = false;
      handleSetIsWorldOpen(false);
      resetCamera();
    }, [handleSetIsWorldOpen, resetCamera]);

    useEffect(() => {
      if (closeWorldSignal > 0) {
        closeWorld();
      }
    }, [closeWorld, closeWorldSignal]);

    useEffect(() => {
      const e = engineRef.current;
      if (lastEmittedIdxRef.current === safeIdx) return;
      lastEmittedIdxRef.current = safeIdx;
      if (e.spinState !== 'idle' || e.dragMode === 'spin' || Math.abs(e.wheelVel) > 0.45) {
        return;
      }
      if (e.activeIdx !== safeIdx) {
        e.activeIdx = safeIdx;
        e.wheelVel = 0;
        e.snapTarget = snapAngleForWorld(safeIdx, e.wheelAngle);
      }
    }, [safeIdx, snapAngleForWorld]);

    useEffect(() => {
      if (isOverlay && !isInteractive) {
        engineRef.current.isOpen = false;
        engineRef.current.spinState = 'idle';
        engineRef.current.wheelVel = 0;
        handleSetIsWorldOpen(false, true);
        setHoverSlot(-1);
        silenceWheelAudio(false);
      }
    }, [handleSetIsWorldOpen, isInteractive, isOverlay]);

    useEffect(() => {
      hallucinationCtrlRef.current?.setPaused(paused || !isInteractive);
      if (paused) {
        silenceWheelAudio(false);
      } else if (isInteractive) {
        wakeRef.current?.();
      }
    }, [isInteractive, paused]);

    useEffect(() => {
      engineRef.current.rebuildLayoutsFn?.();
    }, [isDesktop, slices]);

    useEffect(() => {
      engineRef.current.applyBgFn?.(backgroundEntry);
    }, [backgroundEntry, isOverlay]);

    useEffect(() => {
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;

      let gl: WebGL2RenderingContext | null = null;
      try {
        gl = canvas.getContext('webgl2', {
          antialias: true,
          alpha: true,
          premultipliedAlpha: true,
          powerPreference: 'high-performance',
        });
      } catch {
        gl = null;
      }
      if (!gl) {
        onWebglReadyChange?.(false);
        return;
      }

      onWebglReadyChange?.(true);

      let disposed = false;
      let rafId = 0;
      const isDisposed = () => disposed;
      const getEngine = () => engineRef.current;

      const res = createWheel3DGlResources(gl, isDisposed);
      const backdrop = createWheel3DBackdropController(gl, getEngine, isDisposed);
      const layouts = createWheel3DLayoutManager(gl, getEngine, isDisposed);

      engineRef.current.applyBgFn = backdrop.applyBgEntry;
      engineRef.current.rebuildLayoutsFn = layouts.rebuildLayouts;
      backdrop.applyBgEntry(backgroundEntry);
      layouts.rebuildLayouts();

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(2, Math.floor(stage.clientWidth * dpr));
        const h = Math.max(2, Math.floor(stage.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          res.resizeRefractFBO(w, h);
        }
      };
      resize();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
      ro?.observe(stage);
      window.addEventListener('resize', resize);

      const detachInteractions = attachWheel3DInteractions(
        canvas,
        stage,
        getEngine,
        layouts.getLayouts,
      );

      if (!engineRef.current.isOverlay) {
        engineRef.current.wheelAngle = Math.PI - Math.PI * 4.4;
        engineRef.current.wheelVel = 20.0;
        engineRef.current.introActive = true;
        engineRef.current.introElapsed = 0.0;
      }

      const renderFrame = createWheel3DRenderer(
        gl,
        canvas,
        stage,
        res,
        backdrop,
        layouts,
        getEngine,
        cardElsRef,
      );

      const shouldRun = () => {
        const e = engineRef.current;
        return !disposed && e.isInteractive && !e.paused && !document.hidden;
      };

      const tick = (now: number) => {
        rafId = 0;
        if (!shouldRun()) {
          backdrop.syncVideoFrame(true);
          return;
        }
        renderFrame(now);
        rafId = requestAnimationFrame(tick);
      };

      const wake = () => {
        if (!shouldRun()) return;
        resize();
        if (rafId === 0) {
          rafId = requestAnimationFrame(tick);
        }
      };
      wakeRef.current = wake;

      let prewarmGeneration = 0;
      let prewarmCtrl: HallucinationControllerHandle | null = null;
      let prewarmImportPromise: Promise<HallucinationControllerHandle | null> | null = null;

      const morphGlAssets: WheelMorphGlApi = {
        uploadPackedAsset: res.uploadPackedAsset,
        deletePackedAsset: res.deletePackedAsset,
        hasGpuAsset: res.hasGpuAsset,
      };

      const buildHallucinationController = (
        factory: (opts: {
          stage: HTMLDivElement;
          onExit: () => void;
          glAssets?: WheelMorphGlApi;
          gl?: WebGL2RenderingContext;
        }) => HallucinationControllerHandle,
      ): HallucinationControllerHandle => {
        const ctrl = factory({
          stage,
          glAssets: morphGlAssets,
          gl: gl ?? undefined,
          onExit: () => {
            const eng = engineRef.current;
            eng.hubSpinChargeSec = 0;
            eng.hubSpinGraceSec = 0;
            eng.hallucinationPhase = 'idle';
            eng.hallucinationActive = false;
            eng.hallucinationLoading = false;
            eng.dragMode = null;
            eng.hoverWedge = -1;
            eng.hoverSlot = -1;
            eng.spinState = 'braking';
            eng.snapTarget = null;
            eng.stepHallucinationFn = null;
            eng.hallucination = createIdleHallucinationState();
            eng.hallucinationUnwinding = true;
            setHoverSlot(-1);
            if (hallucinationCtrlRef.current === ctrl) {
              hallucinationCtrlRef.current = null;
            }
          },
        });
        return ctrl;
      };

      const abortPrewarmHallucination = () => {
        prewarmGeneration += 1;
        prewarmImportPromise = null;
        if (prewarmCtrl) {
          prewarmCtrl.dispose();
          prewarmCtrl = null;
        }
        if (!engineRef.current.hallucinationActive) {
          engineRef.current.hallucinationPhase = 'idle';
        }
      };

      const prewarmHallucination = () => {
        const e = engineRef.current;
        if (disposed || e.hallucinationActive || prewarmCtrl || prewarmImportPromise) return;
        const gen = ++prewarmGeneration;
        prewarmImportPromise = import('./wheel3dHallucinationEngine')
          .then(({ createWheel3dHallucinationEngine }) => {
            if (disposed || gen !== prewarmGeneration) return null;
            const ctrl = buildHallucinationController(createWheel3dHallucinationEngine);
            prewarmCtrl = ctrl;
            void ctrl.prewarm().then(() => {
              if (!disposed && gen === prewarmGeneration && engineRef.current.hallucinationPhase === 'prewarming') {
                engineRef.current.hallucinationPhase = 'ready';
              }
            });
            return ctrl;
          })
          .catch(() => {
            if (!disposed && gen === prewarmGeneration) {
              prewarmImportPromise = null;
              engineRef.current.hallucinationPhase = 'idle';
            }
            return null;
          });
      };

      const activateHallucinationController = (ctrl: HallucinationControllerHandle) => {
        const e = engineRef.current;
        if (disposed) {
          ctrl.dispose();
          return;
        }
        prewarmCtrl = null;
        prewarmImportPromise = null;
        hallucinationCtrlRef.current = ctrl;
        e.hallucinationActive = true;
        e.hallucinationLoading = false;
        e.hallucinationPhase = 'active';
        e.hallucinationUnwinding = true;
        e.stepHallucinationFn = (stepDt: number, stepNowMs: number, camYaw?: number, camPitch?: number) => {
          const nextState = ctrl.step(stepDt, stepNowMs, camYaw, camPitch);
          e.hallucination = nextState;
          if (ctrl.isExiting()) {
            e.hallucinationPhase = 'exiting';
          }
        };
        void ctrl.start();
      };

      const triggerHallucination = () => {
        const e = engineRef.current;
        if (disposed || e.hallucinationActive || e.hallucinationLoading) return;
        e.hallucinationLoading = true;
        e.hallucinationPhase = 'active';
        if (e.isOpen) {
          e.isOpen = false;
          handleSetIsWorldOpen(false, true);
        }
        e.spinState = 'idle';
        e.snapTarget = null;
        const spinDir = e.lastSpinDir >= 0 ? 1.0 : -1.0;
        if (Math.abs(e.wheelVel) < 8.0) {
          e.wheelVel = spinDir * 8.0;
        }
        silenceWheelAudio(false);

        // Zero-wait synchronous ignition when prewarmed at t = 10.0s (ignites at t = 20.0s)
        if (prewarmCtrl) {
          activateHallucinationController(prewarmCtrl);
          return;
        }

        const pending = prewarmImportPromise;
        if (pending) {
          void pending
            .then((ctrl) => {
              if (disposed) return;
              if (ctrl) {
                activateHallucinationController(ctrl);
                return;
              }
              return import('./wheel3dHallucinationEngine').then(({ createWheel3dHallucinationEngine }) => {
                if (disposed) return;
                activateHallucinationController(buildHallucinationController(createWheel3dHallucinationEngine));
              });
            })
            .catch(() => {
              if (!disposed) {
                engineRef.current.hallucinationLoading = false;
                engineRef.current.hallucinationPhase = 'idle';
              }
            });
          return;
        }

        void import('./wheel3dHallucinationEngine')
          .then(({ createWheel3dHallucinationEngine }) => {
            if (disposed) return;
            activateHallucinationController(buildHallucinationController(createWheel3dHallucinationEngine));
          })
          .catch(() => {
            if (!disposed) {
              engineRef.current.hallucinationLoading = false;
              engineRef.current.hallucinationPhase = 'idle';
            }
          });
      };

      engineRef.current.onPrewarmHallucination = prewarmHallucination;
      engineRef.current.onAbortPrewarmHallucination = abortPrewarmHallucination;
      engineRef.current.onTriggerHallucination = triggerHallucination;

      const onGestureUnlock = () => {
        if (engineRef.current.isInteractive && !engineRef.current.paused) {
          unlockWheelAudio();
          hallucinationCtrlRef.current?.unlockAudioFromGesture();
        }
      };
      window.addEventListener('pointerdown', onGestureUnlock, { passive: true });
      window.addEventListener('touchstart', onGestureUnlock, { passive: true });
      window.addEventListener('keydown', onGestureUnlock, { passive: true });

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          silenceWheelAudio(true);
          hallucinationCtrlRef.current?.setPaused(true);
          backdrop.syncVideoFrame(true);
        } else {
          hallucinationCtrlRef.current?.setPaused(engineRef.current.paused || !engineRef.current.isInteractive);
          wake();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      wake();

      return () => {
        disposed = true;
        wakeRef.current = null;
        if (rafId !== 0) cancelAnimationFrame(rafId);
        window.removeEventListener('pointerdown', onGestureUnlock);
        window.removeEventListener('touchstart', onGestureUnlock);
        window.removeEventListener('keydown', onGestureUnlock);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        abortPrewarmHallucination();
        hallucinationCtrlRef.current?.dispose();
        hallucinationCtrlRef.current = null;
        engineRef.current.hallucinationPhase = 'idle';
        engineRef.current.hallucinationActive = false;
        engineRef.current.hallucinationLoading = false;
        engineRef.current.stepHallucinationFn = null;
        engineRef.current.onPrewarmHallucination = undefined;
        engineRef.current.onAbortPrewarmHallucination = undefined;
        engineRef.current.onTriggerHallucination = undefined;
        engineRef.current.hallucination = createIdleHallucinationState();
        silenceWheelAudio(false);
        ro?.disconnect();
        window.removeEventListener('resize', resize);
        detachInteractions();
        backdrop.dispose();
        layouts.dispose();
        res.dispose();
        engineRef.current.rebuildLayoutsFn = null;
        engineRef.current.applyBgFn = null;
        onWebglReadyChange?.(false);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <div
        ref={stageRef}
        className="mwh3d-stage"
        data-nl-backdrop={!isOverlay ? 'welcome-wheel-obsidian' : undefined}
        data-world-open={isWorldOpen ? 'true' : undefined}
      >
        <canvas ref={canvasRef} className="mwh3d-canvas" aria-hidden="true" />

        {/* Semantic Accessible World Wheel Menu Layer (Keyboard + Screen Reader + Regression Contract) */}
        <div className="mwh-wheel-svg sr-only" role="menu" aria-label="NL Worlds Radial Wheel">
          {slices.map((slice, idx) => (
            <button
              key={slice.id}
              type="button"
              role="menuitem"
              data-slice-idx={idx}
              data-slice-id={slice.id}
              aria-label={`${slice.title} (${slice.items.length})`}
              onClick={() => {
                if (engineRef.current.hallucinationActive) return;
                selectWorld(idx, true);
              }}
            >
              {slice.title}
            </button>
          ))}
        </div>

        {/* Projected Bespoke SVG Spirit Cards (All 47 Original Page Shapes + Middle-Click New-Tab Support) */}
        <div className="mwh3d-branch-layer" data-nl-skin="world-wheel-spirit-cards">
          {activeSlice?.items.map((item, k) => {
            const palette = resolveSpiritPalette(item.id, activeSlice.id);
            const ArtworkComponent = spiritRegistry?.[item.id] ?? null;
            const href = resolveWheelDestinationHref(item.route);
            const isHiddenOrb = isAdminUser && hiddenOrbSet.has(item.id);
            const isHovered = hoverSlot === k;
            const isDimmed = hoverSlot !== -1 && hoverSlot !== k;
            return (
              <a
                key={`${activeSlice.id}-${item.id}`}
                ref={(el) => {
                  cardElsRef.current[k] = el;
                }}
                href={href}
                draggable={false}
                data-spirit-id={item.id}
                data-spirit-slice={activeSlice.id}
                className={`mwh3d-spirit-card${isHovered ? ' is-hovered' : ''}${isDimmed ? ' is-dimmed' : ''}${isHiddenOrb ? ' is-hidden-orb' : ''}`}
                style={
                  {
                    '--spirit-accent': palette.accent,
                    '--spirit-secondary': palette.secondary,
                    '--spirit-aura': palette.auraRgba,
                    '--spirit-ink': palette.ink,
                  } as React.CSSProperties
                }
                onPointerEnter={() => {
                  setHoverSlot(k);
                  onWarmItem(item);
                }}
                onPointerLeave={() => {
                  if (hoverSlot === k) setHoverSlot(-1);
                }}
                onFocus={() => onWarmItem(item)}
                onClick={(ev) => {
                  if (engineRef.current.hallucinationActive) {
                    ev.preventDefault();
                    return;
                  }
                  if (isNativeMultiTabClick(ev)) return;
                  ev.preventDefault();
                  onLaunchItem(item, { clientX: ev.clientX, clientY: ev.clientY });
                }}
              >
                <span className="mwh3d-spirit-aura" aria-hidden="true" />
                <span className="mwh3d-spirit-artwork" aria-hidden="true">
                  {ArtworkComponent ? (
                    <ArtworkComponent
                      item={item}
                      hovered={isHovered}
                      accent={palette.accent}
                    />
                  ) : (
                    <span className="mwh3d-spirit-fallback-icon">
                      <MobileWheelIcon name={item.icon} size={20} active={isHovered} />
                    </span>
                  )}
                </span>
                <span className="mwh3d-spirit-body">
                  <span className="mwh3d-spirit-label">
                    {item.label}
                    {isHiddenOrb && <span className="mwh3d-spirit-hidden-tag">Hidden</span>}
                  </span>
                  <span className="mwh3d-spirit-sub">{item.sub}</span>
                </span>
              </a>
            );
          })}
        </div>

        {activeSlice && (
          <div
            className={`mwh3d-canopy-header${isWorldOpen ? ' visible' : ''}`}
            style={{ '--world-accent': activeVisual.accent } as React.CSSProperties}
          >
            <div className="mwh3d-canopy-code">
              {activeSlice.code} - {activeSlice.items.length} DESTINATIONS
            </div>
            <div className="mwh3d-canopy-row">
              <div className="mwh3d-canopy-title">{activeSlice.title}</div>
              <button
                type="button"
                className="mwh3d-canopy-close"
                onClick={closeWorld}
                aria-label="Return to Wheel"
              >
                Return
              </button>
            </div>
          </div>
        )}

        <div className={`mwh3d-toast${toastMsg ? ' show' : ''}`} role="status" aria-live="polite">
          {toastMsg ?? ''}
        </div>
      </div>
    );
  },
);

SpatialWheel3DCanvas.displayName = 'SpatialWheel3DCanvas';
