import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const VideoLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F97316';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="video-lab-glow" cx="70%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="video-lab-clip" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FDBA74" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#video-lab-glow)" />
      <path d="M76 22H172M76 42H172M76 62H172" stroke={c} strokeOpacity="0.25" strokeWidth="0.8" />
      <rect x="82" y="25" width="44" height="13" rx="3.5" fill="url(#video-lab-clip)" stroke={c} strokeOpacity="0.7" />
      <rect x="130" y="25" width="38" height="13" rx="3.5" fill={c} fillOpacity="0.28" stroke="#FDBA74" strokeWidth="0.9" strokeOpacity="0.65" />
      <rect x="94" y="45" width="66" height="13" rx="3.5" fill={c} fillOpacity="0.2" stroke={c} strokeOpacity="0.6" />
      <path className="nl-sp-dash" d="M80 73l8-5 6 8 7-10 7 9 8-6 8 8 8-12 8 9 8-7 8 9 10-6" fill="none" stroke="#FDBA74" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.82" strokeDasharray="110" />
      <g className="nl-sp-float" opacity={hovered ? 1 : 0.88}>
        <polygon points="122,12 132,12 127,20" fill="#FFF7ED" />
        <line x1="127" y1="18" x2="127" y2="84" stroke="#FFF7ED" strokeWidth="1.4" />
        <circle cx="127" cy="51" r="2.6" fill={c} stroke="#FFF7ED" strokeWidth="0.9" />
      </g>
    </svg>
  );
});

VideoLabCard.displayName = 'VideoLabCard';
export default VideoLabCard;
