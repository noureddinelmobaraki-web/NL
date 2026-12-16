import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const EarthCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#0EA5E9' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="earth-g" cx="70%" cy="50%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".35" />
        <stop offset="56%" stopColor="#2DD4BF" stopOpacity=".16" />
        <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="earth-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <ellipse cx="126" cy="48" rx="54" ry="38" fill="url(#earth-g)" />
    <g className="nl-sp-spin" style={{ transformOrigin: '126px 48px' }} fill="none">
      <circle cx="126" cy="48" r="30" stroke={accent} strokeOpacity=".6" strokeWidth="1.2" />
      <ellipse cx="126" cy="48" rx="14" ry="30" stroke="#2DD4BF" strokeOpacity=".46" />
      <ellipse cx="126" cy="48" rx="30" ry="12" stroke={accent} strokeOpacity=".42" />
    </g>
    <g className="nl-sp-pulse" fill="none" stroke="url(#earth-gold)" strokeLinecap="round">
      <path d="M104 48Q126 32 148 48Q126 64 104 48Z" fill="#F59E0B" fillOpacity=".12" strokeWidth="1.4" />
      <circle cx="126" cy="48" r="6.5" strokeWidth="1.3" />
      <circle cx="126" cy="48" r="2.4" fill="#FDE68A" stroke="none" />
      <path d="M92 22V16H98M154 16H160V22M160 74V80H154M98 80H92V74" strokeWidth="1.2" opacity=".84" />
    </g>
  </svg>
));
EarthCard.displayName = 'EarthCard';
export default EarthCard;
