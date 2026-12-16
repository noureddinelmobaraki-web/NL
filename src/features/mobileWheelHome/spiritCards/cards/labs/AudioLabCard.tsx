import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AudioLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#84CC16';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="audio-lab-glow" cx="72%" cy="50%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="audio-lab-wave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.06" />
          <stop offset="55%" stopColor="#BEF264" stopOpacity="0.85" />
          <stop offset="100%" stopColor={c} stopOpacity="0.25" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#audio-lab-glow)" />
      <path className="nl-sp-dash" d="M52 50Q64 34 74 50T96 48T118 46T140 50T168 48" fill="none" stroke="url(#audio-lab-wave)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="110" />
      <path d="M94 26h4M94 38h4M94 50h4M94 62h4" stroke="#BEF264" strokeOpacity="0.55" strokeLinecap="round" />
      <path d="M112 18V78M134 18V78M156 18V78" stroke={c} strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.45" />
      <g className="nl-sp-float" opacity={hovered ? 1 : 0.88} stroke="#F7FEE7" strokeWidth="0.8">
        <rect x="106" y="34" width="12" height="7" rx="2" fill="#BEF264" />
        <rect x="128" y="54" width="12" height="7" rx="2" fill={c} />
        <rect x="150" y="26" width="12" height="7" rx="2" fill="#BEF264" />
      </g>
      <g className="nl-sp-pulse">
        <circle cx="112" cy="18" r="2" fill="#BEF264" />
        <circle cx="134" cy="18" r="2" fill={c} />
        <circle cx="156" cy="18" r="2" fill="#BEF264" />
      </g>
    </svg>
  );
});

AudioLabCard.displayName = 'AudioLabCard';
export default AudioLabCard;
