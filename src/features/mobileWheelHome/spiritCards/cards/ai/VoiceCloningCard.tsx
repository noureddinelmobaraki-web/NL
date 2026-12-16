import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const VoiceCloningCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#06B6D4' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="voice-cloning-g" cx="66%" cy="50%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".35" />
        <stop offset="58%" stopColor="#818CF8" stopOpacity=".2" />
        <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="voice-cloning-w" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor={accent} stopOpacity=".25" />
        <stop offset="50%" stopColor="#ECFEFF" />
        <stop offset="100%" stopColor="#818CF8" />
      </linearGradient>
    </defs>
    <ellipse cx="120" cy="48" rx="58" ry="36" fill="url(#voice-cloning-g)" />
    <path d="M94 40V56M108 31V65M122 36V60M136 30V66M150 39V57" stroke="#ECFEFF" strokeOpacity=".38" strokeLinecap="round" />
    <g className="nl-sp-dash" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="10 4">
      <path d="M74 48C88 26 102 26 118 48C132 68 146 68 168 48" stroke="url(#voice-cloning-w)" />
      <path d="M74 48C88 70 102 70 118 48C132 28 146 28 168 48" stroke="#818CF8" strokeOpacity=".85" />
    </g>
    <g className="nl-sp-pulse">
      <circle cx="118" cy="48" r="7" fill={accent} fillOpacity=".24" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="118" cy="48" r="2.6" fill="#ECFEFF" />
    </g>
  </svg>
));
VoiceCloningCard.displayName = 'VoiceCloningCard';
export default VoiceCloningCard;
