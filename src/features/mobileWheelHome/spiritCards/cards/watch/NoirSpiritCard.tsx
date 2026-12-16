import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const NoirSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#E2E8F0';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="noir-spot" cx="72%" cy="46%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".46" />
          <stop offset="60%" stopColor="#94A3B8" stopOpacity=".14" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="noir-slat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity=".58" />
          <stop offset="100%" stopColor="#94A3B8" stopOpacity=".06" />
        </linearGradient>
      </defs>
      <circle cx="132" cy="46" r={hovered ? 44 : 38} fill="url(#noir-spot)" />
      <g className="nl-sp-float" fill="url(#noir-slat)" opacity={hovered ? 0.92 : 0.72}>
        <polygon points="88,12 170,2 168,8 86,18" />
        <polygon points="84,26 172,15 170,21 82,32" />
        <polygon points="80,40 174,28 172,34 78,46" />
        <polygon points="76,54 176,41 174,47 74,60" />
        <polygon points="72,68 176,55 174,61 70,74" />
        <polygon points="74,82 174,69 172,75 72,88" />
      </g>
      <g className="nl-sp-pulse" fill="#FFFFFF" opacity={hovered ? 0.85 : 0.5}>
        <circle cx="118" cy="30" r="1.1" />
        <circle cx="146" cy="44" r="1.4" />
        <circle cx="132" cy="64" r="1" />
        <circle cx="158" cy="24" r=".9" />
      </g>
    </svg>
  );
});
NoirSpiritCard.displayName = 'NoirSpiritCard';
export default NoirSpiritCard;
