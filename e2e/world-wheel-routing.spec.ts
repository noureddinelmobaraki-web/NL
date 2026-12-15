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

    // Rapidly spam toggle 10 times (5 opens + 5 closes -> ends closed)
    for (let i = 0; i < 10; i++) {
      await pill.click({ force: true });
      await page.waitForTimeout(35);
    }

    // Ensure if an animation left it open, Escape closes it cleanly
    const isFrozenAfterSpam = await page.evaluate(() =>
      document.documentElement.hasAttribute('data-nl-time-freeze'),
    );
    if (isFrozenAfterSpam) {
      await page.keyboard.press('Escape');
    }

    await page.waitForTimeout(260);

    const freezeState = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement & { inert?: boolean }>(
        '.nl-time-freeze-stage',
      );
      return {
        rootFreeze: document.documentElement.hasAttribute('data-nl-time-freeze'),
        rootDeepFreeze: document.documentElement.hasAttribute('data-nl-deep-freeze'),
        stageInert: Boolean(stage?.inert),
        stageDeepFreeze: Boolean(stage?.hasAttribute('data-nl-deep-freeze')),
      };
    });

    expect(freezeState).toEqual({
      rootFreeze: false,
      rootDeepFreeze: false,
      stageInert: false,
      stageDeepFreeze: false,
    });

    // Quick Home button on Dynamic Island hover navigates directly to /home
    const dockBar = page.locator('.nl-wheel-dock-bar');
    await dockBar.hover();
    const quickHomeBtn = page.locator('button[aria-label="Go to Classic Home"]');
    await expect(quickHomeBtn).toBeVisible({ timeout: 5000 });
    await quickHomeBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'home', {
      timeout: 15000,
    });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/home$/);
  });

  test('Desktop World Wheel (1280x800) shows 7 slices, hover split dock, 46-destination All Worlds modal, Dedicated Home button, and zero emojis', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');

    const slices = page.locator('.mwh-wheel-svg [role="menuitem"]');
    await expect(slices).toHaveCount(7, { timeout: 30000 });

    const splitDock = page.locator('.mwh-split-dock');
    await expect(splitDock).toBeVisible({ timeout: 15000 });

    // Hovering Creative Labs slice updates the split dock immediately without clicking
    const labsSlice = page.locator('[data-slice-id="labs"]');
    await labsSlice.hover();
    await expect(splitDock).toHaveAttribute('data-active-slice', 'labs', { timeout: 5000 });
    await expect(splitDock).toContainText('PhotoLab');
    await expect(splitDock).toContainText('3DLab');

    // Verify zero Unicode emojis across the World Wheel root
    const wheelText = (await page.locator('.mwh-root').textContent()) || '';
    expect(UNICODE_EMOJI_RE.test(wheelText)).toBe(false);

    // Open All Worlds modal and verify 46 destinations + live filter
    await page.locator('button[aria-label="All Worlds"]').click();
    const allWorldsModal = page.locator('div[role="dialog"][aria-label="All NL Worlds Directory"]');
    await expect(allWorldsModal).toBeVisible({ timeout: 5000 });
    await expect(allWorldsModal.locator('.mwh-allworlds-card')).toHaveCount(46);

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

  test('Mobile World Wheel (390x844) renders 7 slices, live thumb drawer with expand toggle, and Dedicated Home button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./?launcher=1');

    const slices = page.locator('.mwh-wheel-svg [role="menuitem"]');
    await expect(slices).toHaveCount(7, { timeout: 30000 });

    const thumbDrawer = page.locator('.mwh-thumb-drawer');
    await expect(thumbDrawer).toBeVisible({ timeout: 15000 });
    const initialCards = await thumbDrawer.locator('.mwh-thumb-card').count();
    expect(initialCards).toBeGreaterThanOrEqual(5);

    const toggleBtn = thumbDrawer.locator('.mwh-thumb-drawer-toggle');
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(thumbDrawer).toHaveClass(/is-expanded/);

    // Verify zero Unicode emojis in mobile wheel + drawer
    const mobileWheelText = (await page.locator('.mwh-root').textContent()) || '';
    expect(UNICODE_EMOJI_RE.test(mobileWheelText)).toBe(false);

    // Dedicated Home button opens Classic Home (/home) on mobile too
    await page.locator('button[aria-label="Open Classic Home"]').first().click();
    await expect(page.locator('.hero-title')).toBeVisible({ timeout: 20000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/home$/);
  });
});
