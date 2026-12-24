/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dynamically synchronizes mobile browser chrome (Android Chrome/Brave/Edge/Samsung
 * Internet, iOS Safari 15-18 & Safari 26+ edge sampling, PWA standalone) via
 * <meta name="theme-color"> (dual light/dark + base tags), <meta name="color-scheme">,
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

const THEME_COLOR_MEDIA_VALUES = [
  '(prefers-color-scheme: light)',
  '(prefers-color-scheme: dark)',
] as const;

export function resolveBrowserChromeTheme(
  activePageKey: string,
  options?: { showElohimEntry?: boolean; isSeriesOpen?: boolean; liquidGlassMode?: LiquidMode },
): BrowserChromeThemeSpec {
  if (options?.showElohimEntry) {
    return WORLD_CHROME_THEMES.elohim;
  }
  return WORLD_CHROME_THEMES[activePageKey] ?? DEFAULT_OBSIDIAN;
}

function upsertThemeColorMetas(color: string): void {
  const existing = Array.from(
    document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
  );

  // Keep both media-scoped tags synced so Android Chromium in Light Mode
  // never ignores a dark-only theme-color tag.
  for (const media of THEME_COLOR_MEDIA_VALUES) {
    let tag = existing.find((el) => el.getAttribute('media') === media);
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', 'theme-color');
      tag.setAttribute('media', media);
      document.head.appendChild(tag);
    }
    if (tag.getAttribute('content') !== color) {
      tag.setAttribute('content', color);
    }
  }

  // Keep a single unscoped fallback tag synced for legacy browsers and iOS Safari 15-18.
  const unscoped = existing.filter((el) => !el.hasAttribute('media'));
  if (unscoped.length === 0) {
    const fallback = document.createElement('meta');
    fallback.setAttribute('name', 'theme-color');
    fallback.setAttribute('content', color);
    document.head.appendChild(fallback);
  } else {
    unscoped.forEach((el, idx) => {
      if (idx === 0) {
        if (el.getAttribute('content') !== color) {
          el.setAttribute('content', color);
        }
      } else {
        el.remove();
      }
    });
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

    upsertThemeColorMetas(spec.themeColor);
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
