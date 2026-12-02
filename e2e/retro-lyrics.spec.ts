import { test, expect } from './test-base';

test.describe('Retro world smoke test', () => {
  test.slow();

  test('Opening Retro via clean route renders the Retro World iframe', async ({ page }) => {
    await page.goto('./retro');

    const retroIframe = page.locator('iframe[title="Retro World"]');
    await expect(retroIframe).toBeVisible({ timeout: 30000 });

    const src = await retroIframe.getAttribute('src');
    expect(src).toContain('retro/world.html');
  });
});
