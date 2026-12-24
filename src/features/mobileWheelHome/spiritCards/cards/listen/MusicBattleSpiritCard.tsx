import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MusicBattleSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#38BDF8';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="music-battle-glow" cx="76%" cy="50%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity=".3" />
          <stop offset="60%" stopColor="#F43F5E" stopOpacity=".16" />
          <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="music-battle-blade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F0F9FF" />
          <stop offset="50%" stopColor={c} />
          <stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
      </defs>
      <ellipse cx="136" cy="48" rx="48" ry="34" fill="url(#music-battle-glow)" />
      <circle cx="136" cy="48" r="26" fill="none" stroke="#D6DFE9" strokeWidth="1" opacity=".32" />
      <g stroke="url(#music-battle-blade)" strokeWidth="2.2" strokeLinecap="round" opacity={hovered ? 1 : 0.84}>
        <line x1="112" y1="22" x2="160" y2="74" />
        <line x1="160" y1="22" x2="112" y2="74" />
      </g>
      <path className="nl-sp-dash" d="M68 48 L82 48 89 34 97 62 105 42 114 48" fill="none" stroke={c} strokeWidth="1.6" strokeDasharray="72" strokeLinejoin="round" />
      <path className="nl-sp-dash" d="M176 48 L166 48 160 36 153 60 146 44 140 48" fill="none" stroke="#F43F5E" strokeWidth="1.6" strokeDasharray="72" strokeLinejoin="round" />
      <g transform="translate(136 48)">
        <g className="nl-sp-pulse">
          <polygon points="0,-13 9,0 0,13 -9,0" fill="#F43F5E" opacity=".35" />
          <polygon points="0,-9 6,0 0,9 -6,0" fill="#F0F9FF" stroke={c} strokeWidth="1.2" />
        </g>
      </g>
    </svg>
  );
});
MusicBattleSpiritCard.displayName = 'MusicBattleSpiritCard';
export default MusicBattleSpiritCard;
