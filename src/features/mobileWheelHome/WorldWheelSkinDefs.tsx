/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure-vector SVG <defs> patterns rendered inside <svg className="mwh-wheel-svg">
 * so active painterly wheel wedges display crisp coded miniature previews of each
 * redesigned page skin with 0 KB raster fetches and 100% CSP safety.
 */

import { memo } from 'react';
import { WORLD_SKIN_META, resolveSliceSkin, type WorldSkinPreviewId } from './worldSkinPreviews';

export interface WorldWheelSkinDefsProps {
  activeSkinId?: string;
}

function resolveActivePatternSkin(activeSkinId?: string): WorldSkinPreviewId | null {
  if (!activeSkinId) return null;
  if (activeSkinId in WORLD_SKIN_META) {
    return activeSkinId as WorldSkinPreviewId;
  }
  return resolveSliceSkin(activeSkinId);
}

export const WorldWheelSkinDefs = memo(function WorldWheelSkinDefs({
  activeSkinId,
}: WorldWheelSkinDefsProps) {
  const onlySkin = resolveActivePatternSkin(activeSkinId);
  const show = (skin: WorldSkinPreviewId) => onlySkin === null || onlySkin === skin;

  return (
    <defs>
      {/* 1. Crystal Light Prism Glass (AI Studio / /ai-images/) */}
      {show('prism-crystal') && (
        <>
          <linearGradient id="mwh-prism-beam-a" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.34" />
            <stop offset="50%" stopColor="#a78bfa" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#f9a8d4" stopOpacity="0.32" />
          </linearGradient>
          <pattern
            id="mwh-skin-pat-prism-crystal"
            width="56"
            height="56"
            patternUnits="userSpaceOnUse"
          >
            <rect width="56" height="56" fill="#f7f9ff" />
            {/* Optical calibration reticle grid */}
            <path
              d="M 14 0 L 14 56 M 28 0 L 28 56 M 42 0 L 42 56 M 0 14 L 56 14 M 0 28 L 56 28 M 0 42 L 56 42"
              stroke="#0f172a"
              strokeOpacity="0.06"
              strokeWidth="0.7"
            />
            {/* Diagonal iridescent prism ribbons */}
            <polygon points="-8,26 26,-8 40,-8 -8,40" fill="url(#mwh-prism-beam-a)" />
            <polygon points="16,64 64,16 64,30 30,64" fill="url(#mwh-prism-beam-a)" />
            <polygon points="0,46 46,0 53,0 0,53" fill="#67e8f9" fillOpacity="0.18" />
            {/* Crisp white specular facet lines */}
            <line x1="0" y1="22" x2="22" y2="0" stroke="#ffffff" strokeWidth="1.4" strokeOpacity="0.92" />
            <line x1="20" y1="56" x2="56" y2="20" stroke="#ffffff" strokeWidth="1.2" strokeOpacity="0.88" />
            <circle cx="28" cy="28" r="2.2" fill="none" stroke="#4f46e5" strokeOpacity="0.28" strokeWidth="0.9" />
          </pattern>
        </>
      )}

      {/* 2. Tactical Editorial Neo-Brutalism (AI Chat / /chat/) */}
      {show('neobrutal-tactical') && (
        <pattern
          id="mwh-skin-pat-neobrutal-tactical"
          width="48"
          height="48"
          patternUnits="userSpaceOnUse"
        >
          <rect width="48" height="48" fill="#faf9f5" />
          {/* 12px drafting dot-matrix */}
          <circle cx="6" cy="6" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="18" cy="6" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="30" cy="6" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="42" cy="6" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="6" cy="18" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="18" cy="18" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="30" cy="18" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="42" cy="18" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="6" cy="30" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="18" cy="30" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="30" cy="30" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="42" cy="30" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="6" cy="42" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="18" cy="42" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="30" cy="42" r="1.05" fill="#111111" fillOpacity="0.2" />
          <circle cx="42" cy="42" r="1.05" fill="#111111" fillOpacity="0.2" />
          {/* Tactical electric lime & mint Neo-Brutalist accent blocks */}
          <rect x="7" y="7" width="14" height="8" fill="#111111" fillOpacity="0.85" />
          <rect x="5" y="5" width="14" height="8" fill="#e8ff3b" stroke="#111111" strokeWidth="1.4" />
          <rect x="29" y="29" width="13" height="9" fill="#111111" fillOpacity="0.85" />
          <rect x="27" y="27" width="13" height="9" fill="#a7f3d0" stroke="#111111" strokeWidth="1.4" />
          {/* Drafting crosshair */}
          <path d="M 34 8 L 34 14 M 31 11 L 37 11" stroke="#111111" strokeWidth="1.1" strokeOpacity="0.55" />
        </pattern>
      )}

      {/* 3. Gallery Zine / Museum Poster Neo-Brutalism (Art Hub / /art/) */}
      {show('neobrutal-gallery') && (
        <pattern
          id="mwh-skin-pat-neobrutal-gallery"
          width="54"
          height="54"
          patternUnits="userSpaceOnUse"
        >
          <rect width="54" height="54" fill="#f5f1e6" />
          {/* Fine architectural gallery grid */}
          <path
            d="M 27 0 L 27 54 M 0 27 L 54 27"
            stroke="#111111"
            strokeOpacity="0.1"
            strokeWidth="0.9"
          />
          {/* Bauhaus / Museum poster vermilion block */}
          <rect x="4" y="4" width="16" height="14" fill="#ff5a36" stroke="#111111" strokeWidth="1.5" />
          {/* Cobalt vertical exhibition stripe */}
          <rect x="34" y="28" width="14" height="18" fill="#2563eb" fillOpacity="0.82" stroke="#111111" strokeWidth="1.5" />
          {/* Acid yellow placard tag */}
          <rect x="26" y="8" width="18" height="7" fill="#ffd23f" stroke="#111111" strokeWidth="1.3" />
          {/* Subtle halftone ink dots */}
          <circle cx="10" cy="34" r="1.4" fill="#111111" fillOpacity="0.32" />
          <circle cx="16" cy="34" r="1.4" fill="#111111" fillOpacity="0.32" />
          <circle cx="10" cy="40" r="1.4" fill="#111111" fillOpacity="0.32" />
          <circle cx="16" cy="40" r="1.4" fill="#111111" fillOpacity="0.32" />
          <circle cx="22" cy="40" r="1.4" fill="#111111" fillOpacity="0.32" />
        </pattern>
      )}

      {/* 4. Minimal-Retro Hybrid (Read & Magazines / /magazines/) */}
      {show('minimal-retro') && (
        <pattern
          id="mwh-skin-pat-minimal-retro"
          width="52"
          height="52"
          patternUnits="userSpaceOnUse"
        >
          <rect width="52" height="52" fill="#f4f1ea" />
          {/* Swiss editorial column & baseline hairlines */}
          <path
            d="M 13 0 L 13 52 M 26 0 L 26 52 M 39 0 L 39 52 M 0 26 L 52 26"
            stroke="#1d232a"
            strokeOpacity="0.11"
            strokeWidth="0.8"
          />
          {/* Vintage vermilion registration masthead bar */}
          <rect x="0" y="0" width="52" height="3.2" fill="#d94b2b" fillOpacity="0.85" />
          {/* Archival forest teal index ticks */}
          <rect x="5" y="10" width="14" height="2.4" fill="#1f6b5c" fillOpacity="0.72" />
          <rect x="5" y="15" width="9" height="1.6" fill="#1d232a" fillOpacity="0.28" />
          <rect x="30" y="33" width="16" height="2.4" fill="#1f6b5c" fillOpacity="0.72" />
          <rect x="30" y="38" width="11" height="1.6" fill="#d94b2b" fillOpacity="0.55" />
          <circle cx="44" cy="12" r="2.2" fill="#d94b2b" fillOpacity="0.75" />
        </pattern>
      )}

      {/* 5. Cassette Futurism Retro Hardware (Tools & Converter / /converter/) */}
      {show('cassette-retro') && (
        <pattern
          id="mwh-skin-pat-cassette-retro"
          width="56"
          height="56"
          patternUnits="userSpaceOnUse"
        >
          <rect width="56" height="56" fill="#e6e2d8" />
          {/* Machined calibration hairline grid */}
          <path
            d="M 14 0 L 14 56 M 28 0 L 28 56 M 42 0 L 42 56 M 0 28 L 56 28"
            stroke="#1c1b18"
            strokeOpacity="0.09"
            strokeWidth="0.75"
          />
          {/* Signal Vermilion hardware registration stripe */}
          <rect x="0" y="0" width="56" height="3.2" fill="#b53508" fillOpacity="0.9" />
          {/* Recessed VFD phosphor monitor mini-window */}
          <rect
            x="6"
            y="9"
            width="24"
            height="11"
            rx="1.5"
            fill="#19201b"
            stroke="#6e685c"
            strokeWidth="1"
          />
          <rect x="9" y="13" width="12" height="2" rx="0.5" fill="#5ce6a0" fillOpacity="0.9" />
          <rect x="23" y="13" width="4" height="2" rx="0.5" fill="#f5a623" fillOpacity="0.88" />
          {/* Twin cassette spool rings */}
          <circle cx="14" cy="40" r="6" fill="#d8d3c6" stroke="#6e685c" strokeWidth="1" />
          <circle cx="14" cy="40" r="2.2" fill="#1c1b18" fillOpacity="0.72" />
          <circle cx="38" cy="40" r="6" fill="#d8d3c6" stroke="#6e685c" strokeWidth="1" />
          <circle cx="38" cy="40" r="2.2" fill="#1c1b18" fillOpacity="0.72" />
          {/* Ruler calibration ticks */}
          <path
            d="M 36 12 L 36 17 M 40 14 L 40 17 M 44 12 L 44 17 M 48 14 L 48 17 M 52 12 L 52 17"
            stroke="#59544b"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
        </pattern>
      )}

      {/* 6. Y2K Chrome Signal Mesh (Listen & Music Battle / /music-battle/) */}
      {show('y2k-chrome') && (
        <>
          <linearGradient id="mwh-y2k-chrome-metal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e8edf2" />
            <stop offset="52%" stopColor="#d4dde7" />
            <stop offset="100%" stopColor="#bdc8d6" />
          </linearGradient>
          <pattern
            id="mwh-skin-pat-y2k-chrome"
            width="56"
            height="56"
            patternUnits="userSpaceOnUse"
          >
            <rect width="56" height="56" fill="url(#mwh-y2k-chrome-metal)" />
            {/* Signal mesh schematic hairlines & crosshairs */}
            <path
              d="M 28 0 L 28 56 M 0 28 L 56 28"
              stroke="#8c9fb4"
              strokeOpacity="0.28"
              strokeWidth="0.75"
            />
            <path
              d="M 24 28 L 32 28 M 28 24 L 28 32"
              stroke="#8c9fb4"
              strokeOpacity="0.75"
              strokeWidth="0.9"
            />
            {/* Recessed cobalt LCD module with cyan highlight bar */}
            <rect
              x="6"
              y="8"
              width="24"
              height="11"
              rx="2.5"
              fill="#21394e"
              stroke="#8c9fb4"
              strokeWidth="0.9"
            />
            <rect x="9" y="12" width="14" height="2.2" rx="1" fill="#66c5e0" fillOpacity="0.92" />
            <rect x="25" y="12" width="2.4" height="2.2" rx="0.8" fill="#e5f4fa" fillOpacity="0.9" />
            {/* Subtle orbital ring */}
            <ellipse
              cx="40"
              cy="40"
              rx="11"
              ry="5.5"
              transform="rotate(-22 40 40)"
              fill="none"
              stroke="#20627a"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
            <circle cx="40" cy="40" r="2.2" fill="#20627a" fillOpacity="0.65" />
          </pattern>
        </>
      )}

      {/* 7. Bossa Nova Lounge (Watch & Anime / /anime/) */}
      {show('bossa-nova') && (
        <pattern
          id="mwh-skin-pat-bossa-nova"
          width="56"
          height="56"
          patternUnits="userSpaceOnUse"
        >
          <rect width="56" height="56" fill="#1B2838" />
          {/* Concentric Copacabana sun / vinyl arcs */}
          <circle cx="28" cy="28" r="24" fill="none" stroke="#2E6B8A" strokeOpacity="0.38" strokeWidth="0.85" />
          <circle cx="28" cy="28" r="18" fill="none" stroke="#D4A574" strokeOpacity="0.42" strokeWidth="0.85" />
          <circle cx="28" cy="28" r="12" fill="none" stroke="#D4A574" strokeOpacity="0.58" strokeWidth="0.9" />
          <circle cx="28" cy="28" r="3.4" fill="#E8735A" fillOpacity="0.9" />
          {/* Horizontal acoustic guitar wave line */}
          <path
            d="M 0 46 Q 14 41 28 46 T 56 46"
            fill="none"
            stroke="#D4A574"
            strokeOpacity="0.55"
            strokeWidth="0.9"
          />
        </pattern>
      )}

      {/* 8. Editorial Default (Pages Not Yet Redesigned) */}
      {show('editorial-default') && (
        <pattern
          id="mwh-skin-pat-editorial-default"
          width="36"
          height="36"
          patternUnits="userSpaceOnUse"
        >
          <rect width="36" height="36" fill="#f6f4ef" />
          <path
            d="M 0 18 L 36 18 M 18 0 L 18 36"
            stroke="#0f172a"
            strokeOpacity="0.045"
            strokeWidth="0.7"
          />
          <circle cx="18" cy="18" r="0.85" fill="#0f172a" fillOpacity="0.08" />
        </pattern>
      )}
    </defs>
  );
});
