/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PrismChromeSvg — Lightweight inline SVG optical chrome for Crystal Light Prism Glass.
 * Zero external assets, 100% CSP-safe, zero Unicode emojis.
 */

import React from 'react';

export interface PrismApertureEmblemProps {
  className?: string;
}

/**
 * Faceted crystal prism emblem with subtle cyan-violet-amber optical refraction facets
 * for the AI Images Studio Header icon badge.
 */
export const PrismApertureEmblem: React.FC<PrismApertureEmblemProps> = ({
  className = 'h-6 w-6',
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="nlPrismLeftFacet" x1="4" y1="6" x2="16" y2="27" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.88" />
        <stop offset="100%" stopColor="#0284c7" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="nlPrismRightFacet" x1="16" y1="5" x2="28" y2="27" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.92" />
        <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.88" />
        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.72" />
      </linearGradient>
      <linearGradient id="nlPrismCoreFacet" x1="10" y1="12" x2="22" y2="25" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.78" />
      </linearGradient>
    </defs>
    {/* Outer crystal diamond-prism silhouette */}
    <polygon
      points="16,3 28,24 16,29 4,24"
      fill="rgba(255,255,255,0.72)"
      stroke="#0f172a"
      strokeWidth="1.25"
      strokeLinejoin="round"
    />
    {/* Left cyan refraction facet */}
    <polygon points="16,3 4,24 16,20.5" fill="url(#nlPrismLeftFacet)" fillOpacity="0.72" />
    {/* Right violet-amber refraction facet */}
    <polygon points="16,3 28,24 16,20.5" fill="url(#nlPrismRightFacet)" fillOpacity="0.72" />
    {/* Lower crystal base dispersion facet */}
    <polygon points="4,24 16,20.5 28,24 16,29" fill="url(#nlPrismCoreFacet)" />
    {/* Inner luminous aperture facet */}
    <polygon
      points="16,9.5 21.2,19 16,21.5 10.8,19"
      fill="#ffffff"
      fillOpacity="0.88"
      stroke="#0284c7"
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {/* Crisp specular ridge line */}
    <line x1="16" y1="3" x2="16" y2="29" stroke="#ffffff" strokeOpacity="0.78" strokeWidth="0.9" />
  </svg>
);

export interface PrismCornerReticlesProps {
  className?: string;
}

/**
 * Delicate hairline optical viewfinder corner marks (10px silver-cyan L-brackets)
 * for generated image gallery frames and preview lightboxes.
 */
export const PrismCornerReticles: React.FC<PrismCornerReticlesProps> = ({
  className = '',
}) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute inset-2 z-10 block ${className}`.trim()}
  >
    {/* Top-Right */}
    <svg
      viewBox="0 0 12 12"
      className="absolute top-0 right-0 h-2.5 w-2.5 text-sky-600/65"
      fill="none"
    >
      <path d="M1 1.5H10.5V11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    </svg>
    {/* Top-Left */}
    <svg
      viewBox="0 0 12 12"
      className="absolute top-0 left-0 h-2.5 w-2.5 text-sky-600/65"
      fill="none"
    >
      <path d="M11 1.5H1.5V11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    </svg>
    {/* Bottom-Right */}
    <svg
      viewBox="0 0 12 12"
      className="absolute bottom-0 right-0 h-2.5 w-2.5 text-violet-600/55"
      fill="none"
    >
      <path d="M1 10.5H10.5V1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    </svg>
    {/* Bottom-Left */}
    <svg
      viewBox="0 0 12 12"
      className="absolute bottom-0 left-0 h-2.5 w-2.5 text-violet-600/55"
      fill="none"
    >
      <path d="M11 10.5H1.5V1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
    </svg>
  </span>
);
