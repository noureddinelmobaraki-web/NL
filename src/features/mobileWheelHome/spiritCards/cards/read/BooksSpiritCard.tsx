import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const BooksSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#D97706';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="books-glow" cx="74%" cy="50%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".28" />
          <stop offset="65%" stopColor="#DC2626" stopOpacity=".12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="books-page" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity=".85" />
          <stop offset="100%" stopColor={c} stopOpacity=".25" />
        </linearGradient>
      </defs>
      <ellipse cx="136" cy="48" rx="48" ry="34" fill="url(#books-glow)" />
      <g className="nl-sp-float" fill="none" strokeLinecap="round">
        <path d="M102 72 Q132 58 168 68" stroke={c} strokeWidth="1.2" opacity=".45" />
        <path d="M98 62 Q132 46 170 58" stroke={c} strokeWidth="1.4" opacity=".7" />
        <path d="M94 52 Q132 34 172 48 L172 24 Q134 12 96 30 Z" fill="url(#books-page)" fillOpacity=".2" stroke={c} strokeWidth="1.5" />
        <line x1="108" y1="36" x2="146" y2="28" stroke="#FFFBEB" strokeWidth=".9" opacity=".55" />
        <line x1="108" y1="43" x2="140" y2="36" stroke="#FFFBEB" strokeWidth=".9" opacity=".4" />
      </g>
      <g className="nl-sp-pulse">
        <path d="M148 20 L158 22 L158 78 L153 72 L148 78 Z" fill="#DC2626" opacity={hovered ? 1 : 0.86} />
        <line x1="153" y1="21" x2="153" y2="68" stroke="#FCA5A5" strokeWidth=".8" opacity=".6" />
      </g>
    </svg>
  );
});
BooksSpiritCard.displayName = 'BooksSpiritCard';
export default BooksSpiritCard;
