import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const GamesCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#A855F7' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="games-g" cx="68%" cy="50%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".35" />
        <stop offset="58%" stopColor="#22D3EE" stopOpacity=".18" />
        <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="122" cy="48" rx="56" ry="38" fill="url(#games-g)" />
    <g className="nl-sp-float">
      <path d="M104 34H114V44H124V54H114V64H104V54H94V44H104Z" fill={accent} fillOpacity=".24" stroke="#FAF5FF" strokeOpacity=".82" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="109" cy="49" r="2.2" fill="#FAF5FF" />
    </g>
    <g className="nl-sp-pulse">
      <circle cx="148" cy="34" r="3.5" fill="#22D3EE" />
      <circle cx="158" cy="44" r="3.5" fill="#F43F5E" />
      <circle cx="148" cy="54" r="3.5" fill="#FACC15" />
      <circle cx="138" cy="44" r="3.5" fill="#4ADE80" />
    </g>
    <line className="nl-sp-dash" x1="124" y1="49" x2="134" y2="44" stroke="#22D3EE" strokeOpacity=".6" strokeDasharray="4 3" />
    <g className="nl-sp-float">
      <rect x="82" y="26" width="4" height="4" rx=".5" fill="#FACC15" opacity=".82" />
      <rect x="90" y="20" width="3" height="3" rx=".5" fill="#22D3EE" />
      <rect x="132" y="68" width="4" height="4" rx=".5" fill={accent} />
      <rect x="142" y="72" width="3" height="3" rx=".5" fill="#FACC15" opacity=".75" />
    </g>
  </svg>
));
GamesCard.displayName = 'GamesCard';
export default GamesCard;
