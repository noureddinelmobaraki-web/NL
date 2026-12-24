/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure multi-tab anchor resolution and click-interception helpers for World Wheel
 * destination cards (Spirit Constellation, Mobile Arc Grid, All Worlds, Search).
 */

import type { MouseEvent } from 'react';
import { getBasePath, isModifiedClick } from '../../utils/nlRouter';

/**
 * Resolves an internal NL destination route (e.g. "/movies") into a safe
 * deployment-aware href ("/movies" on Cloudflare Pages, "/NL/movies" on GitHub Pages).
 */
export function resolveWheelDestinationHref(route: string): string {
  const trimmed = route.trim();
  if (!trimmed || trimmed.startsWith('//') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return `${getBasePath()}/`;
  }
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base = getBasePath();
  return `${base}${normalized}`;
}

/**
 * Returns true when the browser should perform native link navigation
 * (middle-click, Ctrl/Cmd+Click, Shift+Click, Alt+Click) instead of SPA hijack.
 */
export function isNativeMultiTabClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return isModifiedClick(e);
}
