/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unit tests for universal direct-link routing (`nlRouter.ts`) and
 * 7-slice World Wheel catalog integrity (`mobileWheelCatalog.ts`).
 */

import { describe, expect, it } from 'vitest';
import {
  buildNlUrl,
  parseNlLocation,
  VALID_ROUTE_ROOTS,
} from './nlRouter';
import { MOBILE_WHEEL_SLICES } from '../features/mobileWheelHome/mobileWheelCatalog';

const UNICODE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('nlRouter — Universal Direct-Link Routing', () => {
  it('distinguishes root (/) World Wheel from explicit Classic Home (/home)', () => {
    const rootRoute = parseNlLocation({ pathname: '/', search: '', hash: '' });
    expect(rootRoute.page).toBe('home');
    expect(Boolean(rootRoute.explicitHome)).toBe(false);
    expect(buildNlUrl({ page: 'home' })).toBe('/');

    const classicHomeRoute = parseNlLocation({ pathname: '/home', search: '', hash: '' });
    expect(classicHomeRoute.page).toBe('home');
    expect(classicHomeRoute.explicitHome).toBe(true);
    expect(buildNlUrl({ page: 'home', explicitHome: true })).toBe('/home');

    const trailingSlashHome = parseNlLocation({ pathname: '/home/', search: '', hash: '' });
    expect(trailingSlashHome.page).toBe('home');
    expect(trailingSlashHome.explicitHome).toBe(true);

    expect(VALID_ROUTE_ROOTS).toContain('home');
  });

  it('has exactly 7 balanced slices, 47 unique destinations, and zero Unicode emojis', () => {
    expect(MOBILE_WHEEL_SLICES).toHaveLength(7);
    expect(MOBILE_WHEEL_SLICES.map((s) => s.id)).toEqual([
      'watch',
      'listen',
      'read',
      'labs',
      'utilities',
      'ai',
      'worlds',
    ]);

    const allItems = MOBILE_WHEEL_SLICES.flatMap((slice) => slice.items);
    expect(allItems).toHaveLength(47);

    const uniqueIds = new Set(allItems.map((item) => item.id));
    expect(uniqueIds.size).toBe(47);

    const uniqueRoutes = new Set(allItems.map((item) => item.route));
    expect(uniqueRoutes.size).toBe(47);

    for (const slice of MOBILE_WHEEL_SLICES) {
      expect(UNICODE_EMOJI_RE.test(slice.title)).toBe(false);
      expect(UNICODE_EMOJI_RE.test(slice.tagline)).toBe(false);
      for (const item of slice.items) {
        expect(UNICODE_EMOJI_RE.test(item.label)).toBe(false);
        expect(UNICODE_EMOJI_RE.test(item.sub)).toBe(false);
      }
    }
  });

  it('round-trips all 47 World Wheel destinations via parseNlLocation and buildNlUrl', () => {
    const allItems = MOBILE_WHEEL_SLICES.flatMap((slice) => slice.items);

    for (const item of allItems) {
      const parsed = parseNlLocation({ pathname: item.route, search: '', hash: '' });
      expect(parsed.page, `Route "${item.route}" should resolve to a non-home page`).not.toBe('home');

      const built = buildNlUrl(parsed);
      expect(built.startsWith('/')).toBe(true);

      const reparsed = parseNlLocation({ pathname: built, search: '', hash: '' });
      expect(reparsed.page).toBe(parsed.page);
      expect(reparsed.cinemaTab).toBe(parsed.cinemaTab);
      expect(reparsed.liquidGlassMode).toBe(parsed.liquidGlassMode);
      expect(reparsed.artTab).toBe(parsed.artTab);

      const rootSegment = item.route.replace(/^\/+|\/+$/g, '').split('/')[0];
      expect(VALID_ROUTE_ROOTS, `VALID_ROUTE_ROOTS should include "${rootSegment}"`).toContain(
        rootSegment,
      );
    }
  });

  it('parses and builds deep nested sub-routes cleanly', () => {
    const movieWatch = parseNlLocation({ pathname: '/movies/123/watch', search: '', hash: '' });
    expect(movieWatch.page).toBe('cinema');
    expect(movieWatch.cinemaTab).toBe('movies');
    expect(movieWatch.itemId).toBe('123');
    expect(movieWatch.watching).toBe(true);
    expect(buildNlUrl(movieWatch)).toBe('/movies/123/watch');

    const seriesEp = parseNlLocation({
      pathname: '/series/99/s/2/e/4/watch',
      search: '',
      hash: '',
    });
    expect(seriesEp.page).toBe('cinema');
    expect(seriesEp.cinemaTab).toBe('series');
    expect(seriesEp.itemId).toBe('99');
    expect(seriesEp.season).toBe(2);
    expect(seriesEp.episode).toBe(4);
    expect(seriesEp.watching).toBe(true);
    expect(buildNlUrl(seriesEp)).toBe('/series/99/s/2/e/4/watch');

    const animeEp = parseNlLocation({ pathname: '/anime/55/e/3', search: '', hash: '' });
    expect(animeEp.page).toBe('anime');
    expect(animeEp.itemId).toBe('55');
    expect(animeEp.episode).toBe(3);
    expect(buildNlUrl(animeEp)).toBe('/anime/55/e/3');

    const artDrawings = parseNlLocation({ pathname: '/art/drawings', search: '', hash: '' });
    expect(artDrawings.page).toBe('art');
    expect(artDrawings.artTab).toBe('drawings');
    expect(buildNlUrl(artDrawings)).toBe('/art/drawings');

    const artPiece = parseNlLocation({ pathname: '/art/piece/7', search: '', hash: '' });
    expect(artPiece.page).toBe('art');
    expect(artPiece.itemId).toBe('7');
    expect(buildNlUrl(artPiece)).toBe('/art/piece/7');

    const poet = parseNlLocation({ pathname: '/poetry/poet/mutanabbi', search: '', hash: '' });
    expect(poet.page).toBe('poetry');
    expect(poet.poetryKind).toBe('poet');
    expect(poet.itemId).toBe('mutanabbi');
    expect(buildNlUrl(poet)).toBe('/poetry/poet/mutanabbi');

    const accountList = parseNlLocation({
      pathname: '/accounts/u1/lists/favs',
      search: '',
      hash: '',
    });
    expect(accountList.page).toBe('accounts');
    expect(accountList.itemId).toBe('u1');
    expect(accountList.listSlug).toBe('favs');
    expect(buildNlUrl(accountList)).toBe('/accounts/u1/lists/favs');

    const adminRoot = parseNlLocation({ pathname: '/admin', search: '', hash: '' });
    expect(adminRoot.adminCommandCenter).toBe(true);
    expect(buildNlUrl(adminRoot)).toBe('/admin');

    const adminArchive = parseNlLocation({
      pathname: '/admin/archive/ai-images',
      search: '',
      hash: '',
    });
    expect(adminArchive.adminArchiveScope).toBe('ai-images');
    expect(buildNlUrl(adminArchive)).toBe('/admin/archive/ai-images');

    const profile = parseNlLocation({ pathname: '/profile', search: '', hash: '' });
    expect(profile.profileOpen).toBe(true);
    expect(buildNlUrl(profile)).toBe('/profile');
  });

  it('resolves friendly direct-link aliases to canonical pages', () => {
    const aliasCases: Array<[string, string]> = [
      ['/gods-eye', 'earth'],
      ['/photolab', 'photoLab'],
      ['/videolab', 'videoLab'],
      ['/3dlab', 'threeDLab'],
      ['/tts', 'txtToAudio'],
      ['/bg-remover', 'bgRe'],
      ['/ai-chat', 'chat'],
      ['/convert', 'converter'],
      ['/voice-clone', 'voiceCloning'],
      ['/vocal-remover', 'vocalRemover'],
      ['/vocalremover', 'vocalRemover'],
      ['/stem-lab', 'vocalRemover'],
      ['/audio-enhance', 'vocalRemover'],
      ['/style-lab', 'aiStyleLab'],
    ];

    for (const [path, expectedPage] of aliasCases) {
      const parsed = parseNlLocation({ pathname: path, search: '', hash: '' });
      expect(parsed.page, `Alias "${path}" should resolve to "${expectedPage}"`).toBe(expectedPage);
      const rootSegment = path.replace(/^\/+/, '');
      expect(VALID_ROUTE_ROOTS).toContain(rootSegment);
    }

    const legacyVocalRemover = parseNlLocation({
      pathname: '/NL/vocal-remover',
      search: '',
      hash: '',
    });
    expect(legacyVocalRemover.page).toBe('vocalRemover');
    expect(buildNlUrl({ page: 'vocalRemover' })).toBe('/vocal-remover');
  });
});
