import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const QuranSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#D4AF37';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="quran-glow" cx="74%" cy="52%" r="44%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#10B981" stopOpacity=".14" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="quran-arch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity=".95" />
          <stop offset="100%" stopColor="#10B981" stopOpacity=".45" />
        </linearGradient>
      </defs>
      <ellipse cx="134" cy="52" rx="46" ry="36" fill="url(#quran-glow)" />
      <path className="nl-sp-dash" d="M102 86 L102 46 C102 28 118 20 134 10 C150 20 166 28 166 46 L166 86" fill="none" stroke="url(#quran-arch)" strokeWidth="1.6" strokeDasharray="190" />
      <path d="M108 86 L108 48 C108 33 121 26 134 18 C147 26 160 33 160 48 L160 86" fill="none" stroke="#10B981" strokeWidth=".9" opacity={hovered ? 0.82 : 0.48} />
      <g className="nl-sp-spin" style={{ transformOrigin: '134px 52px' }}>
        <rect x="122" y="40" width="24" height="24" fill="none" stroke={c} strokeWidth="1.3" opacity=".9" />
        <rect x="122" y="40" width="24" height="24" fill="none" stroke={c} strokeWidth="1.3" transform="rotate(45 134 52)" opacity=".9" />
        <circle cx="134" cy="52" r="5" fill="none" stroke="#FEFCE8" strokeWidth="1" opacity=".8" />
      </g>
      <g className="nl-sp-pulse" fill={c} opacity={hovered ? 1 : 0.72}>
        <circle cx="134" cy="52" r="2" fill="#FEFCE8" />
        <circle cx="134" cy="10" r="2" />
        <circle cx="102" cy="84" r="1.6" fill="#10B981" />
        <circle cx="166" cy="84" r="1.6" fill="#10B981" />
      </g>
    </svg>
  );
});
QuranSpiritCard.displayName = 'QuranSpiritCard';
export default QuranSpiritCard;
