import React from 'react';

export interface BossaAcousticDividerProps {
  className?: string;
}

/**
 * Delicate 12px horizontal brass/gold acoustic guitar sound-wave divider
 * framing Bossa Nova Lounge catalog shelves.
 */
export const BossaAcousticDivider: React.FC<BossaAcousticDividerProps> = ({
  className = '',
}) => (
  <svg
    viewBox="0 0 240 12"
    height="12"
    fill="none"
    aria-hidden="true"
    className={`bn-acoustic-divider shrink-0 ${className}`.trim()}
  >
    <line
      x1="0"
      y1="6"
      x2="68"
      y2="6"
      stroke="#D4A574"
      strokeOpacity="0.34"
      strokeWidth="1"
    />
    <path
      d="M 68 6 C 78 6, 82 2, 92 6 C 102 10, 108 2, 120 6 C 132 10, 138 2, 148 6 C 158 10, 162 6, 172 6"
      stroke="#D4A574"
      strokeOpacity="0.82"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
    <circle cx="120" cy="6" r="2" fill="#E8735A" />
    <line
      x1="172"
      y1="6"
      x2="240"
      y2="6"
      stroke="#D4A574"
      strokeOpacity="0.34"
      strokeWidth="1"
    />
  </svg>
);

export interface CopacabanaSunEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Geometric 1958 mid-century Copacabana sunburst & vinyl groove emblem
 * (brass stroke #D4A574 with warm Coral Sunset #E8735A focal dot).
 */
export const CopacabanaSunEmblem: React.FC<CopacabanaSunEmblemProps> = ({
  size = 28,
  className = '',
}) => (
  <svg
    viewBox="0 0 32 32"
    width={size}
    height={size}
    fill="none"
    aria-hidden="true"
    className={`bn-sun-emblem shrink-0 ${className}`.trim()}
  >
    <circle cx="16" cy="16" r="14" stroke="#D4A574" strokeOpacity="0.45" strokeWidth="1" />
    <circle cx="16" cy="16" r="10" stroke="#2E6B8A" strokeOpacity="0.72" strokeWidth="1" />
    <circle cx="16" cy="16" r="6.2" stroke="#D4A574" strokeOpacity="0.88" strokeWidth="1.1" />
    {Array.from({ length: 8 }, (_, idx) => {
      const deg = idx * 45;
      return (
        <line
          key={`ray-${deg}`}
          x1="16"
          y1="2.5"
          x2="16"
          y2="5.2"
          stroke="#D4A574"
          strokeOpacity="0.75"
          strokeWidth="1.1"
          strokeLinecap="round"
          transform={`rotate(${deg} 16 16)`}
        />
      );
    })}
    <circle cx="16" cy="16" r="2.5" fill="#E8735A" />
  </svg>
);

export interface BrassRatingMedallionProps {
  rating: number | string;
  className?: string;
}

/**
 * Warm brushed-brass rating medallion displaying score numerals in JetBrains Mono.
 */
export const BrassRatingMedallion: React.FC<BrassRatingMedallionProps> = ({
  rating,
  className = '',
}) => (
  <span
    className={`bn-rating-medallion inline-flex items-center gap-1 rounded-full border border-[#D4A574]/60 bg-[#1B2838]/90 px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#FFF8E7] ${className}`.trim()}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-[#E8735A]" aria-hidden="true" />
    <span>{typeof rating === 'number' ? rating.toFixed(1) : rating}</span>
  </span>
);
