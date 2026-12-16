import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const RadioSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F59E0B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="radio-glow" cx="76%" cy="46%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#34D399" stopOpacity=".14" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="radio-dial" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity=".15" />
          <stop offset="55%" stopColor={c} stopOpacity=".95" />
          <stop offset="100%" stopColor="#34D399" stopOpacity=".8" />
        </linearGradient>
      </defs>
      <ellipse cx="136" cy="48" rx="48" ry="34" fill="url(#radio-glow)" />
      <g stroke="url(#radio-dial)" strokeLinecap="round">
        <line x1="76" y1="68" x2="168" y2="68" strokeWidth="1.3" />
        <path d="M82 64v8m8-6v4m8-8v10m8-6v4m8-6v4m8-8v10m8-6v4m8-6v4m8-8v10m8-6v4m8-6v4" strokeWidth="1.1" opacity=".82" />
      </g>
      <g className="nl-sp-float">
        <line x1="122" y1="54" x2="122" y2="80" stroke="#FFFBEB" strokeWidth="2" strokeLinecap="round" />
        <circle cx="122" cy="53" r="2.6" fill={c} />
      </g>
      <path d="M148 54 L154 24 L160 54 M150 44 L158 44" fill="none" stroke={c} strokeWidth="1.3" strokeLinejoin="round" />
      <g className="nl-sp-dash" fill="none" stroke="#34D399" strokeLinecap="round" strokeDasharray="32" opacity={hovered ? 0.95 : 0.68}>
        <path d="M145 20 A12 12 0 0 1 163 20" strokeWidth="1.3" />
        <path d="M139 14 A20 20 0 0 1 169 14" strokeWidth="1.1" opacity=".7" />
        <path d="M133 9 A28 28 0 0 1 175 9" strokeWidth=".9" opacity=".42" />
      </g>
      <circle className="nl-sp-pulse" cx="154" cy="23" r="2.4" fill="#34D399" />
    </svg>
  );
});
RadioSpiritCard.displayName = 'RadioSpiritCard';
export default RadioSpiritCard;
