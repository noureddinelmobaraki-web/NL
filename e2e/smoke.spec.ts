import { test, expect } from './test-base';

test.describe('Noureddin El Mobaraki (NL) E2E Smoke Tests', () => {
  test('should load the main page and show the hero title with the correct name', async ({ page }) => {
    await page.goto('./');

    const heroTitle = page.locator('.hero-title');
    await expect(heroTitle).toBeVisible({ timeout: 30000 });
    await expect(heroTitle).toContainText('Noureddin El Mobaraki');
  });

  test('should mount the main content region in the default layout', async ({ page }) => {
    await page.goto('./');

    await page.locator('#main-content').waitFor({ state: 'attached', timeout: 30000 });
    await expect(page.locator('#main-content')).toBeVisible({ timeout: 30000 });
  });

  test('should land directly on /bg-re/ without showing the welcome gate', async ({ page }) => {
    await page.goto('./bg-re/');

    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'bgRe', { timeout: 30000 });
  });

  test('desktop World Wheel at 960x720 opens Play slice and launches Games cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.goto('./?launcher=1');

    const playSlice = page.locator('[role="menuitem"][aria-label^="Play"]').first();
    await expect(playSlice).toBeVisible({ timeout: 30000 });
    await playSlice.focus();
    await playSlice.press('Enter');

    const gamesDestination = page.locator('[data-spirit-id="games"], a:has-text("Games")').first();
    await expect(gamesDestination).toBeVisible({ timeout: 15000 });
    await gamesDestination.click();

    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'games', { timeout: 15000 });
  });

  test('browser back and forward between /bg-re/ and /converter/ updates active page and URL cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./bg-re/');
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'bgRe', { timeout: 30000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/bg-re$/);

    // Mark current document instance to confirm SPA popstate navigation (no full page reload)
    await page.evaluate(() => {
      (window as unknown as { __nlSpaToken?: string }).__nlSpaToken = 'alive';
    });

    // Open the NL World Switcher and navigate to /converter/ via SPA
    await expect(page.locator('button[aria-label="Open NL World Wheel"]')).toBeVisible({ timeout: 15000 });
    await page.keyboard.press('Shift+M');
    const switcherDialog = page.locator('div[role="dialog"][aria-label="NL World Switcher"]');
    await expect(switcherDialog).toBeVisible({ timeout: 15000 });
    await expect(switcherDialog).toHaveAttribute('data-overlay-state', 'open', { timeout: 15000 });

    const utilitiesSlice = switcherDialog.locator('[role="menuitem"][aria-label^="Office & Utilities"]').first();
    await expect(utilitiesSlice).toBeVisible({ timeout: 15000 });
    await utilitiesSlice.focus();
    await utilitiesSlice.press('Enter');

    const converterLink = switcherDialog
      .locator('[data-spirit-id="converter"], a:has-text("Converter")')
      .first();
    await expect(converterLink).toBeVisible({ timeout: 15000 });
    await expect(converterLink).toHaveAttribute('data-settled', 'true', { timeout: 15000 });
    await converterLink.click({ timeout: 15000 });

    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'converter', { timeout: 15000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/converter$/);

    // Browser Back should return cleanly to /bg-re/ via popstate without full reload
    await page.goBack();
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'bgRe', { timeout: 15000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/bg-re$/);
    expect(await page.evaluate(() => (window as unknown as { __nlSpaToken?: string }).__nlSpaToken)).toBe('alive');

    // Browser Forward should return cleanly to /converter/ via popstate without full reload
    await page.goForward();
    await expect(page.locator('html')).toHaveAttribute('data-active-page', 'converter', { timeout: 15000 });
    expect(new URL(page.url()).pathname.replace(/\/+$/, '')).toMatch(/\/converter$/);
    expect(await page.evaluate(() => (window as unknown as { __nlSpaToken?: string }).__nlSpaToken)).toBe('alive');
  });
});
