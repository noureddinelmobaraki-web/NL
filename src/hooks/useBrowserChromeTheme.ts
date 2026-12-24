/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dynamically synchronizes mobile browser chrome (Android Chrome/Brave/Edge/Samsung
 * Internet, iOS Safari 15-18 & Safari 26+ edge sampling, PWA standalone) via
 * <meta name="theme-color"> (single authoritative unscoped tag), <meta name="color-scheme">,
 * and html/body background-color without touching CSP-hash-locked inline scripts.
 */

import { useEffect } from 'react';
import type { LiquidMode } from '../context/AppContext';

export interface BrowserChromeThemeSpec {
  readonly themeColor: string;
  readonly backgroundColor: string;
  readonly colorScheme: 'dark' | 'light';
}

const DEFAULT_OBSIDIAN: BrowserChromeThemeSpec = {
  themeColor: '#06070c',
  backgroundColor: '#06070c',
  colorScheme: 'dark',
};

const WHEEL_OBSIDIAN: BrowserChromeThemeSpec = {
  themeColor: '#050507',
  backgroundColor: '#050507',
  colorScheme: 'dark',
};

const ELOHIM_SANCTUM: BrowserChromeThemeSpec = {
  themeColor: '#050508',
  backgroundColor: '#050508',
  colorScheme: 'dark',
};

const WORLD_CHROME_THEMES: Readonly<Record<string, BrowserChromeThemeSpec>> = {
  elohim: ELOHIM_SANCTUM,
  welcome: WHEEL_OBSIDIAN,
  home: { themeColor: '#180206', backgroundColor: '#180206', colorScheme: 'dark' },
  noir: WHEEL_OBSIDIAN,
  earth: ELOHIM_SANCTUM,
};

export function resolveBrowserChromeTheme(
  activePageKey: string,
  options?: { showElohimEntry?: boolean; isSeriesOpen?: boolean; liquidGlassMode?: LiquidMode },
): BrowserChromeThemeSpec {
  if (options?.showElohimEntry) {
    return WORLD_CHROME_THEMES.elohim;
  }
  return WORLD_CHROME_THEMES[activePageKey] ?? DEFAULT_OBSIDIAN;
}

function upsertThemeColorMeta(color: string): void {
  const existing = Array.from(
    document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
  );
  let primary = existing[0];
  if (!primary) {
    primary = document.createElement('meta');
    primary.setAttribute('name', 'theme-color');
    document.head.appendChild(primary);
  }
  if (primary.hasAttribute('media')) {
    primary.removeAttribute('media');
  }
  if (primary.getAttribute('content') !== color) {
    primary.setAttribute('content', color);
  }
  for (let i = 1; i < existing.length; i += 1) {
    existing[i].remove();
  }
}

function upsertColorSchemeMeta(scheme: 'dark' | 'light'): void {
  let el = document.head.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', 'color-scheme');
    document.head.appendChild(el);
  }
  if (el.getAttribute('content') !== scheme) {
    el.setAttribute('content', scheme);
  }
}

export function useBrowserChromeTheme(
  activePageKey: string,
  options?: { showElohimEntry?: boolean; isSeriesOpen?: boolean; liquidGlassMode?: LiquidMode },
): void {
  const showElohimEntry = Boolean(options?.showElohimEntry);
  const isSeriesOpen = Boolean(options?.isSeriesOpen);
  const liquidGlassMode = options?.liquidGlassMode;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const spec = resolveBrowserChromeTheme(activePageKey, {
      showElohimEntry,
      isSeriesOpen,
      liquidGlassMode,
    });

    upsertThemeColorMeta(spec.themeColor);
    upsertColorSchemeMeta(spec.colorScheme);

    const html = document.documentElement;
    if (html.style.backgroundColor !== spec.backgroundColor) {
      html.style.backgroundColor = spec.backgroundColor;
    }
    if (html.style.colorScheme !== spec.colorScheme) {
      html.style.colorScheme = spec.colorScheme;
    }
    if (document.body && document.body.style.backgroundColor !== spec.backgroundColor) {
      document.body.style.backgroundColor = spec.backgroundColor;
    }
  }, [activePageKey, showElohimEntry, isSeriesOpen, liquidGlassMode]);
}
