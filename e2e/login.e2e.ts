import { expect, test, type Page } from '@playwright/test';
import { hexButton, hexDialog, inspect, openByKeyboard, signIn, statusOf } from './helpers';

test.beforeEach(signIn);

function openableHexes(page: Page) {
  return page.getByRole('button', { name: /^Open / });
}

test('Without a session only the Login hex can be opened; signing in unlocks the rest', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await expect(openableHexes(page)).toHaveCount(1);
  await expect(hexButton(page, 'Login')).toBeVisible();
  expect((await page.request.get('/api/sort/algorithms')).status()).toBe(401);
  await hexButton(page, 'Login').click();
  const dialog = hexDialog(page);
  await dialog.getByRole('textbox', { name: 'Username' }).fill('Test');
  await dialog.getByLabel(/^Password/).fill('test');
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expect(dialog).toBeHidden();
  await expect(openableHexes(page)).toHaveCount(7);
  await expect(hexButton(page, 'Login').locator('.signed-in')).toHaveText(/SIGNED IN\s*Test/i);
  await page.reload();
  await inspect(page);
  await expect(openableHexes(page)).toHaveCount(7);
});

test('Picking a suggested username fills the Remind password field and stays there', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await hexButton(page, 'Login').click();
  await page.getByRole('button', { name: 'Forgot username or password?' }).click();
  const dialog = hexDialog(page);
  await dialog.getByRole('textbox', { name: 'Username' }).fill('adam');
  await dialog.getByRole('button', { name: 'Remind password' }).click();
  await dialog.getByRole('button', { name: 'Admin', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Remind password' })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Username' })).toHaveValue('Admin');
  await expect(dialog.getByRole('textbox', { name: 'Username' })).toBeFocused();
});

test('Repeated failed sign-ins escalate the forgot hint and then switch to recovery', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await hexButton(page, 'Login').click();
  const dialog = hexDialog(page);
  const forgot = dialog.getByRole('button', { name: 'Forgot username or password?' });
  const about = page.locator('#login-about');

  function fontSize() {
    return forgot.evaluate((button) => parseFloat(getComputedStyle(button).fontSize));
  }

  async function failSignIn() {
    await dialog.getByRole('textbox', { name: 'Username' }).fill('nobody');
    await dialog.getByLabel(/^Password/).fill('wrong');
    await dialog.getByRole('button', { name: 'Sign in' }).click();
    await expect(statusOf(dialog)).not.toHaveText('SENDING…');
  }

  const normalSize = await fontSize();

  for (let attempt = 1; attempt <= 3; attempt++) {
    await failSignIn();
  }

  await expect(forgot).toHaveClass(/nudge/);
  expect(await fontSize()).toBe(normalSize);
  await failSignIn();
  const grownSize = await fontSize();
  expect(grownSize).toBeGreaterThan(normalSize);
  await failSignIn();
  expect(await fontSize()).toBeGreaterThan(grownSize);
  await expect(about).toBeHidden();
  await failSignIn();
  await expect(about).toBeVisible();
  await expect(about.locator('.forgot-hint')).not.toHaveClass(/nudge/);
  await failSignIn();
  await expect(about.locator('.forgot-hint')).toHaveClass(/nudge/);
  await failSignIn();
  await expect(dialog.getByRole('button', { name: 'Remind password' })).toBeVisible();
  await expect(dialog.getByText(/You clearly don't remember your credentials/)).toBeVisible();
});

test('An unreachable API does not count as a failed sign-in', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.route('**/api/auth/login', (route) => route.abort());
  await page.goto('/');
  await inspect(page);
  await openByKeyboard(page, 'Login');
  const dialog = hexDialog(page);
  await dialog.getByRole('textbox', { name: 'Username' }).fill('Test');
  await dialog.getByLabel(/^Password/).fill('test');

  for (let attempt = 1; attempt <= 8; attempt++) {
    const failed = page.waitForEvent('requestfailed');
    await dialog.getByRole('button', { name: 'Sign in' }).click();
    await failed;
    await expect(statusOf(dialog)).toHaveText('✕ API UNREACHABLE');
  }

  await expect(dialog.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Forgot username or password?' })).not.toHaveClass(/nudge/);
});
