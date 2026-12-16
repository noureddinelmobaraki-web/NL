import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AiImagesCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#4338CA' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="ai-images-g" cx="68%" cy="48%" r="46%">
        <stop offset="0%" stopColor="#38BDF8" stopOpacity=".35" />
        <stop offset="100%" stopColor={accent} stopOpacity="0" />
      </radialGradient>
      <linearGradient id="ai-images-p" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#EEF2FF" />
        <stop offset="50%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor={accent} />
      </linearGradient>
    </defs>
    <ellipse cx="122" cy="48" rx="54" ry="38" fill="url(#ai-images-g)" />
    <path className="nl-sp-dash" d="M126 42L172 22M128 48L176 46M126 54L172 72" fill="none" stroke="#38BDF8" strokeOpacity=".7" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="7 4" />
    <g className="nl-sp-float">
      <polygon points="118,16 140,48 118,80 96,48" fill="url(#ai-images-p)" fillOpacity=".28" stroke="#EEF2FF" strokeOpacity=".8" strokeWidth="1.2" />
      <polygon points="118,16 130,48 118,80" fill="#38BDF8" fillOpacity=".22" />
      <path d="M118 16V80M96 48H140" stroke="#EEF2FF" strokeOpacity=".5" />
    </g>
    <g className="nl-sp-pulse" fill="#EEF2FF">
      <polygon points="150,24 152,29 157,31 152,33 150,38 148,33 143,31 148,29" />
      <polygon points="90,26 92,30 95,31 92,32 90,36 88,32 85,31 88,30" fill="#38BDF8" />
      <circle cx="156" cy="64" r="1.7" fill="#C084FC" />
    </g>
  </svg>
));
AiImagesCard.displayName = 'AiImagesCard';
export default AiImagesCard;
