import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const SheetLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#10B981';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="sheet-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sheet-lab-grid" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity="0.12" />
          <stop offset="55%" stopColor="#6EE7B7" stopOpacity="0.55" />
          <stop offset="100%" stopColor={c} stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#sheet-lab-glow)" />
      <g stroke="url(#sheet-lab-grid)" strokeWidth="0.95">
        <line x1="84" y1="22" x2="168" y2="22" />
        <line x1="84" y1="38" x2="168" y2="38" />
        <line x1="84" y1="54" x2="168" y2="54" />
        <line x1="84" y1="70" x2="168" y2="70" />
        <line x1="96" y1="16" x2="96" y2="78" />
        <line x1="120" y1="16" x2="120" y2="78" />
        <line x1="144" y1="16" x2="144" y2="78" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.85}>
        <rect x="120" y="38" width="24" height="16" fill={c} fillOpacity="0.28" stroke="#6EE7B7" strokeWidth="1.2" />
        <rect x="141.5" y="51.5" width="4" height="4" fill="#ECFDF5" />
      </g>
      <path className="nl-sp-dash" d="M84 68 L104 58 L118 62 L134 40 L148 44 L164 22" fill="none" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="110" />
      <circle className="nl-sp-float" cx="164" cy="22" r="3.2" fill="#ECFDF5" stroke={c} strokeWidth="1.2" />
    </svg>
  );
});

SheetLabCard.displayName = 'SheetLabCard';
export default SheetLabCard;
