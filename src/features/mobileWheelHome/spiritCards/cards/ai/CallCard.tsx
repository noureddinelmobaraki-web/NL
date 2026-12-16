import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const CallCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#22C55E' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="call-g" cx="70%" cy="50%" r="44%">
        <stop offset="0%" stopColor={accent} stopOpacity=".38" />
        <stop offset="55%" stopColor="#38BDF8" stopOpacity=".18" />
        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="call-orb" cx="38%" cy="35%" r="65%">
        <stop offset="0%" stopColor="#F0FDF4" />
        <stop offset="45%" stopColor={accent} />
        <stop offset="100%" stopColor="#38BDF8" />
      </radialGradient>
    </defs>
    <ellipse cx="126" cy="48" rx="52" ry="38" fill="url(#call-g)" />
    <g className="nl-sp-pulse" fill="none">
      <circle cx="126" cy="48" r="36" stroke="#38BDF8" strokeOpacity=".24" />
      <circle cx="126" cy="48" r="27" stroke={accent} strokeOpacity=".45" strokeWidth="1.2" />
      <circle cx="126" cy="48" r="19" stroke="#F0FDF4" strokeOpacity=".65" strokeWidth="1.3" />
    </g>
    <g className="nl-sp-float">
      <circle cx="126" cy="48" r="12" fill="url(#call-orb)" />
      <path d="M120 44C122 40 127 39 131 41" fill="none" stroke="#FFF" strokeOpacity=".84" strokeWidth="1.5" strokeLinecap="round" />
    </g>
    <path className="nl-sp-dash" d="M84 48Q94 38 102 48T112 48" fill="none" stroke={accent} strokeOpacity=".75" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="5 4" />
  </svg>
));
CallCard.displayName = 'CallCard';
export default CallCard;
