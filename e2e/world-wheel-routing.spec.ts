import { test, expect } from './test-base';

const UNICODE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

test.describe('NL World Wheel, Dynamic Island Time-Freeze & Universal Direct Routing', () => {
  test('loads direct-link routes across all 7 categories and /home without welcome gate', async ({
    page,
  }) => {
    const routes: Array<[string, string]> = [
      ['/movies', 'cinema'],
      ['/music', 'music'],
      ['/books', 'liquidGlass'],
      ['/photo-lab', 'photoLab'],
      ['/converter', 'converter'],
      ['/ai-images', 'aiImages'],
      ['/vocal-remover', 'vocalRemover'],
      ['/games', 'games'],
      ['/home', 'home'],
    ];

    for (const [route, expectedPage] of routes) {
      await page.goto(`.${route}`);
      await expect(page.locator('html')).toHaveAttribute('data-active-page', expectedPage, {
        timeout: 30000,
      });
      if (route === '/home') {
        await expect(page.locator('.hero-title')).toBeVisible({ timeout: 20000 });
      }
    }
  });

  test('Dynamic Island survives 10x rapid spam clicks without trapping stage in time-freeze', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./converter');
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'converter', {
      timeout: 30000,
    });

    const pill = page.locator('button[aria-label="Open NL World Wheel"]');
    await expect(pill).toBeVisible({ timeout: 15000 });

    // Compact Dynamic Island displays only the World Wheel pill (no redundant Quick Home button)
    await expect(page.locator('button[aria-label="Go to Classic Home"]')).toHaveCount(0);

    // Rapidly spam toggle 10 times directly on the pill (avoids coordinate collision
    // with the overlay's top-center All Worlds button while the dock is pointer-events:none)
    for (let i = 0; i < 10; i++) {
      await pill.dispatchEvent('click');
      await page.waitForTimeout(35);
    }

    // Bounded Escape loop cleanly dismisses any open sub-sheet + overlay
    for (let attempt = 0; attempt < 3; attempt++) {
      const isFrozenAfterSpam = await page.evaluate(() =>
        document.documentElement.hasAttribute('data-nl-time-freeze'),
      );
      if (!isFrozenAfterSpam) break;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const stage = document.querySelector<HTMLElement & { inert?: boolean }>(
              '.nl-time-freeze-stage',
            );
            return {
              rootFreeze: document.documentElement.hasAttribute('data-nl-time-freeze'),
              rootDeepFreeze: document.documentElement.hasAttribute('data-nl-deep-freeze'),
              stageInert: Boolean(stage?.inert),
              stageDeepFreeze: Boolean(stage?.hasAttribute('data-nl-deep-freeze')),
            };
          }),
        { timeout: 3000 },
      )
      .toEqual({
        rootFreeze: false,
        rootDeepFreeze: false,
        stageInert: false,
        stageDeepFreeze: false,
      });

    // Classic Home remains accessible inside the opened Dynamic Island World Wheel overlay
    await pill.click();
    const switcherDialog = page.locator('div[role="dialog"][aria-label="NL World Switcher"]');
    await expect(switcherDialog).toBeVisible({ timeout: 15000 });
    await expect(switcherDialog).toHaveAttribute('data-overlay-state', 'open', { timeout: 15000 });

    const classicHomeBtn = switcherDialog.locator('button[aria-label="Open Classic Home"]').first();
    await expect(classicHomeBtn).toBeVisible({ timeout: 10000 });
    await classicHomeBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'home', {
      timeout: 15000,
    });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/home$/);
  });

  test('Desktop World Wheel (1280x800) shows Obsidian backdrop, 7 slices, Spirit-Cards constellation, 47-destination All Worlds modal, Dedicated Home button, and zero emojis', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');

    const slices = page.locator('.mwh-wheel-svg [role="menuitem"]');
    await expect(slices).toHaveCount(7, { timeout: 30000 });

    await expect(page.locator('[data-nl-backdrop="welcome-wheel-obsidian"]')).toBeAttached({
      timeout: 15000,
    });

    // Opening Creative Labs slice via accessible wheel menu reveals 3D Spirit Cards
    const labsSlice = page.locator('[data-slice-id="labs"]');
    await labsSlice.focus();
    await labsSlice.press('Enter');

    const spiritStage = page.locator('.mwh3d-branch-layer, .mwh-spirit-constellation').first();
    await expect(spiritStage).toContainText('PhotoLab', { timeout: 15000 });
    await expect(spiritStage).toContainText('3DLab', { timeout: 15000 });

    // Verify zero Unicode emojis across the World Wheel root
    const wheelText = (await page.locator('.mwh-root').textContent()) || '';
    expect(UNICODE_EMOJI_RE.test(wheelText)).toBe(false);

    // Open All Worlds modal and verify 47 destinations + live filter
    await page.locator('button[aria-label="All Worlds"]').click();
    const allWorldsModal = page.locator('div[role="dialog"][aria-label="All NL Worlds Directory"]');
    await expect(allWorldsModal).toBeVisible({ timeout: 5000 });
    await expect(allWorldsModal.locator('.mwh-allworlds-card')).toHaveCount(47);

    await allWorldsModal.locator('input[aria-label="Filter all NL worlds"]').fill('PhotoLab');
    await expect(allWorldsModal.locator('.mwh-allworlds-card')).toHaveCount(1);
    await expect(allWorldsModal.locator('.mwh-allworlds-card').first()).toContainText('PhotoLab');

    await allWorldsModal.locator('button[aria-label="Close All Worlds map"]').click();
    await expect(allWorldsModal).toBeHidden();

    // Dedicated Home button navigates straight to Classic Home (/home)
    await page.locator('button[aria-label="Open Classic Home"]').first().click();
    await expect(page.locator('.hero-title')).toBeVisible({ timeout: 20000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/home$/);
  });

  test('Mobile World Wheel (390x844) renders Obsidian backdrop, 7 slices, permanent expand-less 2-column Spirit-Card grid, and Dedicated Home button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?launcher=1');

    const slices = page.locator('.mwh-wheel-svg [role="menuitem"]');
    await expect(slices).toHaveCount(7, { timeout: 30000 });

    await expect(page.locator('[data-nl-backdrop="welcome-wheel-obsidian"]')).toBeAttached({
      timeout: 15000,
    });

    // Open the active world slice on mobile and verify Spirit Cards render cleanly
    await slices.first().focus();
    await slices.first().press('Enter');

    const mobileSpiritCards = page.locator('.mwh3d-spirit-card, .mwh-spirit-card.is-mobile');
    await expect(mobileSpiritCards.first()).toBeVisible({ timeout: 15000 });
    const mobileCards = await mobileSpiritCards.count();
    expect(mobileCards).toBeGreaterThanOrEqual(5);

    // Expand toggle and legacy carousel are permanently removed on mobile
    await expect(page.locator('.mwh-spirit-arc-toggle')).toHaveCount(0);
    await expect(page.locator('button:has-text("Expand")')).toHaveCount(0);

    // Verify zero Unicode emojis in mobile wheel + Spirit-Card grid
    const mobileWheelText = (await page.locator('.mwh-root').textContent()) || '';
    expect(UNICODE_EMOJI_RE.test(mobileWheelText)).toBe(false);

    // Dedicated Home button opens Classic Home (/home) on mobile too
    await page.locator('button[aria-label="Open Classic Home"]').first().click();
    await expect(page.locator('.hero-title')).toBeVisible({ timeout: 20000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/home$/);
  });
});
