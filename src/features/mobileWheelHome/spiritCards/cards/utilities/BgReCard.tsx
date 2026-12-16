import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const BgReCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#2DD4BF';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="bg-re-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="65%" stopColor="#F472B6" stopOpacity="0.12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bg-re-cut" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.15" />
          <stop offset="55%" stopColor="#F472B6" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#F0FDFA" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#bg-re-glow)" />
      <path d="M122 54h9v9h-9zM140 54h9v9h-9zM131 63h9v9h-9zM149 63h9v9h-9zM122 72h9v9h-9zM140 72h9v9h-9z" fill={c} fillOpacity="0.22" />
      <path className="nl-sp-dash" d="M88 74Q122 60 162 24" fill="none" stroke="url(#bg-re-cut)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="10 4" />
      <g className="nl-sp-float" opacity={hovered ? 1 : 0.92} fill={c} fillOpacity="0.26" stroke="#F0FDFA" strokeWidth="1.2">
        <circle cx="118" cy="28" r="9" />
        <path d="M102 58C102 45 134 45 134 58Z" strokeLinejoin="round" />
      </g>
      <polygon className="nl-sp-pulse" points="154,24 156,29 161,31 156,33 154,38 152,33 147,31 152,29" fill="#F472B6" />
    </svg>
  );
});

BgReCard.displayName = 'BgReCard';
export default BgReCard;
