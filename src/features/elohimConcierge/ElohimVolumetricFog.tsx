/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * V6.0 Submerged volumetric fog renderer for ElohimConciergeScreen.
 * Outputs back (z-index: 1) and front (z-index: 4) canvases directly
 * inside main[data-nl-skin="elohim-sanctum"] (zero UI buttons).
 */

import { memo, useRef } from 'react';
import type { ElohimStageState } from './elohimTypes';
import { useElohimFogWebGL } from './useElohimFogWebGL';
import { usePrefersReducedMotion } from './useElohimRigIdleLoops';

export interface ElohimVolumetricFogProps {
  stageState: ElohimStageState;
  hasCustomBackdrop?: boolean;
}

export const ElohimVolumetricFog = memo(function ElohimVolumetricFog({
  stageState,
  hasCustomBackdrop = false,
}: ElohimVolumetricFogProps) {
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const { webglActive } = useElohimFogWebGL({
    backCanvasRef,
    frontCanvasRef,
    stageState,
    hasCustomBackdrop,
    prefersReducedMotion,
  });

  if (!webglActive) {
    return (
      <div
        className="elohim-fog-fallback"
        data-state={stageState}
        data-has-media={hasCustomBackdrop ? 'true' : 'false'}
        aria-hidden="true"
      />
    );
  }

  return (
    <>
      <canvas
        id="fogBackCanvas"
        ref={backCanvasRef}
        className="elohim-fog-back"
        data-state={stageState}
        data-has-media={hasCustomBackdrop ? 'true' : 'false'}
        aria-hidden="true"
      />
      <canvas
        id="fogFrontCanvas"
        ref={frontCanvasRef}
        className="elohim-fog-front"
        data-state={stageState}
        aria-hidden="true"
      />
    </>
  );
});
