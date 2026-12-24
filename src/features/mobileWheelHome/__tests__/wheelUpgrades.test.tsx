/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { createRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { SpiritCardFrame } from '../spiritCards/SpiritCardFrame';
import { resolveWheelDestinationHref } from '../wheelDestinationLink';
import {
  resolveBrowserChromeTheme,
  useBrowserChromeTheme,
} from '../../../hooks/useBrowserChromeTheme';
import type { MobileWheelItem } from '../mobileWheelCatalog';

const SAMPLE_ITEM: MobileWheelItem = {
  id: 'movies',
  label: 'Movies & Series',
  sub: 'Cinema & Shows',
  route: '/movies',
  handler: 'openMovies',
  icon: 'popcorn',
};

function ChromeThemeHarness({ pageKey, elohim }: { pageKey: string; elohim?: boolean }) {
  useBrowserChromeTheme(pageKey, { showElohimEntry: elohim });
  return null;
}

describe('World Wheel v3 Upgrades (Multi-Tab Cards, Arrow Removal & Browser Chrome Theme)', () => {
  beforeEach(() => {
    document.head
      .querySelectorAll('meta[name="theme-color"], meta[name="color-scheme"]')
      .forEach((n) => n.remove());
  });

  afterEach(() => {
    cleanup();
  });

  it('renders SpiritCardFrame as semantic <a href> with zero hover arrow and supports SPA left-click + native modifier clicks', () => {
    const onLaunch = vi.fn();
    const onWarm = vi.fn();
    const ref = createRef<HTMLAnchorElement>();

    const { container } = render(
      <SpiritCardFrame
        ref={ref}
        item={SAMPLE_ITEM}
        sliceId="watch"
        index={0}
        isDesktop
        hovered={false}
        dimmed={false}
        onLaunch={onLaunch}
        onWarm={onWarm}
      />,
    );

    const anchor = container.querySelector('a[data-spirit-id="movies"]') as HTMLAnchorElement | null;
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toBe(resolveWheelDestinationHref('/movies'));
    expect(container.querySelector('.mwh-spirit-launch-cue')).toBeNull();
    expect(ref.current).toBe(anchor);

    // Plain left-click triggers SPA launch
    fireEvent.click(anchor!, { button: 0 });
    expect(onLaunch).toHaveBeenCalledTimes(1);

    // Ctrl+Click / Cmd+Click / Middle-Click bypasses SPA launch for native new-tab
    fireEvent.click(anchor!, { button: 0, ctrlKey: true });
    fireEvent.click(anchor!, { button: 0, metaKey: true });
    fireEvent.click(anchor!, { button: 1 });
    expect(onLaunch).toHaveBeenCalledTimes(1);
  });

  it('synchronizes a single authoritative theme-color meta, color-scheme, and html/body backgrounds', () => {
    const { rerender } = render(<ChromeThemeHarness pageKey="welcome" />);
    const metas = Array.from(
      document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    );
    expect(metas.length).toBe(1);
    expect(metas[0]?.getAttribute('content')).toBe('#050507');
    expect(metas[0]?.hasAttribute('media')).toBe(false);
    expect(document.head.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe(
      'dark',
    );
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(resolveBrowserChromeTheme('home').themeColor).toBe('#180206');

    rerender(<ChromeThemeHarness pageKey="welcome" elohim />);
    const elohimMetas = Array.from(
      document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    );
    expect(elohimMetas.length).toBe(1);
    expect(elohimMetas[0]?.getAttribute('content')).toBe('#050508');
  });
});
