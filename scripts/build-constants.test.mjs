import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORIGIN,
  BASE,
  DOMAIN,
  ARTIST,
  ARTIST_AR,
  ARTIST_TAGLINE,
  ARTIST_JOB_TITLE,
  ARTIST_LOCATION,
  CDN_ORIGIN,
  CDN,
  PLAYLIST_COVER,
  DEFAULT_OG_IMAGE,
  ARTIST_ALIASES,
} from './build-constants.mjs';

test('canonical origin and base compose the expected DOMAIN', () => {
  assert.equal(ORIGIN, 'https://noureddinelmobaraki.pages.dev');
  assert.equal(BASE, '');
  assert.equal(DOMAIN, 'https://noureddinelmobaraki.pages.dev');
});

test('artist identity strings and aliases are stable and comprehensive', () => {
  assert.equal(ARTIST, 'Noureddin El Mobaraki');
  assert.equal(ARTIST_AR, 'نور الدين المباركي');
  assert.equal(ARTIST_TAGLINE, 'All in One, One in All');
  assert.equal(ARTIST_JOB_TITLE, 'Multidisciplinary Creator & Independent Technologist');
  assert.equal(ARTIST_LOCATION, 'Somewhere in Africa');
  assert.ok(ARTIST_ALIASES.includes('Nordine GB'));
  assert.ok(ARTIST_ALIASES.includes('NourdineGB'));
  assert.ok(ARTIST_ALIASES.includes('Noureddine El Moubaraki'));
  assert.ok(ARTIST_ALIASES.includes('Nordine Lmbarki'));
  assert.ok(ARTIST_ALIASES.includes('All in One One in All'));
  assert.ok(ARTIST_ALIASES.includes('نور الدين المباركي'));
  assert.ok(ARTIST_ALIASES.includes('نوردين الموباركي'));
  assert.ok(ARTIST_ALIASES.includes('نوردين جي بي'));
  assert.ok(ARTIST_ALIASES.includes('منصة NL'));
  assert.equal(new Set(ARTIST_ALIASES).size, ARTIST_ALIASES.length);
});

test('CDN, playlist cover, and default OG image resolve to canonical literals', () => {
  assert.equal(CDN_ORIGIN, 'https://noureddinelmobaraki-web.github.io');
  assert.equal(CDN, 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/');
  assert.equal(PLAYLIST_COVER, 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/playlist_cover.webp');
  assert.equal(DEFAULT_OG_IMAGE, 'https://noureddinelmobaraki.pages.dev/og-image.jpg');
});
