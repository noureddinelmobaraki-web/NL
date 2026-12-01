/**
 * DesktopSolarLauncher
 * - Zero video decoders: runs all 8 pre-placed procedural Canvas 2D capsule worlds
 *   (256×256 offscreen buffers: 60fps hovered wedge, staggered 30fps idle wedges).
 * - Deduplicated 26 unique orbital destinations across 4 viewport-safe nested elliptical orbits.
 * - Dual tethers for Audiobooks (Listen + Read), Noir B&W & Vintage Ads (Watch + Nostalgia).
 * - Celestial 6-layer White Orbs (`white-orb.js`) with spotlight jewel tint & charcoal mist states.
 * - Ethereal 144×144 feathered procedural animation preview inside hovered orbital orb.
 * - Exact inner ellipse alignment (`liquidOffset = 0`) with `VerseManuscriptCore`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getWhiteOrbEngine,
  type CapsuleId,
} from './engines/engineRegistry';
import { CapsuleBufferManager } from './engines/capsuleBufferManager';
import { AnimatedIcon } from './icons/AnimatedIcon';
import { OrbHoverPreview } from './OrbHoverPreview';
import { VerseManuscriptCore } from './VerseManuscriptCore';
import {
  SOLAR_ORBS,
  SOLAR_WEDGES,
  WEDGE_BY_ID,
  type SolarDestinationAction,
  type SolarOrbSpec,
  type WarpStyle,
} from './solarCatalog';
import {
  computeDiscMetrics,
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
} from './solarCanvasDraw';
import { warmLauncherAction } from './launcher.prefetch';

const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;

export interface DesktopSolarLauncherProps {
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

export function DesktopSolarLauncher({
  viewportW,
  viewportH,
  paused,
  onLaunch,
}: DesktopSolarLauncherProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const wedgeElsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const orbPositionsRef = useRef<Point2D[]>(SOLAR_ORBS.map(() => ({ x: 0, y: 0 })));

  const [hoveredWedgeId, setHoveredWedgeId] = useState<CapsuleId | null>(null);
  const [lockedWedgeId, setLockedWedgeId] = useState<CapsuleId | null>(null);
  const [hoveredOrbId, setHoveredOrbId] = useState<string | null>(null);
  const [verseHovered, setVerseHovered] = useState(false);

  const hoveredWedgeRef = useRef<CapsuleId | null>(null);
  const lockedWedgeRef = useRef<CapsuleId | null>(null);
  const hoveredOrbRef = useRef<string | null>(null);
  const verseHoveredRef = useRef(false);
  const verseFocusBlendRef = useRef(0);
  const pointerNormRef = useRef({ x: 0.5, y: 0.5 });
  const discRotationRef = useRef(-Math.PI * 0.5);

  // Per-orb smooth kinetic blend states (allocated once, zero GC churn in rAF)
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

  useEffect(() => {
    hoveredWedgeRef.current = hoveredWedgeId;
  }, [hoveredWedgeId]);

  useEffect(() => {
    lockedWedgeRef.current = lockedWedgeId;
  }, [lockedWedgeId]);

  useEffect(() => {
    hoveredOrbRef.current = hoveredOrbId;
  }, [hoveredOrbId]);

  useEffect(() => {
    verseHoveredRef.current = verseHovered;
  }, [verseHovered]);

  // Unified GPU Canvas 2D render loop (DPR <= 1.35, paused when hidden or warping)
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
      const curHovWedge = hoveredWedgeRef.current;
      const curLockWedge = lockedWedgeRef.current;
      const curHovOrb = hoveredOrbRef.current;
      const curVerseHov = verseHoveredRef.current;
      const spotlightWedge = curVerseHov ? null : (curHovWedge ?? curLockWedge);

      // Smoothly blend global spotlight dimming toward the warm manuscript core
      const targetVerseFocus = curVerseHov ? 1 : 0;
      verseFocusBlendRef.current += (targetVerseFocus - verseFocusBlendRef.current) * 0.14;
      const verseFocusBlend = verseFocusBlendRef.current;

      // Gentle cosmic disc rotation (slows softly during hover for effortless precision)
      const rotSpeed = curHovWedge || curHovOrb || curVerseHov ? 0.012 : 0.042;
      discRotationRef.current = (discRotationRef.current + dt * rotSpeed) % TAU;
      const discRot = discRotationRef.current;

      // Advance procedural capsule offscreen buffers (60fps hovered, staggered 30fps idle)
      buffers.updateAll(
        nowMs,
        tSec,
        curHovWedge,
        curLockWedge,
        pointerNormRef.current.x,
        pointerNormRef.current.y,
      );

      // Compute outer rim anchor points for all 8 wedges + sync wedge DOM button transforms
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

      // Compute all 26 safe orbital positions & sync orb DOM button transforms
      for (let i = 0; i < SOLAR_ORBS.length; i++) {
        const orb = SOLAR_ORBS[i];
        const ang = orb.baseAngleDeg * DEG2RAD + tSec * orb.orbitSpeed;
        const pos = projectSafeOrbit(orb.orbitRing, ang, viewportW, viewportH, curDisc);
        orbPositionsRef.current[i] = pos;
        const el = orbElsRef.current[i];
        if (el) {
          el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      }

      // Render unified GPU Canvas scene
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCosmicBackdrop(ctx, viewportW, viewportH, curDisc, stars, tSec, whiteOrb);
      drawOrbitGuides(ctx, viewportW, viewportH, curDisc);

      // Draw luminous Bezier tethers (including dual-tether connections)
      for (let i = 0; i < SOLAR_ORBS.length; i++) {
        const orb = SOLAR_ORBS[i];
        const orbPos = orbPositionsRef.current[i];
        const isOrbHovered = !curVerseHov && curHovOrb === orb.id;

        for (let t = 0; t < orb.tethers.length; t++) {
          const wedgeId = orb.tethers[t];
          const anchor = wedgeAnchorMap.get(wedgeId);
          if (!anchor) continue;
          const isWedgeFocused = spotlightWedge === wedgeId;
          const emphasis = curVerseHov
            ? 0.03
            : isOrbHovered
              ? 1.0
              : isWedgeFocused
                ? 0.85
                : spotlightWedge || curHovOrb
                  ? 0.04
                  : 0.24;
          drawLuminousTether(ctx, anchor, orbPos, WEDGE_BY_ID[wedgeId].accentHex, emphasis, tSec);
        }
      }

      // Draw central 3D-tilted 8-wedge liquid-glass solar disc
      drawSolarDisc(
        ctx,
        SOLAR_WEDGES,
        curDisc,
        discRot,
        curVerseHov ? null : curHovWedge,
        curVerseHov ? null : curLockWedge,
        buffers,
        tSec,
        verseFocusBlend,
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
        const isLinked = !curVerseHov && spotlightWedge ? orb.tethers.includes(spotlightWedge) : false;
        const isDimmed =
          curVerseHov ||
          (spotlightWedge !== null && !isLinked && !isOrbHov) ||
          (curHovOrb !== null && !isOrbHov);

        const targetGray = curVerseHov ? 1 : isDimmed ? 0.86 : 0;
        const targetTint = !curVerseHov && (isOrbHov || isLinked) ? 0.88 : 0;
        const targetHov = curVerseHov ? 0 : isOrbHov ? 1 : isLinked ? 0.45 : 0;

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
          (i % 5 - 2) * 0.18,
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
  }, [viewportW, viewportH, paused, stars]);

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
    (orb: SolarOrbSpec, idx: number) => {
      const pos = orbPositionsRef.current[idx] ?? { x: disc.cx, y: disc.cy };
      onLaunch(orb.action, orb.animId, orb.warpStyle, pos.x, pos.y);
    },
    [disc.cx, disc.cy, onLaunch],
  );

  const handleOrbIntent = useCallback((orb: SolarOrbSpec) => {
    setHoveredOrbId(orb.id);
    if (orb.action.kind === 'open') {
      warmLauncherAction(orb.action);
    }
  }, []);

  const spotlightWedge = verseHovered ? null : (hoveredWedgeId ?? lockedWedgeId);

  const stageStyle = {
    '--verse-cx': `${disc.cx}px`,
    '--verse-cy': `${disc.cy}px`,
  } as React.CSSProperties;

  return (
    <div
      className={`nl-solar-stage nl-solar-stage--desktop${verseHovered && !paused ? ' is-verse-focused' : ''}`}
      style={stageStyle}
      onPointerMove={handleStagePointerMove}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget || ev.target === canvasRef.current) {
          setLockedWedgeId(null);
        }
      }}
    >
      <canvas ref={canvasRef} className="nl-solar-canvas" aria-hidden="true" />

      {/* 8 Central Disc Wedge Interactive Anchors */}
      <div className="nl-solar-wedges-layer" aria-label="Launcher Worlds">
        {SOLAR_WEDGES.map((wedge, idx) => {
          const isExpanded = !verseHovered && (hoveredWedgeId === wedge.id || lockedWedgeId === wedge.id);
          return (
            <button
              key={wedge.id}
              ref={(el) => {
                wedgeElsRef.current[idx] = el;
              }}
              type="button"
              className={`orbit-wedge nl-solar-wedge-btn${isExpanded ? ' is-expanded' : ''}${
                verseHovered ? ' is-dimmed' : ''
              }`}
              aria-pressed={lockedWedgeId === wedge.id}
              onMouseEnter={() => setHoveredWedgeId(wedge.id)}
              onMouseLeave={() => setHoveredWedgeId((cur) => (cur === wedge.id ? null : cur))}
              onFocus={() => setHoveredWedgeId(wedge.id)}
              onBlur={() => setHoveredWedgeId((cur) => (cur === wedge.id ? null : cur))}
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
          const isLinkedLit = !verseHovered && Boolean(spotlightWedge && orb.tethers.includes(spotlightWedge));
          const isDimmed =
            verseHovered ||
            (spotlightWedge !== null && !isLinkedLit && !isHovered) ||
            (hoveredOrbId !== null && !isHovered);

          return (
            <button
              key={orb.id}
              ref={(el) => {
                orbElsRef.current[idx] = el;
              }}
              type="button"
              data-orb-id={orb.id}
              className={`lum-orb-hit nl-solar-orb-btn${isLinkedLit ? ' is-linked-lit' : ''}${
                isHovered ? ' is-orb-hovered' : ''
              }${isDimmed ? ' is-dimmed' : ''}`}
              aria-label={orb.label}
              onMouseEnter={() => handleOrbIntent(orb)}
              onPointerDown={() => handleOrbIntent(orb)}
              onMouseLeave={() => setHoveredOrbId((cur) => (cur === orb.id ? null : cur))}
              onFocus={() => handleOrbIntent(orb)}
              onBlur={() => setHoveredOrbId((cur) => (cur === orb.id ? null : cur))}
              onClick={(ev) => {
                ev.stopPropagation();
                handleOrbClick(orb, idx);
              }}
            >
              {isHovered ? <OrbHoverPreview animId={orb.animId} /> : null}
              <span className="nl-solar-orb-inner">
                <AnimatedIcon
                  name={orb.icon}
                  size={20}
                  variant="orb"
                  hovered={isHovered || isLinkedLit}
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
