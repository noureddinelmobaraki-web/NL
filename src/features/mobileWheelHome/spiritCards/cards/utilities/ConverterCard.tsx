import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const ConverterCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#B53508';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="converter-glow" cx="70%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.36" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="180" height="96" fill="url(#converter-glow)" />
      <path className="nl-sp-dash" d="M62 76 Q82 64 102 76 T142 76 T174 72" fill="none" stroke="#E6E2D8" strokeWidth="1.2" strokeOpacity="0.45" strokeLinecap="round" strokeDasharray="10 5" />
      <line x1="104" y1="60" x2="152" y2="60" stroke="#E6E2D8" strokeWidth="1.1" strokeOpacity="0.6" />
      <g className="nl-sp-spin" style={{ transformOrigin: '104px 44px' }} fill="none" stroke="#E6E2D8" strokeWidth="1.25">
        <circle cx="104" cy="44" r="14" strokeOpacity="0.82" />
        <circle cx="104" cy="44" r="4.5" fill={c} stroke="#FAF8F4" strokeWidth="1" />
        <path d="M104 30 V36 M104 52 V58 M90 44 H96 M112 44 H118" strokeOpacity="0.7" />
      </g>
      <g className="nl-sp-spin" style={{ transformOrigin: '152px 44px' }} fill="none" stroke={c} strokeWidth="1.25">
        <circle cx="152" cy="44" r="14" strokeOpacity="0.9" />
        <circle cx="152" cy="44" r="4.5" fill="#E6E2D8" stroke={c} strokeWidth="1" />
        <path d="M152 30 V36 M152 52 V58 M138 44 H144 M160 44 H166" strokeOpacity="0.78" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.88} fill="none" stroke="#FAF8F4" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M122 39 H134 M130 35 L134 39 L130 43" />
        <path d="M134 49 H122 M126 45 L122 49 L126 53" stroke={c} />
      </g>
    </svg>
  );
});

ConverterCard.displayName = 'ConverterCard';
export default ConverterCard;
