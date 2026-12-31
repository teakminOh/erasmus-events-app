import { test, expect } from '@playwright/test';

// Search and filters against the real API and its demo events (F5, #34). Read-only, so it can run in parallel.
async function login(page) {
  await page.goto('/');
  await page.getByLabel('University email').fill('demo.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

const cards = page => page.locator('.events .event-body > strong');

test('the feed is grouped by category, soonest first (F4)', async ({ page }) => {
  await login(page);
  // Demo data: Welcome Party (Parties) in 7 days, Futsal (Sports) in 14, Movie Night (Culture) in 30.
  await expect(page.locator('.category-section h2')).toHaveText(['Parties', 'Sports', 'Culture']);
  await expect(page.getByRole('region', { name: 'Sports' }).locator('.event-body > strong')).toHaveText(['Futsal Tournament']);
});

test('filters combine, survive a reload and can be cleared', async ({ page }) => {
  await login(page);
  await page.getByRole('searchbox', { name: 'Search' }).fill('subtitles');
  await page.getByRole('checkbox', { name: 'Free events only' }).check();
  await page.getByRole('button', { name: 'Show events' }).click();
  await expect(cards(page)).toHaveText(['Portuguese Movie Night']);
  await expect(page).toHaveURL(/\?q=subtitles&free=1$/);

  await page.reload();
  await expect(cards(page)).toHaveText(['Portuguese Movie Night']);
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('subtitles');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cards(page)).toContainText(['Welcome Party']);
  await expect(page).not.toHaveURL(/\?/);
});

test('the feed follows typing and one tap on a chip', async ({ page }) => {
  await login(page);
  await page.getByRole('searchbox', { name: 'Search' }).pressSequentially('subtitles');
  await expect(cards(page)).toHaveText(['Portuguese Movie Night']);
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeFocused();
  await page.getByRole('searchbox', { name: 'Search' }).fill('');
  await expect(cards(page)).toContainText(['Futsal Tournament']);
  await page.getByRole('button', { name: 'Free', exact: true }).click();
  await expect(page).toHaveURL(/\?free=1$/);
  await expect(page.getByRole('checkbox', { name: 'Free events only' })).toBeChecked();
});

test('a category filter and the "no results" empty state', async ({ page }) => {
  await login(page);
  await page.getByRole('checkbox', { name: 'Sports' }).check();
  await page.getByRole('button', { name: 'Show events' }).click();
  await expect(cards(page)).toHaveText(['Futsal Tournament']);

  await page.getByRole('searchbox', { name: 'Search' }).fill('no event has this text');
  await page.getByRole('button', { name: 'Show events' }).click();
  await expect(page.getByText('No events match your filters.')).toBeVisible();
  await page.locator('.empty').getByRole('button', { name: 'Clear filters' }).click();
  await expect(cards(page)).toContainText(['Welcome Party', 'Futsal Tournament']);
});
