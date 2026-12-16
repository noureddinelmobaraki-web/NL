import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const TvSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#22D3EE';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <linearGradient id="tv-scan" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0" />
          <stop offset="50%" stopColor={c} stopOpacity=".52" />
          <stop offset="100%" stopColor={c} stopOpacity=".08" />
        </linearGradient>
        <radialGradient id="tv-beacon" cx="84%" cy="50%" r="42%">
          <stop offset="0%" stopColor="#EF4444" stopOpacity=".28" />
          <stop offset="60%" stopColor={c} stopOpacity=".12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="148" cy="48" rx="44" ry="34" fill="url(#tv-beacon)" />
      <path d="M74 28Q126 24 172 28M68 44Q124 40 174 44M76 60Q126 56 172 60" fill="none" stroke="url(#tv-scan)" strokeWidth="1.1" opacity={hovered ? 0.72 : 0.42} />
      <g className="nl-sp-dash" fill="none" stroke={c} strokeLinecap="round" strokeDasharray="36">
        <path d="M132 54A18 18 0 0 1 158 28" strokeWidth="1.3" opacity=".86" />
        <path d="M124 60A27 27 0 0 1 164 20" strokeWidth="1.1" opacity=".6" />
        <path d="M116 66A36 36 0 0 1 170 12" strokeWidth=".9" opacity=".36" />
      </g>
      <g className="nl-sp-pulse">
        <circle cx="152" cy="48" r="9" fill="none" stroke="#EF4444" strokeWidth="1.1" opacity={hovered ? 0.88 : 0.45} />
        <circle cx="152" cy="48" r="4.2" fill="#EF4444" />
      </g>
      <g opacity={hovered ? 0.96 : 0.78}>
        <rect x="122" y="72" width="11" height="8" fill="#22D3EE" />
        <rect x="135" y="72" width="11" height="8" fill="#FACC15" />
        <rect x="148" y="72" width="11" height="8" fill="#10B981" />
        <rect x="161" y="72" width="11" height="8" fill="#EF4444" />
      </g>
    </svg>
  );
});
TvSpiritCard.displayName = 'TvSpiritCard';
export default TvSpiritCard;
