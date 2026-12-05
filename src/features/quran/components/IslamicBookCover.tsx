/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 3D-embossed Islamic leather & gold-tooled book cover SVG with corner arabesques,
 * central Shamsa medallion, spine depth, specular sheen, and frosted calligraphic pill.
 */

import React from 'react';
import { motion } from 'framer-motion';

export interface IslamicBookCoverProps {
  layoutId: string;
  titleAr: string;
  subtitleAr?: string;
  coverPrimary: string;
  coverSecondary: string;
  accentGold: string;
  variant?: 'hero' | 'tafsir';
  onClick?: () => void;
  isSelected?: boolean;
}

export const IslamicBookCover: React.FC<IslamicBookCoverProps> = ({
  layoutId,
  titleAr,
  subtitleAr,
  coverPrimary,
  coverSecondary,
  accentGold,
  variant = 'tafsir',
  onClick,
  isSelected = false,
}) => {
  const isHero = variant === 'hero';
  const uid = React.useId().replace(/:/g, '');

  return (
    <motion.button
      type="button"
      layoutId={layoutId}
      onClick={onClick}
      transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
      whileHover={{ y: -8, scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className={`group relative flex flex-col items-center focus:outline-none ${
        isHero ? 'w-52 sm:w-64' : 'w-32 sm:w-40'
      }`}
      aria-label={titleAr}
    >
      {/* 3D Book Volume Container */}
      <div
        className={`relative w-full overflow-hidden rounded-r-md rounded-l-xl shadow-[0_24px_48px_rgba(0,0,0,0.68),0_4px_14px_rgba(0,0,0,0.5)] transition-shadow duration-300 group-hover:shadow-[0_30px_60px_rgba(0,0,0,0.82),0_0_32px_rgba(236,208,132,0.22)] ${
          isSelected ? 'ring-2 ring-amber-300/80' : ''
        }`}
        style={{
          aspectRatio: '3 / 4.2',
          background: `linear-gradient(135deg, ${coverPrimary} 0%, ${coverSecondary} 100%)`,
        }}
      >
        {/* Right-edge Spine (Arabic RTL book spine on right edge) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-4 sm:w-5"
          style={{
            background:
              'linear-gradient(270deg, rgba(0,0,0,0.48) 0%, rgba(255,255,255,0.12) 45%, rgba(0,0,0,0.34) 100%)',
            borderLeft: `1px solid ${accentGold}55`,
          }}
        />

        {/* Gilded Page Block Edge Hint on Left */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 left-0 w-1.5 rounded-l-sm"
          style={{
            background:
              'linear-gradient(90deg, #e7d4a5 0%, #c8a85e 50%, #9b7a30 100%)',
          }}
        />

        {/* Ornamental Islamic Tooing SVG */}
        <svg
          viewBox="0 0 300 420"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fff2c2" />
              <stop offset="45%" stopColor={accentGold} />
              <stop offset="100%" stopColor="#9c7322" />
            </linearGradient>
            <radialGradient id={`sheen-${uid}`} cx="32%" cy="22%" r="72%">
              <stop offset="0%" stopColor="rgba(255,248,220,0.20)" />
              <stop offset="55%" stopColor="rgba(255,255,255,0.03)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.35)" />
            </radialGradient>
          </defs>

          {/* Subtle Leather Specular Sheen */}
          <rect x="0" y="0" width="300" height="420" fill={`url(#sheen-${uid})`} />

          {/* Outer Double Gilded Border Frame */}
          <rect
            x="20"
            y="20"
            width="252"
            height="380"
            rx="8"
            fill="none"
            stroke={`url(#gold-${uid})`}
            strokeWidth="2.5"
            strokeOpacity="0.92"
          />
          <rect
            x="28"
            y="28"
            width="236"
            height="364"
            rx="5"
            fill="none"
            stroke={`url(#gold-${uid})`}
            strokeWidth="1.2"
            strokeOpacity="0.72"
            strokeDasharray="4 3"
          />

          {/* Four Corner Arabesques */}
          {[
            'M 24 56 Q 24 24 56 24 L 44 24 Q 32 32 24 44 Z',
            'M 268 56 Q 268 24 236 24 L 248 24 Q 260 32 268 44 Z',
            'M 24 364 Q 24 396 56 396 L 44 396 Q 32 388 24 376 Z',
            'M 268 364 Q 268 396 236 396 L 248 396 Q 260 388 268 376 Z',
          ].map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill={`url(#gold-${uid})`}
              fillOpacity="0.82"
            />
          ))}

          {/* Top & Bottom Ornamental Finials */}
          <path
            d="M 116 44 Q 146 28 176 44 Q 146 62 116 44 Z"
            fill="none"
            stroke={`url(#gold-${uid})`}
            strokeWidth="1.4"
          />
          <path
            d="M 116 376 Q 146 358 176 376 Q 146 392 116 376 Z"
            fill="none"
            stroke={`url(#gold-${uid})`}
            strokeWidth="1.4"
          />

          {/* Central Octagonal Shamsa Medallion */}
          <g transform="translate(146, 210)">
            <circle
              r="76"
              fill="rgba(0,0,0,0.22)"
              stroke={`url(#gold-${uid})`}
              strokeWidth="2.2"
            />
            <circle
              r="66"
              fill="none"
              stroke={`url(#gold-${uid})`}
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            {/* 8-Point Islamic Star Rub el-Hizb Geometry */}
            <rect
              x="-44"
              y="-44"
              width="88"
              height="88"
              fill="none"
              stroke={`url(#gold-${uid})`}
              strokeWidth="1.4"
              strokeOpacity="0.88"
            />
            <rect
              x="-44"
              y="-44"
              width="88"
              height="88"
              transform="rotate(45)"
              fill="none"
              stroke={`url(#gold-${uid})`}
              strokeWidth="1.4"
              strokeOpacity="0.88"
            />
            <circle
              r="32"
              fill="rgba(0,0,0,0.34)"
              stroke={`url(#gold-${uid})`}
              strokeWidth="1.5"
            />
            <text
              x="0"
              y="7"
              textAnchor="middle"
              fill={accentGold}
              fontSize={isHero ? '22' : '18'}
              className="nl-quran-title-ruqaa"
            >
              {isHero ? 'القرآن' : 'تفسير'}
            </text>
          </g>
        </svg>

        {/* Spine Raised Bands */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-6 right-0 flex w-4 flex-col justify-between sm:w-5"
        >
          {[0, 1, 2, 3].map((band) => (
            <div
              key={band}
              className="h-1.5 w-full opacity-75"
              style={{
                background: `linear-gradient(90deg, transparent, ${accentGold}, transparent)`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Golden Calligraphic Title Pill Below Cover */}
      <div className="mt-3 max-w-full rounded-full border border-amber-200/25 bg-black/55 px-3.5 py-1.5 text-center shadow-lg backdrop-blur-md transition group-hover:border-amber-300/55 group-hover:bg-black/75">
        <div
          className={`nl-quran-title-ruqaa whitespace-nowrap font-bold tracking-wide text-amber-100 ${
            isHero ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
          }`}
        >
          {titleAr}
        </div>
        {subtitleAr && isHero ? (
          <div className="mt-0.5 truncate text-[11px] text-amber-200/75">
            {subtitleAr}
          </div>
        ) : null}
      </div>
    </motion.button>
  );
};
