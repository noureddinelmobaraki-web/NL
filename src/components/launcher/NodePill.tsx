import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { m, type MotionStyle, type Transition } from 'framer-motion';
import {
  Sun,
  Moon,
  MoonStar,
  Home,
  Joystick,
  Feather,
  Clapperboard,
  BookOpen,
  Book,
  Headphones,
  Disc,
  Globe,
  Sparkles,
  Tv,
  Palette,
  Image as ImageIcon,
  ImagePlus,
  Brush,
  ChevronRight,
  Wrench,
  Captions,
  AudioWaveform,
  Scissors,
  Gamepad2,
  Disc3,
  Film,
  MessageSquare,
  LayoutTemplate,
  ArrowLeftRight,
  Phone,
  type LucideIcon,
} from 'lucide-react';
import type { PlacedNode } from './graph.geometry';
import { spring } from '../../motion/tokens';
import { getGlassTierRevealSpec } from './launcherRevealSequence';
import type { MotionProfileName } from '../../quality/motion/motionProfile.types';
import type { GlassTier } from './glass/useGlassTier';
import { isModifiedClick } from '../../utils/nlRouter';

const LUCIDE: Record<string, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  'moon-star': MoonStar,
  home: Home,
  joystick: Joystick,
  feather: Feather,
  clapperboard: Clapperboard,
  'book-open': BookOpen,
  book: Book,
  headphones: Headphones,
  disc: Disc,
  globe: Globe,
  sparkles: Sparkles,
  tv: Tv,
  palette: Palette,
  image: ImageIcon,
  'image-plus': ImagePlus,
  brush: Brush,
  wrench: Wrench,
  captions: Captions,
  'audio-waveform': AudioWaveform,
  scissors: Scissors,
  'gamepad-2': Gamepad2,
  'disc-3': Disc3,
  film: Film,
  'message-square': MessageSquare,
  'layout-template': LayoutTemplate,
  'arrow-left-right': ArrowLeftRight,
  phone: Phone,
};

/* ---- Module-level press & hover physics constants (React Compiler friendly) ---- */
const LIQUID_HOVER = {
  scale: 1.03,
  transition: { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.6 },
};
const LIQUID_TAP = {
  scaleX: 1.045,
  scaleY: 0.93,
  transition: { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.6 },
};
const FROST_TAP = {
  scale: 0.97,
  transition: { type: 'tween' as const, duration: 0.12 },
};
const LITE_TAP = {
  opacity: 0.8,
  transition: { type: 'tween' as const, duration: 0.08 },
};
const INSTANT_TRANSITION: Transition = { type: 'tween', duration: 0 };

const REVEAL_PLAY_DURATION_MS = 2800;

function NodeIcon({
  icon,
  iconMobile,
  label,
  eager,
}: {
  icon: string;
  iconMobile?: string;
  label: string;
  eager: boolean;
}) {
  if (icon.startsWith('lucide:')) {
    const Icon = LUCIDE[icon.slice(7)] ?? MoonStar;
    return <Icon className="nl-node-glyph" strokeWidth={1.9} aria-hidden="true" />;
  }

  const imgEl = (
    <img
      src={icon}
      alt=""
      className="nl-node-img"
      width={48}
      height={48}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      aria-label={label}
      onError={(event) => {
        event.currentTarget.style.visibility = 'hidden';
      }}
    />
  );

  if (iconMobile) {
    return (
      <picture className="nl-node-picture">
        <source media="(max-width: 767px)" srcSet={iconMobile} type="image/webp" />
        {imgEl}
      </picture>
    );
  }

  return imgEl;
}

interface NodeVideoBackdropProps {
  src: string;
  poster: string;
  shouldPlay: boolean;
  isLiteOrReduced: boolean;
}

const NodeVideoBackdrop = memo(function NodeVideoBackdrop({
  src,
  poster,
  shouldPlay,
  isLiteOrReduced,
}: NodeVideoBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const shouldPlayRef = useRef(shouldPlay);
  shouldPlayRef.current = shouldPlay;

  const handleFirstFrameFreeze = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!shouldPlayRef.current) {
      if (video.currentTime === 0) {
        try {
          video.currentTime = 0.01;
        } catch {
          // Ignore seek errors before metadata is fully ready
        }
      }
      video.pause();
    }
  }, []);

  useEffect(() => {
    if (isLiteOrReduced) return;
    const video = videoRef.current;
    if (!video) return;

    if (shouldPlay && !document.hidden) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [shouldPlay, isLiteOrReduced]);

  useEffect(() => {
    if (isLiteOrReduced) return;
    const onVisibilityChange = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden) {
        video.pause();
      } else if (shouldPlayRef.current) {
        void video.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isLiteOrReduced]);

  if (isLiteOrReduced) {
    return (
      <span className="nl-node-bg-media-wrap" aria-hidden="true">
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          className="nl-node-bg-fallback"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
        />
        <span className="nl-node-bg-scrim" />
      </span>
    );
  }

  return (
    <span className="nl-node-bg-media-wrap" aria-hidden="true">
      <video
        ref={videoRef}
        className="nl-node-bg-video"
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        disablePictureInPicture
        disableRemotePlayback
        onLoadedData={handleFirstFrameFreeze}
      />
      <span className="nl-node-bg-scrim" />
    </span>
  );
});

interface NodePillProps {
  placed: PlacedNode;
  href?: string | null;
  onClick: (event: React.MouseEvent<HTMLElement>, placed: PlacedNode) => void;
  onIntent: (placed: PlacedNode) => void;
  motionProfile: MotionProfileName;
  glassTier?: GlassTier;
  siblingIndex?: number;
}

export const NodePill = memo(function NodePill({
  placed,
  href = null,
  onClick,
  onIntent,
  motionProfile,
  glassTier,
  siblingIndex = 0,
}: NodePillProps) {
  const buttonRef = useRef<HTMLElement | null>(null);
  const resolvedTier: GlassTier =
    glassTier ??
    (motionProfile === 'reduced' ? 'lite' : motionProfile === 'balanced' ? 'frost' : 'liquid');

  const { node, level, pos, origin, dimmed, active, compact, hasChildren } = placed;
  const hasBgVideo = Boolean(node.bgVideo);
  const isLiteOrReduced = resolvedTier === 'lite' || motionProfile === 'reduced';
  const [isInteracting, setIsInteracting] = useState(false);
  const [isRevealPlaying, setIsRevealPlaying] = useState(
    () => hasBgVideo && level > 0 && !compact && !isLiteOrReduced,
  );

  useEffect(() => {
    if (!hasBgVideo || level === 0 || compact || isLiteOrReduced) {
      setIsRevealPlaying(false);
      return;
    }
    setIsRevealPlaying(true);
    const timer = window.setTimeout(() => {
      setIsRevealPlaying(false);
    }, REVEAL_PLAY_DURATION_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [hasBgVideo, level, compact, isLiteOrReduced]);

  const shouldPlay =
    hasBgVideo && !compact && !isLiteOrReduced && (isInteracting || active || isRevealPlaying);

  const fromX = origin.x - pos.x;
  const fromY = origin.y - pos.y;
  const targetOpacity = dimmed ? 0.5 : 1;
  const targetScale = dimmed ? 0.92 : 1;

  const reveal = getGlassTierRevealSpec(resolvedTier, level === 0 ? 0 : siblingIndex);

  const branchTransition: Transition =
    resolvedTier === 'lite'
      ? INSTANT_TRANSITION
      : reveal.type === 'spring'
        ? {
            type: 'spring',
            stiffness: reveal.stiffness,
            damping: reveal.damping,
            delay: reveal.delay,
            scaleX: {
              type: 'tween',
              duration: reveal.duration,
              ease: reveal.ease,
              times: [0, 0.6, 1],
              delay: reveal.delay,
            },
          }
        : {
            type: 'tween',
            duration: reveal.duration,
            ease: reveal.ease,
            delay: reveal.delay,
          };

  const exitTransition: Transition =
    resolvedTier === 'lite'
      ? INSTANT_TRANSITION
      : {
          type: 'tween',
          duration: reveal.exitDuration,
          ease: reveal.ease,
        };

  const anchorTransition: Transition =
    resolvedTier === 'lite'
      ? INSTANT_TRANSITION
      : level === 0
        ? spring.soft
        : branchTransition;

  const whileHoverProps =
    !dimmed && resolvedTier === 'liquid' ? LIQUID_HOVER : undefined;
  const whileTapProps =
    resolvedTier === 'liquid'
      ? LIQUID_TAP
      : resolvedTier === 'frost'
        ? FROST_TAP
        : LITE_TAP;

  const handleAnimationStart = useCallback(() => {
    if (resolvedTier === 'lite') return;
    if (buttonRef.current) {
      buttonRef.current.style.willChange = 'transform, opacity';
    }
  }, [resolvedTier]);

  const handleAnimationComplete = useCallback(() => {
    if (buttonRef.current) {
      buttonRef.current.style.willChange = 'auto';
    }
  }, []);

  const className = [
    'nl-node',
    `nl-node-l${level}`,
    active ? 'is-active' : '',
    dimmed ? 'is-dim' : '',
    compact ? 'is-compact' : '',
    hasBgVideo ? 'has-bg-video' : '',
    shouldPlay ? 'is-video-playing' : '',
    node.tint ? `nl-tint-${node.tint}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isChildDroplet = level > 0;
  const initialScale = isChildDroplet ? 0.6 : 0.92;
  const initialOpacity = 0;
  const initialScaleX = isChildDroplet && resolvedTier === 'liquid' ? 1.06 : 1;
  const animateScaleX = isChildDroplet && resolvedTier === 'liquid' ? [1.06, 1.06, 1] : 1;

  const content = (
    <>
      {node.bgVideo ? (
        <NodeVideoBackdrop
          src={node.bgVideo}
          poster={node.iconMobile ?? node.icon}
          shouldPlay={shouldPlay}
          isLiteOrReduced={isLiteOrReduced}
        />
      ) : null}
      <span className="nl-node-ico">
        <NodeIcon
          icon={node.icon}
          iconMobile={node.iconMobile}
          label={node.label}
          eager={level === 0}
        />
      </span>
      {compact ? null : (
        <span className="nl-node-text">
          <span className="nl-node-label">{node.label}</span>
          {level === 0 && node.tagline ? (
            <span className="nl-node-tag">{node.tagline}</span>
          ) : null}
        </span>
      )}
      {hasChildren && !compact ? (
        <ChevronRight
          className="nl-node-caret"
          size={level === 0 ? 16 : 14}
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  const sharedMotionProps = {
    'data-node-id': node.id,
    style: { '--nl-sib': siblingIndex } as unknown as MotionStyle,
    initial: {
      opacity: initialOpacity,
      scale: initialScale,
      scaleX: initialScaleX,
      x: fromX,
      y: fromY,
    },
    animate: {
      opacity: targetOpacity,
      scale: targetScale,
      scaleX: animateScaleX,
      x: 0,
      y: 0,
    },
    exit: {
      opacity: 0,
      scale: isChildDroplet ? 0.6 : 0.88,
      scaleX: 1,
      x: fromX,
      y: fromY,
      transition: exitTransition,
    },
    transition: branchTransition,
    whileHover: whileHoverProps,
    whileTap: whileTapProps,
    onAnimationStart: handleAnimationStart,
    onAnimationComplete: handleAnimationComplete,
    onMouseEnter: () => {
      onIntent(placed);
      if (hasBgVideo) setIsInteracting(true);
    },
    onMouseLeave: () => {
      if (hasBgVideo) setIsInteracting(false);
    },
    onFocus: () => {
      if (hasBgVideo) setIsInteracting(true);
    },
    onBlur: () => {
      if (hasBgVideo) setIsInteracting(false);
    },
    onPointerDown: () => {
      onIntent(placed);
      if (hasBgVideo) setIsInteracting(true);
    },
    onPointerUp: () => {
      if (hasBgVideo) setIsInteracting(false);
    },
    onPointerCancel: () => {
      if (hasBgVideo) setIsInteracting(false);
    },
  };

  return (
    <m.div
      className="nl-node-anchor"
      initial={false}
      animate={{ x: pos.x, y: pos.y }}
      transition={anchorTransition}
      transformTemplate={(_transform, generated) => `${generated} translate(-50%, -50%)`}
    >
      {href && !hasChildren ? (
        <m.a
          ref={(el) => {
            buttonRef.current = el;
          }}
          href={href}
          className={`${className} no-underline`}
          {...sharedMotionProps}
          onClick={(event) => {
            if (isModifiedClick(event)) return;
            event.preventDefault();
            onClick(event, placed);
          }}
        >
          {content}
        </m.a>
      ) : (
        <m.button
          ref={(el) => {
            buttonRef.current = el;
          }}
          type="button"
          className={className}
          {...sharedMotionProps}
          onClick={(event) => onClick(event, placed)}
          aria-expanded={hasChildren ? active : undefined}
        >
          {content}
        </m.button>
      )}
    </m.div>
  );
});
