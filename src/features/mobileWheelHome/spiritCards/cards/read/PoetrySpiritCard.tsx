import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const PoetrySpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#C084FC';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="poetry-glow" cx="76%" cy="44%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#FDE68A" stopOpacity=".12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="poetry-ink" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity=".25" />
          <stop offset="60%" stopColor={c} stopOpacity=".95" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>
      <ellipse cx="138" cy="44" rx="46" ry="34" fill="url(#poetry-glow)" />
      <path className="nl-sp-dash" d="M68 78 C86 84 96 58 114 66 C128 72 134 52 152 54 C162 55 166 64 158 70" fill="none" stroke="url(#poetry-ink)" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="135" />
      <g className="nl-sp-float">
        <path d="M126 58 C134 38 148 20 168 12 C164 30 152 46 132 58 Z" fill={c} fillOpacity=".24" stroke="#FDE68A" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M122 64 L166 14" stroke="#FAF5FF" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M144 30 L152 28 M138 40 L147 38" stroke="#FDE68A" strokeWidth=".9" opacity=".7" />
      </g>
      <g className="nl-sp-pulse" fill="#FDE68A" opacity={hovered ? 1 : 0.72}>
        <circle cx="118" cy="70" r="2" />
        <circle cx="102" cy="74" r="1.4" fill={c} />
        <circle cx="164" cy="48" r="1.6" />
      </g>
    </svg>
  );
});
PoetrySpiritCard.displayName = 'PoetrySpiritCard';
export default PoetrySpiritCard;
