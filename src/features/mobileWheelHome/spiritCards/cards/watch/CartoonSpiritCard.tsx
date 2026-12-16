import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const CartoonSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#38BDF8';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="cartoon-puff" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={c} stopOpacity=".48" />
          <stop offset="100%" stopColor={c} stopOpacity=".06" />
        </radialGradient>
        <radialGradient id="cartoon-glow" cx="72%" cy="50%" r="46%">
          <stop offset="0%" stopColor="#FACC15" stopOpacity=".24" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="132" cy="50" rx="50" ry="34" fill="url(#cartoon-glow)" />
      <path className="nl-sp-dash" d="M68 78 Q94 34 114 66 Q128 48 144 64" fill="none" stroke="#FACC15" strokeWidth="1.5" strokeDasharray="4 4" strokeLinecap="round" opacity={hovered ? 0.96 : 0.65} />
      <g className="nl-sp-float">
        <path d="M108 62 C98 62 96 48 106 44 C108 30 128 28 134 38 C144 32 162 40 158 54 C166 60 158 72 146 70 L114 70 C108 70 106 66 108 62 Z" fill="url(#cartoon-puff)" stroke={c} strokeWidth="1.6" />
        <ellipse cx="122" cy="54" rx="8" ry="5" fill="#F0F9FF" opacity=".32" />
        <path d="M136 53 Q142 50 147 54" fill="none" stroke="#F0F9FF" strokeWidth="1.2" strokeLinecap="round" opacity=".55" />
      </g>
      <g className="nl-sp-pulse" fill="#FACC15" opacity={hovered ? 1 : 0.8}>
        <polygon points="154,18 157,25 165,24 159,29 162,36 155,32 149,36 151,29 145,25 152,25" />
        <circle cx="94" cy="26" r="4.2" fill={c} opacity=".8" />
        <circle cx="104" cy="20" r="3" fill={c} opacity=".65" />
        <circle cx="113" cy="17" r="2" fill="#FACC15" opacity=".8" />
        <circle cx="166" cy="48" r="2.6" fill="#FACC15" opacity=".7" />
        <circle cx="169" cy="57" r="1.8" fill={c} opacity=".65" />
        <circle cx="96" cy="36" r="2" fill="#F0F9FF" opacity=".55" />
      </g>
    </svg>
  );
});
CartoonSpiritCard.displayName = 'CartoonSpiritCard';
export default CartoonSpiritCard;
