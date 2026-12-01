import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getWhiteOrbEngine, type CapsuleId } from './engines/engineRegistry';
import { CapsuleBufferManager } from './engines/capsuleBufferManager';
import { AnimatedIcon } from './icons/AnimatedIcon';
import { OrbHoverPreview } from './OrbHoverPreview';
import { VerseManuscriptCore } from './VerseManuscriptCore';
import { CameraZoomController } from './cameraZoom';
import {
  SOLAR_ORBS,
  SOLAR_WEDGES,
  WEDGE_BY_ID,
  type SolarDestinationAction,
  type SolarOrbSpec,
  type WarpStyle,
} from './solarCatalog';
import {
  buildSubSliceSvgPath,
  computeDiscMetrics,
  computeTargetSpans,
  projectDiscPoint,
  projectSafeOrbit,
  type DiscMetrics,
  type Point2D,
} from './solarGeometry';
import {
  createStarfield,
  drawCosmicBackdrop,
  drawLuminousTether,
  drawOrbitGuides,
  drawSolarDisc,
  type WedgeArcSpan,
} from './solarCanvasDraw';
import { warmLauncherAction } from './launcher.prefetch';

const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;

export interface DesktopSolarLauncherProps {
  viewportW: number;
  viewportH: number;
  paused: boolean;
  warpOrigin?: Point2D | null;
  onLaunch: (
    action: SolarDestinationAction,
    animId: CapsuleId,
    warpStyle: WarpStyle,
    originX: number,
    originY: number,
  ) => void;
}

export function DesktopSolarLauncher({
  viewportW,
  viewportH,
  paused,
  warpOrigin = null,
  onLaunch,
}: DesktopSolarLauncherProps) {
  const rigRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const wedgeElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const subSlicePathRefs = useRef<Array<SVGPathElement | null>>([]);
  const subSlicePinRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const portalPathRefs = useRef<Array<SVGPathElement | null>>([]);
  const portalPinRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const orbPositionsRef = useRef<Point2D[]>(SOLAR_ORBS.map(() => ({ x: 0, y: 0 })));
  const cameraRef = useRef(new CameraZoomController());

  const [hoveredWedgeId, setHoveredWedgeId] = useState<CapsuleId | null>(null);
  const [lockedWedgeId, setLockedWedgeId] = useState<CapsuleId | null>(null);
  const [hoveredSliceOrbId, setHoveredSliceOrbId] = useState<string | null>(null);
  const [hoveredOrbId, setHoveredOrbId] = useState<string | null>(null);
  const [verseHovered, setVerseHovered] = useState(false);

  const hoveredWedgeRef = useRef<CapsuleId | null>(null);
  const lockedWedgeRef = useRef<CapsuleId | null>(null);
  const hoveredSliceOrbRef = useRef<string | null>(null);
  const hoveredOrbRef = useRef<string | null>(null);
  const verseHoveredRef = useRef(false);
  const verseFocusBlendRef = useRef(0);
  const pointerNormRef = useRef({ x: 0.5, y: 0.5 });
  const discRotationRef = useRef(-Math.PI * 0.5);
  const angularVelRef = useRef(0.055);
  const curSpansRef = useRef<number[]>(SOLAR_WEDGES.map(() => TAU / SOLAR_WEDGES.length));
  const wedgeLeaveTimerRef = useRef<number>(0);
  const orbLeaveTimerRef = useRef<number>(0);

  const orbGrayBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));
  const orbTintBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));
  const orbHoverBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));

  const stars = useMemo(() => createStarfield(130), []);
  const disc: DiscMetrics = useMemo(
    () => computeDiscMetrics(viewportW, viewportH, false),
    [viewportW, viewportH],
  );
  const discRef = useRef(disc);
  discRef.current = disc;

  // Map each wedge -> its sub-items (all orbs tethered to that wedge)
  const wedgeSubItemsMap = useMemo(() => {
    const map = new Map<CapsuleId, SolarOrbSpec[]>();
    for (const w of SOLAR_WEDGES) {
      map.set(w.id, SOLAR_ORBS.filter((orb) => orb.tethers.includes(w.id)));
    }
    return map;
  }, []);

  const wedgeItemCounts = useMemo(
    () => SOLAR_WEDGES.map((w) => wedgeSubItemsMap.get(w.id)?.length ?? 1),
    [wedgeSubItemsMap],
  );

  // Active expanded wedge (hovered or locked)
  const activeWedgeId: CapsuleId | null = verseHovered ? null : (lockedWedgeId ?? hoveredWedgeId);
  const activeSubItems = useMemo(
    () => (activeWedgeId ? wedgeSubItemsMap.get(activeWedgeId) ?? [] : []),
    [activeWedgeId, wedgeSubItemsMap],
  );

  // Full 360° Dedicated Orbit Portal when hovering an outer orb (and no wedge is active)
  const hoveredOrbSpec = useMemo(
    () => (hoveredOrbId ? SOLAR_ORBS.find((o) => o.id === hoveredOrbId) ?? null : null),
    [hoveredOrbId],
  );
  const showOrbitPortal = Boolean(!verseHovered && !activeWedgeId && hoveredOrbSpec);
  const portalItems = useMemo(() => {
    if (!hoveredOrbSpec) return [];
    return SOLAR_ORBS.filter((o) => o.orbitRing === hoveredOrbSpec.orbitRing);
  }, [hoveredOrbSpec]);

  useEffect(() => { hoveredWedgeRef.current = hoveredWedgeId; }, [hoveredWedgeId]);
  useEffect(() => { lockedWedgeRef.current = lockedWedgeId; }, [lockedWedgeId]);
  useEffect(() => { hoveredSliceOrbRef.current = hoveredSliceOrbId; }, [hoveredSliceOrbId]);
  useEffect(() => { hoveredOrbRef.current = hoveredOrbId; }, [hoveredOrbId]);
  useEffect(() => { verseHoveredRef.current = verseHovered; }, [verseHovered]);

  // Warp acceleration into clicked origin
  useEffect(() => {
    if (warpOrigin) {
      cameraRef.current.warpTo(warpOrigin.x, warpOrigin.y, viewportW, viewportH);
    } else {
      cameraRef.current.warpActive = false;
    }
  }, [warpOrigin, viewportW, viewportH]);

  const scheduleWedgeLeave = useCallback(() => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
    wedgeLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredWedgeId(null);
      setHoveredSliceOrbId(null);
    }, 110);
  }, []);

  const cancelWedgeLeave = useCallback(() => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
  }, []);

  const scheduleOrbLeave = useCallback(() => {
    window.clearTimeout(orbLeaveTimerRef.current);
    orbLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredOrbId(null);
    }, 110);
  }, []);

  const cancelOrbLeave = useCallback(() => {
    window.clearTimeout(orbLeaveTimerRef.current);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
    window.clearTimeout(orbLeaveTimerRef.current);
  }, []);

  // Unified GPU Canvas 2D + CameraZoom + Coupled 360° Spring Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const buffers = new CapsuleBufferManager(false);
    const whiteOrb = getWhiteOrbEngine();
    whiteOrb?.init();

    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);

    const wedgeAnchorMap = new Map<CapsuleId, Point2D>();
    let rafId = 0;
    let lastNowMs = performance.now();
    const bootMs = lastNowMs;

    const tick = (nowMs: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastNowMs) * 0.001));
      lastNowMs = nowMs;
      const tSec = (nowMs - bootMs) * 0.001;

      const curDisc = discRef.current;
      const curHovWedge = hoveredWedgeRef.current;
      const curLockWedge = lockedWedgeRef.current;
      const curHovSliceOrb = hoveredSliceOrbRef.current;
      const curHovOrb = hoveredOrbRef.current;
      const curVerseHov = verseHoveredRef.current;
      const spotlightWedge = curVerseHov ? null : (curLockWedge ?? curHovWedge);
      const actIdx = spotlightWedge ? SOLAR_WEDGES.findIndex((w) => w.id === spotlightWedge) : -1;

      // 1) Coupled 360° wedge spring expansion & midpoint anchoring
      const targetSpans = computeTargetSpans(wedgeItemCounts, actIdx);
      const curSpans = curSpansRef.current;
      let prevMid: number | null = null;
      if (actIdx >= 0) {
        let acc = discRotationRef.current;
        for (let i = 0; i < actIdx; i++) acc += curSpans[i];
        prevMid = acc + curSpans[actIdx] * 0.5;
      }

      const spanLerp = Math.min(1, dt * 8.5);
      let spanSum = 0;
      for (let i = 0; i < curSpans.length; i++) {
        curSpans[i] += (targetSpans[i] - curSpans[i]) * spanLerp;
        spanSum += curSpans[i];
      }
      if (spanSum > 0) {
        const norm = TAU / spanSum;
        for (let i = 0; i < curSpans.length; i++) curSpans[i] *= norm;
      }

      const targetVel = actIdx >= 0 || curHovOrb || curVerseHov ? 0 : 0.048;
      angularVelRef.current += (targetVel - angularVelRef.current) * Math.min(1, dt * 8);
      if (actIdx >= 0 && prevMid !== null) {
        let newBefore = 0;
        for (let i = 0; i < actIdx; i++) newBefore += curSpans[i];
        discRotationRef.current = prevMid - newBefore - curSpans[actIdx] * 0.5;
      } else {
        discRotationRef.current = (discRotationRef.current + dt * angularVelRef.current) % TAU;
      }

      // Compute exact per-wedge [a0, a1] spans
      const wedgeArcs: WedgeArcSpan[] = [];
      let cursor = discRotationRef.current;
      for (let i = 0; i < SOLAR_WEDGES.length; i++) {
        const a0 = cursor;
        const a1 = cursor + curSpans[i];
        wedgeArcs.push({ a0, a1 });
        cursor = a1;
      }

      // 2) Update all 26 safe orbital positions (pause hovered orb's ring smoothly!)
      const hovOrbIdx = curHovOrb ? SOLAR_ORBS.findIndex((o) => o.id === curHovOrb) : -1;
      const hovOrbRing = hovOrbIdx >= 0 ? SOLAR_ORBS[hovOrbIdx].orbitRing : -1;
      for (let i = 0; i < SOLAR_ORBS.length; i++) {
        const orb = SOLAR_ORBS[i];
        const speedMult = orb.orbitRing === hovOrbRing ? 0 : 1;
        const ang = orb.baseAngleDeg * DEG2RAD + tSec * orb.orbitSpeed * speedMult;
        const pos = projectSafeOrbit(orb.orbitRing, ang, viewportW, viewportH, curDisc);
        orbPositionsRef.current[i] = pos;
        const el = orbElsRef.current[i];
        if (el) {
          el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }

      // 3) Step Fixed-Point CameraZoomController (1.30x orb, 1.28x wedge, 1.34x verse, 5.6x warp)
      const cam = cameraRef.current;
      if (!cam.warpActive) {
        if (curVerseHov) {
          cam.focusOn(curDisc.cx, curDisc.cy, 1.34, viewportW, viewportH, false);
        } else if (hovOrbIdx >= 0 && actIdx < 0) {
          const hp = orbPositionsRef.current[hovOrbIdx];
          cam.focusOn(hp.x, hp.y, 1.30, viewportW, viewportH, true);
        } else if (actIdx >= 0) {
          const arc = wedgeArcs[actIdx];
          const midA = (arc.a0 + arc.a1) * 0.5;
          const midR = (curDisc.rIn + curDisc.rOut) * 0.5;
          const wp = projectDiscPoint(midA, midR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
          cam.focusOn(wp.x, wp.y, 1.28, viewportW, viewportH, false);
        } else {
          cam.reset();
        }
      }
      cam.step(dt);
      if (rigRef.current) {
        rigRef.current.style.transform = cam.toCssTransform();
      }

      // Smoothly blend global spotlight dimming toward Verse core
      const targetVerseFocus = curVerseHov ? 1 : 0;
      verseFocusBlendRef.current += (targetVerseFocus - verseFocusBlendRef.current) * 0.14;
      const verseFocusBlend = verseFocusBlendRef.current;

      // Advance procedural capsule offscreen buffers
      buffers.updateAll(
        nowMs,
        tSec,
        curHovWedge,
        curLockWedge,
        pointerNormRef.current.x,
        pointerNormRef.current.y,
      );

      // Update wedge anchor map & wedge label DOM positions
      const labelR = curDisc.rIn + (curDisc.rOut - curDisc.rIn) * 0.52;
      for (let i = 0; i < SOLAR_WEDGES.length; i++) {
        const wedge = SOLAR_WEDGES[i];
        const { a0, a1 } = wedgeArcs[i];
        const aMid = (a0 + a1) * 0.5;
        wedgeAnchorMap.set(
          wedge.id,
          projectDiscPoint(aMid, curDisc.rOut, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, true),
        );
        const btn = wedgeElsRef.current[i];
        if (btn) {
          const lp = projectDiscPoint(aMid, labelR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
          btn.style.transform = `translate3d(${lp.x.toFixed(1)}px, ${lp.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }

      // Update expanded wedge colored 3D Liquid-Glass SVG sub-slices
      if (actIdx >= 0) {
        const { a0, a1 } = wedgeArcs[actIdx];
        const subItems = wedgeSubItemsMap.get(SOLAR_WEDGES[actIdx].id) ?? [];
        const nSub = subItems.length;
        const subSpan = nSub > 0 ? (a1 - a0) / nSub : 0;
        for (let j = 0; j < nSub; j++) {
          const sa0 = a0 + j * subSpan;
          const sa1 = sa0 + subSpan;
          const saMid = (sa0 + sa1) * 0.5;
          const pathEl = subSlicePathRefs.current[j];
          if (pathEl) {
            pathEl.setAttribute('d', buildSubSliceSvgPath(curDisc, sa0, sa1, tSec, 14));
          }
          const pinEl = subSlicePinRefs.current[j];
          if (pinEl) {
            const pinP = projectDiscPoint(saMid, labelR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
            pinEl.style.transform = `translate3d(${pinP.x.toFixed(1)}px, ${pinP.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      // Update full 360° Dedicated Orbit Portal SVG slices when hovering an outer orb
      const isPortalNow = !curVerseHov && actIdx < 0 && hovOrbIdx >= 0;
      if (isPortalNow) {
        const ringOrbs = SOLAR_ORBS.filter((o) => o.orbitRing === SOLAR_ORBS[hovOrbIdx].orbitRing);
        const nP = ringOrbs.length;
        const pSpan = TAU / Math.max(1, nP);
        const pBase = -Math.PI * 0.5;
        for (let j = 0; j < nP; j++) {
          const pa0 = pBase + j * pSpan;
          const pa1 = pa0 + pSpan;
          const paMid = (pa0 + pa1) * 0.5;
          const pathEl = portalPathRefs.current[j];
          if (pathEl) {
            pathEl.setAttribute('d', buildSubSliceSvgPath(curDisc, pa0, pa1, tSec, 16));
          }
          const pinEl = portalPinRefs.current[j];
          if (pinEl) {
            const pinP = projectDiscPoint(paMid, labelR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
            pinEl.style.transform = `translate3d(${pinP.x.toFixed(1)}px, ${pinP.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      // Render unified GPU Canvas scene
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCosmicBackdrop(ctx, viewportW, viewportH, curDisc, stars, tSec, whiteOrb);
      drawOrbitGuides(ctx, viewportW, viewportH, curDisc);

      // Luminous Bezier tethers
      for (let i = 0; i < SOLAR_ORBS.length; i++) {
        const orb = SOLAR_ORBS[i];
        const orbPos = orbPositionsRef.current[i];
        const isOrbHovered = !curVerseHov && curHovOrb === orb.id;
        const isSliceExact = !curVerseHov && Boolean(curHovSliceOrb && orb.id === curHovSliceOrb);

        for (let t = 0; t < orb.tethers.length; t++) {
          const wedgeId = orb.tethers[t];
          const anchor = wedgeAnchorMap.get(wedgeId);
          if (!anchor) continue;
          const isWedgeFocused = spotlightWedge === wedgeId;
          const emphasis = curVerseHov
            ? 0.03
            : isOrbHovered || isSliceExact
              ? 1.0
              : curHovSliceOrb
                ? 0.03
                : isWedgeFocused
                  ? 0.85
                  : spotlightWedge || curHovOrb
                    ? 0.04
                    : 0.24;
          drawLuminousTether(ctx, anchor, orbPos, WEDGE_BY_ID[wedgeId].accentHex, emphasis, tSec);
        }
      }

      // Central 3D-tilted 8-wedge liquid-glass solar disc (dynamic spring arcs!)
      drawSolarDisc(
        ctx,
        SOLAR_WEDGES,
        curDisc,
        wedgeArcs,
        curVerseHov ? null : curHovWedge,
        curVerseHov ? null : curLockWedge,
        buffers,
        tSec,
        verseFocusBlend,
        isPortalNow,
      );

      // Stamp all 26 celestial White Orbs via white-orb.js
      const grayArr = orbGrayBlendRef.current;
      const tintArr = orbTintBlendRef.current;
      const hovArr = orbHoverBlendRef.current;
      const baseScale = Math.max(0.42, Math.min(0.56, viewportW / 2900));

      for (let i = 0; i < SOLAR_ORBS.length; i++) {
        const orb = SOLAR_ORBS[i];
        const pos = orbPositionsRef.current[i];
        const isOrbHov = !curVerseHov && curHovOrb === orb.id;
        const isExactSliceMatch = !curVerseHov && Boolean(curHovSliceOrb && orb.id === curHovSliceOrb);
        const isLinked = !curVerseHov && !curHovSliceOrb && spotlightWedge
          ? orb.tethers.includes(spotlightWedge)
          : false;
        const isLit = isOrbHov || isExactSliceMatch || isLinked;
        const isDimmed =
          curVerseHov ||
          (curHovSliceOrb !== null && !isExactSliceMatch) ||
          (spotlightWedge !== null && !isLit) ||
          (curHovOrb !== null && !isOrbHov);

        const targetGray = curVerseHov ? 1 : isDimmed ? 0.88 : 0;
        const targetTint = isLit ? 0.92 : 0;
        const targetHov = isOrbHov || isExactSliceMatch ? 1 : isLinked ? 0.45 : 0;

        grayArr[i] += (targetGray - grayArr[i]) * 0.14;
        tintArr[i] += (targetTint - tintArr[i]) * 0.14;
        hovArr[i] += (targetHov - hovArr[i]) * 0.16;

        const tintWedgeId =
          spotlightWedge && orb.tethers.includes(spotlightWedge)
            ? spotlightWedge
            : orb.primaryWedge;
        const tintHex = WEDGE_BY_ID[tintWedgeId].accentHex;
        const pulse = Math.sin(tSec * 1.45 + i * 0.72) * 0.65;

        whiteOrb?.stamp(
          ctx,
          pos.x,
          pos.y,
          baseScale * (1 + hovArr[i] * 0.12),
          curVerseHov ? 0.72 : isDimmed ? 0.82 : 1.0,
          pulse,
          hovArr[i],
          i * 0.68,
          ((i % 5) - 2) * 0.18,
          0.84,
          grayArr[i],
          tintHex,
          tintArr[i],
          tSec,
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        lastNowMs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
      buffers.dispose();
    };
  }, [viewportW, viewportH, paused, stars, wedgeItemCounts, wedgeSubItemsMap]);

  const handleStagePointerMove = useCallback(
    (ev: React.PointerEvent<HTMLDivElement>) => {
      if (viewportW > 0 && viewportH > 0) {
        pointerNormRef.current.x = ev.clientX / viewportW;
        pointerNormRef.current.y = ev.clientY / viewportH;
      }
    },
    [viewportW, viewportH],
  );

  const handleOpenPoetry = useCallback(
    (originX: number, originY: number) => {
      onLaunch({ kind: 'open', handler: 'openPoetry' }, 'read', 'pages', originX, originY);
    },
    [onLaunch],
  );

  const handleOrbClick = useCallback(
    (orb: SolarOrbSpec, fallbackX?: number, fallbackY?: number) => {
      const idx = SOLAR_ORBS.findIndex((o) => o.id === orb.id);
      const pos = idx >= 0 ? orbPositionsRef.current[idx] : undefined;
      onLaunch(orb.action, orb.animId, orb.warpStyle, fallbackX ?? pos?.x ?? disc.cx, fallbackY ?? pos?.y ?? disc.cy);
    },
    [disc.cx, disc.cy, onLaunch],
  );

  const activeWedgeSpec = activeWedgeId ? WEDGE_BY_ID[activeWedgeId] : null;

  return (
    <div
      ref={rigRef}
      className="nl-solar-stage nl-solar-stage--desktop nl-solar-camera-rig"
      onPointerMove={handleStagePointerMove}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget || ev.target === canvasRef.current) {
          setLockedWedgeId(null);
          setHoveredWedgeId(null);
          setHoveredSliceOrbId(null);
        }
      }}
    >
      <canvas ref={canvasRef} className="nl-solar-canvas" aria-hidden="true" />

      {/* Expanded Wedge Colored 3D Liquid-Glass SVG Sub-Slices */}
      {activeWedgeSpec && activeSubItems.length > 0 ? (
        <div
          className="nl-solar-subslices-layer"
          onMouseEnter={cancelWedgeLeave}
          onMouseLeave={scheduleWedgeLeave}
        >
          <svg
            className="nl-solar-subslices-svg"
            viewBox={`0 0 ${viewportW} ${viewportH}`}
            width={viewportW}
            height={viewportH}
          >
            <defs>
              {activeSubItems.map((item, j) => {
                const hueA = j % 2 === 0 ? activeWedgeSpec.accentHex : activeWedgeSpec.secondaryHex;
                const hueB = j % 2 === 0 ? activeWedgeSpec.secondaryHex : activeWedgeSpec.accentHex;
                return (
                  <linearGradient
                    key={item.id}
                    id={`nl-sub-grad-${item.id}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={hueA} stopOpacity="0.82" />
                    <stop offset="55%" stopColor={hueB} stopOpacity="0.68" />
                    <stop offset="100%" stopColor="#090d1a" stopOpacity="0.78" />
                  </linearGradient>
                );
              })}
            </defs>
            {activeSubItems.map((item, j) => {
              const isSliceHov = hoveredSliceOrbId === item.id;
              return (
                <path
                  key={item.id}
                  ref={(el) => { subSlicePathRefs.current[j] = el; }}
                  className={`nl-solar-subslice-path${isSliceHov ? ' is-hovered' : ''}`}
                  fill={`url(#nl-sub-grad-${item.id})`}
                  onMouseEnter={() => {
                    cancelWedgeLeave();
                    setHoveredSliceOrbId(item.id);
                    warmLauncherAction(item.action);
                  }}
                  onMouseLeave={() => setHoveredSliceOrbId((cur) => (cur === item.id ? null : cur))}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleOrbClick(item, ev.clientX, ev.clientY);
                  }}
                />
              );
            })}
          </svg>
          {activeSubItems.map((item, j) => {
            const isSliceHov = hoveredSliceOrbId === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => { subSlicePinRefs.current[j] = el; }}
                type="button"
                className={`nl-solar-subslice-pin${isSliceHov ? ' is-hovered' : ''}`}
                onMouseEnter={() => {
                  cancelWedgeLeave();
                  setHoveredSliceOrbId(item.id);
                  warmLauncherAction(item.action);
                }}
                onMouseLeave={() => setHoveredSliceOrbId((cur) => (cur === item.id ? null : cur))}
                onClick={(ev) => {
                  ev.stopPropagation();
                  handleOrbClick(item, ev.clientX, ev.clientY);
                }}
              >
                <AnimatedIcon name={item.icon} size={15} variant="wedge" hovered={isSliceHov} />
                <span className="nl-solar-subslice-label">{item.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Full 360° Dedicated Orbit Portal (shown when hovering an outer orb) */}
      {showOrbitPortal && portalItems.length > 0 ? (
        <div
          className="nl-solar-subslices-layer nl-solar-portal-layer"
          onMouseEnter={cancelOrbLeave}
          onMouseLeave={scheduleOrbLeave}
        >
          <svg
            className="nl-solar-subslices-svg"
            viewBox={`0 0 ${viewportW} ${viewportH}`}
            width={viewportW}
            height={viewportH}
          >
            <defs>
              {portalItems.map((item) => {
                const wSpec = WEDGE_BY_ID[item.primaryWedge];
                return (
                  <linearGradient
                    key={item.id}
                    id={`nl-portal-grad-${item.id}`}
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor={wSpec.accentHex} stopOpacity="0.78" />
                    <stop offset="100%" stopColor={wSpec.secondaryHex} stopOpacity="0.62" />
                  </linearGradient>
                );
              })}
            </defs>
            {portalItems.map((item, j) => {
              const isFocus = hoveredOrbId === item.id;
              return (
                <path
                  key={item.id}
                  ref={(el) => { portalPathRefs.current[j] = el; }}
                  className={`nl-solar-subslice-path nl-solar-portal-path${isFocus ? ' is-hovered' : ''}`}
                  fill={`url(#nl-portal-grad-${item.id})`}
                  onMouseEnter={() => {
                    cancelOrbLeave();
                    setHoveredOrbId(item.id);
                    warmLauncherAction(item.action);
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleOrbClick(item, ev.clientX, ev.clientY);
                  }}
                />
              );
            })}
          </svg>
          {portalItems.map((item, j) => {
            const isFocus = hoveredOrbId === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => { portalPinRefs.current[j] = el; }}
                type="button"
                className={`nl-solar-subslice-pin${isFocus ? ' is-hovered' : ''}`}
                onMouseEnter={() => {
                  cancelOrbLeave();
                  setHoveredOrbId(item.id);
                  warmLauncherAction(item.action);
                }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  handleOrbClick(item, ev.clientX, ev.clientY);
                }}
              >
                <AnimatedIcon name={item.icon} size={14} variant="wedge" hovered={isFocus} />
                <span className="nl-solar-subslice-label">{item.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 8 Central Disc Wedge Interactive Anchors (hidden on the currently expanded wedge so sub-slices take over!) */}
      <div className="nl-solar-wedges-layer" aria-label="Launcher Worlds">
        {SOLAR_WEDGES.map((wedge, idx) => {
          const isExpanded = activeWedgeId === wedge.id;
          return (
            <button
              key={wedge.id}
              ref={(el) => { wedgeElsRef.current[idx] = el; }}
              type="button"
              className={`orbit-wedge nl-solar-wedge-btn${isExpanded ? ' is-expanded-hidden' : ''}${
                verseHovered || showOrbitPortal ? ' is-dimmed' : ''
              }`}
              aria-pressed={lockedWedgeId === wedge.id}
              onMouseEnter={() => {
                cancelWedgeLeave();
                setHoveredWedgeId(wedge.id);
                setHoveredSliceOrbId(null);
              }}
              onMouseLeave={scheduleWedgeLeave}
              onFocus={() => setHoveredWedgeId(wedge.id)}
              onClick={(ev) => {
                ev.stopPropagation();
                setLockedWedgeId((cur) => (cur === wedge.id ? null : wedge.id));
              }}
            >
              <AnimatedIcon name={wedge.icon} size={18} variant="wedge" hovered={isExpanded} />
              <span className="nl-solar-wedge-label">{wedge.label}</span>
            </button>
          );
        })}
      </div>

      {/* Exact Inner Ellipse Core: Ancient Arabic Manuscript + Verse of the Day */}
      <VerseManuscriptCore
        disc={disc}
        isMobile={false}
        paused={paused}
        onOpenPoetry={handleOpenPoetry}
        onHoverChange={setVerseHovered}
      />

      {/* 26 Deduplicated Orbital Celestial Satellites */}
      <div className="nl-solar-orbs-layer" aria-label="Launcher Destinations">
        {SOLAR_ORBS.map((orb, idx) => {
          const isHovered = !verseHovered && hoveredOrbId === orb.id;
          const isSliceMatch = !verseHovered && hoveredSliceOrbId === orb.id;
          const isLinkedLit =
            !verseHovered &&
            !hoveredSliceOrbId &&
            Boolean(activeWedgeId && orb.tethers.includes(activeWedgeId));
          const isDimmed =
            verseHovered ||
            (hoveredSliceOrbId !== null && !isSliceMatch) ||
            (activeWedgeId !== null && !isLinkedLit && !isHovered && !isSliceMatch) ||
            (hoveredOrbId !== null && !isHovered);

          return (
            <button
              key={orb.id}
              ref={(el) => { orbElsRef.current[idx] = el; }}
              type="button"
              data-orb-id={orb.id}
              className={`lum-orb-hit nl-solar-orb-btn${isLinkedLit || isSliceMatch ? ' is-linked-lit' : ''}${
                isHovered ? ' is-orb-hovered' : ''
              }${isDimmed ? ' is-dimmed' : ''}`}
              aria-label={orb.label}
              onMouseEnter={() => {
                cancelOrbLeave();
                setHoveredOrbId(orb.id);
                warmLauncherAction(orb.action);
              }}
              onMouseLeave={scheduleOrbLeave}
              onFocus={() => {
                setHoveredOrbId(orb.id);
                warmLauncherAction(orb.action);
              }}
              onBlur={() => setHoveredOrbId((cur) => (cur === orb.id ? null : cur))}
              onClick={(ev) => {
                ev.stopPropagation();
                handleOrbClick(orb, ev.clientX, ev.clientY);
              }}
            >
              {isHovered ? <OrbHoverPreview animId={orb.animId} /> : null}
              <span className="nl-solar-orb-inner">
                <AnimatedIcon
                  name={orb.icon}
                  size={20}
                  variant="orb"
                  hovered={isHovered || isLinkedLit || isSliceMatch}
                />
                <span className="nl-solar-orb-label">{orb.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
