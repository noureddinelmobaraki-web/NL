import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ImgHTMLAttributes,
  type ReactNode,
} from 'react';
import { thumbHashToDataURL } from '../../../utils/thumbhash';

export type FrameId =
  | 'none' | 'wood' | 'copper' | 'bronze' | 'silver'
  | 'gold' | 'rainbow' | 'neon' | 'emerald' | 'orange';

export const FRAME_IDS: FrameId[] = [
  'none', 'wood', 'copper', 'bronze', 'silver',
  'gold', 'rainbow', 'neon', 'emerald', 'orange',
];

export const FRAME_LABELS: Record<FrameId, string> = {
  none: 'No Frame', wood: 'Wood', copper: 'Copper', bronze: 'Bronze',
  silver: 'Silver', gold: 'Gold', rainbow: 'Rainbow', neon: 'Neon',
  emerald: 'Emerald', orange: 'Orange',
};

export const FRAME_GLOWS: Record<FrameId, [string, string]> = {
  none: ['#85ced1', '#bb2649'],
  wood: ['#8b5e34', '#caa06a'],
  copper: ['#b87333', '#ffd9a0'],
  bronze: ['#cd7f32', '#ffe0a3'],
  silver: ['#cbd5e1', '#94a3b8'],
  gold: ['#ffd34d', '#ff7a1a'],
  rainbow: ['#37b6ff', '#a06bff'],
  neon: ['#3cdc82', '#37ffd1'],
  emerald: ['#1f9d57', '#7dffb0'],
  orange: ['#ff7a1a', '#ffb070'],
};

interface Props {
  frame?: string | null;
  size?: number;
  /** Opt-in radial mist halo (enable in ProfilePage & PublicProfilePanel; keep false in compact grids like AccountsPage). */
  withMist?: boolean;
  /** Optional Base64 ThumbHash rendered instantaneously at 0ms behind the avatar image. */
  thumbhash?: string | null;
  children: ReactNode;
}

export const SmoothAvatarImg = memo(function SmoothAvatarImg({
  src,
  hasThumbhash = false,
  style,
  onLoad,
  onError,
  ...rest
}: ImgHTMLAttributes<HTMLImageElement> & { hasThumbhash?: boolean }) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const isInstant = !hasThumbhash || !src || src.startsWith('blob:') || src.startsWith('data:');
  const [loaded, setLoaded] = useState<boolean>(() => isInstant);

  useEffect(() => {
    if (isInstant) {
      setLoaded(true);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src, isInstant]);

  return (
    <img
      ref={imgRef}
      src={src}
      {...rest}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      onError={(e) => {
        setLoaded(true);
        onError?.(e);
      }}
      style={
        hasThumbhash
          ? {
              ...style,
              opacity: loaded ? 1 : 0,
              transition: 'opacity 150ms ease-out',
            }
          : style
      }
    />
  );
});

export const AvatarFrame = memo(function AvatarFrame({
  frame,
  size = 112,
  withMist = false,
  thumbhash,
  children,
}: Props) {
  const id: FrameId = (FRAME_IDS as string[]).includes(frame ?? '') ? (frame as FrameId) : 'none';
  const [g1, g2] = FRAME_GLOWS[id];
  const mistVars = { width: size, height: size, '--av-g1': g1, '--av-g2': g2 } as CSSProperties;

  const thumbhashDataUrl = useMemo(
    () => (thumbhash ? thumbHashToDataURL(thumbhash) : null),
    [thumbhash],
  );

  const innerStyle: CSSProperties | undefined = thumbhashDataUrl
    ? {
        backgroundImage: `url("${thumbhashDataUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : undefined;

  return (
    <div className="nl-avatar-hero" style={mistVars}>
      {withMist && <span className="nl-avatar-mist" aria-hidden="true" />}
      <div className={`avatar-frame frame-${id}`} style={{ width: size, height: size }}>
        <span className="avatar-frame-spin" aria-hidden="true" />
        <div className="avatar-frame-inner" style={innerStyle}>
          {children}
        </div>
      </div>
    </div>
  );
});
