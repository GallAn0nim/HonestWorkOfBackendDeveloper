import { expect, test } from '@playwright/test';
import { hexDialog, inspect, openByKeyboard, signIn } from './helpers';

test.beforeEach(signIn);

test.describe('Settings from the API', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the cache hex names the limits of the API', async ({ page }) => {
    await page.route('**/api/cache/settings', (route) =>
      route.fulfill({
        json: { activateAtRps: 6, entrySeconds: 90, maxConcurrentQueries: 3, sessionIdleSeconds: 60 },
      }),
    );
    await page.goto('/');
    await inspect(page);
    await openByKeyboard(page, 'Adaptive Cache');
    await expect(hexDialog(page).getByText('SWITCH @ 6 RPS', { exact: true })).toBeVisible();
    await expect(page.locator('#cache-about')).toContainText('Send 6 or more per second');
    await expect(page.locator('#cache-info')).toContainText('From 6 per second');
    await expect(page.locator('#cache-info')).toContainText('for 90 seconds');
    await expect(page.locator('#cache-info')).toContainText(
      'At most 3 queries hit the database at once, and an idle session is dropped after 1 minute.',
    );
  });
});
