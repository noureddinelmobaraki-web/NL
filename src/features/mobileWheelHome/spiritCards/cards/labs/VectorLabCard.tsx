import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const VectorLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F59E0B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="vector-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vector-lab-nib" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" stopOpacity="0.95" />
          <stop offset="100%" stopColor={c} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#vector-lab-glow)" />
      <path className="nl-sp-dash" d="M72 72 C92 22 128 22 162 66" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeDasharray="110" />
      <g stroke="#FDE047" strokeWidth="1" strokeOpacity="0.72">
        <line x1="88" y1="36" x2="146" y2="36" />
        <circle cx="88" cy="36" r="3" fill="#0B0F1A" stroke="#FDE047" strokeWidth="1.3" />
        <circle cx="146" cy="36" r="3" fill="#0B0F1A" stroke="#FDE047" strokeWidth="1.3" />
        <rect x="114" y="33" width="6" height="6" rx="1" fill="#FFFBEB" stroke={c} strokeWidth="1.1" />
      </g>
      <g className="nl-sp-float" opacity={hovered ? 1 : 0.9}>
        <path d="M126 42 L152 54 L144 64 L132 70 Z" fill="url(#vector-lab-nib)" stroke="#FFFBEB" strokeWidth="1.1" strokeLinejoin="round" />
        <line x1="126" y1="42" x2="141" y2="57" stroke="#0B0F1A" strokeWidth="1" />
        <circle cx="142" cy="58" r="2.3" fill="#0B0F1A" stroke="#FFFBEB" strokeWidth="0.9" />
      </g>
    </svg>
  );
});

VectorLabCard.displayName = 'VectorLabCard';
export default VectorLabCard;
