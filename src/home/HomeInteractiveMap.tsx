// src/home/HomeInteractiveMap.tsx
import { memo, type ReactNode, useEffect, useRef } from 'react';
import { Station } from './Station';
import type { StationWeight } from './StationWindow';
import { useAdaptivePerformance } from '../hooks/useAdaptivePerformance';
import { useHomeMotionMode } from './motion/useHomeMotionMode';
import { useHomeMapState } from './useHomeMapState';

export interface HomeStationInput {
  id: string;
  node: ReactNode;
  bare?: boolean;
}

interface HomeInteractiveMapProps {
  stations: HomeStationInput[];
}

const TITLES: Record<string, string> = {
  profile: 'profile',
  bio: 'bio',
  streaming: 'streaming',
  social: 'social',
  highlights: 'highlights',
  gallery: 'gallery',
  songs: 'songs',
  contact: 'contact',
  drawings: 'drawings',
};

const WEIGHTS: Record<string, StationWeight> = {
  profile: 'lg',
  bio: 'lg',
  streaming: 'lg',
  social: 'md',
  highlights: 'lg',
  gallery: 'lg',
  songs: 'lg',
  contact: 'md',
  drawings: 'lg',
};

export const HomeInteractiveMap = memo(function HomeInteractiveMap({
  stations,
}: HomeInteractiveMapProps) {
  const { lightMode } = useAdaptivePerformance();
  const lite = lightMode;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const { effectiveMode } = useHomeMotionMode();
  const setActiveStation = useHomeMapState((s) => s.setActiveStation);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const nodes = root.querySelectorAll<HTMLElement>('[data-station]');
    if (nodes.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const stationId = entry.target.getAttribute('data-station');
          if (stationId) {
            setActiveStation(stationId);
          }
        }
      },
      { rootMargin: '-25% 0px -25% 0px', threshold: 0.05 },
    );

    nodes.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, [stations.length, setActiveStation]);

  return (
    <div
      ref={rootRef}
      className="nl-home-map nl-home-spatial"
      data-lite={lite ? 'true' : 'false'}
      data-motion-mode={effectiveMode}
    >
      {stations.map((s, idx) => (
        <Station
          key={s.id}
          id={s.id}
          index={idx + 1}
          title={TITLES[s.id] ?? s.id}
          weight={WEIGHTS[s.id] ?? 'lg'}
          lite={lite}
          bare={s.bare ?? true}
          motionMode={effectiveMode}
        >
          {s.node}
        </Station>
      ))}
    </div>
  );
});


