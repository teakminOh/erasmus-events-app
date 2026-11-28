import { test, expect } from '@playwright/test';

async function login(page) {
  await page.goto('/');
  await page.getByLabel('University email').fill('demo.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('student finds an event, joins once and can leave after reloading', async ({ page }) => {
  await login(page);
  const card = page.getByRole('button', { name: /Welcome Party/ });
  await card.click();
  await expect(page.getByRole('heading', { name: 'Welcome Party' })).toBeVisible();
  await expect(page.getByText('0 going', {exact: true})).toBeVisible();
  await page.getByRole('button', { name: 'I’m going' }).click();
  await expect(page.getByText('1 going', {exact: true})).toBeVisible();
  await page.reload();
  await card.click();
  await page.getByRole('button', { name: 'Not going anymore' }).click();
  await expect(page.getByText('0 going', {exact: true})).toBeVisible();
});

test('expired credentials return the student to login', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('events-token', 'expired'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText('Your session expired. Sign in again.');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
