import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AiVideoCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#A855F7' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="ai-video-g" cx="68%" cy="50%" r="48%">
        <stop offset="0%" stopColor={accent} stopOpacity=".35" />
        <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="ai-video-r" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#22D3EE" stopOpacity=".25" />
        <stop offset="55%" stopColor="#FAF5FF" />
        <stop offset="100%" stopColor={accent} />
      </linearGradient>
    </defs>
    <ellipse cx="122" cy="48" rx="56" ry="38" fill="url(#ai-video-g)" />
    <g className="nl-sp-float" fill="none">
      <rect x="86" y="28" width="42" height="30" rx="4" stroke="#22D3EE" strokeOpacity=".35" />
      <rect x="102" y="24" width="46" height="34" rx="4" stroke={accent} strokeOpacity=".6" strokeWidth="1.2" />
      <rect x="118" y="20" width="50" height="38" rx="5" fill={accent} fillOpacity=".15" stroke="#FAF5FF" strokeOpacity=".8" strokeWidth="1.2" />
    </g>
    <path className="nl-sp-dash" d="M72 68C94 56 108 32 132 40C148 45 158 34 174 26" fill="none" stroke="url(#ai-video-r)" strokeWidth="2" strokeLinecap="round" strokeDasharray="12 5" />
    <g className="nl-sp-pulse">
      <polygon points="139,33 151,39 139,45" fill="#22D3EE" />
      <circle cx="126" cy="26" r="1.4" fill="#FAF5FF" />
      <circle cx="160" cy="52" r="1.4" fill="#22D3EE" />
    </g>
  </svg>
));
AiVideoCard.displayName = 'AiVideoCard';
export default AiVideoCard;
