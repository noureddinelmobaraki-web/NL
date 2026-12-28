import { test, expect } from './test-base';
import type { Page, Route } from '@playwright/test';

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

  const buildMockShard = (
    scopeType: 'country' | 'genre' | 'global',
    scopeKey: string,
  ) => {
    const upperKey = scopeKey.trim().toUpperCase();
    const resolvedCountry = /^[A-Z]{2}$/.test(upperKey) ? upperKey : 'MA';
    const artists: Record<
      string,
      {
        n: string;
        cc: string;
        cf: number;
        g: string[];
        pop: number;
        sig: string[];
        it: string;
        img: string;
        y0: number;
        tier: 'S' | 'A';
      }
    > = {};
    const tracks: Record<
      string,
      {
        t: string;
        a: string;
        g: string;
        pop: number;
        y: number;
        it: string;
        img: string;
      }
    > = {};

    results.forEach((track, index) => {
      const artistId = `a_${index}`;
      const trackId = `t_${index}`;
      const genreSlug = track.primaryGenreName === 'Pop' ? 'pop' : 'hiphop_rap';
      const cover600 = track.artworkUrl100.replace('/100x100bb.', '/600x600bb.');

      artists[artistId] = {
        n: track.artistName,
        cc: resolvedCountry,
        cf: 0.95,
        g: [genreSlug],
        pop: 92 - index,
        sig: [trackId],
        it: String(track.trackId),
        img: cover600,
        y0: 2024,
        tier: index < 4 ? 'S' : 'A',
      };

      tracks[trackId] = {
        t: track.trackName,
        a: artistId,
        g: genreSlug,
        pop: 92 - index,
        y: 2024,
        it: String(track.trackId),
        img: cover600,
      };
    });

    return {
      v: 2,
      scope: scopeType,
      key: scopeType === 'country' ? resolvedCountry : scopeKey.trim().toLowerCase() || 'all',
      artists,
      albums: {},
      tracks,
    };
  };

  const mockStats = { artists: 32, albums: 32, tracks: 64 };
  const mockManifest = {
    v: 2,
    countries: {
      MA: mockStats,
      US: mockStats,
      GB: mockStats,
      FR: mockStats,
      JP: mockStats,
      EG: mockStats,
      BR: mockStats,
      KR: mockStats,
      NG: mockStats,
    },
    genres: {
      hiphop_rap: mockStats,
      pop: mockStats,
      rock_alt: mockStats,
      rnb_soul: mockStats,
      electronic: mockStats,
      arab_oriental: mockStats,
      afrobeats: mockStats,
      latin: mockStats,
      anime_ost: mockStats,
    },
    global: { artists: 288, albums: 288, tracks: 576 },
    totals: { countries: 9, artists: 288, albums: 288, tracks: 576 },
    rankedIndex: {
      pairsCount: 1,
      pairs: {
        MA__hiphop_rap: mockStats,
      },
    },
  };

  const fulfillManifest = async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockManifest),
    });
  };

  await page.route('**/battle/manifest**', fulfillManifest);
  await page.route('**/nl-music-atlas/resolve/main/manifest.json**', fulfillManifest);

  await page.route('**/battle/shard**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const rawType = (reqUrl.searchParams.get('type') || '').toLowerCase();
    const scopeType: 'country' | 'genre' | 'global' =
      rawType === 'country' || rawType === 'genre' ? rawType : 'global';
    const requestedKey = reqUrl.searchParams.get('key') || 'ALL';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockShard(scopeType, requestedKey)),
    });
  });

  await page.route('**/nl-music-atlas/resolve/main/shards/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const match = /\/shards\/(countries|genres|global)\/([^/.]+)\.json/i.exec(reqUrl.pathname);
    const scopeType: 'country' | 'genre' | 'global' =
      match?.[1] === 'countries' ? 'country' : match?.[1] === 'genres' ? 'genre' : 'global';
    const requestedKey = match?.[2] || 'ALL';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockShard(scopeType, requestedKey)),
    });
  });

  await page.route('**/battle/hydrate**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const idsParam = reqUrl.searchParams.get('ids') || '';
    const resolved: Record<string, { previewUrl: string; provider: 'itunes' }> = {};
    for (const rawId of idsParam.split(',')) {
      const pairKey = rawId.trim();
      if (!pairKey) continue;
      resolved[pairKey] = {
        previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/mock-preview.m4a',
        provider: 'itunes',
      };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, resolved }),
    });
  });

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

  await page.route('**/battle/artist-portraits**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        portraits: {},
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

async function ensureSetupConsoleOpen(page: Page): Promise<void> {
  await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 25000 });
  const enterButton = page.getByRole('button', { name: /ENTER THE ARENA/i });
  const tracksModeCard = page.getByRole('button', { name: /Select Tracks mode/i });
  await tracksModeCard.or(enterButton).first().waitFor({ state: 'visible', timeout: 25000 });
  if (await enterButton.isVisible()) {
    return;
  }
  await tracksModeCard.click();
  await expect(enterButton).toBeVisible({ timeout: 20000 });
}

async function advanceFromIntroToDuel(page: Page): Promise<void> {
  await ensureSetupConsoleOpen(page);
  const enterButton = page.getByRole('button', { name: /ENTER THE ARENA/i });
  await expect(enterButton).toBeVisible({ timeout: 20000 });
  await expect(enterButton).toBeEnabled({ timeout: 20000 });
  await enterButton.click();

  await expect(page.getByText('THE DRAW IS DONE')).toBeVisible({ timeout: 15000 });
  const beginButton = page.getByRole('button', { name: /LET THE BATTLE BEGIN/i });
  await expect(beginButton).toBeVisible();
  await beginButton.click();

  const roundSplash = page.locator('section[aria-label="Round Transition"]');
  const duelSection = page.locator('section[aria-label="Active Music Duel"]');
  if (await roundSplash.isVisible({ timeout: 1500 }).catch(() => false)) {
    await roundSplash.click();
  }

  await expect(duelSection.locator('article.mb-fighter')).toHaveCount(2, {
    timeout: 15000,
  });
}

test.describe('NL Music Battle Arena E2E', () => {
  test('1. Broadcast Tournament Game Show flow transitions from Intro Splash to Draw, Round Splash, and Duel Arena', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'musicBattle', {
      timeout: 30000,
    });
    await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('heading', { name: /MUSIC BATTLE/i })).toBeVisible();

    await advanceFromIntroToDuel(page);

    const contenderCards = page.locator(
      'section[aria-label="Active Music Duel"] article.mb-fighter',
    );
    await expect(contenderCards).toHaveCount(2);
    await expect(contenderCards.nth(0)).toContainText('A');
    await expect(contenderCards.nth(1)).toContainText('B');
    await expect(contenderCards.nth(1)).toContainText('REVEAL B');
    expect(pageErrors).toEqual([]);
  });

  test('2. Automated Zero-Emoji DOM assertion across Intro, Draw, Duel, and Bracket Advance', async ({
    page,
  }) => {
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await ensureSetupConsoleOpen(page);
    await expect(page.getByRole('button', { name: /ENTER THE ARENA/i })).toBeEnabled({
      timeout: 20000,
    });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    await page.getByRole('button', { name: /ENTER THE ARENA/i }).click();
    await expect(page.getByText('THE DRAW IS DONE')).toBeVisible({ timeout: 15000 });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    await page.getByRole('button', { name: /LET THE BATTLE BEGIN/i }).click();
    const roundSplash = page.locator('section[aria-label="Round Transition"]');
    if (await roundSplash.isVisible({ timeout: 1500 }).catch(() => false)) {
      await roundSplash.click();
    }

    await expect(
      page.locator('section[aria-label="Active Music Duel"] article.mb-fighter'),
    ).toHaveCount(2, { timeout: 15000 });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    await page.getByRole('button', { name: /Skip to the vote/i }).click();
    await page
      .locator('section[aria-label="Active Music Duel"] article.mb-fighter')
      .first()
      .locator('button.mb-btn-pick')
      .click();

    await expect(page.getByText(/GOES THROUGH/i)).toBeVisible({ timeout: 15000 });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);
  });

  test('3. Country selector, 5s + Blind Audio setup, Skip to the vote, and NEXT DUEL advance', async ({
    page,
  }) => {
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await ensureSetupConsoleOpen(page);
    const enterButton = page.getByRole('button', { name: /ENTER THE ARENA/i });
    await expect(enterButton).toBeEnabled({ timeout: 20000 });

    // Country selector on Pre-Battle Intro Setup Strip
    await page.locator('button[aria-haspopup="listbox"][aria-label^="Select country:"]').click();
    const countryDialog = page.locator('div[role="dialog"][aria-label="Select battle market"]');
    await expect(countryDialog).toBeVisible();

    await countryDialog.locator('input[placeholder*="Search country"]').fill('Morocco');
    const moroccoOption = countryDialog.locator('button[role="option"]', { hasText: 'MA' });
    await expect(moroccoOption).toBeVisible();
    const optionText = await moroccoOption.innerText();
    expect(EMOJI_RE.test(optionText)).toBe(false);
    // WAI-ARIA 1.2 two-stage Escape: first clears query, second closes the dialog
    await page.keyboard.press('Escape');
    if (await countryDialog.isVisible()) {
      await page.keyboard.press('Escape');
    }
    await expect(countryDialog).toBeHidden();

    // Enter Arena -> Bracket Draw -> Round Splash -> Duel
    await advanceFromIntroToDuel(page);

    // Open Arena Filters & Settings popover -> Arena Options -> 5s Blitz + Blind Audio
    await page.locator('button[aria-label="Open arena filters and settings"]').click();
    const filtersDialog = page.locator('div[role="dialog"][aria-label="Arena filters and options"]');
    await expect(filtersDialog).toBeVisible();

    await filtersDialog.locator('button[aria-haspopup="dialog"]').click();
    const optionsDialog = page.locator('div[role="dialog"][aria-label="Arena Options"]');
    await expect(optionsDialog).toBeVisible();

    await optionsDialog.getByRole('button', { name: '5s Blitz' }).click();
    await optionsDialog.getByRole('button', { name: /Blind Audio/i }).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await expect(page.getByText('Blind Contender A')).toBeVisible();
    await expect(page.getByText('Hidden Track').first()).toBeVisible();
    await expect(page.getByText('Hidden Contender').first()).toBeVisible();
    await expect(page.getByText('5s Gate', { exact: true }).first()).toBeVisible();

    // Skip to the vote and lock Winner -> Bracket Advance ("GOES THROUGH" + "NEXT DUEL")
    await page.getByRole('button', { name: /Skip to the vote/i }).click();
    await page
      .locator('section[aria-label="Active Music Duel"] article.mb-fighter')
      .first()
      .locator('button.mb-btn-pick')
      .click();

    await expect(page.getByText(/GOES THROUGH/i)).toBeVisible({ timeout: 15000 });
    const nextDuelButton = page.getByRole('button', { name: /NEXT DUEL/i });
    await expect(nextDuelButton).toBeVisible();
    await nextDuelButton.click();

    await expect(
      page.locator('section[aria-label="Active Music Duel"] article.mb-fighter'),
    ).toHaveCount(2, { timeout: 15000 });
  });

  test('4. Secondary views (Bracket, Standings, Dashboard) mount cleanly with zero emojis', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 20000 });
    await ensureSetupConsoleOpen(page);
    await expect(page.getByRole('button', { name: /ENTER THE ARENA/i })).toBeEnabled({
      timeout: 20000,
    });

    await page.locator('header.mb-topbar').getByRole('button', { name: 'Bracket' }).click();
    await expect(page.getByRole('heading', { name: /Championship Path/i })).toBeVisible({
      timeout: 15000,
    });
    expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

    const nav = page.locator('nav[aria-label="Music Battle views"]');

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

  test('5. Desktop and mobile World Wheel Listen entry both expose Music Battle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');

    const desktopListenSlice = page
      .locator('[role="menuitem"][data-slice-id="listen"], [role="menuitem"][aria-label^="Music & Audio"]')
      .first();
    await expect(desktopListenSlice).toBeVisible({ timeout: 30000 });
    await desktopListenSlice.focus();
    await desktopListenSlice.press('Enter');

    await expect(page.getByText('Music Battle').first()).toBeVisible({ timeout: 15000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?launcher=1');

    const mobileListenSlice = page
      .locator('[role="menuitem"][data-slice-id="listen"], [role="menuitem"][aria-label^="Music & Audio"]')
      .first();
    await expect(mobileListenSlice).toBeVisible({ timeout: 30000 });
    await mobileListenSlice.focus();
    await mobileListenSlice.press('Enter');

    await expect(page.getByText('Music Battle').first()).toBeVisible({ timeout: 15000 });
  });

  test('6. Strict genre gate blocks injected Pop track from Active Music Duel and League Standings', async ({
    page,
  }) => {
    await mockItunesBattleApi(page, { injectConflictingPop: true });
    await page.goto('./music-battle/');

    await advanceFromIntroToDuel(page);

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

  test('7. Mobile 390x844 viewport renders Intro, Bracket Draw, and Duel fighter cards with zero horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockItunesBattleApi(page);
    await page.goto('./music-battle/');

    await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 20000 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    await ensureSetupConsoleOpen(page);
    await expect(page.getByRole('button', { name: /ENTER THE ARENA/i })).toBeEnabled({
      timeout: 20000,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    ).toBe(false);

    await advanceFromIntroToDuel(page);

    const contenderCards = page.locator(
      'section[aria-label="Active Music Duel"] article.mb-fighter',
    );
    await expect(contenderCards).toHaveCount(2);
    await expect(contenderCards.nth(0)).toBeVisible();
    await expect(contenderCards.nth(1)).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('8. Frameless 3-step rack-focus setup flow prioritizes Morocco #1, advances through Country -> Genre & Era -> Rules, and launches cleanly on Desktop & Mobile (390x844) with zero horizontal overflow and zero emojis', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const runFlow = async (viewport: { width: number; height: number }) => {
      await page.setViewportSize(viewport);
      await mockItunesBattleApi(page);
      await page.goto('./music-battle/');

      await expect(page.locator('header.mb-topbar')).toBeVisible({ timeout: 25000 });
      const tracksCard = page.getByRole('button', { name: /Select Tracks mode/i });
      await expect(tracksCard).toBeVisible({ timeout: 20000 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);

      // Step 0 -> Step 1 (Market)
      await tracksCard.click();
      const framelessStage = page.locator('.gm-setup-frameless-stage');
      await expect(framelessStage).toBeVisible({ timeout: 15000 });
      await expect(framelessStage).toHaveAttribute('data-setup-step', 'country');
      await expect(
        page.locator('section[aria-label="Music Battle Tournament Intro"] .gm-glass-panel'),
      ).toHaveCount(0);
      await expect(page.locator('nav[aria-label="Tournament setup steps"]')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

      // Open frameless country trigger and verify Morocco is #1
      await page.locator('button[aria-haspopup="listbox"][aria-label^="Select country:"]').click();
      const countryDialog = page.locator('div[role="dialog"][aria-label="Select battle market"]');
      await expect(countryDialog).toBeVisible({ timeout: 10000 });

      const firstOption = countryDialog.locator('button[role="option"]').first();
      await expect(firstOption).toContainText(/Morocco/i);
      await expect(firstOption).toContainText('MA');
      expect(EMOJI_RE.test(await countryDialog.innerText())).toBe(false);

      // Selecting Morocco auto-advances via Optical Rack-Focus to Step 2 (Genre & Era)
      await firstOption.click();
      await expect(countryDialog).toBeHidden({ timeout: 10000 });
      await expect(framelessStage).toHaveAttribute('data-setup-step', 'style', { timeout: 10000 });

      const genreGroup = page.locator('[role="group"][aria-label="Battle genre"]');
      const eraGroup = page.locator('[role="group"][aria-label="Battle era"]');
      await expect(genreGroup).toBeVisible();
      await expect(eraGroup).toBeVisible();
      await genreGroup.getByRole('button', { name: /Hip-Hop & Rap/i }).click();
      await eraGroup.getByRole('button', { name: '20s', exact: true }).click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

      // Step 2 -> Step 3 (Rules)
      await page.getByRole('button', { name: /Next: Battle Rules/i }).click();
      await expect(framelessStage).toHaveAttribute('data-setup-step', 'rules', { timeout: 10000 });

      const step3Panel = page.getByLabel('Step 3: Battle rules and launch');
      const bracketGroup = step3Panel.locator('[role="group"][aria-label="Bracket size"]');
      const gateGroup = step3Panel.locator('[role="group"][aria-label="Listen gate duration"]');
      await expect(bracketGroup).toBeVisible();
      await expect(gateGroup).toBeVisible();
      await bracketGroup.getByRole('button', { name: '16', exact: true }).click();
      await gateGroup.getByRole('button', { name: '5s', exact: true }).click();
      await expect(page.getByRole('button', { name: /Blind Audio:/i })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);

      // Launch Arena from Step 3
      const enterButton = page.getByRole('button', { name: /ENTER THE ARENA/i });
      await expect(enterButton).toBeEnabled({ timeout: 20000 });
      await enterButton.click();
      await expect(page.getByText('THE DRAW IS DONE')).toBeVisible({ timeout: 15000 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      ).toBe(false);
      expect(EMOJI_RE.test(await page.evaluate(() => document.body.innerText))).toBe(false);
    };

    await runFlow({ width: 1280, height: 800 });
    await runFlow({ width: 390, height: 844 });
    expect(pageErrors).toEqual([]);
  });
});
