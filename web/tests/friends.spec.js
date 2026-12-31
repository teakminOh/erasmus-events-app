import { test, expect } from '@playwright/test';

// F8, F27 and F28 against the real API: say hi with an invite, accept, write to each other, and join from the chat.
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

test('two students become friends, write to each other and go to an event together', async ({ browser }) => {
  test.setTimeout(90_000);
  const zofia = await signIn(browser, 'zofia.demo@uni-demo.pt');
  await zofia.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ }).click();
  await zofia.getByRole('button', { name: 'I’m going' }).click();
  await expect(zofia.getByRole('button', { name: 'Not going anymore' })).toBeVisible();
  await zofia.getByRole('button', { name: '← All events' }).click();
  await zofia.getByRole('button', { name: 'Edit my stay' }).click();
  await zofia.getByLabel('WhatsApp number (optional)').fill('+44 7700 900605');
  await zofia.getByRole('button', { name: 'Save' }).click();

  await zofia.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  // She replies to an answer on his profile (F29) and adds an invite.
  await zofia.getByRole('button', { name: 'Reply to Luca: Teach me… to surf without falling' }).click();
  const invite = zofia.getByRole('combobox', { name: /^Invite to/ });
  await invite.selectOption({ label: await invite.getByRole('option', { name: /Portuguese Movie Night/ }).textContent() });
  await zofia.getByLabel('Your message').fill('Hi Luca! Movie night?');
  await zofia.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(zofia.getByText('Waiting for an answer: Luca')).toBeVisible();

  const luca = await signIn(browser, 'luca.demo@uni-demo.pt');
  await expect(luca.getByRole('navigation')).toContainText('1 waiting for you');
  await luca.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  const inbox = luca.getByRole('region', { name: 'Waiting for you' });
  await expect(inbox).toContainText('Teach me… to surf without falling');
  await expect(inbox).toContainText('Hi Luca! Movie night?');
  await expect(inbox).toContainText('Invites you to Portuguese Movie Night');
  await inbox.getByRole('button', { name: 'Accept Zofia' }).click();
  await luca.getByRole('navigation').getByRole('button', { name: /Discover/ }).click();
  // F9: the feed names her at once, without a reload, and so does the event's page.
  await expect(luca.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ })).toContainText('Zofia is going');
  await luca.getByRole('button', { name: 'Friends going' }).click();
  await expect(luca.locator('.events .event-body > strong')).toHaveText(['Portuguese Movie Night']);
  await expect(luca.locator('.events .faces img')).toHaveCount(1);
  await luca.getByRole('button', { name: 'Friends going' }).click();
  await luca.getByRole('navigation').getByRole('button', { name: /People/ }).click();
  await expect(inbox).toHaveCount(0);
  await luca.getByRole('button', { name: 'Message Zofia' }).click();
  await expect(luca.getByRole('link', { name: 'Write to Zofia on WhatsApp' })).toHaveAttribute('href', 'https://wa.me/447700900605');
  // Her hi is the first message, with the invite.
  const lucaLog = luca.getByRole('log', { name: 'Messages with Zofia' });
  await expect(lucaLog).toContainText('Hi Luca! Movie night?');
  await luca.getByLabel('Message to Zofia').fill('Yes! <b>See</b> https://example.com');
  await luca.getByLabel('Message to Zofia').press('Enter');
  await expect(lucaLog).toContainText('Yes! <b>See</b> https://example.com');

  // Zofia hears about it without a reload, and shares another event.
  await expect(zofia.getByRole('navigation')).toContainText('1 with new messages', { timeout: 35_000 });
  await zofia.getByRole('navigation').getByRole('button', { name: /Messages/ }).click();
  await zofia.getByRole('region', { name: 'Chats' }).getByRole('button', { name: /Luca/ }).click();
  await expect(zofia.getByRole('log')).toContainText('https://example.com');
  await expect(zofia.getByRole('log').getByRole('link')).toHaveCount(0);
  await expect(zofia.getByRole('navigation')).not.toContainText('with new messages');
  await zofia.getByRole('button', { name: 'Share an event' }).click();
  await zofia.getByRole('combobox', { name: 'Share an event' }).selectOption({ label: await zofia.getByRole('option', { name: /Futsal/ }).textContent() });
  await zofia.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(lucaLog.getByRole('button', { name: 'See Futsal Tournament' })).toBeVisible({ timeout: 10_000 });

  // Luca sends one from the event's own page.
  await lucaLog.getByRole('button', { name: 'See Futsal Tournament' }).click();
  await luca.getByRole('button', { name: 'Send to a friend' }).click();
  await luca.getByRole('button', { name: 'Send to Zofia' }).click();
  await luca.getByRole('button', { name: 'Open your chat with Zofia' }).click();
  await expect(lucaLog.getByRole('button', { name: 'See Futsal Tournament' })).toHaveCount(2);

  await lucaLog.getByRole('button', { name: 'See Portuguese Movie Night' }).click();
  await expect(luca.getByRole('main').getByText('Zofia is going')).toBeVisible();
  await luca.getByRole('button', { name: 'I’m going' }).click();
  await expect(luca.getByRole('button', { name: 'Not going anymore' })).toBeVisible();
  await luca.getByRole('button', { name: '← Messages' }).click();
  await expect(lucaLog).toBeVisible();

  // Leaves the event as other tests expect it.
  for (const page of [luca, zofia]) {
    await page.goto('/');
    await page.locator('.events').getByRole('button', { name: /Portuguese Movie Night/ }).click();
    await page.getByRole('button', { name: 'Not going anymore' }).click();
    await expect(page.getByRole('button', { name: 'I’m going' })).toBeVisible();
  }
});
