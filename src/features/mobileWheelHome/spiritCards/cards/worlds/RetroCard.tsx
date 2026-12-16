import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const RetroCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#4ADE80' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="retro-g" cx="68%" cy="48%" r="48%">
        <stop offset="0%" stopColor={accent} stopOpacity=".28" />
        <stop offset="56%" stopColor="#F43F5E" stopOpacity=".16" />
        <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="retro-sun" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="55%" stopColor="#FB7185" />
        <stop offset="100%" stopColor="#F43F5E" />
      </linearGradient>
      <clipPath id="retro-clip">
        <rect x="104" y="16" width="44" height="16" />
        <rect x="104" y="34" width="44" height="6" />
        <rect x="104" y="42" width="44" height="5" />
        <rect x="104" y="49" width="44" height="4" />
      </clipPath>
    </defs>
    <ellipse cx="126" cy="48" rx="56" ry="38" fill="url(#retro-g)" />
    <circle cx="126" cy="38" r="19" fill="url(#retro-sun)" clipPath="url(#retro-clip)" className="nl-sp-pulse" />
    <path d="M78 56H174M86 64H166M94 74H158M126 56V82M112 56L90 82M140 56L162 82" fill="none" stroke={accent} strokeOpacity=".64" />
    <path className="nl-sp-dash" d="M84 22V16H90M162 16H168V22M168 74V80H162M90 80H84V74" fill="none" stroke={accent} strokeOpacity=".75" strokeWidth="1.2" strokeDasharray="6 3" />
  </svg>
));
RetroCard.displayName = 'RetroCard';
export default RetroCard;
