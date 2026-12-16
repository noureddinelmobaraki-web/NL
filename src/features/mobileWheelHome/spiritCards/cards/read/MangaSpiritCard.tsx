import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MangaSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F43F5E';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="manga-glow" cx="76%" cy="50%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="manga-slash" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" stopOpacity=".95" />
          <stop offset="100%" stopColor={c} stopOpacity=".75" />
        </linearGradient>
      </defs>
      <ellipse cx="138" cy="48" rx="46" ry="34" fill="url(#manga-glow)" />
      <g fill="#F8FAFC" opacity={hovered ? 0.52 : 0.34}>
        <circle cx="136" cy="16" r="2.2" />
        <circle cx="146" cy="14" r="1.8" />
        <circle cx="156" cy="14" r="1.4" />
        <circle cx="142" cy="24" r="1.8" />
        <circle cx="152" cy="22" r="1.5" />
        <circle cx="162" cy="20" r="1.2" />
        <circle cx="158" cy="30" r="1.2" />
      </g>
      <g className="nl-sp-dash" stroke="url(#manga-slash)" strokeDasharray="110">
        <line x1="94" y1="86" x2="130" y2="10" strokeWidth="2.2" />
        <line x1="112" y1="88" x2="174" y2="42" strokeWidth="1.6" />
      </g>
      <g stroke="#F8FAFC" strokeWidth=".8" opacity=".45">
        <line x1="174" y1="12" x2="136" y2="42" />
        <line x1="174" y1="24" x2="140" y2="48" />
        <line x1="176" y1="74" x2="138" y2="56" />
      </g>
      <polygon className="nl-sp-pulse" points="132,48 140,34 142,44 156,36 146,48 160,54 145,55 150,68 138,56 128,66 133,54 118,52" fill={c} stroke="#FFFFFF" strokeWidth=".9" opacity={hovered ? 1 : 0.85} />
    </svg>
  );
});
MangaSpiritCard.displayName = 'MangaSpiritCard';
export default MangaSpiritCard;
