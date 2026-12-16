import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const ThreeDLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#6366F1';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="3d-lab-glow" cx="73%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.34" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="3d-lab-pbr" cx="34%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#EEF2FF" stopOpacity="0.95" />
          <stop offset="42%" stopColor="#38BDF8" stopOpacity="0.72" />
          <stop offset="100%" stopColor={c} stopOpacity="0.3" />
        </radialGradient>
      </defs>
      <rect width="180" height="96" fill="url(#3d-lab-glow)" />
      <ellipse cx="132" cy="48" rx="34" ry="12" transform="rotate(-18 132 48)" fill="none" stroke="#38BDF8" strokeWidth="1.1" strokeDasharray="4 3" strokeOpacity="0.65" />
      <g className="nl-sp-spin" style={{ transformOrigin: '132px 48px' }} fill="none" stroke={c} strokeWidth="1.15" strokeLinejoin="round">
        <polygon points="132,20 156,34 156,62 132,76 108,62 108,34" fill={c} fillOpacity="0.1" strokeOpacity="0.9" />
        <polygon points="132,20 150,46 114,46" stroke="#38BDF8" strokeOpacity="0.8" />
        <path d="M108 34 L114 46 L132 76 L150 46 L156 34 M108 62 L114 46 M156 62 L150 46" strokeOpacity="0.6" />
      </g>
      <g className="nl-sp-float" opacity={hovered ? 1 : 0.92}>
        <circle cx="96" cy="30" r="10.5" fill="url(#3d-lab-pbr)" stroke="#EEF2FF" strokeWidth="0.9" strokeOpacity="0.7" />
        <circle cx="92.5" cy="26.5" r="2.2" fill="#FFFFFF" fillOpacity="0.85" />
      </g>
    </svg>
  );
});

ThreeDLabCard.displayName = 'ThreeDLabCard';
export default ThreeDLabCard;
