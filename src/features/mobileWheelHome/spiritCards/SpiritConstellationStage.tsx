import {
  memo,
  useCallback,
  useMemo,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import { SpiritCardFrame } from './SpiritCardFrame';
import { useSpiritConstellationMotion } from './hooks/useSpiritConstellationMotion';
import { useSpiritSliceLoader } from './hooks/useSpiritSliceLoader';
import {
  isSpiritSliceId,
  SPIRIT_SLICE_PALETTES,
  type MobileWheelItem,
  type MobileWheelSlice,
  type SpiritConstellationSlot,
  type SpiritLaunchOrigin,
} from './spiritCardTypes';
import './spiritCards.css';

export interface SpiritConstellationStageProps {
  activeSlice: MobileWheelSlice;
  isDesktop: boolean;
  isLocked?: boolean;
  drawerExpanded?: boolean;
  onToggleExpanded?: () => void;
  onSetExpanded?: (expanded: boolean) => void;
  isAdminUser?: boolean;
  hiddenOrbSet?: ReadonlySet<string>;
  dockFirstCardRef?: Ref<HTMLButtonElement>;
  onWarmItem: (item: MobileWheelItem) => void;
  onLaunchItem: (item: MobileWheelItem, origin?: SpiritLaunchOrigin) => void;
}

type StageCSSVars = CSSProperties & {
  '--slice-accent'?: string;
  '--slice-secondary'?: string;
  '--stage-w'?: string;
  '--stage-h'?: string;
};

function ChevronGlyph({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className="mwh-spirit-chevron"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d={expanded ? 'M4 6.25L8 10.25L12 6.25' : 'M4 9.75L8 5.75L12 9.75'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Lightweight vector constellation hairlines tracing the inner and outer orbital arcs
 * behind the desktop spirit cards (zero blur filters, zero JS animation loops).
 */
const OrbitalFilaments = memo(function OrbitalFilaments({
  slots,
  stageWidth,
  stageHeight,
  activeIndex,
  accent,
  secondary,
}: {
  slots: readonly SpiritConstellationSlot[];
  stageWidth: number;
  stageHeight: number;
  activeIndex: number;
  accent: string;
  secondary: string;
}) {
  const { innerPath, outerPath, anchors } = useMemo(() => {
    const innerPts: Array<{ x: number; y: number }> = [];
    const outerPts: Array<{ x: number; y: number }> = [];
    const nodeAnchors: Array<{ x: number; y: number; index: number }> = [];

    slots.forEach((slot, idx) => {
      const anchorX = slot.x + 8;
      const anchorY = slot.y + slot.cardHeight * 0.5;
      nodeAnchors.push({ x: anchorX, y: anchorY, index: idx });
      if (slot.column === 0) {
        innerPts.push({ x: anchorX, y: anchorY });
      } else {
        outerPts.push({ x: anchorX, y: anchorY });
      }
    });

    const buildSmoothCurve = (pts: ReadonlyArray<{ x: number; y: number }>): string => {
      if (pts.length < 2) return '';
      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i += 1) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const midY = ((prev.y + curr.y) * 0.5).toFixed(1);
        d += ` C ${(prev.x - 10).toFixed(1)} ${midY}, ${(curr.x - 10).toFixed(1)} ${midY}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
      return d;
    };

    return {
      innerPath: buildSmoothCurve(innerPts),
      outerPath: buildSmoothCurve(outerPts),
      anchors: nodeAnchors,
    };
  }, [slots]);

  if (stageWidth <= 0 || stageHeight <= 0 || slots.length === 0) return null;

  return (
    <svg
      className="mwh-spirit-filaments"
      viewBox={`0 0 ${stageWidth} ${stageHeight}`}
      width={stageWidth}
      height={stageHeight}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mwh-filament-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0" />
          <stop offset="22%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="50%" stopColor={secondary} stopOpacity="0.46" />
          <stop offset="78%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>

      {innerPath && (
        <path
          d={innerPath}
          stroke="url(#mwh-filament-grad)"
          strokeWidth="1"
          strokeDasharray="3 5"
        />
      )}
      {outerPath && (
        <path
          d={outerPath}
          stroke="url(#mwh-filament-grad)"
          strokeWidth="0.9"
          strokeOpacity="0.65"
          strokeDasharray="2 6"
        />
      )}

      {anchors.map((pt) => {
        const isLit = pt.index === activeIndex;
        return (
          <g
            key={pt.index}
            className={`mwh-spirit-filament-node${isLit ? ' is-lit' : ''}`}
          >
            <circle
              cx={pt.x}
              cy={pt.y}
              r={isLit ? 5.5 : 2.2}
              fill={isLit ? accent : 'none'}
              fillOpacity={isLit ? 0.25 : 0}
              stroke={accent}
              strokeOpacity={isLit ? 0.92 : 0.36}
              strokeWidth={isLit ? 1.1 : 0.9}
            />
            {isLit && (
              <circle cx={pt.x} cy={pt.y} r="1.9" fill="#ffffff" />
            )}
          </g>
        );
      })}
    </svg>
  );
});

export function SpiritConstellationStage({
  activeSlice,
  isDesktop,
  isLocked = false,
  drawerExpanded = false,
  onToggleExpanded,
  onSetExpanded,
  isAdminUser = false,
  hiddenOrbSet,
  dockFirstCardRef,
  onWarmItem,
  onLaunchItem,
}: SpiritConstellationStageProps) {
  const { registry, isLoading } = useSpiritSliceLoader(activeSlice.id);

  const motion = useSpiritConstellationMotion({
    sliceId: activeSlice.id,
    itemCount: activeSlice.items.length,
    isDesktop,
    drawerExpanded,
  });

  const swipeStartYRef = useRef<number | null>(null);

  const handleBarPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    swipeStartYRef.current = e.clientY;
  }, []);

  const handleBarPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (swipeStartYRef.current === null) return;
      const dy = e.clientY - swipeStartYRef.current;
      swipeStartYRef.current = null;
      if (dy < -28) {
        if (onSetExpanded) {
          onSetExpanded(true);
        } else if (!drawerExpanded) {
          onToggleExpanded?.();
        }
      } else if (dy > 28) {
        if (onSetExpanded) {
          onSetExpanded(false);
        } else if (drawerExpanded) {
          onToggleExpanded?.();
        }
      }
    },
    [drawerExpanded, onSetExpanded, onToggleExpanded],
  );

  const slicePalette = isSpiritSliceId(activeSlice.id)
    ? SPIRIT_SLICE_PALETTES[activeSlice.id]
    : SPIRIT_SLICE_PALETTES.watch;

  const activeHighlightIndex = useMemo(() => {
    if (!motion.activeHighlightId) return -1;
    return activeSlice.items.findIndex((it) => it.id === motion.activeHighlightId);
  }, [activeSlice.items, motion.activeHighlightId]);

  const stageStyle: StageCSSVars = {
    '--slice-accent': slicePalette.accent,
    '--slice-secondary': slicePalette.secondary,
    ...(isDesktop
      ? {
          '--stage-w': `${motion.stageWidth}px`,
          '--stage-h': `${motion.stageHeight}px`,
        }
      : undefined),
  };

  if (isDesktop) {
    const maxHotkey = Math.min(activeSlice.items.length, 9);

    return (
      <aside
        className="mwh-spirit-constellation nl-spirit-stage"
        style={stageStyle}
        aria-label={`${activeSlice.title} destinations`}
        data-active-slice={activeSlice.id}
        data-nl-skin="world-wheel-spirit-cards"
        data-slice-count={activeSlice.items.length}
      >
        <div className="mwh-spirit-header">
          <div className="mwh-spirit-header-titles">
            <span className="mwh-spirit-header-code">
              {activeSlice.code}
              {isLocked ? ' · Locked' : ''}
            </span>
            <h2 className="mwh-spirit-header-title">{activeSlice.title}</h2>
            <p className="mwh-spirit-header-tagline">{activeSlice.tagline}</p>
          </div>

          <div className="mwh-spirit-header-meta">
            <span className="mwh-spirit-header-count">
              {activeSlice.items.length}{' '}
              {activeSlice.items.length === 1 ? 'destination' : 'destinations'}
            </span>
            {maxHotkey > 0 && (
              <span className="mwh-spirit-header-hint">
                Keys 1–{maxHotkey}
              </span>
            )}
          </div>
        </div>

        <span className="mwh-spirit-header-hairline" aria-hidden="true" />

        <div
          className="mwh-spirit-constellation-field"
          data-has-hover={motion.activeHighlightId !== null ? 'true' : 'false'}
        >
          <OrbitalFilaments
            slots={motion.slots}
            stageWidth={motion.stageWidth}
            stageHeight={motion.stageHeight}
            activeIndex={activeHighlightIndex}
            accent={slicePalette.accent}
            secondary={slicePalette.secondary}
          />

          {activeSlice.items.map((item, idx) => {
            const isHidden = Boolean(isAdminUser && hiddenOrbSet?.has(item.id));
            const ArtworkComponent = registry?.[item.id];
            const slot = motion.slots[idx];

            return (
              <SpiritCardFrame
                key={`${activeSlice.id}:${item.id}`}
                ref={idx === 0 ? dockFirstCardRef : undefined}
                item={item}
                sliceId={activeSlice.id}
                index={idx}
                ArtworkComponent={ArtworkComponent}
                isArtworkLoading={isLoading && !ArtworkComponent}
                isDesktop
                isHidden={isHidden}
                hovered={motion.activeHighlightId === item.id}
                dimmed={motion.isCardDimmed(item.id)}
                slot={slot}
                onWarm={onWarmItem}
                onLaunch={onLaunchItem}
                onHoverChange={motion.setHoveredId}
                onFocusChange={motion.setFocusedId}
              />
            );
          })}
        </div>
      </aside>
    );
  }

  return (
    <section
      className={`mwh-spirit-arc nl-spirit-stage${drawerExpanded ? ' is-expanded' : ''}`}
      style={stageStyle}
      aria-label={`${activeSlice.title} destinations`}
      data-active-slice={activeSlice.id}
      data-nl-skin="world-wheel-spirit-cards"
      data-slice-count={activeSlice.items.length}
    >
      <div
        className="mwh-spirit-arc-bar"
        onPointerDown={handleBarPointerDown}
        onPointerUp={handleBarPointerUp}
      >
        <div className="mwh-spirit-arc-titles">
          <span className="mwh-spirit-arc-code">{activeSlice.code}</span>
          <h2 className="mwh-spirit-arc-title">{activeSlice.title}</h2>
          <span className="mwh-spirit-arc-count">{activeSlice.items.length}</span>
        </div>

        {(onToggleExpanded || onSetExpanded) && (
          <button
            type="button"
            className="mwh-spirit-arc-toggle"
            aria-expanded={drawerExpanded}
            aria-label={drawerExpanded ? 'Collapse destinations' : 'Expand destinations'}
            onClick={() => {
              if (onToggleExpanded) {
                onToggleExpanded();
              } else {
                onSetExpanded?.(!drawerExpanded);
              }
            }}
          >
            <span>{drawerExpanded ? 'Compact' : 'Expand'}</span>
            <ChevronGlyph expanded={drawerExpanded} />
          </button>
        )}
      </div>

      {drawerExpanded ? (
        <div className="mwh-spirit-arc-grid">
          {activeSlice.items.map((item, idx) => {
            const isHidden = Boolean(isAdminUser && hiddenOrbSet?.has(item.id));
            const ArtworkComponent = registry?.[item.id];

            return (
              <SpiritCardFrame
                key={`${activeSlice.id}:grid:${item.id}`}
                ref={idx === 0 ? dockFirstCardRef : undefined}
                item={item}
                sliceId={activeSlice.id}
                index={idx}
                ArtworkComponent={ArtworkComponent}
                isArtworkLoading={isLoading && !ArtworkComponent}
                isDesktop={false}
                isHidden={isHidden}
                hovered={false}
                dimmed={false}
                isSnapActive={false}
                onWarm={onWarmItem}
                onLaunch={onLaunchItem}
              />
            );
          })}
        </div>
      ) : (
        <>
          <div
            ref={motion.mobileTrackRef}
            className="mwh-spirit-arc-track nl-spirit-arc-track"
            data-active-snap={motion.activeSnapIndex}
          >
            {activeSlice.items.map((item, idx) => {
              const isHidden = Boolean(isAdminUser && hiddenOrbSet?.has(item.id));
              const ArtworkComponent = registry?.[item.id];

              return (
                <SpiritCardFrame
                  key={`${activeSlice.id}:arc:${item.id}`}
                  ref={idx === 0 ? dockFirstCardRef : undefined}
                  item={item}
                  sliceId={activeSlice.id}
                  index={idx}
                  ArtworkComponent={ArtworkComponent}
                  isArtworkLoading={isLoading && !ArtworkComponent}
                  isDesktop={false}
                  isHidden={isHidden}
                  hovered={false}
                  dimmed={false}
                  isSnapActive={idx === motion.activeSnapIndex}
                  onWarm={onWarmItem}
                  onLaunch={onLaunchItem}
                />
              );
            })}
          </div>

          {activeSlice.items.length > 1 && (
            <div className="mwh-spirit-arc-dots" aria-hidden="true">
              {activeSlice.items.map((item, idx) => (
                <span
                  key={item.id}
                  className={`mwh-spirit-arc-dot${idx === motion.activeSnapIndex ? ' is-active' : ''}`}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
