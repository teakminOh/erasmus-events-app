import { test, expect } from '@playwright/test';

async function login(page) {
  await page.goto('/');
  await page.getByLabel('University email').fill('demo.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

// Read the count shown on the detail page, so the test doesn't depend on how many others are going (#72).
async function goingCount(page) {
  const text = await page.getByRole('main').getByText(/^\d+ going$/).textContent();
  return Number.parseInt(text, 10);
}

test('student finds an event, joins once and can leave after reloading', async ({ page }) => {
  await login(page);
  const card = page.locator('ul.events').getByRole('button', { name: /Welcome Party/ });
  await card.click();
  await expect(page.getByRole('heading', { name: 'Welcome Party' })).toBeVisible();
  const before = await goingCount(page);
  await page.getByRole('button', { name: 'I’m going' }).click();
  await expect(page.getByRole('main').getByText(`${before + 1} going`, { exact: true })).toBeVisible();
  await page.reload();
  await card.click();
  // The feed's cards show a count too, so wait for the event's own page.
  await expect(page.getByRole('heading', { name: 'Welcome Party' })).toBeVisible();
  await expect(page.getByRole('main').getByText(`${before + 1} going`, { exact: true })).toBeVisible();
  // F30: it is under "My events" too, until the student leaves it.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'My events' }).click();
  await page.locator('ul.my-events').getByRole('button', { name: /Welcome Party/ }).click();
  await page.getByRole('button', { name: 'Not going anymore' }).click();
  await expect(page.getByRole('main').getByText(`${before} going`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '← My events' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'My events' })).toBeVisible();
  await expect(page.locator('ul.my-events').getByRole('button', { name: /Welcome Party/ })).toHaveCount(0);
});

test('the browser’s back button closes an event and shows the screen it was opened from', async ({ page }) => {
  await login(page);
  await page.locator('ul.events').getByRole('button', { name: /Welcome Party/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome Party' })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Plans and events' })).toBeVisible();
  await expect(page.locator('ul.events').getByRole('button', { name: /Welcome Party/ })).toBeFocused();
  await page.goForward();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome Party' })).toBeVisible();
});

test('expired credentials return the student to login', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('events-token', 'expired'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText('Your session expired. Sign in again.');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
