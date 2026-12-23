import { expect, test, type Page } from '@playwright/test';
import { boxOf, inspect, mazeHex, signIn, textOf, textProblems } from './helpers';

test.beforeEach(signIn);

test.describe('Maze', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  function maze(page: Page) {
    return page.locator('.mod-maze');
  }

  async function counter(page: Page, key: string) {
    return Number(await maze(page).locator(`[data-k=${key}]`).textContent());
  }

  const walkers = ['Trémaux', 'Drunk Mouse', 'Wall Hugger'];

  const mayGiveUp = ['Drunk Mouse', 'Wall Hugger'];

  test('each solver runs on the .NET API and every route it reports is valid', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    const seen = new Set<string>();

    for (let i = 0; i < 150 && seen.size < 9; i++) {
      await page.getByRole('button', { name: 'Finish run' }).click();
      await expect(maze(page).locator('.status')).toHaveText(/^(✓ PATH FOUND|✕ FAILED)$/);
      await expect(maze(page).locator('.info-src')).toHaveText('Ran on the .NET API.');
      const algorithm = await textOf(maze(page).locator('.alg'));
      expect(await counter(page, 'p')).toBeGreaterThan(0);

      if ((await maze(page).locator('.status').textContent()) === '✕ FAILED') {
        expect(mayGiveUp, algorithm).toContain(algorithm);
        await expect(maze(page).locator('.detail')).toHaveText(
          'MAZE BUILT: YES · REACHES GOAL: NO · PATH CONNECTED: YES',
        );
      } else {
        await expect(maze(page).locator('.detail')).toHaveText(
          'MAZE BUILT: YES · REACHES GOAL: YES · PATH CONNECTED: YES',
        );
      }

      const visited = await counter(page, 'v');
      const explored = await counter(page, 'e');
      const backtracks = await counter(page, 'b');
      expect(explored + backtracks).toBe(visited);

      if (!walkers.includes(algorithm)) {
        expect(backtracks, algorithm).toBe(0);
      }

      seen.add(algorithm);
      await page.getByRole('button', { name: 'Run another' }).click();
    }

    expect([...seen].sort()).toEqual([
      'A* Search',
      'Bidirectional BFS',
      'Breadth-First Search',
      'Depth-First Search',
      'Dijkstra',
      'Drunk Mouse',
      'Greedy Best-First',
      'Trémaux',
      'Wall Hugger',
    ]);
  });

  test('the maze comes from GET /api/maze/generation and is solved as served', async ({ page }) => {
    let served = { seed: -1, cells: [] as number[] };
    let posted = -2;
    page.on('response', async (response) => {
      if (response.url().includes('/api/maze/generation')) {
        served = (await response.json()).maze;
      }
    });
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/api/maze')) {
        posted = request.postDataJSON().seed;
      }
    });
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    await page.getByRole('button', { name: 'Finish run' }).click();
    await expect(maze(page).locator('.info-src')).toHaveText('Ran on the .NET API.');
    expect(served.cells).toHaveLength(900);
    expect(posted).toBe(served.seed);
    await expect(maze(page).locator('.solve-maze span')).toHaveCount(900);
    expect(await maze(page).locator('.solve-maze path').getAttribute('d')).toMatch(/^M/);
  });

  test('Run another solves the same maze again; New maze builds a fresh one first', async ({ page }) => {
    const generated: string[] = [];
    const solved: number[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());

      if (url.pathname === '/api/maze/generation') {
        generated.push(url.searchParams.get('seed') ?? '');
      }

      if (request.method() === 'POST' && url.pathname === '/api/maze') {
        solved.push(request.postDataJSON().seed);
      }
    });
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();

    for (const button of ['Run another', 'Run another', 'New maze']) {
      await page.getByRole('button', { name: 'Finish run' }).click();
      await expect(maze(page).locator('.detail')).toHaveText(/^MAZE BUILT: YES · /);
      await expect(maze(page).locator('[data-k=c]')).toHaveText('899');
      await expect(maze(page).locator('[data-k=l]')).toHaveText('126');
      await expect(maze(page).locator('.solve-maze :is(.entrance, .exit)')).toHaveCount(2);
      expect(await counter(page, 'p')).toBeGreaterThan(0);
      await page.getByRole('button', { name: button }).click();
    }

    await page.getByRole('button', { name: 'Finish run' }).click();
    await expect(maze(page).locator('.detail')).toHaveText(/^MAZE BUILT: YES · /);
    expect(generated).toHaveLength(2);
    expect(generated[1]).not.toBe(generated[0]);
    expect(solved.map(String)).toEqual([generated[0], generated[0], generated[0], generated[1]]);
  });

  test('Finish maze skips the build and leaves the solve to play', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    await page.getByRole('button', { name: 'Finish maze' }).click();
    await expect(maze(page).locator('[data-k=c]')).toHaveText('899');
    await expect(maze(page).locator('.solve-maze :is(.entrance, .exit)')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Finish maze' })).toBeDisabled();
    expect(await counter(page, 'v')).toBe(0);
    await expect(maze(page).locator('.status')).toHaveText('PAUSED');
    await page.getByRole('button', { name: 'Finish run' }).click();
    await expect(maze(page).locator('.status')).toHaveText(/^(✓ PATH FOUND|✕ FAILED)$/);
    await page.getByRole('button', { name: 'Run another' }).click();
    await expect(page.getByRole('button', { name: 'Finish maze' })).toBeDisabled();
  });

  test('when the API is unreachable the run says so instead of solving', async ({ page }) => {
    await page.route('**/api/maze**', (route) => route.abort());
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    await page.getByRole('button', { name: 'Finish run' }).click();
    await expect(maze(page).locator('.status')).toHaveText('✕ API UNREACHABLE');
    await expect(maze(page).locator('.info-src')).toHaveText('The .NET API is unreachable.');
  });

  test('Race tab races five solvers on one maze and marks the guess right only for the winner', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    await page.getByRole('button', { name: 'Race', exact: true }).click();
    const picks = maze(page).locator('.race-picks button');
    await expect(picks).toHaveCount(5);
    await expect(maze(page).locator('.race-maze :is(.entrance, .exit)')).toHaveCount(2);
    await expect(maze(page).locator('.solve-maze')).toBeHidden();

    await picks.first().click();
    await expect(maze(page).locator('.race-status')).toHaveText(
      /^(✓ You guessed it! |✕ ).+ (won|tied) in \d+ steps\.$/,
    );
    expect(await maze(page).locator('.race-picks button[data-won]').count()).toBeGreaterThan(0);
    const guessedWinner = (await picks.first().getAttribute('data-won')) !== null;
    await expect(picks.first()).toHaveAttribute('data-verdict', guessedWinner ? 'right' : 'wrong');
    await expect(maze(page).locator('.race-maze .route').first()).toBeVisible();
    await expect(maze(page).locator('.race-maze .mine')).toHaveCount(1);

    await page.getByRole('button', { name: 'Solve', exact: true }).click();
    await expect(maze(page).locator('.solve-maze')).toBeVisible();
    await expect(maze(page).locator('.maze-race')).toBeHidden();
  });

  test('Tab reaches both module hexes; Esc returns focus to the maze hex', async ({ page }) => {
    await page.goto('/');
    await inspect(page);

    for (let i = 0; i < 6 && !(await mazeHex(page).evaluate((element) => element === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }

    await expect(mazeHex(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('dialog.open-hex')).toHaveAttribute('aria-label', 'Maze');
    await page.keyboard.press('Escape');
    await expect(mazeHex(page)).toBeFocused();
  });

  test('maze text is readable (>= 12 px, >= 4.5:1) in the cell and open views', async ({ page }) => {
    await page.goto('/');
    await inspect(page);
    const box = await boxOf(mazeHex(page));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(mazeHex(page)).toHaveClass(/active/);
    expect(await textProblems(page)).toEqual([]);
    await mazeHex(page).click();
    expect(await textProblems(page)).toEqual([]);
  });

  test('the page lists exactly the maze solvers the API supports', async ({ page }) => {
    await page.goto('/');
    const keys = await page.evaluate(async () => {
      const { SOLVERS } = await import('/src/features/maze/maze.ts');
      const { algorithms } = await (await fetch('/api/maze/algorithms')).json();

      return { page: SOLVERS.map((solver: { key: string }) => solver.key), api: algorithms };
    });
    expect(keys.page).toEqual(keys.api);
  });

  test('the maze is drawn in the size the API serves', async ({ page }) => {
    const served = { width: 2, height: 2, cells: [5, 3, 5, 6], entrance: 0, exit: 2, seed: 1 };
    const route = [0, 1, 3, 2];
    await page.route('**/api/maze/generation**', (request) =>
      request.fulfill({
        json: {
          maze: served,
          steps: [
            { type: 'carve', cell: 0, side: 2 },
            { type: 'carve', cell: 1, side: 4 },
            { type: 'carve', cell: 3, side: 8 },
            { type: 'door', cell: 0, side: 8 },
            { type: 'door', cell: 2, side: 8 },
          ],
        },
      }),
    );
    await page.route('**/api/maze', (request) =>
      request.fulfill({
        json: { steps: ['visit', 'path'].flatMap((type) => route.map((index) => ({ type, index }))) },
      }),
    );
    await page.goto('/');
    await inspect(page);
    await mazeHex(page).click();
    await page.getByRole('button', { name: 'Finish run' }).click();
    await expect(page.locator('.mod-maze .mod-status .status')).toHaveText('✓ PATH FOUND');
    await expect(page.locator('.solve-maze span')).toHaveCount(4);
    await expect(page.locator('.solve-maze svg')).toHaveAttribute('viewBox', '0 0 2 2');
  });
});
