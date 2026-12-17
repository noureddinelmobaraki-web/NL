import { describe, it, expect } from 'vitest';
import {
  PUBLIC_ROUTE_SLUGS,
  ROUTE_SEO_META,
  SITE_DOMAIN,
  resolveActiveSeoKey,
} from './routeSeoMeta';
import { parseNlLocation, buildNlUrl, VALID_ROUTE_ROOTS } from '../utils/nlRouter';

describe('routeSeoMeta', () => {
  it('defines complete SEO metadata for home and all 50 public routes', () => {
    expect(SITE_DOMAIN).toBe('https://noureddinelmobaraki.pages.dev');
    expect(PUBLIC_ROUTE_SLUGS).toHaveLength(50);
    expect(PUBLIC_ROUTE_SLUGS).toContain('vocal-remover');
    expect(PUBLIC_ROUTE_SLUGS).toContain('photo-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('video-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('audio-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('design-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('motion-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('vector-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('pdf-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('deck-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('sheet-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('word-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('cad-lab');
    expect(PUBLIC_ROUTE_SLUGS).toContain('3d-lab');
    expect(PUBLIC_ROUTE_SLUGS).not.toContain('vid-edit');
    expect(PUBLIC_ROUTE_SLUGS).not.toContain('audio-edit');
    expect(PUBLIC_ROUTE_SLUGS).not.toContain('design');
    expect(PUBLIC_ROUTE_SLUGS).toContain('quran');
    expect(PUBLIC_ROUTE_SLUGS).toContain('manga');
    expect(PUBLIC_ROUTE_SLUGS).toContain('radio');
    expect(PUBLIC_ROUTE_SLUGS).toContain('music-battle');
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
        pathname: '/bg-re/',
      }),
    ).toBe('bg-re');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'photoLab',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/photo-lab/',
      }),
    ).toBe('photo-lab');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'videoLab',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/video-lab/',
      }),
    ).toBe('video-lab');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'threeDLab',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/3d-lab/',
      }),
    ).toBe('3d-lab');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'cinema',
        isSeriesOpen: true,
        liquidGlassMode: 'orbs',
        pathname: '/series/',
      }),
    ).toBe('series');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'liquidGlass',
        isSeriesOpen: false,
        liquidGlassMode: 'sun',
        pathname: '/albums/',
      }),
    ).toBe('albums');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'vocalRemover',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/vocal-remover/',
      }),
    ).toBe('vocal-remover');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'portrait',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/about/',
      }),
    ).toBe('about');
  });

  it('supports clean /about/ and /song/<slug>/ parsing in nlRouter plus legacy /NL/ stripping', () => {
    expect(VALID_ROUTE_ROOTS).toContain('about');
    expect(VALID_ROUTE_ROOTS).toContain('song');

    const aboutRoute = parseNlLocation({ pathname: '/about/', search: '', hash: '' });
    expect(aboutRoute.page).toBe('portrait');
    expect(aboutRoute.isAboutAlias).toBe(true);
    expect(buildNlUrl(aboutRoute)).toBe('/about');

    const songRoute = parseNlLocation({ pathname: '/song/captcha/', search: '', hash: '' });
    expect(songRoute.page).toBe('music');
    expect(songRoute.songSlug).toBe('captcha');
    expect(buildNlUrl(songRoute)).toBe('/song/captcha/');

    // Backward-compatible stripping of legacy /NL/ subpath URLs
    const legacyAbout = parseNlLocation({ pathname: '/NL/about/', search: '', hash: '' });
    expect(legacyAbout.page).toBe('portrait');
    expect(legacyAbout.isAboutAlias).toBe(true);
    const legacySong = parseNlLocation({ pathname: '/NL/song/captcha/', search: '', hash: '' });
    expect(legacySong.page).toBe('music');
    expect(legacySong.songSlug).toBe('captcha');
  });
});
