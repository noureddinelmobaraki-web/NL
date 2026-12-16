import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const CadLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#06B6D4';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="cad-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="180" height="96" fill="url(#cad-lab-glow)" />
      <g className="nl-sp-spin" style={{ transformOrigin: '132px 48px' }} fill="none" stroke={c}>
        <circle cx="132" cy="48" r="28" strokeWidth="1" strokeDasharray="6 4" strokeOpacity="0.58" />
        <circle cx="132" cy="48" r="17" strokeWidth="1.2" strokeOpacity="0.82" />
        <path d="M132 16 V22 M132 74 V80 M100 48 H106 M158 48 H164" stroke="#67E8F9" strokeWidth="1.2" />
      </g>
      <g fill="none" stroke="#ECFEFF" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" opacity={hovered ? 1 : 0.88}>
        <path d="M132 22 L117 66 M132 22 L147 66" />
        <circle cx="132" cy="22" r="2.8" fill={c} />
        <path className="nl-sp-dash" d="M119 52 A18 18 0 0 0 145 52" stroke="#67E8F9" strokeWidth="1.2" strokeDasharray="8 4" />
      </g>
      <g stroke="#67E8F9" strokeWidth="1" strokeOpacity="0.78">
        <line x1="94" y1="82" x2="168" y2="82" />
        <polyline points="99,79 94,82 99,85" fill="none" />
        <polyline points="163,79 168,82 163,85" fill="none" />
      </g>
    </svg>
  );
});

CadLabCard.displayName = 'CadLabCard';
export default CadLabCard;
