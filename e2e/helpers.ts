import { expect, type Locator, type Page } from '@playwright/test';

export async function signIn({ page }: { page: Page }) {
  await page.request.post('/api/auth/login', { data: { username: 'Test', password: 'test' } });
}

export function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export const MODULE_NAMES = [
  'Sorting Engine',
  'Maze',
  'Adaptive Cache',
  'Limited Edition Comics',
  '(In)Sanity Check',
  'Observability',
  'Login',
];

export function inspectButton(page: Page) {
  return page.getByRole('button', { name: 'Inspect hidden layer' });
}

export function lightBulb(page: Page) {
  return page.getByRole('button', { name: 'Light bulb' });
}

export function hexButton(page: Page, name: string) {
  return page.getByRole('button', { name: `Open ${name}`, exact: true });
}

export function openHex(page: Page) {
  return page.getByRole('dialog');
}

export function moduleOf(page: Page, name: string) {
  return page.getByRole('region', { name, exact: true });
}

export function statusOf(scope: Locator) {
  // The <output> of the speed control has the status role too.
  return scope.getByRole('status').and(scope.page().locator('[role=status]'));
}

export function inspect(page: Page) {
  return inspectButton(page).click();
}

export function sortHex(page: Page) {
  return hexButton(page, 'Sorting Engine');
}

export function mazeHex(page: Page) {
  return hexButton(page, 'Maze');
}

export async function openByKeyboard(page: Page, name: string) {
  await hexButton(page, name).focus();
  await page.keyboard.press('Enter');
  await expect(openHex(page)).toBeVisible();
}

export async function closeHex(page: Page) {
  await openHex(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('dialog .mod')).toHaveCount(0);
}

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();

  if (!box) {
    throw new Error(`Not visible: ${locator}`);
  }

  return box;
}

export async function textOf(locator: Locator) {
  return (await locator.textContent()) ?? '';
}

export async function textProblems(page: Page) {
  return page.evaluate(() => {
    const MIN_FONT_SIZE = 12;
    const MIN_CONTRAST = 4.5;

    function channels(colour: string) {
      return (colour.match(/[\d.]+/g) ?? []).map(Number);
    }

    function linear(channel: number) {
      const share = channel / 255;

      return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    }

    function luminance([red = 0, green = 0, blue = 0]: number[]) {
      return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
    }

    function backgroundOf(start: Element): number[] {
      for (let element: Element | null = start; element; element = element.parentElement) {
        const colour = channels(getComputedStyle(element).backgroundColor);

        if (colour.length === 3 || (colour[3] ?? 0) > 0.5) {
          return colour;
        }
      }

      return [0, 0, 0];
    }

    function scaleOf(element: Element) {
      if (element instanceof SVGGraphicsElement) {
        return element.getScreenCTM()?.a ?? 1;
      }

      const block = element.closest<HTMLElement>('.mod, body') ?? document.body;

      return block.getBoundingClientRect().width / block.offsetWidth;
    }

    const problems: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      const content = node.textContent?.trim();

      if (!element || !content || !element.checkVisibility({ visibilityProperty: true })) {
        continue;
      }

      if (element.closest('.world') && !element.closest('.hex.active')) {
        continue;
      }

      const style = getComputedStyle(element);
      const size = Math.round(parseFloat(style.fontSize) * scaleOf(element) * 10) / 10;
      const text = luminance(channels(element instanceof SVGElement ? style.fill : style.color));
      const background = luminance(backgroundOf(element));
      const ratio = (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05);

      if (size < MIN_FONT_SIZE || ratio < MIN_CONTRAST) {
        problems.push(`"${content.slice(0, 30)}" ${size}px ${ratio.toFixed(2)}:1`);
      }
    }

    return problems;
  });
}
