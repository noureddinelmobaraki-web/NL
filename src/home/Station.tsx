import { memo, type ReactNode } from 'react';
import { StationWindow, type StationWeight } from './StationWindow';
import { useHomeMapState } from './useHomeMapState';
import type { HomeMotionMode } from './motion/homeMotion.types';

interface StationProps {
  id: string;
  index?: number;
  title: string;
  weight: StationWeight;
  lite: boolean;
  bare?: boolean;
  children: ReactNode;
  motionMode: HomeMotionMode;
}

export const Station = memo(function Station({
  id,
  index,
  title,
  weight,
  bare,
  children,
  motionMode,
}: StationProps) {
  const isActive = useHomeMapState((s) => s.activeStationId === id);

  return (
    <section
      id={`station-${id}`}
      data-station={id}
      data-station-index={index}
      data-active={isActive ? 'true' : undefined}
      data-motion-mode={motionMode}
      className={`nl-home-station nl-home-station--${id}`}
      aria-label={title}
    >
      <div className="nl-home-stage">
        <StationWindow
          title={title}
          weight={weight}
          bare={bare}
        >
          {children}
        </StationWindow>
      </div>
    </section>
  );
});

