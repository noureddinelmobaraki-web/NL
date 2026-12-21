/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Volumetric Crown Mist Canopy, Desktop Lateral Atmospheric Veils, and Mobile
 * Multi-Layer Cloud Deck. Dissolves top-of-head and disappearing edges into
 * living fog when Elohim scales up during media presentation.
 */

import { memo } from 'react';

export interface ElohimCrownMistCanopyProps {
  presenting: boolean;
}

export const ElohimCrownMistCanopy = memo(function ElohimCrownMistCanopy({
  presenting,
}: ElohimCrownMistCanopyProps) {
  const flag = presenting ? 'true' : 'false';

  return (
    <>
      <svg
        width="0"
        height="0"
        className="elohim-svg-defs"
        aria-hidden="true"
      >
        <defs>
          <filter id="elohimVolumetricFogFilter" x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011 0.026"
              numOctaves={4}
              seed={11}
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="2.2" result="softNoise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="softNoise"
              scale={34}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <div className="elohim-edge-mist-lateral" data-presenting={flag} aria-hidden="true" />
      <div className="elohim-edge-blur-veil" data-presenting={flag} aria-hidden="true" />

      <div className="elohim-crown-mist-canopy" data-presenting={flag} aria-hidden="true">
        <div className="elohim-crown-blur-curtain" />
        <div className="elohim-crown-turbulence-veil" />
        <div className="elohim-crown-plume elohim-crown-plume--a" />
        <div className="elohim-crown-plume elohim-crown-plume--b" />
      </div>

      <div className="elohim-cloud-deck" data-presenting={flag} aria-hidden="true">
        <div className="elohim-cloud-layer elohim-cloud-layer--back" />
        <div className="elohim-cloud-layer elohim-cloud-layer--mid" />
        <div className="elohim-cloud-layer elohim-cloud-layer--front" />
        <div className="elohim-cloud-upglow" />
      </div>
    </>
  );
});
