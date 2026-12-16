import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AiStyleLabCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#F472B6' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="ai-style-lab-g" cx="68%" cy="52%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".35" />
        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="ai-style-lab-s" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FBBF24" />
        <stop offset="50%" stopColor={accent} />
        <stop offset="100%" stopColor="#38BDF8" />
      </linearGradient>
    </defs>
    <ellipse cx="124" cy="50" rx="54" ry="38" fill="url(#ai-style-lab-g)" />
    <g className="nl-sp-spin" style={{ transformOrigin: '126px 50px' }} fillOpacity=".35">
      <path d="M126 50L114 20Q126 14 138 20Z" fill="#FBBF24" stroke="#FBBF24" />
      <path d="M126 50L146 24Q158 34 157 46Z" fill={accent} stroke={accent} />
      <path d="M126 50L156 54Q152 70 138 75Z" fill="#A855F7" stroke="#C084FC" />
      <path d="M126 50L102 68Q91 56 96 40Z" fill="#38BDF8" stroke="#38BDF8" />
      <circle cx="126" cy="50" r="24" fill="none" stroke="url(#ai-style-lab-s)" strokeDasharray="16 8" />
    </g>
    <g className="nl-sp-pulse">
      <circle cx="126" cy="50" r="8" fill="#0B1020" fillOpacity=".7" stroke="#FFF1F2" />
      <circle cx="126" cy="50" r="3.2" fill="url(#ai-style-lab-s)" />
      <polygon points="158,20 160,24 164,26 160,28 158,32 156,28 152,26 156,24" fill="#FFF1F2" />
    </g>
  </svg>
));
AiStyleLabCard.displayName = 'AiStyleLabCard';
export default AiStyleLabCard;
