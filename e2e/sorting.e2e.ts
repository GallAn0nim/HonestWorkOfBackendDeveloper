import { expect, test, type Page } from '@playwright/test';
import { boxOf, inspect, signIn, sleep, sortHex, textOf } from './helpers';

test.beforeEach(signIn);

function status(page: Page) {
  return page.locator('.mod-sort .status').textContent();
}

async function compares(page: Page) {
  return Number(await page.locator('.mod-sort [data-k=c]').textContent());
}

async function hexCentre(page: Page) {
  const box = await boxOf(sortHex(page));

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const FINISHED = /VALID SORT|CONTRACT FAILED|STOPPED/;

async function finishRun(page: Page, algorithm: string) {
  for (let i = 0; i < 150 && (await page.locator('.mod-sort .alg').textContent()) !== algorithm; i++) {
    await page.getByRole('button', { name: 'Run another' }).click();
  }

  await expect(page.locator('.mod-sort .alg')).toHaveText(algorithm);
  await page.getByRole('button', { name: 'Run to end' }).click();
  await expect(page.locator('.mod-sort .status')).toHaveText(FINISHED);
}

test('5. No timers before the first inspection or after it ends', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(800);
  expect(await status(page)).toBe('IDLE');
  expect(await compares(page)).toBe(0);
  await inspect(page);
  const centre = await hexCentre(page);
  await page.mouse.move(centre.x, centre.y);
  await page.waitForTimeout(800);
  expect(await compares(page)).toBeGreaterThan(0);
  await inspect(page);
  const paused = await compares(page);
  await page.waitForTimeout(800);
  expect(await compares(page)).toBe(paused);
});

test('6. Leaving the module pauses it; returning resumes the same run', async ({ page }) => {
  await page.goto('/');
  await inspect(page);
  const centre = await hexCentre(page);
  await page.mouse.move(centre.x, centre.y);
  await page.waitForTimeout(600);
  const algorithm = await textOf(page.locator('.mod-sort .alg'));
  await page.mouse.move(20, 20);
  await expect(page.locator('.mod-sort .status')).toHaveText('PAUSED');
  const paused = await compares(page);
  await page.waitForTimeout(600);
  expect(await compares(page)).toBe(paused);
  await page.mouse.move(centre.x, centre.y);
  await expect(page.locator('.mod-sort .alg')).toHaveText(algorithm);
  await expect(page.locator('.mod-sort .status')).toHaveText('● RUNNING');
  await expect.poll(() => compares(page)).toBeGreaterThan(paused);
});

test.describe('7/11. results and reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('11. no autoplay; Step and Run to end work', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await page.waitForTimeout(600);
    expect(await status(page)).toBe('IDLE');
    await sortHex(page).click();
    await page.getByRole('button', { name: 'Step', exact: true }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText('PAUSED');
    expect((await compares(page)) + Number(await page.locator('.mod-sort [data-k=w]').textContent())).toBe(1);
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText(FINISHED);
  });

  for (const algorithm of ['Bubble Sort', 'Merge Sort']) {
    test(`7. ${algorithm} ends in ✓ VALID SORT`, async ({ page }) => {
      await page.goto('/');
      await inspect(page);
      await sortHex(page).click();
      await finishRun(page, algorithm);
      await expect(page.locator('.mod-sort .status')).toHaveText('✓ VALID SORT');
      await expect(page.locator('.mod-sort .detail')).toHaveText('ORDERED: YES · VALUES PRESERVED: YES');
      await expect(page.locator('.mod-sort [data-k=n]')).toHaveText('12 / 12');
    });
  }

  test('7. Bogo Sort stops at the step budget', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();
    await finishRun(page, 'Bogo Sort');
    await expect(page.locator('.mod-sort .status')).toHaveText('STOPPED: budget');
  });

  test('7. Purge Sort ends in ✓ VALID SORT with removed values marked', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();

    for (let i = 0; i < 5; i++) {
      await finishRun(page, 'Purge Sort');

      if ((await textOf(page.locator('.mod-sort .detail'))).endsWith('PRESERVED: NO')) {
        break;
      }

      await page.getByRole('button', { name: 'Run another' }).click();
    }

    await expect(page.locator('.mod-sort .status')).toHaveText('✓ VALID SORT');
    await expect(page.locator('.mod-sort .detail')).toHaveText('ORDERED: YES · VALUES PRESERVED: NO');
    const removed = await page.locator('.mod-sort .bars span.removed').count();
    expect(removed).toBeGreaterThan(0);
    await expect(page.locator('.mod-sort .marks span', { hasText: '✕' })).toHaveCount(removed);
    await expect(page.locator('.mod-sort .bars span')).toHaveCount(12);
    await expect(page.locator('.mod-sort [data-k=n]')).toHaveText(`${12 - removed} / 12`);
  });
});

test.describe('.NET API', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  async function openInfoAfterRun(page: Page) {
    await sortHex(page).click();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText(FINISHED);
    await page.getByRole('button', { name: /^About / }).click();
  }

  test('a run plays operations computed by the API; nothing is sent before inspection', async ({ page }) => {
    const calls: string[] = [];
    let served: number[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/sort')) {
        calls.push(`${request.method()} ${new URL(request.url()).pathname} ${request.postData() ?? ''}`);
      }
    });
    page.on('response', async (response) => {
      if (response.url().includes('/api/sort/random')) {
        served = (await response.json()).input;
      }
    });
    await page.goto('/');
    await page.waitForTimeout(500);
    expect(calls).toHaveLength(0);
    await inspect(page);
    await openInfoAfterRun(page);
    await expect(page.locator('.mod-sort .info-src')).toHaveText('Ran on the .NET API.');
    expect(calls).toHaveLength(2);
    expect(calls[0]).toBe('GET /api/sort/random ');
    expect(calls[1]).toMatch(/^POST \/api\/sort /);
    const posted = JSON.parse((calls[1] ?? '').replace('POST /api/sort ', ''));
    expect(posted).toMatchObject({
      algorithm: expect.stringMatching(/^(bubble|selection|insertion|quick|merge|heap|shell|cycle|bogo|bozo|purge)$/),
    });
    expect(posted.input).toEqual(served);
    expect(served).toHaveLength(12);
  });

  test('the API rejects oversized bodies with 413 before reading them', async ({ page }) => {
    const response = await page.request.post('http://localhost:5280/api/sort', {
      data: { algorithm: 'merge', input: Array(2000).fill(50) },
    });
    expect(response.status()).toBe(413);
  });

  test('the page lists exactly the algorithms the API supports', async ({ page }) => {
    await page.goto('/');
    const keys = await page.evaluate(async () => {
      const { ALGORITHMS } = await import('/src/features/sorting/sorting.ts');
      const { algorithms } = await (await fetch('/api/sort/algorithms')).json();

      return { page: ALGORITHMS.map((algorithm: { key: string }) => algorithm.key), api: algorithms };
    });
    expect(keys.page).toEqual(keys.api);
  });

  test('Run another while the API is slow: the old answer is thrown away', async ({ page }) => {
    let first = true;
    await page.route('**/api/sort', async (route) => {
      if (first) {
        first = false;
        await sleep(1200);
      }

      await route.continue().catch(() => {});
    });
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await page.getByRole('button', { name: 'Run another' }).click();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText(FINISHED);

    function snapshot() {
      return Promise.all(
        ['.status', '.detail', '[data-k=c]', '[data-k=w]', '[data-k=n]'].map((selector) =>
          page.locator(`.mod-sort ${selector}`).textContent(),
        ),
      );
    }

    const before = await snapshot();
    await page.waitForTimeout(1500);
    expect(await snapshot()).toEqual(before);
  });

  test('a hanging API ends the run within one 2-second limit', async ({ page }) => {
    await page.route('**/api/sort/random*', async (route) => {
      await sleep(1500);
      await route.continue().catch(() => {});
    });
    await page.route('**/api/sort', async (route) => {
      await sleep(5000);
      await route.continue().catch(() => {});
    });
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();
    const startedAt = Date.now();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText('✕ API UNREACHABLE', { timeout: 6000 });
    expect(Date.now() - startedAt).toBeLessThan(2800);
    await expect(page.locator('.mod-sort .info-src')).toHaveText('The .NET API is unreachable.');
  });

  test('when the API is unreachable the run says so instead of sorting', async ({ page }) => {
    await page.route('**/api/sort**', (route) => route.abort());
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText('✕ API UNREACHABLE');
    await page.getByRole('button', { name: /^About / }).click();
    await expect(page.locator('.mod-sort .info-src')).toHaveText('The .NET API is unreachable.');
  });

  test('a malformed API answer shows ✕ ERROR instead of a wrong result', async ({ page }) => {
    await page.route('**/api/sort', (route) =>
      route.fulfill({ json: { steps: [{ type: 'write', index: 99, value: 1 }] } }),
    );
    await page.goto('/');
    await inspect(page);
    await sortHex(page).click();
    await page.getByRole('button', { name: 'Run to end' }).click();
    await expect(page.locator('.mod-sort .status')).toHaveText('✕ ERROR');
  });
});

test('Speed buttons change the playback speed between 0.25x and 8x', async ({ page }) => {
  await page.goto('/');
  await inspect(page);
  await sortHex(page).click();
  const speed = page.locator('dialog .mod-sort .speed');
  await expect(speed.locator('output')).toHaveText('1×');

  for (let i = 0; i < 3; i++) {
    await speed.getByRole('button', { name: 'Faster' }).click();
  }

  await expect(speed.locator('output')).toHaveText('8×');
  await expect(speed.getByRole('button', { name: 'Faster' })).toBeDisabled();

  for (let i = 0; i < 5; i++) {
    await speed.getByRole('button', { name: 'Slower' }).click();
  }

  await expect(speed.locator('output')).toHaveText('0.25×');
  await expect(speed.getByRole('button', { name: 'Slower' })).toBeDisabled();
});
