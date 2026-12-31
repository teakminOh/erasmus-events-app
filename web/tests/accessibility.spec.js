import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

// NFR10: axe finds no WCAG 2.2 A or AA problem on any screen, and nothing needs sideways scrolling at 320 px
// (WCAG 1.4.10). axe can't judge everything, such as whether the order and the texts make sense.
const PASSWORD = 'skeleton-demo';
const sizes = { phone: { width: 320, height: 640 }, desktop: { width: 1280, height: 850 } };

async function check(page, screen) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const found = violations.map(v => `${v.id}: ${v.help}\n  ${v.nodes.map(n => n.target.join(' ')).join('\n  ')}`);
  expect.soft(found, screen).toEqual([]);
  const tooWide = await page.locator('html').evaluate(root => root.scrollWidth - root.clientWidth);
  expect.soft(tooWide, `${screen}: sideways scrolling`).toBeLessThanOrEqual(0);
}

async function signIn(page, email) {
  await page.goto('/');
  await page.getByLabel('University email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Plans and events' })).toBeVisible();
}

for (const [size, viewport] of Object.entries(sizes)) {
  test.describe(size, () => {
    test.use({ viewport });
    const tab = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name });

    test('before signing in', async ({ page }) => {
      await page.goto('/');
      await check(page, 'sign in');
      await page.getByRole('button', { name: /forgot/i }).click();
      await check(page, 'forgot password');
      await page.goto('/');
      await page.getByRole('button', { name: /create|sign up/i }).click();
      await check(page, 'sign up');
      await page.goto('/#reset-password=x');
      await page.reload();
      await check(page, 'new password');
    });

    test('events', async ({ page }) => {
      await signIn(page, 'demo.student@uni-demo.pt');
      const feed = page.locator('ul.events:not(.my-events)');
      await expect(feed.getByRole('button').first()).toBeVisible();
      await check(page, 'Discover');
      await feed.locator('button.event').first().click();
      await expect(page.getByRole('button', { name: /^Report/ })).toBeVisible();
      await check(page, 'event');
      await page.getByRole('button', { name: /^Report/ }).click();
      await check(page, 'report form');
      await page.goBack();
      await page.getByRole('button', { name: /^New plan/ }).click();
      await page.getByRole('button', { name: /^Post|^Publish/ }).click();
      await check(page, 'plan form with errors');
      await page.goBack();
      await tab(page, 'My events').click();
      await expect(page.getByRole('heading', { level: 1, name: 'My events' })).toBeVisible();
      await check(page, 'My events');
    });

    test('people and messages', async ({ page }) => {
      await signIn(page, 'demo.student@uni-demo.pt');
      await tab(page, /People/).click();
      const people = page.getByRole('region', { name: 'Around the same time as you' });
      await expect(people.getByRole('listitem').first()).toBeVisible();
      await check(page, 'People');
      await people.getByRole('button', { name: /^Say hi/ }).first().click();
      await check(page, 'say hi');
      await tab(page, /Messages/).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Messages' })).toBeVisible();
      await check(page, 'Messages');
      await page.locator('.messages button').first().click();
      await expect(page.getByRole('log')).toBeVisible();
      await check(page, 'chat');
      await tab(page, 'Discover').click();
      await page.getByRole('button', { name: 'Edit my stay' }).first().click();
      await check(page, 'Edit my stay');
    });

    test('organiser and moderator', async ({ page }) => {
      await signIn(page, 'demo.student@uni-demo.pt');
      await page.getByRole('button', { name: 'Become an organiser' }).click();
      await check(page, 'organiser request');
      for (const [email, screens] of [['demo.organiser@uni-demo.pt', ['New event']],
        ['demo.moderator@uni-demo.pt', ['Organiser requests', 'Reports']]]) {
        await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
        await signIn(page, email);
        await check(page, `${email}: first page`);
        for (const screen of screens) {
          const open = page.getByRole('button', { name: screen });
          if (await open.count()) {
            await open.first().click();
            await check(page, screen);
            await page.goto('/');
          }
        }
      }
    });
  });
}
