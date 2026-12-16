import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const OgAlbumsSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#E879F9';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="og-albums-gold" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity=".95" />
          <stop offset="56%" stopColor="#F59E0B" stopOpacity=".46" />
          <stop offset="100%" stopColor={c} stopOpacity=".16" />
        </radialGradient>
      </defs>
      <g className="nl-sp-spin" style={{ transformOrigin: '142px 48px' }}>
        <circle cx="142" cy="48" r="28" fill="url(#og-albums-gold)" stroke="#FBBF24" strokeWidth="1.3" opacity={hovered ? 1 : 0.85} />
        <circle cx="142" cy="48" r="21" fill="none" stroke="#FDF4FF" strokeWidth=".7" opacity=".44" />
        <circle cx="142" cy="48" r="15" fill="none" stroke={c} strokeWidth=".8" opacity=".55" />
        <circle cx="142" cy="48" r="9" fill="#FBBF24" opacity=".92" />
        <circle cx="142" cy="48" r="2.4" fill="#0B0F1A" />
        <path d="M124 30 L136 42 M148 54 L160 66" stroke="#FDF4FF" strokeWidth="1.2" opacity=".46" />
      </g>
      <g className="nl-sp-float">
        <rect x="88" y="20" width="44" height="56" rx="3" fill={c} fillOpacity=".18" stroke={c} strokeWidth="1.4" />
        <line x1="94" y1="20" x2="94" y2="76" stroke="#FDF4FF" strokeWidth=".8" opacity=".36" />
        <rect x="100" y="32" width="22" height="22" rx="2" fill="none" stroke="#FBBF24" strokeWidth="1" opacity=".68" />
      </g>
    </svg>
  );
});
OgAlbumsSpiritCard.displayName = 'OgAlbumsSpiritCard';
export default OgAlbumsSpiritCard;
