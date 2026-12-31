import { test, expect } from '@playwright/test';

// F21 against the real API: a plan with one place, a waitlist, and the freed place moving to the next student.
async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
}

async function openPlan(page, title) {
  await page.locator('ul.events').getByRole('button', { name: new RegExp(title) }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('a full plan has a waitlist, and a freed place goes to the next student', async ({ browser }) => {
  const title = 'Algarve weekend ' + Date.now();
  const host = await (await browser.newContext()).newPage();
  const ana = await (await browser.newContext()).newPage();
  const ben = await (await browser.newContext()).newPage();

  await signIn(host, 'demo.organiser@uni-demo.pt');
  await host.getByRole('button', { name: 'New event' }).click();
  await host.getByLabel('Title').fill(title);
  await host.getByLabel('Starts').fill('2099-07-03T08:00');
  await host.getByLabel('Ends', { exact: true }).fill('2099-07-05T20:00');
  await host.getByRole('textbox', { name: 'Place', exact: true }).fill('Lagos');
  await host.getByLabel('Category').selectOption({ label: 'Culture' });
  await host.getByLabel('Places (optional)').fill('1');
  await host.getByLabel('Group chat link (optional)').fill('https://chat.whatsapp.com/AlgarveTrip');
  await host.getByRole('button', { name: 'Publish event' }).click();
  await expect(host.getByRole('main').getByText('0/1 going · 1 left')).toBeVisible();

  await signIn(ana, 'demo.student@uni-demo.pt');
  await openPlan(ana, title);
  await ana.getByRole('button', { name: 'I’m going' }).click();
  await expect(ana.getByRole('main').getByText('1/1 going · Full')).toBeVisible();
  // F22: someone going sees who else goes and the group chat.
  await expect(ana.getByRole('heading', { name: 'Who’s going' })).toBeVisible();
  await expect(ana.getByRole('link', { name: 'Open the group chat' }))
    .toHaveAttribute('href', 'https://chat.whatsapp.com/AlgarveTrip');

  await signIn(ben, 'acceptance.student@uni-demo.pt');
  await openPlan(ben, title);
  await ben.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(ben.getByText('You’re number 1 on the waitlist')).toBeVisible();
  await expect(ben.getByRole('link', { name: 'Open the group chat' })).toHaveCount(0);

  await ana.getByRole('button', { name: 'Not going anymore' }).click();
  await expect(ana.getByRole('button', { name: 'Join the waitlist' })).toBeVisible(); // Ben took the place

  await ben.reload();
  await openPlan(ben, title);
  await expect(ben.getByRole('button', { name: 'Not going anymore' })).toBeVisible();
  await expect(ben.getByRole('main').getByText('1/1 going · Full')).toBeVisible();
  await expect(ben.getByRole('link', { name: 'Open the group chat' })).toBeVisible();
});
