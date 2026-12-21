/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Scaled-up 3D Matrix Digital Thinking Halo (`#00ff88`) anchored behind & above
 * Elohim's head during `thinking` state (60 digits desktop 10x6, 20 digits mobile 5x4).
 */

import { memo, type CSSProperties } from 'react';

interface MatrixDigitSpec {
  readonly index: number;
  readonly char: '0' | '1';
  readonly style: CSSProperties;
}

const TOTAL_DIGITS = 60;
const DESKTOP_COLS = 10;

const MATRIX_DIGITS: readonly MatrixDigitSpec[] = Array.from({ length: TOTAL_DIGITS }, (_, i) => {
  const col = i % DESKTOP_COLS;
  const centerDist = Math.abs((col - (DESKTOP_COLS - 1) / 2) / ((DESKTOP_COLS - 1) / 2));
  const z = Math.round((1 - centerDist * 1.45) * 105 - ((i * 19) % 55));
  const peak = (0.9 - centerDist * 0.42).toFixed(2);
  const dur = `${(2.1 + ((i * 13) % 14) * 0.1).toFixed(2)}s`;
  const delay = `${(-((i * 23) % 26) * 0.1).toFixed(2)}s`;
  const flick = `${(1.1 + ((i * 17) % 16) * 0.1).toFixed(2)}s`;

  const style = {
    '--z': `${z}px`,
    '--peak-alpha': peak,
    '--dur': dur,
    '--delay': delay,
    '--flick': flick,
  } as CSSProperties;

  return {
    index: i,
    char: (i * 7 + 3) % 2 === 0 ? '1' : '0',
    style,
  };
});

export interface ElohimMatrixThinkingHaloProps {
  active: boolean;
  presenting: boolean;
}

export const ElohimMatrixThinkingHalo = memo(function ElohimMatrixThinkingHalo({
  active,
  presenting,
}: ElohimMatrixThinkingHaloProps) {
  return (
    <div
      className="elohim-matrix-anchor"
      data-active={active ? 'true' : 'false'}
      data-presenting={presenting ? 'true' : 'false'}
      aria-hidden="true"
    >
      <div className="elohim-matrix-loader">
        <div className="elohim-matrix-glow" />
        <div className="elohim-matrix-grid">
          {MATRIX_DIGITS.map((d) => (
            <span key={d.index} className="elohim-matrix-digit" style={d.style}>
              {d.char}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
});
