import { expect, test } from '@playwright/test';
import { closeHex, inspect, mazeHex, openByKeyboard, signIn, sleep, sortHex } from './helpers';

test.beforeEach(signIn);

test.describe('Light bulb', () => {
  test('stays hidden until Ctrl+Alt+Shift+O', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Meta+Alt+Shift+KeyO');
    await expect(page.locator('.bulb-btn')).toBeHidden();
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await expect(page.locator('.bulb-btn')).toBeVisible();
  });

  test('lights the honeycomb after the signal and turns it off again', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await page.locator('.bulb-btn').click();
    await expect(page.locator('.bulb-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.signals')).toHaveCount(1);
    await expect(page.locator('.comb')).toHaveClass(/lit/);
    await page.locator('.bulb-btn').click();
    await expect(page.locator('.comb')).not.toHaveClass(/lit/);
  });

  test('inspect and the light switch each other off', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await inspect(page);
    await page.locator('.bulb-btn').click();
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.bulb-btn')).toHaveAttribute('aria-pressed', 'true');
    await inspect(page);
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.bulb-btn')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.comb')).not.toHaveClass(/lit/);
  });

  test('with the light on every module opens by click or keyboard', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await page.locator('.bulb-btn').click();
    await sortHex(page).click();
    await expect(page.locator('.open-hex')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.open-hex')).toBeHidden();
    await expect(page.locator('.bulb-btn')).toHaveAttribute('aria-pressed', 'true');
    await mazeHex(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.open-hex')).toBeVisible();
  });

  test('with the light on the race hex races again after its settings failed once', async ({ page }) => {
    let failing = true;
    await page.route('**/api/race/settings', (route) => (failing ? route.fulfill({ status: 500 }) : route.continue()));
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await page.locator('.bulb-btn').click();
    await expect(page.locator('.mod-race')).toHaveAttribute('data-result', 'failed');
    failing = false;
    await openByKeyboard(page, 'Limited Edition Comics');
    await expect(page.locator('dialog .status')).toHaveText('READY');
    await closeHex(page);
    await expect(page.locator('.mod-race .race-flow')).toHaveAttribute('data-state', 'oversold');
  });

  test('with the light on an open race hex races only when asked and keeps the result', async ({ page }) => {
    const longerThanOneLoop = 3500;
    let races = 0;
    page.on('request', (request) => {
      if (/\/api\/race\/(unsafe|atomic)$/.test(request.url())) {
        races++;
      }
    });
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await page.locator('.bulb-btn').click();
    await expect.poll(() => races).toBeGreaterThan(0);
    await openByKeyboard(page, 'Limited Edition Comics');
    await expect(page.locator('dialog .status')).toHaveText('READY');
    races = 0;
    await sleep(longerThanOneLoop);
    expect(races).toBe(0);

    await page.getByRole('button', { name: 'ATOMIC' }).click();
    await page.getByRole('button', { name: 'Race ×20' }).click();
    await expect(page.locator('dialog .status')).toHaveText('CONSISTENT');
    await sleep(longerThanOneLoop);
    await expect(page.locator('dialog .status')).toHaveText('CONSISTENT');
    expect(races).toBe(1);

    await closeHex(page);
    await expect.poll(() => races).toBeGreaterThan(1);
  });

  test('signing out with the light on leaves no hex marked as failed', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+Alt+Shift+KeyO');
    await page.locator('.bulb-btn').click();
    await page.waitForTimeout(1500);
    await page.locator('.hex[aria-label="Open Login"]').click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForTimeout(3000);
    const backgrounds = await page
      .locator('.hex')
      .evaluateAll((hexes) => hexes.map((hex) => getComputedStyle(hex).backgroundColor));
    expect(backgrounds).not.toContain('rgb(154, 92, 92)');
  });

  test('appears on the 50th click anywhere and hides again after reload', async ({ page }) => {
    await page.goto('/');
    for (let i = 0; i < 49; i++) {
      await page.mouse.click(10, 10);
    }

    await expect(page.locator('.bulb-btn')).toBeHidden();
    await page.mouse.click(10, 10);
    await expect(page.locator('.bulb-btn')).toBeVisible();
    await page.reload();
    await expect(page.locator('.bulb-btn')).toBeHidden();
  });
});
