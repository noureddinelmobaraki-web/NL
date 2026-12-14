import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CRAFT_APP_BY_CRAFT_SLUG,
  CRAFT_APP_BY_PAGE_ID,
  CRAFT_APP_BY_SLUG,
  CRAFT_SUITE_APPS,
} from '../craftSuiteRegistry';
import { CraftLabPage } from '../CraftLabPage';
import { getCraftAppIframeUrl, probeCraftApp } from '../services/craftSuiteService';
import { PAGES } from '../../../context/pages';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';
import { SITE_BACKGROUND_PAGES } from '../../shared/pageBackgroundsClient';
import { ORB_ID_TO_PAGE_ID, isPageBlockedByHiddenOrbs } from '../../adminCommandCenter/utils/hiddenOrbRouteMap';
import { ALLOWED_PAGE_ENTRIES, resolveCanonicalPageTarget } from '../../agentControl/pageRegistry';
import { NOTCH_VISUAL_META } from '../../../components/notch/notch.constants';
import { PUBLIC_ROUTE_SLUGS } from '../../../config/routeSeoMeta';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';

const EMOJI_RE = /\p{Extended_Pictographic}/u;

describe('NL Craft Suite integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('registers all 11 Craft Suite labs with unique IDs and zero Unicode emojis', () => {
    expect(CRAFT_SUITE_APPS).toHaveLength(11);

    const pageIds = new Set(CRAFT_SUITE_APPS.map((a) => a.pageId));
    const slugs = new Set(CRAFT_SUITE_APPS.map((a) => a.slug));
    const craftSlugs = new Set(CRAFT_SUITE_APPS.map((a) => a.craftSlug));
    const handlers = new Set(CRAFT_SUITE_APPS.map((a) => a.openHandler));

    expect(pageIds.size).toBe(11);
    expect(slugs.size).toBe(11);
    expect(craftSlugs.size).toBe(11);
    expect(handlers.size).toBe(11);

    for (const app of CRAFT_SUITE_APPS) {
      expect(CRAFT_APP_BY_PAGE_ID[app.pageId]).toBe(app);
      expect(CRAFT_APP_BY_SLUG[app.slug]).toBe(app);
      expect(CRAFT_APP_BY_CRAFT_SLUG[app.craftSlug]).toBe(app);

      const stringsToCheck = [
        app.label,
        app.labelAr,
        app.subtitle,
        app.subtitleAr,
        app.seoTitle,
        app.seoDescription,
        ...app.aliases,
      ];
      for (const text of stringsToCheck) {
        expect(EMOJI_RE.test(text), `Unexpected emoji in ${app.slug}: ${text}`).toBe(false);
      }
    }
  });

  it('wires all 11 Craft Labs across Pages, Solar Orbs, Backgrounds, Admin, Agent, Notch, and SEO', () => {
    const solarOrbIds = new Set(SOLAR_ORBS.map((o) => o.id));
    const bgPageIds = new Set(SITE_BACKGROUND_PAGES.map((p) => p.id));
    const agentPages = new Set(ALLOWED_PAGE_ENTRIES.map((e) => e.page));
    const seoSlugs = new Set<string>(PUBLIC_ROUTE_SLUGS);

    for (const app of CRAFT_SUITE_APPS) {
      expect(PAGES[app.pageId], `Missing PAGES entry for ${app.pageId}`).toBeDefined();
      expect(solarOrbIds.has(app.orbId), `Missing Solar orb for ${app.orbId}`).toBe(true);
      expect(bgPageIds.has(app.slug), `Missing SITE_BACKGROUND_PAGES entry for ${app.slug}`).toBe(true);
      expect(ORB_ID_TO_PAGE_ID[app.orbId], `Missing ORB_ID_TO_PAGE_ID for ${app.orbId}`).toBe(app.pageId);
      expect(agentPages.has(app.pageId), `Missing ALLOWED_PAGE_ENTRIES for ${app.pageId}`).toBe(true);
      expect(NOTCH_VISUAL_META[app.pageId], `Missing NOTCH_VISUAL_META for ${app.pageId}`).toBeDefined();
      expect(seoSlugs.has(app.slug), `Missing PUBLIC_ROUTE_SLUGS entry for ${app.slug}`).toBe(true);

      // Admin hidden-orb gate matches both canonical pageId and slug
      expect(isPageBlockedByHiddenOrbs(app.pageId, [app.orbId])).toBe(true);
      expect(isPageBlockedByHiddenOrbs(app.slug, [app.orbId])).toBe(true);

      // Agent resolver finds every Craft Lab by slug and craft engine name
      expect(resolveCanonicalPageTarget(app.slug)?.page).toBe(app.pageId);
      expect(resolveCanonicalPageTarget(app.craftSlug)?.page).toBe(app.pageId);
    }
  });

  it('removes legacy vidEdit, audioEdit, and design pages while keeping PhotoLab, Converter, and BG RE intact', () => {
    const pageKeys = Object.keys(PAGES);
    expect(pageKeys).not.toContain('vidEdit');
    expect(pageKeys).not.toContain('audioEdit');
    expect(pageKeys).not.toContain('design');

    expect(pageKeys).toContain('photoLab');
    expect(pageKeys).toContain('converter');
    expect(pageKeys).toContain('bgRe');

    const solarOrbIds = new Set(SOLAR_ORBS.map((o) => o.id));
    expect(solarOrbIds.has('vid-edit')).toBe(false);
    expect(solarOrbIds.has('audio-edit')).toBe(false);
    expect(solarOrbIds.has('design')).toBe(false);

    expect(solarOrbIds.has('photo-lab')).toBe(true);
    expect(solarOrbIds.has('converter')).toBe(true);
    expect(solarOrbIds.has('bg-re')).toBe(true);
  });

  it('supports backward-compatible redirects for /vid-edit, /audio-edit, and /design plus all 11 Craft routes', () => {
    expect(parseNlLocation({ pathname: '/vid-edit', search: '', hash: '' }).page).toBe('videoLab');
    expect(parseNlLocation({ pathname: '/audio-edit', search: '', hash: '' }).page).toBe('audioLab');
    expect(parseNlLocation({ pathname: '/design', search: '', hash: '' }).page).toBe('designLab');

    expect(buildNlUrl({ page: 'videoLab' })).toBe('/video-lab');
    expect(buildNlUrl({ page: 'audioLab' })).toBe('/audio-lab');
    expect(buildNlUrl({ page: 'designLab' })).toBe('/design-lab');

    for (const app of CRAFT_SUITE_APPS) {
      expect(parseNlLocation({ pathname: app.route, search: '', hash: '' }).page).toBe(app.pageId);
      expect(parseNlLocation({ pathname: `/${app.craftSlug}`, search: '', hash: '' }).page).toBe(app.pageId);
      expect(buildNlUrl({ page: app.pageId })).toBe(app.route);
    }
  });

  it('builds iframe URLs, probes status cleanly, and renders CraftLabPage without throwing', async () => {
    expect(getCraftAppIframeUrl('filmcraft', 'auto')).toMatch(/\/craft-assets\/filmcraft\/index\.html$/);
    expect(getCraftAppIframeUrl('filmcraft', 'webgl')).toMatch(/\/craft-assets\/filmcraft\/index\.html\?webgl$/);
    expect(getCraftAppIframeUrl('filmcraft', 'cpu')).toMatch(/\/craft-assets\/filmcraft\/index\.html\?cpu$/);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html>', { status: 200 }),
    );
    expect(await probeCraftApp('filmcraft')).toBe('ready');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Not found', { status: 404 }),
    );
    expect(await probeCraftApp('filmcraft')).toBe('not_synced');

    const markup = renderToStaticMarkup(React.createElement(CraftLabPage, { appId: 'videoLab' }));
    expect(markup).toContain('data-nl-craft-lab="video-lab"');
    expect(markup).toContain('VideoLab');
    expect(markup).toContain('filmcraft');
  });
});
