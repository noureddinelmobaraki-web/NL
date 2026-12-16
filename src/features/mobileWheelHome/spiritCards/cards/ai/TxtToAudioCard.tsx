import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const TxtToAudioCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#34D399' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="txt-to-audio-g" cx="68%" cy="50%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".34" />
        <stop offset="60%" stopColor="#FBBF24" stopOpacity=".18" />
        <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="124" cy="48" rx="56" ry="36" fill="url(#txt-to-audio-g)" />
    <g className="nl-sp-float" fill="#ECFDF5">
      <rect x="76" y="34" width="24" height="3.2" rx="1.6" opacity=".7" />
      <rect x="72" y="45" width="30" height="3.2" rx="1.6" opacity=".9" />
      <rect x="78" y="56" width="20" height="3.2" rx="1.6" opacity=".62" />
    </g>
    <g className="nl-sp-pulse">
      <rect x="112" y="40" width="3.4" height="16" rx="1.7" fill={accent} />
      <rect x="120" y="30" width="3.4" height="36" rx="1.7" fill="#ECFDF5" />
      <rect x="128" y="23" width="3.4" height="50" rx="1.7" fill="#FBBF24" />
      <rect x="136" y="32" width="3.4" height="32" rx="1.7" fill={accent} />
      <rect x="144" y="41" width="3.4" height="14" rx="1.7" fill="#FBBF24" />
    </g>
    <g className="nl-sp-dash" fill="none" strokeLinecap="round">
      <path d="M153 34A18 18 0 0 1 153 62" stroke={accent} strokeWidth="1.5" strokeDasharray="6 4" />
      <path d="M160 26A27 27 0 0 1 160 70" stroke="#FBBF24" strokeWidth="1.3" strokeDasharray="7 5" opacity=".7" />
    </g>
  </svg>
));
TxtToAudioCard.displayName = 'TxtToAudioCard';
export default TxtToAudioCard;
