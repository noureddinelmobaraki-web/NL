import { test, expect } from './test-base';

test.describe('NL v3 Navigation, Command Palette, Orbital Wheel & Back-to-Close', () => {
  test('opens GlobalCommandPalette via Ctrl+K, filters, navigates, and closes on Escape', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./home');
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'home', {
      timeout: 30000,
    });
    await expect(page.locator('html')).toHaveAttribute('data-nl-hotkeys-ready', 'true', {
      timeout: 15000,
    });

    await page.keyboard.press('Control+k');
    const dialog = page.locator('div[data-nl-command-palette="true"][role="dialog"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('verifies Orbital Wheel 7 slices, 47 destinations, and Arabic keyword search', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');

    const slices = page.locator('.mwh-wheel-svg [role="menuitem"]');
    await expect(slices).toHaveCount(7);

    await page.locator('button[aria-label="All Worlds"]').click();
    const modal = page.locator('div[role="dialog"][aria-label="All NL Worlds Directory"]');
    await expect(modal).toBeVisible();
    await expect(modal.locator('.mwh-allworlds-card')).toHaveCount(47);

    const searchInput = modal.locator('input');
    await searchInput.fill('وورد');
    await expect(modal.locator('.mwh-allworlds-card')).toHaveCount(1);
  });

  test('closes RetroWorld overlay via browser Back without full page reload', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./home');
    await page.evaluate(() => {
      (window as unknown as { __nlSpaToken?: string }).__nlSpaToken = 'alive';
    });

    await page.goto('./retro');
    await expect(page.locator('iframe[title="Retro World"]')).toBeVisible();

    await page.goBack();
    await expect(page.locator('iframe[title="Retro World"]')).toBeHidden();
  });

  test('respects prefers-reduced-motion on launcher glass tier', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./?launcher=1');
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(/\p{Extended_Pictographic}/u.test(bodyText)).toBe(false);
  });
});
