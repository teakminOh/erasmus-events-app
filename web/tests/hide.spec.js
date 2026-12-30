import { test, expect } from '@playwright/test';

// "Not interested" with undo (#38) against the real API. Uses the acceptance student, so the other
// tests (which use the demo student) still see every event.
test('a student hides an event, it stays hidden after a reload, and undo brings it back', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('University email').fill('acceptance.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const futsal = page.locator('ul.events').getByRole('button', { name: /Futsal Tournament/ });
  await expect(futsal).toBeVisible();

  await page.locator('ul.events > li').filter({ hasText: 'Futsal Tournament' }).getByRole('button', { name: 'Not interested' }).click();
  await expect(page.getByText('“Futsal Tournament” is hidden from your feed.')).toBeVisible();
  await expect(futsal).toHaveCount(0);

  await page.reload();
  await expect(page.locator('ul.events').getByRole('button', { name: /Welcome Party/ })).toBeVisible();
  await expect(futsal).toHaveCount(0);

  // Hide again so the undo message is shown, then undo.
  await page.locator('ul.events').getByRole('button', { name: /Welcome Party/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome Party' })).toBeVisible();
  await page.getByRole('button', { name: 'Not interested' }).click();
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('ul.events').getByRole('button', { name: /Welcome Party/ })).toBeVisible();
  await expect(futsal).toHaveCount(0);

  // Leave the data as it was: show Futsal again through the API.
  const token = await page.evaluate(() => sessionStorage.getItem('events-token'));
  const shown = await page.request.delete((process.env.VITE_API_URL ?? 'http://localhost:8080') + '/api/v1/events/00000000-0000-0000-0000-000000000402/hidden',
    { headers: { Authorization: 'Bearer ' + token } });
  expect(shown.ok()).toBeTruthy();
});
