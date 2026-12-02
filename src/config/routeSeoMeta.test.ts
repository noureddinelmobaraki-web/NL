import { describe, it, expect } from 'vitest';
import {
  PUBLIC_ROUTE_SLUGS,
  ROUTE_SEO_META,
  SITE_DOMAIN,
  resolveActiveSeoKey,
} from './routeSeoMeta';
import { parseNlLocation, buildNlUrl, VALID_ROUTE_ROOTS } from '../utils/nlRouter';

describe('routeSeoMeta', () => {
  it('defines complete SEO metadata for home and all 29 public routes', () => {
    expect(PUBLIC_ROUTE_SLUGS).toHaveLength(29);
    expect(ROUTE_SEO_META.home.canonical).toBe(`${SITE_DOMAIN}/`);
    expect(ROUTE_SEO_META.home.title.length).toBeGreaterThan(20);
    expect(ROUTE_SEO_META.home.description.length).toBeGreaterThan(80);

    for (const slug of PUBLIC_ROUTE_SLUGS) {
      const entry = ROUTE_SEO_META[slug];
      expect(entry, `Missing SEO metadata for ${slug}`).toBeDefined();
      expect(entry.slug).toBe(slug);
      expect(entry.canonical).toBe(`${SITE_DOMAIN}/${slug}/`);
      expect(entry.title.length).toBeGreaterThan(20);
      expect(entry.description.length).toBeGreaterThan(70);
    }
  });

  it('resolves active overlay keys to the matching canonical route key', () => {
    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'bgRe',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/NL/bg-re/',
      }),
    ).toBe('bg-re');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'cinema',
        isSeriesOpen: true,
        liquidGlassMode: 'orbs',
        pathname: '/NL/series/',
      }),
    ).toBe('series');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'liquidGlass',
        isSeriesOpen: false,
        liquidGlassMode: 'sun',
        pathname: '/NL/albums/',
      }),
    ).toBe('albums');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'portrait',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/NL/about/',
      }),
    ).toBe('about');
  });

  it('supports clean /NL/about/ and /NL/song/<slug>/ parsing in nlRouter', () => {
    expect(VALID_ROUTE_ROOTS).toContain('about');
    expect(VALID_ROUTE_ROOTS).toContain('song');

    const aboutRoute = parseNlLocation({ pathname: '/NL/about/', search: '', hash: '' });
    expect(aboutRoute.page).toBe('portrait');
    expect(aboutRoute.isAboutAlias).toBe(true);
    expect(buildNlUrl(aboutRoute)).toMatch(/\/about$/);

    const songRoute = parseNlLocation({ pathname: '/NL/song/captcha/', search: '', hash: '' });
    expect(songRoute.page).toBe('music');
    expect(songRoute.songSlug).toBe('captcha');
    expect(buildNlUrl(songRoute)).toMatch(/\/song\/captcha\/$/);
  });
});
