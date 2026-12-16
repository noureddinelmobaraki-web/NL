import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const PhotosMuseumsSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#C93A1B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <linearGradient id="photos-museums-cone" x1=".5" y1="0" x2=".5" y2="1">
          <stop offset="0%" stopColor="#EAB308" stopOpacity=".44" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points="134,6 96,86 172,86" fill="url(#photos-museums-cone)" opacity={hovered ? 0.95 : 0.68} />
      <path d="M104 84 V44 A30 30 0 0 1 164 44 V84" fill="none" stroke="#F5F1E6" strokeWidth="1.2" opacity=".42" />
      <g className="nl-sp-float" fill="none" stroke="#EAB308" strokeWidth="1.8" strokeLinecap="square">
        <path d="M112 36 V24 H124" />
        <path d="M144 24 H156 V36" />
        <path d="M156 62 V74 H144" />
        <path d="M124 74 H112 V62" />
      </g>
      <g className="nl-sp-spin" style={{ transformOrigin: '134px 49px' }} fill="none" stroke={c} strokeWidth="1.3">
        <circle cx="134" cy="49" r="11" />
        <path d="M134 38 L142 48 M145 49 L135 57 M134 60 L126 50 M123 49 L133 41" opacity=".8" />
      </g>
      <circle className="nl-sp-pulse" cx="134" cy="49" r="3" fill="#FEFCE8" />
    </svg>
  );
});
PhotosMuseumsSpiritCard.displayName = 'PhotosMuseumsSpiritCard';
export default PhotosMuseumsSpiritCard;
