import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const CommercialsSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F59E0B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <linearGradient id="commercials-arc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#14B8A6" stopOpacity=".85" />
          <stop offset="100%" stopColor={c} stopOpacity=".25" />
        </linearGradient>
        <radialGradient id="commercials-glow" cx="78%" cy="38%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity=".3" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="140" cy="44" rx="48" ry="34" fill="url(#commercials-glow)" />
      <path d="M84 74 Q124 22 172 34 Q134 40 94 78 Z" fill="url(#commercials-arc)" opacity={hovered ? 0.88 : 0.62} />
      <g className="nl-sp-spin" style={{ transformOrigin: '118px 54px' }}>
        <circle cx="118" cy="54" r="16" fill="none" stroke="#14B8A6" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="118" cy="54" r="10" fill="none" stroke={c} strokeWidth="1.4" />
        <line x1="118" y1="45" x2="118" y2="54" stroke="#FEFCE8" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g transform="translate(152 30)">
        <g className="nl-sp-pulse">
          <path d="M0-16 L2.6-3.8 14-8 4.2-1 16,3 3.6,3.6 9,15 0,5.2 -9,15 -3.6,3.6 -16,3 -4.2-1 -14-8 -2.6-3.8 Z" fill={c} opacity={hovered ? 0.96 : 0.78} />
          <circle cx="0" cy="0" r="2.6" fill="#FEFCE8" />
        </g>
      </g>
      <g fill="#FEFCE8" opacity={hovered ? 0.9 : 0.6}>
        <circle cx="96" cy="24" r="1.8" />
        <circle cx="108" cy="19" r="1.8" />
        <circle cx="120" cy="16" r="1.8" />
        <circle cx="132" cy="15" r="1.8" />
        <circle cx="164" cy="64" r="2" fill="#14B8A6" />
      </g>
    </svg>
  );
});
CommercialsSpiritCard.displayName = 'CommercialsSpiritCard';
export default CommercialsSpiritCard;
