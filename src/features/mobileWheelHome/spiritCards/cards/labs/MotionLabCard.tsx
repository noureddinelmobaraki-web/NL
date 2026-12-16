import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MotionLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#EC4899';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="motion-lab-glow" cx="70%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="motion-lab-curve" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.25" />
          <stop offset="100%" stopColor="#FDF2F8" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#motion-lab-glow)" />
      <g className="nl-sp-float" fill="none" stroke="#F472B6">
        <circle cx="118" cy="54" r="10" strokeOpacity="0.24" />
        <circle cx="131" cy="41" r="10" strokeWidth="1.1" strokeOpacity="0.45" />
        <circle cx="144" cy="29" r="10" strokeWidth="1.35" strokeOpacity="0.78" />
      </g>
      <path className="nl-sp-dash" d="M74 74C108 74 114 22 162 22" fill="none" stroke="url(#motion-lab-curve)" strokeWidth="2" strokeLinecap="round" strokeDasharray="110" />
      <path d="M74 74H108M162 22H128" stroke="#F472B6" strokeWidth="0.9" strokeOpacity="0.65" />
      <circle cx="108" cy="74" r="2.2" fill={c} />
      <circle cx="128" cy="22" r="2.2" fill={c} />
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.9} stroke={c}>
        <polygon points="74,69 79,74 74,79 69,74" fill="#FDF2F8" />
        <polygon points="118,43 124,49 118,55 112,49" fill={c} stroke="#FDF2F8" />
        <polygon points="162,17 167,22 162,27 157,22" fill="#FDF2F8" />
      </g>
    </svg>
  );
});

MotionLabCard.displayName = 'MotionLabCard';
export default MotionLabCard;
