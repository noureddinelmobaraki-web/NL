import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const PhotoLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#38BDF8';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="photo-lab-glow" cx="74%" cy="50%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity="0.34" />
          <stop offset="60%" stopColor="#F472B6" stopOpacity="0.12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="photo-lab-prism" x1="1" y1="0.5" x2="0" y2="0.5">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.52" />
          <stop offset="50%" stopColor="#F472B6" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#photo-lab-glow)" />
      <g className="nl-sp-pulse" opacity={hovered ? 0.96 : 0.75}>
        <polygon points="122,42 36,14 42,32 120,46" fill="url(#photo-lab-prism)" />
        <polygon points="120,48 26,42 28,56 120,50" fill="#F472B6" fillOpacity="0.28" />
        <polygon points="122,54 40,66 48,84 124,52" fill="#FBBF24" fillOpacity="0.24" />
      </g>
      <g className="nl-sp-spin" style={{ transformOrigin: '134px 48px' }}>
        <circle cx="134" cy="48" r="28" fill="none" stroke={c} strokeWidth="1.2" strokeOpacity="0.58" />
        <circle cx="134" cy="48" r="11" fill="none" stroke="#F0F9FF" strokeWidth="1.1" strokeOpacity="0.82" />
        <path d="M134 20L145 38M158 34L145 48M158 62L134 59M134 76L123 58M110 62L123 48M110 34L134 37" stroke={c} strokeWidth="1.35" strokeLinecap="round" strokeOpacity="0.9" />
      </g>
      <path d="M100 18h6v6M168 18h-6v6M100 78h6v-6M168 78h-6v-6" fill="none" stroke="#F0F9FF" strokeWidth="1" strokeOpacity="0.4" />
    </svg>
  );
});

PhotoLabCard.displayName = 'PhotoLabCard';
export default PhotoLabCard;
