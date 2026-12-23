import { expect, test, type Page } from '@playwright/test';
import {
  closeHex,
  hexButton,
  hexDialog,
  inspect,
  MODULE_NAMES,
  openByKeyboard,
  signIn,
  statusOf,
  textProblems,
} from './helpers';

test.beforeEach(signIn);

async function layoutProblems(page: Page) {
  return hexDialog(page).evaluate((dialog) => {
    const hexagon = dialog.querySelector('.hex.big');
    const module = dialog.querySelector('.mod');

    if (!hexagon || !module) {
      throw new Error('No hex is open');
    }

    const outline = hexagon.getBoundingClientRect();
    const shoulder = matchMedia('(min-width: 1080px)').matches ? outline.height / 4 : 40;
    const box = module.getBoundingClientRect();
    const problems: string[] = [];

    function inside(x: number, y: number) {
      const across = (x - outline.left) / outline.width;
      const edge = shoulder * Math.abs(1 - 2 * across);

      return across >= 0 && across <= 1 && y >= outline.top + edge && y <= outline.bottom - edge;
    }

    if (![box.left, box.right].every((x) => inside(x, box.top) && inside(x, box.bottom))) {
      problems.push('sticks out of the hexagon');
    }

    const right = Math.max(
      ...[
        ...module.querySelectorAll(
          ':scope > :not([popover]), .obs-tabs > *, .race-modes > *, .counters > *, .obs-panel > *',
        ),
      ].map((element) => element.getBoundingClientRect().right),
    );

    if (right > box.right + 1) {
      problems.push(`is cut off by ${right - box.right}px on the right`);
    }

    if (innerWidth >= 1440 && module.scrollHeight > module.clientHeight) {
      problems.push('needs scrolling on a large screen');
    }

    return problems;
  });
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]) {
  test.describe(`Every open hex at ${size.width}px`, () => {
    test.use({ viewport: size });

    for (const name of MODULE_NAMES) {
      test(`${name} fits the hexagon and is readable`, async ({ page }) => {
        await page.goto('/');
        await inspect(page);
        await hexButton(page, name).focus();
        await page.waitForTimeout(400);
        expect(await textProblems(page)).toEqual([]);
        await page.keyboard.press('Enter');
        await expect(hexDialog(page)).toBeVisible();
        const tabs = await hexDialog(page)
          .getByRole('group', { name: /^(View|Strategy)$/ })
          .getByRole('button')
          .all();

        for (const tab of tabs.length ? tabs : [page.locator('dialog .mod-head')]) {
          await tab.click();
          await expect.poll(() => layoutProblems(page)).toEqual([]);
          expect(await textProblems(page)).toEqual([]);
        }
      });
    }
  });
}

test('Enter and Space open the help of every hex', async ({ page }) => {
  await page.goto('/');
  await inspect(page);

  for (const name of MODULE_NAMES) {
    await openByKeyboard(page, name);

    for (const key of ['Enter', 'Space']) {
      await hexDialog(page)
        .getByRole('button', { name: /^About / })
        .focus();
      await page.keyboard.press(key);
      await expect(page.locator('dialog .info:popover-open')).toHaveCount(1);
      await hexDialog(page).getByRole('button', { name: 'Close info' }).click();
      await expect(page.locator('dialog .info:popover-open')).toHaveCount(0);
    }

    await closeHex(page);
  }
});

test('A rate limit is named as a rate limit in every hex behind the login', async ({ page }) => {
  await page.goto('/');
  await page.route(/\/api\/(?!(race|cache)\/settings)(sort|maze|race|cache|quotes|observability)/, (route) =>
    route.fulfill({ status: 429 }),
  );
  await inspect(page);

  for (const name of MODULE_NAMES.filter((candidate) => candidate !== 'Login')) {
    await openByKeyboard(page, name);

    if (name === 'Limited Edition Comics') {
      await page.getByRole('button', { name: 'Race ×20' }).click();
    }

    await expect(statusOf(hexDialog(page))).toHaveText('✕ TOO MANY REQUESTS: WAIT A MINUTE');
    await expect(statusOf(hexDialog(page))).toBeVisible();
    await closeHex(page);
  }
});

test.describe('Settings from the API', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a failed settings request shows an error and the next visit recovers', async ({ page }) => {
    let failing = true;
    await page.route(/\/api\/(race|cache)\/settings/, (route) =>
      failing ? route.fulfill({ status: 500 }) : route.continue(),
    );
    await page.goto('/');
    await inspect(page);

    for (const name of ['Limited Edition Comics', 'Adaptive Cache']) {
      failing = true;
      await openByKeyboard(page, name);
      await expect(page.locator('dialog .mod')).toHaveAttribute('data-result', 'failed');
      failing = false;
      await closeHex(page);
      await openByKeyboard(page, name);
      await expect(statusOf(hexDialog(page))).toHaveText(/READY|POSTGRESQL DIRECT/);
      await expect(page.locator('dialog [data-setting]').first()).toHaveText(/^\d+$/);
      await closeHex(page);
    }
  });
});
