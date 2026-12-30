import { test, expect } from '@playwright/test';

// F8 and F27 against the real API: say hi with an invite, accept, see the contact link, and join from the invite.
// Zofia and Luca are demo students that no other test signs in as.
async function signIn(browser, email) {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill('skeleton-demo');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Plans and events' })).toBeVisible();
  return page;
}

test('two students become friends and go to an event together', async ({ browser }) => {
  const zofia = await signIn(browser, 'zofia.demo@uni-demo.pt');
  await zofia.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ }).click();
  await zofia.getByRole('button', { name: 'I’m going' }).click();
  await expect(zofia.getByRole('button', { name: 'Not going anymore' })).toBeVisible();
  await zofia.getByRole('button', { name: '← All events' }).click();
  await zofia.getByRole('button', { name: 'Edit my stay' }).click();
  await zofia.getByLabel('WhatsApp number (optional)').fill('+44 7700 900605');
  await zofia.getByRole('button', { name: 'Save' }).click();

  await zofia.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  await zofia.getByRole('button', { name: 'Invite Luca to an event' }).click();
  await expect(zofia.getByRole('combobox', { name: /^Invite to/ })).toContainText('Portuguese Movie Night');
  await zofia.getByLabel('Your message').fill('Hi Luca! Movie night?');
  await zofia.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(zofia.getByText('Waiting for an answer: Luca')).toBeVisible();

  const luca = await signIn(browser, 'luca.demo@uni-demo.pt');
  await expect(luca.getByRole('navigation')).toContainText('1 waiting for you');
  await luca.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  const inbox = luca.getByRole('region', { name: 'Waiting for you' });
  await expect(inbox).toContainText('Hi Luca! Movie night?');
  await expect(inbox).toContainText('Invites you to Portuguese Movie Night');
  await inbox.getByRole('button', { name: 'Accept Zofia' }).click();
  await expect(luca.getByRole('link', { name: 'Write to Zofia on WhatsApp' })).toHaveAttribute('href', 'https://wa.me/447700900605');

  await luca.getByRole('navigation').getByRole('button', { name: /Discover/ }).click();
  // F9: the feed names her at once, without a reload, and so does the event's page.
  await expect(luca.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ })).toContainText('Zofia is going');
  await luca.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  await inbox.getByRole('button', { name: 'See Portuguese Movie Night' }).click();
  await expect(luca.getByRole('main').getByText('Zofia is going')).toBeVisible();
  await luca.getByRole('button', { name: 'I’m going' }).click();
  await expect(luca.getByRole('button', { name: 'Not going anymore' })).toBeVisible();
  await luca.getByRole('button', { name: '← People' }).click();
  await expect(inbox).toHaveCount(0);

  // Leaves the event as other tests expect it.
  for (const page of [luca, zofia]) {
    await page.goto('/');
    await page.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ }).click();
    await page.getByRole('button', { name: 'Not going anymore' }).click();
    await expect(page.getByRole('button', { name: 'I’m going' })).toBeVisible();
  }
});
