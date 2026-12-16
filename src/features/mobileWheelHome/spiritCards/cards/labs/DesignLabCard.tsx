import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const DesignLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#A855F7';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="design-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="180" height="96" fill="url(#design-lab-glow)" />
      <g stroke="#E879F9" strokeWidth="0.85" strokeDasharray="3 3" strokeOpacity="0.55">
        <line x1="92" y1="8" x2="92" y2="88" />
        <line x1="162" y1="8" x2="162" y2="88" />
        <line x1="78" y1="20" x2="174" y2="20" />
        <line x1="78" y1="74" x2="174" y2="74" />
      </g>
      <g fill="none" stroke={c} strokeWidth="1.2">
        <rect x="92" y="20" width="70" height="54" rx="2" fill={c} fillOpacity="0.1" />
        <line x1="135" y1="20" x2="135" y2="74" strokeOpacity="0.65" />
        <line x1="135" y1="47" x2="162" y2="47" strokeOpacity="0.65" />
        <path className="nl-sp-dash" d="M92 74 A43 43 0 0 1 135 20 A27 27 0 0 1 162 47 A16 16 0 0 1 146 63" stroke="#E879F9" strokeWidth="1.35" strokeOpacity="0.9" strokeDasharray="96" />
      </g>
      <g fill="#FAF5FF" stroke={c} strokeWidth="1">
        <rect x="89" y="17" width="6" height="6" rx="1" />
        <rect x="159" y="17" width="6" height="6" rx="1" />
        <rect x="89" y="71" width="6" height="6" rx="1" />
        <rect x="159" y="71" width="6" height="6" rx="1" />
      </g>
      <polygon className="nl-sp-float" points="146,56 146,72 151,67 156,74 159,72 154,65 160,64" fill="#FAF5FF" stroke={c} strokeWidth="0.9" opacity={hovered ? 1 : 0.88} />
    </svg>
  );
});

DesignLabCard.displayName = 'DesignLabCard';
export default DesignLabCard;
