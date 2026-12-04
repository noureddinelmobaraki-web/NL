import { memo, type CSSProperties, type ReactNode } from 'react';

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

const FRAME_GLOWS: Record<FrameId, [string, string]> = {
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
  children: ReactNode;
}

export const AvatarFrame = memo(function AvatarFrame({
  frame,
  size = 112,
  withMist = false,
  children,
}: Props) {
  const id: FrameId = (FRAME_IDS as string[]).includes(frame ?? '') ? (frame as FrameId) : 'none';
  const [g1, g2] = FRAME_GLOWS[id];
  const mistVars = { width: size, height: size, '--av-g1': g1, '--av-g2': g2 } as CSSProperties;

  return (
    <div className="nl-avatar-hero" style={mistVars}>
      {withMist && <span className="nl-avatar-mist" aria-hidden="true" />}
      <div className={`avatar-frame frame-${id}`} style={{ width: size, height: size }}>
        <span className="avatar-frame-spin" aria-hidden="true" />
        <div className="avatar-frame-inner">{children}</div>
      </div>
    </div>
  );
});
