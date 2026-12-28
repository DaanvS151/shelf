import type { Page } from '@playwright/test';
import { expect, menu, openBook, openLibrary, remembered, test, whereabouts } from './house';

test.use({ serviceWorkers: 'allow', forgiven: /ERR_INTERNET_DISCONNECTED|ERR_FAILED/ });

async function lend(page: Page, title: string) {
  await openBook(page, title);
  await page.getByRole('button', { name: 'Lend' }).tap();
  const sheet = page.getByRole('dialog', { name: 'Who is borrowing it?' });
  await sheet.getByRole('textbox', { name: 'Name' }).fill('The neighbours');
  await sheet.getByRole('button', { name: 'Lend' }).tap();
  await expect(whereabouts(page)).toContainText('Lent to the neighbours');
  await expect(sheet).toHaveCount(0);
  await page.waitForTimeout(400); // the step back that closes the sheet: opening a page at the same moment breaks one of the two off
}

test('a change made without a connection reaches the server once, as soon as there is one', async ({ phone, context }) => {
  test.slow(); // the whole app is put on the phone first
  await phone.evaluate(() => navigator.serviceWorker.ready); // the app itself is on the phone now
  await context.setOffline(true);
  await openLibrary(phone);
  await expect(phone.getByText('No connection. Everything here still works.')).toBeVisible();
  await lend(phone, 'Saturday');
  await openLibrary(phone);
  await expect(phone.getByText('No connection. 1 change will be sent later.')).toBeVisible();
  expect(await remembered(phone, 'Saturday')).toEqual(['placed']);

  await context.setOffline(false);
  await expect(phone.getByText('No connection')).toHaveCount(0);
  await expect.poll(() => remembered(phone, 'Saturday')).toEqual(['placed', 'lent']);
  await openBook(phone, 'Saturday');
  await expect(whereabouts(phone)).toContainText('Lent to the neighbours');
  expect(await remembered(phone, 'Saturday')).toEqual(['placed', 'lent']);
});

test.describe('without the app kept on the phone', () => {
  test.use({ serviceWorkers: 'block' });
  test('a screen that was not opened before opens when the signal is gone', async ({ phone, context }) => {
    await phone.waitForTimeout(2000); // a moment on the first screen
    await phone.waitForLoadState('networkidle');
    await context.setOffline(true);
    await menu(phone, 'Books').tap();
    await phone.getByRole('link', { name: 'Wish list' }).tap();
    await expect(phone.getByRole('button', { name: 'Wish for a book' })).toBeVisible();
    await menu(phone, 'Camera').tap();
    await expect(phone.getByRole('link', { name: 'Scan shelves' })).toBeVisible();
    await menu(phone, 'Librarian').tap();
    await expect(phone.getByRole('textbox', { name: 'Your question' })).toBeVisible();
  });
});

test('a change is not made twice when the answer to it got lost', async ({ phone }) => {
  let sent = 0;
  await phone.route('**/api/ops', async (route) => {
    sent++;
    if (sent > 1) return route.continue();
    await route.fetch(); // it does arrive, only nobody hears of it
    await route.abort();
  });
  await lend(phone, 'Saturday');
  await expect.poll(() => remembered(phone, 'Saturday')).toEqual(['placed', 'lent']);
  await phone.reload();
  await expect.poll(() => sent).toBe(2);
  await expect(whereabouts(phone)).toContainText('Lent to the neighbours');
  expect(await remembered(phone, 'Saturday')).toEqual(['placed', 'lent']);
});

test('a change stays on the screen when older news from the server comes in late', async ({ phone, partner }) => {
  await openBook(phone, 'Saturday');
  await openBook(partner, 'Saturday');
  const read = partner.getByRole('group', { name: 'Have you read it?' }).getByRole('button', { name: 'Read', exact: true });
  await Promise.all([partner.waitForResponse('**/api/ops'), read.tap()]);

  // The app is looked at again and asks for the library. That answer is slow; meanwhile the book goes out.
  let arrive = () => {};
  const late = new Promise<void>((done) => (arrive = done));
  const asked = new Promise<void>((done) => {
    void phone.route(
      '**/api/snapshot',
      async (route) => {
        const response = await route.fetch();
        done();
        await late;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
  });
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await asked;
  await Promise.all([phone.waitForResponse('**/api/ops'), phone.getByRole('button', { name: 'I took it out' }).tap()]);
  await expect(whereabouts(phone)).toContainText('Belongs in the study');
  arrive();
  await expect(phone.getByText('Partner has read it')).toBeVisible();
  await expect(whereabouts(phone)).toContainText('Belongs in the study');
});
