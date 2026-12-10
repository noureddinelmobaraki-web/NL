import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Search, User, Volume2, VolumeX } from 'lucide-react';
import type { OpenHandler } from '../../components/launcher/graph.config';
import { warmLauncherAction } from '../../components/launcher/launcher.prefetch';
import { triggerLuminousFlash } from '../../transitions/luminousFlash';
import { MoireBackdropCanvas } from './MoireBackdropCanvas';
import { MobileWheelBentoPanel } from './MobileWheelBentoPanel';
import { MobileWheelIcon } from './MobileWheelIcon';
import { MobileWheelSearchSheet } from './MobileWheelSearchSheet';
import {
  buildCrimsonBrushSwipe,
  buildPaintedCardFrame,
  buildPaintedHubPaths,
  buildPaintedWedgeData,
  polar,
  type CrimsonBrushSwipeData,
  type PaintedCardFrame,
  type PaintedWedgeData,
} from './painterlyGeometry';
import {
  type MobileWheelItem,
  type MobileWheelLayoutBlock,
  type MobileWheelSlice,
} from './mobileWheelCatalog';
import { useMobileWheelNavigation } from './useMobileWheelNavigation';
import { shortestAngleTarget, useMobileWheelSpring } from './useMobileWheelSpring';
import { playExpandSound, playLaunchChord, playWheelNote } from './wheelAudioEngine';
import './mobileWheelHome.css';

const SOUND_STORAGE_KEY = 'nl_mwh_sound_v1';
const BACKDROP_STORAGE_KEY = 'nl_mwh_backdrop_v1';

const WHEEL_VIEW_HALF = 170;
const WHEEL_VIEW_SIZE = WHEEL_VIEW_HALF * 2;
const WEDGE_INNER_R = 62;
const WEDGE_OUTER_R = 148;
const WEDGE_ICON_R = 104;
const CRIMSON_ARC_R = 152;
const HUB_RADIUS = 54;

type BackdropMode = 'moire' | 'obsidian';

interface SliceGeometry {
  slice: MobileWheelSlice;
  index: number;
  iconLeftPct: number;
  iconTopPct: number;
  wedge: PaintedWedgeData;
  crimson: CrimsonBrushSwipeData;
}

function readStoredSound(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    /* ignore storage errors */
  }
  return true;
}

function readStoredBackdrop(): BackdropMode {
  if (typeof window === 'undefined') return 'moire';
  try {
    const raw = window.localStorage.getItem(BACKDROP_STORAGE_KEY);
    if (raw === 'obsidian' || raw === 'moire') return raw;
  } catch {
    /* ignore storage errors */
  }
  return 'moire';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) + 17;
}

function buildSliceGeometries(slices: readonly MobileWheelSlice[]): readonly SliceGeometry[] {
  const count = slices.length;
  if (count === 0) return [];
  const sliceDeg = 360 / count;
  const gapDeg = count > 1 ? 3.2 : 0;

  return slices.map((slice, index) => {
    const midDeg = -90 + index * sliceDeg;
    const startDeg = midDeg - sliceDeg * 0.5 + gapDeg * 0.5;
    const endDeg = midDeg + sliceDeg * 0.5 - gapDeg * 0.5;
    const [ix, iy] = polar(WEDGE_ICON_R, midDeg);
    const seedBase = hashSeed(slice.id) + index * 97;

    return {
      slice,
      index,
      iconLeftPct: ((ix + WHEEL_VIEW_HALF) / WHEEL_VIEW_SIZE) * 100,
      iconTopPct: ((iy + WHEEL_VIEW_HALF) / WHEEL_VIEW_SIZE) * 100,
      wedge: buildPaintedWedgeData(seedBase, startDeg, endDeg, WEDGE_INNER_R, WEDGE_OUTER_R),
      crimson: buildCrimsonBrushSwipe(seedBase + 503, startDeg + 1, endDeg - 1, CRIMSON_ARC_R),
    };
  });
}

function buildCardFrameMap(slices: readonly MobileWheelSlice[]): Record<string, PaintedCardFrame> {
  const map: Record<string, PaintedCardFrame> = {};
  for (const slice of slices) {
    const blocks: readonly MobileWheelLayoutBlock[] =
      slice.layout ?? slice.items.map((item) => ({ kind: 'single', id: item.id }));
    blocks.forEach((block, idx) => {
      const key =
        block.kind === 'single'
          ? `${slice.id}:s:${block.id}`
          : `${slice.id}:g:${block.title}:${block.ids.join('-')}`;
      map[key] = buildPaintedCardFrame(hashSeed(key) + idx * 31);
    });
  }
  return map;
}

export function MobileWheelHomeScreen() {
  const { slices, isAdminUser, hiddenSolarOrbs, openDestination, openAccounts } =
    useMobileWheelNavigation();

  const [activeIdx, setActiveIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readStoredSound);
  const [backdropMode, setBackdropMode] = useState<BackdropMode>(readStoredBackdrop);

  const safeActiveIdx = slices.length > 0 ? Math.min(activeIdx, slices.length - 1) : 0;
  const activeSlice = slices[safeActiveIdx] ?? null;

  const activeIdxRef = useRef(safeActiveIdx);
  activeIdxRef.current = safeActiveIdx;
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  const warmedHandlersRef = useRef<Set<OpenHandler>>(new Set());

  const sliceGeometries = useMemo(() => buildSliceGeometries(slices), [slices]);
  const hubPaths = useMemo(() => buildPaintedHubPaths(HUB_RADIUS), []);
  const headerFrame = useMemo(() => buildPaintedCardFrame(4109), []);
  const cardFrameMap = useMemo(() => buildCardFrameMap(slices), [slices]);
  const hiddenOrbSet = useMemo(() => new Set(hiddenSolarOrbs), [hiddenSolarOrbs]);

  const warmHandlerOnce = useCallback((handler: OpenHandler) => {
    if (warmedHandlersRef.current.has(handler)) return;
    warmedHandlersRef.current.add(handler);
    warmLauncherAction({ kind: 'open', handler });
  }, []);

  const warmItem = useCallback(
    (item: MobileWheelItem) => warmHandlerOnce(item.handler),
    [warmHandlerOnce],
  );

  const launchItem = useCallback(
    (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => {
      playLaunchChord(soundEnabledRef.current);
      triggerLuminousFlash({
        originX: typeof origin?.clientX === 'number' ? origin.clientX : undefined,
        originY: typeof origin?.clientY === 'number' ? origin.clientY : undefined,
        source: 'launcher',
      });
      openDestination(item.handler);
    },
    [openDestination],
  );

  const wedgeTapHandlerRef = useRef<
    (index: number, origin?: { clientX?: number; clientY?: number }) => void
  >(() => {});

  const spring = useMobileWheelSpring({
    slicesRef,
    activeIdxRef,
    soundEnabledRef,
    onActiveSliceChange: setActiveIdx,
    onWedgeTap: useCallback(
      (index: number, origin?: { clientX?: number; clientY?: number }) => {
        wedgeTapHandlerRef.current(index, origin);
      },
      [],
    ),
  });

  const focusSlice = useCallback(
    (index: number, shouldExpand: boolean) => {
      const currentSlices = slicesRef.current;
      if (currentSlices.length === 0) return;

      const bounded = ((index % currentSlices.length) + currentSlices.length) % currentSlices.length;
      const desiredRot = -bounded * (360 / currentSlices.length);
      const s = spring.springRef.current;

      s.rotTarget = shortestAngleTarget(s.rot, desiredRot);
      s.expTarget = shouldExpand ? 1 : 0;

      if (shouldExpand) setHasOpenedOnce(true);
      setActiveIdx(bounded);
      setExpanded(shouldExpand);
      activeIdxRef.current = bounded;
      expandedRef.current = shouldExpand;
      spring.ensureSpringLoop();
    },
    [spring],
  );

  wedgeTapHandlerRef.current = (index, origin) => {
    const targetSlice = slicesRef.current[index];
    if (!targetSlice) return;
    if (index === activeIdxRef.current && targetSlice.items.length === 1) {
      launchItem(targetSlice.items[0], origin);
      return;
    }
    playWheelNote(index, soundEnabledRef.current);
    try {
      navigator.vibrate?.(7);
    } catch {
      /* ignore */
    }
    if (!expandedRef.current) playExpandSound(true, soundEnabledRef.current);
    focusSlice(index, true);
  };

  const collapseToWheel = useCallback(() => {
    if (!expandedRef.current) return;
    playExpandSound(false, soundEnabledRef.current);
    spring.springRef.current.expTarget = 0;
    expandedRef.current = false;
    setExpanded(false);
    spring.ensureSpringLoop();
  }, [spring]);

  const handleHubToggle = useCallback(() => {
    const nextExpanded = !expandedRef.current;
    playExpandSound(nextExpanded, soundEnabledRef.current);
    if (nextExpanded) {
      setHasOpenedOnce(true);
      try {
        navigator.vibrate?.(7);
      } catch {
        /* ignore */
      }
    }
    spring.springRef.current.expTarget = nextExpanded ? 1 : 0;
    expandedRef.current = nextExpanded;
    setExpanded(nextExpanded);
    spring.ensureSpringLoop();
  }, [spring]);

  useEffect(() => {
    document.documentElement.setAttribute('data-mobile-wheel-home', 'true');
    return () => {
      document.documentElement.removeAttribute('data-mobile-wheel-home');
    };
  }, []);

  useEffect(() => {
    if (activeSlice && activeSlice.items.length === 1) {
      warmHandlerOnce(activeSlice.items[0].handler);
    }
  }, [activeSlice, warmHandlerOnce]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      } else if (expandedRef.current) {
        collapseToWheel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapseToWheel, searchOpen]);

  const handleWedgeKeyDown = useCallback((index: number, e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      wedgeTapHandlerRef.current(index);
    }
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (next) playWheelNote(activeIdxRef.current, true);
      return next;
    });
  }, []);

  const toggleBackdrop = useCallback(() => {
    setBackdropMode((prev) => {
      const next: BackdropMode = prev === 'moire' ? 'obsidian' : 'moire';
      try {
        window.localStorage.setItem(BACKDROP_STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const handleAccountsClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      playLaunchChord(soundEnabledRef.current);
      triggerLuminousFlash({ originX: e.clientX, originY: e.clientY, source: 'launcher' });
      openAccounts();
    },
    [openAccounts],
  );

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery('');
  }, []);

  return (
    <div className="mwh-root" aria-label="NL Mobile Radial Home">
      <MoireBackdropCanvas mode={backdropMode} />

      <header className="mwh-topbar">
        <div className="mwh-brand-pill">
          <span className="mwh-brand-mark">NL</span>
          <span className="mwh-brand-sep" aria-hidden="true" />
          <span className="mwh-brand-sub">Worlds</span>
        </div>

        <div className="mwh-top-actions">
          <button
            type="button"
            className="mwh-top-btn"
            aria-label="Search destinations"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`mwh-top-btn${soundEnabled ? '' : ' is-muted'}`}
            aria-label={soundEnabled ? 'Mute wheel audio' : 'Unmute wheel audio'}
            aria-pressed={soundEnabled}
            onClick={toggleSound}
          >
            {soundEnabled ? (
              <Volume2 size={18} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <VolumeX size={18} strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="mwh-top-btn"
            aria-label="Open Accounts"
            onPointerDown={() => warmHandlerOnce('openAccounts')}
            onClick={handleAccountsClick}
          >
            <User size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </header>

      <MobileWheelBentoPanel
        subPanelRef={spring.subPanelRef}
        activeSlice={activeSlice}
        expanded={expanded}
        hasOpenedOnce={hasOpenedOnce}
        headerFrame={headerFrame}
        cardFrameMap={cardFrameMap}
        isAdminUser={isAdminUser}
        hiddenOrbSet={hiddenOrbSet}
        onCollapse={collapseToWheel}
        onWarmItem={warmItem}
        onLaunchItem={launchItem}
      />

      <div ref={spring.wheelStageRef} className="mwh-wheel-stage">
        <div
          ref={spring.wheelMoverRef}
          className="mwh-wheel-mover"
          onPointerDown={spring.handleWheelPointerDown}
        >
          <div className="mwh-wheel-shadow" aria-hidden="true" />
          <div ref={spring.wheelRotatorRef} className="mwh-wheel-rotator">
            <svg
              className="mwh-wheel-svg"
              viewBox={`${-WHEEL_VIEW_HALF} ${-WHEEL_VIEW_HALF} ${WHEEL_VIEW_SIZE} ${WHEEL_VIEW_SIZE}`}
              role="menu"
              aria-label="NL Worlds Radial Wheel"
            >
              {sliceGeometries.map(({ slice, index, wedge, crimson }) => {
                const isActive = index === safeActiveIdx;
                return (
                  <g
                    key={slice.id}
                    data-slice-idx={index}
                    role="menuitem"
                    tabIndex={0}
                    aria-label={`${slice.title} (${slice.items.length})`}
                    className={`mwh-wedge${isActive ? ' is-active' : ''}`}
                    onKeyDown={(e) => handleWedgeKeyDown(index, e)}
                  >
                    <path className="mwh-wedge-path" d={wedge.bodyD} />
                    {wedge.wisps.map((wispD, wi) => (
                      <path key={wi} className="mwh-wedge-dry" d={wispD} />
                    ))}
                    {wedge.specks.map((sp, si) => (
                      <circle key={si} className="mwh-wedge-speck" cx={sp.x} cy={sp.y} r={sp.r} />
                    ))}
                    <g className="mwh-brush-group" aria-hidden="true">
                      <path className="mwh-brush-main" d={crimson.mainD} />
                      {crimson.tails.map((tailD, ti) => (
                        <path key={ti} className="mwh-brush-tail" d={tailD} />
                      ))}
                    </g>
                  </g>
                );
              })}
            </svg>

            <div className="mwh-wedge-icons" aria-hidden="true">
              {sliceGeometries.map(({ slice, index, iconLeftPct, iconTopPct }) => {
                const isActive = index === safeActiveIdx;
                return (
                  <div
                    key={slice.id}
                    className={`mwh-wedge-icon-slot${isActive ? ' is-active' : ''}`}
                    style={{ left: `${iconLeftPct}%`, top: `${iconTopPct}%` }}
                  >
                    <span
                      ref={(el) => {
                        spring.counterRotRefs.current[index] = el;
                      }}
                      className="mwh-counter-rot"
                    >
                      <MobileWheelIcon name={slice.icon} size={22} active={isActive} />
                      <span className="mwh-wedge-count">{slice.items.length}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {activeSlice && (
            <button
              ref={spring.wheelHubRef}
              type="button"
              className="mwh-hub"
              onClick={handleHubToggle}
              aria-label={
                expanded ? 'Collapse back to full wheel' : `Explore ${activeSlice.title}`
              }
            >
              <svg className="mwh-hub-bg" viewBox="-62 -62 124 124" aria-hidden="true">
                <path className="mwh-hub-ring" d={hubPaths.ringD} />
                <path className="mwh-hub-dry" d={hubPaths.dryArc1} />
                <path className="mwh-hub-dry" d={hubPaths.dryArc2} />
              </svg>

              <div className="mwh-hub-content">
                <span className="mwh-hub-code">{activeSlice.code}</span>
                <MobileWheelIcon name={activeSlice.icon} size={22} active />
                <span className="mwh-hub-title">{activeSlice.title}</span>
                <span className="mwh-hub-count">
                  {activeSlice.items.length} {activeSlice.items.length === 1 ? 'world' : 'worlds'}
                </span>
                <span className="mwh-hub-cta">{expanded ? 'BACK' : 'EXPLORE'}</span>
              </div>
            </button>
          )}
        </div>
      </div>

      <div ref={spring.bottomHintRef} className="mwh-bottom-hint">
        <span className="mwh-hint-text">Tap or drag wheel to explore</span>
        <button type="button" className="mwh-backdrop-toggle" onClick={toggleBackdrop}>
          Backdrop: {backdropMode === 'moire' ? 'Moire' : 'Obsidian'}
        </button>
      </div>

      {searchOpen && (
        <MobileWheelSearchSheet
          slices={slices}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          onClose={handleCloseSearch}
          isAdminUser={isAdminUser}
          hiddenOrbSet={hiddenOrbSet}
          onWarmItem={warmItem}
          onLaunchItem={launchItem}
        />
      )}
    </div>
  );
}
