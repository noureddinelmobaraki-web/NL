import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

/**
 * Retro Windows 95 miniature window + stem waveform SVG artwork for `/vocal-remover`.
 * Zero Unicode emojis; pure crisp vector geometry.
 */
export const VocalRemoverCard: React.FC<SpiritCardArtworkProps> = React.memo(
  ({ hovered, accent = '#008080' }) => (
    <svg
      viewBox="0 0 180 96"
      className="nl-spirit-svg"
      data-hovered={hovered ? 'true' : 'false'}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="vocal-remover-g" cx="65%" cy="50%" r="48%">
          <stop offset="0%" stopColor={accent} stopOpacity=".42" />
          <stop offset="60%" stopColor="#1084D0" stopOpacity=".22" />
          <stop offset="100%" stopColor="#000080" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vocal-remover-titlebar" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#000080" />
          <stop offset="100%" stopColor="#1084D0" />
        </linearGradient>
      </defs>

      <ellipse cx="118" cy="48" rx="60" ry="38" fill="url(#vocal-remover-g)" />

      {/* Miniature Retro Win95 Audio Window */}
      <g transform="translate(76 16)">
        <rect x="0" y="0" width="88" height="62" fill="#C0C0C0" stroke="#FFFFFF" strokeWidth="1.2" />
        <path d="M88 0V62H0" fill="none" stroke="#404040" strokeWidth="1.4" />
        {/* Classic Navy -> Royal Blue Titlebar */}
        <rect x="2" y="2" width="84" height="11" fill="url(#vocal-remover-titlebar)" />
        <rect x="76" y="4" width="7" height="7" fill="#C0C0C0" stroke="#404040" strokeWidth="0.7" />
        {/* Inset Oscilloscope Screen */}
        <rect x="5" y="17" width="78" height="28" fill="#0E1418" stroke="#808080" strokeWidth="1" />
        {/* Separated Vocal vs Instrumental Waveforms */}
        <path
          className="nl-sp-dash"
          d="M9 26 L16 20 L23 30 L31 22 L39 29 L47 21 L56 28 L65 23 L74 27 L79 25"
          fill="none"
          stroke="#00E676"
          strokeWidth="1.5"
          strokeDasharray="12 3"
        />
        <path
          d="M9 37 L18 34 L27 40 L37 35 L48 39 L59 35 L69 39 L79 36"
          fill="none"
          stroke="#38BDF8"
          strokeOpacity=".85"
          strokeWidth="1.3"
        />
        {/* Segmented Win95 Progress Blocks */}
        <rect x="5" y="49" width="78" height="8" fill="#FFFFFF" stroke="#808080" strokeWidth="1" />
        <g className="nl-sp-pulse" fill="#000080">
          <rect x="7" y="51" width="7" height="4" />
          <rect x="16" y="51" width="7" height="4" />
          <rect x="25" y="51" width="7" height="4" />
          <rect x="34" y="51" width="7" height="4" />
          <rect x="43" y="51" width="7" height="4" />
          <rect x="52" y="51" width="7" height="4" />
        </g>
      </g>
    </svg>
  ),
);
VocalRemoverCard.displayName = 'VocalRemoverCard';
export default VocalRemoverCard;
