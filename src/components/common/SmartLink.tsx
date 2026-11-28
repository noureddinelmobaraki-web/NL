/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * SmartLink — Real `<a href={...}>` wrapper that preserves SPA instant transitions
 * on normal left-click while enabling native browser multi-tab actions
 * (middle-click, Ctrl+Click, Cmd+Click, Shift+Click, right-click -> "Open link in new tab").
 */

import React, { forwardRef } from 'react';
import { isModifiedClick } from '../../utils/nlRouter';

export interface SmartLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string;
  onNavigate?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export const SmartLink = forwardRef<HTMLAnchorElement, SmartLinkProps>(
  function SmartLink({ href, onNavigate, onClick, children, ...rest }, ref) {
    const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (isModifiedClick(e)) {
        // Allow native browser behavior (new tab, new window, copy link, etc.)
        onClick?.(e);
        return;
      }
      if (onNavigate) {
        e.preventDefault();
        onNavigate(e);
      }
      onClick?.(e);
    };

    return (
      <a ref={ref} href={href} onClick={handleClick} {...rest}>
        {children}
      </a>
    );
  },
);
