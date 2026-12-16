import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MusicSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#10B981';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="music-glow" cx="74%" cy="54%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#38BDF8" stopOpacity=".12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="music-eq" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={c} />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <ellipse cx="134" cy="52" rx="48" ry="34" fill="url(#music-glow)" />
      <g fill="none" stroke="#38BDF8" opacity={hovered ? 0.58 : 0.34}>
        <path d="M68 82 A64 32 0 0 1 174 72" strokeWidth="1.1" />
        <path d="M78 88 A54 26 0 0 1 174 79" strokeWidth=".9" />
        <path d="M90 93 A44 20 0 0 1 174 86" strokeWidth=".8" />
      </g>
      <g className="nl-sp-pulse" fill="url(#music-eq)" opacity={hovered ? 1 : 0.84}>
        <rect x="96" y="54" width="4" height="18" rx="2" />
        <rect x="103" y="42" width="4" height="30" rx="2" />
        <rect x="110" y="30" width="4" height="42" rx="2" />
        <rect x="117" y="46" width="4" height="26" rx="2" />
        <rect x="124" y="22" width="4" height="50" rx="2" />
        <rect x="131" y="16" width="4" height="56" rx="2" />
        <rect x="138" y="28" width="4" height="44" rx="2" />
        <rect x="145" y="38" width="4" height="34" rx="2" />
        <rect x="152" y="24" width="4" height="48" rx="2" />
        <rect x="159" y="40" width="4" height="32" rx="2" />
        <rect x="166" y="52" width="4" height="20" rx="2" />
      </g>
    </svg>
  );
});
MusicSpiritCard.displayName = 'MusicSpiritCard';
export default MusicSpiritCard;
