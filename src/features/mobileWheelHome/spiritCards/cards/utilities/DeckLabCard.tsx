import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const DeckLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F43F5E';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="deck-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="deck-lab-slide" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF1F2" stopOpacity="0.2" />
          <stop offset="100%" stopColor={c} stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#deck-lab-glow)" />
      <polygon points="82,28 134,16 142,58 90,70" fill={c} fillOpacity="0.08" stroke={c} strokeOpacity="0.4" />
      <polygon points="94,24 148,18 154,62 100,68" fill={c} fillOpacity="0.12" stroke="#FB7185" strokeOpacity="0.58" />
      <g className="nl-sp-float">
        <rect x="104" y="24" width="60" height="44" rx="4" fill="url(#deck-lab-slide)" stroke={c} strokeWidth="1.3" />
        <path d="M112 33h24" stroke="#FFF1F2" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.82" />
        <rect x="114" y="51" width="7" height="10" rx="1.5" fill={c} fillOpacity="0.65" />
        <rect x="125" y="45" width="7" height="16" rx="1.5" fill="#FB7185" fillOpacity="0.8" />
        <rect x="136" y="39" width="7" height="22" rx="1.5" fill="#FFF1F2" fillOpacity="0.9" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.85}>
        <path d="M168 78L146 41" stroke="#FB7185" strokeDasharray="3 2" strokeOpacity="0.7" />
        <circle cx="146" cy="41" r="3" fill="#FFF1F2" />
        <circle cx="146" cy="41" r="6.5" fill={c} fillOpacity="0.32" />
      </g>
    </svg>
  );
});

DeckLabCard.displayName = 'DeckLabCard';
export default DeckLabCard;
