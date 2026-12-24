import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AnimeSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#D4A574';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="anime-bloom" cx="84%" cy="22%" r="48%">
          <stop offset="0%" stopColor="#F43F5E" stopOpacity=".32" />
          <stop offset="60%" stopColor={c} stopOpacity=".12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="anime-slash" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#F43F5E" stopOpacity=".12" />
          <stop offset="56%" stopColor={c} stopOpacity=".95" />
          <stop offset="100%" stopColor="#FAF4EC" />
        </linearGradient>
      </defs>
      <ellipse cx="146" cy="28" rx="48" ry="34" fill="url(#anime-bloom)" />
      <path d="M164 14L88 6M164 14L72 24M164 14L96 42M164 14L112 68M164 14L132 88M164 14L154 92M164 14L176 76M164 14L178 44" stroke={c} strokeWidth=".9" strokeLinecap="round" opacity={hovered ? 0.58 : 0.34} />
      <path d="M84 82 Q126 52 162 16 Q134 58 92 86 Z" fill="url(#anime-slash)" opacity={hovered ? 0.96 : 0.78} />
      <path className="nl-sp-dash" d="M78 84 Q124 48 164 14" fill="none" stroke="#FAF4EC" strokeWidth="1.4" strokeDasharray="110" />
      <g className="nl-sp-float" opacity={hovered ? 0.92 : 0.6}>
        <path d="M114 58 Q119 54 122 59 Q117 62 114 58 Z" fill="#F43F5E" />
        <path d="M132 70 Q136 67 139 71 Q135 74 132 70 Z" fill="#FAF4EC" opacity=".75" />
      </g>
      <g transform="translate(152 24)">
        <g className="nl-sp-pulse">
          <polygon points="0,-13 2.8,-2.8 13,0 2.8,2.8 0,13 -2.8,2.8 -13,0 -2.8,-2.8" fill="#F43F5E" opacity=".92" />
          <polygon points="0,-7 1.6,-1.6 7,0 1.6,1.6 0,7 -1.6,1.6 -7,0 -1.6,-1.6" fill="#FAF4EC" />
        </g>
      </g>
    </svg>
  );
});
AnimeSpiritCard.displayName = 'AnimeSpiritCard';
export default AnimeSpiritCard;
