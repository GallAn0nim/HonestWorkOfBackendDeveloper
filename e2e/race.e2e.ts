import { expect, test } from '@playwright/test';
import { hexDialog, inspect, openByKeyboard, signIn, statusOf } from './helpers';

test.beforeEach(signIn);

test.describe('Settings from the API', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the race hex shows and races the number of customers the API names', async ({ page }) => {
    const purchases = Array.from({ length: 12 }, (_, index) => index === 0);
    await page.route('**/api/race/settings', (route) => route.fulfill({ json: { customers: 12, comics: 1 } }));
    await page.route(/\/api\/race\/(unsafe|atomic)/, (route) =>
      route.fulfill({ json: { success: 1, rejected: 11, orders: 1, stockLeft: 0, durationMs: 5, purchases } }),
    );
    await page.goto('/');
    await inspect(page);
    await openByKeyboard(page, 'Limited Edition Comics');
    const dialog = hexDialog(page);
    await expect(
      dialog.getByText('12 concurrent customers. 1 copy left. Different strategies.', { exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole('img', { name: '12 customers race for 1 limited edition comic' })).toContainText(
      '12 CLIENTS',
    );
    await expect(dialog.locator('.client')).toHaveCount(12);
    await dialog.getByRole('button', { name: 'ATOMIC' }).click();
    await dialog.getByRole('button', { name: 'Race ×12' }).click();
    await expect(statusOf(dialog)).toHaveText('CONSISTENT');
    await expect(dialog.locator('.client.lost')).toHaveCount(11);
  });
});
