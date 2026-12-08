/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Official animated «عين الإله» (Eye of Horus) brand icon backed by `public/Eye of Horus.svg`.
 */

import React from 'react';

export interface GodsEyeIconProps {
  className?: string;
  /** Invert black SVG vector strokes to crisp luminous white on dark glass surfaces (default: true). */
  invert?: boolean;
  alt?: string;
}

export const GodsEyeIcon: React.FC<GodsEyeIconProps> = ({
  className = 'h-5 w-5',
  invert = true,
  alt = 'عين الإله',
}) => {
  return (
    <img
      src="/Eye%20of%20Horus.svg"
      alt={alt}
      draggable={false}
      className={`pointer-events-none inline-block shrink-0 object-contain select-none${
        invert ? ' brightness-0 invert' : ''
      }${className ? ` ${className}` : ''}`}
    />
  );
};

export default GodsEyeIcon;
