import { test, expect } from './test-base';
import type { Page } from '@playwright/test';

const EMOJI_RE = /\p{Extended_Pictographic}/u;

interface MockItunesTrack {
  wrapperType: 'track';
  kind: 'song';
  artistId: number;
  collectionId: number;
  trackId: number;
  artistName: string;
  collectionName: string;
  trackName: string;
  trackViewUrl: string;
  previewUrl: string;
  artworkUrl100: string;
  releaseDate: string;
  country: string;
  primaryGenreName: string;
}

function createMockItunesTracks(options?: { injectConflictingPop?: boolean }): MockItunesTrack[] {
  const artists = [
    'ElGrandeToto',
    'Kendrick Lamar',
    'Inkonnu',
    'Stormzy',
    'Dizzy DROS',
    'Travis Scott',
    'Freeze Corleone',
    'J. Cole',
    'Booba',
    'Drake',
    '7liwa',
    'Future',
  ];

  const tracks: MockItunesTrack[] = artists.map((artistName, index) => {
    const trackId = 710000 + index;
    return {
      wrapperType: 'track',
      kind: 'song',
      artistId: 51000 + index,
      collectionId: 61000 + index,
      trackId,
      artistName,
      collectionName: `Arena Essentials ${index + 1}`,
      trackName: `Battle Anthem ${index + 1}`,
      trackViewUrl: `https://music.apple.com/track/${trackId}`,
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/mock-preview.m4a',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg',
      releaseDate: '2024-05-01T00:00:00Z',
      country: 'USA',
      primaryGenreName: 'Hip-Hop/Rap',
    };
  });

  if (options?.injectConflictingPop) {
    tracks.unshift({
      wrapperType: 'track',
      kind: 'song',
      artistId: 59999,
      collectionId: 69999,
      trackId: 799999,
      artistName: 'DYSTINCT feat. Inkonnu',
      collectionName: 'Pop Crossover Single',
      trackName: 'Leaked Pop Single',
      trackViewUrl: 'https://music.apple.com/track/799999',
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/mock-preview.m4a',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg',
      releaseDate: '2024-06-15T00:00:00Z',
      country: 'MAR',
      primaryGenreName: 'Pop',
    });
  }

  return tracks;
}

async function mockItunesBattleApi(
  page: Page,
  options?: { injectConflictingPop?: boolean },
): Promise<void> {
  const results = createMockItunesTracks(options);
  const workerItems = results.map((track) => ({
    id: `itunes:${track.trackId}`,
    provider: 'itunes',
    externalId: String(track.trackId),
    competitorType: 'track',
    title: track.trackName,
    artistName: track.artistName,
    artistExternalId: String(track.artistId),
    albumTitle: track.collectionName,
    releaseYear: 2024,
    countryCode: 'ALL',
    primaryGenre: track.primaryGenreName,
    genreConfidence: 0.9,
    coverUrl: track.artworkUrl100.replace('/100x100bb.', '/600x600bb.'),
    storeUrl: track.trackViewUrl,
    previewUrl: track.previewUrl,
    backupSources: [
      {
        provider: 'itunes',
        externalId: String(track.trackId),
        title: track.trackName,
        previewUrl: track.previewUrl,
        coverUrl: track.artworkUrl100.replace('/100x100bb.', '/600x600bb.'),
      },
    ],
  }));

  await page.route('**/battle/catalog**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        provider: 'worker_hybrid',
        country: 'ALL',
        genre: 'hiphop_rap',
        total: workerItems.length,
        items: workerItems,
      }),
    });
  });

  await page.route('**/battle/artist-profile**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        artist: 'Mock Artist',
        bio: 'Deterministic E2E artist bio.',
        country: 'MA',
        originArea: 'Casablanca',
        activeYears: '2020-Present',
        tags: ['hip-hop'],
        backdropUrl: null,
        clearLogoUrl: null,
        thumbUrl: null,
        wikipediaUrl: null,
      }),
    });
  });

  await page.route('**/itunes.apple.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        resultCount: results.length,
        results,
      }),
    });
  });
}

test.describe('NL Music Battle Arena E2E', () => {
  test('1. Direct route renders BattleTopControlBar and Side A/B contender cards with zero page errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'musicBattle', {
      timeout: 30000,
    });
    await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 20000 });

    const contenderCards = page.locator(
      'section[aria-label="Active Music Duel"] article.mb-fighter',
    );
    await expect(contenderCards).toHaveCount(2, { timeout: 20000 });
    await expect(contenderCards.nth(0)).toBeVisible();
    await expect(contenderCards.nth(1)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('2. Automated Zero-Emoji DOM assertion across rendered Arena page', async ({ page }) => {
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(
      page.locator('section[aria-label="Active Music Duel"] article.mb-fighter'),
    ).toHaveCount(2, { timeout: 20000 });

    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(EMOJI_RE.test(bodyText)).toBe(false);
  });

  test('3. Country selector search and Options menu (5s tier + Blind Audio)', async ({ page }) => {
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(
      page.locator('section[aria-label="Active Music Duel"] article.mb-fighter'),
    ).toHaveCount(2, { timeout: 20000 });

    await page.locator('button[aria-haspopup="listbox"]').click();
    const countryDialog = page.locator('div[role="dialog"][aria-label="Select battle market"]');
    await expect(countryDialog).toBeVisible();

    await countryDialog.locator('input[placeholder*="Search country"]').fill('Morocco');
    const moroccoOption = countryDialog.locator('button[role="option"]', { hasText: 'MA' });
    await expect(moroccoOption).toBeVisible();
    const optionText = await moroccoOption.innerText();
    expect(EMOJI_RE.test(optionText)).toBe(false);

    await page.keyboard.press('Escape');
    await expect(countryDialog).toBeHidden();

    await page.locator('button[aria-haspopup="dialog"]').click();
    const optionsDialog = page.locator('div[role="dialog"][aria-label="Arena Options"]');
    await expect(optionsDialog).toBeVisible();

    await optionsDialog.getByRole('button', { name: '5s Blitz' }).click();
    await optionsDialog.getByRole('button', { name: /Blind Audio/i }).click();
    await page.keyboard.press('Escape');

    await expect(page.getByText('Blind Contender A')).toBeVisible();
    await expect(page.getByText('Hidden Track').first()).toBeVisible();
    await expect(page.getByText('Hidden Artist').first()).toBeVisible();
    await expect(page.getByText('5s Gate', { exact: true }).first()).toBeVisible();
  });

  test('4. Lazy secondary views (Path, Standings, Dashboard) mount cleanly with zero emojis', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(
      page.locator('section[aria-label="Active Music Duel"] article.mb-fighter'),
    ).toHaveCount(2, { timeout: 20000 });

    const nav = page.locator('nav[aria-label="Music Battle views"]');

    await nav.getByRole('button', { name: 'Path' }).click();
    await expect(page.getByRole('heading', { name: /Championship Path/i })).toBeVisible({
      timeout: 15000,
    });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    await nav.getByRole('button', { name: 'Standings' }).click();
    await expect(page.getByRole('heading', { name: /League Standings/i })).toBeVisible({
      timeout: 15000,
    });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    await nav.getByRole('button', { name: 'Dashboard' }).click();
    await expect(page.getByRole('heading', { name: /Battle Career Dashboard/i })).toBeVisible({
      timeout: 15000,
    });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  test('5. Desktop and mobile World Wheel Listen entry both expose Music Battle', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');

    const desktopListenSlice = page.locator('[role="menuitem"][aria-label^="Listen"], button[aria-label^="Listen"]').first();
    await expect(desktopListenSlice).toBeVisible({ timeout: 30000 });
    await desktopListenSlice.focus();
    await desktopListenSlice.press('Enter');

    await expect(page.getByText('Music Battle').first()).toBeVisible({ timeout: 15000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?launcher=1');

    const mobileListenSlice = page.locator('[role="menuitem"][aria-label^="Listen"], button[aria-label^="Listen"]').first();
    await expect(mobileListenSlice).toBeVisible({ timeout: 30000 });
    await mobileListenSlice.focus();
    await mobileListenSlice.press('Enter');

    await expect(page.getByText('Music Battle').first()).toBeVisible({ timeout: 15000 });
  });

  test('6. Strict genre gate blocks injected Pop track from Active Music Duel and League Standings', async ({ page }) => {
    await mockItunesBattleApi(page, { injectConflictingPop: true });
    await page.goto('./music-battle/');

    const contenderCards = page.locator(
      'section[aria-label="Active Music Duel"] article.mb-fighter',
    );
    await expect(contenderCards).toHaveCount(2, { timeout: 20000 });

    const duelText = await page.locator('section[aria-label="Active Music Duel"]').innerText();
    expect(duelText).not.toContain('Leaked Pop Single');
    expect(duelText).not.toContain('DYSTINCT');

    const nav = page.locator('nav[aria-label="Music Battle views"]');
    await nav.getByRole('button', { name: 'Standings' }).click();
    await expect(page.getByRole('heading', { name: /League Standings/i })).toBeVisible({
      timeout: 15000,
    });

    const standingsText = await page.evaluate(() => document.body.innerText);
    expect(standingsText).not.toContain('Leaked Pop Single');
    expect(standingsText).not.toContain('DYSTINCT');
  });

  test('7. Mobile 390x844 viewport renders both fighter cards with zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 20000 });
    const contenderCards = page.locator(
      'section[aria-label="Active Music Duel"] article.mb-fighter',
    );
    await expect(contenderCards).toHaveCount(2, { timeout: 20000 });
    await expect(contenderCards.nth(0)).toBeVisible();
    await expect(contenderCards.nth(1)).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
