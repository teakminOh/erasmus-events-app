import { test, expect } from '@playwright/test';

// Uses the acceptance student, so it doesn't interfere with the feed test running in parallel (#14).
async function openMyStay(page) {
  await page.goto('/');
  await page.getByLabel('University email').fill('acceptance.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button', { name: 'Edit my stay' }).click();
  await expect(page.getByRole('heading', { name: 'Your stay' })).toBeVisible();
}

test('a student saves valid stay dates and interests', async ({ page }) => {
  await openMyStay(page);
  await page.getByLabel('Arrival date').fill('2027-02-01');
  await page.getByLabel('Departure date').fill('2027-07-15');
  await page.getByRole('checkbox', { name: 'Sports' }).check();
  // F23: home country and languages.
  await page.getByLabel('Home country (optional)').selectOption({ label: 'Spain' });
  await page.getByRole('checkbox', { name: 'Spanish' }).check();
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
  // F20, F24: the new filters are offered once the stay is saved.
  await page.getByLabel('Show').selectOption({ label: 'Plans by students' });
  await page.getByRole('checkbox', { name: 'Only during my stay' }).check();
  await page.getByRole('button', { name: 'Show events' }).click();
  await expect(page).toHaveURL(/kind=PLAN&stay=1/);
  await page.reload();
  await expect(page.getByLabel('Show')).toHaveValue('PLAN');
  await page.getByRole('button', { name: 'Edit my stay' }).click();
  await expect(page.getByLabel('Departure date')).toHaveValue('2027-07-15');
  await expect(page.getByRole('checkbox', { name: 'Sports' })).toBeChecked();
  await expect(page.getByLabel('Home country (optional)')).toHaveValue('ES');
  await expect(page.getByRole('checkbox', { name: 'Spanish' })).toBeChecked();
});

test('invalid stay dates show an error and are not saved', async ({ page }) => {
  await openMyStay(page);
  const saved = await page.getByLabel('Departure date').inputValue();

  await page.getByLabel('Arrival date').fill('2027-07-15');
  await page.getByLabel('Departure date').fill('2027-02-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('Your departure date must be after your arrival date.');

  await page.getByLabel('Arrival date').fill('2027-01-01');
  await page.getByLabel('Departure date').fill('2028-06-01');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('Enter a stay of up to 12 months.');

  await page.reload();
  await page.getByRole('button', { name: 'Edit my stay' }).click();
  await expect(page.getByLabel('Departure date')).toHaveValue(saved);
});
