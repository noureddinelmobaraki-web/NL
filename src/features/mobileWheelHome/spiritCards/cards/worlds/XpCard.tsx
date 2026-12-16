import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const XpCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#2563EB' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="xp-sky" cx="68%" cy="34%" r="52%">
        <stop offset="0%" stopColor="#7DD3FC" stopOpacity=".36" />
        <stop offset="100%" stopColor={accent} stopOpacity="0" />
      </radialGradient>
      <linearGradient id="xp-hill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4ADE80" stopOpacity=".76" />
        <stop offset="100%" stopColor="#16A34A" stopOpacity=".5" />
      </linearGradient>
      <radialGradient id="xp-orb" cx="35%" cy="30%" r="68%">
        <stop offset="0%" stopColor="#E0F2FE" />
        <stop offset="50%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor={accent} />
      </radialGradient>
    </defs>
    <ellipse cx="122" cy="46" rx="58" ry="40" fill="url(#xp-sky)" />
    <path d="M76 76C96 54 126 52 154 66C164 71 172 72 178 70V88H76Z" fill="url(#xp-hill)" />
    <path d="M98 84C122 64 150 60 178 72" fill="none" stroke="#86EFAC" strokeOpacity=".65" strokeWidth="1.2" />
    <g className="nl-sp-float">
      <path d="M84 34C87 28 96 27 100 31C104 29 111 31 111 36C111 39 108 40 104 40H86C82 40 81 36 84 34Z" fill="#F0F9FF" fillOpacity=".35" />
      <circle cx="140" cy="36" r="14" fill="url(#xp-orb)" stroke="#BAE6FD" />
      <path d="M132 32C134 27 140 25 145 27" fill="none" stroke="#FFF" strokeOpacity=".88" strokeWidth="1.8" strokeLinecap="round" />
    </g>
    <circle cx="146" cy="42" r="2" fill="#22C55E" className="nl-sp-pulse" />
  </svg>
));
XpCard.displayName = 'XpCard';
export default XpCard;
