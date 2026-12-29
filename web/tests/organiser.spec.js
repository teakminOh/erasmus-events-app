import { test, expect } from '@playwright/test';

// F3 / #25 against the real API, with the seeded organiser (Erasmus Student Network).
async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

test('an organiser publishes, edits and cancels an event', async ({ page }) => {
  const title = 'Tram tour ' + Date.now();
  await signIn(page, 'demo.organiser@uni-demo.pt');

  await page.getByRole('button', { name: 'New event' }).click();
  await page.getByRole('button', { name: 'Publish event' }).click();
  await expect(page.getByLabel('Title')).toHaveAccessibleDescription('Enter a title.');

  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Starts').fill('2099-06-01T18:00');
  await page.getByLabel('Ends', { exact: true }).fill('2099-06-01T21:00');
  await page.getByRole('textbox', { name: 'Place', exact: true }).fill('Praça da Liberdade');
  await page.getByLabel('Category').selectOption({ label: 'Culture' });
  await page.getByRole('button', { name: 'Publish event' }).click();

  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByText('Organised by Erasmus Student Network')).toBeVisible();

  await page.getByRole('button', { name: 'Edit event' }).click();
  await page.getByRole('textbox', { name: 'Place', exact: true }).fill('Ribeira');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('The time or place changed')).toBeVisible();
  await expect(page.getByText(/Ribeira/)).toBeVisible();

  await page.getByRole('button', { name: 'Cancel event' }).click();
  await page.getByRole('button', { name: 'Yes, cancel the event' }).click();
  await expect(page.getByText('This event has been cancelled.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit event' })).toHaveCount(0);

  await page.getByRole('button', { name: '← All events' }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(title) })).toHaveCount(0);
});

test('a student posts and cancels a plan (F20)', async ({ page }) => {
  const title = 'Hike to Peneda-Gerês ' + Date.now();
  await signIn(page, 'demo.student@uni-demo.pt');

  await page.getByRole('button', { name: 'New plan' }).click();
  await expect(page.getByRole('heading', { name: 'New plan' })).toBeVisible();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Starts').fill('2099-06-01T08:00');
  await page.getByLabel('Ends', { exact: true }).fill('2099-06-01T19:00');
  // Culture, like the other tests that post: filters.spec.js filters on Sports while this test may be running.
  await page.getByRole('textbox', { name: 'Place', exact: true }).fill('Peneda-Gerês National Park');
  await page.getByLabel('Category').selectOption({ label: 'Culture' });
  await page.getByRole('button', { name: 'Post plan' }).click();

  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByText('Plan by Demo')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel plan' }).click();
  await page.getByRole('button', { name: 'Yes, cancel the plan' }).click();
  await expect(page.getByText('This plan has been cancelled.')).toBeVisible();
});

test('a student cannot publish official events or change others’ events', async ({ page }) => {
  await signIn(page, 'demo.student@uni-demo.pt');
  await expect(page.getByRole('button', { name: 'New event' })).toHaveCount(0);
  await page.locator('ul.events').getByRole('button', { name: /Welcome Party/ }).click();
  await expect(page.getByText('Organised by Erasmus Student Network')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit event' })).toHaveCount(0);
});
