import { test, expect } from '@playwright/test';

// US-08 / #45: the link in the change email opens the event page, which says what changed.
const api = (process.env.VITE_API_URL ?? 'http://localhost:8080') + '/api/v1';
const futsal = '00000000-0000-0000-0000-000000000402';

test('a student opening the email link sees that the place changed', async ({ page, request }) => {
  const login = await request.post(api + '/auth/login',
    { data: { email: 'demo.organiser@uni-demo.pt', password: 'skeleton-demo' } });
  const { token } = await login.json();
  const moved = await request.patch(api + '/events/' + futsal, { headers: { Authorization: 'Bearer ' + token },
    data: { place: { name: 'University Sports Hall B', address: 'Building C' } } });
  expect(moved.ok()).toBeTruthy();

  // The link from the email; the student signs in first and then lands on the event.
  await page.goto('/?event=' + futsal);
  await page.getByLabel('University email').fill('demo.student@uni-demo.pt');
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Futsal Tournament' })).toBeVisible();
  await expect(page.getByText('The time or place changed')).toBeVisible();
  await expect(page.getByRole('main').getByText(/University Sports Hall B/)).toBeVisible();
  await expect(page).not.toHaveURL(/event=/);

  await page.getByRole('button', { name: '← All events' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Plans and events' })).toBeVisible();
});
