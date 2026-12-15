/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Targeted unit & render test suite for NL PhotoLab (`/photo-lab`).
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { parseNlLocation, buildNlUrl, VALID_ROUTE_ROOTS } from '../../../utils/nlRouter';
import { PAGES } from '../../../context/pages';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';
import { getSolarActionHref } from '../../../components/launcher/solarRoutes';
import { MOBILE_WHEEL_SLICES } from '../../mobileWheelHome/mobileWheelCatalog';
import { SITE_BACKGROUND_PAGES } from '../../shared/pageBackgroundsClient';
import { ORB_ID_TO_PAGE_ID } from '../../adminCommandCenter/utils/hiddenOrbRouteMap';
import {
  PHOTOLAB_AR_WORDS,
  formatAttributionTxt,
  translateArabicWebQuery,
} from '../utils/photoLabWebUtils';
import { PHOTOLAB_TOOLS } from '../photoLabTypes';
import { PhotoLabPage } from '../PhotoLabPage';

const UNICODE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('NL PhotoLab (/photo-lab) integration & Swiss UI', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/photocraft-assets/index.html')) {
          return new Response(
            JSON.stringify({ ok: false, code: 'photocraft_not_built_yet' }),
            { status: 404, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ ok: true, pages: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    globalThis.fetch = originalFetch;
  });

  it('registers /photo-lab, /photolab, and /photocraft routes in nlRouter', () => {
    expect(VALID_ROUTE_ROOTS).toContain('photo-lab');
    expect(VALID_ROUTE_ROOTS).toContain('photolab');
    expect(VALID_ROUTE_ROOTS).toContain('photocraft');

    expect(parseNlLocation({ pathname: '/photo-lab', search: '', hash: '' }).page).toBe('photoLab');
    expect(parseNlLocation({ pathname: '/photolab/', search: '', hash: '' }).page).toBe('photoLab');
    expect(parseNlLocation({ pathname: '/photocraft', search: '', hash: '' }).page).toBe('photoLab');
    expect(buildNlUrl({ page: 'photoLab' })).toBe('/photo-lab');
  });

  it('registers PhotoLab across Pages, Solar Launcher, Mobile Wheel, Admin, and Site Backgrounds', () => {
    expect(PAGES.photoLab).toBeDefined();
    expect(PAGES.photoLab.id).toBe('photoLab');

    const solarOrb = SOLAR_ORBS.find((orb) => orb.id === 'photo-lab');
    expect(solarOrb).toBeDefined();
    expect(solarOrb?.tethers).toContain('ai-tools');
    expect(solarOrb?.tethers).toContain('browser-tools');
    expect(getSolarActionHref({ kind: 'open', handler: 'openPhotoLab' })).toBe('/photo-lab');

    const labsSlice = MOBILE_WHEEL_SLICES.find((slice) => slice.id === 'labs');
    expect(labsSlice?.items.some((item) => item.id === 'photo-lab')).toBe(true);

    expect(SITE_BACKGROUND_PAGES.some((page) => page.id === 'photo-lab')).toBe(true);
    expect(ORB_ID_TO_PAGE_ID['photo-lab']).toBe('photoLab');
  });

  it('translates Arabic web queries using the 90+ word dictionary and formats attribution files', () => {
    expect(Object.keys(PHOTOLAB_AR_WORDS).length).toBeGreaterThanOrEqual(90);

    const coffeeNature = translateArabicWebQuery('قهوة طبيعة');
    expect(coffeeNature.didTranslate).toBe(true);
    expect(coffeeNature.translated).toBe('coffee nature');

    const definiteArticle = translateArabicWebQuery('القطة');
    expect(definiteArticle.didTranslate).toBe(true);
    expect(definiteArticle.translated).toBe('cat');

    const english = translateArabicWebQuery('swiss architecture');
    expect(english.didTranslate).toBe(false);
    expect(english.translated).toBe('swiss architecture');

    const attribution = formatAttributionTxt({
      title: 'Bauhaus Grid',
      creator: 'Studio Artist',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
      source: 'https://openverse.org/image/123',
      provider: 'Openverse',
    });
    expect(attribution).toContain('Title: Bauhaus Grid');
    expect(attribution).toContain('Creator: Studio Artist');
    expect(attribution).toContain('License: CC BY 4.0');
    expect(attribution).toContain('Source URL: https://openverse.org/image/123');
  });

  it('renders PhotoLabPage with Swiss skin, all 7 AI tools, MIT/Apache-2.0 credits, and zero Unicode emojis', async () => {
    const { container, getByLabelText } = render(React.createElement(PhotoLabPage));

    const skinRoot = container.querySelector('[data-nl-skin="swiss-minimalism"]');
    expect(skinRoot).not.toBeNull();

    for (const tool of PHOTOLAB_TOOLS) {
      const btn = container.querySelector(`[data-tool-id="${tool.id}"]`);
      expect(btn, `Expected AI tool tab "${tool.id}" to render`).not.toBeNull();
    }

    await waitFor(() => {
      expect(container.textContent).toContain('Build PhotoCraft Web');
    });

    expect(UNICODE_EMOJI_RE.test(container.textContent || '')).toBe(false);

    // Open Info Modal and verify MIT / Apache-2.0 attribution and clean branding
    fireEvent.click(getByLabelText('Credits and License Info'));
    const modalText = container.textContent || '';
    expect(modalText).toContain('storytold/photocraft');
    expect(modalText).toContain('MIT');
    expect(modalText).toContain('Apache-2.0');
    expect(modalText.toLowerCase()).not.toContain('higgsfield');
    expect(modalText.toLowerCase()).not.toContain('arabianaischool-logo');
    expect(UNICODE_EMOJI_RE.test(modalText)).toBe(false);
  });
});
