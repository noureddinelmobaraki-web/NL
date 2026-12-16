import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const SharatSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#FB923C';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <linearGradient id="sharat-wave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#C084FC" stopOpacity=".15" />
          <stop offset="60%" stopColor={c} stopOpacity=".92" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
        <radialGradient id="sharat-glow" cx="78%" cy="48%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity=".3" />
          <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="142" cy="46" rx="44" ry="34" fill="url(#sharat-glow)" />
      <path className="nl-sp-dash" d="M62 66Q88 46 112 58T162 46" fill="none" stroke="url(#sharat-wave)" strokeWidth="1.6" strokeDasharray="120" />
      <path d="M70 76Q96 58 120 68T166 60" fill="none" stroke="#C084FC" strokeWidth="1" opacity={hovered ? 0.78 : 0.45} />
      <g className="nl-sp-spin" style={{ transformOrigin: '142px 46px' }} fill="none">
        <circle cx="142" cy="46" r="24" stroke={c} strokeWidth="1.5" opacity=".86" />
        <circle cx="142" cy="46" r="17" stroke="#C084FC" strokeWidth=".9" strokeDasharray="5 4" opacity=".7" />
        <circle cx="142" cy="46" r="8" stroke="#FFF7ED" strokeWidth="1.2" />
        <path d="M142 38v-5m0 26v-5m8-8h5m-26 0h5" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
      </g>
      <g className="nl-sp-pulse" fill="#FDE68A" opacity={hovered ? 1 : 0.78}>
        <polygon points="104,22 106,27 111,29 106,31 104,36 102,31 97,29 102,27" />
        <polygon points="164,16 165.4,19.6 169,21 165.4,22.4 164,26 162.6,22.4 159,21 162.6,19.6" />
      </g>
    </svg>
  );
});
SharatSpiritCard.displayName = 'SharatSpiritCard';
export default SharatSpiritCard;
