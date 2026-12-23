import { expect, test } from '@playwright/test';
import { inspect, openByKeyboard, signIn } from './helpers';

test.beforeEach(signIn);

test('Without a session only the Login hex can be opened; signing in unlocks the rest', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await expect(page.locator('.comb .hex.module')).toHaveCount(1);
  await expect(page.locator('.comb .hex.module')).toHaveAttribute('aria-label', 'Open Login');
  expect((await page.request.get('/api/sort/algorithms')).status()).toBe(401);
  await page.locator('.hex[aria-label="Open Login"]').click();
  const form = page.locator('dialog .login-form');
  await form.getByLabel('Username').fill('Test');
  await form.locator('input[name=password]').fill('test');
  await form.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('dialog.open-hex')).toBeHidden();
  await expect(page.locator('.comb .hex.module')).toHaveCount(7);
  await expect(page.locator('.hex[aria-label="Open Login"] .signed-in')).toHaveText(/SIGNED IN\s*Test/i);
  await page.reload();
  await inspect(page);
  await expect(page.locator('.comb .hex.module')).toHaveCount(7);
});

test('Picking a suggested username fills the Remind password field and stays there', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await page.locator('.hex[aria-label="Open Login"]').click();
  await page.getByRole('button', { name: 'Forgot username or password?' }).click();
  const form = page.locator('dialog .recover-form');
  await form.getByLabel('Username').fill('adam');
  await form.getByRole('button', { name: 'Remind password' }).click();
  await form.getByRole('button', { name: 'Admin', exact: true }).click();
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Username')).toHaveValue('Admin');
  await expect(form.getByLabel('Username')).toBeFocused();
});

test('Repeated failed sign-ins escalate the forgot hint and then switch to recovery', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.goto('/');
  await inspect(page);
  await page.locator('.hex[aria-label="Open Login"]').click();
  const form = page.locator('dialog .login-form');
  const forgot = form.getByRole('button', { name: 'Forgot username or password?' });
  const about = page.locator('#login-about');

  function fontSize() {
    return forgot.evaluate((button) => parseFloat(getComputedStyle(button).fontSize));
  }

  async function failSignIn() {
    await form.getByLabel('Username').fill('nobody');
    await form.locator('input[name=password]').fill('wrong');
    await form.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('dialog .mod-login .status')).not.toHaveText('SENDING…');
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
  await expect(page.locator('dialog .recover-form')).toBeVisible();
  await expect(page.locator('dialog .recover-note')).toHaveText(/You clearly don't remember your credentials/);
});

test('An unreachable API does not count as a failed sign-in', async ({ page }) => {
  await page.request.post('/api/auth/logout');
  await page.route('**/api/auth/login', (route) => route.abort());
  await page.goto('/');
  await inspect(page);
  await openByKeyboard(page, 'Login');
  const form = page.locator('dialog .login-form');
  await form.getByLabel('Username').fill('Test');
  await form.locator('input[name=password]').fill('test');

  for (let attempt = 1; attempt <= 8; attempt++) {
    const failed = page.waitForEvent('requestfailed');
    await form.getByRole('button', { name: 'Sign in' }).click();
    await failed;
    await expect(page.locator('dialog .mod-login .status')).toHaveText('✕ API UNREACHABLE');
  }

  await expect(form).toBeVisible();
  await expect(form.getByRole('button', { name: 'Forgot username or password?' })).not.toHaveClass(/nudge/);
});
