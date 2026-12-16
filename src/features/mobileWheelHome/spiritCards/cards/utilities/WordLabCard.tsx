import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const WordLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#3B82F6';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="word-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="word-lab-rule" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.15" />
          <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.72" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#word-lab-glow)" />
      <g stroke={c} strokeWidth="0.8" strokeOpacity="0.28">
        <line x1="86" y1="26" x2="168" y2="26" />
        <line x1="86" y1="42" x2="168" y2="42" />
        <line x1="86" y1="58" x2="168" y2="58" />
        <line x1="86" y1="74" x2="168" y2="74" />
      </g>
      <path d="M90 42 L99 18 L108 42 M93 34 H105" fill="none" stroke="#93C5FD" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.85" />
      <g fill="url(#word-lab-rule)">
        <rect x="115" y="20" width="48" height="4.5" rx="2.2" />
        <rect x="115" y="36" width="40" height="4.5" rx="2.2" />
        <rect x="90" y="52" width="68" height="4.5" rx="2.2" />
        <rect x="90" y="68" width="44" height="4.5" rx="2.2" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.88} stroke="#EFF6FF" strokeLinecap="round">
        <line x1="140" y1="60" x2="140" y2="78" strokeWidth="1.7" />
        <line x1="136" y1="60" x2="144" y2="60" strokeWidth="1.2" />
        <line x1="136" y1="78" x2="144" y2="78" strokeWidth="1.2" />
      </g>
    </svg>
  );
});

WordLabCard.displayName = 'WordLabCard';
export default WordLabCard;
