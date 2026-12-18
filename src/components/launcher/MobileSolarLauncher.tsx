/**
 * MobileSolarLauncher
 * - Portrait choreography:
 *   • Bottom dock has 3 permanent borderless text pills (`Watch` · `Listen` · `Read & Art` — NO `Tools` button)
 *     plus a temporary `All` pill active on initial open.
 *   • For the first 5.0 seconds, `All` displays all orbital satellites.
 *   • At T = 5.0s, the `All` pill smoothly collapses away (480ms) and unmounts cleanly (zero left gap)
 *     while all orbs vanish in a sleek white-light flash burst, leaving an ultra-clean central disc + manuscript core.
 *   • Tapping ANY of the 8 capsule wedges smoothly expands that wedge across 360° via coupled springs,
 *     splits it into clickable colored 3D Liquid-Glass SVG sub-slices, syncs the bottom dock pill,
 *     and reveals its orbital satellites without resetting disc rotation.
 *   • Shared GPU fixed-point CameraZoomController (1.16x orb focus, 1.18x wedge focus, 1.24x verse focus)
 *     while keeping the bottom dock outside the zoomed rig.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getWhiteOrbEngine, type CapsuleId } from './engines/engineRegistry';
import { CapsuleBufferManager } from './engines/capsuleBufferManager';
import { AnimatedIcon } from './icons/AnimatedIcon';
import { VerseManuscriptCore } from './VerseManuscriptCore';
import { CameraZoomController } from './cameraZoom';
import { buildLiquidGlassStops, getOrbJewelColor } from './orbColors';
import { getSolarActionHref, isModifiedOrAuxClick } from './solarRoutes';
import {
  getOrbsForMobileTab,
  SOLAR_ORBS,
  SOLAR_WEDGES,
  WEDGE_BY_ID,
  type MobileDockTab,
  type SolarDestinationAction,
  type SolarOrbSpec,
  type WarpStyle,
} from './solarCatalog';
import {
  buildSubSliceSvgPath,
  computeDiscMetrics,
  computeTargetSpans,
  projectDiscPoint,
  projectMobileOrbPositions,
  type DiscMetrics,
  type Point2D,
} from './solarGeometry';
import {
  drawLuminousTether,
  drawSolarDisc,
  drawWhiteFlashBurst,
  type WedgeArcSpan,
} from './solarCanvasDraw';
import { warmLauncherAction } from './launcher.prefetch';
import { resolveSolarOrbsVisibility } from '../../features/adminCommandCenter/hooks/useSiteControlRuntime';

const TAU = Math.PI * 2;
const ALL_AUTO_COLLAPSE_MS = 5000;
const ALL_UNMOUNT_DELAY_MS = 480;
const BURST_DURATION_MS = 480;

export interface MobileSolarLauncherProps {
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

const PERMANENT_DOCK_TABS: readonly { id: Exclude<MobileDockTab, 'all'>; label: string }[] = [
  { id: 'watch', label: 'Watch' },
  { id: 'listen', label: 'Listen' },
  { id: 'read-art', label: 'Read & Art' },
];

export function MobileSolarLauncher({
  viewportW,
  viewportH,
  paused,
  hiddenSolarOrbs = EMPTY_HIDDEN_ORBS,
  isAdminUser: _isAdminUser = false,
  onLaunch,
}: MobileSolarLauncherProps) {
  const rigRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wedgeElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const subSlicePathRefs = useRef<Array<SVGPathElement | null>>([]);
  const subSlicePinRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const orbElsRef = useRef<Array<HTMLAnchorElement | null>>([]);
  const orbPositionsRef = useRef<Point2D[]>([]);
  const cameraRef = useRef(new CameraZoomController());
  const lastControlInteractionMsRef = useRef(0);
  const orbTouchStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const [showAllPill, setShowAllPill] = useState(true);
  const [mountAllPill, setMountAllPill] = useState(true);
  const [activeDock, setActiveDock] = useState<MobileDockTab | null>('all');
  const [activeWedge, setActiveWedge] = useState<CapsuleId | null>(null);
  const [focusedOrbId, setFocusedOrbId] = useState<string | null>(null);
  const [verseFocused, setVerseFocused] = useState(false);

  const userInteractedRef = useRef(false);
  const discRotationRef = useRef(-Math.PI * 0.5); // Never reset on wedge/dock tap!
  const angularVelRef = useRef(0.038);
  const curSpansRef = useRef<number[]>(SOLAR_WEDGES.map(() => TAU / SOLAR_WEDGES.length));
  const wedgeArcsRef = useRef<WedgeArcSpan[]>(
    SOLAR_WEDGES.map((_, i) => ({
      a0: -Math.PI * 0.5 + (i * TAU) / SOLAR_WEDGES.length,
      a1: -Math.PI * 0.5 + ((i + 1) * TAU) / SOLAR_WEDGES.length,
    })),
  );
  const burstPointsRef = useRef<Point2D[]>([]);
  const burstStartMsRef = useRef<number>(-1);
  const verseFocusBlendRef = useRef(0);

  const activeOrbs = useMemo(
    () => resolveSolarOrbsVisibility(SOLAR_ORBS, hiddenSolarOrbs, false),
    [hiddenSolarOrbs],
  );

  const visibleOrbs = useMemo(
    () =>
      resolveSolarOrbsVisibility(
        getOrbsForMobileTab(activeDock, activeWedge),
        hiddenSolarOrbs,
        false,
      ),
    [activeDock, activeWedge, hiddenSolarOrbs],
  );
  const visibleOrbsRef = useRef(visibleOrbs);
  visibleOrbsRef.current = visibleOrbs;

  const activeWedgeRef = useRef(activeWedge);
  activeWedgeRef.current = activeWedge;

  const focusedOrbRef = useRef(focusedOrbId);
  focusedOrbRef.current = focusedOrbId;

  const verseFocusedRef = useRef(verseFocused);
  verseFocusedRef.current = verseFocused;

  const disc: DiscMetrics = useMemo(
    () => computeDiscMetrics(viewportW, viewportH, true),
    [viewportW, viewportH],
  );
  const discRef = useRef(disc);
  discRef.current = disc;

  // Map each wedge -> its sub-items (all orbs tethered to that wedge)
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

  const activeSubItems = useMemo(
    () => (activeWedge ? wedgeSubItemsMap.get(activeWedge) ?? [] : []),
    [activeWedge, wedgeSubItemsMap],
  );

  // Remove the collapsed All pill from flex layout after its 480ms transition -> zero empty left gap
  useEffect(() => {
    if (showAllPill) return;
    const unmountTimer = window.setTimeout(() => {
      setMountAllPill(false);
    }, ALL_UNMOUNT_DELAY_MS);
    return () => window.clearTimeout(unmountTimer);
  }, [showAllPill]);

  const triggerWhiteBurst = useCallback(() => {
    if (orbPositionsRef.current.length > 0) {
      burstPointsRef.current = orbPositionsRef.current.map((pt) => ({ x: pt.x, y: pt.y }));
      burstStartMsRef.current = performance.now();
    }
  }, []);

  // 5.0-second initial All choreography -> smooth pill collapse + white-light flash burst
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (userInteractedRef.current) return;
      triggerWhiteBurst();
      setShowAllPill(false);
      setActiveDock(null);
      setActiveWedge(null);
    }, ALL_AUTO_COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [triggerWhiteBurst]);

  // Mount-only CapsuleBufferManager lifecycle (never dispose on modal pause to prevent black flash)
  useEffect(() => {
    const buffers = new CapsuleBufferManager(true);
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

  // Unified Mobile Canvas 2D + CameraZoom + Coupled 360° Spring Loop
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
      const curWedge = activeWedgeRef.current;
      const curOrbs = visibleOrbsRef.current;
      const curFocusedOrb = focusedOrbRef.current;
      const curVerseFoc = verseFocusedRef.current;
      const spotlightWedge = curVerseFoc ? null : curWedge;
      const actIdx = spotlightWedge ? SOLAR_WEDGES.findIndex((w) => w.id === spotlightWedge) : -1;

      // 1) Coupled 360° wedge spring expansion & midpoint anchoring (never resets rotation!)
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

      const targetVel = actIdx >= 0 || curVerseFoc ? 0 : 0.038;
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
      wedgeArcsRef.current = wedgeArcs;

      buffers.updateAll(nowMs, tSec, curWedge, curWedge, 0.5, 0.5);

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

      const positions = projectMobileOrbPositions(
        curOrbs.length,
        curW,
        curH,
        curDisc,
        tSec,
      );
      orbPositionsRef.current = positions;

      for (let i = 0; i < curOrbs.length; i++) {
        const el = orbElsRef.current[i];
        const pt = positions[i];
        if (el && pt) {
          el.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }

      // Step Fixed-Point CameraZoomController (1.16x orb, 1.18x wedge, 1.24x verse)
      const cam = cameraRef.current;
      const focIdx = curFocusedOrb ? curOrbs.findIndex((o) => o.id === curFocusedOrb) : -1;
      if (curVerseFoc) {
        cam.focusOn(curDisc.cx, curDisc.cy, 1.24, curW, curH, false);
      } else if (focIdx >= 0 && positions[focIdx]) {
        cam.focusOn(positions[focIdx].x, positions[focIdx].y, 1.16, curW, curH, true);
      } else if (actIdx >= 0) {
        const arc = wedgeArcs[actIdx];
        const midA = (arc.a0 + arc.a1) * 0.5;
        const midR = (curDisc.rIn + curDisc.rOut) * 0.5;
        const wp = projectDiscPoint(midA, midR, curDisc.tiltX, curDisc.cx, curDisc.cy, tSec, false);
        cam.focusOn(wp.x, wp.y, 1.18, curW, curH, false);
      } else {
        cam.reset();
      }
      cam.step(dt);
      if (rigRef.current) {
        rigRef.current.style.transform = cam.toCssTransform();
      }

      const targetVerseFocus = curVerseFoc ? 1 : 0;
      verseFocusBlendRef.current += (targetVerseFocus - verseFocusBlendRef.current) * 0.14;
      const verseFocusBlend = verseFocusBlendRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, curW, curH);
      whiteOrb?.stampDiscHalo(ctx, curDisc.cx, curDisc.cy, curDisc.rOut, 0.28);

      // Luminous tethers for visible mobile satellites
      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const pt = positions[i];
        if (!pt) continue;
        const jewelHex = getOrbJewelColor(orb.id, WEDGE_BY_ID[orb.primaryWedge].accentHex);
        for (let t = 0; t < orb.tethers.length; t++) {
          const wId = orb.tethers[t];
          const anchor = wedgeAnchorMap.get(wId);
          if (!anchor) continue;
          const emph = curVerseFoc ? 0.04 : curOrbs.length > 10 ? 0.22 : 0.72;
          drawLuminousTether(ctx, anchor, pt, jewelHex, emph, tSec);
        }
      }

      drawSolarDisc(
        ctx,
        SOLAR_WEDGES,
        curDisc,
        wedgeArcs,
        curVerseFoc ? null : curWedge,
        curVerseFoc ? null : curWedge,
        buffers,
        tSec,
        verseFocusBlend,
        false,
      );

      // Stamp visible mobile celestial orbs
      const orbScale = curOrbs.length > 10 ? 0.34 : 0.44;
      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const pt = positions[i];
        if (!pt) continue;
        const isFoc = curFocusedOrb === orb.id;
        const accentHex = getOrbJewelColor(orb.id, WEDGE_BY_ID[curWedge ?? orb.primaryWedge].accentHex);
        const pulse = Math.sin(tSec * 1.6 + i * 0.8) * 0.6;
        whiteOrb?.stamp(
          ctx,
          pt.x,
          pt.y,
          orbScale * (isFoc ? 1.12 : 1),
          curVerseFoc ? 0.68 : 1,
          pulse,
          isFoc ? 1 : 0.3,
          i * 0.7,
          0,
          0.88,
          curVerseFoc ? 0.85 : 0,
          accentHex,
          curWedge ? 0.78 : 0.35,
          tSec,
        );
      }

      // Sleek white-light flash burst when orbs vanish at T=5s or toggle-off
      if (burstStartMsRef.current >= 0) {
        const bp = (nowMs - burstStartMsRef.current) / BURST_DURATION_MS;
        if (bp >= 1) {
          burstStartMsRef.current = -1;
          burstPointsRef.current = [];
        } else {
          drawWhiteFlashBurst(ctx, burstPointsRef.current, bp);
        }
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

  // Tapping ANY wedge syncs bottom dock pill, expands colored sub-slices & reveals satellites without resetting rotation
  const handleWedgeTap = useCallback(
    (wedgeId: CapsuleId) => {
      userInteractedRef.current = true;
      lastControlInteractionMsRef.current = performance.now();
      setShowAllPill(false);
      setFocusedOrbId(null);

      if (activeWedge === wedgeId) {
        triggerWhiteBurst();
        setActiveWedge(null);
        setActiveDock(null);
        return;
      }

      const spec = WEDGE_BY_ID[wedgeId];
      setActiveWedge(wedgeId);
      setActiveDock(spec.mobileDockGroup);
    },
    [activeWedge, triggerWhiteBurst],
  );

  const handleOrbTap = useCallback(
    (orb: SolarOrbSpec, fallbackX?: number, fallbackY?: number) => {
      userInteractedRef.current = true;
      lastControlInteractionMsRef.current = performance.now();
      const idx = visibleOrbsRef.current.findIndex((o) => o.id === orb.id);
      const pt = idx >= 0 ? orbPositionsRef.current[idx] : undefined;
      onLaunch(orb.action, orb.animId, orb.warpStyle, fallbackX ?? pt?.x ?? disc.cx, fallbackY ?? pt?.y ?? disc.cy);
    },
    [disc.cx, disc.cy, onLaunch],
  );

  const handleMobileItemPointerDown = useCallback(
    (orb: SolarOrbSpec, ev: React.PointerEvent) => {
      warmLauncherAction(orb.action);
      if (isModifiedOrAuxClick(ev)) return;
      orbTouchStartRef.current = { id: orb.id, x: ev.clientX, y: ev.clientY };
      lastControlInteractionMsRef.current = performance.now();
    },
    [],
  );

  const handleMobileItemPointerUp = useCallback(
    (orb: SolarOrbSpec, ev: React.PointerEvent) => {
      if (isModifiedOrAuxClick(ev)) return;
      const start = orbTouchStartRef.current;
      orbTouchStartRef.current = null;
      if (start && start.id === orb.id && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) <= 32) {
        ev.preventDefault();
        ev.stopPropagation();
        lastControlInteractionMsRef.current = performance.now();
        handleOrbTap(orb, ev.clientX, ev.clientY);
      }
    },
    [handleOrbTap],
  );

  const handleMobileItemClick = useCallback(
    (orb: SolarOrbSpec, ev: React.MouseEvent) => {
      if (isModifiedOrAuxClick(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (performance.now() - lastControlInteractionMsRef.current > 350) {
        lastControlInteractionMsRef.current = performance.now();
        handleOrbTap(orb, ev.clientX, ev.clientY);
      }
    },
    [handleOrbTap],
  );

  // Canvas direct polar tap hit-test against nearest orb first, then dynamic coupled wedge arcs
  const handleCanvasClick = useCallback(
    (ev: React.MouseEvent<HTMLCanvasElement>) => {
      if (performance.now() - lastControlInteractionMsRef.current < 400) return;

      const rect = ev.currentTarget.getBoundingClientRect();
      const x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * viewportW;
      const y = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * viewportH;

      const curOrbs = visibleOrbsRef.current;
      const curPositions = orbPositionsRef.current;
      let nearestIdx = -1;
      let nearestDist = 48;
      for (let i = 0; i < curOrbs.length; i++) {
        const pt = curPositions[i];
        if (!pt) continue;
        const d = Math.hypot(x - pt.x, y - pt.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = i;
        }
      }
      if (nearestIdx >= 0 && curOrbs[nearestIdx]) {
        handleOrbTap(curOrbs[nearestIdx], ev.clientX, ev.clientY);
        return;
      }

      const dx = x - disc.cx;
      const dy = (y - disc.cy) / disc.tiltX;
      const r = Math.hypot(dx, dy);

      if (r >= disc.rIn && r <= disc.rOut * 1.06) {
        const ang = Math.atan2(dy, dx);
        const arcs = wedgeArcsRef.current;
        let hitIdx = -1;
        for (let i = 0; i < arcs.length; i++) {
          const span = arcs[i].a1 - arcs[i].a0;
          const rel = (((ang - arcs[i].a0) % TAU) + TAU) % TAU;
          if (rel <= span) {
            hitIdx = i;
            break;
          }
        }
        if (hitIdx >= 0 && SOLAR_WEDGES[hitIdx]) {
          handleWedgeTap(SOLAR_WEDGES[hitIdx].id);
        }
      } else if (visibleOrbs.length > 0 || activeWedge) {
        userInteractedRef.current = true;
        triggerWhiteBurst();
        setShowAllPill(false);
        setActiveDock(null);
        setActiveWedge(null);
        setFocusedOrbId(null);
      }
    },
    [activeWedge, disc, handleOrbTap, handleWedgeTap, triggerWhiteBurst, viewportH, viewportW, visibleOrbs.length],
  );

  const handleDockTap = useCallback(
    (tabId: MobileDockTab) => {
      userInteractedRef.current = true;
      lastControlInteractionMsRef.current = performance.now();
      setFocusedOrbId(null);
      if (tabId !== 'all') {
        setShowAllPill(false);
      }
      if (activeDock === tabId && !activeWedge) {
        triggerWhiteBurst();
        setActiveDock(null);
        return;
      }
      setActiveWedge(null);
      setActiveDock(tabId);
    },
    [activeDock, activeWedge, triggerWhiteBurst],
  );

  const handleOpenPoetry = useCallback(
    (originX: number, originY: number) => {
      lastControlInteractionMsRef.current = performance.now();
      onLaunch({ kind: 'open', handler: 'openPoetry' }, 'read', 'pages', originX, originY);
    },
    [onLaunch],
  );

  const isCompactAll = visibleOrbs.length > 10;
  const activeWedgeSpec = activeWedge ? WEDGE_BY_ID[activeWedge] : null;

  return (
    <>
      <div
        ref={rigRef}
        className="nl-solar-stage nl-solar-stage--mobile nl-solar-camera-rig"
      >
        <canvas
          ref={canvasRef}
          className="nl-solar-canvas"
          onClick={handleCanvasClick}
        />

        {/* Expanded Wedge Colored 3D Liquid-Glass SVG Sub-Slices */}
        {activeWedgeSpec && activeSubItems.length > 0 ? (
          <div className="nl-solar-subslices-layer">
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
                      id={`nl-mob-sub-rgrad-${item.id}`}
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
                const isFoc = focusedOrbId === item.id;
                return (
                  <a
                    key={item.id}
                    href={getSolarActionHref(item.action)}
                    aria-label={item.label}
                    onDragStart={(ev) => ev.preventDefault()}
                    onPointerDown={(ev) => handleMobileItemPointerDown(item, ev)}
                    onPointerUp={(ev) => handleMobileItemPointerUp(item, ev)}
                    onPointerCancel={() => { orbTouchStartRef.current = null; }}
                    onClick={(ev) => handleMobileItemClick(item, ev)}
                  >
                    <path
                      ref={(el) => { subSlicePathRefs.current[j] = el; }}
                      className={`nl-solar-subslice-path${isFoc ? ' is-hovered' : ''}`}
                      fill={`url(#nl-mob-sub-rgrad-${item.id})`}
                      fillOpacity="0.93"
                    />
                  </a>
                );
              })}
            </svg>
            {activeSubItems.map((item, j) => {
              const isFoc = focusedOrbId === item.id;
              return (
                <a
                  key={item.id}
                  ref={(el) => { subSlicePinRefs.current[j] = el; }}
                  href={getSolarActionHref(item.action)}
                  draggable={false}
                  onDragStart={(ev) => ev.preventDefault()}
                  className={`nl-solar-subslice-pin nl-solar-subslice-pin--mobile${isFoc ? ' is-hovered' : ''}`}
                  onPointerDown={(ev) => handleMobileItemPointerDown(item, ev)}
                  onPointerUp={(ev) => handleMobileItemPointerUp(item, ev)}
                  onPointerCancel={() => { orbTouchStartRef.current = null; }}
                  onClick={(ev) => handleMobileItemClick(item, ev)}
                >
                  <AnimatedIcon name={item.icon} size={13} variant="wedge" hovered={isFoc} />
                  <span className="nl-solar-subslice-label">{item.label}</span>
                </a>
              );
            })}
          </div>
        ) : null}

        {/* 8 Tap-Friendly Central Disc Wedges (expanded wedge hides so colored sub-slices take over!) */}
        <div className="nl-solar-wedges-layer" aria-label="Launcher Worlds">
          {SOLAR_WEDGES.map((wedge, idx) => {
            const isExpanded = activeWedge === wedge.id;
            return (
              <button
                key={wedge.id}
                ref={(el) => {
                  wedgeElsRef.current[idx] = el;
                }}
                type="button"
                className={`orbit-wedge nl-solar-wedge-btn nl-solar-wedge-btn--mobile${
                  isExpanded ? ' is-expanded-hidden' : ''
                }${verseFocused ? ' is-dimmed' : ''}`}
                aria-pressed={isExpanded}
                onClick={(ev) => {
                  ev.stopPropagation();
                  handleWedgeTap(wedge.id);
                }}
              >
                <span className="nl-wedge-icon-badge nl-wedge-icon-badge--mobile">
                  <AnimatedIcon name={wedge.icon} size={13} variant="wedge" hovered={isExpanded} />
                </span>
                <span className="nl-solar-wedge-label">{wedge.label}</span>
              </button>
            );
          })}
        </div>

        {/* Exact Inner Ellipse Core: Ancient Arabic Manuscript */}
        <VerseManuscriptCore
          disc={disc}
          isMobile
          paused={paused}
          onOpenPoetry={handleOpenPoetry}
          onHoverChange={setVerseFocused}
        />

        {/* Active Mobile Orbital Satellites */}
        <div className="nl-solar-orbs-layer" aria-label="Launcher Destinations">
          {visibleOrbs.map((orb, idx) => {
            const isFocused = focusedOrbId === orb.id;
            return (
              <a
                key={orb.id}
                ref={(el) => {
                  orbElsRef.current[idx] = el;
                }}
                href={getSolarActionHref(orb.action)}
                draggable={false}
                onDragStart={(ev) => ev.preventDefault()}
                data-orb-id={orb.id}
                className={`mob-lum-orb-hit nl-solar-orb-btn nl-solar-orb-btn--mobile${
                  isCompactAll ? ' is-compact' : ''
                }${isFocused ? ' is-focused' : ''}`}
                aria-label={orb.label}
                onPointerDown={(ev) => handleMobileItemPointerDown(orb, ev)}
                onPointerUp={(ev) => handleMobileItemPointerUp(orb, ev)}
                onPointerCancel={() => { orbTouchStartRef.current = null; }}
                onClick={(ev) => handleMobileItemClick(orb, ev)}
              >
                <span className="nl-solar-orb-inner">
                  <AnimatedIcon
                    name={orb.icon}
                    size={isCompactAll ? 15 : 18}
                    variant="orb"
                    hovered={isFocused}
                  />
                  <span className="nl-solar-orb-label">{orb.label}</span>
                </span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Mobile Portrait Bottom Dock (outside zoomed rig so it stays rock-steady; All unmounts after 480ms collapse for zero empty left gap) */}
      <nav className="nl-mobile-solar-dock" aria-label="Launcher Categories">
        {mountAllPill ? (
          <button
            type="button"
            className={`nl-mobile-dock-pill nl-mobile-dock-pill--all${
              showAllPill ? ' is-visible' : ' is-collapsed'
            }${activeDock === 'all' ? ' is-active' : ''}`}
            tabIndex={showAllPill ? 0 : -1}
            aria-hidden={!showAllPill}
            onClick={() => handleDockTap('all')}
          >
            <span>All</span>
          </button>
        ) : null}

        {PERMANENT_DOCK_TABS.map((tab) => {
          const isActive = activeDock === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`nl-mobile-dock-pill${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
              onClick={() => handleDockTap(tab.id)}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
