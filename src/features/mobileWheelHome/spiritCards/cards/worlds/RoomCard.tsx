import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const RoomCard: React.FC<SpiritCardArtworkProps> = React.memo(
  ({ hovered, accent = '#FB7185' }) => (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
      <defs>
        <radialGradient id="room-glow" cx="68%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.32" />
          <stop offset="56%" stopColor={accent} stopOpacity="0.2" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="room-cone" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="124" cy="48" rx="56" ry="38" fill="url(#room-glow)" />
      <polygon points="128,10 92,82 164,82" fill="url(#room-cone)" className="nl-sp-pulse" />
      <polygon
        points="92,28 160,18 160,72 92,82"
        fill={accent}
        fillOpacity="0.12"
        stroke="#FFF1F2"
        strokeOpacity="0.36"
        strokeWidth="1.1"
      />
      <g className="nl-sp-float" fill="#FFF1F2" fillOpacity="0.12" stroke="#FFF1F2" strokeOpacity="0.78" strokeWidth="1.1">
        <polygon points="102,38 118,35.6 118,56 102,58.4" />
        <polygon points="123,32 141,29.4 141,54 123,56.6" fill="#FBBF24" fillOpacity="0.18" stroke="#FBBF24" />
        <polygon points="145,35 156,33.4 156,49 145,50.6" />
      </g>
      <circle cx="128" cy="11" r="2.6" fill="#FBBF24" className="nl-sp-pulse" />
    </svg>
  ),
);
RoomCard.displayName = 'RoomCard';
export default RoomCard;
