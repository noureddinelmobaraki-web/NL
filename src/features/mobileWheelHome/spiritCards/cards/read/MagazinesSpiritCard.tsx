import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MagazinesSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#B9381C';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="magazines-glow" cx="72%" cy="52%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="magazines-sheet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F4F1EA" stopOpacity=".24" />
          <stop offset="100%" stopColor={c} stopOpacity=".16" />
        </linearGradient>
      </defs>
      <ellipse cx="132" cy="52" rx="48" ry="34" fill="url(#magazines-glow)" />
      <g stroke="#F4F1EA" opacity=".5">
        <line x1="88" y1="20" x2="150" y2="20" strokeWidth="1.6" />
        <line x1="88" y1="25" x2="140" y2="25" strokeWidth=".7" />
      </g>
      <g className="nl-sp-float">
        <path d="M98 30 H148 L160 42 V80 H98 Z" fill="url(#magazines-sheet)" stroke="#F4F1EA" strokeWidth="1.3" opacity=".9" />
        <path d="M148 30 V42 H160 Z" fill={c} opacity={hovered ? 1 : 0.85} />
        <line x1="106" y1="44" x2="138" y2="44" stroke={c} strokeWidth="1.8" />
        <line x1="106" y1="53" x2="128" y2="53" stroke="#F4F1EA" strokeWidth="1" opacity=".55" />
        <line x1="106" y1="60" x2="146" y2="60" stroke="#F4F1EA" strokeWidth="1" opacity=".4" />
        <line x1="106" y1="67" x2="136" y2="67" stroke="#F4F1EA" strokeWidth="1" opacity=".4" />
      </g>
      <g className="nl-sp-spin" style={{ transformOrigin: '164px 20px' }} stroke={c} strokeWidth="1.2">
        <circle cx="164" cy="20" r="6" fill="none" />
        <line x1="164" y1="11" x2="164" y2="29" />
        <line x1="155" y1="20" x2="173" y2="20" />
      </g>
    </svg>
  );
});
MagazinesSpiritCard.displayName = 'MagazinesSpiritCard';
export default MagazinesSpiritCard;
