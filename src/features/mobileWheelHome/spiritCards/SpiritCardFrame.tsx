import {
  forwardRef,
  memo,
  type ComponentType,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { resolveItemSkin } from '../worldSkinPreviews';
import {
  resolveSpiritPalette,
  type MobileWheelItem,
  type SpiritCardArtworkProps,
  type SpiritConstellationSlot,
  type SpiritLaunchOrigin,
} from './spiritCardTypes';

export interface SpiritCardFrameProps {
  item: MobileWheelItem;
  sliceId: string;
  index: number;
  ArtworkComponent?: ComponentType<SpiritCardArtworkProps>;
  isArtworkLoading?: boolean;
  isDesktop: boolean;
  isHidden?: boolean;
  hovered: boolean;
  dimmed: boolean;
  isSnapActive?: boolean;
  slot?: SpiritConstellationSlot;
  onWarm: (item: MobileWheelItem) => void;
  onLaunch: (item: MobileWheelItem, origin?: SpiritLaunchOrigin) => void;
  onHoverChange?: (itemId: string | null) => void;
  onFocusChange?: (itemId: string | null) => void;
}

type SpiritCardCSSVars = CSSProperties & {
  '--spirit-accent'?: string;
  '--spirit-secondary'?: string;
  '--spirit-aura-bg'?: string;
  '--spirit-ink'?: string;
  '--spirit-mask'?: string;
  '--arc-x'?: string;
  '--arc-y'?: string;
  '--arc-rot'?: string;
  '--stagger-ms'?: string;
  '--float-delay-ms'?: string;
  '--float-duration-ms'?: string;
  '--idx'?: string;
  '--spirit-card-w'?: string;
  '--spirit-card-h'?: string;
};

const SpiritFallbackGlyph = memo(function SpiritFallbackGlyph({
  accent,
}: {
  accent: string;
}) {
  return (
    <svg
      className="mwh-spirit-svg mwh-spirit-svg-fallback"
      viewBox="0 0 180 96"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="138"
        cy="48"
        r="24"
        stroke={accent}
        strokeOpacity="0.42"
        strokeWidth="1.25"
      />
      <circle
        cx="138"
        cy="48"
        r="12"
        stroke={accent}
        strokeOpacity="0.65"
        strokeWidth="1.25"
        strokeDasharray="4 4"
      />
      <circle cx="138" cy="48" r="3" fill={accent} fillOpacity="0.85" />
    </svg>
  );
});

const SpiritLaunchArrow = memo(function SpiritLaunchArrow() {
  return (
    <svg
      className="mwh-spirit-launch-cue"
      width="12"
      height="12"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 10.5L10.5 3.5M10.5 3.5H5.25M10.5 3.5V8.75"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const SpiritCardFrame = memo(
  forwardRef<HTMLButtonElement, SpiritCardFrameProps>(function SpiritCardFrame(
    {
      item,
      sliceId,
      index,
      ArtworkComponent,
      isArtworkLoading = false,
      isDesktop,
      isHidden = false,
      hovered,
      dimmed,
      isSnapActive = false,
      slot,
      onWarm,
      onLaunch,
      onHoverChange,
      onFocusChange,
    },
    ref,
  ) {
    const palette = resolveSpiritPalette(item.id, sliceId);
    const skinPreview = resolveItemSkin(item.id);
    const isArtworkActive = hovered || (!isDesktop && isSnapActive);

    const auraBg = `radial-gradient(ellipse 78% 76% at 72% 48%, ${palette.auraRgba} 0%, transparent 74%), radial-gradient(ellipse 68% 64% at 24% 58%, color-mix(in srgb, ${palette.secondary} 18%, transparent) 0%, transparent 72%)`;

    const cardStyle: SpiritCardCSSVars = {
      '--spirit-accent': palette.accent,
      '--spirit-secondary': palette.secondary,
      '--spirit-aura-bg': auraBg,
      '--spirit-ink': palette.ink,
      '--idx': String(index),
      ...(palette.mask ? { '--spirit-mask': palette.mask } : undefined),
      ...(slot
        ? {
            '--arc-x': `${slot.x}px`,
            '--arc-y': `${slot.y}px`,
            '--arc-rot': `${slot.rotate}deg`,
            '--stagger-ms': `${slot.staggerMs}ms`,
            '--float-delay-ms': `${slot.floatDelayMs}ms`,
            '--float-duration-ms': `${slot.floatDurationMs}ms`,
            '--spirit-card-w': `${slot.cardWidth}px`,
            '--spirit-card-h': `${slot.cardHeight}px`,
          }
        : undefined),
    };

    const className = [
      'mwh-spirit-card',
      isDesktop ? 'is-desktop' : 'is-mobile',
      hovered ? 'is-hovered' : '',
      dimmed ? 'is-dimmed' : '',
      isSnapActive ? 'is-snap-active' : '',
      isArtworkLoading ? 'is-artwork-loading' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
      onLaunch(item, { clientX: e.clientX, clientY: e.clientY });
    };

    return (
      <button
        ref={ref}
        type="button"
        className={className}
        style={cardStyle}
        data-spirit-id={item.id}
        data-spirit-index={index}
        data-skin-preview={skinPreview}
        onPointerEnter={() => {
          onWarm(item);
          onHoverChange?.(item.id);
        }}
        onPointerLeave={() => {
          onHoverChange?.(null);
        }}
        onPointerDown={() => {
          onWarm(item);
        }}
        onFocus={() => {
          onWarm(item);
          onFocusChange?.(item.id);
        }}
        onBlur={() => {
          onFocusChange?.(null);
        }}
        onClick={handleClick}
      >
        <span className="mwh-spirit-float-shell">
          {/* L0: Feathered radial atmospheric aura (zero hard rectangular border) */}
          <span className="mwh-spirit-aura" aria-hidden="true" />

          {/* L0.5: Subtle diagonal satin sheen revealed on hover/snap (GPU-only) */}
          <span className="mwh-spirit-sheen" aria-hidden="true" />

          {/* L1: Bespoke lazy-loaded inline SVG soul motif */}
          <span className="mwh-spirit-artwork" aria-hidden="true">
            {ArtworkComponent ? (
              <ArtworkComponent
                item={item}
                hovered={isArtworkActive}
                accent={palette.accent}
              />
            ) : isArtworkLoading ? (
              <span className="mwh-spirit-artwork-shimmer" />
            ) : (
              <SpiritFallbackGlyph accent={palette.accent} />
            )}
          </span>

          {/* L2: Feathered legibility halo scrim + crisp floating typography */}
          <span className="mwh-spirit-content">
            <span className="mwh-spirit-meta-row">
              <span className="mwh-spirit-route" aria-hidden="true">
                {item.route}
              </span>
              {isDesktop && index < 9 && (
                <kbd className="mwh-spirit-hotkey" aria-hidden="true">
                  {index + 1}
                </kbd>
              )}
            </span>

            <span className="mwh-spirit-label-row">
              <span className="mwh-spirit-label">
                {item.label}
                {isHidden && <span className="mwh-admin-hidden-tag"> (Hidden)</span>}
              </span>
              <SpiritLaunchArrow />
            </span>

            <span className="mwh-spirit-sub">{item.sub}</span>
            <span className="mwh-spirit-accent-trace" aria-hidden="true" />
          </span>

          {/* L3: GPU-only organic focus & hover luminous halo */}
          <span className="mwh-spirit-focus-halo" aria-hidden="true" />
        </span>
      </button>
    );
  }),
);
