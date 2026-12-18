import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getWhiteOrbEngine, type CapsuleId } from './engines/engineRegistry';
import { CapsuleBufferManager } from './engines/capsuleBufferManager';
import { AnimatedIcon } from './icons/AnimatedIcon';
import { OrbHoverPreview } from './OrbHoverPreview';
import { VerseManuscriptCore } from './VerseManuscriptCore';
import { CameraZoomController } from './cameraZoom';
import { buildLiquidGlassStops, getOrbJewelColor } from './orbColors';
import { getSolarActionHref, isModifiedOrAuxClick } from './solarRoutes';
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
  drawLuminousTether,
  drawOrbitGuides,
  drawSolarDisc,
  type WedgeArcSpan,
} from './solarCanvasDraw';
import { warmLauncherAction } from './launcher.prefetch';
import { resolveSolarOrbsVisibility } from '../../features/adminCommandCenter/hooks/useSiteControlRuntime';

const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;
const BASE_RING_SPEEDS = [0.055, -0.045, 0.036, -0.028] as const;

export interface DesktopSolarLauncherProps {
  viewportW: number;
  viewportH: number;
  paused: boolean;
  hiddenSolarOrbs?: string[];
  isAdminUser?: boolean;
  onLaunch: (
    action: SolarDestinationAction,
    animId: CapsuleId,
    warpStyle: WarpStyle,
    originX: number,
    originY: number,
  ) => void;
}

const EMPTY_HIDDEN_ORBS: string[] = [];

export function DesktopSolarLauncher({
  viewportW,
  viewportH,
  paused,
  hiddenSolarOrbs = EMPTY_HIDDEN_ORBS,
  isAdminUser: _isAdminUser = false,
  onLaunch,
}: DesktopSolarLauncherProps) {
  const rigRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbElsRef = useRef<Array<HTMLAnchorElement | null>>([]);
  const wedgeElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const subSlicePathRefs = useRef<Array<SVGPathElement | null>>([]);
  const subSlicePinRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const portalPathRefs = useRef<Array<SVGPathElement | null>>([]);
  const portalPinRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const orbPositionsRef = useRef<Point2D[]>(SOLAR_ORBS.map(() => ({ x: 0, y: 0 })));
  const cameraRef = useRef(new CameraZoomController());

  // Integrated per-ring orbital angles & eased speeds (ZERO teleportation on hover!)
  const ringAnglesRef = useRef<number[]>([0, 0, 0, 0]);
  const ringCurSpeedsRef = useRef<number[]>([...BASE_RING_SPEEDS]);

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
  const pointerDownOrbRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const lastLaunchStampRef = useRef<number>(0);

  const orbGrayBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));
  const orbTintBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));
  const orbHoverBlendRef = useRef(new Float32Array(SOLAR_ORBS.length));

  const disc: DiscMetrics = useMemo(
    () => computeDiscMetrics(viewportW, viewportH, false),
    [viewportW, viewportH],
  );
  const discRef = useRef(disc);
  discRef.current = disc;

  const activeOrbs = useMemo(
    () => resolveSolarOrbsVisibility(SOLAR_ORBS, hiddenSolarOrbs, false),
    [hiddenSolarOrbs],
  );
  const activeOrbsRef = useRef(activeOrbs);
  activeOrbsRef.current = activeOrbs;

  const wedgeSubItemsMap = useMemo(() => {
    const map = new Map<CapsuleId, SolarOrbSpec[]>();
    for (const w of SOLAR_WEDGES) {
      map.set(w.id, activeOrbs.filter((orb) => orb.tethers.includes(w.id)));
    }
    return map;
  }, [activeOrbs]);

  const wedgeItemCounts = useMemo(
    () => SOLAR_WEDGES.map((w) => wedgeSubItemsMap.get(w.id)?.length ?? 1),
    [wedgeSubItemsMap],
  );
  const wedgeItemCountsRef = useRef(wedgeItemCounts);
  wedgeItemCountsRef.current = wedgeItemCounts;
  const wedgeSubItemsMapRef = useRef(wedgeSubItemsMap);
  wedgeSubItemsMapRef.current = wedgeSubItemsMap;
  const viewportRef = useRef({ w: viewportW, h: viewportH });
  viewportRef.current = { w: viewportW, h: viewportH };
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const buffersRef = useRef<CapsuleBufferManager | null>(null);
  const loopControlRef = useRef<{ pause: () => void; resume: () => void } | null>(null);
  const lastSubDRef = useRef<Array<string | undefined>>([]);
  const lastPortalDRef = useRef<Array<string | undefined>>([]);

  const activeWedgeId: CapsuleId | null = verseHovered ? null : (lockedWedgeId ?? hoveredWedgeId);
  const activeSubItems = useMemo(
    () => (activeWedgeId ? wedgeSubItemsMap.get(activeWedgeId) ?? [] : []),
    [activeWedgeId, wedgeSubItemsMap],
  );

  const hoveredOrbSpec = useMemo(
    () => (hoveredOrbId ? activeOrbs.find((o) => o.id === hoveredOrbId) ?? null : null),
    [activeOrbs, hoveredOrbId],
  );
  const showOrbitPortal = Boolean(!verseHovered && !activeWedgeId && hoveredOrbSpec);
  const portalItems = useMemo(() => {
    if (!hoveredOrbSpec) return [];
    return activeOrbs.filter((o) => o.orbitRing === hoveredOrbSpec.orbitRing);
  }, [activeOrbs, hoveredOrbSpec]);

  useEffect(() => { hoveredWedgeRef.current = hoveredWedgeId; }, [hoveredWedgeId]);
  useEffect(() => { lockedWedgeRef.current = lockedWedgeId; }, [lockedWedgeId]);
  useEffect(() => { hoveredSliceOrbRef.current = hoveredSliceOrbId; }, [hoveredSliceOrbId]);
  useEffect(() => { hoveredOrbRef.current = hoveredOrbId; }, [hoveredOrbId]);
  useEffect(() => { verseHoveredRef.current = verseHovered; }, [verseHovered]);

  const scheduleWedgeLeave = useCallback(() => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
    wedgeLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredWedgeId(null);
      setHoveredSliceOrbId(null);
    }, 120);
  }, []);

  const cancelWedgeLeave = useCallback(() => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
  }, []);

  const scheduleOrbLeave = useCallback(() => {
    window.clearTimeout(orbLeaveTimerRef.current);
    orbLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredOrbId(null);
    }, 120);
  }, []);

  const cancelOrbLeave = useCallback(() => {
    window.clearTimeout(orbLeaveTimerRef.current);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(wedgeLeaveTimerRef.current);
    window.clearTimeout(orbLeaveTimerRef.current);
  }, []);

  // Mount-only CapsuleBufferManager lifecycle (never dispose on modal pause to prevent black flash)
  useEffect(() => {
    const buffers = new CapsuleBufferManager(false);
    buffersRef.current = buffers;
    return () => {
      buffers.dispose();
      buffersRef.current = null;
    };
  }, []);

  // Resize canvas cleanly without tearing down buffers or the rAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);
  }, [viewportW, viewportH]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const whiteOrb = getWhiteOrbEngine();
    whiteOrb?.init();

    const wedgeAnchorMap = new Map<CapsuleId, Point2D>();
    let rafId = 0;
    let frameCount = 0;
    let lastNowMs = performance.now();
    const bootMs = lastNowMs;

    const tick = (nowMs: number) => {
      if (document.hidden || pausedRef.current) {
        rafId = 0;
        return;
      }

      const buffers = buffersRef.current;
      if (!buffers) {
        rafId = 0;
        return;
      }

      frameCount += 1;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastNowMs) * 0.001));
      lastNowMs = nowMs;
      const tSec = (nowMs - bootMs) * 0.001;
      const { w: curW, h: curH } = viewportRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);

      const curDisc = discRef.current;
      const curHovWedge = hoveredWedgeRef.current;
      const curLockWedge = lockedWedgeRef.current;
      const curHovSliceOrb = hoveredSliceOrbRef.current;
      const curHovOrb = hoveredOrbRef.current;
      const curVerseHov = verseHoveredRef.current;
      const spotlightWedge = curVerseHov ? null : (curLockWedge ?? curHovWedge);
      const actIdx = spotlightWedge ? SOLAR_WEDGES.findIndex((w) => w.id === spotlightWedge) : -1;

      // 1) Coupled 360° wedge spring expansion & midpoint anchoring
      const targetSpans = computeTargetSpans(wedgeItemCountsRef.current, actIdx);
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

      const wedgeArcs: WedgeArcSpan[] = [];
      let cursor = discRotationRef.current;
      for (let i = 0; i < SOLAR_WEDGES.length; i++) {
        const a0 = cursor;
        const a1 = cursor + curSpans[i];
        wedgeArcs.push({ a0, a1 });
        cursor = a1;
      }

      // 2) Integrated smooth-braking orbital angles (ZERO teleportation!)
      const curOrbs = activeOrbsRef.current;
      if (orbPositionsRef.current.length !== curOrbs.length) {
        orbPositionsRef.current = curOrbs.map(() => ({ x: 0, y: 0 }));
      }
      if (orbGrayBlendRef.current.length !== curOrbs.length) {
        orbGrayBlendRef.current = new Float32Array(curOrbs.length);
        orbTintBlendRef.current = new Float32Array(curOrbs.length);
        orbHoverBlendRef.current = new Float32Array(curOrbs.length);
      }

      const hovOrbIdx = curHovOrb ? curOrbs.findIndex((o) => o.id === curHovOrb) : -1;
      const hovOrbRing = hovOrbIdx >= 0 ? curOrbs[hovOrbIdx].orbitRing : -1;
      const ringAngles = ringAnglesRef.current;
      const ringSpeeds = ringCurSpeedsRef.current;
      for (let r = 0; r < 4; r++) {
        const targetSpd = r === hovOrbRing || curVerseHov ? 0 : BASE_RING_SPEEDS[r];
        const brakeRate = targetSpd === 0 ? 26 : 9;
        ringSpeeds[r] += (targetSpd - ringSpeeds[r]) * Math.min(1, dt * brakeRate);
        if (targetSpd === 0 && Math.abs(ringSpeeds[r]) < 0.0008) {
          ringSpeeds[r] = 0;
        }
        ringAngles[r] = (ringAngles[r] + ringSpeeds[r] * dt) % TAU;
      }

      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const ang = orb.baseAngleDeg * DEG2RAD + ringAngles[orb.orbitRing];
        const pos = projectSafeOrbit(orb.orbitRing, ang, curW, curH, curDisc);
        orbPositionsRef.current[i] = pos;
        const el = orbElsRef.current[i];
        if (el) {
          el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }

      // 3) Rock-Steady Fixed-Point CameraZoomController
      const cam = cameraRef.current;
      if (curVerseHov) {
        cam.focusOn(curDisc.cx, curDisc.cy, 1.34, curW, curH, true);
      } else if (hovOrbIdx >= 0 && actIdx < 0) {
        const hp = orbPositionsRef.current[hovOrbIdx];
        cam.focusOn(hp.x, hp.y, 1.30, curW, curH, true);
      } else if (actIdx >= 0) {
        const arc = wedgeArcs[actIdx];
        const midA = (arc.a0 + arc.a1) * 0.5;
        const midR = (curDisc.rIn + curDisc.rOut) * 0.5;
        const wp = projectDiscPoint(midA, midR, curDisc.tiltX, curDisc.cx, curDisc.cy, 0, false);
        const fx = curDisc.cx * 0.72 + wp.x * 0.28;
        const fy = curDisc.cy * 0.72 + wp.y * 0.28;
        cam.focusOn(fx, fy, 1.28, curW, curH, false);
      } else {
        cam.reset();
      }
      cam.step(dt);
      if (rigRef.current) {
        rigRef.current.style.transform = cam.toCssTransform();
      }

      const targetVerseFocus = curVerseHov ? 1 : 0;
      verseFocusBlendRef.current += (targetVerseFocus - verseFocusBlendRef.current) * 0.14;
      const verseFocusBlend = verseFocusBlendRef.current;

      buffers.updateAll(
        nowMs,
        tSec,
        curHovWedge,
        curLockWedge,
        pointerNormRef.current.x,
        pointerNormRef.current.y,
      );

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

      // Expanded wedge 3D Liquid-Glass sub-slices
      if (actIdx >= 0) {
        const { a0, a1 } = wedgeArcs[actIdx];
        const subItems = wedgeSubItemsMapRef.current.get(SOLAR_WEDGES[actIdx].id) ?? [];
        const nSub = subItems.length;
        const subSpan = nSub > 0 ? (a1 - a0) / nSub : 0;
        const isSpringExpanding = Math.abs(targetSpans[actIdx] - curSpans[actIdx]) > 0.002;
        const shouldUpdateSubPaths = isSpringExpanding || frameCount % 3 === 0;
        for (let j = 0; j < nSub; j++) {
          const sa0 = a0 + j * subSpan;
          const sa1 = sa0 + subSpan;
          const saMid = (sa0 + sa1) * 0.5;
          const pathEl = subSlicePathRefs.current[j];
          if (pathEl) {
            const needsInitialPath = !pathEl.hasAttribute('d');
            if (shouldUpdateSubPaths || needsInitialPath) {
              const d = buildSubSliceSvgPath(curDisc, sa0, sa1, tSec, 14);
              if (d !== lastSubDRef.current[j] || needsInitialPath) {
                pathEl.setAttribute('d', d);
                lastSubDRef.current[j] = d;
              }
            }
          }
          const pinEl = subSlicePinRefs.current[j];
          if (pinEl) {
            const pinP = projectDiscPoint(saMid, labelR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
            pinEl.style.transform = `translate3d(${pinP.x.toFixed(1)}px, ${pinP.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      // Full 360° Dedicated Orbit Portal
      const isPortalNow = !curVerseHov && actIdx < 0 && hovOrbIdx >= 0;
      if (isPortalNow) {
        const ringOrbs = curOrbs.filter((o) => o.orbitRing === curOrbs[hovOrbIdx].orbitRing);
        const nP = ringOrbs.length;
        const pSpan = TAU / Math.max(1, nP);
        const pBase = -Math.PI * 0.5;
        const shouldUpdatePortalPaths = frameCount % 3 === 0;
        for (let j = 0; j < nP; j++) {
          const pa0 = pBase + j * pSpan;
          const pa1 = pa0 + pSpan;
          const paMid = (pa0 + pa1) * 0.5;
          const pathEl = portalPathRefs.current[j];
          if (pathEl) {
            const needsInitialPath = !pathEl.hasAttribute('d');
            if (shouldUpdatePortalPaths || needsInitialPath) {
              const d = buildSubSliceSvgPath(curDisc, pa0, pa1, tSec, 16);
              if (d !== lastPortalDRef.current[j] || needsInitialPath) {
                pathEl.setAttribute('d', d);
                lastPortalDRef.current[j] = d;
              }
            }
          }
          const pinEl = portalPinRefs.current[j];
          if (pinEl) {
            const pinP = projectDiscPoint(paMid, labelR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
            pinEl.style.transform = `translate3d(${pinP.x.toFixed(1)}px, ${pinP.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, curW, curH);
      whiteOrb?.stampDiscHalo(ctx, curDisc.cx, curDisc.cy, curDisc.rOut, 0.28);
      drawOrbitGuides(ctx, curW, curH, curDisc);

      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const orbPos = orbPositionsRef.current[i];
        const isOrbHovered = !curVerseHov && curHovOrb === orb.id;
        const isSliceExact = !curVerseHov && Boolean(curHovSliceOrb && orb.id === curHovSliceOrb);
        const jewelHex = getOrbJewelColor(orb.id, WEDGE_BY_ID[orb.primaryWedge].accentHex);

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
          drawLuminousTether(ctx, anchor, orbPos, jewelHex, emphasis, tSec);
        }
      }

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

      const grayArr = orbGrayBlendRef.current;
      const tintArr = orbTintBlendRef.current;
      const hovArr = orbHoverBlendRef.current;
      const baseScale = Math.max(0.58, Math.min(0.76, curW / 2150));

      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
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

        const tintHex = getOrbJewelColor(orb.id, WEDGE_BY_ID[orb.primaryWedge].accentHex);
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

    const pause = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const resume = () => {
      if (!document.hidden && !pausedRef.current && !rafId) {
        lastNowMs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    loopControlRef.current = { pause, resume };

    const onVisibility = () => {
      if (document.hidden) {
        pause();
      } else {
        resume();
      }
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        resume();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    resume();

    return () => {
      loopControlRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      pause();
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      loopControlRef.current?.pause();
    } else {
      loopControlRef.current?.resume();
    }
  }, [paused]);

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
      const idx = activeOrbsRef.current.findIndex((o) => o.id === orb.id);
      const pos = idx >= 0 ? orbPositionsRef.current[idx] : undefined;
      onLaunch(orb.action, orb.animId, orb.warpStyle, fallbackX ?? pos?.x ?? disc.cx, fallbackY ?? pos?.y ?? disc.cy);
    },
    [disc.cx, disc.cy, onLaunch],
  );

  const triggerOrbLaunchOnce = useCallback(
    (orb: SolarOrbSpec, clientX?: number, clientY?: number) => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastLaunchStampRef.current < 350) return;
      lastLaunchStampRef.current = now;
      handleOrbClick(orb, clientX, clientY);
    },
    [handleOrbClick],
  );

  const handleLinkPointerDown = useCallback(
    (orb: SolarOrbSpec, ev: React.PointerEvent) => {
      if (isModifiedOrAuxClick(ev)) {
        pointerDownOrbRef.current = null;
        return;
      }
      ringCurSpeedsRef.current[orb.orbitRing] = 0;
      pointerDownOrbRef.current = { id: orb.id, x: ev.clientX, y: ev.clientY };
    },
    [],
  );

  const handleLinkPointerUp = useCallback(
    (orb: SolarOrbSpec, ev: React.PointerEvent) => {
      if (isModifiedOrAuxClick(ev)) return;
      const down = pointerDownOrbRef.current;
      pointerDownOrbRef.current = null;
      if (!down || down.id !== orb.id) return;
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) <= 14) {
        ev.preventDefault();
        ev.stopPropagation();
        triggerOrbLaunchOnce(orb, ev.clientX, ev.clientY);
      }
    },
    [triggerOrbLaunchOnce],
  );

  const handleLinkClick = useCallback(
    (orb: SolarOrbSpec, ev: React.MouseEvent) => {
      if (isModifiedOrAuxClick(ev)) return; // Middle-click / Ctrl / Cmd / Shift opens new tab natively!
      ev.preventDefault();
      ev.stopPropagation();
      triggerOrbLaunchOnce(orb, ev.clientX || undefined, ev.clientY || undefined);
    },
    [triggerOrbLaunchOnce],
  );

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

      {/* Expanded Wedge: Unique Per-Item 3D Liquid-Glass Radial Gradient Sub-Slices */}
      {activeWedgeId && activeSubItems.length > 0 ? (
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
              {activeSubItems.map((item) => {
                const stops = buildLiquidGlassStops(
                  getOrbJewelColor(item.id, WEDGE_BY_ID[item.primaryWedge].accentHex),
                );
                return (
                  <radialGradient
                    key={item.id}
                    id={`nl-sub-rgrad-${item.id}`}
                    cx="32%"
                    cy="24%"
                    r="85%"
                    fx="26%"
                    fy="18%"
                  >
                    {stops.map((st) => (
                      <stop key={st.offset} offset={st.offset} stopColor={st.color} />
                    ))}
                  </radialGradient>
                );
              })}
            </defs>
            {activeSubItems.map((item, j) => {
              const isSliceHov = hoveredSliceOrbId === item.id;
              return (
                <a
                  key={item.id}
                  href={getSolarActionHref(item.action)}
                  aria-label={item.label}
                  onDragStart={(ev) => ev.preventDefault()}
                  onPointerDown={(ev) => handleLinkPointerDown(item, ev)}
                  onPointerUp={(ev) => handleLinkPointerUp(item, ev)}
                  onClick={(ev) => handleLinkClick(item, ev)}
                >
                  <path
                    ref={(el) => { subSlicePathRefs.current[j] = el; }}
                    className={`nl-solar-subslice-path${isSliceHov ? ' is-hovered' : ''}`}
                    fill={`url(#nl-sub-rgrad-${item.id})`}
                    fillOpacity="0.93"
                    onMouseEnter={() => {
                      cancelWedgeLeave();
                      setHoveredSliceOrbId(item.id);
                      warmLauncherAction(item.action);
                    }}
                    onMouseLeave={() => setHoveredSliceOrbId((cur) => (cur === item.id ? null : cur))}
                  />
                </a>
              );
            })}
          </svg>
          {activeSubItems.map((item, j) => {
            const isSliceHov = hoveredSliceOrbId === item.id;
            return (
              <a
                key={item.id}
                ref={(el) => { subSlicePinRefs.current[j] = el; }}
                href={getSolarActionHref(item.action)}
                draggable={false}
                onDragStart={(ev) => ev.preventDefault()}
                className={`nl-solar-subslice-pin${isSliceHov ? ' is-hovered' : ''}`}
                onMouseEnter={() => {
                  cancelWedgeLeave();
                  setHoveredSliceOrbId(item.id);
                  warmLauncherAction(item.action);
                }}
                onMouseLeave={() => setHoveredSliceOrbId((cur) => (cur === item.id ? null : cur))}
                onPointerDown={(ev) => handleLinkPointerDown(item, ev)}
                onPointerUp={(ev) => handleLinkPointerUp(item, ev)}
                onClick={(ev) => handleLinkClick(item, ev)}
              >
                <AnimatedIcon name={item.icon} size={16} variant="wedge" hovered={isSliceHov} />
                <span className="nl-solar-subslice-label">{item.label}</span>
              </a>
            );
          })}
        </div>
      ) : null}

      {/* Full 360° Dedicated Orbit Portal: Unique Per-Item 3D Liquid-Glass Radial Gradients */}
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
                const stops = buildLiquidGlassStops(
                  getOrbJewelColor(item.id, WEDGE_BY_ID[item.primaryWedge].accentHex),
                );
                return (
                  <radialGradient
                    key={item.id}
                    id={`nl-portal-rgrad-${item.id}`}
                    cx="32%"
                    cy="24%"
                    r="85%"
                    fx="26%"
                    fy="18%"
                  >
                    {stops.map((st) => (
                      <stop key={st.offset} offset={st.offset} stopColor={st.color} />
                    ))}
                  </radialGradient>
                );
              })}
            </defs>
            {portalItems.map((item, j) => {
              const isFocus = hoveredOrbId === item.id;
              return (
                <a
                  key={item.id}
                  href={getSolarActionHref(item.action)}
                  aria-label={item.label}
                  onDragStart={(ev) => ev.preventDefault()}
                  onPointerDown={(ev) => handleLinkPointerDown(item, ev)}
                  onPointerUp={(ev) => handleLinkPointerUp(item, ev)}
                  onClick={(ev) => handleLinkClick(item, ev)}
                >
                  <path
                    ref={(el) => { portalPathRefs.current[j] = el; }}
                    className={`nl-solar-subslice-path nl-solar-portal-path${isFocus ? ' is-hovered' : ''}`}
                    fill={`url(#nl-portal-rgrad-${item.id})`}
                    fillOpacity={isFocus ? '0.96' : '0.88'}
                    onMouseEnter={() => {
                      cancelOrbLeave();
                      setHoveredOrbId(item.id);
                      warmLauncherAction(item.action);
                    }}
                  />
                </a>
              );
            })}
          </svg>
          {portalItems.map((item, j) => {
            const isFocus = hoveredOrbId === item.id;
            return (
              <a
                key={item.id}
                ref={(el) => { portalPinRefs.current[j] = el; }}
                href={getSolarActionHref(item.action)}
                draggable={false}
                onDragStart={(ev) => ev.preventDefault()}
                className={`nl-solar-subslice-pin${isFocus ? ' is-hovered' : ''}`}
                onMouseEnter={() => {
                  cancelOrbLeave();
                  setHoveredOrbId(item.id);
                  warmLauncherAction(item.action);
                }}
                onPointerDown={(ev) => handleLinkPointerDown(item, ev)}
                onPointerUp={(ev) => handleLinkPointerUp(item, ev)}
                onClick={(ev) => handleLinkClick(item, ev)}
              >
                <AnimatedIcon name={item.icon} size={15} variant="wedge" hovered={isFocus} />
                <span className="nl-solar-subslice-label">{item.label}</span>
              </a>
            );
          })}
        </div>
      ) : null}

      {/* 8 Central Disc Wedge Anchors (hidden cleanly during 360° Portal OR on expanded wedge) */}
      <div className="nl-solar-wedges-layer" aria-label="Launcher Worlds">
        {SOLAR_WEDGES.map((wedge, idx) => {
          const isHidden = activeWedgeId === wedge.id || showOrbitPortal;
          return (
            <button
              key={wedge.id}
              ref={(el) => { wedgeElsRef.current[idx] = el; }}
              type="button"
              className={`orbit-wedge nl-solar-wedge-btn${isHidden ? ' is-expanded-hidden' : ''}${
                verseHovered ? ' is-dimmed' : ''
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
              <span className="nl-wedge-icon-badge">
                <AnimatedIcon name={wedge.icon} size={16} variant="wedge" hovered={activeWedgeId === wedge.id} />
              </span>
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

      {/* Active Deduplicated Orbital Celestial Satellites */}
      <div className="nl-solar-orbs-layer" aria-label="Launcher Destinations">
        {activeOrbs.map((orb, idx) => {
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
            <a
              key={orb.id}
              ref={(el) => { orbElsRef.current[idx] = el; }}
              href={getSolarActionHref(orb.action)}
              draggable={false}
              onDragStart={(ev) => ev.preventDefault()}
              data-orb-id={orb.id}
              className={`lum-orb-hit nl-solar-orb-btn${isLinkedLit || isSliceMatch ? ' is-linked-lit' : ''}${
                isHovered ? ' is-orb-hovered' : ''
              }${isDimmed ? ' is-dimmed' : ''}`}
              aria-label={orb.label}
              onMouseEnter={() => {
                cancelOrbLeave();
                ringCurSpeedsRef.current[orb.orbitRing] = 0;
                setHoveredOrbId(orb.id);
                warmLauncherAction(orb.action);
              }}
              onMouseLeave={scheduleOrbLeave}
              onFocus={() => {
                ringCurSpeedsRef.current[orb.orbitRing] = 0;
                setHoveredOrbId(orb.id);
                warmLauncherAction(orb.action);
              }}
              onBlur={() => setHoveredOrbId((cur) => (cur === orb.id ? null : cur))}
              onPointerDown={(ev) => handleLinkPointerDown(orb, ev)}
              onPointerUp={(ev) => handleLinkPointerUp(orb, ev)}
              onClick={(ev) => handleLinkClick(orb, ev)}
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
            </a>
          );
        })}
      </div>
    </div>
  );
}
