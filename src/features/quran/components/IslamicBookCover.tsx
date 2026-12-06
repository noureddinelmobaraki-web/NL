/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 3D-embossed Islamic leather & gold-tooled book cover SVG with corner arabesques,
 * central Shamsa medallion, spine depth, specular sheen, and frosted calligraphic pill.
 */

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { getBookCoverUrls } from '../constants/quranBooksCatalog';

export interface IslamicBookCoverProps {
  layoutId: string;
  titleAr: string;
  subtitleAr?: string;
  coverImageFile?: string;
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
  coverImageFile,
  coverPrimary,
  coverSecondary,
  accentGold,
  variant = 'tafsir',
  onClick,
  isSelected = false,
}) => {
  const isHero = variant === 'hero';
  const uid = React.useId().replace(/:/g, '');
  const [coverStage, setCoverStage] = useState<'primary' | 'fallback' | 'svg'>(
    coverImageFile ? 'primary' : 'svg',
  );

  useEffect(() => {
    setCoverStage(coverImageFile ? 'primary' : 'svg');
  }, [coverImageFile]);

  const coverUrls = coverImageFile ? getBookCoverUrls(coverImageFile) : null;
  const coverSrc =
    coverUrls && coverStage === 'primary'
      ? coverUrls.primary
      : coverUrls && coverStage === 'fallback'
        ? coverUrls.fallback
        : null;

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
      {/* 3D Hardcover Book Volume Container */}
      <div
        className={`relative w-full overflow-hidden rounded-r-md rounded-l-xl border border-amber-300/45 shadow-[0_24px_48px_rgba(0,0,0,0.68),0_4px_14px_rgba(0,0,0,0.5)] transition-shadow duration-300 group-hover:border-amber-200/75 group-hover:shadow-[0_30px_60px_rgba(0,0,0,0.82),0_0_32px_rgba(236,208,132,0.28)] ${
          isSelected ? 'ring-2 ring-amber-300/85' : ''
        }`}
        style={{
          aspectRatio: '3 / 4.2',
          background: `linear-gradient(135deg, ${coverPrimary} 0%, ${coverSecondary} 100%)`,
          boxShadow:
            '-4px 0 0 #e6d5ad, -7px 0 10px rgba(0,0,0,0.45), 0 24px 48px rgba(0,0,0,0.68)',
        }}
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={titleAr}
            loading={isHero ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => {
              setCoverStage((prev) =>
                prev === 'primary' ? 'fallback' : 'svg',
              );
            }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          /* Ornamental Islamic Tooling SVG Fallback */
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

            <rect x="0" y="0" width="300" height="420" fill={`url(#sheen-${uid})`} />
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
        )}

        {/* Right-edge Embossed Spine Crease (Arabic RTL book spine on right edge) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-3.5 sm:w-4"
          style={{
            background:
              'linear-gradient(270deg, rgba(0,0,0,0.52) 0%, rgba(255,235,175,0.18) 45%, rgba(0,0,0,0.38) 100%)',
            borderLeft: `1px solid ${accentGold}66`,
          }}
        />

        {/* Gilded Metallic Inner Rim & Page-Edge Highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-r-md rounded-l-xl ring-1 ring-inset ring-amber-200/35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-0 w-1 rounded-l-sm"
          style={{
            background:
              'linear-gradient(90deg, #e7d4a5 0%, #c8a85e 55%, #9b7a30 100%)',
          }}
        />

        {/* Diagonal Subtle Glass Sheen Reflection on Hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-br from-transparent via-amber-100/25 to-transparent opacity-0 transition-all duration-700 group-hover:translate-x-full group-hover:opacity-100"
        />

        {/* Spine Raised Bands */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-6 right-0 flex w-3.5 flex-col justify-between sm:w-4"
        >
          {[0, 1, 2, 3].map((band) => (
            <div
              key={band}
              className="h-1.5 w-full opacity-80"
              style={{
                background: `linear-gradient(90deg, transparent, ${accentGold}, transparent)`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Luminous Gold Calligraphic Title Pill Below Cover */}
      <div className="mt-3 max-w-full rounded-full border border-amber-300/35 bg-black/45 px-3.5 py-1.5 text-center shadow-[0_6px_20px_rgba(0,0,0,0.55),0_0_14px_rgba(245,197,84,0.15)] backdrop-blur-xl transition group-hover:border-amber-300/70 group-hover:bg-black/65">
        <div
          className={`nl-quran-title-ruqaa whitespace-nowrap font-bold tracking-wide text-amber-200 drop-shadow-[0_1px_6px_rgba(245,197,84,0.35)] ${
            isHero ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
          }`}
        >
          {titleAr}
        </div>
        {subtitleAr && isHero ? (
          <div className="mt-0.5 truncate text-[11px] text-amber-100/80">
            {subtitleAr}
          </div>
        ) : null}
      </div>
    </motion.button>
  );
};
