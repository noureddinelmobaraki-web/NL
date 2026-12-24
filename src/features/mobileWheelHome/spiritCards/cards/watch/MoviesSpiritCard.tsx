import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const MoviesSpiritCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#F59E0B';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? '1' : undefined}>
      <defs>
        <linearGradient id="movies-beam" x1="0" y1=".5" x2="1" y2=".5">
          <stop offset="0%" stopColor={c} stopOpacity=".52" />
          <stop offset="68%" stopColor="#E11D48" stopOpacity=".2" />
          <stop offset="100%" stopColor="#E11D48" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points="22,48 176,10 176,86" fill="url(#movies-beam)" opacity={hovered ? 1 : 0.72} />
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.8}>
        <circle cx="20" cy="48" r="11" fill="none" stroke={c} strokeWidth="1.2" opacity=".48" />
        <circle cx="20" cy="48" r="6" fill="none" stroke="#FFFBEB" strokeWidth="1.2" opacity=".78" />
        <circle cx="20" cy="48" r="2.2" fill={c} />
      </g>
      <g transform="rotate(-8 134 48)">
        <g className="nl-sp-float">
          <rect x="92" y="28" width="80" height="40" rx="3" fill={c} fillOpacity=".07" stroke={c} strokeWidth="1.5" />
          <path d="M92 35h80M92 61h80M118 35v26M146 35v26" stroke="#FFFBEB" strokeWidth=".8" opacity=".52" />
          <path d="M98 30h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zM98 63h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5zm13 0h5v3h-5z" fill={c} opacity=".88" />
        </g>
      </g>
      <g fill="#FFFBEB" opacity={hovered ? 0.7 : 0.36}>
        <circle cx="76" cy="36" r="1.2" />
        <circle cx="104" cy="20" r="1" />
        <circle cx="162" cy="78" r="1.1" />
      </g>
    </svg>
  );
});
MoviesSpiritCard.displayName = 'MoviesSpiritCard';
export default MoviesSpiritCard;
