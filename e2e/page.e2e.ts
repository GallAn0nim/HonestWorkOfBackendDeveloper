import { expect, test } from '@playwright/test';
import { boxOf, inspect, signIn, sortHex, textProblems } from './helpers';

test.beforeEach(signIn);

const NAME = 'Oskar Gruszczyński';

test('1. Without JS: name, tagline and three working links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NAME);
  await expect(page.getByText('Honest work of a backend developer')).toBeVisible();
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/GallAn0nim');
  await expect(page.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.linkedin\.com\/in\//,
  );
  await expect(page.getByRole('link', { name: 'Curriculum Vitae' })).toHaveAttribute('href', '/api/cv');
  await expect(page.getByRole('link', { name: 'Contact me' })).toHaveAttribute('href', /^mailto:.+@.+/);
  await expect(page.locator('.inspect-btn')).toBeHidden();
  await context.close();
});

test('1b. CV link target exists', async ({ request }) => {
  expect((await request.get('/api/cv')).headers()['content-type']).toContain('application/pdf');
});

test('1c. CV opens for viewing in a new tab instead of downloading', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Curriculum Vitae' })).toHaveAttribute('target', '_blank');
  expect((await request.get('/api/cv')).headers()['content-disposition']).toMatch(/^inline;.*CV-en\.pdf/);
});

test('2. First Tab focuses GitHub; nothing hidden gets focus while inspection is off', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'GitHub' })).toBeFocused();

  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.world, dialog'))).toBe(false);
  }
});

test.describe('3. Inspection on and off', () => {
  test('mouse: click on, click off, Esc off', async ({ page }) => {
    await page.goto('/');
    const button = page.locator('.inspect-btn');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.inspect-label')).toHaveText('stop');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.inspect-label')).toHaveText('inspect');
    await button.click();
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(await page.locator('.world').evaluate((element) => (element as HTMLElement).inert)).toBe(true);
  });

  test('keyboard: Enter on, arrows move, Tab reaches hex, Enter opens, Esc closes innermost first', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('.inspect-btn').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'true');

    function lensX() {
      return page
        .locator('.comb')
        .evaluate((element) => parseFloat((element as HTMLElement).style.getPropertyValue('--lens-x')));
    }

    const startX = await lensX();
    await page.keyboard.press('ArrowLeft');
    expect(await lensX()).toBeLessThan(startX);

    for (let i = 0; i < 5 && !(await sortHex(page).evaluate((element) => element === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }

    await expect(sortHex(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('dialog.open-hex')).toBeVisible();
    await page.getByRole('button', { name: /^About / }).click();
    await expect(page.locator('#sort-about')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#sort-about')).toBeHidden();
    await expect(page.getByRole('button', { name: /^About / })).toBeFocused();
    await expect(page.locator('dialog.open-hex')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.open-hex')).toBeHidden();
    await expect(sortHex(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('3/4. tap toggles; the lens is drawn ~80 px above the finger', async ({ page }) => {
    await page.goto('/');
    await page.locator('.inspect-btn').tap();
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'true');
    const finger = { x: 195, y: 600 };
    await page.evaluate(({ x, y }) => {
      function touch(type: string, offsetY: number) {
        document.elementFromPoint(x, y + offsetY)?.dispatchEvent(
          new PointerEvent(type, {
            pointerType: 'touch',
            clientX: x,
            clientY: y + offsetY,
            buttons: 1,
            bubbles: true,
          }),
        );
      }

      touch('pointerdown', 0);
      touch('pointermove', 20);
    }, finger);
    const ring = await boxOf(page.locator('.lens-ring'));
    expect(ring.x + ring.width / 2).toBeCloseTo(finger.x, 0);
    expect(ring.y + ring.height / 2).toBeCloseTo(finger.y + 20 - 80, 0);
    await page.locator('.inspect-btn').tap();
    await expect(page.locator('.inspect-btn')).toHaveAttribute('aria-pressed', 'false');
  });

  test('links have >= 44 px tap height', async ({ page }) => {
    await page.goto('/');

    for (const link of await page.locator('nav a').all()) {
      expect((await boxOf(link)).height).toBeGreaterThanOrEqual(44);
    }
  });
});

test('9. All readable text is >= 12 px and >= 4.5:1 (off, inspecting, open, popover)', async ({ page }) => {
  await page.goto('/');
  expect(await textProblems(page)).toEqual([]);
  await inspect(page);
  await page.waitForTimeout(400);
  expect(await textProblems(page)).toEqual([]);
  await sortHex(page).click();
  expect(await textProblems(page)).toEqual([]);
  await page.getByRole('button', { name: /^About / }).click();
  expect(await textProblems(page)).toEqual([]);
});

test.describe('10. 375 px', () => {
  test.use({ viewport: { width: 375, height: 667 } });
  test('no horizontal scroll; magnifier and links reachable; every hex fully on screen', async ({ page }) => {
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await expect(page.locator('.inspect-btn')).toBeInViewport({ ratio: 1 });

    for (const link of await page.locator('nav a').all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }

    for (const hex of await page.locator('.comb .hex:not([hidden])').all()) {
      const box = await boxOf(hex);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
    }
  });
});

test('12. Link preview tags carry the name', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(new RegExp(`${NAME}.*backend developer`));
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', new RegExp(NAME));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
});

test('13. Every hex has the same size', async ({ page }) => {
  await page.goto('/');
  const sizes = await page
    .locator('.comb .hex:not([hidden])')
    .evaluateAll((elements) =>
      elements.map((element) => `${(element as HTMLElement).offsetWidth}x${(element as HTMLElement).offsetHeight}`),
    );
  expect(sizes).toHaveLength(7);
  expect(new Set(sizes).size).toBe(1);
});

test('14. The lens shows one whole hex plus the edges of its neighbours', async ({ page }) => {
  await page.goto('/');
  const geometry = await page.evaluate(() => {
    const hexes = [...document.querySelectorAll<HTMLElement>('.comb .hex:not([hidden])')];
    const first = hexes[0];
    const second = hexes[1];

    if (!first || !second) {
      throw new Error('The honeycomb has too few hexes');
    }

    return {
      lensRadius: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lens-r')),
      width: first.offsetWidth,
      height: first.offsetHeight,
      step: second.offsetLeft - first.offsetLeft,
    };
  });
  expect(geometry.lensRadius).toBeGreaterThanOrEqual(geometry.height / 2);
  expect(geometry.lensRadius).toBeGreaterThan(geometry.step - geometry.width / 2);
  expect(geometry.lensRadius).toBeLessThan(geometry.step + geometry.width / 2);
});

test('15. Opening Sorting shows the enlarged hex; Esc or ✕ closes it and focus returns to the hex', async ({
  page,
}) => {
  await page.goto('/');
  await inspect(page);
  await sortHex(page).click();
  const big = await boxOf(page.locator('dialog .hex.big'));
  expect(Math.round(big.width)).toBe(710);
  expect(Math.round(big.height)).toBe(820);
  await expect(page.locator('dialog .mod .counters')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('dialog.open-hex')).toBeHidden();
  await expect(sortHex(page)).toBeFocused();
  await sortHex(page).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.open-hex')).toBeHidden();
  await expect(sortHex(page)).toBeFocused();
  await expect(sortHex(page).locator('.mod')).toHaveCount(1);
});
