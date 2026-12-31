import { test, expect } from '@playwright/test';

// F26 against the real API and database: opting in, the best match first with a picture, and a profile photo that
// is re-encoded in the browser before it is sent.
async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

async function setListed(page, listed) {
  await page.getByRole('button', { name: 'Edit my stay' }).click();
  await page.getByLabel('Show me to students who arrived around the same time').setChecked(listed);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

test('the best match comes first, with a picture', async ({ page }) => {
  await signIn(page, 'demo.student@uni-demo.pt');
  await page.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  const people = page.getByRole('region', { name: 'Around the same time as you' });
  const first = people.getByRole('listitem').first();
  await expect(first).toContainText('Sofia');
  await expect(first).toContainText('Great match');
  await expect(first.locator('.avatar img')).toBeVisible();
  // The arrows show a full page of other people, and come back to the first one.
  await expect(first).toBeInViewport();
  await people.getByRole('button', { name: 'Next people' }).click();
  await expect(first).not.toBeInViewport();
  await people.getByRole('button', { name: 'Previous people' }).click();
  await expect(first).toBeInViewport();
});

test('a student sees others only after turning it on, and adds a photo', async ({ page }) => {
  // His own account: other tests change the acceptance student's dates in parallel.
  await signIn(page, 'marek.demo@uni-demo.pt');
  await setListed(page, false);
  await page.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  const people = page.getByRole('region', { name: 'Around the same time as you' });
  await expect(people.getByText(/They see your first name, photo/)).toBeVisible();
  await expect(people.getByRole('listitem')).toHaveCount(0);
  await people.getByRole('button', { name: 'Show me and see who’s here' }).click();
  await expect(people.getByRole('listitem').filter({ hasText: 'Sofia' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit my stay' }).click();
  // The API only takes a JPEG of up to 100 KB, so a PNG that is saved was re-encoded in the browser.
  await page.getByLabel('Choose a profile photo').setInputFiles({ name: 'me.png', mimeType: 'image/png',
    buffer: await page.screenshot() });
  await expect(page.getByText('Photo saved.')).toBeVisible();
  await expect(page.locator('.photo-field .avatar img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Photo removed.')).toBeVisible();
});
