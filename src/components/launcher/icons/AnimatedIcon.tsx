import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  AudioLines,
  BookOpen,
  Box,
  Captions,
  CassetteTape,
  Clapperboard,
  Compass,
  Contrast,
  Disc3,
  Feather,
  FileText,
  FileType,
  Film,
  Flame,
  Gamepad2,
  Globe,
  Headphones,
  Home,
  Image,
  Joystick,
  Layers,
  MessageSquareText,
  Monitor,
  Music,
  Newspaper,
  Palette,
  PenTool,
  PhoneCall,
  Popcorn,
  Presentation,
  Radio,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Swords,
  Table2,
  Tv,
  Tv2,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { ensureAnimatedIconStyles, getAnimatedIconDef } from './iconRegistry';
import { GodsEyeIcon } from '../../../features/earth/components/GodsEyeIcon';

export type AnimatedIconVariant = 'wedge' | 'orb' | 'hud' | 'dock';

export interface AnimatedIconProps {
  name: string;
  size?: number;
  variant?: AnimatedIconVariant;
  hovered?: boolean;
  className?: string;
}

const LUCIDE_FALLBACK_MAP: Record<string, LucideIcon> = {
  users: Users,
  home: Home,
  feather: Feather,
  popcorn: Popcorn,
  flame: Flame,
  smile: Smile,
  'disc-3': Disc3,
  tv: Tv,
  'tv-2': Tv2,
  contrast: Contrast,
  radio: Radio,
  music: Music,
  headphones: Headphones,
  'book-open': BookOpen,
  newspaper: Newspaper,
  palette: Palette,
  joystick: Joystick,
  'gamepad-2': Gamepad2,
  globe: Globe,
  captions: Captions,
  'audio-lines': AudioLines,
  image: Image,
  layers: Layers,
  'message-square-text': MessageSquareText,
  'phone-call': PhoneCall,
  'arrow-left-right': ArrowLeftRight,
  scissors: Scissors,
  'sliders-horizontal': SlidersHorizontal,
  film: Film,
  'pen-tool': PenTool,
  compass: Compass,
  'file-text': FileText,
  presentation: Presentation,
  'table-2': Table2,
  'file-type': FileType,
  ruler: Ruler,
  box: Box,
  monitor: Monitor,
  'cassette-tape': CassetteTape,
  clapperboard: Clapperboard,
  sparkles: Sparkles,
  swords: Swords,
  wrench: Wrench,
};

function ensureSvgNamespace(svgMarkup: string): string {
  if (svgMarkup.includes('xmlns="http://www.w3.org/2000/svg"')) {
    return svgMarkup;
  }
  return svgMarkup.replace(/<svg(\s|>)/i, '<svg xmlns="http://www.w3.org/2000/svg"$1');
}

function mountTrustedSvg(host: HTMLSpanElement, svgMarkup: string): SVGElement | null {
  if (typeof DOMParser === 'undefined') return null;
  const normalized = ensureSvgNamespace(svgMarkup);
  const doc = new DOMParser().parseFromString(normalized, 'image/svg+xml');
  const svgEl = doc.documentElement;
  if (svgEl && svgEl.localName === 'svg' && svgEl.namespaceURI === 'http://www.w3.org/2000/svg') {
    const imported = document.importNode(svgEl, true) as unknown as SVGElement;
    host.appendChild(imported);
    return imported;
  }
  return null;
}

export const AnimatedIcon = memo(function AnimatedIcon({
  name,
  size = 20,
  variant = 'orb',
  hovered = false,
  className = '',
}: AnimatedIconProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const animatedDef = getAnimatedIconDef(name);

  useEffect(() => {
    ensureAnimatedIconStyles();
  }, []);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || !animatedDef) return;
    const mounted = mountTrustedSvg(host, animatedDef.svg);
    return () => {
      if (mounted && mounted.parentNode === host) {
        host.removeChild(mounted);
      }
    };
  }, [animatedDef]);

  const cls = `nl-icon${hovered ? ' is-hovered' : ''}${className ? ` ${className}` : ''}`;

  if (name === 'gods-eye') {
    return (
      <span
        key="gods-eye"
        className={cls}
        data-variant={variant}
        data-icon-name={name}
        aria-hidden="true"
        style={{ width: size, height: size }}
      >
        <GodsEyeIcon className="h-full w-full" alt="" />
      </span>
    );
  }

  if (animatedDef) {
    return (
      <span
        key="animated"
        ref={hostRef}
        className={cls}
        data-variant={variant}
        data-icon-name={name}
        aria-hidden="true"
        style={{ width: size, height: size }}
      />
    );
  }

  const FallbackIcon =
    name === 'home'
      ? Home
      : name === 'users'
        ? Users
        : LUCIDE_FALLBACK_MAP[name] ?? Sparkles;
  const fallbackStrokeWidth =
    name === 'home' || name === 'users'
      ? 2.2
      : LUCIDE_FALLBACK_MAP[name]
        ? variant === 'orb'
          ? 2.15
          : 2
        : 2;

  return (
    <span
      key="fallback"
      className={cls}
      data-variant={variant}
      data-icon-name={name}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      <FallbackIcon
        size={size}
        strokeWidth={fallbackStrokeWidth}
        className="text-current"
        aria-hidden="true"
      />
    </span>
  );
});
