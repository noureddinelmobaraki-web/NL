import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const AiMusicSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#818CF8';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <radialGradient id="ai-music-glow" cx="72%" cy="48%" r="46%">
          <stop offset="0%" stopColor={c} stopOpacity=".3" />
          <stop offset="60%" stopColor="#2DD4BF" stopOpacity=".14" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ai-music-wave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity=".2" />
          <stop offset="50%" stopColor="#2DD4BF" stopOpacity=".95" />
          <stop offset="100%" stopColor={c} stopOpacity=".9" />
        </linearGradient>
      </defs>
      <ellipse cx="132" cy="48" rx="52" ry="36" fill="url(#ai-music-glow)" />
      <path d="M84 30h90M84 42h90M84 54h90M84 66h90" stroke={c} strokeWidth=".6" opacity=".28" />
      <path className="nl-sp-dash" d="M76 54 Q96 22 118 48 T168 38" fill="none" stroke="url(#ai-music-wave)" strokeWidth="1.7" strokeDasharray="120" />
      <path d="M80 44 Q104 72 128 46 T172 58" fill="none" stroke={c} strokeWidth="1.1" opacity={hovered ? 0.84 : 0.48} />
      <path d="M102 34L124 48L146 28L164 42M124 48L152 62" fill="none" stroke="#2DD4BF" strokeWidth=".9" opacity=".55" />
      <g className="nl-sp-pulse">
        <circle cx="102" cy="34" r="3" fill={c} />
        <circle cx="124" cy="48" r="3.6" fill="#2DD4BF" />
        <circle cx="146" cy="28" r="3" fill="#EEF2FF" />
        <circle cx="152" cy="62" r="2.8" fill={c} />
        <circle cx="164" cy="42" r="3" fill="#2DD4BF" />
        <polygon points="164,14 165.6,18.4 170,20 165.6,21.6 164,26 162.4,21.6 158,20 162.4,18.4" fill="#EEF2FF" />
      </g>
    </svg>
  );
});
AiMusicSpiritCard.displayName = 'AiMusicSpiritCard';
export default AiMusicSpiritCard;
