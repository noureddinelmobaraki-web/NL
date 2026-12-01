/**
 * MobileSolarLauncher
 * - Portrait choreography:
 *   • Bottom dock has 3 permanent buttons (`Watch` · `Listen` · `Read & Art` — NO `Tools` button)
 *     plus a temporary `All` pill active on initial open.
 *   • For the first 5.0 seconds, `All` displays all orbital satellites.
 *   • At T = 5.0s, the `All` pill smoothly collapses away and all orbs vanish in a sleek
 *     white-light flash burst, leaving an ultra-clean central disc + manuscript core.
 *   • Tapping ANY of the 8 capsule wedges inside the central disc immediately syncs the active
 *     bottom dock pill and reveals that section's orbital satellites in place without resetting
 *     disc rotation.
 * - Zero video decoders: runs 192×192 procedural Canvas 2D capsule buffers (60fps active, 30fps idle).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getWhiteOrbEngine, type CapsuleId } from './engines/engineRegistry';
import { CapsuleBufferManager } from './engines/capsuleBufferManager';
import { AnimatedIcon } from './icons/AnimatedIcon';
import { VerseManuscriptCore } from './VerseManuscriptCore';
import {
  getOrbsForMobileTab,
  SOLAR_WEDGES,
  WEDGE_BY_ID,
  type MobileDockTab,
  type SolarDestinationAction,
  type SolarOrbSpec,
  type WarpStyle,
} from './solarCatalog';
import {
  computeDiscMetrics,
  projectDiscPoint,
  projectMobileOrbPositions,
  type DiscMetrics,
  type Point2D,
} from './solarGeometry';
import {
  createStarfield,
  drawCosmicBackdrop,
  drawLuminousTether,
  drawSolarDisc,
  drawWhiteFlashBurst,
} from './solarCanvasDraw';
import { warmLauncherAction } from './launcher.prefetch';

const TAU = Math.PI * 2;
const ALL_AUTO_COLLAPSE_MS = 5000;
const BURST_DURATION_MS = 480;

export interface MobileSolarLauncherProps {
  viewportW: number;
  viewportH: number;
  paused: boolean;
  onLaunch: (
    action: SolarDestinationAction,
    animId: CapsuleId,
    warpStyle: WarpStyle,
    originX: number,
    originY: number,
  ) => void;
}

const PERMANENT_DOCK_TABS: readonly { id: Exclude<MobileDockTab, 'all'>; label: string; icon: string }[] = [
  { id: 'watch', label: 'Watch', icon: 'clapperboard' },
  { id: 'listen', label: 'Listen', icon: 'headphones' },
  { id: 'read-art', label: 'Read & Art', icon: 'book-open' },
];

export function MobileSolarLauncher({
  viewportW,
  viewportH,
  paused,
  onLaunch,
}: MobileSolarLauncherProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wedgeElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const orbElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const orbPositionsRef = useRef<Point2D[]>([]);

  const [showAllPill, setShowAllPill] = useState(true);
  const [activeDock, setActiveDock] = useState<MobileDockTab | null>('all');
  const [activeWedge, setActiveWedge] = useState<CapsuleId | null>(null);
  const [focusedOrbId, setFocusedOrbId] = useState<string | null>(null);

  const userInteractedRef = useRef(false);
  const discRotationRef = useRef(-Math.PI * 0.5); // Never reset on wedge/dock tap!
  const burstPointsRef = useRef<Point2D[]>([]);
  const burstStartMsRef = useRef<number>(-1);

  const visibleOrbs = useMemo(
    () => getOrbsForMobileTab(activeDock, activeWedge),
    [activeDock, activeWedge],
  );
  const visibleOrbsRef = useRef(visibleOrbs);
  visibleOrbsRef.current = visibleOrbs;

  const activeWedgeRef = useRef(activeWedge);
  activeWedgeRef.current = activeWedge;

  const focusedOrbRef = useRef(focusedOrbId);
  focusedOrbRef.current = focusedOrbId;

  const stars = useMemo(() => createStarfield(76), []);
  const disc: DiscMetrics = useMemo(
    () => computeDiscMetrics(viewportW, viewportH, true),
    [viewportW, viewportH],
  );
  const discRef = useRef(disc);
  discRef.current = disc;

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

  // Unified Mobile Canvas 2D loop (192×192 capsule buffers, DPR <= 1.35, paused when hidden)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const buffers = new CapsuleBufferManager(true);
    const whiteOrb = getWhiteOrbEngine();
    whiteOrb?.init();

    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);

    const slice = TAU / SOLAR_WEDGES.length;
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
      const curWedge = activeWedgeRef.current;
      const curOrbs = visibleOrbsRef.current;
      const curFocusedOrb = focusedOrbRef.current;

      // Smooth uninterrupted rotation
      discRotationRef.current = (discRotationRef.current + dt * 0.038) % TAU;
      const discRot = discRotationRef.current;

      buffers.updateAll(nowMs, tSec, curWedge, curWedge, 0.5, 0.5);

      const labelR = curDisc.rIn + (curDisc.rOut - curDisc.rIn) * 0.52;
      for (let i = 0; i < SOLAR_WEDGES.length; i++) {
        const wedge = SOLAR_WEDGES[i];
        const aMid = discRot + (i + 0.5) * slice;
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

      const positions = projectMobileOrbPositions(
        curOrbs.length,
        viewportW,
        viewportH,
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

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCosmicBackdrop(ctx, viewportW, viewportH, curDisc, stars, tSec, whiteOrb);

      // Luminous tethers for visible mobile satellites
      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const pt = positions[i];
        if (!pt) continue;
        for (let t = 0; t < orb.tethers.length; t++) {
          const wId = orb.tethers[t];
          const anchor = wedgeAnchorMap.get(wId);
          if (!anchor) continue;
          const emph = curOrbs.length > 10 ? 0.22 : 0.72;
          drawLuminousTether(ctx, anchor, pt, WEDGE_BY_ID[wId].accentHex, emph, tSec);
        }
      }

      drawSolarDisc(ctx, SOLAR_WEDGES, curDisc, discRot, curWedge, curWedge, buffers, tSec);

      // Stamp visible mobile celestial orbs
      const orbScale = curOrbs.length > 10 ? 0.34 : 0.44;
      for (let i = 0; i < curOrbs.length; i++) {
        const orb = curOrbs[i];
        const pt = positions[i];
        if (!pt) continue;
        const isFoc = curFocusedOrb === orb.id;
        const accentHex = WEDGE_BY_ID[curWedge ?? orb.primaryWedge].accentHex;
        const pulse = Math.sin(tSec * 1.6 + i * 0.8) * 0.6;
        whiteOrb?.stamp(
          ctx,
          pt.x,
          pt.y,
          orbScale * (isFoc ? 1.12 : 1),
          1,
          pulse,
          isFoc ? 1 : 0.3,
          i * 0.7,
          0,
          0.88,
          0,
          accentHex,
          curWedge ? 0.72 : 0.28,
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
  }, [viewportW, viewportH, paused, stars]);

  // Tapping ANY wedge syncs bottom dock pill & reveals that wedge's satellites without resetting rotation
  const handleWedgeTap = useCallback(
    (wedgeId: CapsuleId) => {
      userInteractedRef.current = true;
      setShowAllPill(false);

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

  // Canvas direct polar tap hit-test on any of the 8 wedges (so tapping anywhere on a wedge works!)
  const handleCanvasClick = useCallback(
    (ev: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = ev.currentTarget.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const dx = x - disc.cx;
      const dy = (y - disc.cy) / disc.tiltX;
      const r = Math.hypot(dx, dy);

      if (r >= disc.rIn && r <= disc.rOut * 1.06) {
        const ang = Math.atan2(dy, dx);
        const rel = (((ang - discRotationRef.current) % TAU) + TAU) % TAU;
        const idx = Math.floor((rel / TAU) * SOLAR_WEDGES.length) % SOLAR_WEDGES.length;
        handleWedgeTap(SOLAR_WEDGES[idx].id);
      } else if (visibleOrbs.length > 0) {
        userInteractedRef.current = true;
        triggerWhiteBurst();
        setShowAllPill(false);
        setActiveDock(null);
        setActiveWedge(null);
      }
    },
    [disc, handleWedgeTap, triggerWhiteBurst, visibleOrbs.length],
  );

  const handleDockTap = useCallback(
    (tabId: MobileDockTab) => {
      userInteractedRef.current = true;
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
      onLaunch({ kind: 'open', handler: 'openPoetry' }, 'read', 'pages', originX, originY);
    },
    [onLaunch],
  );

  const handleOrbTap = useCallback(
    (orb: SolarOrbSpec, idx: number) => {
      setFocusedOrbId(orb.id);
      const pt = orbPositionsRef.current[idx] ?? { x: disc.cx, y: disc.cy };
      onLaunch(orb.action, orb.animId, orb.warpStyle, pt.x, pt.y);
    },
    [disc.cx, disc.cy, onLaunch],
  );

  const isCompactAll = visibleOrbs.length > 10;

  return (
    <div className="nl-solar-stage nl-solar-stage--mobile">
      <canvas
        ref={canvasRef}
        className="nl-solar-canvas"
        onClick={handleCanvasClick}
      />

      {/* 8 Tap-Friendly Central Disc Wedges */}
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
                isExpanded ? ' is-expanded' : ''
              }`}
              aria-pressed={isExpanded}
              onClick={(ev) => {
                ev.stopPropagation();
                handleWedgeTap(wedge.id);
              }}
            >
              <AnimatedIcon name={wedge.icon} size={15} variant="wedge" hovered={isExpanded} />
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
      />

      {/* Active Mobile Orbital Satellites */}
      <div className="nl-solar-orbs-layer" aria-label="Launcher Destinations">
        {visibleOrbs.map((orb, idx) => {
          const isFocused = focusedOrbId === orb.id;
          return (
            <button
              key={orb.id}
              ref={(el) => {
                orbElsRef.current[idx] = el;
              }}
              type="button"
              data-orb-id={orb.id}
              className={`mob-lum-orb-hit nl-solar-orb-btn nl-solar-orb-btn--mobile${
                isCompactAll ? ' is-compact' : ''
              }${isFocused ? ' is-focused' : ''}`}
              aria-label={orb.label}
              onPointerDown={() => {
                if (orb.action.kind === 'open') warmLauncherAction(orb.action);
              }}
              onClick={(ev) => {
                ev.stopPropagation();
                handleOrbTap(orb, idx);
              }}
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
            </button>
          );
        })}
      </div>

      {/* Mobile Portrait Bottom Dock: Temporary All pill (collapses at 5s) + 3 Permanent Buttons (Watch, Listen, Read & Art — NO Tools) */}
      <nav className="nl-mobile-solar-dock" aria-label="Launcher Categories">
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
              <AnimatedIcon name={tab.icon} size={15} variant="dock" hovered={isActive} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
