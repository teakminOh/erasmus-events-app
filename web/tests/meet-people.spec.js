import { test, expect } from '@playwright/test';

// F25 against the real API: a newcomer asks people to meet with one tap, and another student joins from the
// "Meet people this week" band and sees who's going.
async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

test('a student asks people for a coffee and another joins with one tap', async ({ browser }) => {
  const title = 'Coffee at Majestic ' + Date.now();
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await signIn(host, 'acceptance.student@uni-demo.pt');
  await expect(host.getByRole('heading', { name: 'New here? Meet people this week' })).toBeVisible();
  await host.getByRole('button', { name: /Coffee or a drink/ }).click();
  await expect(host.getByLabel('Places (optional)')).toHaveValue('4');
  await expect(host.getByLabel('Category')).toHaveValue('6a0c1f2e-0001-4c5e-9b1a-000000000004');
  // The feed is shared with the other tests: post under Parties, whose section is already first, so a plan
  // starting in two hours doesn't change the category order that filters.spec.js checks.
  await host.getByLabel('Category').selectOption({ label: 'Parties' });
  await host.getByLabel('Title').fill(title);
  await host.getByRole('textbox', { name: 'Place', exact: true }).fill('Majestic Café');
  await host.getByRole('button', { name: 'Post plan' }).click();
  await expect(host.getByRole('heading', { level: 1, name: title })).toBeVisible();

  await signIn(guest, 'demo.student@uni-demo.pt');
  await guest.getByRole('button', { name: 'I’m in: ' + title }).click();
  await expect(guest.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Who’s going' })).toBeVisible();
  await expect(guest.getByRole('main').getByText('1/4 going · 3 left')).toBeVisible();
});
