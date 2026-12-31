import { test, expect } from '@playwright/test';

// Sign-up sends a real email, which CI cannot receive, so these tests answer the auth calls
// in the browser with the API's documented responses (#13). The feed tests use the real API.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };

function answer(page, path, status, body) {
  return page.route(`**/api/v1/auth/${path}`, route => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) }));
}

async function createAccount(page, email) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Full name').fill('Ana Silva');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('a-long-password');
  await page.getByRole('button', { name: 'Create account' }).click();
}

test('a student creates an account, confirms the email link and is asked to sign in', async ({ page }) => {
  await answer(page, 'signup', 202, { status: 'CHECK_EMAIL' });

  await createAccount(page, 'ana@isep.ipp.pt');
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
  await expect(page.getByText('ana@isep.ipp.pt')).toBeVisible();

  // Opening the emailed link.
  const link = await page.context().newPage();
  await answer(link, 'verify-email', 200, { status: 'VERIFIED' });
  await link.goto('/#verify-email=one-time-token');
  await expect(link.getByRole('heading', { name: 'Email confirmed.' })).toBeVisible();
  await expect(link).not.toHaveURL(/verify-email/);
  await link.getByRole('button', { name: 'Sign in' }).click();
  await expect(link.getByRole('alert')).toHaveText('Your email is confirmed. Sign in to continue.');
});

test('a wrong university domain is shown at the email field', async ({ page }) => {
  await answer(page, 'signup', 400, { code: 'UNSUPPORTED_EMAIL_DOMAIN', message: 'Use your host-university email address.' });

  await createAccount(page, 'ana@gmail.com');

  const email = page.getByLabel('University email');
  await expect(page.getByRole('alert')).toHaveText('Use your host-university email address.');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible();
});

test('signing in before confirming the email explains why and offers a new link', async ({ page }) => {
  await answer(page, 'login', 403, { code: 'ACCOUNT_NOT_ACTIVE', message: 'This account is not active' });
  await answer(page, 'resend-verification', 202, { status: 'CHECK_EMAIL' });

  await page.goto('/');
  await page.getByLabel('University email').fill('ana@isep.ipp.pt');
  await page.getByLabel('Password').fill('a-long-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.getByRole('alert')).toContainText('Confirm your email first');
  await page.getByRole('button', { name: 'Send a new link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
});

test('a student who forgot the password chooses a new one through the emailed link', async ({ page }) => {
  await answer(page, 'forgot-password', 202, { status: 'CHECK_EMAIL' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await page.getByLabel('University email').fill('ana@isep.ipp.pt');
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('status')).toContainText('If there is an account for ana@isep.ipp.pt');

  const link = await page.context().newPage();
  await answer(link, 'reset-password', 200, { status: 'PASSWORD_CHANGED' });
  await link.goto('/#reset-password=one-time-token');
  await expect(link).not.toHaveURL(/reset-password/);
  await link.getByLabel('New password').fill('a-new-long-password');
  await link.getByRole('button', { name: 'Save the new password' }).click();
  await expect(link.getByRole('alert')).toHaveText('Your password is changed. Sign in with the new one.');
});

test('"Keep me signed in" also holds in a new tab, until the student signs out in one of them', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('University email').fill('demo.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByLabel('Keep me signed in').check();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

  const second = await page.context().newPage();
  await second.goto('/');
  await second.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
