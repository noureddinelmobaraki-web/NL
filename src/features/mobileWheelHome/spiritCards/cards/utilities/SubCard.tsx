import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const SubCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#FBBF24';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="sub-glow" cx="70%" cy="52%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.3" />
          <stop offset="65%" stopColor="#38BDF8" stopOpacity="0.12" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="180" height="96" fill="url(#sub-glow)" />
      <g className="nl-sp-dash" fill="none" stroke="#38BDF8" strokeWidth="1.15" strokeOpacity="0.7">
        <path d="M84 22 H92 V28 M168 22 H160 V28" />
        <line x1="94" y1="22" x2="158" y2="22" strokeDasharray="3 4" />
      </g>
      <g className="nl-sp-float" fill="#38BDF8" fillOpacity="0.82">
        <rect x="96" y="34" width="3.5" height="12" rx="1.7" />
        <rect x="104" y="29" width="3.5" height="22" rx="1.7" />
        <rect x="112" y="33" width="3.5" height="14" rx="1.7" />
        <rect x="120" y="26" width="3.5" height="28" rx="1.7" fill={c} />
        <rect x="128" y="31" width="3.5" height="18" rx="1.7" />
        <rect x="136" y="35" width="3.5" height="10" rx="1.7" />
        <rect x="144" y="28" width="3.5" height="24" rx="1.7" fill={c} />
        <rect x="152" y="34" width="3.5" height="12" rx="1.7" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.9}>
        <rect x="88" y="62" width="76" height="6.5" rx="3.2" fill={c} fillOpacity="0.85" />
        <rect x="98" y="73" width="56" height="6" rx="3" fill="#FEFCE8" fillOpacity="0.72" />
      </g>
    </svg>
  );
});

SubCard.displayName = 'SubCard';
export default SubCard;
