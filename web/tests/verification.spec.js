import { test, expect } from '@playwright/test';

// Organiser verification screens (F2, #22). Signing in uses the real API; the verification endpoints need Supabase
// Storage, which the test API doesn't have, so they are answered in the browser with the API's documented responses.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-upsert',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS' };
const json = (route, status, body) => route.request().method() === 'OPTIONS'
  ? route.fulfill({ status: 204, headers: cors })
  : route.fulfill({ status, headers: cors, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body) });
// A 1×1 PNG standing in for the ID card photo.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

test('a student sends an organiser request with a photo of their ID card', async ({ page }) => {
  let uploaded = false;
  let submitted = false;
  await page.route('**/api/v1/verification-requests/mine', route => json(route, 200, submitted
    ? [{ id: 'r1', status: 'PENDING', submittedAt: new Date().toISOString(), organisationName: 'ESN Porto' }] : []));
  await page.route('**/api/v1/verification-requests', route => {
    if (route.request().method() === 'POST') submitted = true;
    return json(route, 201, { id: 'r1', uploadUrl: 'https://test.supabase.co/upload/r1?token=t' });
  });
  await page.route('https://test.supabase.co/**', route => {
    if (route.request().method() === 'PUT') uploaded = true;
    return route.fulfill({ status: route.request().method() === 'OPTIONS' ? 204 : 200, headers: cors, body: '{}' });
  });

  await signIn(page, 'demo.student@uni-demo.pt');
  await page.getByRole('button', { name: 'Become an organiser' }).click();
  await page.getByLabel('Association or programme (optional)').fill('ESN Porto');
  await page.getByLabel('Photo of your ID card').setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Send request' }).click();

  await expect(page.getByText(/is being reviewed by a moderator/)).toBeVisible();
  expect(submitted && uploaded).toBeTruthy();
});

test('a moderator views the ID card, rejects without a reason is refused, then approves', async ({ page }) => {
  const decisions = [];
  await page.route('**/api/v1/verification-requests', route => json(route, 200, [
    { id: 'r1', status: 'PENDING', submittedAt: new Date().toISOString(), organisationName: 'ESN Porto' }]));
  await page.route('**/api/v1/verification-requests/r1/id-card-url', route =>
    json(route, 200, { url: 'https://test.supabase.co/card/r1.png' }));
  await page.route('**/api/v1/verification-requests/r1/decision', route => {
    if (route.request().method() === 'POST') decisions.push(route.request().postDataJSON());
    return json(route, 204);
  });
  await page.route('https://test.supabase.co/card/**', route =>
    route.fulfill({ status: 200, contentType: 'image/png', body: png }));

  await signIn(page, 'demo.moderator@uni-demo.pt');
  await page.getByRole('button', { name: 'Organiser requests' }).click();
  await expect(page.getByText('ESN Porto')).toBeVisible();
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('img', { name: 'ID card sent with this request' })).toBeVisible();

  await page.getByRole('button', { name: 'Reject…' }).click();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Give the student a reason.');
  await page.getByRole('button', { name: 'Back' }).click();

  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/the student is now an organiser/)).toBeVisible();
  expect(decisions).toEqual([{ decision: 'APPROVED', reason: null }]);
});
