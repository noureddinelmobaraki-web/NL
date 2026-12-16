import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AudiobooksSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F59E0B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="audiobooks-halo" cx="74%" cy="54%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#A78BFA" stopOpacity=".14" />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="audiobooks-glow" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity=".9" />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity=".85" />
        </linearGradient>
      </defs>
      <ellipse cx="134" cy="52" rx="48" ry="34" fill="url(#audiobooks-halo)" />
      <g className="nl-sp-dash" fill="none" stroke="url(#audiobooks-glow)" strokeLinecap="round" strokeDasharray="48" opacity={hovered ? 1 : 0.74}>
        <path d="M118 46 A18 14 0 0 1 150 46" strokeWidth="1.5" />
        <path d="M110 38 A28 22 0 0 1 158 38" strokeWidth="1.2" opacity=".75" />
        <path d="M102 30 A38 30 0 0 1 166 30" strokeWidth=".9" opacity=".48" />
      </g>
      <g className="nl-sp-float" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M134 74 C122 64 106 62 94 67 L94 49 C106 44 122 46 134 56 C146 46 162 44 174 49 L174 67 C162 62 146 64 134 74 Z" fill={c} fillOpacity=".14" stroke={c} strokeWidth="1.5" />
        <line x1="134" y1="56" x2="134" y2="74" stroke="#FEF3C7" strokeWidth="1.2" />
        <path d="M90 71 C104 67 120 69 134 78 C148 69 164 67 178 71" stroke="#A78BFA" strokeWidth="1.3" opacity=".8" />
      </g>
      <circle className="nl-sp-pulse" cx="134" cy="42" r="2.5" fill="#FEF3C7" />
    </svg>
  );
});
AudiobooksSpiritCard.displayName = 'AudiobooksSpiritCard';
export default AudiobooksSpiritCard;
