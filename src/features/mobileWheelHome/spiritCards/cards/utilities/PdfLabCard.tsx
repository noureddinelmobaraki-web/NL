import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const PdfLabCard = React.memo<SpiritCardArtworkProps>(({ hovered, accent }) => {
  const c = accent || '#EF4444';
  return (
    <svg viewBox="0 0 180 96" className="nl-spirit-svg" aria-hidden="true" data-hovered={hovered ? 'true' : undefined}>
      <defs>
        <radialGradient id="pdf-lab-glow" cx="72%" cy="50%" r="48%">
          <stop offset="0%" stopColor={c} stopOpacity="0.32" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pdf-lab-folio" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF2F2" stopOpacity="0.2" />
          <stop offset="100%" stopColor={c} stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <rect width="180" height="96" fill="url(#pdf-lab-glow)" />
      <g className="nl-sp-float">
        <path d="M104 14 H144 L158 28 V82 H104 Z" fill="url(#pdf-lab-folio)" stroke={c} strokeWidth="1.25" strokeOpacity="0.82" strokeLinejoin="round" />
        <path d="M144 14 V28 H158" fill="none" stroke="#FCA5A5" strokeWidth="1.2" strokeLinejoin="round" />
        <rect x="112" y="34" width="32" height="5" rx="2" fill={c} fillOpacity="0.52" />
        <line x1="112" y1="46" x2="148" y2="46" stroke="#FEF2F2" strokeWidth="1.1" strokeOpacity="0.45" strokeLinecap="round" />
        <path className="nl-sp-dash" d="M111 62 Q119 52 126 62 T144 58" fill="none" stroke="#FCA5A5" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="48" />
      </g>
      <g className="nl-sp-pulse" opacity={hovered ? 1 : 0.88}>
        <circle cx="152" cy="68" r="10" fill={c} fillOpacity="0.26" stroke="#FCA5A5" strokeWidth="1.15" />
        <circle cx="152" cy="68" r="5.5" fill="none" stroke="#FEF2F2" strokeWidth="0.9" strokeDasharray="2 2" />
        <path d="M148 77 L146 86 L152 82 L158 86 L156 77" fill="none" stroke={c} strokeWidth="1.1" strokeLinejoin="round" />
      </g>
    </svg>
  );
});

PdfLabCard.displayName = 'PdfLabCard';
export default PdfLabCard;
