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

  test('desktop solar orb at 960x720 stays anchored on mousedown and launches on a single click', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.goto('./?launcher=1');

    const gamesOrb = page.locator('a[data-orb-id="games"]');
    await expect(gamesOrb).toBeVisible({ timeout: 30000 });

    // Wait a brief beat for initial orbital layout and camera settle
    await page.waitForTimeout(250);
    const beforeBox = await gamesOrb.boundingBox();
    expect(beforeBox).not.toBeNull();
    if (!beforeBox) return;

    const cx = beforeBox.x + beforeBox.width / 2;
    const cy = beforeBox.y + beforeBox.height / 2;
    expect(cx).toBeGreaterThan(60);
    expect(cy).toBeGreaterThan(60);

    // Hover to brake the orbital ring, re-measure settled coordinates, then hold mousedown
    await page.mouse.move(cx, cy);
    await page.waitForTimeout(120);

    const hoveredBox = await gamesOrb.boundingBox();
    expect(hoveredBox).not.toBeNull();
    if (!hoveredBox) return;

    const hx = hoveredBox.x + hoveredBox.width / 2;
    const hy = hoveredBox.y + hoveredBox.height / 2;
    await page.mouse.move(hx, hy);
    await page.mouse.down();
    await page.waitForTimeout(80);

    const pressedBox = await gamesOrb.boundingBox();
    expect(pressedBox).not.toBeNull();
    if (pressedBox) {
      const px = pressedBox.x + pressedBox.width / 2;
      const py = pressedBox.y + pressedBox.height / 2;
      // Must NOT teleport toward (0, 0) while held active/pressed
      expect(Math.hypot(px - hx, py - hy)).toBeLessThan(40);
    }

    await page.mouse.up();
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

    // Open the Notch switcher and navigate to /converter/ via SPA link
    await expect(page.locator('[aria-label="NL Dynamic Island"]')).toBeVisible({ timeout: 15000 });
    await page.keyboard.press('Shift+M');
    const converterLink = page.locator('a[href$="/converter/"], a[aria-label="Converter"]').first();
    await expect(converterLink).toBeVisible({ timeout: 15000 });
    await converterLink.click();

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
