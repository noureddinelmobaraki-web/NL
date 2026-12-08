/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Official animated «عين الإله» (Eye of Horus) brand icon backed by `public/Eye of Horus.svg`.
 * Smoothly shifts Gold -> Royal Purple -> Obsidian Black -> Pure White via GPU-composited CSS filter
 * while preserving the SVG's built-in 60 FPS SMIL pupil/blinking animation.
 */

import React from 'react';

export interface GodsEyeIconProps {
  className?: string;
  /** Keep legacy invert prop supported when chroma cycling is disabled. */
  invert?: boolean;
  /** Enable 8s continuous Gold -> Purple -> Obsidian -> White chroma shift (default: true). */
  chromaShift?: boolean;
  alt?: string;
}

export const GodsEyeIcon: React.FC<GodsEyeIconProps> = ({
  className = 'h-5 w-5',
  invert = true,
  chromaShift = true,
  alt = 'عين الإله',
}) => {
  const colorClass = chromaShift
    ? 'nl-gods-eye-chroma'
    : invert
      ? 'brightness-0 invert'
      : '';

  return (
    <img
      src="/Eye%20of%20Horus.svg"
      alt={alt}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`pointer-events-none inline-block shrink-0 object-contain select-none${
        colorClass ? ` ${colorClass}` : ''
      }${className ? ` ${className}` : ''}`}
    />
  );
};

export default GodsEyeIcon;
